import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Printer,
  Search,
} from 'lucide-react';
import {
  AuditLogEntry,
  DisbursementRecord,
  Invoice,
  PurchaseInvoice,
  PurchaseReturn,
  ReceiptVoucher,
  StockAdjustment,
  StockTransfer,
  StoreSettings,
} from '../types/store';
import { exportToExcel } from '../utils/excel';
import {
  formatCurrency,
  formatDateArabic,
  formatDateTimeArabic,
  formatNumber,
  formatTimeArabic,
} from '../utils/formatters';
import { useI18n } from '../i18n/I18nContext';

type MovementType =
  | 'sale'
  | 'purchase'
  | 'receipt'
  | 'disbursement'
  | 'return'
  | 'transfer'
  | 'adjustment';

interface DailyMovementItem {
  id: string;
  date: string;
  type: MovementType;
  reference: string;
  title: string;
  party: string;
  amount: number | null;
  direction: 'in' | 'out' | 'neutral';
  actor: string;
}

interface DailyMovementsViewProps {
  invoices: Invoice[];
  purchaseInvoices: PurchaseInvoice[];
  receiptVouchers: ReceiptVoucher[];
  disbursements: DisbursementRecord[];
  purchaseReturns: PurchaseReturn[];
  stockTransfers: StockTransfer[];
  stockAdjustments: StockAdjustment[];
  settings: StoreSettings;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  onLogAction: (
    action: AuditLogEntry['action'],
    entity: string,
    details: string
  ) => void;
}

const TYPE_META: Record<MovementType, { labelKey: string; badge: string }> = {
  sale: { labelKey: 'dailyMovements.typeSale', badge: 'bg-emerald-50 text-emerald-700' },
  purchase: { labelKey: 'dailyMovements.typePurchase', badge: 'bg-indigo-50 text-indigo-700' },
  receipt: { labelKey: 'dailyMovements.typeReceipt', badge: 'bg-teal-50 text-teal-700' },
  disbursement: { labelKey: 'dailyMovements.typeDisbursement', badge: 'bg-rose-50 text-rose-700' },
  return: { labelKey: 'dailyMovements.typeReturn', badge: 'bg-amber-50 text-amber-700' },
  transfer: { labelKey: 'dailyMovements.typeTransfer', badge: 'bg-sky-50 text-sky-700' },
  adjustment: { labelKey: 'dailyMovements.typeAdjustment', badge: 'bg-purple-50 text-purple-700' },
};

const PAGE_SIZE = 10;

