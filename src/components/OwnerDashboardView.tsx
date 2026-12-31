import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  Clock,
  CreditCard,
  Eye,
  EyeOff,
  FileBarChart2,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { OWNER_EMAIL } from '../config/ownerConfig';
import {
  loadAllOwnerClient360,
  loadLocalFirebasePricing,
  saveOwnerClient360,
} from '../services/client360Sync';
import {
  loadLocalDashboardCache,
  loadLocalDashboardPrefs,
  loadOwnerDashboardCache,
  loadOwnerDashboardPrefs,
  saveOwnerDashboardCache,
  saveOwnerDashboardPrefs,
} from '../services/ownerDashboardSync';
import { loadLocalReportSettings } from '../services/ownerReportsSync';
import {
  Client360Record,
  PAYMENT_METHOD_LABELS,
  PaymentMethod,
} from '../types/client360';
import {
  ApprovalStartMode,
  SaaSClientRecord,
  SubscriptionRequestRecord,
} from '../types/marketing';
import { OwnerAuditEntry } from '../types/platform';
import { createDefaultClient360 } from '../utils/client360Helpers';
import { formatDateTimeArabic, formatNumber } from '../utils/formatters';
import {
  buildInactiveContactUrl,
  buildOwnerDashboardSnapshot,
  buildQuickOverdueReminderUrl,
  buildRenewalReminderUrl,
  DASHBOARD_CARD_LABELS,
  DashboardCardId,
  DashboardPeriodPreset,
  OwnerDashboardPrefs,
  OwnerDashboardSnapshot,
  recordQuickPaymentOnClient360,
} from '../utils/ownerDashboard';
import { buildOwnerWhatsAppUrl } from '../utils/ownerReports';
import { applyClientApprovalTransition } from '../utils/phase33OwnerHelpers';
import { OwnerApprovalModal } from './OwnerApprovalModal';
import { OwnerSubscriptionDurationModal } from './OwnerSubscriptionDurationModal';

interface OwnerDashboardViewProps {
  clients: SaaSClientRecord[];
  subscriptionRequests: SubscriptionRequestRecord[];
  ownerAuditLogs: OwnerAuditEntry[];
  trustedNowMs: number;
  brandName: string;
  defaultSupportPhone?: string;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
  onOpenReports: () => void;
  onOpenOrders: () => void;
  onAppendOwnerAudit?: (action: string, target: string, details: string) => Promise<void>;
  onSaveClientRecord?: (
    updatedClient: SaaSClientRecord,
    auditAction: string,
    auditDetails: string
  ) => Promise<void>;
}

