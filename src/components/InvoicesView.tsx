import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  MessageCircle,
  Plus,
  Printer,
  Search,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import {
  AccountDefinition,
  AuditLogEntry,
  Customer,
  Expense,
  Invoice,
  StoreSettings,
} from '../types/store';
import { DEFAULT_CHART_OF_ACCOUNTS } from '../utils/accounting';
import { exportToExcel } from '../utils/excel';
import {
  formatCurrency,
  formatDateTimeArabic,
  formatNumber,
} from '../utils/formatters';
import { clampNonNegative, roundMoney } from '../utils/rounding';
import { InvoiceSearchIndex, paginateSlice } from '../utils/searchIndex';
import { buildInvoiceWhatsAppMessage } from '../utils/whatsapp';
import { ConfirmModal } from './ConfirmModal';
import { InteractiveIconButton } from './InteractiveIconButton';
import { WhatsAppSendModal } from './WhatsAppSendModal';
import { useTenantCustomization } from '../context/TenantCustomizationContext';
import { ActionBar } from './layout/AdaptiveLayout';
import { useI18n } from '../i18n/I18nContext';

interface InvoicesViewProps {
  invoices: Invoice[];
  expenses: Expense[];
  customers?: Customer[];
  settings?: StoreSettings;
  chartOfAccounts?: AccountDefinition[];
  currency: string;
  onViewInvoice: (invoice: Invoice) => void;
  onSettleInvoice: (invoiceId: string) => void;
  onAddExpense: (expense: Omit<Expense, 'id'>) => void;
  onDeleteExpense: (id: string) => void;
  onCreateDeliveryForInvoice?: (invoice: Invoice) => void;
  onNotify?: (msg: string, type?: 'success' | 'error') => void;
  onLogAction?: (
    action: AuditLogEntry['action'],
    entity: string,
    details: string
  ) => void;
}

const EXPENSE_LABEL_KEYS: Record<Expense['category'], string> = {
  rent: 'invoicesView.catRent',
  utilities: 'invoicesView.catUtilities',
  salaries: 'invoicesView.catSalaries',
  transport: 'invoicesView.catTransport',
  other: 'invoicesView.catOther',
};

const PAGE_SIZE = 8;

