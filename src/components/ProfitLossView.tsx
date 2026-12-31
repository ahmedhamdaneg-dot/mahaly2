import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpDown,
  ArrowUpRight,
  Calendar,
  Download,
  Printer,
  Search,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { CATEGORIES, CATEGORY_MAP } from '../data/seedData';
import {
  CategoryId,
  Expense,
  Invoice,
  Product,
  PurchaseInvoice,
  SalesReturn,
  StockAdjustment,
  StoreSettings,
} from '../types/store';
import { exportToExcel } from '../utils/excel';
import { formatCurrency, formatNumber } from '../utils/formatters';
import { roundMoney } from '../utils/rounding';
import { useI18n } from '../i18n/I18nContext';
import { buildIntlLocale } from '../i18n/engine';

interface ProfitLossViewProps {
  products: Product[];
  invoices: Invoice[];
  salesReturns?: SalesReturn[];
  purchaseInvoices: PurchaseInvoice[];
  stockAdjustments?: StockAdjustment[];
  expenses: Expense[];
  settings: StoreSettings;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  onLogAction: (
    action: 'export',
    entity: string,
    details: string
  ) => void;
}

type PeriodPreset = 'this_month' | 'prev_month' | 'last_7' | 'all' | 'custom';

const CATEGORY_LABEL_KEYS: Record<CategoryId, { full: string; short: string }> = {
  plumbing: { full: 'profitLoss.catPlumbing', short: 'profitLoss.catPlumbingShort' },
  electrical: { full: 'profitLoss.catElectrical', short: 'profitLoss.catElectricalShort' },
  painting: { full: 'profitLoss.catPainting', short: 'profitLoss.catPaintingShort' },
  hardware: { full: 'profitLoss.catHardware', short: 'profitLoss.catHardwareShort' },
  carpentry: { full: 'profitLoss.catCarpentry', short: 'profitLoss.catCarpentryShort' },
  tools: { full: 'profitLoss.catTools', short: 'profitLoss.catToolsShort' },
};

function toYMD(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getMonthBounds(
  offsetMonths: number,
  localeTag: string
): { from: string; to: string; label: string } {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() + offsetMonths, 1);
  const end = new Date(now.getFullYear(), now.getMonth() + offsetMonths + 1, 0);
  const label = new Intl.DateTimeFormat(localeTag, {
    month: 'long',
    year: 'numeric',
  }).format(start);
  return { from: toYMD(start), to: toYMD(end), label };
}

interface PeriodMetrics {
  grossInvoicesTotal: number;
  outputVat: number;
  inputVat: number;
  netVat: number;
  netSales: number;
  cogs: number;
  grossProfit: number;
  operatingExpenses: number;
  salariesExpenses: number;
  stockAdjustmentVariance: number;
  preTaxProfit: number;
  incomeTax: number;
  netProfit: number;
  invoiceCount: number;
}