const Sparkline: React.FC<{ values: number[]; stroke: string }> = ({
  values,
  stroke,
}) => {
  const safe = values.length >= 2 ? values : [0, values[0] || 0];
  const max = Math.max(1, ...safe);
  const min = Math.min(0, ...safe);
  const span = Math.max(1, max - min);
  const w = 96;
  const h = 28;
  const pts = safe
    .map((v, i) => {
      const x = (i / (safe.length - 1)) * w;
      const y = h - 3 - ((v - min) / span) * (h - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="overflow-visible shrink-0">
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts}
      />
    </svg>
  );
};

const DonutChart: React.FC<{
  slices: { key: string; label: string; count: number; color: string }[];
}> = ({ slices }) => {
  const total = slices.reduce((sum, s) => sum + s.count, 0);
  if (total === 0) {
    return (
      <div className="h-44 flex items-center justify-center text-xs text-slate-400 font-bold">
        لا توجد بيانات للعرض
      </div>
    );
  }
  const r = 52;
  const c = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-4">
      <div className="relative w-36 h-36 shrink-0">
        <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
          {slices.map((s) => {
            const len = (s.count / total) * c;
            const dashOffset = -offset;
            offset += len;
            return (
              <circle
                key={s.key}
                cx="70"
                cy="70"
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth="20"
                strokeDasharray={`${len} ${c}`}
                strokeDashoffset={dashOffset}
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xl font-black text-slate-900 dark:text-white tabular-nums">
            {total}
          </span>
          <span className="text-[10px] font-bold text-slate-500">عميل</span>
        </div>
      </div>
      <div className="flex-1 w-full space-y-2 text-xs">
        {slices.map((s) => (
          <div key={s.key} className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 font-bold text-slate-700 dark:text-slate-200">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: s.color }}
              />
              <span>{s.label}</span>
            </span>
            <span className="font-black text-slate-900 dark:text-white tabular-nums">
              {s.count} ({Math.round((s.count / total) * 100)}%)
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export const OwnerDashboardView: React.FC<OwnerDashboardViewProps> = ({
  clients,
  subscriptionRequests,
  ownerAuditLogs,
  trustedNowMs,
  brandName,
  defaultSupportPhone,
  onNotify,
  onOpenReports,
  onOpenOrders,
  onAppendOwnerAudit,
  onSaveClientRecord,
}) => {
  const [preset, setPreset] = useState<DashboardPeriodPreset>('current_month');
  const [customStart, setCustomStart] = useState(() => {
    const d = new Date(trustedNowMs);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-01`;
  });
  const [customEnd, setCustomEnd] = useState(() =>
    new Date(trustedNowMs).toISOString().slice(0, 10)
  );

  const [recordsMap, setRecordsMap] = useState<Record<string, Client360Record>>({});
  const [cachedSnapshot, setCachedSnapshot] = useState<OwnerDashboardSnapshot | null>(() =>
    loadLocalDashboardCache()
  );
  const [prefs, setPrefs] = useState<OwnerDashboardPrefs>(() =>
    loadLocalDashboardPrefs()
  );
  const [hydrating, setHydrating] = useState<boolean>(!loadLocalDashboardCache());
  const [refreshing, setRefreshing] = useState(false);
  const [hasLiveLoaded, setHasLiveLoaded] = useState(false);

  const [donutMode, setDonutMode] = useState<'status' | 'plan'>('status');
  const [customizeOpen, setCustomizeOpen] = useState(false);

  // Direct Action Modals
  const [paymentTarget, setPaymentTarget] = useState<{
    client: SaaSClientRecord;
    suggestedAmount: number;
  } | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('vodafone_cash');
  const [payRef, setPayRef] = useState('');
  const [payNote, setPayNote] = useState('');
  const [payBusy, setPayBusy] = useState(false);

  const [approveTarget, setApproveTarget] = useState<SaaSClientRecord | null>(null);
  const [extendTarget, setExtendTarget] = useState<SaaSClientRecord | null>(null);

  const firebasePricing = useMemo(() => loadLocalFirebasePricing(), []);
  const ownerWaPhone = useMemo(() => {
    const s = loadLocalReportSettings();
    return s.ownerWhatsappPhone || defaultSupportPhone || '';
  }, [defaultSupportPhone]);

  const hydrateAll = async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    try {
      const [cloudCache, cloudPrefs, c360] = await Promise.all([
        isManualRefresh ? Promise.resolve(null) : loadOwnerDashboardCache(),
        loadOwnerDashboardPrefs(),
        loadAllOwnerClient360(),
      ]);
      if (cloudCache && !hasLiveLoaded) setCachedSnapshot(cloudCache);
      setPrefs(cloudPrefs);
      setRecordsMap(c360);
      setHasLiveLoaded(true);

      const fresh = buildOwnerDashboardSnapshot({
        clients,
        recordsMap: c360,
        subscriptionRequests,
        ownerAuditLogs,
        preset,
        customStart,
        customEnd,
        trustedNowMs,
        firebasePricing,
      });
      setCachedSnapshot(fresh);
      if (preset === 'current_month') {
        void saveOwnerDashboardCache(fresh);
      }
      if (isManualRefresh) {
        onNotify('تم تحديث مؤشرات لوحة التحكم بنجاح.', 'success');
      }
    } finally {
      setHydrating(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    void hydrateAll(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const liveSnapshot = useMemo(() => {
    if (!hasLiveLoaded) return cachedSnapshot;
    return buildOwnerDashboardSnapshot({
      clients,
      recordsMap,
      subscriptionRequests,
      ownerAuditLogs,
      preset,
      customStart,
      customEnd,
      trustedNowMs,
      firebasePricing,
    });
  }, [
    hasLiveLoaded,
    cachedSnapshot,
    clients,
    recordsMap,
    subscriptionRequests,
    ownerAuditLogs,
    preset,
    customStart,
    customEnd,
    trustedNowMs,
    firebasePricing,
  ]);

  const snap = liveSnapshot;

  const maskMoney = (amount: number, currency = 'ج.م') =>
    prefs.hideAmounts ? '••••••' : `${formatNumber(amount)} ${currency}`;

  const toggleHideAmounts = async () => {
    const next: OwnerDashboardPrefs = {
      ...prefs,
      hideAmounts: !prefs.hideAmounts,
      updatedAt: new Date().toISOString(),
    };
    setPrefs(next);
    await saveOwnerDashboardPrefs(next);
  };

  const toggleCardVisibility = async (cardId: DashboardCardId) => {
    const isHidden = prefs.hiddenCards.includes(cardId);
    const hiddenCards = isHidden
      ? prefs.hiddenCards.filter((id) => id !== cardId)
      : [...prefs.hiddenCards, cardId];
    const next = { ...prefs, hiddenCards, updatedAt: new Date().toISOString() };
    setPrefs(next);
    await saveOwnerDashboardPrefs(next);
  };

  const moveCardOrder = async (cardId: DashboardCardId, dir: -1 | 1) => {
    const idx = prefs.cardOrder.indexOf(cardId);
    const targetIdx = idx + dir;
    if (idx === -1 || targetIdx < 0 || targetIdx >= prefs.cardOrder.length) return;
    const nextOrder = [...prefs.cardOrder];
    const [moved] = nextOrder.splice(idx, 1);
    nextOrder.splice(targetIdx, 0, moved);
    const next = { ...prefs, cardOrder: nextOrder, updatedAt: new Date().toISOString() };
    setPrefs(next);
    await saveOwnerDashboardPrefs(next);
  };

  const handleOpenQuickPayment = (clientId: string, suggestedAmount: number) => {
    const cli = clients.find((c) => c.id === clientId);
    if (!cli) return;
    setPaymentTarget({ client: cli, suggestedAmount });
    setPayAmount(String(Math.round(suggestedAmount)));
    setPayMethod('vodafone_cash');
    setPayRef('');
    setPayNote('');
  };

  const handleSaveQuickPayment = async () => {
    if (!paymentTarget) return;
    const amount = Number(payAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      onNotify('يرجى إدخال مبلغ دفع صحيح أكبر من صفر.', 'error');
      return;
    }
    setPayBusy(true);
    try {
      const existing =
        recordsMap[paymentTarget.client.id] ||
        createDefaultClient360(paymentTarget.client, trustedNowMs);
      const updated = recordQuickPaymentOnClient360({
        record: existing,
        amount,
        method: payMethod,
        referenceNumber: payRef,
        note: payNote,
        actor: OWNER_EMAIL,
        trustedNowMs,
      });
      const res = await saveOwnerClient360(paymentTarget.client, updated, {
        trustedNowMs,
      });
      const nextMap = { ...recordsMap, [paymentTarget.client.id]: res.record };
      setRecordsMap(nextMap);

      const refreshedSnap = buildOwnerDashboardSnapshot({
        clients,
        recordsMap: nextMap,
        subscriptionRequests,
        ownerAuditLogs,
        preset,
        customStart,
        customEnd,
        trustedNowMs,
        firebasePricing,
      });
      setCachedSnapshot(refreshedSnap);
      void saveOwnerDashboardCache(refreshedSnap);

      if (onAppendOwnerAudit) {
        await onAppendOwnerAudit(
          'تسجيل دفعة سريعة',
          paymentTarget.client.storeName,
          `${amount} ج.م — ${PAYMENT_METHOD_LABELS[payMethod]}`
        );
      }
      setPaymentTarget(null);
      onNotify('تم تسجيل الدفعة وتحديث مؤشرات اللوحة فوراً.', 'success');
    } finally {
      setPayBusy(false);
    }
  };

  const handleConfirmQuickApprove = async (options: {
    startMode: ApprovalStartMode;
    reason: string;
  }) => {
    if (!approveTarget || !onSaveClientRecord) {
      setApproveTarget(null);
      return;
    }
    const res = applyClientApprovalTransition(approveTarget, 'approved', {
      startMode: options.startMode,
      reason: options.reason,
      actor: OWNER_EMAIL,
      trustedNowMs,
    });
    await onSaveClientRecord(res.updatedClient, res.auditAction, res.auditDetails);
    setApproveTarget(null);
    onNotify(`تم اعتماد العميل "${approveTarget.storeName}" بنجاح.`, 'success');
  };

  const todayArabic = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('ar-EG', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(new Date(trustedNowMs));
    } catch {
      return new Date(trustedNowMs).toISOString().slice(0, 10);
    }
  }, [trustedNowMs]);

  const ownerWaHref = useMemo(
    () =>
      buildOwnerWhatsAppUrl(
        ownerWaPhone,
        snap?.whatsAppSummaryText || 'ملخص منصة المخزن الشامل'
      ),
    [ownerWaPhone, snap]
  );

  const renderCard = (cardId: DashboardCardId) => {
    if (!snap) return null;
    switch (cardId) {
      case 'revenue': {
        const up = snap.revenueChangePercent === null || snap.revenueChangePercent >= 0;
        return (
          <button
            key={cardId}
            type="button"
            onClick={onOpenReports}
            className="h-full flex flex-col justify-between text-right bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-emerald-400 p-4 transition-colors cursor-pointer"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-400">
                <Wallet className="w-4 h-4 text-emerald-600" />
                <span>إيراد الفترة</span>
              </div>
              <Sparkline values={snap.revenueSparkline} stroke="#059669" />
            </div>
            <div className="mt-2">
              <div className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                {maskMoney(snap.collectedTotal, snap.currency)}
              </div>
              <div className="mt-1 text-[11px] font-bold flex items-center gap-1">
                {up ? (
                  <span className="text-emerald-600 inline-flex items-center gap-0.5">
                    <TrendingUp className="w-3.5 h-3.5" />
                    {snap.revenueChangePercent === null
                      ? 'فترة جديدة'
                      : `+${snap.revenueChangePercent}% عن السابقة`}
                  </span>
                ) : (
                  <span className="text-rose-600 inline-flex items-center gap-0.5">
                    <TrendingDown className="w-3.5 h-3.5" />
                    {snap.revenueChangePercent}% عن السابقة
                  </span>
                )}
              </div>
            </div>
          </button>
        );
      }

      case 'overdue':
        return (
          <button
            key={cardId}
            type="button"
            onClick={onOpenReports}
            className="h-full flex flex-col justify-between text-right bg-white dark:bg-slate-900 rounded-2xl border border-rose-200/80 dark:border-rose-900/60 hover:border-rose-400 p-4 transition-colors cursor-pointer"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-rose-700 dark:text-rose-300">
                <CreditCard className="w-4 h-4" />
                <span>المتأخرون في السداد</span>
              </div>
              <Sparkline values={snap.overdueSparkline} stroke="#e11d48" />
            </div>
            <div className="mt-2">
              <div className="text-xl sm:text-2xl font-black text-rose-700 dark:text-rose-400 tabular-nums">
                {formatNumber(snap.overdueCount)} عميل
              </div>
              <div className="mt-1 text-[11px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                المستحق: {maskMoney(snap.overdueAmount, snap.currency)}
              </div>
            </div>
          </button>
        );

      case 'expiring':
        return (
          <button
            key={cardId}
            type="button"
            onClick={onOpenOrders}
            className="h-full flex flex-col justify-between text-right bg-white dark:bg-slate-900 rounded-2xl border border-amber-200/80 dark:border-amber-900/60 hover:border-amber-400 p-4 transition-colors cursor-pointer"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-300">
                <CalendarClock className="w-4 h-4" />
                <span>قريبو انتهاء الاشتراك</span>
              </div>
              <Sparkline values={snap.expiringSparkline} stroke="#d97706" />
            </div>
            <div className="mt-2">
              <div className="text-xl sm:text-2xl font-black text-amber-700 dark:text-amber-400 tabular-nums flex items-center gap-2">
                <span>{formatNumber(snap.expiring30Count)}</span>
                {snap.expiring7Count > 0 && (
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 font-black">
                    {snap.expiring7Count} خلال 7 أيام
                  </span>
                )}
              </div>
              <div className="mt-1 text-[11px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                متوقع: {maskMoney(snap.expectedRenewalTotal, snap.currency)}
              </div>
            </div>
          </button>
        );

      case 'active_clients':
        return (
          <button
            key={cardId}
            type="button"
            onClick={onOpenOrders}
            className="h-full flex flex-col justify-between text-right bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-blue-400 p-4 transition-colors cursor-pointer"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-400">
                <Users className="w-4 h-4 text-blue-600" />
                <span>العملاء النشطون</span>
              </div>
              <Sparkline values={snap.activeSparkline} stroke="#2563eb" />
            </div>
            <div className="mt-2">
              <div className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                {formatNumber(snap.activeClientsCount)} / {formatNumber(snap.totalClientsCount)}
              </div>
              <div className="mt-1 text-[11px] font-bold text-emerald-600">
                +{formatNumber(snap.newClientsInPeriod)} جديد في الفترة
              </div>
            </div>
          </button>
        );

      case 'pending_approval':
        return (
          <button
            key={cardId}
            type="button"
            onClick={onOpenOrders}
            className="h-full flex flex-col justify-between text-right bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-indigo-400 p-4 transition-colors cursor-pointer"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-400">
                <UserCheck className="w-4 h-4 text-indigo-600" />
                <span>بانتظار الاعتماد</span>
                {snap.pendingClientsCount > 0 && (
                  <span className="w-2 h-2 rounded-full bg-rose-600 animate-pulse" />
                )}
              </div>
              <Sparkline values={snap.pendingSparkline} stroke="#4f46e5" />
            </div>
            <div className="mt-2">
              <div className="text-xl sm:text-2xl font-black text-indigo-700 dark:text-indigo-400 tabular-nums">
                {formatNumber(snap.pendingClientsCount)} عميل
              </div>
              <div className="mt-1 text-[11px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                +{formatNumber(snap.newRequestsCount)} طلب اشتراك جديد
              </div>
            </div>
          </button>
        );

      case 'mrr':
        return (
          <button
            key={cardId}
            type="button"
            onClick={onOpenReports}
            className="h-full flex flex-col justify-between text-right bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-teal-400 p-4 transition-colors cursor-pointer"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-400">
                <Activity className="w-4 h-4 text-teal-600" />
                <span>MRR الشهري التقديري</span>
              </div>
              <Sparkline values={snap.mrrSparkline} stroke="#0d9488" />
            </div>
            <div className="mt-2">
              <div className="text-xl sm:text-2xl font-black text-teal-700 dark:text-teal-400 tabular-nums">
                {maskMoney(snap.estimatedMrr, snap.currency)}
              </div>
              <div className="mt-1 text-[11px] font-bold text-slate-500">
                للاشتراكات النشطة المدفوعة
              </div>
            </div>
          </button>
        );

      case 'profit_margin':
        return (
          <button
            key={cardId}
            type="button"
            onClick={onOpenReports}
            className="h-full flex flex-col justify-between text-right bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-emerald-400 p-4 transition-colors cursor-pointer"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-400">
                <BarChart3 className="w-4 h-4 text-emerald-600" />
                <span>هامش الربح</span>
              </div>
              <Sparkline values={snap.marginSparkline} stroke="#10b981" />
            </div>
            <div className="mt-2">
              <div className="text-xl sm:text-2xl font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                {snap.overallMarginPercent}%
              </div>
              <div className="mt-1 text-[11px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                صافي: {maskMoney(snap.monthlyProfitEgp, snap.currency)}
              </div>
            </div>
          </button>
        );

      case 'usage_alerts':
        return (
          <button
            key={cardId}
            type="button"
            onClick={onOpenReports}
            className="h-full flex flex-col justify-between text-right bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-orange-400 p-4 transition-colors cursor-pointer"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-400">
                <AlertTriangle className="w-4 h-4 text-orange-600" />
                <span>تنبيهات الاستهلاك</span>
              </div>
              <Sparkline values={snap.usageSparkline} stroke="#ea580c" />
            </div>
            <div className="mt-2">
              <div className="text-xl sm:text-2xl font-black text-orange-700 dark:text-orange-400 tabular-nums">
                {formatNumber(snap.usageAlerts80Count)} عميل
              </div>
              <div className="mt-1 text-[11px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                {formatNumber(snap.usageAlerts100Count)} تجاوز 100% من الحد
              </div>
            </div>
          </button>
        );
      default:
        return null;
    }
  };

  const visibleCardIds = prefs.cardOrder.filter(
    (id) => !prefs.hiddenCards.includes(id)
  );

  const hasActionItems =
    snap &&
    (snap.overdueRows.length > 0 ||
      snap.expiringRows.length > 0 ||
      snap.pendingClientIds.length > 0 ||
      snap.inactive14dRows.length > 0);

  const maxRev12 = Math.max(
    1,
    ...(snap?.revenueLast12Months.map((p) => p.amount) || [1])
  );
  const growthSeries = snap?.clientGrowth12Months || [];
  const maxGrowth = Math.max(1, ...growthSeries.map((g) => g.totalClients));

  return (
    <div dir="rtl" className="w-full space-y-5 text-xs">
      {/* Top Toolbar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            <span>لوحة المؤشرات</span>
          </h2>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-2">
            <span>{todayArabic}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Clock className="w-3 h-3" />
              آخر تحديث: {snap ? formatDateTimeArabic(snap.computedAt) : '—'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void hydrateAll(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-extrabold cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>تحديث</span>
          </button>
          <button
            type="button"
            onClick={() => void toggleHideAmounts()}
            data-testid="dashboard-hide-amounts-btn"
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl font-extrabold cursor-pointer border ${
              prefs.hideAmounts
                ? 'bg-slate-900 text-white border-transparent'
                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
            }`}
          >
            {prefs.hideAmounts ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>{prefs.hideAmounts ? 'إظهار الأرقام' : 'إخفاء الأرقام'}</span>
          </button>
          <button
            type="button"
            onClick={() => setCustomizeOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-extrabold cursor-pointer hover:bg-slate-50"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>ترتيب البطاقات</span>
          </button>
          <button
            type="button"
            onClick={onOpenReports}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold cursor-pointer"
          >
            <FileBarChart2 className="w-3.5 h-3.5" />
            <span>فتح التقرير الكامل</span>
          </button>
          <a
            href={ownerWaHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-green-600 hover:bg-green-700 text-white font-extrabold"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>ملخص واتساب</span>
          </a>
        </div>
      </div>

      {/* Period Selector */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'current_month', label: 'هذا الشهر' },
            { id: 'previous_month', label: 'الشهر السابق' },
            { id: 'last_30_days', label: 'آخر 30 يوماً' },
            { id: 'custom', label: 'مخصص' },
          ] as { id: DashboardPeriodPreset; label: string }[]
        ).map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setPreset(p.id)}
            className={`px-3.5 py-1.5 rounded-xl font-extrabold cursor-pointer border transition-colors ${
              preset === p.id
                ? 'bg-emerald-600 text-white border-transparent shadow-xs'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:bg-slate-50'
            }`}
          >
            {p.label}
          </button>
        ))}
        {preset === 'custom' && (
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold"
            />
            <span className="text-slate-400">إلى</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold"
            />
          </div>
        )}
      </div>

      {/* Skeleton Loading State */}
      {hydrating && !snap && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="h-28 rounded-2xl bg-slate-200/70 dark:bg-slate-800 animate-pulse"
            />
          ))}
        </div>
      )}

      {/* 8 Equal-Height Responsive KPI Cards */}
      {snap && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 items-stretch">
          {visibleCardIds.map((id) => renderCard(id))}
        </div>
      )}

      {/* "تحتاج تصرفك الآن" Section */}
      {snap && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              تحتاج تصرفك الآن
            </h3>
            {!hasActionItems && (
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200 font-black">
                <CheckCircle2 className="w-4 h-4" />
                <span>كل شيء على ما يرام ✓</span>
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
            {/* Overdue */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between font-black">
                <span className="text-rose-700 dark:text-rose-400">
                  متأخرون في السداد ({snap.overdueRows.length})
                </span>
                <button type="button" onClick={onOpenReports} className="text-[11px] text-blue-600 cursor-pointer">
                  عرض الكل
                </button>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 flex-1">
                {snap.overdueRows.length === 0 ? (
                  <div className="p-5 text-center text-emerald-700 font-bold">كل شيء على ما يرام ✓</div>
                ) : (
                  snap.overdueRows.slice(0, 5).map((row) => (
                    <div key={row.clientId} className="p-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-black text-slate-900 dark:text-white">{row.storeName}</div>
                        <div className="text-[11px] text-rose-600 font-bold tabular-nums">
                          {maskMoney(row.remainingDue, snap.currency)} · متأخر {row.overdueDays} يوم
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <a
                          href={buildQuickOverdueReminderUrl(row, snap.currency)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1.5 rounded-lg bg-green-600 hover:bg-green-700 text-white font-bold inline-flex items-center gap-1"
                        >
                          <MessageCircle className="w-3 h-3" />
                          <span>تذكير</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => handleOpenQuickPayment(row.clientId, row.remainingDue)}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                        >
                          تسجيل دفعة
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Expiring Soon */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between font-black">
                <span className="text-amber-800 dark:text-amber-300">
                  ينتهي اشتراكهم قريباً ({snap.expiringRows.length})
                </span>
                <button type="button" onClick={onOpenOrders} className="text-[11px] text-blue-600 cursor-pointer">
                  عرض الكل
                </button>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 flex-1">
                {snap.expiringRows.length === 0 ? (
                  <div className="p-5 text-center text-emerald-700 font-bold">كل شيء على ما يرام ✓</div>
                ) : (
                  snap.expiringRows.slice(0, 5).map((row) => {
                    const cli = clients.find((c) => c.id === row.clientId);
                    return (
                      <div key={row.clientId} className="p-3 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-black text-slate-900 dark:text-white">{row.storeName}</div>
                          <div className={`text-[11px] font-bold tabular-nums ${row.daysRemaining <= 7 ? 'text-rose-600' : 'text-amber-700'}`}>
                            متبقٍ {row.daysRemaining} يوم (ينتهي {row.endDate})
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <a
                            href={buildRenewalReminderUrl(
                              row.phone,
                              row.storeName,
                              row.contactName,
                              row.daysRemaining,
                              row.endDate,
                              row.expectedRenewalAmount
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1.5 rounded-lg bg-green-600 hover:bg-green-700 text-white font-bold"
                          >
                            رسالة تجديد
                          </a>
                          {cli && (
                            <button
                              type="button"
                              onClick={() => setExtendTarget(cli)}
                              className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
                            >
                              تمديد
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Pending Approval */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between font-black">
                <span className="text-indigo-700 dark:text-indigo-300">
                  بانتظار الاعتماد ({snap.pendingClientIds.length})
                </span>
                <button type="button" onClick={onOpenOrders} className="text-[11px] text-blue-600 cursor-pointer">
                  عرض الكل
                </button>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 flex-1">
                {snap.pendingClientIds.length === 0 ? (
                  <div className="p-5 text-center text-emerald-700 font-bold">كل شيء على ما يرام ✓</div>
                ) : (
                  snap.pendingClientIds.slice(0, 5).map((cid) => {
                    const cli = clients.find((c) => c.id === cid);
                    if (!cli) return null;
                    return (
                      <div key={cid} className="p-3 flex items-center justify-between gap-2">
                        <div>
                          <div className="font-black text-slate-900 dark:text-white">{cli.storeName}</div>
                          <div className="text-[11px] text-slate-500">{cli.contactName} · {cli.planName}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setApproveTarget(cli)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer"
                        >
                          اعتماد
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Inactive >= 14 days */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between font-black">
                <span className="text-orange-700 dark:text-orange-300">
                  لم يدخلوا منذ 14 يوماً ({snap.inactive14dRows.length})
                </span>
                <button type="button" onClick={onOpenReports} className="text-[11px] text-blue-600 cursor-pointer">
                  عرض الكل
                </button>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 flex-1">
                {snap.inactive14dRows.length === 0 ? (
                  <div className="p-5 text-center text-emerald-700 font-bold">كل شيء على ما يرام ✓</div>
                ) : (
                  snap.inactive14dRows.slice(0, 5).map((row) => (
                    <div key={row.clientId} className="p-3 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-black text-slate-900 dark:text-white">{row.storeName}</div>
                        <div className="text-[11px] text-orange-700 font-bold">{row.detail}</div>
                      </div>
                      <a
                        href={buildInactiveContactUrl(row.phone, row.storeName, row.contactName, row.daysInactive)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-green-600 hover:bg-green-700 text-white font-bold"
                      >
                        تواصل
                      </a>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3 Lightweight Charts */}
      {snap && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
          {/* Chart 1: 12-Month Revenue Bars */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between">
            <h3 className="text-sm font-black text-slate-900 dark:text-white mb-3">
              إيراد آخر 12 شهراً
            </h3>
            <div className="h-44 flex items-end gap-1.5">
              {snap.revenueLast12Months.map((p) => {
                const hPct = Math.max(4, Math.round((p.amount / maxRev12) * 100));
                return (
                  <div key={p.monthKey} className="flex-1 flex flex-col items-center gap-1 h-full justify-end" title={`${p.label}: ${formatNumber(p.amount)} ${snap.currency}`}>
                    <div
                      className="w-full rounded-t-md bg-emerald-500/85 hover:bg-emerald-600 transition-all"
                      style={{ height: `${p.amount > 0 ? hPct : 3}%` }}
                    />
                    <span className="text-[9px] text-slate-500 font-bold truncate max-w-full">
                      {p.label.slice(0, 3)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Chart 2: Clients Distribution Donut */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                توزيع العملاء
              </h3>
              <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-[10px] font-bold">
                <button
                  type="button"
                  onClick={() => setDonutMode('status')}
                  className={`px-2 py-1 rounded-md cursor-pointer ${donutMode === 'status' ? 'bg-white dark:bg-slate-700 shadow-xs' : ''}`}
                >
                  بالحالة
                </button>
                <button
                  type="button"
                  onClick={() => setDonutMode('plan')}
                  className={`px-2 py-1 rounded-md cursor-pointer ${donutMode === 'plan' ? 'bg-white dark:bg-slate-700 shadow-xs' : ''}`}
                >
                  بالباقة
                </button>
              </div>
            </div>
            <DonutChart
              slices={donutMode === 'status' ? snap.clientsByStatus : snap.clientsByPlan}
            />
          </div>

          {/* Chart 3: Client Growth Line */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between">
            <h3 className="text-sm font-black text-slate-900 dark:text-white mb-3">
              نمو عدد العملاء
            </h3>
            <div className="h-44 flex flex-col justify-between">
              <svg viewBox="0 0 320 130" className="w-full h-36 overflow-visible">
                <polyline
                  fill="none"
                  stroke="#2563eb"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={growthSeries
                    .map((g, i) => {
                      const x = (i / Math.max(1, growthSeries.length - 1)) * 300 + 10;
                      const y = 120 - (g.totalClients / maxGrowth) * 100;
                      return `${x.toFixed(1)},${y.toFixed(1)}`;
                    })
                    .join(' ')}
                />
                {growthSeries.map((g, i) => {
                  const x = (i / Math.max(1, growthSeries.length - 1)) * 300 + 10;
                  const y = 120 - (g.totalClients / maxGrowth) * 100;
                  return <circle key={g.monthKey} cx={x} cy={y} r="3.5" fill="#2563eb" />;
                })}
              </svg>
              <div className="flex justify-between text-[10px] font-bold text-slate-500">
                <span>{growthSeries[0]?.label || ''}</span>
                <span className="text-blue-700 dark:text-blue-400">
                  الإجمالي الحالي: {snap.totalClientsCount} عميل
                </span>
                <span>{growthSeries[growthSeries.length - 1]?.label || ''}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Recent 10 Activity Events */}
      {snap && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 font-black text-sm">
            أحدث الأنشطة (آخر 10 أحداث)
          </div>
          {snap.recentActivities.length === 0 ? (
            <div className="p-5 text-center text-slate-400 font-bold">لا توجد أحداث مسجلة بعد.</div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {snap.recentActivities.map((ev) => (
                <div key={ev.id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-black text-slate-900 dark:text-white">{ev.title}</span>
                    <span className="mx-2 text-slate-300">|</span>
                    <span className="text-slate-600 dark:text-slate-300">{ev.detail}</span>
                  </div>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {formatDateTimeArabic(ev.timestamp)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Card Customization Modal */}
      {customizeOpen && (
        <div
          dir="rtl"
          className="fixed inset-0 z-[130] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setCustomizeOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-black">إظهار / إخفاء وترتيب البطاقات</h4>
              <button type="button" onClick={() => setCustomizeOpen(false)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {prefs.cardOrder.map((id, idx) => {
                const visible = !prefs.hiddenCards.includes(id);
                return (
                  <div key={id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <label className="flex items-center gap-2 font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={visible}
                        onChange={() => void toggleCardVisibility(id)}
                        className="accent-emerald-600"
                      />
                      <span>{DASHBOARD_CARD_LABELS[id]}</span>
                    </label>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => void moveCardOrder(id, -1)}
                        className="p-1 rounded bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 disabled:opacity-40 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === prefs.cardOrder.length - 1}
                        onClick={() => void moveCardOrder(id, 1)}
                        className="p-1 rounded bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 disabled:opacity-40 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Quick Payment Modal */}
      {paymentTarget && (
        <div
          dir="rtl"
          className="fixed inset-0 z-[130] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPaymentTarget(null)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-black">تسجيل دفعة سريعة — {paymentTarget.client.storeName}</h4>
              <button type="button" onClick={() => setPaymentTarget(null)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <label className="block space-y-1">
              <span className="font-bold text-slate-600 dark:text-slate-300">المبلغ (ج.م)</span>
              <input
                type="number"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-black tabular-nums"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-bold text-slate-600 dark:text-slate-300">طريقة الدفع</span>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
              >
                {Object.entries(PAYMENT_METHOD_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>{lbl}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="font-bold text-slate-600 dark:text-slate-300">رقم العملية (اختياري)</span>
              <input
                type="text"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-bold text-slate-600 dark:text-slate-300">ملاحظة</span>
              <input
                type="text"
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setPaymentTarget(null)} className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold cursor-pointer">
                إلغاء
              </button>
              <button
                type="button"
                disabled={payBusy}
                onClick={() => void handleSaveQuickPayment()}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer disabled:opacity-60"
              >
                {payBusy ? 'جارٍ الحفظ...' : 'حفظ وتحديث المؤشرات'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reuse Phase 33 Approval Modal */}
      {approveTarget && (
        <OwnerApprovalModal
          targets={[approveTarget]}
          action="approved"
          brandName={brandName}
          onConfirm={handleConfirmQuickApprove}
          onClose={() => setApproveTarget(null)}
        />
      )}

      {/* Reuse Phase 33 Subscription Duration Modal */}
      {extendTarget && onSaveClientRecord && (
        <OwnerSubscriptionDurationModal
          client={extendTarget}
          trustedNowMs={trustedNowMs}
          actorName={OWNER_EMAIL}
          onSaveClient={async (updated, action, details) => {
            await onSaveClientRecord(updated, action, details);
            setExtendTarget(null);
          }}
          onNotify={onNotify}
          onClose={() => setExtendTarget(null)}
        />
      )}
    </div>
  );
};
