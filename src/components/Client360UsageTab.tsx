import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Clock,
  Cpu,
  Database,
  HardDrive,
  RefreshCw,
  Save,
  TrendingUp,
} from 'lucide-react';
import {
  Client360Record,
  FirebasePricingConfig,
} from '../types/client360';
import { SaaSClientRecord } from '../types/marketing';
import { StoreState } from '../types/store';
import {
  computeClientProfitMargin,
  computeClientUsageFromStore,
  resolveEffectiveLimits,
} from '../utils/client360Helpers';
import {
  loadLocalFirebasePricing,
  saveLocalFirebasePricing,
} from '../services/client360Sync';
import { formatDateTimeArabic } from '../utils/formatters';

interface Client360UsageTabProps {
  client: SaaSClientRecord;
  record: Client360Record;
  allRecordsMap: Record<string, Client360Record>;
  storeState: StoreState;
  usersCount: number;
  trustedNowMs: number;
  onSaveUsageSnapshot: (nextRecord: Client360Record) => Promise<void>;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

function barColor(pct: number): string {
  if (pct >= 100) return 'bg-rose-600';
  if (pct >= 80) return 'bg-amber-500';
  return 'bg-emerald-600';
}

export const Client360UsageTab: React.FC<Client360UsageTabProps> = ({
  client,
  record,
  allRecordsMap,
  storeState,
  usersCount,
  trustedNowMs,
  onSaveUsageSnapshot,
  onNotify,
}) => {
  const [pricing, setPricing] = useState<FirebasePricingConfig>(() => loadLocalFirebasePricing());
  const [refreshing, setRefreshing] = useState(false);

  const liveUsage = useMemo(
    () => record.usage || computeClientUsageFromStore(storeState, usersCount, trustedNowMs),
    [record.usage, storeState, usersCount, trustedNowMs]
  );

  const limits = useMemo(
    () => resolveEffectiveLimits(client, record, trustedNowMs),
    [client, record, trustedNowMs]
  );

  const profit = useMemo(
    () => computeClientProfitMargin(record, liveUsage, pricing),
    [record, liveUsage, pricing]
  );

  const utilizationItems = useMemo(
    () => [
      { label: 'المستخدمون', used: liveUsage.usersCount, limit: limits.maxUsers, unit: 'مستخدم' },
      { label: 'الفروع', used: liveUsage.branchesCount, limit: limits.maxBranches, unit: 'فرع' },
      { label: 'الفواتير الشهرية', used: liveUsage.invoicesThisMonth, limit: limits.maxMonthlyInvoices, unit: 'فاتورة' },
      { label: 'حجم البيانات التقديري', used: liveUsage.estimatedDbMb, limit: limits.maxStorageMb, unit: 'MB' },
    ],
    [liveUsage, limits]
  );

  const alerts = utilizationItems.filter((item) => item.limit > 0 && (item.used / item.limit) * 100 >= 80);

  const averages = useMemo(() => {
    const others = Object.values(allRecordsMap)
      .filter((r) => r.clientId !== client.id && r.usage)
      .map((r) => r.usage!);
    if (others.length === 0) return null;
    const avg = (fn: (u: typeof liveUsage) => number) =>
      Math.round((others.reduce((s, u) => s + fn(u), 0) / others.length) * 10) / 10;
    return {
      products: avg((u) => u.productsCount),
      invoicesMonth: avg((u) => u.invoicesThisMonth),
      dbMb: avg((u) => u.estimatedDbMb),
      count: others.length,
    };
  }, [allRecordsMap, client.id]);

  const maxDailyInvoices = Math.max(
    1,
    ...liveUsage.dailyActivity30d.map((d) => Math.max(d.invoices, d.logins))
  );

  const handleRefreshUsage = async () => {
    setRefreshing(true);
    try {
      const fresh = computeClientUsageFromStore(storeState, usersCount, trustedNowMs);
      await onSaveUsageSnapshot({
        ...record,
        usage: fresh,
        updatedAt: new Date(trustedNowMs).toISOString(),
      });
      onNotify('تم تحديث عدادات الاستهلاك والحجم التقديري.', 'success');
    } finally {
      setRefreshing(false);
    }
  };

  const handleSavePricing = () => {
    saveLocalFirebasePricing(pricing);
    onNotify('تم حفظ أسعار Firebase لتقدير التكلفة وهامش الربح.', 'success');
  };

  return (
    <div className="space-y-5 text-xs">
      {/* Privacy Guarantee Header */}
      <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
            <BarChart3 className="w-4 h-4 text-blue-600" />
            <span>مؤشرات الاستهلاك الفنية (أرقام وعدادات فقط — بدون أي بيانات مالية من داخل محل العميل)</span>
          </h4>
          <p className="text-[11px] text-slate-500 mt-0.5">
            آخر تحديث: {formatDateTimeArabic(liveUsage.updatedAt)} · آخر نشاط: {formatDateTimeArabic(liveUsage.lastActivityAt)}
          </p>
        </div>
        <button
          type="button"
          disabled={refreshing}
          data-testid="client360-refresh-usage-btn"
          onClick={() => void handleRefreshUsage()}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>تحديث العدادات الآن</span>
        </button>
      </div>

      {/* 80% / 100% Utilization Alerts */}
      {alerts.length > 0 && (
        <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 space-y-1">
          <div className="font-extrabold flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4" />
            <span>تنبيه اقتراب/تجاوز حدود الباقة:</span>
          </div>
          {alerts.map((a) => {
            const pct = Math.round((a.used / Math.max(1, a.limit)) * 100);
            return (
              <div key={a.label} className="text-[11px] font-bold">
                • {a.label}: {a.used} من {a.limit} {a.unit} ({pct}%)
                {pct >= 100 ? ' — تم تجاوز الحد!' : ' — تجاوز 80% من الحد'}
              </div>
            );
          })}
        </div>
      )}

      {/* Counts Only Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2.5">
        {[
          ['الأصناف', liveUsage.productsCount],
          ['إجمالي الفواتير', liveUsage.invoicesTotal],
          ['فواتير الشهر', liveUsage.invoicesThisMonth],
          ['العملاء', liveUsage.customersCount],
          ['الموردون', liveUsage.suppliersCount],
          ['الحركات', liveUsage.movementsCount],
          ['المستخدمون', liveUsage.usersCount],
          ['الفروع / المخازن', `${liveUsage.branchesCount} / ${liveUsage.warehousesCount}`],
          ['الصور والمرفقات', `${liveUsage.attachmentsCount} (${liveUsage.attachmentsMb} MB)`],
          ['الحجم التقديري', `${liveUsage.estimatedDbMb} MB`],
        ].map(([label, val]) => (
          <div key={String(label)} className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
            <div className="text-[11px] text-slate-500 font-semibold">{label}</div>
            <div className="text-lg font-black text-slate-900 dark:text-white mt-0.5 tabular-nums">
              {val}
            </div>
          </div>
        ))}
      </div>

      {/* Utilization Bars vs Limits */}
      <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 space-y-3">
        <h4 className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
          <HardDrive className="w-4 h-4 text-indigo-600" />
          <span>نسبة الاستغلال من حدود الباقة</span>
        </h4>
        <div className="grid sm:grid-cols-2 gap-3">
          {utilizationItems.map((item) => {
            const pct = item.limit > 0 ? Math.min(100, Math.round((item.used / item.limit) * 100)) : 0;
            const rawPct = item.limit > 0 ? Math.round((item.used / item.limit) * 100) : 0;
            return (
              <div key={item.label} className="space-y-1">
                <div className="flex justify-between font-bold">
                  <span>{item.label}</span>
                  <span className="tabular-nums">
                    {item.used} / {item.limit} {item.unit} ({rawPct}%)
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${barColor(rawPct)}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
        <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300">
          <div className="flex items-center gap-1.5">
            <Database className="w-3.5 h-3.5 text-blue-600" />
            <span>القراءات الشهرية التقديرية: <strong className="tabular-nums">{liveUsage.monthlyReads.toLocaleString('en-US')}</strong></span>
          </div>
          <div className="flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5 text-purple-600" />
            <span>الكتابات الشهرية التقديرية: <strong className="tabular-nums">{liveUsage.monthlyWrites.toLocaleString('en-US')}</strong></span>
          </div>
        </div>
      </div>

      {/* 30-day SVG Activity Chart */}
      <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
            <Activity className="w-4 h-4 text-emerald-600" />
            <span>النشاط خلال آخر 30 يوماً (عدد الفواتير والدخول)</span>
          </h4>
          <div className="flex items-center gap-3 text-[11px] font-bold">
            <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-blue-600" /> فواتير</span>
            <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> مرات دخول</span>
          </div>
        </div>
        <div className="h-36 flex items-end gap-1 pt-2 overflow-x-auto">
          {liveUsage.dailyActivity30d.map((day) => {
            const invH = Math.max(2, Math.round((day.invoices / maxDailyInvoices) * 100));
            const logH = Math.max(2, Math.round((day.logins / maxDailyInvoices) * 100));
            return (
              <div
                key={day.date}
                title={`${day.date}: ${day.invoices} فاتورة · ${day.logins} دخول`}
                className="flex-1 min-w-[10px] h-full flex items-end gap-[1px]"
              >
                <div className="w-1/2 bg-blue-600 rounded-t-sm" style={{ height: `${invH}%` }} />
                <div className="w-1/2 bg-emerald-500 rounded-t-sm" style={{ height: `${logH}%` }} />
              </div>
            );
          })}
        </div>
        <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <div className="font-bold text-slate-600 dark:text-slate-300 mb-1">أكثر الشاشات استخداماً</div>
            <div className="space-y-1">
              {liveUsage.topScreens.map((sc) => (
                <div key={sc.label} className="flex justify-between text-[11px]">
                  <span>{sc.label}</span>
                  <strong className="tabular-nums">{sc.visits} زيارة</strong>
                </div>
              ))}
            </div>
          </div>
          <div className="flex items-start gap-2">
            <Clock className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
            <div>
              <div className="font-bold text-slate-700 dark:text-slate-200">أوقات الذروة التقديرية</div>
              <div className="text-slate-500 mt-0.5">{liveUsage.peakHourLabel}</div>
              <div className="text-[11px] text-slate-500 mt-1">
                دخول آخر 14 يوماً: <strong className="tabular-nums">{liveUsage.loginsLast14Days}</strong> مرة
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Firebase Cost vs Client Revenue & Profit Margin + Comparison vs Peers */}
      <div className="grid lg:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-white dark:bg-slate-900 space-y-3">
          <h4 className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4 text-emerald-600" />
            <span>ربحية العميل (سري — للمالك فقط)</span>
          </h4>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800">
              <div className="text-[10px] text-slate-500 font-bold">إيراده الشهري</div>
              <div className="font-black text-sm text-slate-900 dark:text-white tabular-nums">
                {profit.monthlyRevenueEgp} ج.م
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30">
              <div className="text-[10px] text-rose-600 font-bold">تكلفة Firebase</div>
              <div className="font-black text-sm text-rose-700 tabular-nums">
                {profit.monthlyCostEgp} ج.م
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30">
              <div className="text-[10px] text-emerald-700 font-bold">هامش الربح</div>
              <div className="font-black text-sm text-emerald-700 tabular-nums">
                {profit.monthlyProfitEgp} ج.م ({profit.marginPercent}%)
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <label className="space-y-0.5">
              <span className="text-[10px] font-bold text-slate-500">100k قراءة ($)</span>
              <input
                type="number"
                step="0.01"
                value={pricing.readPer100kUsd}
                onChange={(e) => setPricing((p) => ({ ...p, readPer100kUsd: Number(e.target.value) || 0 }))}
                className="w-full rounded border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] tabular-nums"
              />
            </label>
            <label className="space-y-0.5">
              <span className="text-[10px] font-bold text-slate-500">100k كتابة ($)</span>
              <input
                type="number"
                step="0.01"
                value={pricing.writePer100kUsd}
                onChange={(e) => setPricing((p) => ({ ...p, writePer100kUsd: Number(e.target.value) || 0 }))}
                className="w-full rounded border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] tabular-nums"
              />
            </label>
            <label className="space-y-0.5">
              <span className="text-[10px] font-bold text-slate-500">GB تخزين ($)</span>
              <input
                type="number"
                step="0.01"
                value={pricing.storagePerGbUsd}
                onChange={(e) => setPricing((p) => ({ ...p, storagePerGbUsd: Number(e.target.value) || 0 }))}
                className="w-full rounded border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] tabular-nums"
              />
            </label>
            <label className="space-y-0.5">
              <span className="text-[10px] font-bold text-slate-500">سعر الدولار</span>
              <input
                type="number"
                step="0.5"
                value={pricing.usdToEgp}
                onChange={(e) => setPricing((p) => ({ ...p, usdToEgp: Number(e.target.value) || 1 }))}
                className="w-full rounded border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] tabular-nums"
              />
            </label>
          </div>
          <button
            type="button"
            onClick={handleSavePricing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] font-bold cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>حفظ أسعار Firebase</span>
          </button>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 space-y-3">
          <h4 className="font-black text-slate-900 dark:text-white">مقارنة العميل بمتوسط العملاء الآخرين</h4>
          {!averages ? (
            <p className="text-slate-500">
              قم بتحديث عدادات الاستهلاك لعميل آخر واحد على الأقل لإظهار المقارنة بالمتوسط.
            </p>
          ) : (
            <div className="space-y-2">
              <div className="text-[11px] text-slate-500">مقارنة مقابل متوسط {averages.count} عملاء آخرين:</div>
              {[
                ['الأصناف', liveUsage.productsCount, averages.products],
                ['فواتير الشهر', liveUsage.invoicesThisMonth, averages.invoicesMonth],
                ['حجم البيانات (MB)', liveUsage.estimatedDbMb, averages.dbMb],
              ].map(([label, cur, avg]) => (
                <div key={String(label)} className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800">
                  <span className="font-bold">{label}</span>
                  <div className="tabular-nums">
                    <strong className="text-blue-700 dark:text-blue-300">{cur}</strong>
                    <span className="text-slate-400"> مقابل متوسط </span>
                    <strong>{avg}</strong>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
