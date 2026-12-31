import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Briefcase,
  CalendarRange,
  CheckCircle2,
  Coins,
  Eye,
  EyeOff,
  RotateCcw,
  Save,
  Settings2,
  Target,
  TrendingUp,
  Users,
  Vault,
} from 'lucide-react';
import {
  ExecutiveWidgetConfig,
  ExecutiveWidgetId,
  NavTab,
  StoreState,
} from '../types/store';
import { DEFAULT_EXECUTIVE_WIDGETS } from '../data/seedData';
import { formatCurrency, formatNumber, isSameDay } from '../utils/formatters';
import {
  computeCashFlowForecast,
  computeDeepProfitability,
  evaluateMonthlyBudget,
  normalizeExecutiveWidgets,
} from '../utils/phase10';
import { computeCompanyValuation } from '../utils/valuation';

interface ExecutiveDashboardViewProps {
  store: StoreState;
  branchName: string;
  canEdit: boolean;
  onSaveWidgets: (widgets: ExecutiveWidgetConfig[]) => void;
  onNavigate: (tab: NavTab) => void;
}

const WIDGET_LABELS: Record<ExecutiveWidgetId, string> = {
  profit_summary: 'مكسب اليوم والشهر والمبيعات',
  cash_liquidity: 'السيولة المتاحة بالخزينة',
  receivables_payables: 'ما لي وما عليّ (الذمم)',
  share_price: 'سعر السهم وصافي قيمة المحل',
  top_alerts: 'أهم 3 تنبيهات عاجلة',
  budget_pulse: 'نبض الميزانية الشهرية',
  cashflow_risk: 'توقعات السيولة (8 أسابيع)',
  top_customer: 'أعلى عميل ربحية ومخاطر الائتمان',
};

