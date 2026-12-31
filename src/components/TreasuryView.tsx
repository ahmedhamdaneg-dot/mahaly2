import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpDown,
  ArrowUpRight,
  Download,
  Lock,
  Plus,
  Printer,
  Search,
  Trash2,
  Vault,
  X,
} from 'lucide-react';
import {
  AccountDefinition,
  DailyClosing,
  StoreSettings,
  TreasuryTransaction,
} from '../types/store';
import { DEFAULT_CHART_OF_ACCOUNTS } from '../utils/accounting';
import { exportToExcel } from '../utils/excel';
import {
  formatCurrency,
  formatDateTimeArabic,
  formatNumber,
  isSameDay,
} from '../utils/formatters';
import { ConfirmModal } from './ConfirmModal';
import { InteractiveIconButton } from './InteractiveIconButton';
import { useI18n } from '../i18n';

interface TreasuryViewProps {
  openingBalance: number;
  transactions: TreasuryTransaction[];
  dailyClosings: DailyClosing[];
  settings: StoreSettings;
  chartOfAccounts?: AccountDefinition[];
  onUpdateOpeningBalance: (amount: number) => void;
  onAddManualTransaction: (
    tx: Omit<TreasuryTransaction, 'id' | 'actor' | 'date'>
  ) => void;
  onDeleteTransaction: (id: string) => void;
  onCloseDay: (actualCounted: number, note: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  onLogAction: (
    action: 'export',
    entity: string,
    details: string
  ) => void;
}

const SOURCE_LABEL_KEYS: Record<TreasuryTransaction['source'], string> = {
  opening: 'treasury.srcOpening',
  sale: 'treasury.srcSale',
  sales_return: 'treasury.srcSalesReturn',
  customer_payment: 'treasury.srcCustomerPayment',
  cheque: 'treasury.srcCheque',
  installment: 'treasury.srcInstallment',
  purchase: 'treasury.srcPurchase',
  supplier_payment: 'treasury.srcSupplierPayment',
  purchase_return: 'treasury.srcPurchaseReturn',
  expense: 'treasury.srcExpense',
  salary: 'treasury.srcSalary',
  partner_capital: 'treasury.srcPartnerCapital',
  partner_payout: 'treasury.srcPartnerPayout',
  partner_withdrawal: 'treasury.srcPartnerWithdrawal',
  profit_distribution: 'treasury.srcProfitDistribution',
  tax_payment: 'treasury.srcTaxPayment',
  shift_adjustment: 'treasury.srcShiftAdjustment',
  manual: 'treasury.srcManual',
};

export const TreasuryView: React.FC<TreasuryViewProps> = ({
  openingBalance,
  transactions,
  dailyClosings,
  settings,
  chartOfAccounts,
  onUpdateOpeningBalance,
  onAddManualTransaction,
  onDeleteTransaction,
  onCloseDay,
  onNotify,
  onLogAction,
}) => {
  const { t } = useI18n();
  const currency = settings.currency;
  const sourceLabel = (s: TreasuryTransaction['source']) => t(SOURCE_LABEL_KEYS[s]);
  const activeAccounts = useMemo(
    () =>
      (chartOfAccounts && chartOfAccounts.length > 0
        ? chartOfAccounts
        : DEFAULT_CHART_OF_ACCOUNTS
      ).filter((a) => a.active && a.code !== '1010'),
    [chartOfAccounts]
  );
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'in' | 'out'>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sortAsc, setSortAsc] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 8;

  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [openingModalOpen, setOpeningModalOpen] = useState(false);
  const [closingModalOpen, setClosingModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<TreasuryTransaction | null>(null);

  const [manualForm, setManualForm] = useState<{
    type: 'in' | 'out';
    title: string;
    amount: number;
    accountCode: string;
    notes: string;
  }>({
    type: 'in',
    title: '',
    amount: 0,
    accountCode: '3010',
    notes: '',
  });
  const [newOpening, setNewOpening] = useState(String(openingBalance));
  const [actualCounted, setActualCounted] = useState('');
  const [closingNote, setClosingNote] = useState('');

  const totals = useMemo(() => {
    const totalIn = transactions
      .filter((t) => t.type === 'in')
      .reduce((s, t) => s + t.amount, 0);
    const totalOut = transactions
      .filter((t) => t.type === 'out')
      .reduce((s, t) => s + t.amount, 0);
    const currentBalance = openingBalance + totalIn - totalOut;
    const todayIn = transactions
      .filter((t) => t.type === 'in' && isSameDay(t.date))
      .reduce((s, t) => s + t.amount, 0);
    const todayOut = transactions
      .filter((t) => t.type === 'out' && isSameDay(t.date))
      .reduce((s, t) => s + t.amount, 0);
    return { totalIn, totalOut, currentBalance, todayIn, todayOut };
  }, [openingBalance, transactions]);

  const filteredTx = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = transactions.filter((t) => {
      const matchesType = typeFilter === 'all' || t.type === typeFilter;
      const matchesQ =
        !q ||
        t.title.toLowerCase().includes(q) ||
        (t.reference || '').toLowerCase().includes(q) ||
        t.actor.toLowerCase().includes(q);
      const txDay = t.date.slice(0, 10);
      const matchesFrom = !fromDate || txDay >= fromDate;
      const matchesTo = !toDate || txDay <= toDate;
      return matchesType && matchesQ && matchesFrom && matchesTo;
    });

    return [...list].sort((a, b) => {
      const cmp = new Date(a.date).getTime() - new Date(b.date).getTime();
      return sortAsc ? cmp : -cmp;
    });
  }, [transactions, search, typeFilter, fromDate, toDate, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filteredTx.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedTx = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredTx.slice(start, start + pageSize);
  }, [filteredTx, safePage]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualForm.title.trim() || manualForm.amount <= 0) {
      onNotify(t('treasury.errManualInvalid'), 'error');
      return;
    }
    onAddManualTransaction({
      type: manualForm.type,
      source: 'manual',
      title: manualForm.title.trim(),
      amount: manualForm.amount,
      accountCode: manualForm.accountCode || undefined,
      notes: manualForm.notes.trim(),
    });
    setManualModalOpen(false);
    setManualForm({ type: 'in', title: '', amount: 0, accountCode: '3010', notes: '' });
  };

  const handleOpeningSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Math.max(0, Number(newOpening) || 0);
    onUpdateOpeningBalance(val);
    setOpeningModalOpen(false);
  };

  const handleClosingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const counted = Math.max(0, Number(actualCounted) || 0);
    onCloseDay(counted, closingNote.trim());
    setClosingModalOpen(false);
    setActualCounted('');
    setClosingNote('');
  };

  const handleExportExcel = () => {
    const rows = filteredTx.map((tx) => ({
      [t('treasury.excelColDate')]: formatDateTimeArabic(tx.date),
      [t('treasury.excelColType')]:
        tx.type === 'in' ? t('treasury.typeInExcel') : t('treasury.typeOutExcel'),
      [t('treasury.excelColSource')]: sourceLabel(tx.source),
      [t('treasury.excelColTitle')]: tx.title,
      [t('treasury.excelColAmount')]: tx.amount,
      [t('treasury.excelColUser')]: tx.actor,
    }));
    exportToExcel(
      rows,
      t('treasury.exportSheetName'),
      `treasury-${new Date().toISOString().slice(0, 10)}.xlsx`
    );
    onLogAction(
      'export',
      t('treasury.exportLogEntity'),
      t('treasury.exportLogDetails', { count: filteredTx.length })
    );
    onNotify(t('treasury.exportSuccess'));
  };

  return (
    <div className="flex flex-col h-full space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{t('treasury.title')}</h1>
          <p className="text-xs text-slate-500">
            {t('treasury.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => {
              setNewOpening(String(openingBalance));
              setOpeningModalOpen(true);
            }}
            className="px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-blue-300 rounded-lg cursor-pointer"
          >
            {t('treasury.editOpeningBtn')}
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-blue-300 rounded-lg cursor-pointer"
          >
            <Download className="w-4 h-4 text-slate-600" />
            <span>{t('b3Common.exportExcel')}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>{t('b3Common.print')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActualCounted(String(totals.currentBalance));
              setClosingModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            <span>{t('treasury.dailyClosingBtn')}</span>
          </button>
          <button
            type="button"
            onClick={() => setManualModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t('treasury.manualTxBtn')}</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-blue-200 p-4 shadow-[0_2px_10px_rgba(37,99,235,0.05)]">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>{t('treasury.kpiBalance')}</span>
            <Vault className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-extrabold text-blue-700 tabular-nums mt-2">
            {formatCurrency(totals.currentBalance, currency)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
            {t('treasury.kpiOpeningPrefix', { amount: formatCurrency(openingBalance, currency) })}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-blue-100 p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>{t('treasury.kpiTotalIn')}</span>
            <ArrowDownLeft className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-600 tabular-nums mt-2">
            +{formatCurrency(totals.totalIn, currency)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
            {t('treasury.kpiTodayInPrefix', { amount: formatCurrency(totals.todayIn, currency) })}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-blue-100 p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>{t('treasury.kpiTotalOut')}</span>
            <ArrowUpRight className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-2xl font-extrabold text-rose-600 tabular-nums mt-2">
            -{formatCurrency(totals.totalOut, currency)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
            {t('treasury.kpiTodayOutPrefix', { amount: formatCurrency(totals.todayOut, currency) })}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-blue-100 p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>{t('treasury.kpiTodayNet')}</span>
            <Lock className="w-4 h-4 text-slate-500" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 tabular-nums mt-2">
            {formatCurrency(totals.todayIn - totals.todayOut, currency)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
            {t('treasury.kpiClosingsCount', { count: formatNumber(dailyClosings.length) })}
          </div>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white rounded-xl border border-blue-100 p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative w-60">
            <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('treasury.searchPlaceholder')}
              className="w-full ps-9 pe-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="flex items-center gap-1">
            {(
              [
                { id: 'all', label: t('b3Common.all') },
                { id: 'in', label: t('treasury.filterIn') },
                { id: 'out', label: t('treasury.filterOut') },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTypeFilter(opt.id)}
                className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                  typeFilter === opt.id
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-blue-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-slate-500 font-semibold">{t('treasury.fromLabel')}</span>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="px-2 py-1 border border-slate-200 rounded-lg tabular-nums"
          />
          <span className="text-slate-500 font-semibold">{t('treasury.toLabel')}</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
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
              {t('treasury.clearDates')}
            </button>
          )}
        </div>
      </div>

      {/* Main Content Split: Transactions + Closings */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-9 bg-white rounded-xl border border-blue-100 flex flex-col overflow-hidden printable-section">
          <div className="flex-1 overflow-auto desktop-scroll">
            <table className="w-full text-start border-collapse text-xs">
              <thead className="bg-[#F4F8FF] text-slate-600 font-bold sticky top-0 border-b border-blue-100">
                <tr>
                  <th className="py-2.5 px-4">
                    <button
                      type="button"
                      onClick={() => setSortAsc((v) => !v)}
                      className="inline-flex items-center gap-1 hover:text-blue-700 cursor-pointer"
                    >
                      <span>{t('treasury.colDateTime')}</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-4">{t('treasury.colType')}</th>
                  <th className="py-2.5 px-4">{t('treasury.colSource')}</th>
                  <th className="py-2.5 px-4">{t('treasury.colTitle')}</th>
                  <th className="py-2.5 px-4">{t('treasury.colAmount')}</th>
                  <th className="py-2.5 px-4">{t('treasury.colActor')}</th>
                  <th className="no-print py-2.5 px-4 text-center">{t('treasury.colDelete')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedTx.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-400">
                      {t('treasury.emptyTx')}
                    </td>
                  </tr>
                ) : (
                  paginatedTx.map((tx) => (
                    <tr key={tx.id} className="hover:bg-blue-50/40">
                      <td className="py-2.5 px-4 text-slate-500 tabular-nums whitespace-nowrap">
                        {formatDateTimeArabic(tx.date)}
                      </td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`inline-block px-2 py-0.5 rounded font-bold text-[11px] ${
                            tx.type === 'in'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {tx.type === 'in' ? t('treasury.typeInShort') : t('treasury.typeOutShort')}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">
                        {sourceLabel(tx.source)}
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-slate-900">
                        {tx.title}
                      </td>
                      <td
                        className={`py-2.5 px-4 font-extrabold tabular-nums ${
                          tx.type === 'in' ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {tx.type === 'in' ? '+' : '-'}
                        {formatCurrency(tx.amount, currency)}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">{tx.actor}</td>
                      <td className="no-print py-2.5 px-4 text-center">
                        <InteractiveIconButton
                          onClick={() => setDeleteTarget(tx)}
                          title={t('treasury.deleteTxTitle')}
                          rippleColor="bg-rose-400/40"
                          className="w-7 h-7 rounded-lg text-rose-500 hover:bg-rose-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </InteractiveIconButton>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="no-print px-4 py-2 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between text-xs text-slate-500">
            <span className="tabular-nums">
              {t('treasury.totalTxLabel', { count: formatNumber(filteredTx.length) })}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded border border-slate-200 bg-white disabled:opacity-40 cursor-pointer"
              >
                {t('b3Common.prev')}
              </button>
              <span className="px-2 font-bold tabular-nums">
                {t('b3Common.pageOf', {
                  page: formatNumber(safePage),
                  total: formatNumber(totalPages),
                })}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="px-2.5 py-1 rounded border border-slate-200 bg-white disabled:opacity-40 cursor-pointer"
              >
                {t('b3Common.next')}
              </button>
            </div>
          </div>
        </div>

        {/* Daily Closings Log */}
        <div className="lg:col-span-3 bg-white rounded-xl border border-blue-100 p-4 flex flex-col overflow-hidden">
          <h2 className="text-sm font-bold text-slate-900 pb-2.5 border-b border-slate-100">
            {t('treasury.closingsTitle')}
          </h2>
          <div className="flex-1 overflow-y-auto desktop-scroll divide-y divide-slate-100 mt-1 text-xs">
            {dailyClosings.length === 0 ? (
              <div className="py-10 text-center text-slate-400">
                {t('treasury.emptyClosings')}
              </div>
            ) : (
              dailyClosings.map((c) => (
                <div key={c.id} className="py-2.5 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800 tabular-nums">
                      {formatDateTimeArabic(c.date)}
                    </span>
                    <span
                      className={`text-[11px] font-bold px-1.5 py-0.5 rounded ${
                        c.difference === 0
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {c.difference === 0
                        ? t('treasury.closingMatched')
                        : t('treasury.closingDiff', { amount: formatCurrency(c.difference, currency) })}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 tabular-nums">
                    {t('treasury.closingActualMeta', {
                      amount: formatCurrency(c.actualCounted, currency),
                      actor: c.closedBy,
                    })}
                  </div>
                  {c.note && <div className="text-[11px] text-slate-400">{c.note}</div>}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Manual Transaction Modal */}
      {manualModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">{t('treasury.manualModalTitle')}</h3>
              <InteractiveIconButton
                onClick={() => setManualModalOpen(false)}
                className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
              >
                <X className="w-4 h-4" />
              </InteractiveIconButton>
            </div>
            <form onSubmit={handleManualSubmit} className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() =>
                    setManualForm({ ...manualForm, type: 'in', accountCode: '3010' })
                  }
                  className={`py-1.5 font-bold rounded-md cursor-pointer ${
                    manualForm.type === 'in'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-600'
                  }`}
                >
                  {t('treasury.manualInBtn')}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setManualForm({ ...manualForm, type: 'out', accountCode: '5100' })
                  }
                  className={`py-1.5 font-bold rounded-md cursor-pointer ${
                    manualForm.type === 'out'
                      ? 'bg-rose-600 text-white'
                      : 'text-slate-600'
                  }`}
                >
                  {t('treasury.manualOutBtn')}
                </button>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t('treasury.accountLabel')}
                </label>
                <select
                  value={manualForm.accountCode}
                  onChange={(e) =>
                    setManualForm({ ...manualForm, accountCode: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  {activeAccounts.map((acc) => (
                    <option key={acc.code} value={acc.code}>
                      {acc.code} — {acc.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('treasury.titleLabel')}</label>
                <input
                  type="text"
                  required
                  value={manualForm.title}
                  onChange={(e) => setManualForm({ ...manualForm, title: e.target.value })}
                  placeholder={t('treasury.titlePlaceholder')}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t('treasury.amountLabel', { currency })}
                </label>
                <input
                  type="number"
                  min="1"
                  step="0.5"
                  required
                  value={manualForm.amount || ''}
                  onChange={(e) =>
                    setManualForm({ ...manualForm, amount: Number(e.target.value) || 0 })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('b3Common.notes')}</label>
                <input
                  type="text"
                  value={manualForm.notes}
                  onChange={(e) => setManualForm({ ...manualForm, notes: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setManualModalOpen(false)}
                  className="px-4 py-2 font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  {t('b3Common.cancel')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                >
                  {t('treasury.saveTxBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Opening Balance Modal */}
      {openingModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-xl w-full max-w-sm overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">{t('treasury.openingModalTitle')}</h3>
              <InteractiveIconButton
                onClick={() => setOpeningModalOpen(false)}
                className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
              >
                <X className="w-4 h-4" />
              </InteractiveIconButton>
            </div>
            <form onSubmit={handleOpeningSubmit} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t('treasury.openingBalanceLabel', { currency })}
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  required
                  value={newOpening}
                  onChange={(e) => setNewOpening(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-bold tabular-nums"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setOpeningModalOpen(false)}
                  className="px-4 py-2 font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  {t('b3Common.cancel')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                >
                  {t('treasury.saveBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Daily Closing Modal */}
      {closingModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">{t('treasury.closingModalTitle')}</h3>
              <InteractiveIconButton
                onClick={() => setClosingModalOpen(false)}
                className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
              >
                <X className="w-4 h-4" />
              </InteractiveIconButton>
            </div>
            <form onSubmit={handleClosingSubmit} className="p-5 space-y-3 text-xs">
              <div className="bg-blue-50 border border-blue-100 p-3 rounded-xl flex items-center justify-between">
                <span className="font-semibold text-slate-700">{t('treasury.expectedBookBalance')}</span>
                <span className="font-extrabold text-blue-800 text-sm tabular-nums">
                  {formatCurrency(totals.currentBalance, currency)}
                </span>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t('treasury.actualCountedLabel', { currency })}
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  required
                  value={actualCounted}
                  onChange={(e) => setActualCounted(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-bold tabular-nums"
                />
              </div>

              <div className="flex items-center justify-between bg-slate-50 p-2.5 rounded-lg">
                <span className="text-slate-600">{t('treasury.diffLabel')}</span>
                <span className="font-extrabold tabular-nums">
                  {formatCurrency(
                    (Number(actualCounted) || 0) - totals.currentBalance,
                    currency
                  )}
                </span>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('treasury.closingNotesLabel')}</label>
                <input
                  type="text"
                  value={closingNote}
                  onChange={(e) => setClosingNote(e.target.value)}
                  placeholder={t('treasury.closingNotesPlaceholder')}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setClosingModalOpen(false)}
                  className="px-4 py-2 font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  {t('b3Common.cancel')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                >
                  {t('treasury.approveClosingBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={deleteTarget !== null}
        title={t('treasury.confirmDeleteTitle')}
        message={
          deleteTarget
            ? t('treasury.confirmDeleteMsg', {
                title: deleteTarget.title,
                amount: formatCurrency(deleteTarget.amount, currency),
              })
            : ''
        }
        onConfirm={() => {
          if (deleteTarget) onDeleteTransaction(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
