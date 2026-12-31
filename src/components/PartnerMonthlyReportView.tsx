import React, { useMemo, useState } from 'react';
import {
  Award,
  Coins,
  Download,
  FileSpreadsheet,
  MessageCircle,
  Printer,
  TrendingDown,
  TrendingUp,
  UserCheck,
} from 'lucide-react';
import {
  Customer,
  Invoice,
  Partner,
  Product,
  ProfitDistribution,
  PurchaseInvoice,
  PurchaseReturn,
  SalesReturn,
  SharePricePoint,
  StoreSettings,
  TreasuryTransaction,
} from '../types/store';
import { useI18n } from '../i18n/I18nContext';
import { exportToExcel } from '../utils/excel';
import { formatCurrency, formatDateArabic, formatNumber } from '../utils/formatters';
import { buildMonthlyPartnerReport } from '../utils/phase10';
import { StoreLogo } from './StoreLogo';
import { WhatsAppSendModal } from './WhatsAppSendModal';

interface PartnerMonthlyReportViewProps {
  products: Product[];
  customers: Customer[];
  invoices: Invoice[];
  salesReturns?: SalesReturn[];
  purchaseInvoices: PurchaseInvoice[];
  purchaseReturns?: PurchaseReturn[];
  treasuryOpeningBalance: number;
  treasuryTransactions: TreasuryTransaction[];
  ownerName: string;
  ownerShares: number;
  ownerDistributedProfits: number;
  otherLiabilities: number;
  partners: Partner[];
  profitDistributions: ProfitDistribution[];
  sharePriceHistory: SharePricePoint[];
  settings: StoreSettings;
  showReportLogo?: boolean;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const PartnerMonthlyReportView: React.FC<PartnerMonthlyReportViewProps> = ({
  products,
  customers,
  invoices,
  salesReturns = [],
  purchaseInvoices,
  purchaseReturns = [],
  treasuryOpeningBalance,
  treasuryTransactions,
  ownerName,
  ownerShares,
  ownerDistributedProfits,
  otherLiabilities,
  partners,
  profitDistributions,
  sharePriceHistory,
  settings,
  showReportLogo = true,
  onNotify,
}) => {
  const { t, dir } = useI18n();
  const pctSuffix = dir === 'rtl' ? '٪' : '%';
  const currency = settings.currency || t('b3Common.defaultCurrency');
  const [selectedMonth, setSelectedMonth] = useState<string>(
    new Date().toISOString().slice(0, 7)
  );
  const [selectedHolderId, setSelectedHolderId] = useState<string>(
    partners[0]?.id || 'owner'
  );
  const [waModalOpen, setWaModalOpen] = useState(false);

  const report = useMemo(
    () =>
      buildMonthlyPartnerReport({
        month: selectedMonth,
        holderId: selectedHolderId,
        storeName: settings.storeName,
        currency,
        products,
        customers,
        invoices,
        salesReturns,
        purchaseInvoices,
        purchaseReturns,
        treasuryOpeningBalance,
        treasuryTransactions,
        ownerName,
        ownerShares,
        ownerDistributedProfits,
        partners,
        profitDistributions,
        sharePriceHistory,
        otherLiabilities,
        valuationMethod: settings.inventoryValuationMethod,
        valuationMidpointPercent: settings.valuationMidpointPercent,
        goodwillAmount: settings.goodwillAmount,
      }),
    [
      selectedMonth,
      selectedHolderId,
      settings.storeName,
      settings.inventoryValuationMethod,
      settings.valuationMidpointPercent,
      settings.goodwillAmount,
      currency,
      products,
      customers,
      invoices,
      salesReturns,
      purchaseInvoices,
      purchaseReturns,
      treasuryOpeningBalance,
      treasuryTransactions,
      ownerName,
      ownerShares,
      ownerDistributedProfits,
      partners,
      profitDistributions,
      sharePriceHistory,
      otherLiabilities,
    ]
  );

  // All holders summary for the selected month
  const allHoldersReports = useMemo(() => {
    const ids: string[] = ['owner', ...partners.map((p) => p.id)];
    return ids.map((id) =>
      buildMonthlyPartnerReport({
        month: selectedMonth,
        holderId: id,
        storeName: settings.storeName,
        currency,
        products,
        customers,
        invoices,
        salesReturns,
        purchaseInvoices,
        purchaseReturns,
        treasuryOpeningBalance,
        treasuryTransactions,
        ownerName,
        ownerShares,
        ownerDistributedProfits,
        partners,
        profitDistributions,
        sharePriceHistory,
        otherLiabilities,
        valuationMethod: settings.inventoryValuationMethod,
        valuationMidpointPercent: settings.valuationMidpointPercent,
        goodwillAmount: settings.goodwillAmount,
      })
    );
  }, [
    selectedMonth,
    settings.storeName,
    settings.inventoryValuationMethod,
    settings.valuationMidpointPercent,
    settings.goodwillAmount,
    currency,
    products,
    customers,
    invoices,
    salesReturns,
    purchaseInvoices,
    purchaseReturns,
    treasuryOpeningBalance,
    treasuryTransactions,
    ownerName,
    ownerShares,
    ownerDistributedProfits,
    partners,
    profitDistributions,
    sharePriceHistory,
    otherLiabilities,
  ]);

  const holderDistributions = useMemo(() => {
    return profitDistributions
      .map((d) => {
        const amount = report.isOwner
          ? d.ownerAmount
          : d.allocations.find((a) => a.partnerId === report.holderId)?.amount || 0;
        return { ...d, holderAmount: amount };
      })
      .filter((d) => d.holderAmount > 0);
  }, [profitDistributions, report.isOwner, report.holderId]);

  const handlePrintPdf = () => {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  };

  const handleExportExcel = () => {
    const rows = allHoldersReports.map((r) => ({
      [t('partnerMonthlyReport.excelColMonth')]: r.month,
      [t('partnerMonthlyReport.excelColName')]: r.holderName,
      [t('partnerMonthlyReport.excelColShares')]: r.shares,
      [t('partnerMonthlyReport.excelColPct')]: r.ownershipPercent,
      [t('partnerMonthlyReport.excelColStartPrice')]: r.monthStartSharePrice,
      [t('partnerMonthlyReport.excelColCurrentPrice')]: r.currentSharePrice,
      [t('partnerMonthlyReport.excelColChangePct')]: r.sharePriceChangePct,
      [t('partnerMonthlyReport.excelColStakeValue')]: r.currentStakeValue,
      [t('partnerMonthlyReport.excelColMonthProfits')]: r.monthDistributedProfits,
      [t('partnerMonthlyReport.excelColCumulative')]: r.cumulativeDistributedProfits,
      [t('partnerMonthlyReport.excelColRoi')]: r.roiPct,
    }));
    exportToExcel(
      rows,
      t('partnerMonthlyReport.excelSheetName'),
      `partners-report-${selectedMonth}.xlsx`,
      dir === 'rtl'
    );
    onNotify(t('partnerMonthlyReport.excelExportSuccess'), 'success');
  };

  const priceUp = report.sharePriceChangeAmount >= 0;

  const localizedWhatsappMessage = useMemo(
    () =>
      [
        t('partnerMonthlyReport.waLine1', {
          store: settings.storeName,
          month: report.month,
        }),
        t('partnerMonthlyReport.waLine2', { name: report.holderName }),
        t('partnerMonthlyReport.waLine3', {
          shares: formatNumber(report.shares),
          pct: `${formatNumber(report.ownershipPercent)}${pctSuffix}`,
        }),
        t('partnerMonthlyReport.waLine4', {
          current: formatCurrency(report.currentSharePrice, currency),
          sign: report.sharePriceChangePct >= 0 ? '+' : '',
          pctChange: `${formatNumber(report.sharePriceChangePct)}${pctSuffix}`,
        }),
        t('partnerMonthlyReport.waLine5', {
          stake: formatCurrency(report.currentStakeValue, currency),
        }),
        t('partnerMonthlyReport.waLine6', {
          monthProfits: formatCurrency(report.monthDistributedProfits, currency),
        }),
        t('partnerMonthlyReport.waLine7', {
          cumProfits: formatCurrency(report.cumulativeDistributedProfits, currency),
        }),
        t('partnerMonthlyReport.waLine8', {
          sign: report.roiPct >= 0 ? '+' : '',
          roi: `${formatNumber(report.roiPct)}${pctSuffix}`,
        }),
      ].join('\n'),
    [t, settings.storeName, report, currency, pctSuffix]
  );

  return (
    <div className="h-full flex flex-col gap-4 overflow-y-auto desktop-scroll pe-1">
      {/* Control Header */}
      <div className="bg-white rounded-2xl border border-blue-100 p-4 flex flex-wrap items-center justify-between gap-3 shrink-0 no-print">
        <div>
          <h1 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-blue-600" />
            <span>{t('partnerMonthlyReport.title')}</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {t('partnerMonthlyReport.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={selectedHolderId}
            onChange={(e) => setSelectedHolderId(e.target.value)}
            aria-label={t('partnerMonthlyReport.selectPartnerAria')}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white font-bold text-slate-800"
          >
            <option value="owner">
              {t('partnerMonthlyReport.ownerOption', { name: ownerName })}
            </option>
            {partners.map((p) => (
              <option key={p.id} value={p.id}>
                {p.status === 'active'
                  ? t('partnerMonthlyReport.partnerActiveOption', { name: p.name })
                  : t('partnerMonthlyReport.partnerExitedOption', { name: p.name })}
              </option>
            ))}
          </select>

          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            aria-label={t('partnerMonthlyReport.selectMonthAria')}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono font-bold text-slate-800"
          />

          <button
            type="button"
            onClick={handlePrintPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>{t('partnerMonthlyReport.printPdfBtn')}</span>
          </button>

          <button
            type="button"
            onClick={() => setWaModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
          >
            <MessageCircle className="w-4 h-4" />
            <span>{t('partnerMonthlyReport.whatsappBtn')}</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 font-bold hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-4 h-4 text-emerald-600" />
            <span>{t('partnerMonthlyReport.excelBtn')}</span>
          </button>
        </div>
      </div>

      {/* Printable Partner Statement Card */}
      <div className="printable-section bg-white rounded-2xl border border-blue-100 p-6 space-y-5 shrink-0">
        {/* Statement Masthead */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-start gap-3">
            {showReportLogo && (
              <div className="w-12 h-12 rounded-xl bg-[#F4F8FF] border border-blue-100 flex items-center justify-center p-1.5 shrink-0">
                <StoreLogo className="w-9 h-9" logoUrl={settings.logoUrl} />
              </div>
            )}
            <div className="space-y-1">
              <div className="text-xs font-bold text-blue-600">{settings.storeName}</div>
              <h2 className="text-xl font-extrabold text-slate-900">
                {t('partnerMonthlyReport.sheetTitle', { month: report.month })}
              </h2>
              <div className="text-xs text-slate-500">
                {settings.address ? `${settings.address} · ` : ''}
                {settings.phone || ''}
              </div>
            </div>
          </div>

          <div className="bg-[#F4F8FF] border border-blue-100 rounded-xl px-4 py-2.5 text-xs space-y-0.5">
            <div className="text-slate-500">{t('partnerMonthlyReport.holderLabel')}</div>
            <div className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
              <UserCheck className="w-4 h-4 text-blue-600" />
              <span>{report.holderName}</span>
            </div>
            <div className="text-[11px] text-slate-500 tabular-nums">
              {t('partnerMonthlyReport.sharesSummary', {
                shares: formatNumber(report.shares),
                pct: `${formatNumber(report.ownershipPercent)}${pctSuffix}`,
                total: formatNumber(report.totalShares),
              })}
            </div>
          </div>
        </div>

        {/* 4 Key Valuation Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <div className="text-xs text-slate-500">
              {t('partnerMonthlyReport.kpiSharePrice')}
            </div>
            <div className="text-xl font-extrabold text-slate-900 tabular-nums">
              {formatCurrency(report.currentSharePrice, currency)}
            </div>
            <div
              className={`inline-flex items-center gap-1 text-[11px] font-bold tabular-nums ${
                priceUp ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              {priceUp ? (
                <TrendingUp className="w-3.5 h-3.5" />
              ) : (
                <TrendingDown className="w-3.5 h-3.5" />
              )}
              <span>
                {priceUp ? '+' : ''}
                {formatCurrency(report.sharePriceChangeAmount, currency)} ({priceUp ? '+' : ''}
                {formatNumber(report.sharePriceChangePct)}
                {pctSuffix}) {t('partnerMonthlyReport.vsMonthStart')}
              </span>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-100 space-y-1">
            <div className="text-xs text-slate-600">
              {t('partnerMonthlyReport.kpiCurrentStake')}
            </div>
            <div className="text-xl font-extrabold text-blue-800 tabular-nums">
              {formatCurrency(report.currentStakeValue, currency)}
            </div>
            <div className="text-[11px] text-slate-500 tabular-nums">
              {t('partnerMonthlyReport.kpiBaseCapital', {
                amount: formatCurrency(report.paidCapital, currency),
              })}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-100 space-y-1">
            <div className="text-xs text-slate-600 flex items-center gap-1">
              <Coins className="w-3.5 h-3.5 text-emerald-600" />
              <span>{t('partnerMonthlyReport.kpiMonthDist', { month: report.month })}</span>
            </div>
            <div className="text-xl font-extrabold text-emerald-700 tabular-nums">
              {formatCurrency(report.monthDistributedProfits, currency)}
            </div>
            <div className="text-[11px] text-slate-500 tabular-nums">
              {t('partnerMonthlyReport.kpiCumulativeDist', {
                amount: formatCurrency(report.cumulativeDistributedProfits, currency),
              })}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <div className="text-xs text-slate-500 flex items-center gap-1">
              <Award className="w-3.5 h-3.5 text-indigo-600" />
              <span>{t('partnerMonthlyReport.kpiRoi')}</span>
            </div>
            <div
              className={`text-xl font-extrabold tabular-nums ${
                report.roiPct >= 0 ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              {report.roiPct >= 0 ? '+' : ''}
              {formatNumber(report.roiPct)}
              {pctSuffix}
            </div>
            <div className="text-[11px] text-slate-500 tabular-nums">
              {t('partnerMonthlyReport.kpiEconomicReturn', {
                amount: formatCurrency(report.totalEconomicReturn, currency),
              })}
            </div>
          </div>
        </div>

        {/* Share Price & Equity Summary */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="rounded-xl border border-slate-200 p-4 space-y-2">
            <div className="font-extrabold text-slate-900">
              {t('partnerMonthlyReport.evalDetailsTitle')}
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">
                {t('partnerMonthlyReport.companyEquityLabel')}
              </span>
              <strong className="tabular-nums">
                {formatCurrency(report.companyEquity, currency)}
              </strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">
                {t('partnerMonthlyReport.entrySharePriceLabel')}
              </span>
              <strong className="tabular-nums">
                {formatCurrency(report.entrySharePrice, currency)}
              </strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">
                {t('partnerMonthlyReport.monthStartSharePriceLabel')}
              </span>
              <strong className="tabular-nums">
                {formatCurrency(report.monthStartSharePrice, currency)}
              </strong>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-500">
                {t('partnerMonthlyReport.capitalGrowthLabel')}
              </span>
              <strong
                className={`tabular-nums ${
                  report.unrealizedCapitalGain >= 0 ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {report.unrealizedCapitalGain >= 0 ? '+' : ''}
                {formatCurrency(report.unrealizedCapitalGain, currency)}
              </strong>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 p-4 space-y-2">
            <div className="font-extrabold text-slate-900">
              {t('partnerMonthlyReport.distLogTitle')}
            </div>
            {holderDistributions.length === 0 ? (
              <div className="py-4 text-center text-slate-400">
                {t('partnerMonthlyReport.distEmpty')}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-40 overflow-y-auto">
                {holderDistributions.slice(0, 8).map((d) => (
                  <div key={d.id} className="py-1.5 flex items-center justify-between">
                    <div>
                      <div className="font-bold text-slate-800">
                        {d.note || t('partnerMonthlyReport.defaultDistNote')}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {formatDateArabic(d.date)}
                      </div>
                    </div>
                    <strong className="text-emerald-700 tabular-nums">
                      {formatCurrency(d.holderAmount, currency)}
                    </strong>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* All Partners Comparative Summary */}
      <div className="bg-white rounded-2xl border border-blue-100 overflow-hidden shrink-0 no-print">
        <div className="px-4 py-3 bg-[#F4F8FF] border-b border-blue-100 font-extrabold text-sm text-slate-900">
          {t('partnerMonthlyReport.allHoldersTitle', { month: selectedMonth })}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs border-collapse">
            <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-4 text-start">{t('partnerMonthlyReport.colName')}</th>
                <th className="py-2.5 px-3 text-end">{t('partnerMonthlyReport.colShares')}</th>
                <th className="py-2.5 px-3 text-end">{t('partnerMonthlyReport.colPct')}</th>
                <th className="py-2.5 px-3 text-end">
                  {t('partnerMonthlyReport.colStakeValue')}
                </th>
                <th className="py-2.5 px-3 text-end">
                  {t('partnerMonthlyReport.colMonthProfits')}
                </th>
                <th className="py-2.5 px-3 text-end">
                  {t('partnerMonthlyReport.colCumulative')}
                </th>
                <th className="py-2.5 px-4 text-end">{t('partnerMonthlyReport.colRoi')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {allHoldersReports.map((r) => (
                <tr
                  key={r.holderId}
                  onClick={() => setSelectedHolderId(r.holderId)}
                  className={`cursor-pointer ${
                    r.holderId === selectedHolderId ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <td className="py-2.5 px-4 font-bold text-slate-900">
                    {r.holderName} {r.isOwner ? t('partnerMonthlyReport.ownerSuffix') : ''}
                  </td>
                  <td className="py-2.5 px-3 text-end tabular-nums">
                    {formatNumber(r.shares)}
                  </td>
                  <td className="py-2.5 px-3 text-end tabular-nums">
                    {formatNumber(r.ownershipPercent)}
                    {pctSuffix}
                  </td>
                  <td className="py-2.5 px-3 text-end tabular-nums font-bold text-blue-700">
                    {formatCurrency(r.currentStakeValue, currency)}
                  </td>
                  <td className="py-2.5 px-3 text-end tabular-nums text-emerald-700 font-bold">
                    {formatCurrency(r.monthDistributedProfits, currency)}
                  </td>
                  <td className="py-2.5 px-3 text-end tabular-nums">
                    {formatCurrency(r.cumulativeDistributedProfits, currency)}
                  </td>
                  <td className="py-2.5 px-4 text-end tabular-nums font-bold">
                    {formatNumber(r.roiPct)}
                    {pctSuffix}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <WhatsAppSendModal
        open={waModalOpen}
        title={t('partnerMonthlyReport.waModalTitle', { name: report.holderName })}
        initialPhone={report.phone}
        initialMessage={localizedWhatsappMessage}
        onClose={() => setWaModalOpen(false)}
        onNotify={onNotify}
      />
    </div>
  );
};
