import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowDownRight,
  ArrowUpDown,
  ArrowUpRight,
  BarChart3,
  Download,
  Flame,
  Printer,
  Search,
  Snowflake,
  UserCheck,
  Users,
} from 'lucide-react';
import { CATEGORIES } from '../data/seedData';
import { CategoryId, Invoice, Product, SalesReturn, StoreSettings } from '../types/store';
import { exportToExcel } from '../utils/excel';
import { formatCurrency, formatNumber } from '../utils/formatters';
import { useI18n } from '../i18n/I18nContext';

const CATEGORY_LABEL_KEYS: Record<CategoryId, { full: string; short: string }> = {
  plumbing: { full: 'profitLoss.catPlumbing', short: 'profitLoss.catPlumbingShort' },
  electrical: { full: 'profitLoss.catElectrical', short: 'profitLoss.catElectricalShort' },
  painting: { full: 'profitLoss.catPainting', short: 'profitLoss.catPaintingShort' },
  hardware: { full: 'profitLoss.catHardware', short: 'profitLoss.catHardwareShort' },
  carpentry: { full: 'profitLoss.catCarpentry', short: 'profitLoss.catCarpentryShort' },
  tools: { full: 'profitLoss.catTools', short: 'profitLoss.catToolsShort' },
};

interface SalesAnalyticsViewProps {
  products: Product[];
  invoices: Invoice[];
  salesReturns?: SalesReturn[];
  settings: StoreSettings;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  onLogAction: (
    action: 'export',
    entity: string,
    details: string
  ) => void;
}

