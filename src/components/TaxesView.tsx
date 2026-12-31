import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Calculator,
  CheckCircle2,
  Download,
  FileText,
  Landmark,
  Printer,
  Save,
  Search,
  X,
} from 'lucide-react';
import {
  Invoice,
  PurchaseInvoice,
  PurchaseReturn,
  SalesReturn,
  StoreSettings,
  TreasuryTransaction,
} from '../types/store';
import { exportToExcel } from '../utils/excel';
import {
  formatCurrency,
  formatDateTimeArabic,
  formatNumber,
} from '../utils/formatters';
import { computeVatSummary } from '../utils/valuation';
import { useI18n } from '../i18n/I18nContext';
import { InteractiveIconButton } from './InteractiveIconButton';
import { StoreLogo } from './StoreLogo';

interface TaxesViewProps {
  invoices: Invoice[];
  salesReturns?: SalesReturn[];
  purchaseInvoices: PurchaseInvoice[];
  purchaseReturns?: PurchaseReturn[];
  treasuryTransactions: TreasuryTransaction[];
  settings: StoreSettings;
  onUpdateTaxSettings: (vatEnabled: boolean, vatRate: number) => void;
  onRecordTaxPayment: (amount: number, date: string, note: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  onLogAction: (
    action: 'export',
    entity: string,
    details: string
  ) => void;
}

interface TaxLedgerRow {
  id: string;
  kind: 'sale' | 'sale_return' | 'purchase';
  docNumber: string;
  partyName: string;
  date: string;
  netAmount: number;
  taxRate: number;
  taxAmount: number;
  total: number;
}

export const TaxesView: React.FC<TaxesViewProps> = ({
  invoices,
  salesReturns = [],
  purchaseInvoices,
  purchaseReturns = [],
  treasuryTransactions,
  settings,
  onUpdateTaxSettings,
  onRecordTaxPayment,
  onNotify,
  onLogAction,
}) => {
  const { t, dir } = useI18n();
  const currency = settings.currency;
  const pctSuffix = dir === 'rtl' ? '٪' : '%';
  const [vatEnabled, setVatEnabled] = useState(settings.vatEnabled);
  const [vatRate, setVatRate] = useState(settings.vatRate);

  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | 'sale' | 'purchase'>('all');
  const [search, setSearch] = useState('');
  const [sortAsc, setSortAsc] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 8;

  const [payModalOpen, setPayModalOpen] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payNote, setPayNote] = useState('');

  const allTaxRows = useMemo<TaxLedgerRow[]>(() => {
    const saleRows: TaxLedgerRow[] = invoices.map((inv) => {
      const taxAmount = inv.taxAmount || 0;
      return {
        id: inv.id,
        kind: 'sale',
        docNumber: `#${inv.invoiceNumber}`,
        partyName: inv.customerName,
        date: inv.createdAt,
        netAmount: Math.max(0, inv.total - taxAmount),
        taxRate: inv.taxRate || 0,
        taxAmount,
        total: inv.total,
      };
    });
    const saleReturnRows: TaxLedgerRow[] = salesReturns
      .filter((r) => (r.taxAmount || 0) > 0)
      .map((r) => {
        const taxAmount = r.taxAmount || 0;
        const net = Math.max(0, r.total - taxAmount);
        return {
          id: r.id,
          kind: 'sale_return',
          docNumber: `SR-#${r.returnNumber}`,
          partyName: r.customerName,
          date: r.date,
          netAmount: -net,
          taxRate: net > 0 ? Number(((taxAmount / net) * 100).toFixed(1)) : settings.vatRate,
          taxAmount: -taxAmount,
          total: -r.total,
        };
      });
    const purRows: TaxLedgerRow[] = purchaseInvoices.map((p) => {
      const taxAmount = p.taxAmount || 0;
      return {
        id: p.id,
        kind: 'purchase',
        docNumber: `#${p.purchaseNumber}`,
        partyName: p.supplierName,
        date: p.date,
        netAmount: Math.max(0, p.total - taxAmount),
        taxRate: p.taxRate || 0,
        taxAmount,
        total: p.total,
      };
    });
    return [...saleRows, ...saleReturnRows, ...purRows];
  }, [invoices, salesReturns, purchaseInvoices, settings.vatRate]);

