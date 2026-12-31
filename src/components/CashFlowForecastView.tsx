import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CalendarRange,
  CheckCircle2,
  Download,
  Save,
  Vault,
} from 'lucide-react';
import {
  BudgetPlanConfig,
  ChequeRecord,
  Customer,
  Employee,
  Expense,
  InstallmentPlan,
  Invoice,
  TreasuryTransaction,
} from '../types/store';
import { DEFAULT_BUDGET_PLAN } from '../data/seedData';
import { exportToExcel } from '../utils/excel';
import { formatCurrency, formatNumber } from '../utils/formatters';
import { computeCashFlowForecast } from '../utils/phase10';

interface CashFlowForecastViewProps {
  treasuryOpeningBalance: number;
  treasuryTransactions: TreasuryTransaction[];
  cheques: ChequeRecord[];
  installmentPlans: InstallmentPlan[];
  customers: Customer[];
  invoices: Invoice[];
  expenses: Expense[];
  employees: Employee[];
  budgetPlan?: BudgetPlanConfig;
  currency: string;
  canEdit: boolean;
  onSaveMinAlertBalance: (minBalance: number) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const CashFlowForecastView: React.FC<CashFlowForecastViewProps> = ({
  treasuryOpeningBalance,
  treasuryTransactions,
  cheques,
  installmentPlans,
  customers,
  invoices,
  expenses,
  employees,
  budgetPlan,
  currency,
  canEdit,
  onSaveMinAlertBalance,
  onNotify,
}) => {
  const savedThreshold =
    budgetPlan?.minTreasuryAlertBalance ?? DEFAULT_BUDGET_PLAN.minTreasuryAlertBalance;
  const [minThreshold, setMinThreshold] = useState<number>(savedThreshold);
  const [includeBaselineCashSales, setIncludeBaselineCashSales] = useState<boolean>(true);
  const [collectionRatePct, setCollectionRatePct] = useState<number>(60);
  const [payableRatePct, setPayableRatePct] = useState<number>(50);

  useEffect(() => {
    setMinThreshold(savedThreshold);
  }, [savedThreshold]);

  const forecast = useMemo(
    () =>
      computeCashFlowForecast({
        treasuryOpeningBalance,
        treasuryTransactions,
        cheques,
        installmentPlans,
        customers,
        invoices,
        expenses,
        employees,
        minTreasuryAlertBalance: minThreshold,
        includeBaselineCashSales,
        receivablesCollectionRatePct: collectionRatePct,
        payablesSettlementRatePct: payableRatePct,
      }),
    [
      treasuryOpeningBalance,
      treasuryTransactions,
      cheques,
      installmentPlans,
      customers,
      invoices,
      expenses,
      employees,
      minThreshold,
      includeBaselineCashSales,
      collectionRatePct,
      payableRatePct,
    ]
  );

  const chartMax = useMemo(() => {
    const vals = [
      minThreshold,
      forecast.startingBalance,
      ...forecast.weeks.map((w) => Math.max(0, w.closingBalance)),
    ];
    return Math.max(1000, ...vals);
  }, [forecast, minThreshold]);

  const handleExport = () => {
    const rows = forecast.weeks.map((w) => ({
      الأسبوع: w.label,
      من: w.startDate,
      إلى: w.endDate,
      'الرصيد الافتتاحي': w.openingBalance,
      'شيكات واردة': w.incomingCheques,
      'أقساط مستحقة': w.installmentsDue,
      'تحصيل عملاء': w.customerCollections,
      'مبيعات نقدية متوقعة': w.projectedCashSales,
      'شيكات صادرة': w.outgoingCheques,
      'سداد موردين': w.supplierPayables,
      'مصروفات ورواتب': w.fixedExpenses,
      'صافي التدفق': w.netFlow,
      'الرصيد الختامي': w.closingBalance,
      الحالة: w.belowThreshold ? 'تحت حد الأمان' : 'آمن',
    }));
    exportToExcel(rows, 'توقعات التدفق النقدي', 'cashflow-8weeks.xlsx');
    onNotify('تم تصدير جدول التدفق النقدي للـ 8 أسابيع إلى Excel.', 'success');
  };

  return (
    <div className="h-full flex flex-col gap-4 overflow-y-auto desktop-scroll pl-1">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-blue-100 p-4 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
            <CalendarRange className="w-5 h-5 text-blue-600" />
            <span>توقعات التدفق النقدي (الـ 8 أسابيع القادمة)</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            توقع أسبوعي للسيولة استناداً إلى الشيكات المستحقة والأقساط وديون العملاء والموردين والرواتب والمصروفات الثابتة
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 font-bold text-slate-700">
            <span>حد الأمان للخزينة:</span>
            <input
              type="number"
              min={0}
              step={1000}
              disabled={!canEdit}
              value={minThreshold}
              onChange={(e) => setMinThreshold(Math.max(0, Number(e.target.value) || 0))}
              className="w-28 bg-white border border-slate-200 rounded-lg px-2 py-0.5 text-left tabular-nums font-bold"
            />
          </label>

          {canEdit && (
            <button
              type="button"
              onClick={() => onSaveMinAlertBalance(minThreshold)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>حفظ الحد</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 font-bold hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-4 h-4 text-emerald-600" />
            <span>Excel</span>
          </button>
        </div>
      </div>

      {/* Alert or Healthy Banner */}
      {forecast.weeksWithAlert > 0 ? (
        <div
          data-testid="cashflow-low-alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 text-rose-900 p-4 flex items-start gap-3 shrink-0"
        >
          <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <div className="font-extrabold text-sm">
              تحذير سيولة: من المتوقع انخفاض الخزينة عن حد الأمان ({formatCurrency(forecast.minAlertBalance, currency)}) خلال {formatNumber(forecast.weeksWithAlert)} أسبوع
            </div>
            <div>
              أدنى رصيد متوقع سيكون في <strong>{forecast.lowestWeekLabel}</strong> بمبلغ{' '}
              <strong className="tabular-nums">
                {formatCurrency(forecast.lowestBalance, currency)}
              </strong>{' '}
              — يُنصح بتسريع تحصيل العملاء أو جدولة مدفوعات الموردين.
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-900 p-3.5 flex items-center gap-3 shrink-0 text-xs">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <div>
            <strong>وضع السيولة آمن:</strong> جميع الأسابيع الثمانية تظل أعلى من حد الأمان المحدد (
            {formatCurrency(forecast.minAlertBalance, currency)}).
          </div>
        </div>
      )}

      {/* Simulation Assumptions */}
      <div className="bg-white rounded-2xl border border-blue-100 p-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs shrink-0">
        <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
          <span className="font-bold text-slate-800">
            تضمين متوسط المبيعات النقدية (آخر 30 يوم)
          </span>
          <input
            type="checkbox"
            checked={includeBaselineCashSales}
            onChange={(e) => setIncludeBaselineCashSales(e.target.checked)}
            className="w-4 h-4 accent-blue-600"
          />
        </label>

        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
          <div className="flex justify-between font-bold text-slate-700">
            <span>تحصيل الذمم غير المجدولة (خلال 4 أسابيع)</span>
            <span className="tabular-nums text-blue-700">{collectionRatePct}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={collectionRatePct}
            onChange={(e) => setCollectionRatePct(Number(e.target.value))}
            className="w-full accent-blue-600 cursor-pointer"
          />
        </div>

        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
          <div className="flex justify-between font-bold text-slate-700">
            <span>سداد مستحقات الموردين غير المجدولة</span>
            <span className="tabular-nums text-amber-700">{payableRatePct}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={payableRatePct}
            onChange={(e) => setPayableRatePct(Number(e.target.value))}
            className="w-full accent-amber-600 cursor-pointer"
          />
        </div>
      </div>

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 shrink-0">
        <div className="bg-white rounded-2xl border border-blue-100 p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>رصيد الخزينة الحالي</span>
            <Vault className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-xl font-extrabold text-slate-900 tabular-nums">
            {formatCurrency(forecast.startingBalance, currency)}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-blue-100 p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>إجمالي التدفق الداخل (8 أسابيع)</span>
            <ArrowDownLeft className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl font-extrabold text-emerald-700 tabular-nums">
            {formatCurrency(forecast.totalProjectedInflow, currency)}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-blue-100 p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>إجمالي التدفق الخارج (8 أسابيع)</span>
            <ArrowUpRight className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-xl font-extrabold text-rose-700 tabular-nums">
            {formatCurrency(forecast.totalProjectedOutflow, currency)}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-blue-100 p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>الرصيد المتوقع نهاية الأسبوع 8</span>
            <CalendarRange className="w-4 h-4 text-indigo-600" />
          </div>
          <div
            className={`text-xl font-extrabold tabular-nums ${
              forecast.endingBalance < forecast.minAlertBalance
                ? 'text-rose-700'
                : 'text-slate-900'
            }`}
          >
            {formatCurrency(forecast.endingBalance, currency)}
          </div>
        </div>
      </div>

      {/* Visual 8-Week Balance Chart */}
      <div className="bg-white rounded-2xl border border-blue-100 p-4 space-y-3 shrink-0">
        <div className="flex items-center justify-between text-xs">
          <h2 className="font-extrabold text-slate-900">
            المسار المتوقع لرصيد الخزينة الأسبوعي مقابل حد الأمان
          </h2>
          <span className="text-slate-500 tabular-nums">
            الخط الأحمر المتقطع = حد التنبيه ({formatCurrency(minThreshold, currency)})
          </span>
        </div>

        <div className="relative h-44 flex items-end gap-2 pt-6 pb-2 border-b border-slate-200">
          {/* Threshold dashed line */}
          <div
            className="absolute inset-x-0 border-t-2 border-dashed border-rose-400 pointer-events-none"
            style={{
              bottom: `${Math.min(95, Math.max(4, (minThreshold / chartMax) * 100))}%`,
            }}
          />

          {forecast.weeks.map((w) => {
            const heightPct = Math.max(
              6,
              Math.min(100, (Math.max(0, w.closingBalance) / chartMax) * 100)
            );
            return (
              <div
                key={w.weekNumber}
                className="flex-1 flex flex-col items-center justify-end h-full gap-1.5"
              >
                <div className="text-[10px] font-bold tabular-nums text-slate-700">
                  {formatNumber(Math.round(w.closingBalance))}
                </div>
                <div
                  className={`w-full max-w-12 rounded-t-lg transition-all ${
                    w.belowThreshold ? 'bg-rose-500' : 'bg-blue-600'
                  }`}
                  style={{ height: `${heightPct}%` }}
                  title={`${w.label}: ${formatCurrency(w.closingBalance, currency)}`}
                />
              </div>
            );
          })}
        </div>
        <div className="flex gap-2 text-[11px] font-bold text-slate-600 text-center">
          {forecast.weeks.map((w) => (
            <div key={w.weekNumber} className="flex-1 truncate">
              {w.label}
            </div>
          ))}
        </div>
      </div>

      {/* Detailed 8-Week Table */}
      <div className="bg-white rounded-2xl border border-blue-100 overflow-hidden shrink-0">
        <div className="px-4 py-3 bg-[#F4F8FF] border-b border-blue-100 font-extrabold text-sm text-slate-900">
          تفصيل التدفقات النقدية للأسبوع 1 إلى الأسبوع 8
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs border-collapse">
            <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3">الأسبوع</th>
                <th className="py-2.5 px-3 text-left">افتتاحي</th>
                <th className="py-2.5 px-3 text-left">شيكات واردة</th>
                <th className="py-2.5 px-3 text-left">أقساط</th>
                <th className="py-2.5 px-3 text-left">تحصيل ومبيعات</th>
                <th className="py-2.5 px-3 text-left">شيكات صادرة</th>
                <th className="py-2.5 px-3 text-left">موردين</th>
                <th className="py-2.5 px-3 text-left">مصروفات ورواتب</th>
                <th className="py-2.5 px-3 text-left">صافي الحركة</th>
                <th className="py-2.5 px-3 text-left">الختامي</th>
                <th className="py-2.5 px-3 text-center">الحالة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {forecast.weeks.map((w) => (
                <tr
                  key={w.weekNumber}
                  className={w.belowThreshold ? 'bg-rose-50/40' : 'hover:bg-blue-50/30'}
                >
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <div className="font-bold text-slate-900">{w.label}</div>
                    <div className="text-[10px] text-slate-500 font-mono">
                      {w.startDate}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-left tabular-nums">
                    {formatNumber(w.openingBalance)}
                  </td>
                  <td className="py-2.5 px-3 text-left tabular-nums text-emerald-700">
                    {formatNumber(w.incomingCheques)}
                  </td>
                  <td className="py-2.5 px-3 text-left tabular-nums text-emerald-700">
                    {formatNumber(w.installmentsDue)}
                  </td>
                  <td className="py-2.5 px-3 text-left tabular-nums text-emerald-700">
                    {formatNumber(w.customerCollections + w.projectedCashSales)}
                  </td>
                  <td className="py-2.5 px-3 text-left tabular-nums text-rose-700">
                    {formatNumber(w.outgoingCheques)}
                  </td>
                  <td className="py-2.5 px-3 text-left tabular-nums text-rose-700">
                    {formatNumber(w.supplierPayables)}
                  </td>
                  <td className="py-2.5 px-3 text-left tabular-nums text-rose-700">
                    {formatNumber(w.fixedExpenses)}
                  </td>
                  <td
                    className={`py-2.5 px-3 text-left tabular-nums font-bold ${
                      w.netFlow >= 0 ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {w.netFlow >= 0 ? '+' : ''}
                    {formatNumber(w.netFlow)}
                  </td>
                  <td className="py-2.5 px-3 text-left tabular-nums font-extrabold text-slate-900">
                    {formatCurrency(w.closingBalance, currency)}
                  </td>
                  <td className="py-2.5 px-3 text-center whitespace-nowrap">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${
                        w.belowThreshold
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}
                    >
                      {w.belowThreshold ? 'تحت الحد' : 'آمن'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