export const InvoicesView: React.FC<InvoicesViewProps> = ({
  invoices,
  expenses,
  customers = [],
  settings,
  chartOfAccounts = DEFAULT_CHART_OF_ACCOUNTS,
  currency,
  onViewInvoice,
  onSettleInvoice,
  onAddExpense,
  onDeleteExpense,
  onCreateDeliveryForInvoice,
  onNotify,
  onLogAction,
}) => {
  const { t, lang, dir } = useI18n();
  const { canAction } = useTenantCustomization();
  const canExportAction = canAction('exportExcel');
  const canPrintAction = canAction('print');
  const canWhatsappAction = canAction('whatsapp');
  const canDeleteAction = canAction('delete');

  const [tab, setTab] = useState<'invoices' | 'expenses'>('invoices');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'credit'>('all');
  const [expenseCategoryFilter, setExpenseCategoryFilter] = useState<
    'all' | Expense['category']
  >('all');

  const [invSortField, setInvSortField] = useState<'number' | 'date' | 'total'>('number');
  const [invSortDir, setInvSortDir] = useState<'asc' | 'desc'>('desc');
  const [expSortField, setExpSortField] = useState<'date' | 'amount' | 'title'>('date');
  const [expSortDir, setExpSortDir] = useState<'asc' | 'desc'>('desc');

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(12);
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [deleteExpenseTarget, setDeleteExpenseTarget] = useState<Expense | null>(null);
  const [waInvoice, setWaInvoice] = useState<Invoice | null>(null);

  const [newExpense, setNewExpense] = useState<Omit<Expense, 'id'>>({
    title: '',
    category: 'other',
    amount: 0,
    date: new Date().toISOString(),
    accountCode: '5200',
    note: '',
  });

  const expenseAccounts = useMemo(
    () =>
      chartOfAccounts.filter(
        (a) => a.active && (a.group === 'expense' || a.code.startsWith('5'))
      ),
    [chartOfAccounts]
  );

  const invoiceIndex = useMemo(() => new InvoiceSearchIndex(invoices), [invoices]);

  const filteredInvoices = useMemo(() => {
    const list = invoiceIndex.search(search, (inv) => {
      return (
        statusFilter === 'all' ||
        (statusFilter === 'paid' && inv.remainingAmount === 0) ||
        (statusFilter === 'credit' && inv.remainingAmount > 0)
      );
    });

    return [...list].sort((a, b) => {
      let cmp = 0;
      if (invSortField === 'number') cmp = a.invoiceNumber - b.invoiceNumber;
      else if (invSortField === 'total') cmp = a.total - b.total;
      else cmp = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      return invSortDir === 'asc' ? cmp : -cmp;
    });
  }, [invoiceIndex, search, statusFilter, invSortField, invSortDir]);

  const filteredExpenses = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = expenses.filter((exp) => {
      const matchesCat =
        expenseCategoryFilter === 'all' || exp.category === expenseCategoryFilter;
      const matchesQ =
        !q ||
        exp.title.toLowerCase().includes(q) ||
        (exp.note || '').toLowerCase().includes(q);
      return matchesCat && matchesQ;
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (expSortField === 'amount') cmp = a.amount - b.amount;
      else if (expSortField === 'title') cmp = a.title.localeCompare(b.title, lang);
      else cmp = new Date(a.date).getTime() - new Date(b.date).getTime();
      return expSortDir === 'asc' ? cmp : -cmp;
    });

    return list;
  }, [expenses, search, expenseCategoryFilter, expSortField, expSortDir, lang]);

  const invoicesPagination = useMemo(
    () => paginateSlice(filteredInvoices, page, pageSize),
    [filteredInvoices, page, pageSize]
  );
  const expensesPagination = useMemo(
    () => paginateSlice(filteredExpenses, page, pageSize),
    [filteredExpenses, page, pageSize]
  );

  const activeMeta =
    tab === 'invoices' ? invoicesPagination.meta : expensesPagination.meta;
  const activeTotalCount = activeMeta.totalItems;
  const totalPages = activeMeta.totalPages;
  const safePage = activeMeta.currentPage;
  const pagedInvoices = invoicesPagination.rows;
  const pagedExpenses = expensesPagination.rows;

  const totalExpenses = useMemo(
    () => roundMoney(filteredExpenses.reduce((sum, e) => sum + e.amount, 0)),
    [filteredExpenses]
  );

  const toggleInvSort = (field: 'number' | 'date' | 'total') => {
    if (invSortField === field) {
      setInvSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setInvSortField(field);
      setInvSortDir('desc');
    }
  };

  const toggleExpSort = (field: 'date' | 'amount' | 'title') => {
    if (expSortField === field) {
      setExpSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setExpSortField(field);
      setExpSortDir('desc');
    }
  };

  const handleExportExcel = () => {
    if (tab === 'invoices') {
      const rows = filteredInvoices.map((inv) => ({
        [t('invoicesView.colExcelInvoiceNo')]: inv.invoiceNumber,
        [t('invoicesView.colExcelDate')]: formatDateTimeArabic(inv.createdAt),
        [t('invoicesView.colExcelCustomer')]: inv.customerName,
        [t('invoicesView.colExcelItemsCount')]: inv.items.length,
        [t('invoicesView.colExcelSubtotal')]: inv.subtotal,
        [t('invoicesView.colExcelDiscount')]: inv.discount,
        [t('invoicesView.colExcelTotal')]: inv.total,
        [t('invoicesView.colExcelPaid')]: inv.paidAmount,
        [t('invoicesView.colExcelRemaining')]: inv.remainingAmount,
        [t('invoicesView.colExcelStatus')]:
          inv.remainingAmount === 0
            ? t('invoicesView.statusPaid')
            : t('invoicesView.statusCredit'),
      }));
      exportToExcel(
        rows,
        t('invoicesView.sheetInvoices'),
        t('invoicesView.exportInvoicesFile'),
        dir === 'rtl'
      );
      onNotify?.(t('invoicesView.exportInvoicesSuccess'));
      onLogAction?.(
        'export',
        t('invoicesView.sheetInvoices'),
        t('invoicesView.logExportInvoices', { count: rows.length })
      );
    } else {
      const rows = filteredExpenses.map((exp) => ({
        [t('invoicesView.colExcelTitle')]: exp.title,
        [t('invoicesView.colExcelCategory')]: t(EXPENSE_LABEL_KEYS[exp.category]),
        [t('invoicesView.colExcelDate')]: formatDateTimeArabic(exp.date),
        [t('invoicesView.colExcelAmount')]: exp.amount,
        [t('invoicesView.colExcelNotes')]: exp.note || '',
      }));
      exportToExcel(
        rows,
        t('invoicesView.sheetExpenses'),
        t('invoicesView.exportExpensesFile'),
        dir === 'rtl'
      );
      onNotify?.(t('invoicesView.exportExpensesSuccess'));
      onLogAction?.(
        'export',
        t('invoicesView.sheetExpenses'),
        t('invoicesView.logExportExpenses', { count: rows.length })
      );
    }
  };

  const handleExpenseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanAmount = clampNonNegative(newExpense.amount);
    if (!newExpense.title.trim() || cleanAmount <= 0) {
      onNotify?.(t('invoicesView.errExpenseRequired'), 'error');
      return;
    }
    onAddExpense({ ...newExpense, amount: cleanAmount, date: new Date().toISOString() });
    setExpenseModalOpen(false);
    setNewExpense({
      title: '',
      category: 'other',
      amount: 0,
      date: new Date().toISOString(),
      accountCode: '5200',
      note: '',
    });
  };

  return (
    <div className="flex flex-col h-full space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{t('invoicesView.title')}</h1>
          <p className="text-xs text-slate-500">
            {t('invoicesView.subtitle')}
          </p>
        </div>

        <ActionBar
          items={[
            {
              key: 'export',
              visible: canExportAction,
              node: (
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  <Download className="w-4 h-4 text-emerald-600" />
                  <span>{t('invoicesView.exportExcel')}</span>
                </button>
              ),
            },
            {
              key: 'addExpense',
              visible: tab === 'expenses',
              node: (
                <button
                  type="button"
                  onClick={() => setExpenseModalOpen(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{t('invoicesView.addExpense')}</span>
                </button>
              ),
            },
          ]}
        />
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-xl border border-blue-100 p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs">
            <button
              type="button"
              onClick={() => {
                setTab('invoices');
                setPage(1);
                setSearch('');
              }}
              className={`px-3.5 py-1.5 font-bold rounded-md cursor-pointer ${
                tab === 'invoices'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t('invoicesView.tabInvoices', { count: formatNumber(invoices.length) })}
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('expenses');
                setPage(1);
                setSearch('');
              }}
              className={`px-3.5 py-1.5 font-bold rounded-md cursor-pointer ${
                tab === 'expenses'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t('invoicesView.tabExpenses', { count: formatNumber(expenses.length) })}
            </button>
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
              placeholder={
                tab === 'invoices'
                  ? t('invoicesView.searchInvoicesPlaceholder')
                  : t('invoicesView.searchExpensesPlaceholder')
              }
              className="w-full ps-9 pe-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
            />
          </div>

          {tab === 'invoices' ? (
            <div className="flex items-center gap-1 text-xs">
              {(
                [
                  { id: 'all', label: t('invoicesView.filterAll') },
                  { id: 'paid', label: t('invoicesView.filterPaid') },
                  { id: 'credit', label: t('invoicesView.filterCredit') },
                ] as const
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(s.id);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                    statusFilter === s.id
                      ? 'bg-blue-50 text-blue-700 border border-blue-200'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          ) : (
            <select
              value={expenseCategoryFilter}
              onChange={(e) => {
                setExpenseCategoryFilter(
                  e.target.value as 'all' | Expense['category']
                );
                setPage(1);
              }}
              className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg font-semibold text-slate-700"
            >
              <option value="all">{t('invoicesView.allCategories')}</option>
              <option value="rent">{t('invoicesView.catRent')}</option>
              <option value="utilities">{t('invoicesView.catUtilities')}</option>
              <option value="salaries">{t('invoicesView.catSalaries')}</option>
              <option value="transport">{t('invoicesView.catTransport')}</option>
              <option value="other">{t('invoicesView.catOther')}</option>
            </select>
          )}
        </div>

        {tab === 'expenses' && (
          <div className="text-xs font-bold text-slate-700 tabular-nums">
            {t('invoicesView.totalExpensesLabel')}{' '}
            <span className="text-rose-600 text-sm">
              {formatCurrency(totalExpenses, currency)}
            </span>
          </div>
        )}
      </div>

      {/* Main Table */}
      <div className="flex-1 min-h-0 bg-white rounded-xl border border-blue-100 flex flex-col overflow-hidden">
        <div className="flex-1 overflow-auto desktop-scroll">
          {tab === 'invoices' ? (
            <table className="w-full text-start border-collapse">
              <thead className="bg-[#F4F8FF] text-slate-600 text-xs font-bold sticky top-0 border-b border-blue-100">
                <tr>
                  <th className="py-2.5 px-4">
                    <button
                      type="button"
                      onClick={() => toggleInvSort('number')}
                      className="inline-flex items-center gap-1 cursor-pointer hover:text-blue-700"
                    >
                      <span>{t('invoicesView.colInvoiceNo')}</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-4">
                    <button
                      type="button"
                      onClick={() => toggleInvSort('date')}
                      className="inline-flex items-center gap-1 cursor-pointer hover:text-blue-700"
                    >
                      <span>{t('invoicesView.colDateTime')}</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-4">{t('invoicesView.colCustomer')}</th>
                  <th className="py-2.5 px-4 text-center">{t('invoicesView.colItems')}</th>
                  <th className="py-2.5 px-4">{t('invoicesView.colDiscount')}</th>
                  <th className="py-2.5 px-4">
                    <button
                      type="button"
                      onClick={() => toggleInvSort('total')}
                      className="inline-flex items-center gap-1 cursor-pointer hover:text-blue-700"
                    >
                      <span>{t('invoicesView.colTotal')}</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-4 text-center">{t('invoicesView.colStatus')}</th>
                  <th className="py-2.5 px-4 text-center">{t('invoicesView.colPreviewPrint')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {pagedInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-400">
                      {t('invoicesView.emptyInvoices')}
                    </td>
                  </tr>
                ) : (
                  pagedInvoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-blue-50/40">
                      <td className="py-2.5 px-4 font-bold text-blue-700 tabular-nums">
                        #{formatNumber(inv.invoiceNumber)}
                      </td>
                      <td className="py-2.5 px-4 text-slate-500 tabular-nums">
                        {formatDateTimeArabic(inv.createdAt)}
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-slate-900">
                        <div>{inv.customerName}</div>
                        {inv.projectName && (
                          <div className="text-[10px] font-normal text-blue-700">
                            {t('invoicesView.projectPrefix', { name: inv.projectName })}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-center tabular-nums text-slate-600">
                        {formatNumber(inv.items.length)}
                      </td>
                      <td className="py-2.5 px-4 tabular-nums text-rose-600">
                        {inv.discount > 0 ? formatCurrency(inv.discount, currency) : '—'}
                      </td>
                      <td className="py-2.5 px-4 font-extrabold text-slate-900 tabular-nums">
                        {formatCurrency(inv.total, currency)}
                      </td>
                      <td className="py-2.5 px-4 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md font-semibold text-[11px] ${
                            inv.remainingAmount === 0
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {inv.remainingAmount === 0
                            ? t('invoicesView.statusPaid')
                            : t('invoicesView.statusCredit')}
                        </span>
                      </td>
                      <td className="py-2.5 px-4">
                        <ActionBar
                          align="center"
                          wrap={false}
                          items={[
                            {
                              key: 'view',
                              node: (
                                <InteractiveIconButton
                                  onClick={() => onViewInvoice(inv)}
                                  title={t('invoicesView.viewPrintTitle')}
                                  className="w-8 h-8 rounded-lg text-blue-600 hover:bg-blue-100"
                                >
                                  <Eye className="w-4 h-4" />
                                </InteractiveIconButton>
                              ),
                            },
                            {
                              key: 'print',
                              visible: canPrintAction,
                              node: (
                                <InteractiveIconButton
                                  onClick={() => onViewInvoice(inv)}
                                  title={t('invoicesView.printTitle')}
                                  className="w-8 h-8 rounded-lg text-slate-600 hover:bg-slate-100"
                                >
                                  <Printer className="w-4 h-4" />
                                </InteractiveIconButton>
                              ),
                            },
                            {
                              key: 'whatsapp',
                              visible: canWhatsappAction,
                              node: (
                                <InteractiveIconButton
                                  onClick={() => setWaInvoice(inv)}
                                  title={t('invoicesView.whatsappTitle')}
                                  className="w-8 h-8 rounded-lg text-emerald-600 hover:bg-emerald-50"
                                >
                                  <MessageCircle className="w-4 h-4" />
                                </InteractiveIconButton>
                              ),
                            },
                            {
                              key: 'delivery',
                              visible: Boolean(onCreateDeliveryForInvoice),
                              node: (
                                <InteractiveIconButton
                                  onClick={() => onCreateDeliveryForInvoice?.(inv)}
                                  title={t('invoicesView.deliveryTitle')}
                                  className="w-8 h-8 rounded-lg text-teal-600 hover:bg-teal-50"
                                >
                                  <Truck className="w-4 h-4" />
                                </InteractiveIconButton>
                              ),
                            },
                            {
                              key: 'settle',
                              visible: inv.remainingAmount > 0,
                              node: (
                                <InteractiveIconButton
                                  onClick={() => onSettleInvoice(inv.id)}
                                  title={t('invoicesView.settleTitle')}
                                  rippleColor="bg-emerald-400/40"
                                  className="w-8 h-8 rounded-lg text-emerald-600 hover:bg-emerald-50"
                                >
                                  <CheckCircle2 className="w-4 h-4" />
                                </InteractiveIconButton>
                              ),
                            },
                          ]}
                        />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-start border-collapse">
              <thead className="bg-[#F4F8FF] text-slate-600 text-xs font-bold sticky top-0 border-b border-blue-100">
                <tr>
                  <th className="py-2.5 px-4">
                    <button
                      type="button"
                      onClick={() => toggleExpSort('title')}
                      className="inline-flex items-center gap-1 cursor-pointer hover:text-blue-700"
                    >
                      <span>{t('invoicesView.colExpenseTitle')}</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-4">{t('invoicesView.colCategory')}</th>
                  <th className="py-2.5 px-4">
                    <button
                      type="button"
                      onClick={() => toggleExpSort('date')}
                      className="inline-flex items-center gap-1 cursor-pointer hover:text-blue-700"
                    >
                      <span>{t('invoicesView.colDate')}</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-4">
                    <button
                      type="button"
                      onClick={() => toggleExpSort('amount')}
                      className="inline-flex items-center gap-1 cursor-pointer hover:text-blue-700"
                    >
                      <span>{t('invoicesView.colAmount')}</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-4">{t('invoicesView.colNotes')}</th>
                  {canDeleteAction && (
                    <th className="py-2.5 px-4 text-center">{t('invoicesView.colDelete')}</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {pagedExpenses.length === 0 ? (
                  <tr>
                    <td colSpan={canDeleteAction ? 6 : 5} className="py-10 text-center text-slate-400">
                      {t('invoicesView.emptyExpenses')}
                    </td>
                  </tr>
                ) : (
                  pagedExpenses.map((exp) => (
                    <tr key={exp.id} className="hover:bg-blue-50/40">
                      <td className="py-3 px-4 font-bold text-slate-900">{exp.title}</td>
                      <td className="py-3 px-4 text-slate-600">
                        {t(EXPENSE_LABEL_KEYS[exp.category])}
                      </td>
                      <td className="py-3 px-4 text-slate-500 tabular-nums">
                        {formatDateTimeArabic(exp.date)}
                      </td>
                      <td className="py-3 px-4 font-extrabold text-rose-600 tabular-nums">
                        {formatCurrency(exp.amount, currency)}
                      </td>
                      <td className="py-3 px-4 text-slate-500">{exp.note || '—'}</td>
                      {canDeleteAction && (
                        <td className="py-3 px-4 text-center">
                          <InteractiveIconButton
                            onClick={() => setDeleteExpenseTarget(exp)}
                            rippleColor="bg-rose-400/40"
                            className="w-8 h-8 rounded-lg text-rose-500 hover:bg-rose-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </InteractiveIconButton>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination Footer (Sliding Window) */}
        <div className="px-4 py-2.5 border-t border-slate-100 bg-[#F8FAFF] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <div className="flex items-center gap-3 tabular-nums">
            <span>
              {t('invoicesView.totalRecords')} <strong>{formatNumber(activeTotalCount)}</strong> ·{' '}
              {t('invoicesView.pageOf', {
                page: formatNumber(safePage),
                total: formatNumber(totalPages),
              })}
            </span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value) || 12);
                setPage(1);
              }}
              className="px-2 py-1 rounded border border-slate-200 bg-white text-slate-700 font-semibold"
            >
              {[12, 25, 50, 100].map((size) => (
                <option key={size} value={size}>
                  {t('invoicesView.perPage', { count: formatNumber(size) })}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
            >
              {dir === 'rtl' ? (
                <ChevronRight className="w-3.5 h-3.5" />
              ) : (
                <ChevronLeft className="w-3.5 h-3.5" />
              )}
              <span>{t('invoicesView.prev')}</span>
            </button>
            {activeMeta.pages.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPage(p)}
                className={`w-7 h-7 rounded-lg font-bold tabular-nums cursor-pointer ${
                  p === safePage
                    ? 'bg-blue-600 text-white'
                    : 'bg-white border border-slate-200 hover:bg-blue-50'
                }`}
              >
                {formatNumber(p)}
              </button>
            ))}
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>{t('invoicesView.next')}</span>
              {dir === 'rtl' ? (
                <ChevronLeft className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Add Expense Modal */}
      {expenseModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">{t('invoicesView.addExpenseTitle')}</h3>
              <InteractiveIconButton
                onClick={() => setExpenseModalOpen(false)}
                className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
              >
                <X className="w-4 h-4" />
              </InteractiveIconButton>
            </div>
            <form onSubmit={handleExpenseSubmit} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t('invoicesView.colExpenseTitle')}
                </label>
                <input
                  type="text"
                  required
                  value={newExpense.title}
                  onChange={(e) => setNewExpense({ ...newExpense, title: e.target.value })}
                  placeholder={t('invoicesView.expensePlaceholder')}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t('invoicesView.colCategory')}
                  </label>
                  <select
                    value={newExpense.category}
                    onChange={(e) =>
                      setNewExpense({
                        ...newExpense,
                        category: e.target.value as Expense['category'],
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="rent">{t('invoicesView.catRent')}</option>
                    <option value="utilities">{t('invoicesView.catUtilities')}</option>
                    <option value="salaries">{t('invoicesView.catSalariesShort')}</option>
                    <option value="transport">{t('invoicesView.catTransport')}</option>
                    <option value="other">{t('invoicesView.catOtherShort')}</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t('invoicesView.labelAmountCurrency', { currency })}
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="0.5"
                    required
                    value={newExpense.amount || ''}
                    onChange={(e) =>
                      setNewExpense({
                        ...newExpense,
                        amount: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t('invoicesView.labelCoaLink')}
                </label>
                <select
                  value={newExpense.accountCode || '5200'}
                  onChange={(e) =>
                    setNewExpense({ ...newExpense, accountCode: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  {expenseAccounts.map((acc) => (
                    <option key={acc.code} value={acc.code}>
                      {acc.code} — {acc.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t('invoicesView.colNotes')}
                </label>
                <input
                  type="text"
                  value={newExpense.note || ''}
                  onChange={(e) => setNewExpense({ ...newExpense, note: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setExpenseModalOpen(false)}
                  className="px-4 py-2 font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  {t('invoicesView.cancel')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                >
                  {t('invoicesView.saveExpense')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* WhatsApp Invoice Modal */}
      <WhatsAppSendModal
        open={Boolean(waInvoice)}
        title={
          waInvoice
            ? t('invoicesView.waInvoiceTitle', { number: formatNumber(waInvoice.invoiceNumber) })
            : t('invoicesView.waFallbackTitle')
        }
        initialPhone={
          waInvoice?.customerId
            ? customers.find((c) => c.id === waInvoice.customerId)?.phone || ''
            : ''
        }
        initialMessage={
          waInvoice
            ? buildInvoiceWhatsAppMessage(
                waInvoice,
                settings ||
                  ({
                    storeName: t('invoicesView.defaultStoreName'),
                    currency,
                  } as StoreSettings)
              )
            : ''
        }
        onClose={() => setWaInvoice(null)}
        onNotify={onNotify}
      />

      {/* Delete Expense Confirm Modal */}
      <ConfirmModal
        open={Boolean(deleteExpenseTarget)}
        title={t('invoicesView.deleteExpenseTitle')}
        message={
          deleteExpenseTarget
            ? t('invoicesView.deleteExpenseMsg', { title: deleteExpenseTarget.title })
            : ''
        }
        confirmLabel={t('invoicesView.confirmDelete')}
        onConfirm={() => {
          if (deleteExpenseTarget) {
            onDeleteExpense(deleteExpenseTarget.id);
            setDeleteExpenseTarget(null);
          }
        }}
        onCancel={() => setDeleteExpenseTarget(null)}
      />
    </div>
  );
};
