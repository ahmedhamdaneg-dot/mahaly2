import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Coins,
  Copy,
  Download,
  FileSpreadsheet,
  Mail,
  MessageCircle,
  PackageSearch,
  Printer,
  ReceiptText,
  Scale,
  Users,
  Wallet,
} from 'lucide-react';
import { CATEGORIES } from '../data/seedData';
import {
  CategoryId,
  Customer,
  Expense,
  Invoice,
  Product,
  SalesReturn,
  StoreState,
} from '../types/store';
import { exportToExcel } from '../utils/excel';
import {
  formatCurrency,
  formatDateArabic,
  formatDateTimeArabic,
  formatNumber,
  isSameDay,
} from '../utils/formatters';
import {
  buildBalanceSheet,
  buildIncomeStatement,
  buildItemMovementLedger,
  buildUnifiedAccountStatement,
} from '../utils/phase8';
import { useI18n } from '../i18n/I18nContext';
import { StoreLogo } from './StoreLogo';

const CATEGORY_LABEL_KEYS: Record<CategoryId, string> = {
  plumbing: 'profitLoss.catPlumbing',
  electrical: 'profitLoss.catElectrical',
  painting: 'profitLoss.catPainting',
  hardware: 'profitLoss.catHardware',
  carpentry: 'profitLoss.catCarpentry',
  tools: 'profitLoss.catTools',
};

interface ReportsViewProps {
  products: Product[];
  invoices: Invoice[];
  salesReturns?: SalesReturn[];
  expenses: Expense[];
  customers: Customer[];
  currency: string;
  storeState?: StoreState;
  showReportLogo?: boolean;
  logoUrl?: string;
  canViewProfits?: boolean;
  allowedReportKeys?: string[];
  onNotify?: (msg: string, type?: 'success' | 'error') => void;
}

type ReportTab = 'sales' | 'balanceSheet' | 'incomeStatement' | 'itemCard' | 'unifiedStatement';