  const periodFilteredRows = useMemo(() => {
    return allTaxRows.filter((r) => {
      const day = r.date.slice(0, 10);
      if (fromDate && day < fromDate) return false;
      if (toDate && day > toDate) return false;
      return true;
    });
  }, [allTaxRows, fromDate, toDate]);

  const summary = useMemo(() => {
    const grossOutputVat = periodFilteredRows
      .filter((r) => r.kind === 'sale')
      .reduce((s, r) => s + r.taxAmount, 0);
    const salesReturnsVat = periodFilteredRows
      .filter((r) => r.kind === 'sale_return')
      .reduce((s, r) => s + Math.abs(r.taxAmount), 0);
    const outputVat = Math.max(0, grossOutputVat - salesReturnsVat);
    const salesTaxable = Math.max(
      0,
      periodFilteredRows
        .filter((r) => (r.kind === 'sale' || r.kind === 'sale_return') && r.taxAmount !== 0)
        .reduce((s, r) => s + r.netAmount, 0)
    );

    const returnsInputVat = purchaseReturns
      .filter((r) => {
        const day = r.date.slice(0, 10);
        if (fromDate && day < fromDate) return false;
        if (toDate && day > toDate) return false;
        return true;
      })
      .reduce((s, r) => s + (r.taxAmount || 0), 0);

    const inputVat = Math.max(
      0,
      periodFilteredRows
        .filter((r) => r.kind === 'purchase')
        .reduce((s, r) => s + r.taxAmount, 0) - returnsInputVat
    );
    const purchasesTaxable = periodFilteredRows
      .filter((r) => r.kind === 'purchase' && r.taxAmount > 0)
      .reduce((s, r) => s + r.netAmount, 0);

    const netVat = outputVat - inputVat;

    const cumulative = computeVatSummary({
      invoices,
      salesReturns,
      purchaseInvoices,
      purchaseReturns,
      treasuryTransactions,
    });

    return {
      outputVat,
      salesTaxable,
      inputVat,
      purchasesTaxable,
      netVat,
      remittedAll: cumulative.vatRemitted,
      cumulativeUnpaid: cumulative.vatLiability,
    };
  }, [periodFilteredRows, invoices, salesReturns, purchaseInvoices, purchaseReturns, treasuryTransactions, fromDate, toDate]);