export const DailyMovementsView: React.FC<DailyMovementsViewProps> = ({
  invoices,
  purchaseInvoices,
  receiptVouchers,
  disbursements,
  purchaseReturns,
  stockTransfers,
  stockAdjustments,
  settings,
  onNotify,
  onLogAction,
}) => {
  const { t, dir } = useI18n();
  const PrevIcon = dir === 'rtl' ? ChevronRight : ChevronLeft;
  const NextIcon = dir === 'rtl' ? ChevronLeft : ChevronRight;
  const currency = settings.currency;
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [showAllDates, setShowAllDates] = useState(false);
  const [typeFilter, setTypeFilter] = useState<'all' | MovementType>('all');
  const [actorFilter, setActorFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);

  const allMovements = useMemo<DailyMovementItem[]>(() => {
    const list: DailyMovementItem[] = [];

    invoices.forEach((inv) => {
      list.push({
        id: `m-sale-${inv.id}`,
        date: inv.createdAt,
        type: 'sale',
        reference: `#${inv.invoiceNumber}`,
        title: t('dailyMovements.titleSaleInvoice', {
          count: formatNumber(inv.items.length),
          method:
            inv.paymentMethod === 'cash'
              ? t('dailyMovements.methodCash')
              : t('dailyMovements.methodCredit'),
        }),
        party: inv.customerName,
        amount: inv.total,
        direction: 'in',
        actor: inv.cashierName,
      });
    });

    purchaseInvoices.forEach((pur) => {
      list.push({
        id: `m-pur-${pur.id}`,
        date: pur.date,
        type: 'purchase',
        reference: `#${pur.purchaseNumber}`,
        title: t('dailyMovements.titlePurchaseInvoice', {
          kind:
            pur.additionType === 'new_purchase'
              ? t('dailyMovements.kindNewPurchase')
              : t('dailyMovements.kindReplacement'),
        }),
        party: pur.supplierName,
        amount: pur.total,
        direction: 'out',
        actor: pur.createdBy,
      });
    });

    receiptVouchers.forEach((rv) => {
      list.push({
        id: `m-rv-${rv.id}`,
        date: rv.date,
        type: 'receipt',
        reference: `#${rv.receiptNumber}`,
        title: t('dailyMovements.titleReceiptVoucher'),
        party: rv.customerName,
        amount: rv.amount,
        direction: 'in',
        actor: rv.createdBy,
      });
    });

    disbursements.forEach((d) => {
      list.push({
        id: `m-disb-${d.id}`,
        date: d.date,
        type: 'disbursement',
        reference: `#${d.voucherNumber}`,
        title: d.title,
        party: d.employeeName || d.supplierName || t('dailyMovements.partyOperatingExpense'),
        amount: d.amount,
        direction: 'out',
        actor: d.createdBy,
      });
    });

    purchaseReturns.forEach((ret) => {
      list.push({
        id: `m-ret-${ret.id}`,
        date: ret.date,
        type: 'return',
        reference: `#${ret.returnNumber}`,
        title: t('dailyMovements.titlePurchaseReturn', { reason: ret.reason }),
        party: ret.supplierName,
        amount: ret.total,
        direction: ret.settlementMethod === 'cash_refund' ? 'in' : 'neutral',
        actor: ret.createdBy,
      });
    });

    stockTransfers.forEach((trf) => {
      list.push({
        id: `m-trf-${trf.id}`,
        date: trf.date,
        type: 'transfer',
        reference: `#${trf.transferNumber}`,
        title: t('dailyMovements.titleStockTransfer', {
          count: formatNumber(trf.items.length),
          from: trf.fromWarehouseName,
          to: trf.toWarehouseName,
        }),
        party: trf.toWarehouseName,
        amount: null,
        direction: 'neutral',
        actor: trf.createdBy,
      });
    });

    stockAdjustments.forEach((adj) => {
      list.push({
        id: `m-adj-${adj.id}`,
        date: adj.date,
        type: 'adjustment',
        reference: `#${adj.adjustmentNumber}`,
        title: t('dailyMovements.titleStockAdjustment', { reason: adj.reason }),
        party: adj.warehouseName,
        amount: adj.totalVarianceValue,
        direction: 'neutral',
        actor: adj.createdBy,
      });
    });

    return list;
  }, [
    invoices,
    purchaseInvoices,
    receiptVouchers,
    disbursements,
    purchaseReturns,
    stockTransfers,
    stockAdjustments,
    t,
  ]);

  const actors = useMemo(() => {
    const s = new Set(allMovements.map((m) => m.actor).filter(Boolean));
    return Array.from(s);
  }, [allMovements]);

  const filteredMovements = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = allMovements.filter((m) => {
      const mDay = m.date.slice(0, 10);
      const matchesDate = showAllDates || mDay === selectedDate;
      const matchesType = typeFilter === 'all' || m.type === typeFilter;
      const matchesActor = actorFilter === 'all' || m.actor === actorFilter;
      const matchesQ =
        !q ||
        m.title.toLowerCase().includes(q) ||
        m.party.toLowerCase().includes(q) ||
        m.reference.toLowerCase().includes(q) ||
        m.actor.toLowerCase().includes(q);
      return matchesDate && matchesType && matchesActor && matchesQ;
    });

    return [...list].sort((a, b) => {
      const cmp = new Date(a.date).getTime() - new Date(b.date).getTime();
      return sortAsc ? cmp : -cmp;
    });
  }, [
    allMovements,
    selectedDate,
    showAllDates,
    typeFilter,
    actorFilter,
    search,
    sortAsc,
  ]);

  const dailyTotals = useMemo(() => {
    const salesTotal = filteredMovements
      .filter((m) => m.type === 'sale')
      .reduce((s, m) => s + (m.amount || 0), 0);
    const purchasesTotal = filteredMovements
      .filter((m) => m.type === 'purchase')
      .reduce((s, m) => s + (m.amount || 0), 0);
    const receiptsTotal = filteredMovements
      .filter((m) => m.type === 'receipt')
      .reduce((s, m) => s + (m.amount || 0), 0);
    const disbursementsTotal = filteredMovements
      .filter((m) => m.type === 'disbursement')
      .reduce((s, m) => s + (m.amount || 0), 0);
    return { salesTotal, purchasesTotal, receiptsTotal, disbursementsTotal };
  }, [filteredMovements]);

  const totalPages = Math.max(1, Math.ceil(filteredMovements.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedMovements = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredMovements.slice(start, start + PAGE_SIZE);
  }, [filteredMovements, safePage]);

  const handleExportExcel = () => {
    const rows = filteredMovements.map((m) => ({
      [t('dailyMovements.colExcelDateTime')]: formatDateTimeArabic(m.date),
      [t('dailyMovements.colExcelType')]: t(TYPE_META[m.type].labelKey),
      [t('dailyMovements.colExcelRef')]: m.reference,
      [t('dailyMovements.colExcelDesc')]: m.title,
      [t('dailyMovements.colExcelParty')]: m.party,
      [t('dailyMovements.colExcelValue')]:
        m.amount !== null ? m.amount : t('dailyMovements.stockQtyExcelLabel'),
      [t('dailyMovements.colExcelUser')]: m.actor,
    }));
    exportToExcel(
      rows,
      t('dailyMovements.sheetName'),
      `daily-movements-${showAllDates ? 'all' : selectedDate}.xlsx`,
      dir === 'rtl'
    );
    onLogAction(
      'export',
      t('dailyMovements.logEntity'),
      t('dailyMovements.logExport', { count: rows.length })
    );
    onNotify(t('dailyMovements.exportSuccess'));
  };

  return (
    <div className="flex flex-col h-full space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {t('dailyMovements.title')}
          </h1>
          <p className="text-xs text-slate-500">
            {t('dailyMovements.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
          >
            <Download className="w-4 h-4 text-emerald-600" />
            <span>{t('dailyMovements.exportExcel')}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>{t('dailyMovements.printReport')}</span>
          </button>
        </div>
      </div>

      {/* Daily Totals Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 shrink-0">
        <div className="bg-white rounded-xl border border-blue-100 p-3.5">
          <div className="text-xs text-slate-500 font-semibold">{t('dailyMovements.kpiSales')}</div>
          <div className="text-xl font-extrabold text-emerald-600 tabular-nums mt-1">
            {formatCurrency(dailyTotals.salesTotal, currency)}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-blue-100 p-3.5">
          <div className="text-xs text-slate-500 font-semibold">{t('dailyMovements.kpiPurchases')}</div>
          <div className="text-xl font-extrabold text-indigo-700 tabular-nums mt-1">
            {formatCurrency(dailyTotals.purchasesTotal, currency)}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-blue-100 p-3.5">
          <div className="text-xs text-slate-500 font-semibold">{t('dailyMovements.kpiReceipts')}</div>
          <div className="text-xl font-extrabold text-teal-700 tabular-nums mt-1">
            {formatCurrency(dailyTotals.receiptsTotal, currency)}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-blue-100 p-3.5">
          <div className="text-xs text-slate-500 font-semibold">{t('dailyMovements.kpiDisbursements')}</div>
          <div className="text-xl font-extrabold text-rose-600 tabular-nums mt-1">
            {formatCurrency(dailyTotals.disbursementsTotal, currency)}
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-xl border border-blue-100 p-3 flex flex-wrap items-center justify-between gap-3 text-xs shrink-0">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1">
            <Calendar className="w-4 h-4 text-blue-600" />
            <input
              type="date"
              disabled={showAllDates}
              value={selectedDate}
              onChange={(e) => {
                setSelectedDate(e.target.value);
                setShowAllDates(false);
                setPage(1);
              }}
              className="bg-transparent font-bold tabular-nums focus:outline-none disabled:opacity-40"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setSelectedDate(new Date().toISOString().slice(0, 10));
              setShowAllDates(false);
              setPage(1);
            }}
            className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
              !showAllDates && selectedDate === new Date().toISOString().slice(0, 10)
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            {t('dailyMovements.todayBtn')}
          </button>

          <button
            type="button"
            onClick={() => {
              setShowAllDates((v) => !v);
              setPage(1);
            }}
            className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
              showAllDates ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
            }`}
          >
            {t('dailyMovements.allDatesBtn')}
          </button>

          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value as 'all' | MovementType);
              setPage(1);
            }}
            className="px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 font-semibold"
          >
            <option value="all">{t('dailyMovements.allTypes')}</option>
            <option value="sale">{t('dailyMovements.typeSale')}</option>
            <option value="purchase">{t('dailyMovements.typePurchase')}</option>
            <option value="receipt">{t('dailyMovements.typeReceipt')}</option>
            <option value="disbursement">{t('dailyMovements.typeDisbursement')}</option>
            <option value="return">{t('dailyMovements.typeReturn')}</option>
            <option value="transfer">{t('dailyMovements.typeTransfer')}</option>
            <option value="adjustment">{t('dailyMovements.typeAdjustment')}</option>
          </select>

          <select
            value={actorFilter}
            onChange={(e) => {
              setActorFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 font-semibold"
          >
            <option value="all">{t('dailyMovements.allUsers')}</option>
            {actors.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>

        <div className="relative w-60">
          <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={t('dailyMovements.searchPlaceholder')}
            className="w-full ps-9 pe-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
          />
        </div>
      </div>

      {/* Timeline Table */}
      <div className="flex-1 min-h-0 bg-white rounded-xl border border-blue-100 flex flex-col overflow-hidden printable-section">
        <div className="hidden print:block p-4 border-b border-slate-200 text-xs">
          <h2 className="text-base font-extrabold text-slate-900">
            {t('dailyMovements.printHeading', {
              store: settings.storeName,
              scope: showAllDates
                ? t('dailyMovements.allDatesScope')
                : formatDateArabic(`${selectedDate}T12:00:00`),
            })}
          </h2>
        </div>

        <div className="flex-1 overflow-auto desktop-scroll">
          <table className="w-full text-start border-collapse text-xs">
            <thead className="bg-[#F4F8FF] text-slate-600 font-bold sticky top-0 border-b border-blue-100">
              <tr>
                <th className="py-2.5 px-4 text-start">
                  <button
                    type="button"
                    onClick={() => setSortAsc((v) => !v)}
                    className="inline-flex items-center gap-1 cursor-pointer hover:text-blue-700"
                  >
                    <span>{t('dailyMovements.colDateTime')}</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4 text-start">{t('dailyMovements.colType')}</th>
                <th className="py-2.5 px-4 text-start">{t('dailyMovements.colReference')}</th>
                <th className="py-2.5 px-4 text-start">{t('dailyMovements.colDescription')}</th>
                <th className="py-2.5 px-4 text-start">{t('dailyMovements.colParty')}</th>
                <th className="py-2.5 px-4 text-start">{t('dailyMovements.colValue')}</th>
                <th className="py-2.5 px-4 text-start">{t('dailyMovements.colUser')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pagedMovements.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <Clock className="w-8 h-8 mx-auto mb-2 opacity-40" />
                    {t('dailyMovements.emptyMovements')}
                  </td>
                </tr>
              ) : (
                pagedMovements.map((m) => (
                  <tr key={m.id} className="hover:bg-blue-50/40">
                    <td className="py-2.5 px-4 text-slate-500 tabular-nums whitespace-nowrap">
                      {showAllDates
                        ? formatDateTimeArabic(m.date)
                        : formatTimeArabic(m.date)}
                    </td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`inline-block px-2 py-0.5 rounded font-bold text-[11px] ${
                          TYPE_META[m.type].badge
                        }`}
                      >
                        {t(TYPE_META[m.type].labelKey)}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 font-bold text-blue-700 tabular-nums">
                      {m.reference}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-slate-900">
                      {m.title}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">{m.party}</td>
                    <td
                      className={`py-2.5 px-4 font-extrabold tabular-nums ${
                        m.direction === 'in'
                          ? 'text-emerald-600'
                          : m.direction === 'out'
                          ? 'text-rose-600'
                          : 'text-slate-700'
                      }`}
                    >
                      {m.amount !== null
                        ? formatCurrency(m.amount, currency)
                        : t('dailyMovements.stockMovementLabel')}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">{m.actor}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="no-print px-4 py-2.5 border-t border-slate-100 bg-[#F8FAFF] flex items-center justify-between text-xs text-slate-600">
          <span className="tabular-nums">
            {t('dailyMovements.footerSummary', {
              count: formatNumber(filteredMovements.length),
              page: formatNumber(safePage),
              total: formatNumber(totalPages),
            })}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
            >
              <PrevIcon className="w-3.5 h-3.5" />
              <span>{t('dailyMovements.prev')}</span>
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>{t('dailyMovements.next')}</span>
              <NextIcon className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