export const ReportsView: React.FC<ReportsViewProps> = ({
  products,
  invoices,
  salesReturns = [],
  expenses,
  customers,
  currency,
  storeState,
  showReportLogo = true,
  logoUrl,
  canViewProfits = true,
  allowedReportKeys,
  onNotify,
}) => {
  const { t, dir } = useI18n();
  const pctSuffix = dir === 'rtl' ? '٪' : '%';
  const [reportTab, setReportTab] = useState<ReportTab>('sales');
  const [period, setPeriod] = useState<'today' | 'week' | 'all'>('all');

  const isReportAllowed = (key: ReportTab): boolean => {
    if ((key === 'incomeStatement' || key === 'balanceSheet') && !canViewProfits) {
      return false;
    }
    if (allowedReportKeys && allowedReportKeys.length > 0) {
      if (key === 'sales') return allowedReportKeys.includes('salesSummary');
      return allowedReportKeys.includes(key);
    }
    return true;
  };

  // Income Statement date filters
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Item Movement card selected product
  const [selectedProductId, setSelectedProductId] = useState<string>(products[0]?.id || '');

  // Unified Account statement party filter
  const [selectedPartyId, setSelectedPartyId] = useState<string>('all');

  const filteredData = useMemo(() => {
    const now = new Date();
    const weekAgo = new Date();
    weekAgo.setDate(now.getDate() - 7);

    const invs = invoices.filter((inv) => {
      if (period === 'today') return isSameDay(inv.createdAt, now);
      if (period === 'week') return new Date(inv.createdAt) >= weekAgo;
      return true;
    });

    const rets = salesReturns.filter((r) => {
      if (period === 'today') return isSameDay(r.date, now);
      if (period === 'week') return new Date(r.date) >= weekAgo;
      return true;
    });

    const exps = expenses.filter((exp) => {
      if (period === 'today') return isSameDay(exp.date, now);
      if (period === 'week') return new Date(exp.date) >= weekAgo;
      return true;
    });

    return { invs, rets, exps };
  }, [invoices, salesReturns, expenses, period]);

  const metrics = useMemo(() => {
    const grossSales = filteredData.invs.reduce(
      (s, i) => s + Math.max(0, i.total - (i.taxAmount || 0)),
      0
    );
    const returnsNet = filteredData.rets.reduce(
      (s, r) => s + Math.max(0, r.total - (r.taxAmount || 0)),
      0
    );
    const totalSales = Math.max(0, grossSales - returnsNet);
    const totalDiscounts = filteredData.invs.reduce((s, i) => s + i.discount, 0);
    const grossCogs = filteredData.invs.reduce(
      (s, i) =>
        s +
        i.items.reduce(
          (isum, item) =>
            isum + item.purchasePrice * (item.baseQuantity ?? item.quantity * (item.conversionFactor || 1)),
          0
        ),
      0
    );
    const returnsCogs = filteredData.rets.reduce(
      (s, r) =>
        s +
        r.items.reduce(
          (isum, item) =>
            isum + item.purchasePrice * (item.baseQuantity ?? item.quantity * (item.conversionFactor || 1)),
          0
        ),
      0
    );
    const totalCogs = Math.max(0, grossCogs - returnsCogs);
    const totalExpenses = filteredData.exps.reduce((s, e) => s + e.amount, 0);
    const netProfit = totalSales - totalCogs - totalExpenses;
    const creditReceivable = customers
      .filter((c) => c.type !== 'supplier')
      .reduce((s, c) => s + c.balance, 0);

    return { totalSales, totalDiscounts, totalExpenses, netProfit, creditReceivable };
  }, [filteredData, customers]);

  const categoryBreakdown = useMemo(() => {
    const map: Record<CategoryId, number> = {
      plumbing: 0,
      electrical: 0,
      painting: 0,
      hardware: 0,
      carpentry: 0,
      tools: 0,
    };

    const productCatMap = new Map<string, CategoryId>();
    products.forEach((p) => productCatMap.set(p.id, p.category));

    filteredData.invs.forEach((inv) => {
      const discountFactor =
        inv.subtotal > 0 ? Math.max(0, inv.subtotal - inv.discount) / inv.subtotal : 1;
      inv.items.forEach((item) => {
        const cat = productCatMap.get(item.productId) || 'tools';
        map[cat] += item.sellPrice * item.quantity * discountFactor;
      });
    });

    filteredData.rets.forEach((ret) => {
      const retNet = Math.max(0, ret.total - (ret.taxAmount || 0));
      const itemsSum = ret.items.reduce((s, it) => s + it.lineTotal, 0) || 1;
      const ratio = retNet / itemsSum;
      ret.items.forEach((item) => {
        const cat = productCatMap.get(item.productId) || 'tools';
        map[cat] = Math.max(0, map[cat] - item.lineTotal * ratio);
      });
    });

    const maxVal = Math.max(...Object.values(map), 1);
    return CATEGORIES.map((c) => ({
      ...c,
      label: t(CATEGORY_LABEL_KEYS[c.id]),
      amount: map[c.id],
      percent: Math.round((map[c.id] / maxVal) * 100),
    })).sort((a, b) => b.amount - a.amount);
  }, [filteredData.invs, filteredData.rets, products, t]);

  const topItems = useMemo(() => {
    const agg = new Map<
      string,
      { name: string; unit: string; qty: number; revenue: number }
    >();
    filteredData.invs.forEach((inv) => {
      const discountFactor =
        inv.subtotal > 0 ? Math.max(0, inv.subtotal - inv.discount) / inv.subtotal : 1;
      inv.items.forEach((item) => {
        const lineRevenue = item.sellPrice * item.quantity * discountFactor;
        const prev = agg.get(item.productId);
        if (prev) {
          prev.qty += item.quantity;
          prev.revenue += lineRevenue;
        } else {
          agg.set(item.productId, {
            name: item.name,
            unit: item.unit,
            qty: item.quantity,
            revenue: lineRevenue,
          });
        }
      });
    });
    return Array.from(agg.values())
      .filter((x) => x.qty > 0 || x.revenue > 0)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);
  }, [filteredData.invs]);

  // Accountant Reports
  const balanceSheet = useMemo(
    () => (storeState ? buildBalanceSheet(storeState) : null),
    [storeState]
  );
  const incomeStatement = useMemo(
    () => (storeState ? buildIncomeStatement(storeState, fromDate, toDate) : null),
    [storeState, fromDate, toDate]
  );
  const itemLedger = useMemo(
    () =>
      storeState && selectedProductId
        ? buildItemMovementLedger(storeState, selectedProductId)
        : [],
    [storeState, selectedProductId]
  );
  const unifiedStatement = useMemo(
    () =>
      storeState
        ? buildUnifiedAccountStatement(
            storeState,
            selectedPartyId === 'all' ? undefined : selectedPartyId
          )
        : [],
    [storeState, selectedPartyId]
  );

  // Shareable plain-text summary for WhatsApp / Email / Clipboard
  const shareSummaryText = useMemo(() => {
    const storeTitle = storeState?.settings.storeName || t('reports.defaultStoreLabel');
    if (reportTab === 'balanceSheet' && balanceSheet) {
      return [
        t('reports.shareBalanceSheetTitle', {
          store: storeTitle,
          date: formatDateArabic(balanceSheet.asOfDate),
        }),
        t('reports.shareTotalAssets', {
          value: formatCurrency(balanceSheet.assets.totalAssets, currency),
        }),
        t('reports.shareTreasury', {
          value: formatCurrency(balanceSheet.assets.treasuryCash, currency),
        }),
        t('reports.shareReceivables', {
          value: formatCurrency(balanceSheet.assets.customerReceivables, currency),
        }),
        t('reports.shareInventory', {
          value: formatCurrency(balanceSheet.assets.inventoryCost, currency),
        }),
        t('reports.shareTotalLiab', {
          value: formatCurrency(balanceSheet.liabilities.totalLiabilities, currency),
        }),
        t('reports.shareTotalEquity', {
          value: formatCurrency(balanceSheet.equity.totalEquity, currency),
        }),
        balanceSheet.isBalanced
          ? t('reports.shareStatusBalanced')
          : t('reports.shareStatusDiff', { diff: formatCurrency(balanceSheet.balanceDiff, currency) }),
      ].join('\n');
    }
    if (reportTab === 'incomeStatement' && incomeStatement) {
      return [
        t('reports.shareIncomeTitle', { store: storeTitle }),
        t('reports.shareNetSales', { value: formatCurrency(incomeStatement.netSales, currency) }),
        t('reports.shareCogs', { value: formatCurrency(incomeStatement.cogs, currency) }),
        t('reports.shareGrossProfit', {
          value: formatCurrency(incomeStatement.grossProfit, currency),
          margin: formatNumber(incomeStatement.grossMarginPercent),
        }),
        t('reports.shareOpExp', {
          value: formatCurrency(incomeStatement.totalOperatingExpenses, currency),
        }),
        t('reports.shareNetOpProfit', {
          value: formatCurrency(incomeStatement.netOperatingProfit, currency),
        }),
      ].join('\n');
    }
    if (reportTab === 'itemCard') {
      const p = products.find((x) => x.id === selectedProductId);
      return [
        t('reports.shareItemCardTitle', { name: p?.name || '' }),
        t('reports.shareCurrentStock', {
          stock: formatNumber(p?.stock || 0),
          unit: p?.unit || '',
        }),
        t('reports.shareMovementsCount', { count: formatNumber(itemLedger.length) }),
      ].join('\n');
    }
    if (reportTab === 'unifiedStatement') {
      const totalDebit = unifiedStatement.reduce((s, x) => s + x.debit, 0);
      const totalCredit = unifiedStatement.reduce((s, x) => s + x.credit, 0);
      return [
        t('reports.shareUnifiedTitle', { store: storeTitle }),
        t('reports.shareEntriesCount', { count: formatNumber(unifiedStatement.length) }),
        t('reports.shareTotalDebit', { value: formatCurrency(totalDebit, currency) }),
        t('reports.shareTotalCredit', { value: formatCurrency(totalCredit, currency) }),
      ].join('\n');
    }
    return [
      t('reports.shareSalesTitle', { store: storeTitle }),
      t('reports.shareSalesTotal', { value: formatCurrency(metrics.totalSales, currency) }),
      t('reports.shareEstProfit', { value: formatCurrency(metrics.netProfit, currency) }),
      t('reports.shareExpTotal', { value: formatCurrency(metrics.totalExpenses, currency) }),
    ].join('\n');
  }, [
    reportTab,
    storeState,
    balanceSheet,
    incomeStatement,
    products,
    selectedProductId,
    itemLedger.length,
    unifiedStatement,
    metrics,
    currency,
    t,
  ]);

  const handleExportActiveExcel = () => {
    const colItem = t('reports.colExcelItem');
    const colVal = t('reports.colExcelValue');
    if (reportTab === 'balanceSheet' && balanceSheet) {
      exportToExcel(
        [
          { [colItem]: t('reports.xlAssetTreasury'), [colVal]: balanceSheet.assets.treasuryCash },
          { [colItem]: t('reports.xlAssetReceivables'), [colVal]: balanceSheet.assets.customerReceivables },
          { [colItem]: t('reports.xlAssetInventory'), [colVal]: balanceSheet.assets.inventoryCost },
          { [colItem]: t('reports.xlTotalAssets'), [colVal]: balanceSheet.assets.totalAssets },
          { [colItem]: t('reports.xlLiabSuppliers'), [colVal]: balanceSheet.liabilities.supplierPayables },
          { [colItem]: t('reports.xlLiabVat'), [colVal]: balanceSheet.liabilities.vatLiability },
          { [colItem]: t('reports.xlLiabOther'), [colVal]: balanceSheet.liabilities.otherLiabilities },
          { [colItem]: t('reports.xlEquityCapital'), [colVal]: balanceSheet.equity.ownerAndPartnersCapital },
          { [colItem]: t('reports.xlEquityEarnings'), [colVal]: balanceSheet.equity.retainedAndCurrentEarnings },
          { [colItem]: t('reports.xlTotalLiabEquity'), [colVal]: balanceSheet.totalLiabilitiesAndEquity },
        ],
        t('reports.sheetBalanceSheet'),
        'balance-sheet.xlsx',
        dir === 'rtl'
      );
    } else if (reportTab === 'incomeStatement' && incomeStatement) {
      exportToExcel(
        [
          { [colItem]: t('reports.xlGrossSalesExTax'), [colVal]: incomeStatement.grossSalesExTax },
          { [colItem]: t('reports.xlSalesReturnsExTax'), [colVal]: incomeStatement.salesReturnsExTax },
          { [colItem]: t('reports.xlNetSales'), [colVal]: incomeStatement.netSales },
          { [colItem]: t('reports.xlCogs'), [colVal]: incomeStatement.cogs },
          { [colItem]: t('reports.xlGrossProfit'), [colVal]: incomeStatement.grossProfit },
          { [colItem]: t('reports.xlSalaries'), [colVal]: incomeStatement.salariesExpenses },
          { [colItem]: t('reports.xlRentUtilities'), [colVal]: incomeStatement.rentAndUtilitiesExpenses },
          { [colItem]: t('reports.xlTransport'), [colVal]: incomeStatement.transportExpenses },
          { [colItem]: t('reports.xlOtherExp'), [colVal]: incomeStatement.otherExpenses },
          { [colItem]: t('reports.xlTotalOpExp'), [colVal]: incomeStatement.totalOperatingExpenses },
          { [colItem]: t('reports.xlStockVariance'), [colVal]: incomeStatement.stockVarianceImpact },
          { [colItem]: t('reports.xlNetOpProfit'), [colVal]: incomeStatement.netOperatingProfit },
        ],
        t('reports.sheetIncomeStatement'),
        'income-statement.xlsx',
        dir === 'rtl'
      );
    } else if (reportTab === 'itemCard') {
      const p = products.find((x) => x.id === selectedProductId);
      exportToExcel(
        itemLedger.map((e) => ({
          [t('reports.colExcelDate')]: formatDateTimeArabic(e.date),
          [t('reports.colExcelMoveKind')]: e.kindLabel,
          [t('reports.colExcelRef')]: e.reference,
          [t('reports.colExcelPlace')]: e.partyOrPlace,
          [t('reports.colExcelIn')]: e.qtyIn,
          [t('reports.colExcelOut')]: e.qtyOut,
          [t('reports.colExcelPrice')]: e.unitPrice,
          [t('reports.colExcelRunning')]: e.runningQty,
        })),
        t('reports.sheetItemCard'),
        `item-movement-${p?.name || 'product'}.xlsx`,
        dir === 'rtl'
      );
    } else if (reportTab === 'unifiedStatement') {
      exportToExcel(
        unifiedStatement.map((l) => ({
          [t('reports.colExcelDate')]: formatDateTimeArabic(l.date),
          [t('reports.colExcelAccount')]: l.partyName,
          [t('reports.colExcelType')]:
            l.partyType === 'supplier' ? t('reports.partySupplier') : t('reports.partyCustomer'),
          [t('reports.colExcelRef')]: l.reference,
          [t('reports.colExcelDesc')]: l.description,
          [t('reports.colExcelDebit')]: l.debit,
          [t('reports.colExcelCredit')]: l.credit,
          [t('reports.colExcelRunning')]: l.runningBalance,
        })),
        t('reports.sheetUnified'),
        'unified-account-statement.xlsx',
        dir === 'rtl'
      );
    } else {
      exportToExcel(
        topItems.map((item) => ({
          [t('reports.colProduct')]: item.name,
          [t('reports.colExcelUnit')]: item.unit,
          [t('reports.colExcelQty')]: item.qty,
          [t('reports.colExcelSales')]: item.revenue,
        })),
        t('reports.sheetSalesSummary'),
        'sales-summary.xlsx',
        dir === 'rtl'
      );
    }
    onNotify?.(t('reports.exportSuccess'));
  };

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(shareSummaryText);
      onNotify?.(t('reports.copySuccess'));
    } catch {
      onNotify?.(t('reports.copyError'), 'error');
    }
  };

  return (
    <div className="space-y-4">
      {/* Header & Accountant Tabs */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{t('reports.title')}</h1>
          <p className="text-xs text-slate-500">
            {t('reports.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{t('reports.printPdf')}</span>
          </button>
          <button
            type="button"
            onClick={handleExportActiveExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:border-emerald-300 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            <span>{t('reports.excel')}</span>
          </button>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(shareSummaryText)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg whitespace-nowrap"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>{t('reports.whatsapp')}</span>
          </a>
          <a
            href={`mailto:?subject=${encodeURIComponent(
              t('reports.emailSubject', { store: storeState?.settings.storeName || '' })
            )}&body=${encodeURIComponent(shareSummaryText)}`}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-slate-700 bg-white border border-slate-200 rounded-lg whitespace-nowrap"
          >
            <Mail className="w-3.5 h-3.5 text-blue-600" />
            <span>{t('reports.email')}</span>
          </a>
          <button
            type="button"
            onClick={handleCopySummary}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-600 bg-white border border-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
            title={t('reports.copyTitle')}
          >
            <Copy className="w-3.5 h-3.5" />
            <span>{t('reports.copy')}</span>
          </button>
        </div>
      </div>

      {/* Report Tab Switcher */}
      <div className="no-print bg-white rounded-xl border border-blue-100 p-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg flex-wrap">
          {(
            [
              { id: 'sales', label: t('reports.tabSales'), icon: BarChart3 },
              { id: 'balanceSheet', label: t('reports.tabBalanceSheet'), icon: Scale },
              { id: 'incomeStatement', label: t('reports.tabIncomeStatement'), icon: FileSpreadsheet },
              { id: 'itemCard', label: t('reports.tabItemCard'), icon: PackageSearch },
              { id: 'unifiedStatement', label: t('reports.tabUnifiedStatement'), icon: Users },
            ] as const
          )
            .filter((tabItem) => isReportAllowed(tabItem.id))
            .map((tabItem) => {
              const Icon = tabItem.icon;
              return (
                <button
                  key={tabItem.id}
                  type="button"
                  onClick={() => setReportTab(tabItem.id)}
                  className={`px-3 py-1.5 font-bold rounded-md cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                    reportTab === tabItem.id
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tabItem.label}</span>
                </button>
              );
            })}
        </div>

        {reportTab === 'sales' && (
          <div className="flex items-center gap-1 p-1 bg-slate-50 rounded-lg">
            {(
              [
                { id: 'today', label: t('reports.periodToday') },
                { id: 'week', label: t('reports.periodWeek') },
                { id: 'all', label: t('reports.periodAll') },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriod(p.id)}
                className={`px-3 py-1 font-bold rounded-md cursor-pointer ${
                  period === p.id
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Printable Report Body */}
      <div className="printable-section space-y-4">
        <div className="bg-white rounded-xl border border-blue-100 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {showReportLogo && (
              <div className="w-11 h-11 rounded-xl bg-[#F4F8FF] border border-blue-100 flex items-center justify-center p-1.5 shrink-0">
                <StoreLogo
                  className="w-8 h-8"
                  logoUrl={logoUrl ?? storeState?.settings.logoUrl}
                />
              </div>
            )}
            <div>
              <div className="text-sm font-extrabold text-slate-900">
                {storeState?.settings.storeName || t('reports.defaultStoreReport')}
              </div>
              <div className="text-[11px] text-slate-500">
                {storeState?.settings.storeSubtitle || t('reports.title')}
                {storeState?.settings.phone ? ` · ${storeState.settings.phone}` : ''}
              </div>
            </div>
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums">
            {t('reports.reportDate', { date: formatDateTimeArabic(new Date().toISOString()) })}
          </div>
        </div>
        {reportTab === 'sales' && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <div className="bg-white rounded-xl border border-blue-100 p-4">
                <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
                  <span>{t('reports.kpiTotalSales')}</span>
                  <BarChart3 className="w-4 h-4 text-blue-600" />
                </div>
                <div className="text-2xl font-extrabold text-blue-700 tabular-nums mt-2">
                  {formatCurrency(metrics.totalSales, currency)}
                </div>
                <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
                  {t('reports.fromInvoices', { count: formatNumber(filteredData.invs.length) })}
                </div>
              </div>

              <div className="bg-white rounded-xl border border-blue-100 p-4">
                <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
                  <span>{t('reports.kpiNetProfit')}</span>
                  <Coins className="w-4 h-4 text-emerald-600" />
                </div>
                <div className="text-2xl font-extrabold text-emerald-600 tabular-nums mt-2">
                  {formatCurrency(metrics.netProfit, currency)}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">{t('reports.afterCostAndExp')}</div>
              </div>

              <div className="bg-white rounded-xl border border-blue-100 p-4">
                <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
                  <span>{t('reports.kpiExpenses')}</span>
                  <ReceiptText className="w-4 h-4 text-rose-500" />
                </div>
                <div className="text-2xl font-extrabold text-rose-600 tabular-nums mt-2">
                  {formatCurrency(metrics.totalExpenses, currency)}
                </div>
                <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
                  {t('reports.totalDiscounts', { value: formatCurrency(metrics.totalDiscounts, currency) })}
                </div>
              </div>

              <div className="bg-white rounded-xl border border-blue-100 p-4">
                <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
                  <span>{t('reports.kpiReceivables')}</span>
                  <Wallet className="w-4 h-4 text-amber-600" />
                </div>
                <div className="text-2xl font-extrabold text-amber-700 tabular-nums mt-2">
                  {formatCurrency(metrics.creditReceivable, currency)}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">{t('reports.dueFromCustomers')}</div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-6 bg-white rounded-xl border border-blue-100 p-5">
                <h2 className="text-sm font-bold text-slate-900 mb-4">
                  {t('reports.salesByCategory')}
                </h2>
                <div className="space-y-3.5">
                  {categoryBreakdown.map((cat) => (
                    <div key={cat.id}>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-bold text-slate-800">{cat.label}</span>
                        <span className="font-bold text-blue-700 tabular-nums">
                          {formatCurrency(cat.amount, currency)}
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full rtl:bg-gradient-to-l ltr:bg-gradient-to-r from-blue-600 to-emerald-500 rounded-full transition-all duration-300"
                          style={{ width: `${cat.percent}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-6 bg-white rounded-xl border border-blue-100 p-5">
                <h2 className="text-sm font-bold text-slate-900 mb-4">{t('reports.topItemsTitle')}</h2>
                {topItems.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400">
                    {t('reports.emptySales')}
                  </div>
                ) : (
                  <table className="w-full text-start border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 text-slate-500 font-bold">
                        <th className="py-2 text-start">{t('reports.colProduct')}</th>
                        <th className="py-2 text-center">{t('reports.colQtySold')}</th>
                        <th className="py-2 text-end">{t('reports.colTotalSales')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {topItems.map((item, idx) => (
                        <tr key={idx}>
                          <td className="py-2.5 font-semibold text-slate-800">{item.name}</td>
                          <td className="py-2.5 text-center tabular-nums text-slate-600">
                            {formatNumber(item.qty)} {item.unit}
                          </td>
                          <td className="py-2.5 text-end font-bold text-emerald-600 tabular-nums">
                            {formatCurrency(item.revenue, currency)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </>
        )}

        {reportTab === 'balanceSheet' && balanceSheet && (
          <div className="bg-white rounded-xl border border-blue-100 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  {t('reports.balanceSheetTitle')}
                </h2>
                <p className="text-xs text-slate-500 tabular-nums">
                  {t('reports.asOfDate', {
                    date: formatDateArabic(balanceSheet.asOfDate),
                    store: storeState?.settings.storeName || t('reports.defaultStoreLabel'),
                  })}
                </p>
              </div>
              <div
                className={`px-3 py-1.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 tabular-nums ${
                  balanceSheet.isBalanced
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-rose-50 text-rose-700 border border-rose-200'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {balanceSheet.isBalanced
                    ? t('reports.balancedBadge')
                    : t('reports.balanceDiffBadge', {
                        diff: formatCurrency(balanceSheet.balanceDiff, currency),
                      })}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs tabular-nums">
              {/* Assets */}
              <div className="border border-blue-100 rounded-xl overflow-hidden">
                <div className="bg-[#F4F8FF] px-4 py-2.5 font-extrabold text-blue-900 border-b border-blue-100">
                  {t('reports.assetsHeading')}
                </div>
                <div className="divide-y divide-slate-100">
                  <div className="px-4 py-2.5 flex justify-between">
                    <span className="text-slate-600">{t('reports.assetTreasury')}</span>
                    <strong className="text-slate-900">
                      {formatCurrency(balanceSheet.assets.treasuryCash, currency)}
                    </strong>
                  </div>
                  <div className="px-4 py-2.5 flex justify-between">
                    <span className="text-slate-600">{t('reports.assetReceivables')}</span>
                    <strong className="text-slate-900">
                      {formatCurrency(balanceSheet.assets.customerReceivables, currency)}
                    </strong>
                  </div>
                  <div className="px-4 py-2.5 flex justify-between">
                    <span className="text-slate-600">{t('reports.assetInventory')}</span>
                    <strong className="text-slate-900">
                      {formatCurrency(balanceSheet.assets.inventoryCost, currency)}
                    </strong>
                  </div>
                  <div className="px-4 py-3 bg-blue-50/70 flex justify-between font-extrabold text-sm text-blue-900">
                    <span>{t('reports.totalAssets')}</span>
                    <span>{formatCurrency(balanceSheet.assets.totalAssets, currency)}</span>
                  </div>
                </div>
              </div>

              {/* Liabilities & Equity */}
              <div className="border border-blue-100 rounded-xl overflow-hidden">
                <div className="bg-[#F4F8FF] px-4 py-2.5 font-extrabold text-slate-900 border-b border-blue-100">
                  {t('reports.liabEquityHeading')}
                </div>
                <div className="divide-y divide-slate-100">
                  <div className="px-4 py-2.5 flex justify-between">
                    <span className="text-slate-600">{t('reports.liabSuppliers')}</span>
                    <strong className="text-rose-700">
                      {formatCurrency(balanceSheet.liabilities.supplierPayables, currency)}
                    </strong>
                  </div>
                  <div className="px-4 py-2.5 flex justify-between">
                    <span className="text-slate-600">{t('reports.liabVat')}</span>
                    <strong className="text-rose-700">
                      {formatCurrency(balanceSheet.liabilities.vatLiability, currency)}
                    </strong>
                  </div>
                  <div className="px-4 py-2.5 flex justify-between">
                    <span className="text-slate-600">{t('reports.liabOther')}</span>
                    <strong className="text-rose-700">
                      {formatCurrency(balanceSheet.liabilities.otherLiabilities, currency)}
                    </strong>
                  </div>
                  <div className="px-4 py-2.5 flex justify-between bg-slate-50/70">
                    <span className="font-bold text-slate-700">{t('reports.equityCapital')}</span>
                    <strong className="text-emerald-700">
                      {formatCurrency(balanceSheet.equity.ownerAndPartnersCapital, currency)}
                    </strong>
                  </div>
                  <div className="px-4 py-2.5 flex justify-between bg-slate-50/70">
                    <span className="font-bold text-slate-700">{t('reports.equityEarnings')}</span>
                    <strong className="text-emerald-700">
                      {formatCurrency(balanceSheet.equity.retainedAndCurrentEarnings, currency)}
                    </strong>
                  </div>
                  <div className="px-4 py-3 bg-emerald-50/70 flex justify-between font-extrabold text-sm text-emerald-900">
                    <span>{t('reports.totalLiabEquity')}</span>
                    <span>
                      {formatCurrency(balanceSheet.totalLiabilitiesAndEquity, currency)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {reportTab === 'incomeStatement' && incomeStatement && (
          <div className="bg-white rounded-xl border border-blue-100 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  {t('reports.incomeStatementTitle')}
                </h2>
                <p className="text-xs text-slate-500">
                  {t('reports.incomeStatementSubtitle')}
                </p>
              </div>
              <div className="no-print flex items-center gap-2 text-xs">
                <label className="text-slate-500">{t('reports.from')}</label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="px-2.5 py-1 border border-slate-200 rounded-lg tabular-nums"
                />
                <label className="text-slate-500">{t('reports.to')}</label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="px-2.5 py-1 border border-slate-200 rounded-lg tabular-nums"
                />
                {(fromDate || toDate) && (
                  <button
                    type="button"
                    onClick={() => {
                      setFromDate('');
                      setToDate('');
                    }}
                    className="px-2 py-1 text-blue-700 font-semibold hover:underline cursor-pointer"
                  >
                    {t('reports.allPeriod')}
                  </button>
                )}
              </div>
            </div>

            <table className="w-full text-start border-collapse text-xs tabular-nums">
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="py-2.5 px-4 text-slate-700">{t('reports.isGrossSales')}</td>
                  <td className="py-2.5 px-4 text-end font-bold">
                    {formatCurrency(incomeStatement.grossSalesExTax, currency)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 text-rose-600">{t('reports.isSalesReturns')}</td>
                  <td className="py-2.5 px-4 text-end font-bold text-rose-600">
                    -{formatCurrency(incomeStatement.salesReturnsExTax, currency)}
                  </td>
                </tr>
                <tr className="bg-blue-50/50 font-bold">
                  <td className="py-2.5 px-4 text-blue-900">{t('reports.isNetSales')}</td>
                  <td className="py-2.5 px-4 text-end text-blue-900">
                    {formatCurrency(incomeStatement.netSales, currency)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 text-slate-700">{t('reports.isCogs')}</td>
                  <td className="py-2.5 px-4 text-end font-bold text-slate-900">
                    -{formatCurrency(incomeStatement.cogs, currency)}
                  </td>
                </tr>
                <tr className="bg-emerald-50/40 font-extrabold">
                  <td className="py-3 px-4 text-emerald-900">
                    {t('reports.isGrossProfit', {
                      margin: `${formatNumber(incomeStatement.grossMarginPercent)}${pctSuffix}`,
                    })}
                  </td>
                  <td className="py-3 px-4 text-end text-emerald-700">
                    {formatCurrency(incomeStatement.grossProfit, currency)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2 px-4 text-slate-600">{t('reports.isSalaries')}</td>
                  <td className="py-2 px-4 text-end">
                    {formatCurrency(incomeStatement.salariesExpenses, currency)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2 px-4 text-slate-600">{t('reports.isRentUtilities')}</td>
                  <td className="py-2 px-4 text-end">
                    {formatCurrency(incomeStatement.rentAndUtilitiesExpenses, currency)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2 px-4 text-slate-600">{t('reports.isTransport')}</td>
                  <td className="py-2 px-4 text-end">
                    {formatCurrency(incomeStatement.transportExpenses, currency)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2 px-4 text-slate-600">{t('reports.isOtherExp')}</td>
                  <td className="py-2 px-4 text-end">
                    {formatCurrency(incomeStatement.otherExpenses, currency)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2 px-4 text-slate-600">{t('reports.isStockVariance')}</td>
                  <td className="py-2 px-4 text-end">
                    {formatCurrency(incomeStatement.stockVarianceImpact, currency)}
                  </td>
                </tr>
                <tr className="bg-emerald-600 text-white font-extrabold text-sm">
                  <td className="py-3 px-4">{t('reports.isNetOperatingProfit')}</td>
                  <td className="py-3 px-4 text-end">
                    {formatCurrency(incomeStatement.netOperatingProfit, currency)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {reportTab === 'itemCard' && (
          <div className="bg-white rounded-xl border border-blue-100 overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">{t('reports.itemCardTitle')}</h2>
                <p className="text-slate-500">{t('reports.itemCardSubtitle')}</p>
              </div>
              <select
                value={selectedProductId}
                onChange={(e) => setSelectedProductId(e.target.value)}
                className="min-w-[260px] px-3 py-2 border border-slate-200 rounded-lg bg-slate-50 font-semibold"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {t('reports.stockOption', {
                      name: p.name,
                      stock: formatNumber(p.stock),
                      unit: p.unit,
                    })}
                  </option>
                ))}
              </select>
            </div>
            <div className="overflow-auto desktop-scroll max-h-[520px]">
              <table className="w-full text-start border-collapse text-xs">
                <thead className="bg-[#F4F8FF] text-slate-600 font-bold sticky top-0 border-b border-blue-100">
                  <tr>
                    <th className="py-2.5 px-3 text-start">{t('reports.colDate')}</th>
                    <th className="py-2.5 px-3 text-start">{t('reports.colMovementKind')}</th>
                    <th className="py-2.5 px-3 text-start">{t('reports.colReference')}</th>
                    <th className="py-2.5 px-3 text-start">{t('reports.colPartyOrPlace')}</th>
                    <th className="py-2.5 px-3 text-center">{t('reports.colQtyIn')}</th>
                    <th className="py-2.5 px-3 text-center">{t('reports.colQtyOut')}</th>
                    <th className="py-2.5 px-3 text-start">{t('reports.colPrice')}</th>
                    <th className="py-2.5 px-3 text-center">{t('reports.colRunningBalance')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {itemLedger.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-400">
                        {t('reports.emptyItemCard')}
                      </td>
                    </tr>
                  ) : (
                    itemLedger.map((row) => (
                      <tr key={row.id} className="hover:bg-blue-50/30">
                        <td className="py-2 px-3 text-slate-500 whitespace-nowrap">
                          {formatDateArabic(row.date)}
                        </td>
                        <td className="py-2 px-3 font-bold text-slate-800">{row.kindLabel}</td>
                        <td className="py-2 px-3 font-bold text-blue-700">{row.reference}</td>
                        <td className="py-2 px-3 text-slate-600">{row.partyOrPlace}</td>
                        <td className="py-2 px-3 text-center font-bold text-emerald-600">
                          {row.qtyIn > 0 ? `+${formatNumber(row.qtyIn)}` : '—'}
                        </td>
                        <td className="py-2 px-3 text-center font-bold text-rose-600">
                          {row.qtyOut > 0 ? `-${formatNumber(row.qtyOut)}` : '—'}
                        </td>
                        <td className="py-2 px-3 text-slate-600">
                          {row.unitPrice > 0 ? formatCurrency(row.unitPrice, currency) : '—'}
                        </td>
                        <td className="py-2 px-3 text-center font-extrabold text-slate-900">
                          {formatNumber(row.runningQty)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {reportTab === 'unifiedStatement' && (
          <div className="bg-white rounded-xl border border-blue-100 overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">{t('reports.unifiedTitle')}</h2>
                <p className="text-slate-500">
                  {t('reports.unifiedSubtitle')}
                </p>
              </div>
              <select
                value={selectedPartyId}
                onChange={(e) => setSelectedPartyId(e.target.value)}
                className="min-w-[240px] px-3 py-2 border border-slate-200 rounded-lg bg-slate-50 font-semibold"
              >
                <option value="all">{t('reports.allParties')}</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.type === 'supplier' ? t('reports.partySupplier') : c.type === 'contractor' ? t('reports.partyContractor') : t('reports.partyCustomer')})
                  </option>
                ))}
              </select>
            </div>
            <div className="overflow-auto desktop-scroll max-h-[520px]">
              <table className="w-full text-start border-collapse text-xs">
                <thead className="bg-[#F4F8FF] text-slate-600 font-bold sticky top-0 border-b border-blue-100">
                  <tr>
                    <th className="py-2.5 px-3 text-start">{t('reports.colDate')}</th>
                    <th className="py-2.5 px-3 text-start">{t('reports.colAccount')}</th>
                    <th className="py-2.5 px-3 text-start">{t('reports.colReference')}</th>
                    <th className="py-2.5 px-3 text-start">{t('reports.colDescription')}</th>
                    <th className="py-2.5 px-3 text-start">{t('reports.colDebit')}</th>
                    <th className="py-2.5 px-3 text-start">{t('reports.colCredit')}</th>
                    <th className="py-2.5 px-3 text-start">{t('reports.colRunningBalance')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {unifiedStatement.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        {t('reports.emptyUnified')}
                      </td>
                    </tr>
                  ) : (
                    unifiedStatement.map((line) => (
                      <tr key={line.id} className="hover:bg-blue-50/30">
                        <td className="py-2 px-3 text-slate-500 whitespace-nowrap">
                          {formatDateArabic(line.date)}
                        </td>
                        <td className="py-2 px-3 font-bold text-slate-900">
                          {line.partyName}{' '}
                          <span className="text-[10px] font-normal text-slate-400">
                            ({line.partyType === 'supplier' ? t('reports.partySupplier') : t('reports.partyCustomer')})
                          </span>
                        </td>
                        <td className="py-2 px-3 font-bold text-blue-700">{line.reference}</td>
                        <td className="py-2 px-3 text-slate-700">{line.description}</td>
                        <td className="py-2 px-3 font-semibold text-slate-900">
                          {line.debit > 0 ? formatCurrency(line.debit, currency) : '—'}
                        </td>
                        <td className="py-2 px-3 font-semibold text-emerald-600">
                          {line.credit > 0 ? formatCurrency(line.credit, currency) : '—'}
                        </td>
                        <td className="py-2 px-3 font-extrabold text-amber-800">
                          {formatCurrency(line.runningBalance, currency)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
