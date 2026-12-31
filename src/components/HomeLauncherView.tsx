import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpLeft,
  Award,
  BarChart3,
  Briefcase,
  ClipboardCheck,
  Clock,
  FileText,
  Package,
  Receipt,
  Scale,
  Search,
  Settings,
  Shield,
  ShoppingCart,
  Star,
  Tags,
  TrendingUp,
  Truck,
  Users,
  Vault,
  X,
} from 'lucide-react';
import {
  TileColorKey,
  TileCustomizationOverride,
  TileIconKey,
} from '../types/tenantCustomization';
import { useTenantCustomization } from '../context/TenantCustomizationContext';
import {
  HomeCardAction,
  HomeCardConfig,
  HomeSectionAccent,
  HomeSectionConfig,
} from '../config/navigationConfig';
import {
  Invoice,
  NavTab,
  PagePermission,
  StoreState,
} from '../types/store';
import {
  formatCurrency,
  formatNumber,
  formatTimeArabic,
  isSameDay,
} from '../utils/formatters';
import { computeCartLineCost, roundMoney } from '../utils/rounding';
import { computeCompanyValuation } from '../utils/valuation';
import { KpiStrip, TileGrid } from './layout/AdaptiveLayout';
import {
  groupSectionsForBalancedGrid,
  resolveEffectiveHomeLayoutMode,
  shouldShowSectionFilterBar,
} from '../utils/adaptiveLayout';
import { useI18n } from '../i18n';

interface HomeLauncherViewProps {
  sections: HomeSectionConfig[];
  store: StoreState;
  branchSlice: Pick<
    StoreState,
    | 'products'
    | 'invoices'
    | 'purchaseInvoices'
    | 'treasuryTransactions'
    | 'expenses'
    | 'treasuryOpeningBalance'
  >;
  canAccess: (tab: NavTab, action?: keyof PagePermission) => boolean;
  onOpenModule: (tab: NavTab, action?: HomeCardAction) => void;
  onSelectLowStock: () => void;
  onPreviewInvoice: (invoice: Invoice) => void;
  newSubscriptionRequestsCount?: number;
  tileOverrides?: Record<string, TileCustomizationOverride>;
}

const TILE_ICON_MAP: Partial<Record<TileIconKey, React.ComponentType<{ className?: string }>>> = {
  ShoppingCart,
  Package,
  Users,
  Receipt,
  Vault,
  TrendingUp,
  FileText,
  Briefcase,
  Settings,
  Truck,
  BarChart3,
  ClipboardCheck,
  Shield,
  Tags,
  Clock,
  Star,
};

