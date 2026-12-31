import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  RotateCcw,
  Save,
  Target,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  BudgetPlanConfig,
  CategoryId,
  Expense,
  Invoice,
  Product,
  SalesReturn,
} from '../types/store';
import { DEFAULT_BUDGET_PLAN } from '../data/seedData';
import { exportToExcel } from '../utils/excel';
import { formatCurrency, formatNumber } from '../utils/formatters';
import { BudgetStatus, evaluateMonthlyBudget } from '../utils/phase10';
import { useUnsavedChangesGuard } from '../utils/navigationGuard';

interface BudgetPlanningViewProps {
  products: Product[];
  invoices: Invoice[];
  salesReturns?: SalesReturn[];
  expenses: Expense[];
  budgetPlan?: BudgetPlanConfig;
  currency: string;
  canEdit: boolean;
  onSaveBudgetPlan: (plan: BudgetPlanConfig) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const STATUS_META: Record<
  BudgetStatus,
  { label: string; badgeClass: string; barClass: string }
> = {
  achieved: {
    label: 'محقق بالكامل',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    barClass: 'bg-emerald-500',
  },
  on_track: {
    label: 'قريب من الهدف',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    barClass: 'bg-amber-500',
  },
  behind: {
    label: 'متأخر عن الهدف',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    barClass: 'bg-rose-500',
  },
};

export const BudgetPlanningView: React.FC<BudgetPlanningViewProps> = ({
  products,
  invoices,
  salesReturns = [],
  expenses,
  budgetPlan,
  currency,
  canEdit,
  onSaveBudgetPlan,
  onNotify,
}) => {
  const initialPlan = useMemo(
    () => budgetPlan || DEFAULT_BUDGET_PLAN,
    [budgetPlan]
  );

  const [selectedMonth, setSelectedMonth] = useState<string>(
    initialPlan.month || new Date().toISOString().slice(0, 7)
  );
  const [draftPlan, setDraftPlan] = useState<BudgetPlanConfig>(initialPlan);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    setDraftPlan(initialPlan);
    setDirty(false);
  }, [initialPlan]);

  useUnsavedChangesGuard(dirty);

  const evaluation = useMemo(
    () =>
      evaluateMonthlyBudget({
        month: selectedMonth,
        products,
        invoices,
        salesReturns,
        expenses,
        budgetPlan: draftPlan,
      }),
    [selectedMonth, products, invoices, salesReturns, expenses, draftPlan]
  );

  const achievedCount = useMemo(
    () => evaluation.departments.filter((d) => d.status === 'achieved').length,
    [evaluation]
  );

  const handleDeptTargetChange = (
    category: CategoryId,
    field: 'salesTarget' | 'profitTarget',
    rawVal: string
  ) => {
    const val = Math.max(0, Number(rawVal) || 0);
    setDraftPlan((prev) => ({
      ...prev,
      departments: prev.departments.map((d) =>
        d.category === category ? { ...d, [field]: val } : d
      ),
    }));
    setDirty(true);
  };

  const handleExpenseLimitChange = (
    category: Expense['category'],
    rawVal: string
  ) => {
    const val = Math.max(0, Number(rawVal) || 0);
    setDraftPlan((prev) => ({
      ...prev,
      expenseCategoryLimits: prev.expenseCategoryLimits.map((l) =>
        l.category === category ? { ...l, monthlyLimit: val } : l
      ),
    }));
    setDirty(true);
  };

  const handleSave = () => {
    onSaveBudgetPlan({
      ...draftPlan,
      month: selectedMonth,
    });
    setDirty(false);
  };

  const handleResetDefaults = () => {
    const resetPlan: BudgetPlanConfig = {
      ...DEFAULT_BUDGET_PLAN,
      month: selectedMonth,
    };
    setDraftPlan(resetPlan);
    setDirty(true);
    onNotify('تمت استعادة مستهدفات الميزانية الافتراضية، اضغط حفظ لتثبيتها.', 'success');
  };

  const handleExportExcel = () => {
    const rows = evaluation.departments.map((d) => ({
      القسم: d.label,
      الشهر: evaluation.month,
      'هدف المبيعات': d.salesTarget,
      'المبيعات الفعلية': d.actualSales,
      'نسبة تحقق المبيعات %': d.salesPct,
      'هدف الربح': d.profitTarget,
      'الربح الفعلي': d.actualProfit,
      'نسبة تحقق الربح %': d.profitPct,
      الحالة: STATUS_META[d.status].label,
    }));
    exportToExcel(rows, 'الميزانية والتخطيط', `budget-plan-${evaluation.month}.xlsx`);
    onNotify('تم تصدير تقرير الميزانية الشهرية إلى Excel بنجاح.', 'success');
  };

  return (
    <div className="h-full flex flex-col gap-4 overflow-y-auto desktop-scroll pl-1">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-blue-100 p-4 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
            <Target className="w-5 h-5 text-blue-600" />
            <span>الميزانية والتخطيط الشهري</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            تحديد أهداف المبيعات والأرباح لكل قسم، ومتابعة حدود المصروفات الشهرية مع تنبيهات التجاوز الفورية
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 font-bold text-slate-700">
            <span>الشهر:</span>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="bg-transparent font-mono text-xs text-slate-900 focus:outline-none"
            />
          </label>

          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 font-bold hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-4 h-4 text-emerald-600" />
            <span>تصدير Excel</span>
          </button>

          {canEdit && (
            <>
              <button
                type="button"
                onClick={handleResetDefaults}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-600 font-bold hover:bg-slate-50 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>الافتراضي</span>
              </button>
              <button
                type="button"
                onClick={handleSave}
                data-testid="save-budget-plan-btn"
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-bold shadow-xs cursor-pointer ${
                  dirty
                    ? 'bg-blue-600 hover:bg-blue-700 text-white'
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                }`}
              >
                <Save className="w-4 h-4" />
                <span>{dirty ? 'حفظ التعديلات' : 'تم حفظ الخطة'}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Over-Budget Alert Banner */}
      {evaluation.overBudgetAlerts.length > 0 && (
        <div
          data-testid="budget-overrun-alert"
          className={`rounded-2xl border p-4 flex items-start gap-3 shrink-0 ${
            evaluation.isExpenseOverBudget
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <AlertTriangle
            className={`w-5 h-5 shrink-0 mt-0.5 ${
              evaluation.isExpenseOverBudget ? 'text-rose-600' : 'text-amber-600'
            }`}
          />
          <div className="space-y-1 text-xs">
            <div className="font-extrabold text-sm">
              {evaluation.isExpenseOverBudget
                ? 'تنبيه: تم تجاوز سقف ميزانية المصروفات الشهرية!'
                : 'تنبيه: المصروفات الشهرية تقترب من الحد الأقصى المعتمد'}
            </div>
            <ul className="list-disc pr-4 space-y-0.5">
              {evaluation.overBudgetAlerts.map((alertText, i) => (
                <li key={i}>{alertText}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Top 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 shrink-0">
        <div className="bg-white rounded-2xl border border-blue-100 p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>تحقيق مستهدف المبيعات</span>
            <TrendingUp className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-xl font-extrabold text-slate-900 tabular-nums">
            {formatCurrency(evaluation.totalActualSales, currency)}
          </div>
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-500 tabular-nums">
              المستهدف: {formatCurrency(evaluation.totalSalesTarget, currency)}
            </span>
            <span
              className={`font-extrabold tabular-nums ${
                evaluation.totalSalesPct >= 100
                  ? 'text-emerald-700'
                  : evaluation.totalSalesPct >= 70
                    ? 'text-amber-700'
                    : 'text-rose-700'
              }`}
            >
              {formatNumber(evaluation.totalSalesPct)}%
            </span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-blue-100 p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>تحقيق مستهدف صافي الربح</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl font-extrabold text-emerald-700 tabular-nums">
            {formatCurrency(evaluation.totalActualProfit, currency)}
          </div>
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-500 tabular-nums">
              المستهدف: {formatCurrency(evaluation.totalProfitTarget, currency)}
            </span>
            <span
              className={`font-extrabold tabular-nums ${
                evaluation.totalProfitPct >= 100
                  ? 'text-emerald-700'
                  : evaluation.totalProfitPct >= 70
                    ? 'text-amber-700'
                    : 'text-rose-700'
              }`}
            >
              {formatNumber(evaluation.totalProfitPct)}%
            </span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-blue-100 p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>استهلاك ميزانية المصروفات</span>
            <Wallet className="w-4 h-4 text-amber-600" />
          </div>
          <div
            className={`text-xl font-extrabold tabular-nums ${
              evaluation.isExpenseOverBudget
                ? 'text-rose-700'
                : evaluation.isExpenseNearLimit
                  ? 'text-amber-700'
                  : 'text-slate-900'
            }`}
          >
            {formatCurrency(evaluation.totalActualExpenses, currency)}
          </div>
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-500 tabular-nums">
              الحد الأقصى: {formatCurrency(evaluation.expenseTotalLimit, currency)}
            </span>
            <span
              className={`font-extrabold tabular-nums ${
                evaluation.isExpenseOverBudget
                  ? 'text-rose-700'
                  : evaluation.isExpenseNearLimit
                    ? 'text-amber-700'
                    : 'text-emerald-700'
              }`}
            >
              {formatNumber(evaluation.expenseUtilizationPct)}%
            </span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-blue-100 p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>الأقسام المحققة للهدف</span>
            <Target className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-xl font-extrabold text-slate-900 tabular-nums">
            {formatNumber(achievedCount)} من {formatNumber(evaluation.departments.length)}
          </div>
          <div className="text-[11px] text-slate-500">
            تقييم لحظي صافي بعد المرتجعات والخصومات
          </div>
        </div>
      </div>

      {/* Department Sales & Profit Targets Table */}
      <div className="bg-white rounded-2xl border border-blue-100 overflow-hidden shrink-0">
        <div className="px-4 py-3 bg-[#F4F8FF] border-b border-blue-100 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              أهداف المبيعات والربح حسب القسم ({evaluation.month})
            </h2>
            <p className="text-[11px] text-slate-500">
              عدّل المستهدفات مباشرة في الجدول ثم احفظ الخطة لمراقبة الأداء الفعلي
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs border-collapse">
            <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-4">القسم</th>
                <th className="py-2.5 px-3">هدف المبيعات</th>
                <th className="py-2.5 px-3 text-left">المبيعات الفعلية</th>
                <th className="py-2.5 px-3 w-44">نسبة تحقق المبيعات</th>
                <th className="py-2.5 px-3">هدف الربح</th>
                <th className="py-2.5 px-3 text-left">الربح الفعلي</th>
                <th className="py-2.5 px-3 text-left">نسبة الربح</th>
                <th className="py-2.5 px-4 text-center">الحالة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {evaluation.departments.map((dept) => {
                const meta = STATUS_META[dept.status];
                const barWidth = Math.min(100, Math.max(0, dept.salesPct));
                return (
                  <tr key={dept.category} className="hover:bg-blue-50/30">
                    <td className="py-2.5 px-4 font-bold text-slate-900 whitespace-nowrap">
                      {dept.label}
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="number"
                        min={0}
                        step={500}
                        disabled={!canEdit}
                        value={dept.salesTarget}
                        onChange={(e) =>
                          handleDeptTargetChange(dept.category, 'salesTarget', e.target.value)
                        }
                        aria-label={`هدف مبيعات ${dept.label}`}
                        className="w-28 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-left tabular-nums font-bold text-slate-800 disabled:bg-slate-50"
                      />
                    </td>
                    <td className="py-2.5 px-3 text-left tabular-nums font-bold text-slate-900">
                      {formatCurrency(dept.actualSales, currency)}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${meta.barClass}`}
                            style={{ width: `${barWidth}%` }}
                          />
                        </div>
                        <span className="tabular-nums font-bold text-slate-700 w-12 text-left">
                          {formatNumber(dept.salesPct)}%
                        </span>
                      </div>
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="number"
                        min={0}
                        step={100}
                        disabled={!canEdit}
                        value={dept.profitTarget}
                        onChange={(e) =>
                          handleDeptTargetChange(dept.category, 'profitTarget', e.target.value)
                        }
                        aria-label={`هدف ربح ${dept.label}`}
                        className="w-28 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-left tabular-nums font-bold text-slate-800 disabled:bg-slate-50"
                      />
                    </td>
                    <td className="py-2.5 px-3 text-left tabular-nums font-extrabold text-emerald-700">
                      {formatCurrency(dept.actualProfit, currency)}
                    </td>
                    <td className="py-2.5 px-3 text-left tabular-nums font-bold text-slate-700">
                      {formatNumber(dept.profitPct)}%
                    </td>
                    <td className="py-2.5 px-4 text-center whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-lg border text-[11px] font-extrabold ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Expense Monthly Budget Limits */}
      <div className="bg-white rounded-2xl border border-blue-100 overflow-hidden shrink-0">
        <div className="px-4 py-3 bg-[#F4F8FF] border-b border-blue-100 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              ميزانية المصروفات الشهرية وحدود التنبيه
            </h2>
            <p className="text-[11px] text-slate-500">
              يتم تنبيهك تلقائياً عند بلوغ نسبة الإنفاق المحددة أو تجاوز الحد الكلي أو أي بند مصروفات
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="flex items-center gap-1.5 font-bold text-slate-700">
              <span>سقف المصروفات الكلي:</span>
              <input
                type="number"
                min={0}
                step={500}
                disabled={!canEdit}
                value={draftPlan.expenseTotalLimit}
                onChange={(e) => {
                  setDraftPlan((prev) => ({
                    ...prev,
                    expenseTotalLimit: Math.max(0, Number(e.target.value) || 0),
                  }));
                  setDirty(true);
                }}
                className="w-28 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-left tabular-nums font-bold"
              />
            </label>

            <label className="flex items-center gap-1.5 font-bold text-slate-700">
              <span>التنبيه عند (%):</span>
              <input
                type="number"
                min={50}
                max={100}
                disabled={!canEdit}
                value={draftPlan.alertThresholdPct}
                onChange={(e) => {
                  setDraftPlan((prev) => ({
                    ...prev,
                    alertThresholdPct: Math.min(
                      100,
                      Math.max(50, Number(e.target.value) || 85)
                    ),
                  }));
                  setDirty(true);
                }}
                className="w-20 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-left tabular-nums font-bold"
              />
            </label>
          </div>
        </div>

        <div className="p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {evaluation.expenseCategories.map((expCat) => {
            const pct = Math.min(100, Math.max(0, expCat.utilizationPct));
            const statusText = expCat.overBudget
              ? 'تجاوز الحد'
              : expCat.nearLimit
                ? 'قارب الحد'
                : 'ضمن الميزانية';
            const badgeClass = expCat.overBudget
              ? 'bg-rose-50 text-rose-700 border-rose-200'
              : expCat.nearLimit
                ? 'bg-amber-50 text-amber-700 border-amber-200'
                : 'bg-emerald-50 text-emerald-700 border-emerald-200';
            const barClass = expCat.overBudget
              ? 'bg-rose-500'
              : expCat.nearLimit
                ? 'bg-amber-500'
                : 'bg-blue-600';

            return (
              <div
                key={expCat.category}
                className={`rounded-xl border p-3.5 space-y-2.5 ${
                  expCat.overBudget ? 'border-rose-200 bg-rose-50/30' : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-xs text-slate-900">{expCat.label}</span>
                  <span
                    className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${badgeClass}`}
                  >
                    {statusText}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-500">الحد الشهري:</span>
                  <input
                    type="number"
                    min={0}
                    step={250}
                    disabled={!canEdit}
                    value={expCat.limit}
                    onChange={(e) =>
                      handleExpenseLimitChange(expCat.category, e.target.value)
                    }
                    className="w-28 px-2 py-1 rounded-lg border border-slate-200 text-left tabular-nums font-bold text-slate-800"
                  />
                </div>

                <div className="space-y-1">
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${barClass}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] tabular-nums">
                    <span className="text-slate-600">
                      المصروف: <strong>{formatCurrency(expCat.actual, currency)}</strong>
                    </span>
                    <span
                      className={`font-bold ${
                        expCat.remaining < 0 ? 'text-rose-700' : 'text-emerald-700'
                      }`}
                    >
                      {expCat.remaining < 0
                        ? `زيادة ${formatCurrency(Math.abs(expCat.remaining), currency)}`
                        : `متبقي ${formatCurrency(expCat.remaining, currency)}`}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
