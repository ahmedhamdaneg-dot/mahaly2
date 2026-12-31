import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpLeft,
  Award,
  Briefcase,
  Calendar,
  Package,
  Receipt,
  TrendingUp,
  Vault,
} from 'lucide-react';
import { CATEGORIES } from '../data/seedData';
import {
  CategoryId,
  Customer,
  Expense,
  Invoice,
  NavTab,
  PagePermission,
  Partner,
  Product,
  PurchaseInvoice,
  PurchaseReturn,
  SalesReturn,
  StockAdjustment,
  TreasuryTransaction,
} from '../types/store';
import {
  formatCurrency,
  formatNumber,
  formatTimeArabic,
  isSameDay,
} from '../utils/formatters';
import { roundMoney, computeCartLineCost } from '../utils/rounding';
import { computeCompanyValuation } from '../utils/valuation';
import { CategoryArtwork } from './CategoryArtwork';
import { InteractiveIconButton } from './InteractiveIconButton';
import { ProductArtworkIcon } from './ProductArtworkIcon';
import { useTenantCustomization } from '../context/TenantCustomizationContext';

interface DashboardViewProps {
  products: Product[];
  invoices: Invoice[];
  salesReturns?: SalesReturn[];
  purchaseInvoices: PurchaseInvoice[];
  purchaseReturns?: PurchaseReturn[];
  stockAdjustments?: StockAdjustment[];
  customers: Customer[];
  expenses: Expense[];
  treasuryOpeningBalance: number;
  treasuryTransactions: TreasuryTransaction[];
  ownerShares: number;
  partners: Partner[];
  otherLiabilities: number;
  valuationMethod?: 'cost' | 'sell' | 'midpoint';
  valuationMidpointPercent?: number;
  goodwillAmount?: number;
  currency: string;
  searchQuery: string;
  permissions?: Record<NavTab, PagePermission>;
  onNavigate: (tab: NavTab) => void;
  onSelectCategoryForPOS: (cat: CategoryId) => void;
  onSelectLowStockInventory: () => void;
  onViewInvoice: (invoice: Invoice) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  products,
  invoices,
  salesReturns = [],
  purchaseInvoices,
  purchaseReturns = [],
  stockAdjustments = [],
  customers,
  expenses,
  treasuryOpeningBalance,
  treasuryTransactions,
  ownerShares,
  partners,
  otherLiabilities,
  valuationMethod,
  valuationMidpointPercent,
  goodwillAmount,
  currency,
  searchQuery,
  permissions,
  onNavigate,
  onSelectCategoryForPOS,
  onSelectLowStockInventory,
  onViewInvoice,
}) => {
  const { canViewKpi, canViewSensitive } = useTenantCustomization();
  const canView = (tab: NavTab) => (permissions ? Boolean(permissions[tab]?.view) : true);
  const showTodaySales = canViewKpi('todaySales');
  const showMonthProfit =
    canView('profitLoss') && canViewSensitive('profits') && canViewKpi('monthNetProfit');
  const showTreasury =
    canView('treasury') && canViewSensitive('treasuryBalance') && canViewKpi('treasuryBalance');
  const showReceivablesPayables = canView('customers') && canViewKpi('receivablesPayables');
  const showSharePrice =
    canView('partners') && canViewSensitive('partnerShareData') && canViewKpi('sharePrice');
  const showProfitInChart = canView('profitLoss') && canViewSensitive('profits');
  const showWeeklyChart = canViewKpi('weeklyChart');
  const showLowStock = canViewKpi('lowStock');
  const showLatestTransactions = canViewKpi('latestTransactions');

  const stats = useMemo(() => {
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth();

    const todayInvoices = invoices.filter((inv) => isSameDay(inv.createdAt));
    const todayReturnsTotal = salesReturns
      .filter((r) => isSameDay(r.date))
      .reduce((s, r) => s + r.total, 0);
    const todaySales = roundMoney(
      Math.max(
        0,
        todayInvoices.reduce((sum, inv) => sum + inv.total, 0) - todayReturnsTotal
      )
    );

    const monthInvoices = invoices.filter((inv) => {
      const d = new Date(inv.createdAt);
      return d.getFullYear() === curYear && d.getMonth() === curMonth;
    });
    const monthReturns = salesReturns.filter((r) => {
      const d = new Date(r.date);
      return d.getFullYear() === curYear && d.getMonth() === curMonth;
    });
    const monthSales = roundMoney(
      Math.max(
        0,
        monthInvoices.reduce((s, inv) => s + inv.total, 0) -
          monthReturns.reduce((s, r) => s + r.total, 0)
      )
    );
    const monthNetRevenue = roundMoney(
      Math.max(
        0,
        monthInvoices.reduce(
          (s, inv) => s + Math.max(0, inv.subtotal - inv.discount),
          0
        ) -
          monthReturns.reduce(
            (s, r) => s + Math.max(0, r.total - (r.taxAmount || 0)),
            0
          )
      )
    );
    const monthCogs = roundMoney(
      Math.max(
        0,
        monthInvoices.reduce(
          (s, inv) =>
            s + inv.items.reduce((is, it) => is + computeCartLineCost(it), 0),
          0
        ) -
          monthReturns.reduce(
            (s, r) =>
              s + r.items.reduce((is, it) => is + computeCartLineCost(it), 0),
            0
          )
      )
    );
    const monthExpenses = roundMoney(
      expenses
        .filter((e) => {
          const d = new Date(e.date);
          return d.getFullYear() === curYear && d.getMonth() === curMonth;
        })
        .reduce((s, e) => s + e.amount, 0)
    );
    const monthAdjustmentVariance = roundMoney(
      stockAdjustments
        .filter((adj) => {
          const d = new Date(adj.date);
          return d.getFullYear() === curYear && d.getMonth() === curMonth;
        })
        .reduce((s, adj) => s + adj.totalVarianceValue, 0)
    );
    const monthNetProfit = roundMoney(
      monthNetRevenue - monthCogs - monthExpenses + monthAdjustmentVariance
    );

    const val = computeCompanyValuation({
      products,
      customers,
      invoices,
      salesReturns,
      purchaseInvoices,
      purchaseReturns,
      treasuryOpeningBalance,
      treasuryTransactions,
      ownerShares,
      partners,
      otherLiabilities,
      valuationMethod,
      valuationMidpointPercent,
      goodwillAmount,
    });
    const {
      treasuryBalance,
      receivables,
      payables,
      totalShares,
      sharePrice,
    } = val;

    const lowStockItems = products
      .filter((p) => p.stock <= p.minStock)
      .sort((a, b) => a.stock - b.stock);

    return {
      todaySales,
      todayCount: todayInvoices.length,
      monthSales,
      monthCount: monthInvoices.length,
      monthNetProfit,
      treasuryBalance,
      receivables,
      payables,
      sharePrice,
      totalShares,
      lowStockItems,
      totalProducts: products.length,
    };
  }, [
    invoices,
    salesReturns,
    purchaseInvoices,
    purchaseReturns,
    stockAdjustments,
    products,
    customers,
    expenses,
    treasuryOpeningBalance,
    treasuryTransactions,
    ownerShares,
    partners,
    otherLiabilities,
  ]);

  // 7-day Sales & Gross Profit trend
  const weeklyChart = useMemo(() => {
    const days: {
      label: string;
      sales: number;
      profit: number;
      isToday: boolean;
    }[] = [];
    const dayFormatter = new Intl.DateTimeFormat('ar-EG', { weekday: 'short' });

    for (let i = 6; i >= 0; i--) {
      const target = new Date();
      target.setDate(target.getDate() - i);
      const dayInvoices = invoices.filter((inv) => isSameDay(inv.createdAt, target));
      const dayReturns = salesReturns.filter((r) => isSameDay(r.date, target));
      const sales = roundMoney(
        Math.max(
          0,
          dayInvoices.reduce((s, inv) => s + inv.total, 0) -
            dayReturns.reduce((s, r) => s + r.total, 0)
        )
      );
      const netRev = roundMoney(
        Math.max(
          0,
          dayInvoices.reduce(
            (s, inv) => s + Math.max(0, inv.subtotal - inv.discount),
            0
          ) -
            dayReturns.reduce(
              (s, r) => s + Math.max(0, r.total - (r.taxAmount || 0)),
              0
            )
        )
      );
      const cogs = roundMoney(
        Math.max(
          0,
          dayInvoices.reduce(
            (s, inv) =>
              s + inv.items.reduce((is, it) => is + computeCartLineCost(it), 0),
            0
          ) -
            dayReturns.reduce(
              (s, r) =>
                s + r.items.reduce((is, it) => is + computeCartLineCost(it), 0),
              0
            )
        )
      );
      const dayExp = roundMoney(
        expenses
          .filter((e) => isSameDay(e.date, target))
          .reduce((s, e) => s + e.amount, 0)
      );
      const dayAdj = roundMoney(
        stockAdjustments
          .filter((adj) => isSameDay(adj.date, target))
          .reduce((s, adj) => s + adj.totalVarianceValue, 0)
      );
      days.push({
        label: dayFormatter.format(target),
        sales,
        profit: roundMoney(Math.max(0, netRev - cogs - dayExp + dayAdj)),
        isToday: i === 0,
      });
    }

    const maxVal = Math.max(
      ...days.map((d) => (showProfitInChart ? Math.max(d.sales, d.profit) : d.sales)),
      1000
    );
    return { days, maxVal };
  }, [invoices, salesReturns, expenses, stockAdjustments, showProfitInChart]);

  const chartPoints = useMemo(() => {
    const width = 560;
    const height = 165;
    const padX = 36;
    const padTop = 18;
    const padBottom = 16;
    const usableH = height - padTop - padBottom;
    const stepX = (width - padX * 2) / (weeklyChart.days.length - 1);

    return weeklyChart.days.map((d, idx) => {
      const x = padX + idx * stepX;
      const salesY =
        height - padBottom - (d.sales / weeklyChart.maxVal) * usableH;
      const profitY =
        height - padBottom - (d.profit / weeklyChart.maxVal) * usableH;
      return { x, salesY, profitY, ...d };
    });
  }, [weeklyChart]);

  const salesLinePath = useMemo(() => {
    if (chartPoints.length === 0) return '';
    return chartPoints.reduce((acc, pt, i, arr) => {
      if (i === 0) return `M ${pt.x} ${pt.salesY}`;
      const prev = arr[i - 1];
      const cx = (prev.x + pt.x) / 2;
      return `${acc} C ${cx} ${prev.salesY}, ${cx} ${pt.salesY}, ${pt.x} ${pt.salesY}`;
    }, '');
  }, [chartPoints]);

  const profitLinePath = useMemo(() => {
    if (chartPoints.length === 0) return '';
    return chartPoints.reduce((acc, pt, i, arr) => {
      if (i === 0) return `M ${pt.x} ${pt.profitY}`;
      const prev = arr[i - 1];
      const cx = (prev.x + pt.x) / 2;
      return `${acc} C ${cx} ${prev.profitY}, ${cx} ${pt.profitY}, ${pt.x} ${pt.profitY}`;
    }, '');
  }, [chartPoints]);

  const topSellingProducts = useMemo(() => {
    const map = new Map<
      string,
      {
        id: string;
        name: string;
        qty: number;
        revenue: number;
        artwork: Product['artwork'];
        unit: string;
      }
    >();
    invoices.forEach((inv) => {
      inv.items.forEach((it) => {
        const prev = map.get(it.productId) || {
          id: it.productId,
          name: it.name,
          qty: 0,
          revenue: 0,
          artwork: it.artwork,
          unit: it.unit,
        };
        prev.qty += it.quantity;
        prev.revenue += it.sellPrice * it.quantity;
        map.set(it.productId, prev);
      });
    });
    salesReturns.forEach((ret) => {
      ret.items.forEach((it) => {
        const prev = map.get(it.productId);
        if (prev) {
          prev.qty = Math.max(0, prev.qty - it.quantity);
          prev.revenue = Math.max(0, prev.revenue - it.lineTotal);
        }
      });
    });
    return Array.from(map.values())
      .filter((p) => p.qty > 0 || p.revenue > 0)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);
  }, [invoices, salesReturns]);

  const recentInvoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? invoices.filter(
          (inv) =>
            inv.customerName.toLowerCase().includes(q) ||
            String(inv.invoiceNumber).includes(q)
        )
      : invoices;
    return list.slice(0, 5);
  }, [invoices, searchQuery]);

  return (
    <div className="space-y-5 pb-4">
      {/* Page Title */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">لوحة التحكم الشاملة</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            نظرة تنفيذية فورية على المبيعات، الأرباح، الخزينة، الديون، وسعر السهم
          </p>
        </div>
      </div>

      {/* Primary KPI Grid (6 Executive Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
        {/* 1. Today's Sales */}
        <div className="bg-white rounded-xl border border-blue-100 p-4 shadow-[0_2px_10px_rgba(37,99,235,0.04)] flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-[11px] font-semibold text-slate-500">مبيعات اليوم</span>
              <div
                className={`text-lg font-extrabold tabular-nums mt-1 ${
                  showTodaySales ? 'text-emerald-600' : 'text-slate-400'
                }`}
              >
                {showTodaySales ? formatCurrency(stats.todaySales, currency) : 'محجوب'}
              </div>
            </div>
            <InteractiveIconButton
              onClick={() => canView('invoices') && onNavigate('invoices')}
              title="سجل الفواتير"
              className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 hover:bg-emerald-100 shrink-0"
            >
              <Receipt className="w-4 h-4" />
            </InteractiveIconButton>
          </div>
          <div className="mt-2.5 pt-2 border-t border-slate-100 text-[11px] text-slate-500 tabular-nums">
            {formatNumber(stats.todayCount)} فاتورة اليوم
          </div>
        </div>

        {/* 2. Month Sales */}
        <div className="bg-white rounded-xl border border-blue-100 p-4 shadow-[0_2px_10px_rgba(37,99,235,0.04)] flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-[11px] font-semibold text-slate-500">مبيعات الشهر</span>
              <div className="text-lg font-extrabold text-blue-700 tabular-nums mt-1">
                {formatCurrency(stats.monthSales, currency)}
              </div>
            </div>
            <InteractiveIconButton
              onClick={() => canView('salesAnalytics') && onNavigate('salesAnalytics')}
              title="تحليل المبيعات"
              className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100 shrink-0"
            >
              <Calendar className="w-4 h-4" />
            </InteractiveIconButton>
          </div>
          <div className="mt-2.5 pt-2 border-t border-slate-100 text-[11px] text-slate-500 tabular-nums">
            {formatNumber(stats.monthCount)} فاتورة هذا الشهر
          </div>
        </div>

        {/* 3. Month Net Profit */}
        <div className="bg-white rounded-xl border border-blue-100 p-4 shadow-[0_2px_10px_rgba(37,99,235,0.04)] flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-[11px] font-semibold text-slate-500">صافي ربح الشهر</span>
              <div
                className={`text-lg font-extrabold tabular-nums mt-1 ${
                  showMonthProfit
                    ? stats.monthNetProfit >= 0
                      ? 'text-emerald-600'
                      : 'text-rose-600'
                    : 'text-slate-400'
                }`}
              >
                {showMonthProfit
                  ? formatCurrency(stats.monthNetProfit, currency)
                  : 'محجوب'}
              </div>
            </div>
            <InteractiveIconButton
              onClick={() => canView('profitLoss') && onNavigate('profitLoss')}
              title="الأرباح والخسائر"
              className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 hover:bg-emerald-100 shrink-0"
            >
              <TrendingUp className="w-4 h-4" />
            </InteractiveIconButton>
          </div>
          <div className="mt-2.5 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
            {showMonthProfit
              ? stats.monthNetProfit >= 0
                ? 'أداء ربحي موجب'
                : 'صافي خسارة'
              : 'محجوب حسب صلاحيات العميل'}
          </div>
        </div>

        {/* 4. Treasury Balance */}
        <div className="bg-white rounded-xl border border-blue-100 p-4 shadow-[0_2px_10px_rgba(37,99,235,0.04)] flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-[11px] font-semibold text-slate-500">رصيد الخزينة</span>
              <div
                className={`text-lg font-extrabold tabular-nums mt-1 ${
                  showTreasury ? 'text-slate-900' : 'text-slate-400'
                }`}
              >
                {showTreasury
                  ? formatCurrency(stats.treasuryBalance, currency)
                  : 'محجوب'}
              </div>
            </div>
            <InteractiveIconButton
              onClick={() => canView('treasury') && onNavigate('treasury')}
              title="الخزينة"
              className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100 shrink-0"
            >
              <Vault className="w-4 h-4" />
            </InteractiveIconButton>
          </div>
          <div className="mt-2.5 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
            السيولة النقدية الحالية
          </div>
        </div>

        {/* 5. Receivables & Payables */}
        <button
          type="button"
          onClick={() => canView('customers') && onNavigate('customers')}
          className="text-right bg-white rounded-xl border border-blue-100 hover:border-blue-300 p-4 shadow-[0_2px_10px_rgba(37,99,235,0.04)] flex flex-col justify-between transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500">ما لنا / ما علينا</span>
            <ArrowDownLeft className="w-4 h-4 text-blue-600" />
          </div>
          {showReceivablesPayables ? (
            <div className="mt-1.5 space-y-1 text-xs tabular-nums">
              <div className="flex justify-between">
                <span className="text-emerald-700 font-semibold">لنا:</span>
                <strong className="text-emerald-700">
                  {formatCurrency(stats.receivables, currency)}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-rose-700 font-semibold">علينا:</span>
                <strong className="text-rose-700">
                  {formatCurrency(stats.payables, currency)}
                </strong>
              </div>
            </div>
          ) : (
            <div className="mt-1.5">
              <div className="text-lg font-extrabold text-slate-400">محجوب</div>
              <div className="mt-1 text-[11px] text-slate-500">محجوب حسب صلاحيات العميل</div>
            </div>
          )}
        </button>

        {/* 6. Share Price */}
        <button
          type="button"
          onClick={() => canView('partners') && onNavigate('partners')}
          className="text-right bg-white rounded-xl border border-blue-100 hover:border-blue-300 p-4 shadow-[0_2px_10px_rgba(37,99,235,0.04)] flex flex-col justify-between transition-colors cursor-pointer"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-[11px] font-semibold text-slate-500">سعر السهم الحالي</span>
              <div
                className={`text-lg font-extrabold tabular-nums mt-1 ${
                  showSharePrice ? 'text-indigo-700' : 'text-slate-400'
                }`}
              >
                {showSharePrice
                  ? formatCurrency(stats.sharePrice, currency)
                  : 'محجوب'}
              </div>
            </div>
            <span className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 inline-flex items-center justify-center shrink-0">
              <Briefcase className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2.5 pt-2 border-t border-slate-100 text-[11px] text-slate-500 tabular-nums">
            {showSharePrice
              ? `${formatNumber(stats.totalShares)} سهم إجمالي`
              : 'محجوب حسب صلاحيات العميل'}
          </div>
        </button>
      </div>

      {/* Categories Section */}
      {canView('pos') && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-bold text-slate-900">أقسام المتجر والمهن</h2>
            <span className="text-xs text-slate-500">
              اضغط على أي قسم للانتقال مباشرة إلى نقطة البيع
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
            {CATEGORIES.map((cat) => {
              const count = products.filter((p) => p.category === cat.id).length;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onSelectCategoryForPOS(cat.id)}
                  className="group bg-white rounded-xl border border-blue-100 hover:border-blue-400 hover:shadow-md p-3.5 flex flex-col items-center text-center transition-all duration-150 cursor-pointer"
                >
                  <div className="transform transition-transform duration-150 group-hover:scale-105">
                    <CategoryArtwork category={cat.id} className="w-14 h-14" />
                  </div>
                  <span className="mt-2.5 text-xs font-bold text-slate-800 group-hover:text-blue-700">
                    {cat.label}
                  </span>
                  <span className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                    {formatNumber(count)} أصناف
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Middle Split: Dual Chart (Sales & Profit) + Low Stock Alerts */}
      {(showWeeklyChart || showLowStock) && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Dual Sales & Profit Chart */}
        {showWeeklyChart && (
        <div className={`${showLowStock ? 'lg:col-span-7' : 'lg:col-span-12'} bg-white rounded-xl border border-blue-100 p-4 shadow-[0_2px_10px_rgba(37,99,235,0.04)] flex flex-col`}>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {showProfitInChart
                  ? 'رسم بياني للمبيعات والأرباح (آخر ٧ أيام)'
                  : 'رسم بياني للمبيعات اليومية (آخر ٧ أيام)'}
              </h2>
              <div className="flex items-center gap-4 text-[11px] mt-1">
                <span className="inline-flex items-center gap-1.5 text-blue-700 font-bold">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                  المبيعات اليومية
                </span>
                {showProfitInChart && (
                  <span className="inline-flex items-center gap-1.5 text-emerald-700 font-bold">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                    صافي الربح اليومي
                  </span>
                )}
              </div>
            </div>

            {canView('reports') && (
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="text-xs font-semibold text-blue-600 hover:text-blue-800 whitespace-nowrap cursor-pointer"
              >
                التقارير الكاملة
              </button>
            )}
          </div>

          <div className="flex-1 flex flex-col justify-end min-h-[205px]">
            <svg viewBox="0 0 560 190" className="w-full h-48 overflow-visible">
              <defs>
                <linearGradient id="dashSalesGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.85" />
                  <stop offset="100%" stopColor="#2563EB" stopOpacity="0.4" />
                </linearGradient>
                <linearGradient id="dashProfitGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10B981" stopOpacity="0.9" />
                  <stop offset="100%" stopColor="#059669" stopOpacity="0.45" />
                </linearGradient>
              </defs>

              {[35, 75, 115, 150].map((yLine) => (
                <line
                  key={yLine}
                  x1="20"
                  y1={yLine}
                  x2="540"
                  y2={yLine}
                  stroke="#EFF6FF"
                  strokeWidth="1.5"
                />
              ))}

              {/* Dual Bars per day */}
              {chartPoints.map((pt, idx) => {
                const salesBarTop = Math.min(pt.salesY, 148);
                const salesBarH = Math.max(150 - salesBarTop, 4);
                const profitBarTop = Math.min(pt.profitY, 148);
                const profitBarH = Math.max(150 - profitBarTop, 4);
                return (
                  <g key={idx}>
                    <rect
                      x={showProfitInChart ? pt.x - 14 : pt.x - 7}
                      y={salesBarTop}
                      width={showProfitInChart ? 12 : 14}
                      height={salesBarH}
                      rx="4"
                      fill="url(#dashSalesGrad)"
                    />
                    {showProfitInChart && (
                      <rect
                        x={pt.x + 2}
                        y={profitBarTop}
                        width={12}
                        height={profitBarH}
                        rx="4"
                        fill="url(#dashProfitGrad)"
                      />
                    )}
                    <text
                      x={pt.x}
                      y="174"
                      textAnchor="middle"
                      className="fill-slate-500 text-[11px] font-medium"
                    >
                      {pt.label}
                    </text>
                  </g>
                );
              })}

              {/* Trend Curves */}
              {salesLinePath && (
                <path
                  d={salesLinePath}
                  fill="none"
                  stroke="#2563EB"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
              )}
              {showProfitInChart && profitLinePath && (
                <path
                  d={profitLinePath}
                  fill="none"
                  stroke="#10B981"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
              )}

              {chartPoints.map((pt, idx) => (
                <g key={`dots-${idx}`}>
                  <circle
                    cx={pt.x}
                    cy={pt.salesY}
                    r="4"
                    fill="#2563EB"
                    stroke="#FFFFFF"
                    strokeWidth="1.5"
                  />
                  {showProfitInChart && (
                    <circle
                      cx={pt.x}
                      cy={pt.profitY}
                      r="3.5"
                      fill="#10B981"
                      stroke="#FFFFFF"
                      strokeWidth="1.5"
                    />
                  )}
                  <title>
                    {showProfitInChart
                      ? `${pt.label}: مبيعات ${formatCurrency(
                          pt.sales,
                          currency
                        )} · ربح ${formatCurrency(pt.profit, currency)}`
                      : `${pt.label}: مبيعات ${formatCurrency(pt.sales, currency)}`}
                  </title>
                </g>
              ))}
            </svg>
          </div>
        </div>
        )}

        {/* Low Stock Alerts List */}
        {showLowStock && (
        <div className={`${showWeeklyChart ? 'lg:col-span-5' : 'lg:col-span-12'} bg-white rounded-xl border border-amber-200/80 p-4 shadow-[0_2px_10px_rgba(217,119,6,0.05)] flex flex-col`}>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 inline-flex items-center justify-center">
                <AlertTriangle className="w-4 h-4" />
              </span>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  تنبيهات نقص المخزون ({formatNumber(stats.lowStockItems.length)})
                </h2>
                <p className="text-[11px] text-slate-500">
                  من إجمالي {formatNumber(stats.totalProducts)} صنف
                </p>
              </div>
            </div>

            {canView('inventory') && (
              <button
                type="button"
                onClick={onSelectLowStockInventory}
                className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 hover:text-amber-900 cursor-pointer"
              >
                <span>عرض الكل</span>
                <ArrowUpLeft className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {stats.lowStockItems.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-xs text-emerald-700 py-8 gap-2">
              <Package className="w-8 h-8 opacity-70" />
              <span>جميع الأصناف متوفرة بكميات آمنة</span>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 overflow-y-auto max-h-52 desktop-scroll">
              {stats.lowStockItems.slice(0, 6).map((p) => (
                <div
                  key={p.id}
                  className="py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ProductArtworkIcon artwork={p.artwork} className="w-7 h-7 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-bold text-slate-800 truncate">{p.name}</div>
                      <div className="text-[10px] text-slate-400 tabular-nums">
                        حد الطلب: {formatNumber(p.minStock)} {p.unit}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-md font-extrabold tabular-nums shrink-0 ${
                      p.stock === 0
                        ? 'bg-rose-50 text-rose-700'
                        : 'bg-amber-50 text-amber-800'
                    }`}
                  >
                    {p.stock === 0 ? 'نفذت' : `${formatNumber(p.stock)} ${p.unit}`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
        )}
      </div>
      )}

      {/* Bottom Split: Top Selling Products + Recent Transactions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Top Selling Products */}
        <div className={`${showLatestTransactions ? 'lg:col-span-6' : 'lg:col-span-12'} bg-white rounded-xl border border-blue-100 p-4 shadow-[0_2px_10px_rgba(37,99,235,0.04)] flex flex-col`}>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-blue-600" />
              <h2 className="text-base font-bold text-slate-900">أكثر الأصناف مبيعاً</h2>
            </div>
            {canView('salesAnalytics') && (
              <button
                type="button"
                onClick={() => onNavigate('salesAnalytics')}
                className="text-xs font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
              >
                تحليل الأصناف
              </button>
            )}
          </div>

          {topSellingProducts.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              لا توجد مبيعات مسجلة بعد
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {topSellingProducts.map((item, idx) => (
                <div
                  key={item.id}
                  className="py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-full bg-blue-50 text-blue-700 font-extrabold inline-flex items-center justify-center shrink-0 tabular-nums">
                      {formatNumber(idx + 1)}
                    </span>
                    <ProductArtworkIcon artwork={item.artwork} className="w-7 h-7 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-bold text-slate-800 truncate">{item.name}</div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        الكمية المباعة: {formatNumber(item.qty)} {item.unit}
                      </div>
                    </div>
                  </div>
                  <div className="font-extrabold text-emerald-700 tabular-nums shrink-0">
                    {formatCurrency(item.revenue, currency)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Transactions */}
        {showLatestTransactions && (
        <div className="lg:col-span-6 bg-white rounded-xl border border-blue-100 p-4 shadow-[0_2px_10px_rgba(37,99,235,0.04)] flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-bold text-slate-900">أحدث المعاملات</h2>
            {canView('invoices') && (
              <button
                type="button"
                onClick={() => onNavigate('invoices')}
                className="text-xs font-semibold text-blue-600 hover:text-blue-800 whitespace-nowrap cursor-pointer"
              >
                عرض الكل
              </button>
            )}
          </div>

          {recentInvoices.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-sm text-slate-400 py-10">
              لا توجد معاملات مطابقة لنتيجة البحث
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentInvoices.map((inv) => (
                <button
                  key={inv.id}
                  type="button"
                  onClick={() => onViewInvoice(inv)}
                  className="w-full py-2.5 px-2 -mx-2 rounded-lg hover:bg-blue-50/60 flex items-center justify-between gap-3 text-right transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-800 truncate">
                      فاتورة #{formatNumber(inv.invoiceNumber)} · {inv.customerName}
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                      {formatTimeArabic(inv.createdAt)} · {formatNumber(inv.items.length)} أصناف
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="text-xs font-extrabold text-slate-900 tabular-nums">
                      {formatCurrency(inv.total, currency)}
                    </span>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                        inv.remainingAmount === 0
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {inv.remainingAmount === 0 ? 'مدفوع' : 'آجل'}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
        )}
      </div>
    </div>
  );
};
