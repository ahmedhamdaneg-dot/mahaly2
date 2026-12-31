import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  FileSpreadsheet,
  FolderTree,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Scale,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  AccountDefinition,
  AccountGroup,
  JournalEntry,
  JournalSourceType,
  StoreState,
} from '../types/store';
import {
  ACCOUNT_GROUP_LABELS,
  computeTrialBalance,
  DEFAULT_CHART_OF_ACCOUNTS,
  JOURNAL_SOURCE_LABELS,
} from '../utils/accounting';
import { exportToCsv, exportToExcel } from '../utils/excel';
import {
  formatCurrency,
  formatDateTimeArabic,
  formatNumber,
} from '../utils/formatters';
import { roundMoney } from '../utils/rounding';
import { paginateSlice } from '../utils/searchIndex';

interface ManualLineDraft {
  accountCode: string;
  debit: string;
  credit: string;
  memo: string;
}

interface JournalTrialBalanceViewProps {
  store: StoreState;
  onRebuildMissingEntries: () => void;
  onSaveChartOfAccounts?: (accounts: AccountDefinition[]) => void;
  onAddManualJournalEntry?: (payload: {
    date: string;
    description: string;
    lines: Array<{
      accountCode: string;
      debit: number;
      credit: number;
      memo?: string;
    }>;
  }) => void;
  onNotify?: (msg: string, type?: 'success' | 'error') => void;
}

export const JournalTrialBalanceView: React.FC<
  JournalTrialBalanceViewProps