function computePeriodMetrics(
  invoices: Invoice[],
  salesReturns: SalesReturn[],
  purchaseInvoices: PurchaseInvoice[],
  expenses: Expense[],
  stockAdjustments: StockAdjustment[],
  fromDate: string,
  toDate: string,
  incomeTaxRate: number
): PeriodMetrics {
  const inRange = (iso: string) => {
    const day = iso.slice(0, 10);
    if (fromDate && day < fromDate) return false;
    if (toDate && day > toDate) return false;
    return true;
  };

  const filteredInv = invoices.filter((inv) => inRange(inv.createdAt));
  const filteredRet = salesReturns.filter((r) => inRange(r.date));
  const filteredPur = purchaseInvoices.filter((p) => inRange(p.date));
  const filteredExp = expenses.filter((e) => inRange(e.date));
  const filteredAdj = stockAdjustments.filter((a) => inRange(a.date));

  const grossInvoicesTotal = roundMoney(
    Math.max(
      0,
      filteredInv.reduce((s, i) => s + i.total, 0) -
        filteredRet.reduce((s, r) => s + r.total, 0)
    )
  );
  const outputVat = roundMoney(
    Math.max(
      0,
      filteredInv.reduce((s, i) => s + (i.taxAmount || 0), 0) -
        filteredRet.reduce((s, r) => s + (r.taxAmount || 0), 0)
    )
  );
  const inputVat = roundMoney(
    filteredPur.reduce((s, p) => s + (p.taxAmount || 0), 0)
  );
  const netVat = roundMoney(outputVat - inputVat);

  const netSales = roundMoney(
    Math.max(
      0,
      filteredInv.reduce(
        (s, i) => s + Math.max(0, i.total - (i.taxAmount || 0)),
        0
      ) -
        filteredRet.reduce(
          (s, r) => s + Math.max(0, r.total - (r.taxAmount || 0)),
          0
        )
    )
  );

  const cogs = roundMoney(
    Math.max(
      0,
      filteredInv.reduce(
        (s, inv) =>
          s +
          inv.items.reduce(
            (isum, item) => isum + item.purchasePrice * item.quantity,
            0
          ),
        0
      ) -
        filteredRet.reduce(
          (s, ret) =>
            s +
            ret.items.reduce(
              (isum, item) => isum + item.purchasePrice * item.quantity,
              0
            ),
          0
        )
    )
  );

  const grossProfit = roundMoney(netSales - cogs);
  const operatingExpenses = roundMoney(
    filteredExp
      .filter((e) => e.category !== 'salaries')
      .reduce((s, e) => s + e.amount, 0)
  );
  const salariesExpenses = roundMoney(
    filteredExp
      .filter((e) => e.category === 'salaries')
      .reduce((s, e) => s + e.amount, 0)
  );
  const stockAdjustmentVariance = roundMoney(
    filteredAdj.reduce((s, a) => s + a.totalVarianceValue, 0)
  );

  const preTaxProfit = roundMoney(
    grossProfit - operatingExpenses - salariesExpenses + stockAdjustmentVariance
  );
  const incomeTax =
    preTaxProfit > 0 && incomeTaxRate > 0
      ? roundMoney((preTaxProfit * incomeTaxRate) / 100)
      : 0;
  const netProfit = roundMoney(preTaxProfit - incomeTax);

  return {
    grossInvoicesTotal,
    outputVat,
    inputVat,
    netVat,
    netSales,
    cogs,
    grossProfit,
    operatingExpenses,
    salariesExpenses,
    stockAdjustmentVariance,
    preTaxProfit,
    incomeTax,
    netProfit,
    invoiceCount: filteredInv.length,
  };
}