const TILE_COLOR_MAP: Partial<Record<TileColorKey, { iconBox: string; iconBoxHover: string }>> = {
  blue: { iconBox: 'bg-blue-50 text-blue-600 border-blue-100 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-900', iconBoxHover: 'group-hover:bg-blue-600 group-hover:text-white group-hover:border-blue-600' },
  emerald: { iconBox: 'bg-emerald-50 text-emerald-700 border-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-900', iconBoxHover: 'group-hover:bg-emerald-600 group-hover:text-white group-hover:border-emerald-600' },
  amber: { iconBox: 'bg-amber-50 text-amber-700 border-amber-100 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900', iconBoxHover: 'group-hover:bg-amber-600 group-hover:text-white group-hover:border-amber-600' },
  sky: { iconBox: 'bg-sky-50 text-sky-700 border-sky-100 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-900', iconBoxHover: 'group-hover:bg-sky-600 group-hover:text-white group-hover:border-sky-600' },
  indigo: { iconBox: 'bg-indigo-50 text-indigo-700 border-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-900', iconBoxHover: 'group-hover:bg-indigo-600 group-hover:text-white group-hover:border-indigo-600' },
  violet: { iconBox: 'bg-violet-50 text-violet-700 border-violet-100 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-900', iconBoxHover: 'group-hover:bg-violet-600 group-hover:text-white group-hover:border-violet-600' },
  rose: { iconBox: 'bg-rose-50 text-rose-700 border-rose-100 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-900', iconBoxHover: 'group-hover:bg-rose-600 group-hover:text-white group-hover:border-rose-600' },
  slate: { iconBox: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700', iconBoxHover: 'group-hover:bg-slate-800 group-hover:text-white group-hover:border-slate-800' },
};

const ACCENT_STYLES: Record<
  HomeSectionAccent,
  {
    sectionTitle: string;
    sectionDot: string;
    tileHoverBorder: string;
    tileHoverShadow: string;
    iconBox: string;
    iconBoxHover: string;
    labelHover: string;
    enteringRing: string;
  }
> = {
  blue: {
    sectionTitle: 'text-blue-800 dark:text-blue-300',
    sectionDot: 'bg-blue-600',
    tileHoverBorder: 'hover:border-blue-400 dark:hover:border-blue-500',
    tileHoverShadow: 'hover:shadow-[0_10px_24px_rgba(37,99,235,0.12)]',
    iconBox: 'bg-blue-50 text-blue-600 border-blue-100 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-900',
    iconBoxHover:
      'group-hover:bg-blue-600 group-hover:text-white group-hover:border-blue-600',
    labelHover: 'group-hover:text-blue-700 dark:group-hover:text-blue-300',
    enteringRing: 'ring-2 ring-blue-500 border-blue-500 bg-blue-50/70 dark:bg-blue-950/50',
  },
  amber: {
    sectionTitle: 'text-amber-800 dark:text-amber-300',
    sectionDot: 'bg-amber-600',
    tileHoverBorder: 'hover:border-amber-400 dark:hover:border-amber-500',
    tileHoverShadow: 'hover:shadow-[0_10px_24px_rgba(217,119,6,0.12)]',
    iconBox: 'bg-amber-50 text-amber-700 border-amber-100 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900',
    iconBoxHover:
      'group-hover:bg-amber-600 group-hover:text-white group-hover:border-amber-600',
    labelHover: 'group-hover:text-amber-800 dark:group-hover:text-amber-300',
    enteringRing: 'ring-2 ring-amber-500 border-amber-500 bg-amber-50/70 dark:bg-amber-950/50',
  },
  emerald: {
    sectionTitle: 'text-emerald-800 dark:text-emerald-300',
    sectionDot: 'bg-emerald-600',
    tileHoverBorder: 'hover:border-emerald-400 dark:hover:border-emerald-500',
    tileHoverShadow: 'hover:shadow-[0_10px_24px_rgba(16,185,129,0.12)]',
    iconBox: 'bg-emerald-50 text-emerald-700 border-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-900',
    iconBoxHover:
      'group-hover:bg-emerald-600 group-hover:text-white group-hover:border-emerald-600',
    labelHover: 'group-hover:text-emerald-700 dark:group-hover:text-emerald-300',
    enteringRing: 'ring-2 ring-emerald-500 border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/50',
  },
  sky: {
    sectionTitle: 'text-sky-800 dark:text-sky-300',
    sectionDot: 'bg-sky-600',
    tileHoverBorder: 'hover:border-sky-400 dark:hover:border-sky-500',
    tileHoverShadow: 'hover:shadow-[0_10px_24px_rgba(2,132,199,0.12)]',
    iconBox: 'bg-sky-50 text-sky-700 border-sky-100 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-900',
    iconBoxHover:
      'group-hover:bg-sky-600 group-hover:text-white group-hover:border-sky-600',
    labelHover: 'group-hover:text-sky-700 dark:group-hover:text-sky-300',
    enteringRing: 'ring-2 ring-sky-500 border-sky-500 bg-sky-50/70 dark:bg-sky-950/50',
  },
  indigo: {
    sectionTitle: 'text-indigo-800 dark:text-indigo-300',
    sectionDot: 'bg-indigo-600',
    tileHoverBorder: 'hover:border-indigo-400 dark:hover:border-indigo-500',
    tileHoverShadow: 'hover:shadow-[0_10px_24px_rgba(79,70,229,0.12)]',
    iconBox: 'bg-indigo-50 text-indigo-700 border-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-900',
    iconBoxHover:
      'group-hover:bg-indigo-600 group-hover:text-white group-hover:border-indigo-600',
    labelHover: 'group-hover:text-indigo-700 dark:group-hover:text-indigo-300',
    enteringRing: 'ring-2 ring-indigo-500 border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/50',
  },
  violet: {
    sectionTitle: 'text-violet-800 dark:text-violet-300',
    sectionDot: 'bg-violet-600',
    tileHoverBorder: 'hover:border-violet-400 dark:hover:border-violet-500',
    tileHoverShadow: 'hover:shadow-[0_10px_24px_rgba(124,58,237,0.12)]',
    iconBox: 'bg-violet-50 text-violet-700 border-violet-100 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-900',
    iconBoxHover:
      'group-hover:bg-violet-600 group-hover:text-white group-hover:border-violet-600',
    labelHover: 'group-hover:text-violet-700 dark:group-hover:text-violet-300',
    enteringRing: 'ring-2 ring-violet-500 border-violet-500 bg-violet-50/70 dark:bg-violet-950/50',
  },
  slate: {
    sectionTitle: 'text-slate-800 dark:text-slate-300',
    sectionDot: 'bg-slate-600',
    tileHoverBorder: 'hover:border-slate-400 dark:hover:border-slate-500',
    tileHoverShadow: 'hover:shadow-[0_10px_24px_rgba(71,85,105,0.12)]',
    iconBox: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
    iconBoxHover:
      'group-hover:bg-slate-800 group-hover:text-white group-hover:border-slate-800',
    labelHover: 'group-hover:text-slate-900 dark:group-hover:text-white',
    enteringRing: 'ring-2 ring-slate-600 border-slate-600 bg-slate-100/70 dark:bg-slate-800/70',
  },
};

export const HomeLauncherView: React.FC<HomeLauncherViewProps> = ({
  sections,
  store,
  branchSlice,
  canAccess,
  onOpenModule,
  onSelectLowStock,
  onPreviewInvoice,
  newSubscriptionRequestsCount = 0,
  tileOverrides,
}) => {
  const { canViewKpi, canViewSensitive, welcomeMessage, homeLayoutMode } = useTenantCustomization();
  const { t, dir, lang } = useI18n();
  const tr = (key: string, fallback: string) => {
    const val = t(key);
    return val === key ? fallback : val;
  };
  const [selectedSection, setSelectedSection] = useState<string>('all');
  const [filterText, setFilterText] = useState('');
  const [flatTiles, setFlatTiles] = useState<boolean>(() => {
    try {
      return localStorage.getItem('almakhzan_home_flat_v1') === '1';
    } catch {
      return false;
    }
  });
  const changeFlatTiles = (next: boolean) => {
    setFlatTiles(next);
    try {
      localStorage.setItem('almakhzan_home_flat_v1', next ? '1' : '0');
    } catch {
      // storage unavailable: keep the choice for this session
    }
  };
  const [enteringKey, setEnteringKey] = useState<string | null>(null);
  const currency = store.settings.currency;

  // Reuse exact DashboardView & Valuation formulas unchanged
  const summary = useMemo(() => {
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth();

    const todayInvoices = branchSlice.invoices.filter((inv) =>
      isSameDay(inv.createdAt)
    );
    const todayReturnsTotal = store.salesReturns
      .filter((r) => isSameDay(r.date))
      .reduce((s, r) => s + r.total, 0);
    const todaySales = roundMoney(
      Math.max(
        0,
        todayInvoices.reduce((sum, inv) => sum + inv.total, 0) - todayReturnsTotal
      )
    );

    const monthInvoices = branchSlice.invoices.filter((inv) => {
      const d = new Date(inv.createdAt);
      return d.getFullYear() === curYear && d.getMonth() === curMonth;
    });
    const monthReturns = store.salesReturns.filter((r) => {
      const d = new Date(r.date);
      return d.getFullYear() === curYear && d.getMonth() === curMonth;
    });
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
      branchSlice.expenses
        .filter((e) => {
          const d = new Date(e.date);
          return d.getFullYear() === curYear && d.getMonth() === curMonth;
        })
        .reduce((s, e) => s + e.amount, 0)
    );
    const monthAdjustmentVariance = roundMoney(
      store.stockAdjustments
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
      products: branchSlice.products,
      customers: store.customers,
      invoices: branchSlice.invoices,
      salesReturns: store.salesReturns,
      purchaseInvoices: branchSlice.purchaseInvoices,
      purchaseReturns: store.purchaseReturns,
      treasuryOpeningBalance: branchSlice.treasuryOpeningBalance,
      treasuryTransactions: branchSlice.treasuryTransactions,
      ownerShares: store.ownerShares,
      partners: store.partners,
      otherLiabilities: store.otherLiabilities,
      valuationMethod: store.settings.inventoryValuationMethod,
      valuationMidpointPercent: store.settings.valuationMidpointPercent,
      goodwillAmount: store.settings.goodwillAmount,
    });

    const lowStockItems = branchSlice.products.filter(
      (p) => p.stock <= p.minStock
    );

    return {
      todaySales,
      todayCount: todayInvoices.length,
      monthNetProfit,
      treasuryBalance: val.treasuryBalance,
      receivables: val.receivables,
      payables: val.payables,
      sharePrice: val.sharePrice,
      lowStockCount: lowStockItems.length,
    };
  }, [branchSlice, store]);

  // 7-day weekly sales mini chart
  const weeklyChart = useMemo(() => {
    const days: { label: string; sales: number; isToday: boolean }[] = [];
    const dayFormatter = new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'ar-EG', { weekday: 'short' });
    for (let i = 6; i >= 0; i--) {
      const target = new Date();
      target.setDate(target.getDate() - i);
      const dayInvoices = branchSlice.invoices.filter((inv) =>
        isSameDay(inv.createdAt, target)
      );
      const dayReturns = store.salesReturns.filter((r) =>
        isSameDay(r.date, target)
      );
      const sales = roundMoney(
        Math.max(
          0,
          dayInvoices.reduce((s, inv) => s + inv.total, 0) -
            dayReturns.reduce((s, r) => s + r.total, 0)
        )
      );
      days.push({
        label: i === 0 ? t('home.todayLabel') : dayFormatter.format(target),
        sales,
        isToday: i === 0,
      });
    }
    const maxSales = Math.max(1, ...days.map((d) => d.sales));
    return { days, maxSales };
  }, [branchSlice.invoices, store.salesReturns, lang, t]);

  // Only sections that actually contain at least one visible/permitted tile
  const visibleSections = useMemo(
    () => sections.filter((sec) => sec.items.length > 0),
    [sections]
  );

  const totalVisibleTiles = useMemo(
    () => visibleSections.reduce((sum, sec) => sum + sec.items.length, 0),
    [visibleSections]
  );

  const effectiveLayoutMode = useMemo(
    () => resolveEffectiveHomeLayoutMode(homeLayoutMode, totalVisibleTiles),
    [homeLayoutMode, totalVisibleTiles]
  );

  const isSparseHome = effectiveLayoutMode === 'large_tiles';
  const showSectionFilters = shouldShowSectionFilterBar(visibleSections.length);
  const showSearchBox = totalVisibleTiles > 1;

  // Fall back to 'all' if the previously selected section became empty/hidden
  const effectiveSelectedSection = useMemo(() => {
    if (selectedSection === 'all') return 'all';
    return visibleSections.some((sec) => sec.id === selectedSection)
      ? selectedSection
      : 'all';
  }, [selectedSection, visibleSections]);

  // Filtered sections by selected section button & search text
  const filteredSections = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return visibleSections
      .filter(
        (sec) => effectiveSelectedSection === 'all' || sec.id === effectiveSelectedSection
      )
      .map((sec) => ({
        ...sec,
        items: sec.items.filter(
          (item) => {
            if (!q) return true;
            const tLabel = tr(`homeTiles.${item.key}.label`, item.label).toLowerCase();
            const tDesc = tr(`homeTiles.${item.key}.desc`, item.description).toLowerCase();
            const tSec = tr(`sections.${sec.id}`, sec.groupTitle).toLowerCase();
            return (
              item.label.toLowerCase().includes(q) ||
              item.description.toLowerCase().includes(q) ||
              sec.groupTitle.toLowerCase().includes(q) ||
              tLabel.includes(q) ||
              tDesc.includes(q) ||
              tSec.includes(q)
            );
          }
        ),
      }))
      .filter((sec) => sec.items.length > 0);
  }, [visibleSections, effectiveSelectedSection, filterText, t]);

  // Merge consecutive 1-tile sections into a single balanced grid with sub-labels
  const groupedSections = useMemo(() => {
    const asAdaptive = filteredSections.map((sec) => {
      const translatedTitle = tr(`sections.${sec.id}`, sec.groupTitle);
      return {
        id: sec.id,
        title: translatedTitle,
        items: sec.items.map((item) => ({
          ...item,
          key: item.key,
          sectionAccent: sec.accent,
          sectionTitle: translatedTitle,
        })),
        accent: sec.accent,
        original: sec,
      };
    });
    return groupSectionsForBalancedGrid(asAdaptive, { mergeMaxSize: 1 });
  }, [filteredSections, t]);

  // Latest transactions (permission-gated)
  const canViewSalesSummary =
    canAccess('pos', 'view') ||
    canAccess('invoices', 'view') ||
    canAccess('reports', 'view') ||
    canAccess('salesAnalytics', 'view') ||
    canAccess('dashboard', 'view');

  const canViewInvoices = canAccess('invoices', 'view') || canAccess('pos', 'view');
  const canViewPurchases = canAccess('purchases', 'view');
  const canViewReceipts = canAccess('receipts', 'view');

  interface RecentTransactionRow {
    id: string;
    kind: 'sale' | 'purchase' | 'receipt';
    title: string;
    subtitle: string;
    amount: number;
    date: string;
    invoice?: Invoice;
  }

  const latestTransactions = useMemo<RecentTransactionRow[]>(() => {
    const rows: RecentTransactionRow[] = [];
    if (canViewInvoices) {
      branchSlice.invoices.slice(0, 8).forEach((inv) => {
        rows.push({
          id: `inv-${inv.id}`,
          kind: 'sale',
          title: t('home.salesInvoiceTitle', { number: formatNumber(inv.invoiceNumber) }),
          subtitle: inv.customerName,
          amount: inv.total,
          date: inv.createdAt,
          invoice: inv,
        });
      });
    }
    if (canViewPurchases) {
      branchSlice.purchaseInvoices.slice(0, 6).forEach((p) => {
        rows.push({
          id: `pur-${p.id}`,
          kind: 'purchase',
          title: t('home.purchaseInvoiceTitle', { number: formatNumber(p.purchaseNumber) }),
          subtitle: p.supplierName,
          amount: p.total,
          date: p.date,
        });
      });
    }
    if (canViewReceipts) {
      store.receiptVouchers.slice(0, 6).forEach((r) => {
        rows.push({
          id: `rec-${r.id}`,
          kind: 'receipt',
          title: t('home.receiptVoucherTitle', { number: formatNumber(r.receiptNumber) }),
          subtitle: r.customerName,
          amount: r.amount,
          date: r.date,
        });
      });
    }
    return rows
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 6);
  }, [
    canViewInvoices,
    canViewPurchases,
    canViewReceipts,
    branchSlice.invoices,
    branchSlice.purchaseInvoices,
    store.receiptVouchers,
    t,
  ]);

  const pendingOnlineOrdersCount = useMemo(
    () => (store.onlineOrders || []).filter((o) => o.status === 'new').length,
    [store.onlineOrders]
  );

  // Permission-gated KPI summary cards
  const kpiCards = useMemo(() => {
    const items: Array<{
      id: string;
      label: string;
      value: string;
      sublabel: string;
      icon: typeof TrendingUp;
      toneClass: string;
      onClick?: () => void;
    }> = [];

    if (canViewSalesSummary && canViewKpi('todaySales')) {
      items.push({
        id: 'todaySales',
        label: t('home.kpiTodaySales'),
        value: formatCurrency(summary.todaySales, currency),
        sublabel: `${formatNumber(summary.todayCount)} ${t('home.kpiInvoicesCount')}`,
        icon: ShoppingCart,
        toneClass: 'text-emerald-700 bg-emerald-50 border-emerald-100 dark:text-emerald-300 dark:bg-emerald-950/60 dark:border-emerald-900',
        onClick: canAccess('invoices', 'view')
          ? () => onOpenModule('invoices')
          : canAccess('pos', 'view')
            ? () => onOpenModule('pos')
            : undefined,
      });
    }

    if (canAccess('profitLoss', 'view') && canViewKpi('monthNetProfit') && canViewSensitive('profits')) {
      items.push({
        id: 'netProfit',
        label: t('home.kpiNetProfitMonth'),
        value: formatCurrency(summary.monthNetProfit, currency),
        sublabel: t('home.kpiNetProfitMonthSub'),
        icon: TrendingUp,
        toneClass:
          summary.monthNetProfit >= 0
            ? 'text-blue-700 bg-blue-50 border-blue-100 dark:text-blue-300 dark:bg-blue-950/60 dark:border-blue-900'
            : 'text-rose-700 bg-rose-50 border-rose-100 dark:text-rose-300 dark:bg-rose-950/60 dark:border-rose-900',
        onClick: () => onOpenModule('profitLoss'),
      });
    }

    if (canAccess('treasury', 'view') && canViewKpi('treasuryBalance') && canViewSensitive('treasuryBalance')) {
      items.push({
        id: 'treasury',
        label: t('home.kpiCashBalance'),
        value: formatCurrency(summary.treasuryBalance, currency),
        sublabel: t('home.kpiCashLiquiditySub'),
        icon: Vault,
        toneClass: 'text-sky-700 bg-sky-50 border-sky-100 dark:text-sky-300 dark:bg-sky-950/60 dark:border-sky-900',
        onClick: () => onOpenModule('treasury'),
      });
    }

    if ((canAccess('customers', 'view') || canAccess('debtAging', 'view')) && canViewKpi('receivablesPayables')) {
      items.push({
        id: 'receivablesPayables',
        label: t('home.kpiReceivablesPayables'),
        value: `${formatCurrency(summary.receivables, currency)}`,
        sublabel: `${t('home.kpiPayables')}: ${formatCurrency(summary.payables, currency)}`,
        icon: Scale,
        toneClass: 'text-indigo-700 bg-indigo-50 border-indigo-100 dark:text-indigo-300 dark:bg-indigo-950/60 dark:border-indigo-900',
        onClick: () =>
          onOpenModule(
            canAccess('debtAging', 'view') ? 'debtAging' : 'customers'
          ),
      });
    }

    if (canAccess('partners', 'view') && canViewKpi('sharePrice') && canViewSensitive('partnerShareData')) {
      items.push({
        id: 'sharePrice',
        label: t('home.kpiSharePrice'),
        value: formatCurrency(summary.sharePrice, currency),
        sublabel: t('home.kpiSharePriceSub'),
        icon: Award,
        toneClass: 'text-violet-700 bg-violet-50 border-violet-100 dark:text-violet-300 dark:bg-violet-950/60 dark:border-violet-900',
        onClick: () => onOpenModule('partners'),
      });
    }

    if ((canAccess('inventory', 'view') || canAccess('pos', 'view')) && canViewKpi('lowStock')) {
      items.push({
        id: 'lowStock',
        label: t('home.kpiLowStock'),
        value: `${formatNumber(summary.lowStockCount)} ${t('home.itemsUnit')}`,
        sublabel:
          summary.lowStockCount > 0
            ? t('home.needsReorder')
            : t('home.allStockHealthy'),
        icon: AlertTriangle,
        toneClass:
          summary.lowStockCount > 0
            ? 'text-amber-700 bg-amber-50 border-amber-100 dark:text-amber-300 dark:bg-amber-950/60 dark:border-amber-900'
            : 'text-emerald-700 bg-emerald-50 border-emerald-100 dark:text-emerald-300 dark:bg-emerald-950/60 dark:border-emerald-900',
        onClick: canAccess('inventory', 'view') ? onSelectLowStock : undefined,
      });
    }

    return items;
  }, [canAccess, canViewSalesSummary, canViewKpi, canViewSensitive, currency, onOpenModule, onSelectLowStock, summary, t]);

  const handleCardClick = (card: HomeCardConfig) => {
    setEnteringKey(card.key);
    window.setTimeout(() => {
      setEnteringKey(null);
      onOpenModule(card.tab, card.action);
    }, 120);
  };

  const showWeeklyChart = canViewSalesSummary && canViewKpi('weeklyChart');
  const showLatestTransactions =
    latestTransactions.length > 0 && canViewKpi('latestTransactions');
  const insightsCount = (showWeeklyChart ? 1 : 0) + (showLatestTransactions ? 1 : 0);

  return (
    <div className="h-full overflow-y-auto desktop-scroll pe-1" dir={dir}>
      <div className="w-full max-w-[1400px] mx-auto space-y-6 pb-8">
        {welcomeMessage.trim() && (
          <div className="rounded-2xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/70 dark:bg-indigo-950/50 px-4 py-3 text-sm font-bold text-indigo-950 dark:text-indigo-100">
            {welcomeMessage}
          </div>
        )}
        {/* 1. Quick KPI Summary Strip (adaptive equal-width grid) */}
        {kpiCards.length > 0 && (
          <section aria-label={t('home.weeklySalesTitle')}>
            <KpiStrip
              items={kpiCards.map((kpi) => {
                const Icon = kpi.icon;
                const Tag = kpi.onClick ? 'button' : 'div';
                return {
                  key: kpi.id,
                  node: (
                    <Tag
                      {...(kpi.onClick
                        ? { type: 'button' as const, onClick: kpi.onClick }
                        : {})}
                      className={`w-full bg-white dark:bg-slate-900 rounded-2xl border border-blue-100/90 dark:border-slate-800 p-3.5 min-h-[104px] h-full text-start flex flex-col justify-between gap-2 transition-all duration-150 ${
                        kpi.onClick
                          ? 'hover:border-blue-300 dark:hover:border-blue-600 hover:-translate-y-0.5 hover:shadow-sm cursor-pointer'
                          : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 truncate">
                          {kpi.label}
                        </span>
                        <span
                          className={`w-8 h-8 rounded-xl border dark:border-slate-700/70 inline-flex items-center justify-center shrink-0 ${kpi.toneClass}`}
                        >
                          <Icon className="w-4 h-4" />
                        </span>
                      </div>
                      <div>
                        <div className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-100 tabular-nums truncate">
                          {kpi.value}
                        </div>
                        <div className="text-[10px] text-slate-400 dark:text-slate-500 font-semibold truncate mt-0.5 tabular-nums">
                          {kpi.sublabel}
                        </div>
                      </div>
                    </Tag>
                  ),
                };
              })}
            />
          </section>
        )}

        {/* 2. Section Filter Strip & Module Quick Filter (hidden when <= 1 section remains) */}
        {(showSectionFilters || showSearchBox) && (
          <section className={`flex flex-col md:flex-row md:items-center gap-3 ${showSectionFilters ? 'justify-between' : 'justify-end'}`}>
            {showSectionFilters && (
              <div
                data-testid="home-section-filter-bar"
                className="flex items-center gap-1.5 flex-wrap bg-white dark:bg-slate-900 p-1.5 rounded-xl border border-blue-100 dark:border-slate-800"
              >
                <button
                  type="button"
                  onClick={() => setSelectedSection('all')}
                  className={`px-3 py-1.5 min-h-[44px] rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    effectiveSelectedSection === 'all'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-slate-800 hover:text-blue-700 dark:hover:text-blue-300'
                  }`}
                >
                  {t('home.allSections')}
                </button>
                {visibleSections.map((sec) => (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => setSelectedSection(sec.id)}
                    className={`px-3 py-1.5 min-h-[44px] rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      effectiveSelectedSection === sec.id
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-slate-800 hover:text-blue-700 dark:hover:text-blue-300'
                    }`}
                  >
                    {tr(`sections.${sec.id}`, sec.groupTitle)}
                  </button>
                ))}
              </div>
            )}

            {showSearchBox && (
              <div className="relative w-full md:w-72 shrink-0">
                <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder={t('home.searchPlaceholder')}
                  aria-label={t('home.searchPlaceholder')}
                  className="w-full min-h-[44px] ps-9 pe-8 py-2.5 text-xs bg-white dark:bg-slate-900 border border-blue-100 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 rounded-xl focus:outline-none focus:border-blue-500 transition-colors"
                />
                {filterText && (
                  <button
                    type="button"
                    onClick={() => setFilterText('')}
                    className="absolute end-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer p-1"
                    aria-label={t('header.clearSearch')}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
          </section>
        )}

        {/* 3. Grouped Module Cards Grid (adaptive auto-fill, uniform height, RTL/LTR start) */}
        {totalVisibleTiles === 0 ? (
          <div
            data-testid="home-empty-state"
            className="bg-white dark:bg-slate-900 rounded-2xl border border-blue-100 dark:border-slate-800 px-6 py-16 text-center space-y-2"
          >
            <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 inline-flex items-center justify-center mb-1">
              <Shield className="w-7 h-7" />
            </div>
            <p className="text-base font-extrabold text-slate-900 dark:text-slate-100">
              {t('empty.noSections')}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t('empty.tryDifferentSearch')}
            </p>
          </div>
        ) : filteredSections.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-blue-100 dark:border-slate-800 p-12 text-center text-sm text-slate-500 dark:text-slate-400">
            {t('empty.noResults')}
          </div>
        ) : (
          <div className="space-y-6" data-home-layout={effectiveLayoutMode}>
            <div className="flex justify-end gap-1.5" role="group" aria-label="طريقة العرض">
              {[
                { flat: false, label: 'مقسّم بالأقسام' },
                { flat: true, label: 'بدون تقسيم' },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  aria-pressed={flatTiles === opt.flat}
                  onClick={() => changeFlatTiles(opt.flat)}
                  className={`px-3 py-1.5 min-h-[40px] rounded-lg text-xs font-bold border cursor-pointer ${
                    flatTiles === opt.flat
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-blue-100 dark:border-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {(flatTiles && groupedSections.length > 0
              ? [
                  {
                    ...groupedSections[0],
                    id: 'flat',
                    items: groupedSections.flatMap((g) => g.items),
                  },
                ]
              : groupedSections
            ).map((group) => {
              const isMerged = !flatTiles && group.kind === 'merged';
              const firstSection = filteredSections.find((s) => s.id === group.subSections[0].id);
              const groupAccent: HomeSectionAccent = firstSection?.accent || 'blue';
              const groupStyle = ACCENT_STYLES[groupAccent];
              const isCompact = effectiveLayoutMode === 'compact_list';
              const tileHeightClass = isCompact
                ? 'min-h-[68px] h-full'
                : isSparseHome
                  ? 'h-[152px]'
                  : 'h-[132px]';
              const iconSizeClass = isCompact ? 'w-11 h-11' : isSparseHome ? 'w-14 h-14' : 'w-12 h-12';
              const iconGlyphClass = isCompact ? 'w-5 h-5' : isSparseHome ? 'w-7 h-7' : 'w-6 h-6';
              const titleSizeClass = isSparseHome ? 'text-base' : 'text-sm';

              return (
                <section
                  key={group.id}
                  data-testid={isMerged ? `home-merged-${group.id}` : `home-section-${group.id}`}
                  className="space-y-3"
                >
                  <div className={flatTiles ? 'hidden' : 'flex items-center gap-2.5'}>
                    <span className={`w-2 h-5 rounded-full shrink-0 ${groupStyle.sectionDot}`} />
                    <h2 className={`text-sm font-extrabold ${groupStyle.sectionTitle} whitespace-nowrap`}>
                      {isMerged ? t('sections.shortcuts') : group.title}
                    </h2>
                    <span className="text-[11px] text-slate-400 dark:text-slate-500 font-semibold tabular-nums whitespace-nowrap">
                      ({formatNumber(group.items.length)})
                    </span>
                    <div className="flex-1 h-px bg-blue-100/80 dark:bg-slate-800" />
                  </div>

                  <TileGrid
                    mode={effectiveLayoutMode}
                    totalVisibleScreens={totalVisibleTiles}
                    items={group.items.map((item) => {
                      const itemStyle = ACCENT_STYLES[item.sectionAccent];
                      const ov = tileOverrides?.[item.key];
                      const OverrideIcon = ov?.icon && ov.icon !== 'default' ? TILE_ICON_MAP[ov.icon] : undefined;
                      const Icon = OverrideIcon || item.icon;
                      const colorOverride = ov?.color && ov.color !== 'default' ? TILE_COLOR_MAP[ov.color] : undefined;
                      const isEntering = enteringKey === item.key;

                      const badgeCount =
                        item.key === 'inventory'
                          ? summary.lowStockCount
                          : item.key === 'onlineOrders'
                            ? pendingOnlineOrdersCount
                            : item.key === 'ownerPanel'
                              ? newSubscriptionRequestsCount
                              : 0;

                      return {
                        key: item.key,
                        featured: Boolean(item.featured),
                        node: () => {
                          if (item.featured) {
                            return (
                              <button
                                type="button"
                                onClick={() => handleCardClick(item)}
                                data-testid={`home-card-${item.key}`}
                                className={`group w-full relative overflow-hidden rounded-2xl bg-gradient-to-br from-blue-600 via-blue-600 to-indigo-700 text-white ${isCompact ? 'px-4 py-3 flex-row items-center justify-between gap-3' : 'p-4 flex-col justify-between gap-2'} ${tileHeightClass} text-start flex shadow-[0_10px_28px_rgba(37,99,235,0.22)] hover:shadow-[0_14px_34px_rgba(37,99,235,0.32)] hover:-translate-y-0.5 active:scale-[0.98] transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 min-w-0 ${
                                  isEntering ? 'launcher-tile-entering ring-2 ring-white/80' : ''
                                }`}
                              >
                                {isCompact ? (
                                  <>
                                    <div className="flex items-center gap-3 min-w-0">
                                      <span className={`${iconSizeClass} rounded-xl bg-white/15 border border-white/25 inline-flex items-center justify-center shrink-0`}>
                                        <Icon className={`${iconGlyphClass} text-white`} />
                                      </span>
                                      <div className="min-w-0">
                                        {isMerged && (
                                          <div className="text-[10px] font-bold text-blue-100/80 truncate">{item.sectionTitle}</div>
                                        )}
                                        <div className={`${titleSizeClass} font-extrabold text-white truncate`}>{tr(`homeTiles.${item.key}.label`, item.label)}</div>
                                        <p className="text-[11px] text-blue-100 truncate">{tr(`homeTiles.${item.key}.desc`, item.description)}</p>
                                      </div>
                                    </div>
                                    <ArrowUpLeft className="w-4 h-4 text-white/80 shrink-0 ltr:rotate-90" />
                                  </>
                                ) : (
                                  <>
                                    <div className="flex items-start justify-between gap-2 w-full">
                                      <span
                                        className={`${iconSizeClass} rounded-xl bg-white/15 border border-white/25 inline-flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-3`}
                                      >
                                        <Icon className={`${iconGlyphClass} text-white`} />
                                      </span>
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/15 text-[10px] font-bold text-white/95 whitespace-nowrap shrink-0">
                                        {item.key === 'ownerPanel' && newSubscriptionRequestsCount > 0 ? (
                                          <span data-testid="home-owner-requests-badge" className="px-1.5 py-0.5 rounded bg-rose-500 text-white text-[10px] font-black tabular-nums">
                                            {formatNumber(newSubscriptionRequestsCount)} {t('home.newRequestsBadge')}
                                          </span>
                                        ) : isMerged ? (
                                          <span>{item.sectionTitle}</span>
                                        ) : (
                                          <>
                                            <span>{t('home.mostUsedBadge')}</span>
                                            <ArrowUpLeft className="w-3 h-3 ltr:rotate-90" />
                                          </>
                                        )}
                                      </span>
                                    </div>
                                    <div className="min-w-0 w-full">
                                      <div className={`${titleSizeClass} font-extrabold text-white truncate`}>
                                        {tr(`homeTiles.${item.key}.label`, item.label)}
                                      </div>
                                      <p className="text-[11px] text-blue-100 truncate mt-0.5">
                                        {tr(`homeTiles.${item.key}.desc`, item.description)}
                                      </p>
                                    </div>
                                  </>
                                )}
                              </button>
                            );
                          }

                          return (
                            <button
                              type="button"
                              onClick={() => handleCardClick(item)}
                              data-testid={`home-card-${item.key}`}
                              className={`group w-full relative overflow-hidden bg-white dark:bg-slate-900 rounded-2xl border border-blue-100/90 dark:border-slate-800 ${isCompact ? 'px-4 py-3 flex-row items-center justify-between gap-3' : 'p-4 flex-col justify-between gap-2'} ${tileHeightClass} text-start flex transition-all duration-150 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 hover:-translate-y-0.5 active:scale-[0.98] min-w-0 ${itemStyle.tileHoverBorder} ${itemStyle.tileHoverShadow} ${
                                isEntering ? `launcher-tile-entering ${itemStyle.enteringRing}` : ''
                              }`}
                            >
                              {isCompact ? (
                                <>
                                  <div className="flex items-center gap-3 min-w-0">
                                    <span
                                      className={`${iconSizeClass} rounded-xl border inline-flex items-center justify-center shrink-0 transition-all duration-200 ease-out group-hover:scale-105 ${colorOverride ? colorOverride.iconBox : itemStyle.iconBox} ${colorOverride ? colorOverride.iconBoxHover : itemStyle.iconBoxHover}`}
                                    >
                                      <Icon className={iconGlyphClass} />
                                    </span>
                                    <div className="min-w-0">
                                      {isMerged && (
                                        <div className={`text-[10px] font-bold truncate ${itemStyle.sectionTitle}`}>
                                          {item.sectionTitle}
                                        </div>
                                      )}
                                      <div className={`${titleSizeClass} font-extrabold text-slate-900 dark:text-slate-100 truncate transition-colors ${itemStyle.labelHover}`}>
                                        {tr(`homeTiles.${item.key}.label`, item.label)}
                                      </div>
                                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                        {tr(`homeTiles.${item.key}.desc`, item.description)}
                                      </p>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2 shrink-0">
                                    {badgeCount > 0 && (
                                      <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-[10px] font-extrabold tabular-nums">
                                        {formatNumber(badgeCount)}
                                      </span>
                                    )}
                                    <ArrowUpLeft className="w-4 h-4 text-slate-300 dark:text-slate-600 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors ltr:rotate-90" />
                                  </div>
                                </>
                              ) : (
                                <>
                                  <div className="flex items-start justify-between gap-2 w-full">
                                    <span
                                      className={`${iconSizeClass} rounded-xl border inline-flex items-center justify-center shrink-0 transition-all duration-200 ease-out group-hover:scale-105 group-hover:-rotate-3 ${colorOverride ? colorOverride.iconBox : itemStyle.iconBox} ${colorOverride ? colorOverride.iconBoxHover : itemStyle.iconBoxHover}`}
                                    >
                                      <Icon className={iconGlyphClass} />
                                    </span>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      {isMerged && (
                                        <span className={`text-[10px] font-bold truncate max-w-[96px] ${itemStyle.sectionTitle}`}>
                                          {item.sectionTitle}
                                        </span>
                                      )}
                                      {badgeCount > 0 && (
                                        <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-[10px] font-extrabold tabular-nums">
                                          {formatNumber(badgeCount)}
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  <div className="min-w-0 w-full">
                                    <div
                                      className={`${titleSizeClass} font-extrabold text-slate-900 dark:text-slate-100 truncate transition-colors ${itemStyle.labelHover}`}
                                    >
                                      {tr(`homeTiles.${item.key}.label`, item.label)}
                                    </div>
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                      {tr(`homeTiles.${item.key}.desc`, item.description)}
                                    </p>
                                  </div>
                                </>
                              )}
                            </button>
                          );
                        },
                      };
                    })}
                  />
                </section>
              );
            })}
          </div>
        )}

        {/* 5. Bottom Insights: Mini Weekly Sales Chart & Latest Transactions */}
        {insightsCount > 0 && (
          <section className={`grid grid-cols-1 ${insightsCount === 2 ? 'lg:grid-cols-2' : ''} gap-4 pt-2`}>
            {showWeeklyChart && (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-blue-100 dark:border-slate-800 p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-300 inline-flex items-center justify-center">
                      <BarChart3 className="w-4 h-4" />
                    </span>
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                        {t('home.weeklySalesTitle')}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {t('home.weeklySalesSub')}
                      </p>
                    </div>
                  </div>
                  {canAccess('salesAnalytics', 'view') && (
                    <button
                      type="button"
                      onClick={() => onOpenModule('salesAnalytics')}
                      className="text-xs font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      {t('home.viewAllReports')}
                    </button>
                  )}
                </div>

                <div className="h-36 flex items-end gap-2 sm:gap-3 pt-4">
                  {weeklyChart.days.map((d, idx) => {
                    const heightPct =
                      d.sales > 0
                        ? Math.max(12, Math.round((d.sales / weeklyChart.maxSales) * 100))
                        : 6;
                    return (
                      <div
                        key={idx}
                        className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end min-w-0"
                      >
                        <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300 tabular-nums truncate max-w-full">
                          {d.sales > 0 ? formatNumber(Math.round(d.sales)) : '0'}
                        </span>
                        <div className="w-full flex-1 flex items-end">
                          <div
                            title={`${d.label}: ${formatCurrency(d.sales, currency)}`}
                            style={{ height: `${heightPct}%` }}
                            className={`w-full rounded-t-lg transition-all duration-300 ${
                              d.isToday
                                ? 'bg-blue-600'
                                : d.sales > 0
                                  ? 'bg-blue-200 dark:bg-blue-900/70 hover:bg-blue-400 dark:hover:bg-blue-700'
                                  : 'bg-slate-100 dark:bg-slate-800'
                            }`}
                          />
                        </div>
                        <span
                          className={`text-[10px] font-bold truncate max-w-full ${
                            d.isToday ? 'text-blue-700 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {d.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {showLatestTransactions && (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-blue-100 dark:border-slate-800 p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 inline-flex items-center justify-center">
                      <Receipt className="w-4 h-4" />
                    </span>
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                        {t('home.latestTransactionsTitle')}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {t('home.recentActivitySub')}
                      </p>
                    </div>
                  </div>
                  {canAccess('dailyMovements', 'view') && (
                    <button
                      type="button"
                      onClick={() => onOpenModule('dailyMovements')}
                      className="text-xs font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      {t('home.dailyLedgerLink')}
                    </button>
                  )}
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {latestTransactions.map((tx) => {
                    const rowClass =
                      'w-full py-2.5 flex items-center justify-between gap-3 text-xs text-start';
                    const content = (
                      <>
                        <div className="min-w-0">
                          <div className="font-bold text-slate-800 dark:text-slate-100 truncate">
                            {tx.title}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                            {tx.subtitle} · {formatTimeArabic(tx.date)}
                          </div>
                        </div>
                        <span
                          className={`font-extrabold tabular-nums shrink-0 ${
                            tx.kind === 'purchase'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {formatCurrency(tx.amount, currency)}
                        </span>
                      </>
                    );

                    return tx.invoice ? (
                      <button
                        key={tx.id}
                        type="button"
                        onClick={() => onPreviewInvoice(tx.invoice!)}
                        className={`${rowClass} hover:bg-blue-50/60 dark:hover:bg-slate-800/60 px-2 -mx-2 rounded-lg cursor-pointer transition-colors`}
                      >
                        {content}
                      </button>
                    ) : (
                      <div key={tx.id} className={rowClass}>
                        {content}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
};