> = ({
  store,
  onRebuildMissingEntries,
  onSaveChartOfAccounts,
  onAddManualJournalEntry,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<'trial' | 'journal' | 'accounts'>('trial');
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | JournalSourceType>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  // Chart of accounts draft
  const effectiveAccounts = useMemo(
    () =>
      store.chartOfAccounts && store.chartOfAccounts.length > 0
        ? store.chartOfAccounts
        : DEFAULT_CHART_OF_ACCOUNTS,
    [store.chartOfAccounts]
  );
  const [draftAccounts, setDraftAccounts] = useState<AccountDefinition[]>(
    effectiveAccounts
  );
  useEffect(() => {
    setDraftAccounts(effectiveAccounts);
  }, [effectiveAccounts]);

  // New account modal
  const [newAccModalOpen, setNewAccModalOpen] = useState(false);
  const [newAccCode, setNewAccCode] = useState('');
  const [newAccName, setNewAccName] = useState('');
  const [newAccGroup, setNewAccGroup] = useState<AccountGroup>('expense');
  const [newAccExternalCode, setNewAccExternalCode] = useState('');

  // Manual journal entry modal
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [manualDate, setManualDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [manualDescription, setManualDescription] = useState('');
  const [manualLines, setManualLines] = useState<ManualLineDraft[]>([
    { accountCode: '5100', debit: '', credit: '', memo: '' },
    { accountCode: '1010', debit: '', credit: '', memo: '' },
  ]);

  const entries = useMemo(() => store.journalEntries || [], [store.journalEntries]);

  const accountByCode = useMemo(() => {
    const map = new Map<string, AccountDefinition>();
    effectiveAccounts.forEach((a) => map.set(a.code, a));
    return map;
  }, [effectiveAccounts]);

  const trialBalance = useMemo(
    () => computeTrialBalance(entries, effectiveAccounts),
    [entries, effectiveAccounts]
  );

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (sourceFilter !== 'all' && e.sourceType !== sourceFilter) return false;
      if (!q) return true;
      return (
        String(e.entryNumber).includes(q) ||
        e.description.toLowerCase().includes(q) ||
        e.createdBy.toLowerCase().includes(q) ||
        e.lines.some(
          (l) =>
            l.accountName.toLowerCase().includes(q) ||
            l.accountCode.toLowerCase().includes(q)
        )
      );
    });
  }, [entries, search, sourceFilter]);

  const pagedEntries = useMemo(
    () => paginateSlice(filteredEntries, page, pageSize),
    [filteredEntries, page, pageSize]
  );

  // Accountant Exports (Excel + CSV UTF-8 BOM)
  const todayStamp = new Date().toISOString().slice(0, 10);

  const buildTrialBalanceRows = () =>
    trialBalance.rows.map((r) => ({
      'كود الحساب': r.accountCode,
      'الكود الخارجي للمحاسب': accountByCode.get(r.accountCode)?.externalCode || '',
      'اسم الحساب': r.accountName,
      التصنيف: r.groupLabel,
      'حركة مدينة': r.debitTotal,
      'حركة دائنة': r.creditTotal,
      'رصيد مدين': r.netDebit,
      'رصيد دائن': r.netCredit,
    }));

  const buildJournalFlatRows = () => {
    const rows: Record<string, unknown>[] = [];
    filteredEntries.forEach((entry) => {
      entry.lines.forEach((line) => {
        const ext = accountByCode.get(line.accountCode)?.externalCode || '';
        rows.push({
          'رقم القيد': entry.entryNumber,
          التاريخ: entry.date.slice(0, 10),
          المصدر: JOURNAL_SOURCE_LABELS[entry.sourceType] || entry.sourceType,
          'البيان العام': entry.description,
          'كود الحساب': line.accountCode,
          'الكود الخارجي': ext,
          'اسم الحساب': line.accountName,
          مدين: line.debit,
          دائن: line.credit,
          'شرح السطر': line.memo || '',
          المسؤول: entry.createdBy,
        });
      });
    });
    return rows;
  };

  const buildInvoicesAccountingRows = () => {
    const custMap = new Map(store.customers.map((c) => [c.id, c]));
    return store.invoices.map((inv) => {
      const cust = inv.customerId ? custMap.get(inv.customerId) : undefined;
      return {
        'رقم الفاتورة': inv.invoiceNumber,
        التاريخ: inv.createdAt.slice(0, 10),
        العميل: inv.customerName,
        'الرقم الضريبي للعميل': inv.customerTaxNumber || cust?.taxNumber || '',
        'نوع الفاتورة': inv.invoiceTypeCode || (cust?.taxNumber ? 'B2B' : 'B2C'),
        'الصافي قبل الضريبة': roundMoney(inv.subtotal - inv.discount),
        الخصم: inv.discount,
        'نسبة الضريبة %': inv.taxRate || 0,
        'ضريبة القيمة المضافة': inv.taxAmount || 0,
        'الإجمالي النهائي': inv.total,
        المدفوع: inv.paidAmount,
        المتبقي: inv.remainingAmount,
        'طريقة السداد': inv.paymentMethod === 'cash' ? 'نقدي' : 'آجل',
        'UUID الفاتورة الإلكترونية': inv.eInvoiceUuid || '',
      };
    });
  };

  const buildChartAccountsRows = () =>
    draftAccounts.map((acc) => ({
      'كود الحساب': acc.code,
      'الكود الخارجي': acc.externalCode || '',
      'اسم الحساب': acc.name,
      التصنيف: ACCOUNT_GROUP_LABELS[acc.group],
      الطبيعة: acc.normalSide === 'debit' ? 'مدين' : 'دائن',
      الحالة: acc.active ? 'نشط' : 'موقوف',
    }));

  const runAccountantExport = (
    kind: 'trial' | 'journal' | 'invoices' | 'accounts',
    format: 'xlsx' | 'csv'
  ) => {
    setExportMenuOpen(false);
    if (kind === 'trial') {
      const rows = buildTrialBalanceRows();
      if (format === 'xlsx') {
        exportToExcel(rows, 'ميزان المراجعة', `trial-balance-${todayStamp}.xlsx`);
      } else {
        exportToCsv(rows, `trial-balance-${todayStamp}.csv`);
      }
      onNotify?.(`تم تصدير ميزان المراجعة بصيغة ${format.toUpperCase()}`);
    } else if (kind === 'journal') {
      const rows = buildJournalFlatRows();
      if (format === 'xlsx') {
        exportToExcel(rows, 'قيود اليومية', `journal-entries-${todayStamp}.xlsx`);
      } else {
        exportToCsv(rows, `journal-entries-${todayStamp}.csv`);
      }
      onNotify?.(`تم تصدير قيود اليومية المفصلة بصيغة ${format.toUpperCase()}`);
    } else if (kind === 'invoices') {
      const rows = buildInvoicesAccountingRows();
      if (format === 'xlsx') {
        exportToExcel(rows, 'فواتير للمحاسب', `invoices-accounting-${todayStamp}.xlsx`);
      } else {
        exportToCsv(rows, `invoices-accounting-${todayStamp}.csv`);
      }
      onNotify?.(`تم تصدير سجل الفواتير للمحاسب بصيغة ${format.toUpperCase()}`);
    } else {
      const rows = buildChartAccountsRows();
      if (format === 'xlsx') {
        exportToExcel(rows, 'شجرة الحسابات', `chart-of-accounts-${todayStamp}.xlsx`);
      } else {
        exportToCsv(rows, `chart-of-accounts-${todayStamp}.csv`);
      }
      onNotify?.(`تم تصدير شجرة الحسابات بصيغة ${format.toUpperCase()}`);
    }
  };

  // Manual journal calculations
  const manualTotals = useMemo(() => {
    const debit = roundMoney(
      manualLines.reduce((s, l) => s + Math.max(0, Number(l.debit) || 0), 0)
    );
    const credit = roundMoney(
      manualLines.reduce((s, l) => s + Math.max(0, Number(l.credit) || 0), 0)
    );
    const diff = roundMoney(Math.abs(debit - credit));
    return {
      debit,
      credit,
      diff,
      isBalanced: debit > 0 && diff < 0.01,
    };
  }, [manualLines]);

  const handleSaveChartChanges = () => {
    if (!onSaveChartOfAccounts) return;
    onSaveChartOfAccounts(draftAccounts);
    onNotify?.('تم حفظ تعديلات شجرة الحسابات بنجاح', 'success');
  };

  const handleRestoreDefaultAccounts = () => {
    const existingCodes = new Set(draftAccounts.map((a) => a.code));
    const merged = [
      ...draftAccounts,
      ...DEFAULT_CHART_OF_ACCOUNTS.filter((d) => !existingCodes.has(d.code)),
    ];
    setDraftAccounts(merged);
    onSaveChartOfAccounts?.(merged);
    onNotify?.('تمت استعادة الحسابات الأساسية الناقصة', 'success');
  };

  const handleCreateNewAccount = (e: React.FormEvent) => {
    e.preventDefault();
    const code = newAccCode.trim();
    const name = newAccName.trim();
    if (!code || !name) {
      onNotify?.('يرجى إدخال كود واسم الحساب', 'error');
      return;
    }
    if (draftAccounts.some((a) => a.code === code)) {
      onNotify?.(`الكود ${code} موجود بالفعل في شجرة الحسابات`, 'error');
      return;
    }
    const normalSide: 'debit' | 'credit' =
      newAccGroup === 'asset' || newAccGroup === 'expense' ? 'debit' : 'credit';
    const nextAcc: AccountDefinition = {
      code,
      name,
      group: newAccGroup,
      normalSide,
      externalCode: newAccExternalCode.trim() || undefined,
      isSystem: false,
      active: true,
    };
    const nextList = [...draftAccounts, nextAcc].sort((a, b) =>
      a.code.localeCompare(b.code)
    );
    setDraftAccounts(nextList);
    onSaveChartOfAccounts?.(nextList);
    setNewAccCode('');
    setNewAccName('');
    setNewAccExternalCode('');
    setNewAccModalOpen(false);
    onNotify?.(`تمت إضافة الحساب (${code} — ${name})`, 'success');
  };

  const handleSubmitManualEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddManualJournalEntry) return;
    const cleanLines = manualLines
      .map((l) => ({
        accountCode: l.accountCode,
        debit: roundMoney(Math.max(0, Number(l.debit) || 0)),
        credit: roundMoney(Math.max(0, Number(l.credit) || 0)),
        memo: l.memo.trim() || undefined,
      }))
      .filter((l) => l.debit > 0 || l.credit > 0);
    if (cleanLines.length < 2) {
      onNotify?.('يجب إدخال طرفين (مدين ودائن) بمبالغ أكبر من صفر', 'error');
      return;
    }
    if (!manualTotals.isBalanced) {
      onNotify?.(
        `القيد غير متوازن (الفرق ${formatCurrency(
          manualTotals.diff,
          store.settings.currency
        )})`,
        'error'
      );
      return;
    }
    onAddManualJournalEntry({
      date: new Date(`${manualDate}T12:00:00`).toISOString(),
      description: manualDescription.trim() || 'قيد يومية يدوي',
      lines: cleanLines,
    });
    setManualDescription('');
    setManualLines([
      { accountCode: '5100', debit: '', credit: '', memo: '' },
      { accountCode: '1010', debit: '', credit: '', memo: '' },
    ]);
    setManualModalOpen(false);
  };

  const activeAccountOptions = useMemo(
    () => draftAccounts.filter((a) => a.active),
    [draftAccounts]
  );

  return (
    <div className="h-full flex flex-col gap-4 overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            دفتر اليومية وميزان المراجعة والتكامل المحاسبي
          </h1>
          <p className="text-xs text-slate-500">
            قيود مزدوجة لحظية، شجرة حسابات قابلة للتعديل، قيود يدوية وتصدير جاهز للمحاسب (Excel / CSV)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs relative">
          {onAddManualJournalEntry && (
            <button
              type="button"
              onClick={() => setManualModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+ قيد يومية يدوي</span>
            </button>
          )}

          <button
            type="button"
            onClick={onRebuildMissingEntries}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-blue-50 text-slate-700 font-bold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-blue-600" />
            <span>تحديث وتوليد القيود</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setExportMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              <span>تصدير للمحاسب (Excel / CSV)</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>

            {exportMenuOpen && (
              <div className="absolute left-0 top-full mt-1.5 w-72 bg-white border border-slate-200 rounded-2xl shadow-xl p-2 z-30 space-y-1 text-xs">
                <div className="px-2.5 py-1 text-[11px] font-bold text-slate-400">
                  اختر التقرير وصيغة التصدير المتوافقة مع برامج المحاسبة
                </div>
                {(
                  [
                    { id: 'journal', label: 'قيود اليومية المفصلة (أسطر)' },
                    { id: 'trial', label: 'ميزان المراجعة بالأرصدة' },
                    { id: 'invoices', label: 'سجل الفواتير والضرائب' },
                    { id: 'accounts', label: 'شجرة الحسابات والأكواد' },
                  ] as const
                ).map((rep) => (
                  <div
                    key={rep.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl hover:bg-slate-50"
                  >
                    <span className="font-bold text-slate-800">{rep.label}</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => runAccountantExport(rep.id, 'xlsx')}
                        className="px-2 py-1 rounded-md bg-emerald-600 text-white font-bold text-[10px] hover:bg-emerald-700 cursor-pointer"
                      >
                        Excel
                      </button>
                      <button
                        type="button"
                        onClick={() => runAccountantExport(rep.id, 'csv')}
                        className="px-2 py-1 rounded-md bg-blue-600 text-white font-bold text-[10px] hover:bg-blue-700 cursor-pointer"
                      >
                        CSV
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Equilibrium Banner */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-3 shrink-0 text-xs">
        <div className="bg-white rounded-xl border border-blue-100 p-3.5">
          <div className="text-slate-500">إجمالي الحركات المدينة</div>
          <div className="text-lg font-extrabold text-slate-900 tabular-nums mt-1">
            {formatCurrency(trialBalance.totalDebit, store.settings.currency)}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-blue-100 p-3.5">
          <div className="text-slate-500">إجمالي الحركات الدائنة</div>
          <div className="text-lg font-extrabold text-slate-900 tabular-nums mt-1">
            {formatCurrency(trialBalance.totalCredit, store.settings.currency)}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-blue-100 p-3.5">
          <div className="text-slate-500">عدد قيود اليومية</div>
          <div className="text-lg font-extrabold text-blue-700 tabular-nums mt-1">
            {formatNumber(trialBalance.entryCount)} قيد
          </div>
        </div>
        <div
          className={`rounded-xl border p-3.5 flex items-center justify-between ${
            trialBalance.isBalanced
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <div>
            <div className="font-bold">حالة ميزان المراجعة</div>
            <div className="text-sm font-extrabold mt-0.5 tabular-nums">
              {trialBalance.isBalanced
                ? 'متوازن ١٠٠٪ (المدين = الدائن)'
                : `فرق بمقدار ${formatCurrency(
                    trialBalance.difference,
                    store.settings.currency
                  )}`}
            </div>
          </div>
          {trialBalance.isBalanced ? (
            <CheckCircle2 className="w-7 h-7 text-emerald-600 shrink-0" />
          ) : (
            <AlertTriangle className="w-7 h-7 text-rose-600 shrink-0" />
          )}
        </div>
      </div>

      {/* Sub Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2 shrink-0 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('trial')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-bold whitespace-nowrap cursor-pointer ${
              subTab === 'trial'
                ? 'bg-blue-600 text-white'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-blue-50'
            }`}
          >
            <Scale className="w-4 h-4" />
            <span>ميزان المراجعة بالأرصدة والحركات</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('journal')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-bold whitespace-nowrap cursor-pointer ${
              subTab === 'journal'
                ? 'bg-blue-600 text-white'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-blue-50'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>سجل القيود اليومية ({formatNumber(entries.length)})</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('accounts')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-bold whitespace-nowrap cursor-pointer ${
              subTab === 'accounts'
                ? 'bg-blue-600 text-white'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-blue-50'
            }`}
          >
            <FolderTree className="w-4 h-4" />
            <span>شجرة الحسابات ({formatNumber(draftAccounts.length)})</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              runAccountantExport(
                subTab === 'accounts'
                  ? 'accounts'
                  : subTab === 'journal'
                  ? 'journal'
                  : 'trial',
                'csv'
              )
            }
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 font-bold text-slate-700 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-blue-600" />
            <span>CSV سريع</span>
          </button>
          <button
            type="button"
            onClick={() =>
              runAccountantExport(
                subTab === 'accounts'
                  ? 'accounts'
                  : subTab === 'journal'
                  ? 'journal'
                  : 'trial',
                'xlsx'
              )
            }
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 font-bold text-slate-700 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            <span>Excel سريع</span>
          </button>
        </div>
      </div>

      {/* View 1: Trial Balance */}
      {subTab === 'trial' && (
        <div className="flex-1 min-h-0 bg-white rounded-xl border border-blue-100 overflow-auto desktop-scroll">
          <table className="w-full text-right text-xs border-collapse">
            <thead className="sticky top-0 bg-[#F4F8FF] text-slate-700 font-bold border-b border-blue-100">
              <tr>
                <th className="py-3 px-4">كود الحساب</th>
                <th className="py-3 px-4">كود المحاسب</th>
                <th className="py-3 px-4">اسم الحساب</th>
                <th className="py-3 px-4">التصنيف</th>
                <th className="py-3 px-4 text-left">مجاميع مدين</th>
                <th className="py-3 px-4 text-left">مجاميع دائن</th>
                <th className="py-3 px-4 text-left">رصيد مدين</th>
                <th className="py-3 px-4 text-left">رصيد دائن</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {trialBalance.rows.map((row) => {
                const ext = accountByCode.get(row.accountCode)?.externalCode;
                return (
                  <tr key={row.accountCode} className="hover:bg-blue-50/40">
                    <td className="py-3 px-4 font-mono font-bold text-blue-700 tabular-nums">
                      {row.accountCode}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-500">
                      {ext || '—'}
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-900">
                      {row.accountName}
                    </td>
                    <td className="py-3 px-4 text-slate-500">{row.groupLabel}</td>
                    <td className="py-3 px-4 text-left tabular-nums text-slate-800">
                      {formatCurrency(row.debitTotal, store.settings.currency)}
                    </td>
                    <td className="py-3 px-4 text-left tabular-nums text-slate-800">
                      {formatCurrency(row.creditTotal, store.settings.currency)}
                    </td>
                    <td className="py-3 px-4 text-left tabular-nums font-bold text-emerald-700">
                      {row.netDebit > 0
                        ? formatCurrency(row.netDebit, store.settings.currency)
                        : '—'}
                    </td>
                    <td className="py-3 px-4 text-left tabular-nums font-bold text-blue-800">
                      {row.netCredit > 0
                        ? formatCurrency(row.netCredit, store.settings.currency)
                        : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="bg-slate-900 text-white font-extrabold">
              <tr>
                <td colSpan={4} className="py-3 px-4">
                  الإجمالي العام لميزان المراجعة
                </td>
                <td className="py-3 px-4 text-left tabular-nums">
                  {formatCurrency(trialBalance.totalDebit, store.settings.currency)}
                </td>
                <td className="py-3 px-4 text-left tabular-nums">
                  {formatCurrency(trialBalance.totalCredit, store.settings.currency)}
                </td>
                <td className="py-3 px-4 text-left tabular-nums text-emerald-300">
                  {formatCurrency(
                    trialBalance.totalNetDebit,
                    store.settings.currency
                  )}
                </td>
                <td className="py-3 px-4 text-left tabular-nums text-sky-300">
                  {formatCurrency(
                    trialBalance.totalNetCredit,
                    store.settings.currency
                  )}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {/* View 2: Journal Entries */}
      {subTab === 'journal' && (
        <div className="flex-1 min-h-0 flex flex-col gap-3">
          <div className="bg-white rounded-xl border border-blue-100 p-3 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative min-w-[220px] flex-1 max-w-xs">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="بحث برقم القيد أو البيان أو كود/اسم الحساب..."
                  className="w-full pr-9 pl-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              <select
                value={sourceFilter}
                onChange={(e) => {
                  setSourceFilter(e.target.value as 'all' | JournalSourceType);
                  setPage(1);
                }}
                className="px-3 py-2 border border-slate-200 rounded-lg font-semibold text-slate-700"
              >
                <option value="all">كل أنواع القيود</option>
                {(Object.keys(JOURNAL_SOURCE_LABELS) as JournalSourceType[]).map(
                  (st) => (
                    <option key={st} value={st}>
                      {JOURNAL_SOURCE_LABELS[st]}
                    </option>
                  )
                )}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-slate-500">صفوف:</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="px-2 py-1.5 border border-slate-200 rounded-lg font-bold"
              >
                {[10, 25, 50, 100].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex-1 min-h-0 bg-white rounded-xl border border-blue-100 overflow-auto desktop-scroll">
            <table className="w-full text-right text-xs border-collapse">
              <thead className="sticky top-0 bg-[#F4F8FF] text-slate-700 font-bold border-b border-blue-100">
                <tr>
                  <th className="py-3 px-4"># القيد</th>
                  <th className="py-3 px-4">التاريخ</th>
                  <th className="py-3 px-4">المصدر</th>
                  <th className="py-3 px-4">البيان المحاسبي</th>
                  <th className="py-3 px-4 text-left">إجمالي مدين</th>
                  <th className="py-3 px-4 text-left">إجمالي دائن</th>
                  <th className="py-3 px-4 text-center">الأطراف</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagedEntries.rows.map((entry: JournalEntry) => {
                  const isOpen = expandedId === entry.id;
                  return (
                    <React.Fragment key={entry.id}>
                      <tr className="hover:bg-blue-50/40">
                        <td className="py-2.5 px-4 font-mono font-bold text-blue-700 tabular-nums">
                          #{formatNumber(entry.entryNumber)}
                        </td>
                        <td className="py-2.5 px-4 text-slate-500 whitespace-nowrap tabular-nums">
                          {formatDateTimeArabic(entry.date)}
                        </td>
                        <td className="py-2.5 px-4">
                          <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-800 font-bold text-[11px] whitespace-nowrap">
                            {JOURNAL_SOURCE_LABELS[entry.sourceType] ||
                              entry.sourceType}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 font-semibold text-slate-900">
                          {entry.description}
                        </td>
                        <td className="py-2.5 px-4 text-left font-bold tabular-nums text-emerald-700">
                          {formatCurrency(
                            entry.totalDebit,
                            store.settings.currency
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-left font-bold tabular-nums text-blue-800">
                          {formatCurrency(
                            entry.totalCredit,
                            store.settings.currency
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedId(isOpen ? null : entry.id)
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-100 text-slate-700 font-bold cursor-pointer"
                          >
                            <span>{entry.lines.length} أسطر</span>
                            {isOpen ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className="bg-slate-50/80">
                          <td colSpan={7} className="px-6 py-3">
                            <div className="border border-slate-200 rounded-xl bg-white overflow-hidden">
                              <table className="w-full text-right text-[11px]">
                                <thead className="bg-slate-100 text-slate-600 font-bold">
                                  <tr>
                                    <th className="py-1.5 px-3">الحساب</th>
                                    <th className="py-1.5 px-3">الشرح</th>
                                    <th className="py-1.5 px-3 text-left">مدين</th>
                                    <th className="py-1.5 px-3 text-left">دائن</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {entry.lines.map((line, i) => (
                                    <tr key={i}>
                                      <td className="py-1.5 px-3 font-bold text-slate-800">
                                        {line.accountCode} — {line.accountName}
                                      </td>
                                      <td className="py-1.5 px-3 text-slate-500">
                                        {line.memo || '—'}
                                      </td>
                                      <td className="py-1.5 px-3 text-left font-bold tabular-nums text-emerald-700">
                                        {line.debit > 0
                                          ? formatCurrency(
                                              line.debit,
                                              store.settings.currency
                                            )
                                          : '—'}
                                      </td>
                                      <td className="py-1.5 px-3 text-left font-bold tabular-nums text-blue-800">
                                        {line.credit > 0
                                          ? formatCurrency(
                                              line.credit,
                                              store.settings.currency
                                            )
                                          : '—'}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          {pagedEntries.meta.totalPages > 1 && (
            <div className="flex items-center justify-between bg-white rounded-xl border border-blue-100 px-4 py-2 text-xs shrink-0">
              <div className="text-slate-500 tabular-nums">
                عرض {formatNumber(pagedEntries.meta.startIndex + 1)}–
                {formatNumber(pagedEntries.meta.endIndex)} من{' '}
                {formatNumber(pagedEntries.meta.totalItems)}
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={pagedEntries.meta.currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                {pagedEntries.meta.pages.map((pg) => (
                  <button
                    key={pg}
                    type="button"
                    onClick={() => setPage(pg)}
                    className={`px-2.5 py-1 rounded-lg font-bold tabular-nums cursor-pointer ${
                      pg === pagedEntries.meta.currentPage
                        ? 'bg-blue-600 text-white'
                        : 'border border-slate-200 text-slate-700 hover:bg-blue-50'
                    }`}
                  >
                    {formatNumber(pg)}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={
                    pagedEntries.meta.currentPage >= pagedEntries.meta.totalPages
                  }
                  onClick={() =>
                    setPage((p) =>
                      Math.min(pagedEntries.meta.totalPages, p + 1)
                    )
                  }
                  className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* View 3: Editable Chart of Accounts */}
      {subTab === 'accounts' && (
        <div className="flex-1 min-h-0 flex flex-col gap-3">
          <div className="bg-white rounded-xl border border-blue-100 p-3 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
            <div className="text-slate-600">
              عدّل أسماء الحسابات أو اربطها بأكواد برنامج المحاسب الخارجي (مثل قيود / دفترة / SAP)، أو أضف حسابات فرعية جديدة للمصروفات والإيرادات.
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleRestoreDefaultAccounts}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 font-bold text-slate-700 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>استعادة الأساسية</span>
              </button>
              <button
                type="button"
                onClick={() => setNewAccModalOpen(true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ حساب جديد</span>
              </button>
              {onSaveChartOfAccounts && (
                <button
                  type="button"
                  onClick={handleSaveChartChanges}
                  className="inline-flex items-center gap-1 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>حفظ شجرة الحسابات</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 min-h-0 bg-white rounded-xl border border-blue-100 overflow-auto desktop-scroll">
            <table className="w-full text-right text-xs border-collapse">
              <thead className="sticky top-0 bg-[#F4F8FF] text-slate-700 font-bold border-b border-blue-100">
                <tr>
                  <th className="py-3 px-4">كود الحساب</th>
                  <th className="py-3 px-4">اسم الحساب</th>
                  <th className="py-3 px-4">التصنيف</th>
                  <th className="py-3 px-4">الطبيعة</th>
                  <th className="py-3 px-4">الكود الخارجي (ERP)</th>
                  <th className="py-3 px-4 text-center">الحالة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {draftAccounts.map((acc) => (
                  <tr key={acc.code} className="hover:bg-blue-50/30">
                    <td className="py-2.5 px-4 font-mono font-bold text-blue-700">
                      {acc.code}
                    </td>
                    <td className="py-2.5 px-4">
                      <input
                        type="text"
                        value={acc.name}
                        onChange={(e) =>
                          setDraftAccounts((prev) =>
                            prev.map((row) =>
                              row.code === acc.code
                                ? { ...row, name: e.target.value }
                                : row
                            )
                          )
                        }
                        className="w-full min-w-[200px] px-2.5 py-1.5 border border-slate-200 rounded-lg font-bold text-slate-900 bg-white focus:border-blue-500 focus:outline-none"
                      />
                    </td>
                    <td className="py-2.5 px-4">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-bold text-[11px]">
                        {ACCOUNT_GROUP_LABELS[acc.group]}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 font-semibold">
                      {acc.normalSide === 'debit' ? 'مدين' : 'دائن'}
                    </td>
                    <td className="py-2.5 px-4">
                      <input
                        type="text"
                        dir="ltr"
                        value={acc.externalCode || ''}
                        onChange={(e) =>
                          setDraftAccounts((prev) =>
                            prev.map((row) =>
                              row.code === acc.code
                                ? {
                                    ...row,
                                    externalCode: e.target.value || undefined,
                                  }
                                : row
                            )
                          )
                        }
                        placeholder="مثال: 110101"
                        className="w-32 px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono text-xs bg-white focus:border-blue-500 focus:outline-none"
                      />
                    </td>
                    <td className="py-2.5 px-4 text-center">
                      <button
                        type="button"
                        disabled={acc.isSystem}
                        onClick={() =>
                          setDraftAccounts((prev) =>
                            prev.map((row) =>
                              row.code === acc.code
                                ? { ...row, active: !row.active }
                                : row
                            )
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-70 ${
                          acc.active
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {acc.isSystem ? 'أساسي نشط' : acc.active ? 'نشط' : 'موقوف'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* New Account Modal */}
      {newAccModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                إضافة حساب جديد إلى شجرة الحسابات
              </h3>
              <button
                type="button"
                onClick={() => setNewAccModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateNewAccount} className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    كود الحساب
                  </label>
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={newAccCode}
                    onChange={(e) => setNewAccCode(e.target.value)}
                    placeholder="مثال: 5150"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    الكود الخارجي (اختياري)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={newAccExternalCode}
                    onChange={(e) => setNewAccExternalCode(e.target.value)}
                    placeholder="ERP Code"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  اسم الحساب
                </label>
                <input
                  type="text"
                  required
                  value={newAccName}
                  onChange={(e) => setNewAccName(e.target.value)}
                  placeholder="مثال: مصروفات شحن وتوصيل، عهدة موظف..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  التصنيف المحاسبي
                </label>
                <select
                  value={newAccGroup}
                  onChange={(e) => setNewAccGroup(e.target.value as AccountGroup)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  {(Object.keys(ACCOUNT_GROUP_LABELS) as AccountGroup[]).map(
                    (grp) => (
                      <option key={grp} value={grp}>
                        {ACCOUNT_GROUP_LABELS[grp]}
                      </option>
                    )
                  )}
                </select>
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setNewAccModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-blue-600 text-white font-bold hover:bg-blue-700 cursor-pointer"
                >
                  إضافة وحفظ
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manual Journal Entry Modal */}
      {manualModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-2xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                إنشاء قيد يومية يدوي متوازن (مدين = دائن)
              </h3>
              <button
                type="button"
                onClick={() => setManualModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSubmitManualEntry}
              className="p-5 space-y-4 text-xs overflow-y-auto desktop-scroll"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    تاريخ القيد
                  </label>
                  <input
                    type="date"
                    required
                    value={manualDate}
                    onChange={(e) => setManualDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">
                    البيان المحاسبي العام
                  </label>
                  <input
                    type="text"
                    required
                    value={manualDescription}
                    onChange={(e) => setManualDescription(e.target.value)}
                    placeholder="مثال: تسوية عهدة، قيد إقفال، إثبات مصروف مستحق..."
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-right border-collapse">
                  <thead className="bg-slate-50 text-slate-600 font-bold">
                    <tr>
                      <th className="py-2 px-3">الحساب</th>
                      <th className="py-2 px-3 w-28">مدين</th>
                      <th className="py-2 px-3 w-28">دائن</th>
                      <th className="py-2 px-3">شرح السطر</th>
                      <th className="py-2 px-2 w-10 text-center">حذف</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {manualLines.map((line, idx) => (
                      <tr key={idx}>
                        <td className="py-2 px-2">
                          <select
                            value={line.accountCode}
                            onChange={(e) =>
                              setManualLines((prev) =>
                                prev.map((row, i) =>
                                  i === idx
                                    ? { ...row, accountCode: e.target.value }
                                    : row
                                )
                              )
                            }
                            className="w-full px-2 py-1.5 border border-slate-200 rounded-lg bg-white"
                          >
                            {activeAccountOptions.map((acc) => (
                              <option key={acc.code} value={acc.code}>
                                {acc.code} — {acc.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={line.debit}
                            onChange={(e) =>
                              setManualLines((prev) =>
                                prev.map((row, i) =>
                                  i === idx
                                    ? {
                                        ...row,
                                        debit: e.target.value,
                                        credit:
                                          Number(e.target.value) > 0
                                            ? ''
                                            : row.credit,
                                      }
                                    : row
                                )
                              )
                            }
                            placeholder="0.00"
                            className="w-full px-2 py-1.5 border border-slate-200 rounded-lg font-bold text-emerald-700 tabular-nums"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={line.credit}
                            onChange={(e) =>
                              setManualLines((prev) =>
                                prev.map((row, i) =>
                                  i === idx
                                    ? {
                                        ...row,
                                        credit: e.target.value,
                                        debit:
                                          Number(e.target.value) > 0
                                            ? ''
                                            : row.debit,
                                      }
                                    : row
                                )
                              )
                            }
                            placeholder="0.00"
                            className="w-full px-2 py-1.5 border border-slate-200 rounded-lg font-bold text-blue-700 tabular-nums"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="text"
                            value={line.memo}
                            onChange={(e) =>
                              setManualLines((prev) =>
                                prev.map((row, i) =>
                                  i === idx
                                    ? { ...row, memo: e.target.value }
                                    : row
                                )
                              )
                            }
                            placeholder="اختياري"
                            className="w-full px-2 py-1.5 border border-slate-200 rounded-lg"
                          />
                        </td>
                        <td className="py-2 px-2 text-center">
                          <button
                            type="button"
                            disabled={manualLines.length <= 2}
                            onClick={() =>
                              setManualLines((prev) =>
                                prev.filter((_, i) => i !== idx)
                              )
                            }
                            className="p-1 text-rose-500 hover:bg-rose-50 rounded disabled:opacity-30 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setManualLines((prev) => [
                      ...prev,
                      { accountCode: '5100', debit: '', credit: '', memo: '' },
                    ])
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 text-blue-700 font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة سطر</span>
                </button>

                <div
                  className={`px-3 py-1.5 rounded-lg font-bold tabular-nums ${
                    manualTotals.isBalanced
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                  }`}
                >
                  مدين: {formatCurrency(manualTotals.debit, store.settings.currency)} ·
                  دائن: {formatCurrency(manualTotals.credit, store.settings.currency)} ·
                  {manualTotals.isBalanced
                    ? ' متوازن'
                    : ` الفرق: ${formatCurrency(
                        manualTotals.diff,
                        store.settings.currency
                      )}`}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setManualModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={!manualTotals.isBalanced}
                  className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white font-bold cursor-pointer"
                >
                  اعتماد وترحيل القيد
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