function toYMD(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function monthRange(offset: number) {
  const now = new Date();
  const s = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const e = new Date(now.getFullYear(), now.getMonth() + offset + 1, 0);
  return { from: toYMD(s), to: toYMD(e) };
}

interface AnalyticsSlice {
  totalSales: number;
  totalProfit: number;
  invoiceCount: number;
  unitsSold: number;
  byCategory: {
    id: CategoryId;
    label: string;
    sales: number;
    profit: number;
    qty: number;
  }[];
  byProduct: {
    productId: string;
    name: string;
    category: CategoryId;
    unit: string;
    qty: number;
    sales: number;
    profit: number;
    currentStock: number;
  }[];
  byCustomer: {
    name: string;
    invoices: number;
    sales: number;
    profit: number;
  }[];
  byCashier: {
    name: string;
    invoices: number;
    sales: number;
    profit: number;
  }[];
}

function computeSlice(
  invoices: Invoice[],
  salesReturns: SalesReturn[],
  products: Product[],
  fromDate: string,
  toDate: string,
  cashCustomerFallback: string,
  unspecifiedFallback: string,
  categoryLabelFn: (id: CategoryId) => string
): AnalyticsSlice {
  const prodLookup = new Map(products.map((p) => [p.id, p]));
  const filtered = invoices.filter((inv) => {
    const day = inv.createdAt.slice(0, 10);
    if (fromDate && day < fromDate) return false;
    if (toDate && day > toDate) return false;
    return true;
  });
  const filteredReturns = salesReturns.filter((r) => {
    const day = r.date.slice(0, 10);
    if (fromDate && day < fromDate) return false;
    if (toDate && day > toDate) return false;
    return true;
  });

  const catMap = new Map<
    CategoryId,
    { sales: number; profit: number; qty: number }
  >();
  CATEGORIES.forEach((c) => catMap.set(c.id, { sales: 0, profit: 0, qty: 0 }));

  const prodMap = new Map<
    string,
    {
      productId: string;
      name: string;
      category: CategoryId;
      unit: string;
      qty: number;
      sales: number;
      profit: number;
      currentStock: number;
    }
  >();

  // Initialize all existing products so stagnant/zero-movement items show up cleanly
  products.forEach((p) => {
    prodMap.set(p.id, {
      productId: p.id,
      name: p.name,
      category: p.category,
      unit: p.unit,
      qty: 0,
      sales: 0,
      profit: 0,
      currentStock: p.stock,
    });
  });

  const custMap = new Map<
    string,
    { name: string; invoices: number; sales: number; profit: number }
  >();
  const cashierMap = new Map<
    string,
    { name: string; invoices: number; sales: number; profit: number }
  >();

  let totalSales = 0;
  let totalProfit = 0;
  let unitsSold = 0;

  filtered.forEach((inv) => {
    const invNetSales = Math.max(0, inv.total - (inv.taxAmount || 0));
    const invSubtotal = inv.subtotal || 1;
    const discountFactor = Math.max(0, (invSubtotal - inv.discount) / invSubtotal);
    let invProfit = 0;

    inv.items.forEach((item) => {
      const prod = prodLookup.get(item.productId);
      const catId: CategoryId = prod?.category || 'tools';
      const lineSales = item.sellPrice * item.quantity * discountFactor;
      const lineCost = item.purchasePrice * item.quantity;
      const lineProfit = lineSales - lineCost;

      invProfit += lineProfit;
      unitsSold += item.quantity;

      const c = catMap.get(catId);
      if (c) {
        c.sales += lineSales;
        c.profit += lineProfit;
        c.qty += item.quantity;
      }

      const existingP = prodMap.get(item.productId);
      if (existingP) {
        existingP.qty += item.quantity;
        existingP.sales += lineSales;
        existingP.profit += lineProfit;
      } else {
        prodMap.set(item.productId, {
          productId: item.productId,
          name: item.name,
          category: catId,
          unit: item.unit,
          qty: item.quantity,
          sales: lineSales,
          profit: lineProfit,
          currentStock: prod?.stock ?? 0,
        });
      }
    });

    totalSales += invNetSales;
    totalProfit += invProfit;

    const custKey = inv.customerName || cashCustomerFallback;
    const cRec = custMap.get(custKey) || {
      name: custKey,
      invoices: 0,
      sales: 0,
      profit: 0,
    };
    cRec.invoices += 1;
    cRec.sales += invNetSales;
    cRec.profit += invProfit;
    custMap.set(custKey, cRec);

    const cashKey = inv.cashierName || unspecifiedFallback;
    const kRec = cashierMap.get(cashKey) || {
      name: cashKey,
      invoices: 0,
      sales: 0,
      profit: 0,
    };
    kRec.invoices += 1;
    kRec.sales += invNetSales;
    kRec.profit += invProfit;
    cashierMap.set(cashKey, kRec);
  });

  filteredReturns.forEach((ret) => {
    const retNetSales = Math.max(0, ret.total - (ret.taxAmount || 0));
    const itemsSum = ret.items.reduce((s, it) => s + it.lineTotal, 0) || 1;
    const ratio = retNetSales / itemsSum;
    let retProfit = 0;

    ret.items.forEach((item) => {
      const prod = prodLookup.get(item.productId);
      const catId: CategoryId = prod?.category || 'tools';
      const lineSales = item.lineTotal * ratio;
      const lineCost = item.purchasePrice * item.quantity;
      const lineProfit = lineSales - lineCost;

      retProfit += lineProfit;
      unitsSold = Math.max(0, unitsSold - item.quantity);

      const c = catMap.get(catId);
      if (c) {
        c.sales = Math.max(0, c.sales - lineSales);
        c.profit -= lineProfit;
        c.qty = Math.max(0, c.qty - item.quantity);
      }

      const existingP = prodMap.get(item.productId);
      if (existingP) {
        existingP.qty = Math.max(0, existingP.qty - item.quantity);
        existingP.sales = Math.max(0, existingP.sales - lineSales);
        existingP.profit -= lineProfit;
      }
    });

    totalSales = Math.max(0, totalSales - retNetSales);
    totalProfit -= retProfit;

    const custKey = ret.customerName || cashCustomerFallback;
    const cRec = custMap.get(custKey);
    if (cRec) {
      cRec.sales = Math.max(0, cRec.sales - retNetSales);
      cRec.profit -= retProfit;
    }
  });

  return {
    totalSales,
    totalProfit,
    invoiceCount: filtered.length,
    unitsSold,
    byCategory: CATEGORIES.map((c) => ({
      id: c.id,
      label: categoryLabelFn(c.id),
      ...catMap.get(c.id)!,
    })).sort((a, b) => b.sales - a.sales),
    byProduct: Array.from(prodMap.values()),
    byCustomer: Array.from(custMap.values()).sort((a, b) => b.sales - a.sales),
    byCashier: Array.from(cashierMap.values()).sort((a, b) => b.sales - a.sales),
  };
}

export const SalesAnalyticsView: React.FC<SalesAnalyticsViewProps> = ({
  products,
  invoices,
  salesReturns = [],
  settings,
  onNotify,
  onLogAction,
}) => {
  const { t, dir } = useI18n();
  const pctSuffix = dir === 'rtl' ? '٪' : '%';
  const currency = settings.currency;
  const currMonth = useMemo(() => monthRange(0), []);
  const prevMonth = useMemo(() => monthRange(-1), []);

  // Period A (Primary)
  const [fromA, setFromA] = useState(currMonth.from);
  const [toA, setToA] = useState(currMonth.to);

  // Period B (Comparison)
  const [compareEnabled, setCompareEnabled] = useState(true);
  const [fromB, setFromB] = useState(prevMonth.from);
  const [toB, setToB] = useState(prevMonth.to);

  // Breakdown view tabs & table controls
  const [dimensionTab, setDimensionTab] = useState<
    'products' | 'customers' | 'cashiers'
  >('products');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | CategoryId>('all');
  const [sortBy, setSortBy] = useState<'sales' | 'profit' | 'qty'>('sales');
  const [sortAsc, setSortAsc] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 8;

  const cashCustomerFallback = t('salesAnalytics.cashCustomerFallback');
  const unspecifiedFallback = t('salesAnalytics.unspecifiedFallback');

  const sliceA = useMemo(
    () =>
      computeSlice(
        invoices,
        salesReturns,
        products,
        fromA,
        toA,
        cashCustomerFallback,
        unspecifiedFallback,
        (id) => t(CATEGORY_LABEL_KEYS[id].full)
      ),
    [invoices, salesReturns, products, fromA, toA, cashCustomerFallback, unspecifiedFallback, t]
  );
  const sliceB = useMemo(
    () =>
      computeSlice(
        invoices,
        salesReturns,
        products,
        fromB,
        toB,
        cashCustomerFallback,
        unspecifiedFallback,
        (id) => t(CATEGORY_LABEL_KEYS[id].full)
      ),
    [invoices, salesReturns, products, fromB, toB, cashCustomerFallback, unspecifiedFallback, t]
  );

  const fastestMoving = useMemo(
    () => [...sliceA.byProduct].sort((a, b) => b.qty - a.qty).slice(0, 5),
    [sliceA.byProduct]
  );
  const slowestMoving = useMemo(
    () => [...sliceA.byProduct].sort((a, b) => a.qty - b.qty).slice(0, 5),
    [sliceA.byProduct]
  );

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = sliceA.byProduct.filter((p) => {
      const matchesCat = catFilter === 'all' || p.category === catFilter;
      const matchesQ = !q || p.name.toLowerCase().includes(q);
      return matchesCat && matchesQ;
    });
    return [...list].sort((a, b) => {
      const cmp = a[sortBy] - b[sortBy];
      return sortAsc ? cmp : -cmp;
    });
  }, [sliceA.byProduct, search, catFilter, sortBy, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedProducts = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredProducts.slice(start, start + pageSize);
  }, [filteredProducts, safePage]);

  const deltaPct = (a: number, b: number) => {
    if (b === 0) return a === 0 ? 0 : null;
    return ((a - b) / Math.abs(b)) * 100;
  };

  const maxCatSales = Math.max(
    1,
    ...sliceA.byCategory.map((c) => c.sales),
    ...(compareEnabled ? sliceB.byCategory.map((c) => c.sales) : [0])
  );

  const handleExportExcel = () => {
    const rows = filteredProducts.map((p) => ({
      [t('salesAnalytics.colExcelProduct')]: p.name,
      [t('salesAnalytics.colExcelCategory')]: t(CATEGORY_LABEL_KEYS[p.category]?.full || p.category),
      [t('salesAnalytics.colExcelQty')]: p.qty,
      [t('salesAnalytics.colExcelSales')]: Number(p.sales.toFixed(2)),
      [t('salesAnalytics.colExcelProfit')]: Number(p.profit.toFixed(2)),
      [t('salesAnalytics.colExcelStock')]: p.currentStock,
    }));
    exportToExcel(
      rows,
      t('salesAnalytics.sheetName'),
      `sales-analytics-${new Date().toISOString().slice(0, 10)}.xlsx`,
      dir === 'rtl'
    );
    onLogAction(
      'export',
      t('salesAnalytics.logEntity'),
      t('salesAnalytics.logExport', { count: rows.length })
    );
    onNotify(t('salesAnalytics.exportSuccess'));
  };

  return (
    <div className="h-full overflow-y-auto desktop-scroll pe-1 space-y-4 printable-section">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {t('salesAnalytics.title')}
          </h1>
          <p className="text-xs text-slate-500">
            {t('salesAnalytics.subtitle')}
          </p>
        </div>

        <div className="no-print flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-blue-300 rounded-lg cursor-pointer"
          >
            <Download className="w-4 h-4 text-slate-600" />
            <span>{t('salesAnalytics.exportExcel')}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>{t('salesAnalytics.printAnalysis')}</span>
          </button>
        </div>
      </div>

      {/* Period A & Comparison Period B Controls */}
      <div className="no-print bg-white rounded-xl border border-blue-100 p-3.5 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2 py-1 rounded bg-blue-600 text-white font-bold">
              {t('salesAnalytics.periodABadge')}
            </span>
            <span className="text-slate-500">{t('salesAnalytics.from')}</span>
            <input
              type="date"
              value={fromA}
              onChange={(e) => setFromA(e.target.value)}
              className="px-2 py-1 border border-slate-200 rounded-lg tabular-nums"
            />
            <span className="text-slate-500">{t('salesAnalytics.to')}</span>
            <input
              type="date"
              value={toA}
              onChange={(e) => setToA(e.target.value)}
              className="px-2 py-1 border border-slate-200 rounded-lg tabular-nums"
            />
            <button
              type="button"
              onClick={() => {
                setFromA('');
                setToA('');
              }}
              className="px-2.5 py-1 bg-slate-100 hover:bg-blue-50 text-slate-700 rounded-lg font-semibold cursor-pointer"
            >
              {t('salesAnalytics.allPeriods')}
            </button>
          </div>

          <label className="inline-flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={compareEnabled}
              onChange={(e) => setCompareEnabled(e.target.checked)}
              className="rounded border-slate-300 text-blue-600"
            />
            <span>{t('salesAnalytics.compareToggle')}</span>
          </label>
        </div>

        {compareEnabled && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
            <span className="px-2 py-1 rounded bg-slate-600 text-white font-bold">
              {t('salesAnalytics.periodBBadge')}
            </span>
            <span className="text-slate-500">{t('salesAnalytics.from')}</span>
            <input
              type="date"
              value={fromB}
              onChange={(e) => setFromB(e.target.value)}
              className="px-2 py-1 border border-slate-200 rounded-lg tabular-nums"
            />
            <span className="text-slate-500">{t('salesAnalytics.to')}</span>
            <input
              type="date"
              value={toB}
              onChange={(e) => setToB(e.target.value)}
              className="px-2 py-1 border border-slate-200 rounded-lg tabular-nums"
            />
          </div>
        )}
      </div>

      {/* 4 KPI Summary Cards with Comparison */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 text-xs">
        {[
          {
            label: t('salesAnalytics.kpiNetSalesA'),
            valA: formatCurrency(sliceA.totalSales, currency),
            valB: formatCurrency(sliceB.totalSales, currency),
            delta: deltaPct(sliceA.totalSales, sliceB.totalSales),
            color: 'text-blue-700',
          },
          {
            label: t('salesAnalytics.kpiGrossProfitA'),
            valA: formatCurrency(sliceA.totalProfit, currency),
            valB: formatCurrency(sliceB.totalProfit, currency),
            delta: deltaPct(sliceA.totalProfit, sliceB.totalProfit),
            color: 'text-emerald-700',
          },
          {
            label: t('salesAnalytics.kpiInvoicesA'),
            valA: t('salesAnalytics.invoiceUnit', { count: formatNumber(sliceA.invoiceCount) }),
            valB: t('salesAnalytics.invoiceUnit', { count: formatNumber(sliceB.invoiceCount) }),
            delta: deltaPct(sliceA.invoiceCount, sliceB.invoiceCount),
            color: 'text-slate-900',
          },
          {
            label: t('salesAnalytics.kpiUnitsA'),
            valA: t('salesAnalytics.unitCount', { count: formatNumber(sliceA.unitsSold) }),
            valB: t('salesAnalytics.unitCount', { count: formatNumber(sliceB.unitsSold) }),
            delta: deltaPct(sliceA.unitsSold, sliceB.unitsSold),
            color: 'text-indigo-700',
          },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="bg-white rounded-xl border border-blue-100 p-4 space-y-1.5"
          >
            <div className="text-slate-500 font-semibold">{kpi.label}</div>
            <div className={`text-xl font-extrabold tabular-nums ${kpi.color}`}>
              {kpi.valA}
            </div>
            {compareEnabled && (
              <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-100">
                <span className="text-slate-400 tabular-nums">
                  {t('salesAnalytics.periodBPrefix', { value: kpi.valB })}
                </span>
                {kpi.delta !== null && (
                  <span
                    className={`inline-flex items-center gap-0.5 font-extrabold tabular-nums ${
                      kpi.delta >= 0 ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {kpi.delta >= 0 ? (
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    ) : (
                      <ArrowDownRight className="w-3.5 h-3.5" />
                    )}
                    {formatNumber(Math.abs(Number(kpi.delta.toFixed(1))))}{pctSuffix}
                  </span>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Category Comparison + Fastest/Slowest Moving */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Sales & Profit by Category */}
        <div className="xl:col-span-6 bg-white rounded-xl border border-blue-100 p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <BarChart3 className="w-4 h-4 text-blue-600" />
              <span>{t('salesAnalytics.byCategoryTitle')}</span>
            </h2>
            {compareEnabled && (
              <div className="flex items-center gap-3 text-[11px] font-bold">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded bg-blue-600 inline-block" />
                  {t('salesAnalytics.legendA')}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded bg-slate-300 inline-block" />
                  {t('salesAnalytics.legendB')}
                </span>
              </div>
            )}
          </div>

          <div className="space-y-3 text-xs">
            {sliceA.byCategory.map((cat) => {
              const catB = sliceB.byCategory.find((x) => x.id === cat.id);
              const wA = (cat.sales / maxCatSales) * 100;
              const wB = catB ? (catB.sales / maxCatSales) * 100 : 0;
              return (
                <div key={cat.id} className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800">{cat.label}</span>
                    <div className="flex items-center gap-3 tabular-nums">
                      <span className="font-bold text-blue-700">
                        {formatCurrency(cat.sales, currency)}
                      </span>
                      <span className="text-[11px] font-bold text-emerald-700">
                        {t('salesAnalytics.profitPrefix', { value: formatCurrency(cat.profit, currency) })}
                      </span>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-blue-600"
                        style={{ width: `${wA}%` }}
                      />
                    </div>
                    {compareEnabled && (
                      <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-slate-400"
                          style={{ width: `${wB}%` }}
                        />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Fastest & Slowest Moving Items */}
        <div className="xl:col-span-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white rounded-xl border border-emerald-200 p-4 space-y-2.5">
            <h2 className="text-sm font-bold text-emerald-800 flex items-center gap-1.5 pb-2 border-b border-slate-100">
              <Flame className="w-4 h-4 text-emerald-600" />
              <span>{t('salesAnalytics.topMovingTitle')}</span>
            </h2>
            <div className="space-y-2 text-xs">
              {fastestMoving.map((p, idx) => (
                <div
                  key={p.productId}
                  className="p-2.5 rounded-lg bg-emerald-50/50 border border-emerald-100 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 truncate">
                      {formatNumber(idx + 1)}. {p.name}
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      {t('salesAnalytics.profitPrefix', { value: formatCurrency(p.profit, currency) })}
                    </div>
                  </div>
                  <span className="px-2 py-1 rounded bg-emerald-600 text-white font-extrabold tabular-nums shrink-0">
                    {formatNumber(p.qty)} {p.unit}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-amber-200 p-4 space-y-2.5">
            <h2 className="text-sm font-bold text-amber-800 flex items-center gap-1.5 pb-2 border-b border-slate-100">
              <Snowflake className="w-4 h-4 text-amber-600" />
              <span>{t('salesAnalytics.slowMovingTitle')}</span>
            </h2>
            <div className="space-y-2 text-xs">
              {slowestMoving.map((p, idx) => (
                <div
                  key={p.productId}
                  className="p-2.5 rounded-lg bg-amber-50/50 border border-amber-100 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 truncate">
                      {formatNumber(idx + 1)}. {p.name}
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      {t('salesAnalytics.stockBalance', { qty: formatNumber(p.currentStock), unit: p.unit })}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-1 rounded font-extrabold tabular-nums shrink-0 ${
                      p.qty === 0
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {formatNumber(p.qty)} {p.unit}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Multi-Dimension Analysis Table */}
      <div className="bg-white rounded-xl border border-blue-100 flex flex-col overflow-hidden">
        <div className="p-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="no-print flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'products', label: t('salesAnalytics.tabProducts'), icon: Activity },
                { id: 'customers', label: t('salesAnalytics.tabCustomers'), icon: Users },
                { id: 'cashiers', label: t('salesAnalytics.tabCashiers'), icon: UserCheck },
              ] as const
            ).map((tabItem) => {
              const Icon = tabItem.icon;
              return (
                <button
                  key={tabItem.id}
                  type="button"
                  onClick={() => setDimensionTab(tabItem.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 font-bold rounded-md cursor-pointer ${
                    dimensionTab === tabItem.id
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tabItem.label}</span>
                </button>
              );
            })}
          </div>

          {dimensionTab === 'products' && (
            <div className="no-print flex items-center gap-2 flex-wrap">
              <div className="relative w-52">
                <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder={t('salesAnalytics.searchProductPlaceholder')}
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
                <option value="all">{t('salesAnalytics.allCategories')}</option>
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {t(CATEGORY_LABEL_KEYS[c.id].full)}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {dimensionTab === 'products' && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-start border-collapse text-xs">
                <thead className="bg-[#F4F8FF] text-slate-600 font-bold border-b border-blue-100">
                  <tr>
                    <th className="py-2.5 px-4 text-start">{t('salesAnalytics.colProduct')}</th>
                    <th className="py-2.5 px-4 text-start">{t('salesAnalytics.colCategory')}</th>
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
                        <span>{t('salesAnalytics.colQtySold')}</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-2.5 px-4 text-center">
                      <button
                        type="button"
                        onClick={() => {
                          if (sortBy === 'sales') setSortAsc((v) => !v);
                          else {
                            setSortBy('sales');
                            setSortAsc(false);
                          }
                        }}
                        className="inline-flex items-center gap-1 hover:text-blue-700 cursor-pointer"
                      >
                        <span>{t('salesAnalytics.colSales')}</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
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
                        <span>{t('salesAnalytics.colProfit')}</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-2.5 px-4 text-end">{t('salesAnalytics.colStock')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedProducts.map((p) => (
                    <tr key={p.productId} className="hover:bg-blue-50/40">
                      <td className="py-2.5 px-4 font-bold text-slate-900">{p.name}</td>
                      <td className="py-2.5 px-4 text-slate-600">
                        {t(CATEGORY_LABEL_KEYS[p.category]?.short || '')}
                      </td>
                      <td className="py-2.5 px-4 text-center tabular-nums font-bold">
                        {formatNumber(p.qty)} {p.unit}
                      </td>
                      <td className="py-2.5 px-4 text-center tabular-nums font-bold text-blue-700">
                        {formatCurrency(p.sales, currency)}
                      </td>
                      <td className="py-2.5 px-4 text-center tabular-nums font-extrabold text-emerald-700">
                        {formatCurrency(p.profit, currency)}
                      </td>
                      <td className="py-2.5 px-4 text-end tabular-nums text-slate-600">
                        {formatNumber(p.currentStock)} {p.unit}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="no-print px-4 py-2 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between text-xs text-slate-500">
              <span className="tabular-nums">
                {t('salesAnalytics.showingCount', {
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
                  {t('salesAnalytics.prev')}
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
                  {t('salesAnalytics.next')}
                </button>
              </div>
            </div>
          </>
        )}

        {dimensionTab === 'customers' && (
          <div className="overflow-x-auto">
            <table className="w-full text-start border-collapse text-xs">
              <thead className="bg-[#F4F8FF] text-slate-600 font-bold border-b border-blue-100">
                <tr>
                  <th className="py-2.5 px-4 text-start">{t('salesAnalytics.colCustomer')}</th>
                  <th className="py-2.5 px-4 text-center">{t('salesAnalytics.colInvoices')}</th>
                  <th className="py-2.5 px-4 text-center">{t('salesAnalytics.colTotalSales')}</th>
                  <th className="py-2.5 px-4 text-end">{t('salesAnalytics.colProfitContrib')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sliceA.byCustomer.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-slate-400">
                      {t('salesAnalytics.emptySales')}
                    </td>
                  </tr>
                ) : (
                  sliceA.byCustomer.map((c) => (
                    <tr key={c.name} className="hover:bg-blue-50/40">
                      <td className="py-2.5 px-4 font-bold text-slate-900">{c.name}</td>
                      <td className="py-2.5 px-4 text-center tabular-nums">
                        {formatNumber(c.invoices)}
                      </td>
                      <td className="py-2.5 px-4 text-center font-bold text-blue-700 tabular-nums">
                        {formatCurrency(c.sales, currency)}
                      </td>
                      <td className="py-2.5 px-4 text-end font-extrabold text-emerald-700 tabular-nums">
                        {formatCurrency(c.profit, currency)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {dimensionTab === 'cashiers' && (
          <div className="overflow-x-auto">
            <table className="w-full text-start border-collapse text-xs">
              <thead className="bg-[#F4F8FF] text-slate-600 font-bold border-b border-blue-100">
                <tr>
                  <th className="py-2.5 px-4 text-start">{t('salesAnalytics.colCashier')}</th>
                  <th className="py-2.5 px-4 text-center">{t('salesAnalytics.colInvoices')}</th>
                  <th className="py-2.5 px-4 text-center">{t('salesAnalytics.colTotalSales')}</th>
                  <th className="py-2.5 px-4 text-end">{t('salesAnalytics.colProfitAchieved')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sliceA.byCashier.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-slate-400">
                      {t('salesAnalytics.emptySales')}
                    </td>
                  </tr>
                ) : (
                  sliceA.byCashier.map((k) => (
                    <tr key={k.name} className="hover:bg-blue-50/40">
                      <td className="py-2.5 px-4 font-bold text-slate-900">{k.name}</td>
                      <td className="py-2.5 px-4 text-center tabular-nums">
                        {formatNumber(k.invoices)}
                      </td>
                      <td className="py-2.5 px-4 text-center font-bold text-blue-700 tabular-nums">
                        {formatCurrency(k.sales, currency)}
                      </td>
                      <td className="py-2.5 px-4 text-end font-extrabold text-emerald-700 tabular-nums">
                        {formatCurrency(k.profit, currency)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