export const ProfitLossView: React.FC<ProfitLossViewProps> = ({
  products,
  invoices,
  salesReturns = [],
  purchaseInvoices,
  stockAdjustments = [],
  expenses,
  settings,
  onNotify,
  onLogAction,
}) => {
  const { t, lang, dir, prefs } = useI18n();
  const localeTag = useMemo(
    () => buildIntlLocale({ ...prefs, language: lang }, true),
    [lang, prefs]
  );
  const currency = settings.currency;
  const thisMonth = useMemo(() => getMonthBounds(0, localeTag), [localeTag]);
  const prevMonth = useMemo(() => getMonthBounds(-1, localeTag), [localeTag]);

  const [preset, setPreset] = useState<PeriodPreset>('this_month');
  const [fromDate, setFromDate] = useState(thisMonth.from);
  const [toDate, setToDate] = useState(thisMonth.to);
  const [incomeTaxRate, setIncomeTaxRate] = useState<number>(0);

  // Product profit table controls
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | CategoryId>('all');
  const [sortBy, setSortBy] = useState<'profit' | 'revenue' | 'qty'>('profit');
  const [sortAsc, setSortAsc] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 8;

  const getCategoryLabel = (id: CategoryId, short = false) => {
    const keys = CATEGORY_LABEL_KEYS[id];
    if (!keys) return short ? CATEGORY_MAP[id]?.shortLabel || id : CATEGORY_MAP[id]?.label || id;
    return t(short ? keys.short : keys.full);
  };

  const applyPreset = (p: PeriodPreset) => {
    setPreset(p);
    setCurrentPage(1);
    if (p === 'this_month') {
      setFromDate(thisMonth.from);
      setToDate(thisMonth.to);
    } else if (p === 'prev_month') {
      setFromDate(prevMonth.from);
      setToDate(prevMonth.to);
    } else if (p === 'last_7') {
      const end = new Date();
      const start = new Date();
      start.setDate(end.getDate() - 6);
      setFromDate(toYMD(start));
      setToDate(toYMD(end));
    } else if (p === 'all') {
      setFromDate('');
      setToDate('');
    }
  };

  const currentMetrics = useMemo(
    () =>
      computePeriodMetrics(
        invoices,
        salesReturns,
        purchaseInvoices,
        expenses,
        stockAdjustments,
        fromDate,
        toDate,
        incomeTaxRate
      ),
    [invoices, salesReturns, purchaseInvoices, expenses, stockAdjustments, fromDate, toDate, incomeTaxRate]
  );

  // Always compute This Month vs Prev Month for comparison widget & chart
  const thisMonthMetrics = useMemo(
    () =>
      computePeriodMetrics(
        invoices,
        salesReturns,
        purchaseInvoices,
        expenses,
        stockAdjustments,
        thisMonth.from,
        thisMonth.to,
        incomeTaxRate
      ),
    [invoices, salesReturns, purchaseInvoices, expenses, stockAdjustments, thisMonth, incomeTaxRate]
  );

  const prevMonthMetrics = useMemo(
    () =>
      computePeriodMetrics(
        invoices,
        salesReturns,
        purchaseInvoices,
        expenses,
        stockAdjustments,
        prevMonth.from,
        prevMonth.to,
        incomeTaxRate
      ),
    [invoices, salesReturns, purchaseInvoices, expenses, stockAdjustments, prevMonth, incomeTaxRate]
  );

  const pctChange = (curr: number, prev: number): number | null => {
    if (prev === 0) return curr === 0 ? 0 : null;
    return ((curr - prev) / Math.abs(prev)) * 100;
  };

  const salesDelta = pctChange(thisMonthMetrics.netSales, prevMonthMetrics.netSales);
  const grossDelta = pctChange(
    thisMonthMetrics.grossProfit,
    prevMonthMetrics.grossProfit
  );
  const netDelta = pctChange(thisMonthMetrics.netProfit, prevMonthMetrics.netProfit);

  // Category & Product profit breakdowns within active filter
  const { categoryProfits, productProfits } = useMemo(() => {
    const productLookup = new Map(products.map((p) => [p.id, p]));
    const catMap = new Map<
      CategoryId,
      { revenue: number; cost: number; profit: number; qty: number }
    >();
    CATEGORIES.forEach((c) =>
      catMap.set(c.id, { revenue: 0, cost: 0, profit: 0, qty: 0 })
    );

    const prodMap = new Map<
      string,
      {
        productId: string;
        name: string;
        category: CategoryId;
        unit: string;
        qty: number;
        revenue: number;
        cost: number;
        profit: number;
      }
    >();

    const filteredInv = invoices.filter((inv) => {
      const day = inv.createdAt.slice(0, 10);
      if (fromDate && day < fromDate) return false;
      if (toDate && day > toDate) return false;
      return true;
    });

    filteredInv.forEach((inv) => {
      // Allocate invoice-level discount proportionally across line items (net pre-VAT)
      const invSubtotal = inv.subtotal || 1;
      const discountFactor = Math.max(0, (invSubtotal - inv.discount) / invSubtotal);

      inv.items.forEach((item) => {
        const prod = productLookup.get(item.productId);
        const catId: CategoryId = prod?.category || 'tools';
        const lineRevenue = item.sellPrice * item.quantity * discountFactor;
        const lineCost = item.purchasePrice * item.quantity;
        const lineProfit = lineRevenue - lineCost;

        const cEntry = catMap.get(catId);
        if (cEntry) {
          cEntry.revenue += lineRevenue;
          cEntry.cost += lineCost;
          cEntry.profit += lineProfit;
          cEntry.qty += item.quantity;
        }

        const existing = prodMap.get(item.productId);
        if (existing) {
          existing.qty += item.quantity;
          existing.revenue += lineRevenue;
          existing.cost += lineCost;
          existing.profit += lineProfit;
        } else {
          prodMap.set(item.productId, {
            productId: item.productId,
            name: item.name,
            category: catId,
            unit: item.unit,
            qty: item.quantity,
            revenue: lineRevenue,
            cost: lineCost,
            profit: lineProfit,
          });
        }
      });
    });

    const filteredRet = salesReturns.filter((r) => {
      const day = r.date.slice(0, 10);
      if (fromDate && day < fromDate) return false;
      if (toDate && day > toDate) return false;
      return true;
    });

    filteredRet.forEach((ret) => {
      const retNet = Math.max(0, ret.total - (ret.taxAmount || 0));
      const itemsSum = ret.items.reduce((s, it) => s + it.lineTotal, 0) || 1;
      const ratio = retNet / itemsSum;

      ret.items.forEach((item) => {
        const prod = productLookup.get(item.productId);
        const catId: CategoryId = prod?.category || 'tools';
        const lineRevenue = item.lineTotal * ratio;
        const lineCost = item.purchasePrice * item.quantity;
        const lineProfit = lineRevenue - lineCost;

        const cEntry = catMap.get(catId);
        if (cEntry) {
          cEntry.revenue = Math.max(0, cEntry.revenue - lineRevenue);
          cEntry.cost = Math.max(0, cEntry.cost - lineCost);
          cEntry.profit -= lineProfit;
          cEntry.qty = Math.max(0, cEntry.qty - item.quantity);
        }

        const existing = prodMap.get(item.productId);
        if (existing) {
          existing.qty = Math.max(0, existing.qty - item.quantity);
          existing.revenue = Math.max(0, existing.revenue - lineRevenue);
          existing.cost = Math.max(0, existing.cost - lineCost);
          existing.profit -= lineProfit;
        }
      });
    });

    const catList = CATEGORIES.map((c) => {
      const d = catMap.get(c.id)!;
      const margin = d.revenue > 0 ? (d.profit / d.revenue) * 100 : 0;
      return {
        id: c.id,
        label: c.label,
        revenue: d.revenue,
        cost: d.cost,
        profit: d.profit,
        qty: d.qty,
        margin,
      };
    }).sort((a, b) => b.profit - a.profit);

    return {
      categoryProfits: catList,
      productProfits: Array.from(prodMap.values()),
    };
  }, [products, invoices, salesReturns, fromDate, toDate]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = productProfits.filter((p) => {
      const matchesCat = catFilter === 'all' || p.category === catFilter;
      const matchesQ = !q || p.name.toLowerCase().includes(q);
      return matchesCat && matchesQ;
    });
    return [...list].sort((a, b) => {
      const valA = a[sortBy];
      const valB = b[sortBy];
      return sortAsc ? valA - valB : valB - valA;
    });
  }, [productProfits, search, catFilter, sortBy, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedProducts = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredProducts.slice(start, start + pageSize);
  }, [filteredProducts, safePage]);

  const isProfitable = currentMetrics.netProfit >= 0;
  const netMargin =
    currentMetrics.netSales > 0
      ? (currentMetrics.netProfit / currentMetrics.netSales) * 100
      : 0;
  const grossMargin =
    currentMetrics.netSales > 0
      ? (currentMetrics.grossProfit / currentMetrics.netSales) * 100
      : 0;

  // Comparison bar chart metrics
  const chartGroups = [
    {
      key: 'sales',
      label: t('profitLoss.chartSales'),
      curr: thisMonthMetrics.netSales,
      prev: prevMonthMetrics.netSales,
    },
    {
      key: 'cost',
      label: t('profitLoss.chartCost'),
      curr: thisMonthMetrics.cogs,
      prev: prevMonthMetrics.cogs,
    },
    {
      key: 'grossProfit',
      label: t('profitLoss.chartGrossProfit'),
      curr: Math.max(0, thisMonthMetrics.grossProfit),
      prev: Math.max(0, prevMonthMetrics.grossProfit),
    },
    {
      key: 'expenses',
      label: t('profitLoss.chartExpenses'),
      curr:
        thisMonthMetrics.operatingExpenses +
        thisMonthMetrics.salariesExpenses +
        thisMonthMetrics.incomeTax,
      prev:
        prevMonthMetrics.operatingExpenses +
        prevMonthMetrics.salariesExpenses +
        prevMonthMetrics.incomeTax,
    },
    {
      key: 'netProfit',
      label: t('profitLoss.chartNetProfit'),
      curr: Math.max(0, thisMonthMetrics.netProfit),
      prev: Math.max(0, prevMonthMetrics.netProfit),
    },
  ];
  const chartMax = Math.max(
    1,
    ...chartGroups.flatMap((g) => [g.curr, g.prev])
  );

  const handleExportExcel = () => {
    const rows = filteredProducts.map((p) => ({
      [t('profitLoss.colExcelProduct')]: p.name,
      [t('profitLoss.colExcelCategory')]: getCategoryLabel(p.category, false),
      [t('profitLoss.colExcelQty')]: p.qty,
      [t('profitLoss.colExcelNetSales')]: Number(p.revenue.toFixed(2)),
      [t('profitLoss.colExcelCost')]: Number(p.cost.toFixed(2)),
      [t('profitLoss.colExcelProfit')]: Number(p.profit.toFixed(2)),
      [t('profitLoss.colExcelMargin')]:
        p.revenue > 0 ? Number(((p.profit / p.revenue) * 100).toFixed(1)) : 0,
    }));
    exportToExcel(
      rows,
      t('profitLoss.sheetName'),
      `profit-loss-${new Date().toISOString().slice(0, 10)}.xlsx`,
      dir === 'rtl'
    );
    onLogAction(
      'export',
      t('profitLoss.logEntity'),
      t('profitLoss.logExport', { count: rows.length })
    );
    onNotify(t('profitLoss.exportSuccess'));
  };

  return (
    <div className="h-full overflow-y-auto desktop-scroll pe-1 space-y-4 printable-section">
      {/* Header & Period Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {t('profitLoss.title')}
          </h1>
          <p className="text-xs text-slate-500">
            {t('profitLoss.subtitle')}
          </p>
        </div>

        <div className="no-print flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-blue-300 rounded-lg cursor-pointer"
          >
            <Download className="w-4 h-4 text-slate-600" />
            <span>{t('profitLoss.exportExcel')}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>{t('profitLoss.printReport')}</span>
          </button>
        </div>
      </div>

      {/* Period Filter Bar */}
      <div className="no-print bg-white rounded-xl border border-blue-100 p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-1.5 flex-wrap">
          <Calendar className="w-4 h-4 text-blue-600 me-1" />
          {(
            [
              { id: 'this_month', label: t('profitLoss.presetThisMonth') },
              { id: 'prev_month', label: t('profitLoss.presetPrevMonth') },
              { id: 'last_7', label: t('profitLoss.presetLast7') },
              { id: 'all', label: t('profitLoss.presetAll') },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p.id)}
              className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                preset === p.id
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-blue-50'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-slate-500 font-semibold">{t('profitLoss.from')}</span>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => {
              setPreset('custom');
              setFromDate(e.target.value);
            }}
            className="px-2.5 py-1 border border-slate-200 rounded-lg tabular-nums"
          />
          <span className="text-slate-500 font-semibold">{t('profitLoss.to')}</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => {
              setPreset('custom');
              setToDate(e.target.value);
            }}
            className="px-2.5 py-1 border border-slate-200 rounded-lg tabular-nums"
          />
          <div className="flex items-center gap-1.5 ps-2 border-s border-slate-200">
            <span className="text-slate-500 font-semibold">{t('profitLoss.incomeTaxRate')}</span>
            <input
              type="number"
              min="0"
              max="50"
              step="0.5"
              value={incomeTaxRate}
              onChange={(e) =>
                setIncomeTaxRate(Math.max(0, Math.min(50, Number(e.target.value) || 0)))
              }
              className="w-16 px-2 py-1 border border-slate-200 rounded-lg text-center font-bold tabular-nums"
            />
          </div>
        </div>
      </div>

      {/* Hero Profit/Loss Verdict Banner */}
      <div
        className={`rounded-2xl border p-5 flex flex-wrap items-center justify-between gap-4 shadow-sm ${
          isProfitable
            ? 'rtl:bg-gradient-to-l ltr:bg-gradient-to-r from-emerald-600 to-emerald-700 border-emerald-700 text-white'
            : 'rtl:bg-gradient-to-l ltr:bg-gradient-to-r from-rose-600 to-rose-700 border-rose-700 text-white'
        }`}
      >
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
            {isProfitable ? (
              <TrendingUp className="w-8 h-8 text-white" />
            ) : (
              <TrendingDown className="w-8 h-8 text-white" />
            )}
          </div>
          <div>
            <div className="text-xs font-bold text-white/85">
              {t('profitLoss.netResultLabel', { count: formatNumber(currentMetrics.invoiceCount) })}
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold mt-0.5 tabular-nums">
              {isProfitable ? t('profitLoss.storeProfitPrefix') : t('profitLoss.storeLossPrefix')}
              {formatCurrency(Math.abs(currentMetrics.netProfit), currency)}
            </div>
            <div className="text-xs text-white/85 mt-1 tabular-nums">
              {t('profitLoss.grossMarginLabel', {
                value: formatNumber(Number(grossMargin.toFixed(1))),
              })}{' '}
              ·{' '}
              {t('profitLoss.netMarginLabel', {
                value: formatNumber(Number(netMargin.toFixed(1))),
              })}
            </div>
          </div>
        </div>

        <div className="bg-white/15 rounded-xl px-4 py-3 text-xs space-y-1 min-w-[220px]">
          <div className="flex justify-between gap-4">
            <span className="text-white/85">{t('profitLoss.outputVatLabel')}</span>
            <span className="font-bold tabular-nums">
              {formatCurrency(currentMetrics.outputVat, currency)}
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-white/85">{t('profitLoss.inputVatLabel')}</span>
            <span className="font-bold tabular-nums">
              {formatCurrency(currentMetrics.inputVat, currency)}
            </span>
          </div>
          <div className="flex justify-between gap-4 pt-1 border-t border-white/20">
            <span className="font-bold">{t('profitLoss.netVatLabel')}</span>
            <span className="font-extrabold tabular-nums">
              {formatCurrency(currentMetrics.netVat, currency)}
            </span>
          </div>
        </div>
      </div>

      {/* P&L Waterfall Equation + Monthly Comparison */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* P&L Waterfall */}
        <div className="xl:col-span-5 bg-white rounded-xl border border-blue-100 p-4 space-y-2.5 text-xs">
          <h2 className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-100">
            {t('profitLoss.statementTitle')}
          </h2>

          <div className="flex items-center justify-between py-1.5">
            <span className="font-semibold text-slate-700">
              {t('profitLoss.lineNetSales')}
            </span>
            <span className="font-extrabold text-blue-700 text-sm tabular-nums">
              {formatCurrency(currentMetrics.netSales, currency)}
            </span>
          </div>

          <div className="flex items-center justify-between py-1.5 text-rose-700">
            <span className="font-semibold">{t('profitLoss.lineCogs')}</span>
            <span className="font-bold tabular-nums">
              -{formatCurrency(currentMetrics.cogs, currency)}
            </span>
          </div>

          <div className="flex items-center justify-between py-2 px-3 rounded-lg bg-blue-50/70 border border-blue-100 font-extrabold text-slate-900">
            <span>{t('profitLoss.lineGrossProfit')}</span>
            <span
              className={`text-sm tabular-nums ${
                currentMetrics.grossProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              {formatCurrency(currentMetrics.grossProfit, currency)}
            </span>
          </div>

          <div className="flex items-center justify-between py-1.5 text-rose-600">
            <span className="font-semibold">{t('profitLoss.lineOperatingExpenses')}</span>
            <span className="font-bold tabular-nums">
              -{formatCurrency(currentMetrics.operatingExpenses, currency)}
            </span>
          </div>

          <div className="flex items-center justify-between py-1.5 text-rose-600">
            <span className="font-semibold">{t('profitLoss.lineSalaries')}</span>
            <span className="font-bold tabular-nums">
              -{formatCurrency(currentMetrics.salariesExpenses, currency)}
            </span>
          </div>

          <div
            className={`flex items-center justify-between py-1.5 ${
              currentMetrics.stockAdjustmentVariance < 0
                ? 'text-rose-600'
                : currentMetrics.stockAdjustmentVariance > 0
                ? 'text-emerald-700'
                : 'text-slate-500'
            }`}
          >
            <span className="font-semibold">{t('profitLoss.lineStockVariance')}</span>
            <span className="font-bold tabular-nums">
              {currentMetrics.stockAdjustmentVariance > 0 ? '+' : ''}
              {formatCurrency(currentMetrics.stockAdjustmentVariance, currency)}
            </span>
          </div>

          <div className="flex items-center justify-between py-1.5 text-amber-700">
            <span className="font-semibold">
              {t('profitLoss.lineIncomeTax', { rate: formatNumber(incomeTaxRate) })}
            </span>
            <span className="font-bold tabular-nums">
              -{formatCurrency(currentMetrics.incomeTax, currency)}
            </span>
          </div>

          <div
            className={`flex items-center justify-between py-2.5 px-3 rounded-xl border font-extrabold text-sm ${
              isProfitable
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <span>
              {isProfitable
                ? t('profitLoss.lineNetProfitFinal')
                : t('profitLoss.lineNetLossFinal')}
            </span>
            <span className="text-base tabular-nums">
              {formatCurrency(currentMetrics.netProfit, currency)}
            </span>
          </div>
        </div>

        {/* Comparison vs Previous Month + SVG Chart */}
        <div className="xl:col-span-7 bg-white rounded-xl border border-blue-100 p-4 flex flex-col justify-between space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {t('profitLoss.compareTitle')}
              </h2>
              <p className="text-[11px] text-slate-500">
                {t('profitLoss.compareSubtitle', {
                  curr: thisMonth.label,
                  prev: prevMonth.label,
                })}
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-bold">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-blue-600 inline-block" />
                {t('profitLoss.legendCurrentMonth')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-slate-300 inline-block" />
                {t('profitLoss.legendPrevMonth')}
              </span>
            </div>
          </div>

          {/* 3 Delta Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            {[
              {
                title: t('profitLoss.cardMonthlySales'),
                curr: thisMonthMetrics.netSales,
                prev: prevMonthMetrics.netSales,
                delta: salesDelta,
              },
              {
                title: t('profitLoss.cardGrossProfit'),
                curr: thisMonthMetrics.grossProfit,
                prev: prevMonthMetrics.grossProfit,
                delta: grossDelta,
              },
              {
                title: t('profitLoss.cardNetProfit'),
                curr: thisMonthMetrics.netProfit,
                prev: prevMonthMetrics.netProfit,
                delta: netDelta,
              },
            ].map((card) => (
              <div
                key={card.title}
                className="p-3 rounded-xl bg-[#F8FAFF] border border-blue-100 space-y-1"
              >
                <div className="text-slate-500 font-semibold">{card.title}</div>
                <div className="text-sm font-extrabold text-slate-900 tabular-nums">
                  {formatCurrency(card.curr, currency)}
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400 tabular-nums">
                    {t('profitLoss.prevPrefix', {
                      value: formatCurrency(card.prev, currency),
                    })}
                  </span>
                  {card.delta !== null && (
                    <span
                      className={`inline-flex items-center gap-0.5 font-extrabold tabular-nums ${
                        card.delta >= 0 ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {card.delta >= 0 ? (
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      ) : (
                        <ArrowDownRight className="w-3.5 h-3.5" />
                      )}
                      {formatNumber(Math.abs(Number(card.delta.toFixed(1))))}%
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* SVG Bar Chart */}
          <div className="w-full pt-1">
            <svg
              viewBox="0 0 600 175"
              className="w-full h-44 overflow-visible"
              aria-label={t('profitLoss.chartAriaLabel')}
            >
              {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
                const y = 135 - tick * 115;
                return (
                  <line
                    key={tick}
                    x1="20"
                    x2="585"
                    y1={y}
                    y2={y}
                    stroke="#E2E8F0"
                    strokeDasharray="3 3"
                  />
                );
              })}

              {chartGroups.map((g, idx) => {
                const centerX = 76 + idx * 112;
                const currH = Math.max(4, (g.curr / chartMax) * 115);
                const prevH = Math.max(4, (g.prev / chartMax) * 115);
                return (
                  <g key={g.key}>
                    {/* Previous Month */}
                    <rect
                      x={centerX - 24}
                      y={135 - prevH}
                      width="20"
                      height={prevH}
                      rx="4"
                      fill="#CBD5E1"
                    />
                    {/* Current Month */}
                    <rect
                      x={centerX + 2}
                      y={135 - currH}
                      width="20"
                      height={currH}
                      rx="4"
                      fill={g.key === 'netProfit' ? '#059669' : '#2563EB'}
                    />
                    <text
                      x={centerX}
                      y="157"
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="700"
                      fill="#475569"
                    >
                      {g.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      </div>

      {/* Category Profit Breakdown */}
      <div className="bg-white rounded-xl border border-blue-100 p-4 space-y-3">
        <h2 className="text-sm font-bold text-slate-900">{t('profitLoss.categoryProfitTitle')}</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {categoryProfits.map((cat) => (
            <div
              key={cat.id}
              className="p-3 rounded-xl border border-slate-100 bg-slate-50/60 space-y-1.5"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900">{getCategoryLabel(cat.id, false)}</span>
                <span
                  className={`font-extrabold tabular-nums ${
                    cat.profit >= 0 ? 'text-emerald-700' : 'text-rose-600'
                  }`}
                >
                  {formatCurrency(cat.profit, currency)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                <span>
                  {t('profitLoss.salesLabel', {
                    value: formatCurrency(cat.revenue, currency),
                  })}
                </span>
                <span>
                  {t('profitLoss.costLabel', {
                    value: formatCurrency(cat.cost, currency),
                  })}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-500"
                  style={{
                    width: `${Math.min(100, Math.max(0, cat.margin))}%`,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Product Profit Table */}
      <div className="bg-white rounded-xl border border-blue-100 flex flex-col overflow-hidden">
        <div className="p-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
          <h2 className="text-sm font-bold text-slate-900">
            {t('profitLoss.productProfitTitle', {
              count: formatNumber(filteredProducts.length),
            })}
          </h2>

          <div className="no-print flex items-center gap-2 flex-wrap">
            <div className="relative w-56">
              <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder={t('profitLoss.searchProductPlaceholder')}
                className="w-full ps-9 pe-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
              />
            </div>

            <select
              value={catFilter}
              onChange={(e) => {
                setCatFilter(e.target.value as 'all' | CategoryId);
                setCurrentPage(1);
              }}
              className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white font-semibold"
            >
              <option value="all">{t('profitLoss.allCategories')}</option>
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {getCategoryLabel(c.id, false)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-start border-collapse text-xs">
            <thead className="bg-[#F4F8FF] text-slate-600 font-bold border-b border-blue-100">
              <tr>
                <th className="py-2.5 px-4">{t('profitLoss.colProduct')}</th>
                <th className="py-2.5 px-4">{t('profitLoss.colCategory')}</th>
                <th className="py-2.5 px-4 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      if (sortBy === 'qty') setSortAsc((v) => !v);
                      else {
                        setSortBy('qty');
                        setSortAsc(false);
                      }
                    }}
                    className="inline-flex items-center gap-1 hover:text-blue-700 cursor-pointer"
                  >
                    <span>{t('profitLoss.colQty')}</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      if (sortBy === 'revenue') setSortAsc((v) => !v);
                      else {
                        setSortBy('revenue');
                        setSortAsc(false);
                      }
                    }}
                    className="inline-flex items-center gap-1 hover:text-blue-700 cursor-pointer"
                  >
                    <span>{t('profitLoss.colNetSales')}</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4 text-center">{t('profitLoss.colCost')}</th>
                <th className="py-2.5 px-4 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      if (sortBy === 'profit') setSortAsc((v) => !v);
                      else {
                        setSortBy('profit');
                        setSortAsc(false);
                      }
                    }}
                    className="inline-flex items-center gap-1 hover:text-blue-700 cursor-pointer"
                  >
                    <span>{t('profitLoss.colProfit')}</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4 text-end">{t('profitLoss.colMargin')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedProducts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    {t('profitLoss.emptySales')}
                  </td>
                </tr>
              ) : (
                paginatedProducts.map((p) => {
                  const margin = p.revenue > 0 ? (p.profit / p.revenue) * 100 : 0;
                  return (
                    <tr key={p.productId} className="hover:bg-blue-50/40">
                      <td className="py-2.5 px-4 font-bold text-slate-900">{p.name}</td>
                      <td className="py-2.5 px-4 text-slate-600">
                        {getCategoryLabel(p.category, true)}
                      </td>
                      <td className="py-2.5 px-4 text-center tabular-nums font-semibold">
                        {formatNumber(p.qty)} {p.unit}
                      </td>
                      <td className="py-2.5 px-4 text-center tabular-nums font-bold text-blue-700">
                        {formatCurrency(p.revenue, currency)}
                      </td>
                      <td className="py-2.5 px-4 text-center tabular-nums text-slate-600">
                        {formatCurrency(p.cost, currency)}
                      </td>
                      <td
                        className={`py-2.5 px-4 text-center tabular-nums font-extrabold ${
                          p.profit >= 0 ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        {formatCurrency(p.profit, currency)}
                      </td>
                      <td className="py-2.5 px-4 text-end tabular-nums font-bold text-slate-700">
                        {formatNumber(Number(margin.toFixed(1)))}%
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="no-print px-4 py-2 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between text-xs text-slate-500">
          <span className="tabular-nums">
            {t('profitLoss.showingCount', {
              shown: formatNumber(paginatedProducts.length),
              total: formatNumber(filteredProducts.length),
            })}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1 rounded border border-slate-200 bg-white disabled:opacity-40 cursor-pointer"
            >
              {t('profitLoss.prev')}
            </button>
            <span className="px-2 font-bold tabular-nums">
              {formatNumber(safePage)} / {formatNumber(totalPages)}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="px-2.5 py-1 rounded border border-slate-200 bg-white disabled:opacity-40 cursor-pointer"
            >
              {t('profitLoss.next')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