export const ExecutiveDashboardView: React.FC<ExecutiveDashboardViewProps> = ({
  store,
  branchName,
  canEdit,
  onSaveWidgets,
  onNavigate,
}) => {
  const currency = store.settings.currency || 'ج.م';
  const [customizeOpen, setCustomizeOpen] = useState(false);

  const normalizedSaved = useMemo(
    () => normalizeExecutiveWidgets(store.settings.executiveWidgets),
    [store.settings.executiveWidgets]
  );
  const [draftWidgets, setDraftWidgets] =
    useState<ExecutiveWidgetConfig[]>(normalizedSaved);

  useEffect(() => {
    setDraftWidgets(normalizedSaved);
  }, [normalizedSaved]);

  const metrics = useMemo(() => {
    const now = new Date();
    const curMonth = now.toISOString().slice(0, 7);

    // Today sales & profit
    const todayInvoices = store.invoices.filter((i) => isSameDay(i.createdAt, now));
    const todaySales = todayInvoices.reduce((s, i) => s + i.total, 0);
    const todayCogs = todayInvoices.reduce(
      (s, i) => s + i.items.reduce((is, it) => is + it.purchasePrice * it.quantity, 0),
      0
    );
    const todayReturns = (store.salesReturns || []).filter((r) =>
      isSameDay(r.date, now)
    );
    const todayReturnsNet = todayReturns.reduce(
      (s, r) => s + Math.max(0, r.total - (r.taxAmount || 0)),
      0
    );
    const todayReturnsCogs = todayReturns.reduce(
      (s, r) => s + r.items.reduce((is, it) => is + it.purchasePrice * it.quantity, 0),
      0
    );
    const todayProfit =
      todayInvoices.reduce((s, i) => s + Math.max(0, i.subtotal - i.discount), 0) -
      todayCogs -
      (todayReturnsNet - todayReturnsCogs);

    // Month sales & profit
    const monthInvoices = store.invoices.filter(
      (i) => i.createdAt.slice(0, 7) === curMonth
    );
    const monthSales = monthInvoices.reduce((s, i) => s + i.total, 0);
    const monthNetExVat = monthInvoices.reduce(
      (s, i) => s + Math.max(0, i.subtotal - i.discount),
      0
    );
    const monthCogs = monthInvoices.reduce(
      (s, i) => s + i.items.reduce((is, it) => is + it.purchasePrice * it.quantity, 0),
      0
    );
    const monthReturns = (store.salesReturns || []).filter(
      (r) => r.date.slice(0, 7) === curMonth
    );
    const monthReturnsNet = monthReturns.reduce(
      (s, r) => s + Math.max(0, r.total - (r.taxAmount || 0)),
      0
    );
    const monthReturnsCogs = monthReturns.reduce(
      (s, r) => s + r.items.reduce((is, it) => is + it.purchasePrice * it.quantity, 0),
      0
    );
    const monthExpenses = store.expenses
      .filter((e) => e.date.slice(0, 7) === curMonth)
      .reduce((s, e) => s + e.amount, 0);
    const monthNetProfit =
      monthNetExVat - monthCogs - (monthReturnsNet - monthReturnsCogs) - monthExpenses;

    const val = computeCompanyValuation({
      products: store.products,
      customers: store.customers,
      invoices: store.invoices,
      salesReturns: store.salesReturns,
      purchaseInvoices: store.purchaseInvoices,
      purchaseReturns: store.purchaseReturns,
      treasuryOpeningBalance: store.treasuryOpeningBalance,
      treasuryTransactions: store.treasuryTransactions,
      ownerShares: store.ownerShares,
      partners: store.partners,
      otherLiabilities: store.otherLiabilities,
      valuationMethod: store.settings.inventoryValuationMethod,
      valuationMidpointPercent: store.settings.valuationMidpointPercent,
      goodwillAmount: store.settings.goodwillAmount,
    });

    const budget = evaluateMonthlyBudget({
      month: curMonth,
      products: store.products,
      invoices: store.invoices,
      salesReturns: store.salesReturns,
      expenses: store.expenses,
      budgetPlan: store.settings.budgetPlan,
    });

    const cashflow = computeCashFlowForecast({
      treasuryOpeningBalance: store.treasuryOpeningBalance,
      treasuryTransactions: store.treasuryTransactions,
      cheques: store.cheques,
      installmentPlans: store.installmentPlans,
      customers: store.customers,
      invoices: store.invoices,
      expenses: store.expenses,
      employees: store.employees,
      minTreasuryAlertBalance:
        store.settings.budgetPlan?.minTreasuryAlertBalance ?? 15000,
    });

    const deep = computeDeepProfitability({
      month: curMonth,
      products: store.products,
      customers: store.customers,
      invoices: store.invoices,
      salesReturns: store.salesReturns,
      receiptVouchers: store.receiptVouchers,
      installmentPlans: store.installmentPlans,
      purchaseInvoices: store.purchaseInvoices,
      purchaseReturns: store.purchaseReturns,
      customerProjects: store.customerProjects,
      payments: store.payments,
      expenses: store.expenses,
    });

    // Top 3 Urgent Alerts
    const alerts: { id: string; title: string; detail: string; tab: NavTab; tone: 'rose' | 'amber' }[] = [];
    const lowStockCount = store.products.filter((p) => p.stock <= p.minStock).length;
    if (lowStockCount > 0) {
      alerts.push({
        id: 'low-stock',
        title: `${formatNumber(lowStockCount)} أصناف وصلت لحد النواقص`,
        detail: 'اضغط لمراجعة طلبات الشراء أو تعديل المخزون',
        tab: 'inventory',
        tone: 'amber',
      });
    }
    const todayIso = now.toISOString().slice(0, 10);
    const overdueInstallments = store.installmentPlans
      .flatMap((p) => p.installments)
      .filter((inst) => inst.status !== 'paid' && inst.dueDate < todayIso).length;
    const pendingCheques = store.cheques.filter((c) => c.status === 'pending').length;
    if (overdueInstallments > 0 || pendingCheques > 0) {
      alerts.push({
        id: 'cheques-inst',
        title: `${formatNumber(overdueInstallments)} قسط متأخر و ${formatNumber(pendingCheques)} شيك معلق`,
        detail: 'مراجعة جدول الشيكات والأقساط المستحقة',
        tab: 'chequesInstallments',
        tone: overdueInstallments > 0 ? 'rose' : 'amber',
      });
    }
    if (cashflow.weeksWithAlert > 0) {
      alerts.push({
        id: 'cashflow-alert',
        title: `تحذير سيولة في ${cashflow.lowestWeekLabel}`,
        detail: `أدنى رصيد متوقع ${formatCurrency(cashflow.lowestBalance, currency)}`,
        tab: 'cashFlowForecast',
        tone: 'rose',
      });
    } else if (budget.overBudgetAlerts.length > 0) {
      alerts.push({
        id: 'budget-alert',
        title: 'تنبيه تجاوز ميزانية المصروفات',
        detail: budget.overBudgetAlerts[0],
        tab: 'budgetPlanning',
        tone: 'rose',
      });
    }
    const pendingOnline = (store.onlineOrders || []).filter(
      (o) => o.status === 'new'
    ).length;
    if (alerts.length < 3 && pendingOnline > 0) {
      alerts.push({
        id: 'online-orders',
        title: `${formatNumber(pendingOnline)} طلبات أونلاين جديدة بانتظار التجهيز`,
        detail: 'تحويل الطلب لفاتورة وتوصيل بضغطة واحدة',
        tab: 'onlineOrders',
        tone: 'amber',
      });
    }

    return {
      todaySales,
      todayProfit,
      monthSales,
      monthNetProfit,
      val,
      budget,
      cashflow,
      topCustomer: deep.topProfitableCustomers[0] || null,
      riskCustomer: deep.mostOverdueCustomers[0] || null,
      alerts: alerts.slice(0, 3),
    };
  }, [store, currency]);

  const toggleWidget = (id: ExecutiveWidgetId) => {
    setDraftWidgets((prev) =>
      prev.map((w) => (w.id === id ? { ...w, visible: !w.visible } : w))
    );
  };

  const moveWidget = (index: number, direction: -1 | 1) => {
    setDraftWidgets((prev) => {
      const targetIdx = index + direction;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[targetIdx];
      copy[targetIdx] = temp;
      return copy.map((w, idx) => ({ ...w, order: idx + 1 }));
    });
  };

  const handleSaveCustomize = () => {
    onSaveWidgets(draftWidgets.map((w, idx) => ({ ...w, order: idx + 1 })));
    setCustomizeOpen(false);
  };

  const handleResetWidgets = () => {
    setDraftWidgets(DEFAULT_EXECUTIVE_WIDGETS);
  };

  const activeWidgets = draftWidgets.filter((w) => w.visible);

  const renderWidget = (w: ExecutiveWidgetConfig) => {
    switch (w.id) {
      case 'profit_summary':
        return (
          <div
            key={w.id}
            data-widget-id={w.id}
            className="bg-white rounded-2xl border border-blue-100 p-5 flex flex-col justify-between gap-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500">
                كام كسبت النهاردة والشهر؟
              </span>
              <TrendingUp className="w-5 h-5 text-emerald-600" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-100">
                <div className="text-[11px] text-emerald-800 font-bold">ربح اليوم</div>
                <div className="text-lg font-extrabold text-emerald-700 tabular-nums mt-0.5">
                  {formatCurrency(metrics.todayProfit, currency)}
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                  مبيعات: {formatCurrency(metrics.todaySales, currency)}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-100">
                <div className="text-[11px] text-blue-800 font-bold">صافي ربح الشهر</div>
                <div
                  className={`text-lg font-extrabold tabular-nums mt-0.5 ${
                    metrics.monthNetProfit >= 0 ? 'text-blue-700' : 'text-rose-700'
                  }`}
                >
                  {formatCurrency(metrics.monthNetProfit, currency)}
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                  مبيعات: {formatCurrency(metrics.monthSales, currency)}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('profitLoss')}
              className="text-right text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
            >
              عرض قائمة الأرباح والخسائر الكاملة ←
            </button>
          </div>
        );

      case 'cash_liquidity':
        return (
          <div
            key={w.id}
            data-widget-id={w.id}
            className="bg-white rounded-2xl border border-blue-100 p-5 flex flex-col justify-between gap-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500">السيولة المتاحة الآن</span>
              <Vault className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <div className="text-2xl font-extrabold text-slate-900 tabular-nums">
                {formatCurrency(metrics.val.treasuryBalance, currency)}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                تكلفة البضاعة بالمخازن: {formatCurrency(metrics.val.inventoryCost, currency)}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('treasury')}
              className="text-right text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
            >
              فتح الخزينة والوردية ←
            </button>
          </div>
        );

      case 'receivables_payables': {
        const net = metrics.val.receivables - metrics.val.payables;
        return (
          <div
            key={w.id}
            data-widget-id={w.id}
            className="bg-white rounded-2xl border border-blue-100 p-5 flex flex-col justify-between gap-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500">ما لي وما عليّ</span>
              <Coins className="w-5 h-5 text-indigo-600" />
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-100">
                <div className="text-slate-600">لنا عند العملاء</div>
                <div className="text-base font-extrabold text-emerald-700 tabular-nums mt-0.5">
                  {formatCurrency(metrics.val.receivables, currency)}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-rose-50/70 border border-rose-100">
                <div className="text-slate-600">علينا للموردين والضرائب</div>
                <div className="text-base font-extrabold text-rose-700 tabular-nums mt-0.5">
                  {formatCurrency(metrics.val.payables, currency)}
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-500 tabular-nums">
                الصافي: <strong>{formatCurrency(net, currency)}</strong>
              </span>
              <button
                type="button"
                onClick={() => onNavigate('debtAging')}
                className="font-bold text-blue-600 hover:underline cursor-pointer"
              >
                أعمار الديون ←
              </button>
            </div>
          </div>
        );
      }

      case 'share_price':
        return (
          <div
            key={w.id}
            data-widget-id={w.id}
            className="bg-white rounded-2xl border border-blue-100 p-5 flex flex-col justify-between gap-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500">سعر السهم وقيمة المحل</span>
              <Briefcase className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <div className="text-2xl font-extrabold text-blue-700 tabular-nums">
                {formatCurrency(metrics.val.sharePrice, currency)}
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums">
                صافي قيمة المحل: {formatCurrency(metrics.val.companyEquity, currency)} ·{' '}
                {formatNumber(metrics.val.totalShares)} سهم
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('partnerReport')}
              className="text-right text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
            >
              التقرير الشهري للشركاء ←
            </button>
          </div>
        );

      case 'top_alerts':
        return (
          <div
            key={w.id}
            data-widget-id={w.id}
            className="bg-white rounded-2xl border border-blue-100 p-5 flex flex-col justify-between gap-3 md:col-span-2"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <span>أهم 3 تنبيهات تتطلب انتباهك</span>
              </span>
              <span className="text-[11px] text-slate-400">تحديث لحظي</span>
            </div>

            {metrics.alerts.length === 0 ? (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-100 text-xs text-emerald-800 flex items-center gap-2 font-bold">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>كل المؤشرات التشغيلية والمالية مستقرة تماماً اليوم.</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {metrics.alerts.map((al) => (
                  <button
                    key={al.id}
                    type="button"
                    onClick={() => onNavigate(al.tab)}
                    className={`text-right p-3 rounded-xl border transition-colors cursor-pointer ${
                      al.tone === 'rose'
                        ? 'bg-rose-50/70 border-rose-200 hover:bg-rose-100/70'
                        : 'bg-amber-50/70 border-amber-200 hover:bg-amber-100/70'
                    }`}
                  >
                    <div className="font-extrabold text-xs text-slate-900">{al.title}</div>
                    <div className="text-[11px] text-slate-600 mt-1">{al.detail}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        );

      case 'budget_pulse':
        return (
          <div
            key={w.id}
            data-widget-id={w.id}
            className="bg-white rounded-2xl border border-blue-100 p-5 flex flex-col justify-between gap-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500">نبض الميزانية الشهرية</span>
              <Target className="w-5 h-5 text-blue-600" />
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-slate-600">تحقق المبيعات المستهدفة</span>
                <strong className="tabular-nums text-blue-700">
                  {formatNumber(metrics.budget.totalSalesPct)}%
                </strong>
              </div>
              <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-600 rounded-full"
                  style={{
                    width: `${Math.min(100, Math.max(0, metrics.budget.totalSalesPct))}%`,
                  }}
                />
              </div>
              <div className="text-[11px] text-slate-500 tabular-nums">
                استهلاك المصروفات: {formatNumber(metrics.budget.expenseUtilizationPct)}% من السقف
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('budgetPlanning')}
              className="text-right text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
            >
              إدارة الميزانية والأهداف ←
            </button>
          </div>
        );

      case 'cashflow_risk':
        return (
          <div
            key={w.id}
            data-widget-id={w.id}
            className="bg-white rounded-2xl border border-blue-100 p-5 flex flex-col justify-between gap-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500">توقعات السيولة (8 أسابيع)</span>
              <CalendarRange className="w-5 h-5 text-indigo-600" />
            </div>
            <div>
              <div
                className={`text-lg font-extrabold tabular-nums ${
                  metrics.cashflow.weeksWithAlert > 0 ? 'text-rose-700' : 'text-emerald-700'
                }`}
              >
                أدنى رصيد: {formatCurrency(metrics.cashflow.lowestBalance, currency)}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {metrics.cashflow.weeksWithAlert > 0
                  ? `${metrics.cashflow.weeksWithAlert} أسابيع دون حد الأمان (${metrics.cashflow.lowestWeekLabel})`
                  : `جميع الأسابيع آمنة أعلى من ${formatCurrency(metrics.cashflow.minAlertBalance, currency)}`}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('cashFlowForecast')}
              className="text-right text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
            >
              تفاصيل الـ 8 أسابيع القادمة ←
            </button>
          </div>
        );

      case 'top_customer':
        return (
          <div
            key={w.id}
            data-widget-id={w.id}
            className="bg-white rounded-2xl border border-blue-100 p-5 flex flex-col justify-between gap-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500">تحليل العملاء السريع</span>
              <Users className="w-5 h-5 text-emerald-600" />
            </div>
            <div className="space-y-1.5 text-xs">
              <div>
                <span className="text-slate-500">الأعلى ربحية: </span>
                <strong className="text-slate-900">
                  {metrics.topCustomer?.customerName || '—'}
                </strong>
                {metrics.topCustomer && (
                  <span className="text-emerald-700 font-bold tabular-nums mr-1">
                    ({formatCurrency(metrics.topCustomer.netProfit, currency)})
                  </span>
                )}
              </div>
              <div>
                <span className="text-slate-500">الأكثر تأخراً: </span>
                <strong className="text-rose-700">
                  {metrics.riskCustomer?.customerName || 'لا يوجد متأخرين'}
                </strong>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('profitabilityDeep')}
              className="text-right text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
            >
              تحليل الربحية والائتمان ←
            </button>
          </div>
        );
    }
  };

  return (
    <div className="h-full flex flex-col gap-4 overflow-y-auto desktop-scroll pl-1">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-blue-100 p-4 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-lg font-extrabold text-slate-900">
            الداشبورد التنفيذي للمالك — {store.settings.storeName}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            شاشة موحدة مبسطة تعرض الربح والسيولة وما لك وما عليك والتنبيهات · النطاق: {branchName}
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          {canEdit && (
            <button
              type="button"
              onClick={() => setCustomizeOpen((prev) => !prev)}
              data-testid="toggle-widget-customizer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-blue-200 bg-blue-50 text-blue-700 font-bold hover:bg-blue-100 cursor-pointer"
            >
              <Settings2 className="w-4 h-4" />
              <span>{customizeOpen ? 'إغلاق التخصيص' : 'تخصيص الودجات'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 font-bold hover:bg-slate-50 cursor-pointer"
          >
            لوحة التحكم التفصيلية
          </button>
        </div>
      </div>

      {/* Widget Customizer Panel */}
      {customizeOpen && canEdit && (
        <div
          data-testid="executive-widget-customizer"
          className="bg-white rounded-2xl border border-blue-200 p-4 space-y-3 shrink-0"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">
                تخصيص البطاقات (إظهار / إخفاء / إعادة ترتيب)
              </h2>
              <p className="text-[11px] text-slate-500">
                تُحفظ تفضيلاتك في السحابة لتظهر بنفس الترتيب على كل أجهزتك
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={handleResetWidgets}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 font-bold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>الافتراضي</span>
              </button>
              <button
                type="button"
                onClick={handleSaveCustomize}
                data-testid="save-executive-widgets"
                className="inline-flex items-center gap-1 px-4 py-1.5 rounded-lg bg-blue-600 text-white font-bold cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>حفظ الترتيب</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
            {draftWidgets.map((w, idx) => (
              <div
                key={w.id}
                className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50/70"
              >
                <button
                  type="button"
                  onClick={() => toggleWidget(w.id)}
                  className="flex items-center gap-2 font-bold text-slate-800 cursor-pointer"
                >
                  {w.visible ? (
                    <Eye className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <EyeOff className="w-4 h-4 text-slate-400" />
                  )}
                  <span className={w.visible ? '' : 'line-through text-slate-400'}>
                    {WIDGET_LABELS[w.id]}
                  </span>
                </button>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveWidget(idx, -1)}
                    aria-label={`تحريك ${WIDGET_LABELS[w.id]} لأعلى`}
                    className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 disabled:opacity-40 cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === draftWidgets.length - 1}
                    onClick={() => moveWidget(idx, 1)}
                    aria-label={`تحريك ${WIDGET_LABELS[w.id]} لأسفل`}
                    className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 disabled:opacity-40 cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Cockpit Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 shrink-0">
        {activeWidgets.map((w) => renderWidget(w))}
      </div>
    </div>
  );
};