  const tableRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = periodFilteredRows.filter((r) => {
      const matchesKind =
        kindFilter === 'all' ||
        (kindFilter === 'sale'
          ? r.kind === 'sale' || r.kind === 'sale_return'
          : r.kind === 'purchase');
      const matchesQ =
        !q ||
        r.partyName.toLowerCase().includes(q) ||
        r.docNumber.toLowerCase().includes(q);
      return matchesKind && matchesQ;
    });
    return [...list].sort((a, b) => {
      const cmp = new Date(a.date).getTime() - new Date(b.date).getTime();
      return sortAsc ? cmp : -cmp;
    });
  }, [periodFilteredRows, kindFilter, search, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(tableRows.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return tableRows.slice(start, start + pageSize);
  }, [tableRows, safePage]);

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateTaxSettings(vatEnabled, Math.max(0, Math.min(50, vatRate)));
  };

  const handlePaySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(payAmount) || 0;
    if (amt <= 0) {
      onNotify(t('taxes.errInvalidAmount'), 'error');
      return;
    }
    onRecordTaxPayment(
      amt,
      new Date(`${payDate}T12:00:00`).toISOString(),
      payNote.trim() || t('taxes.defaultPayNote')
    );
    setPayModalOpen(false);
    setPayAmount('');
    setPayNote('');
  };

  const handleExportExcel = () => {
    const rows = tableRows.map((r) => ({
      [t('taxes.colExcelType')]:
        r.kind === 'sale'
          ? t('taxes.typeSaleLong')
          : r.kind === 'sale_return'
          ? t('taxes.typeSaleReturnLong')
          : t('taxes.typePurchaseLong'),
      [t('taxes.colExcelDocNo')]: r.docNumber,
      [t('taxes.colExcelParty')]: r.partyName,
      [t('taxes.colExcelDate')]: formatDateTimeArabic(r.date),
      [t('taxes.colExcelPreTax')]: Number(r.netAmount.toFixed(2)),
      [t('taxes.colExcelRate')]: r.taxRate,
      [t('taxes.colExcelTaxAmount')]: Number(r.taxAmount.toFixed(2)),
      [t('taxes.colExcelTotal')]: Number(r.total.toFixed(2)),
    }));
    exportToExcel(
      rows,
      t('taxes.sheetName'),
      `vat-report-${new Date().toISOString().slice(0, 10)}.xlsx`,
      dir === 'rtl'
    );
    onLogAction(
      'export',
      t('taxes.logEntity'),
      t('taxes.logExport', { count: rows.length })
    );
    onNotify(t('taxes.exportSuccess'));
  };

  return (
    <div className="h-full overflow-y-auto desktop-scroll pe-1 space-y-4 printable-section">
      {/* Print Header */}
      <div className="hidden print:flex items-center justify-between border-b border-slate-300 pb-3 mb-3">
        <div className="flex items-center gap-3">
          <StoreLogo className="w-10 h-10" logoUrl={settings.logoUrl} />
          <div>
            <div className="text-base font-extrabold">{settings.storeName}</div>
            <div className="text-xs text-slate-500">{t('taxes.printSubtitle')}</div>
          </div>
        </div>
        <div className="text-end text-xs text-slate-600 tabular-nums">
          <div>{t('taxes.printDate', { date: formatDateTimeArabic(new Date().toISOString()) })}</div>
          <div>{t('taxes.appliedRate', { rate: formatNumber(settings.vatRate) })}</div>
        </div>
      </div>

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {t('taxes.title')}
          </h1>
          <p className="text-xs text-slate-500">
            {t('taxes.subtitle')}
          </p>
        </div>

        <div className="no-print flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-blue-300 rounded-lg cursor-pointer"
          >
            <Download className="w-4 h-4 text-slate-600" />
            <span>{t('taxes.exportExcel')}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>{t('taxes.printReport')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPayAmount(
                summary.cumulativeUnpaid > 0
                  ? String(Number(summary.cumulativeUnpaid.toFixed(2)))
                  : ''
              );
              setPayModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm cursor-pointer"
          >
            <Landmark className="w-4 h-4" />
            <span>{t('taxes.payTax')}</span>
          </button>
        </div>
      </div>

      {/* Tax Configuration + Period Filter */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* VAT Config Form */}
        <form
          onSubmit={handleSaveSettings}
          className="no-print xl:col-span-5 bg-white rounded-xl border border-blue-100 p-4 space-y-3 text-xs"
        >
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Calculator className="w-4 h-4 text-blue-600" />
              <span>{t('taxes.configTitle')}</span>
            </h2>
            <span
              className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                settings.vatEnabled
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {settings.vatEnabled ? t('taxes.enabledBadge') : t('taxes.disabledBadge')}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                {t('taxes.rateLabel')}
              </label>
              <input
                type="number"
                min="0"
                max="50"
                step="0.5"
                value={vatRate}
                onChange={(e) => setVatRate(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-extrabold text-blue-700 tabular-nums"
              />
            </div>

            <label className="flex items-center gap-2 p-2.5 rounded-lg bg-[#F4F8FF] border border-blue-100 font-bold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={vatEnabled}
                onChange={(e) => setVatEnabled(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-600"
              />
              <span>{t('taxes.enableCheckbox')}</span>
            </label>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-[11px] text-slate-400">
              {t('taxes.posHint')}
            </span>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer shrink-0"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{t('taxes.saveSettings')}</span>
            </button>
          </div>
        </form>

        {/* Summary KPI Cards */}
        <div className="xl:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-white rounded-xl border border-blue-100 p-4 flex flex-col justify-between">
            <div className="text-xs font-semibold text-slate-500">
              {t('taxes.kpiOutputVat')}
            </div>
            <div className="text-2xl font-extrabold text-blue-700 tabular-nums mt-2">
              {formatCurrency(summary.outputVat, currency)}
            </div>
            <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
              {t('taxes.onTaxableSales', { value: formatCurrency(summary.salesTaxable, currency) })}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-blue-100 p-4 flex flex-col justify-between">
            <div className="text-xs font-semibold text-slate-500">
              {t('taxes.kpiInputVat')}
            </div>
            <div className="text-2xl font-extrabold text-emerald-600 tabular-nums mt-2">
              {formatCurrency(summary.inputVat, currency)}
            </div>
            <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
              {t('taxes.onTaxablePurchases', { value: formatCurrency(summary.purchasesTaxable, currency) })}
            </div>
          </div>

          <div
            className={`rounded-xl border p-4 flex flex-col justify-between ${
              summary.netVat >= 0
                ? 'bg-amber-50/70 border-amber-200'
                : 'bg-emerald-50/70 border-emerald-200'
            }`}
          >
            <div className="text-xs font-bold text-slate-700">
              {summary.netVat >= 0
                ? t('taxes.kpiNetPayable')
                : t('taxes.kpiCreditBalance')}
            </div>
            <div
              className={`text-2xl font-extrabold tabular-nums mt-2 ${
                summary.netVat >= 0 ? 'text-amber-800' : 'text-emerald-700'
              }`}
            >
              {formatCurrency(Math.abs(summary.netVat), currency)}
            </div>
            <div className="text-[11px] text-slate-600 mt-1 tabular-nums">
              {t('taxes.remainingToRemit', { value: formatCurrency(summary.cumulativeUnpaid, currency) })}
            </div>
          </div>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="no-print bg-white rounded-xl border border-blue-100 p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative w-56">
            <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              placeholder={t('taxes.searchPlaceholder')}
              className="w-full ps-9 pe-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="flex items-center gap-1 flex-wrap">
            {(
              [
                { id: 'all', label: t('taxes.filterAll') },
                { id: 'sale', label: t('taxes.filterSale') },
                { id: 'purchase', label: t('taxes.filterPurchase') },
              ] as const
            ).map((k) => (
              <button
                key={k.id}
                type="button"
                onClick={() => {
                  setKindFilter(k.id);
                  setCurrentPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                  kindFilter === k.id
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-blue-50'
                }`}
              >
                {k.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-slate-500 font-semibold">{t('taxes.from')}</span>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value);
              setCurrentPage(1);
            }}
            className="px-2 py-1 border border-slate-200 rounded-lg tabular-nums"
          />
          <span className="text-slate-500 font-semibold">{t('taxes.to')}</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => {
              setToDate(e.target.value);
              setCurrentPage(1);
            }}
            className="px-2 py-1 border border-slate-200 rounded-lg tabular-nums"
          />
          {(fromDate || toDate) && (
            <button
              type="button"
              onClick={() => {
                setFromDate('');
                setToDate('');
              }}
              className="text-rose-600 font-bold cursor-pointer"
            >
              {t('taxes.clear')}
            </button>
          )}
        </div>
      </div>

      {/* Tax Ledger Table */}
      <div className="bg-white rounded-xl border border-blue-100 flex flex-col overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-start border-collapse text-xs">
            <thead className="bg-[#F4F8FF] text-slate-600 font-bold border-b border-blue-100">
              <tr>
                <th className="py-2.5 px-4 text-start">{t('taxes.colType')}</th>
                <th className="py-2.5 px-4 text-start">{t('taxes.colDocNo')}</th>
                <th className="py-2.5 px-4 text-start">{t('taxes.colParty')}</th>
                <th className="py-2.5 px-4 text-start">
                  <button
                    type="button"
                    onClick={() => setSortAsc((v) => !v)}
                    className="inline-flex items-center gap-1 hover:text-blue-700 cursor-pointer"
                  >
                    <span>{t('taxes.colDate')}</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4 text-center">{t('taxes.colPreTax')}</th>
                <th className="py-2.5 px-4 text-center">{t('taxes.colRate')}</th>
                <th className="py-2.5 px-4 text-center">{t('taxes.colTaxAmount')}</th>
                <th className="py-2.5 px-4 text-end">{t('taxes.colTotal')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    <FileText className="w-8 h-8 mx-auto mb-2 opacity-40" />
                    {t('taxes.emptyRows')}
                  </td>
                </tr>
              ) : (
                paginatedRows.map((r) => (
                  <tr key={`${r.kind}-${r.id}`} className="hover:bg-blue-50/40">
                    <td className="py-2.5 px-4">
                      <span
                        className={`inline-block px-2 py-0.5 rounded font-bold text-[11px] ${
                          r.kind === 'sale'
                            ? 'bg-blue-50 text-blue-700'
                            : r.kind === 'sale_return'
                            ? 'bg-rose-50 text-rose-700'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {r.kind === 'sale'
                          ? t('taxes.typeSale')
                          : r.kind === 'sale_return'
                          ? t('taxes.typeSaleReturn')
                          : t('taxes.typePurchase')}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 font-bold text-slate-900 tabular-nums">
                      {r.docNumber}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-slate-800">
                      {r.partyName}
                    </td>
                    <td className="py-2.5 px-4 text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDateTimeArabic(r.date)}
                    </td>
                    <td className="py-2.5 px-4 text-center tabular-nums">
                      {formatCurrency(r.netAmount, currency)}
                    </td>
                    <td className="py-2.5 px-4 text-center tabular-nums">
                      {formatNumber(r.taxRate)}{pctSuffix}
                    </td>
                    <td
                      className={`py-2.5 px-4 text-center font-extrabold tabular-nums ${
                        r.kind === 'sale' ? 'text-blue-700' : 'text-emerald-700'
                      }`}
                    >
                      {formatCurrency(r.taxAmount, currency)}
                    </td>
                    <td className="py-2.5 px-4 text-end font-bold text-slate-900 tabular-nums">
                      {formatCurrency(r.total, currency)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="no-print px-4 py-2 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between text-xs text-slate-500">
          <span className="tabular-nums">
            {t('taxes.footerSummary', {
              count: formatNumber(tableRows.length),
              remitted: formatCurrency(summary.remittedAll, currency),
            })}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1 rounded border border-slate-200 bg-white disabled:opacity-40 cursor-pointer"
            >
              {t('taxes.prev')}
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
              {t('taxes.next')}
            </button>
          </div>
        </div>
      </div>

      {/* VAT Payment Modal */}
      {payModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {t('taxes.payModalTitle')}
              </h3>
              <InteractiveIconButton
                onClick={() => setPayModalOpen(false)}
                className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
              >
                <X className="w-4 h-4" />
              </InteractiveIconButton>
            </div>
            <form onSubmit={handlePaySubmit} className="p-5 space-y-3 text-xs">
              <div className="bg-blue-50 border border-blue-100 rounded-xl p-3 flex justify-between items-center">
                <span className="font-semibold text-slate-700">
                  {t('taxes.remainingDueNow')}
                </span>
                <span className="font-extrabold text-blue-800 tabular-nums">
                  {formatCurrency(summary.cumulativeUnpaid, currency)}
                </span>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t('taxes.amountRemittedLabel', { currency })}
                </label>
                <input
                  type="number"
                  min="1"
                  step="0.5"
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-extrabold text-emerald-700 tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('taxes.dateLabel')}</label>
                <input
                  type="date"
                  required
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t('taxes.noteLabel')}
                </label>
                <input
                  type="text"
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  placeholder={t('taxes.notePlaceholder')}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPayModalOpen(false)}
                  className="px-4 py-2 font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  {t('taxes.cancel')}
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-5 py-2 font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{t('taxes.confirmPay')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
