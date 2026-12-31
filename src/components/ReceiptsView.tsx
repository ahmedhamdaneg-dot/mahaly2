import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  MessageCircle,
  Plus,
  Printer,
  Receipt,
  Search,
  Trash2,
  Usb,
  X,
} from 'lucide-react';
import {
  AuditLogEntry,
  Customer,
  CustomerProject,
  Invoice,
  InvoicePaperSize,
  ReceiptAllocation,
  ReceiptVoucher,
  StoreSettings,
} from '../types/store';
import {
  buildEscPosReceiptBytes,
  downloadEscPosBinary,
  isWebSerialSupported,
  printViaWebSerial,
} from '../utils/escpos';
import { exportToExcel } from '../utils/excel';
import {
  formatCurrency,
  formatDateArabic,
  formatDateTimeArabic,
  formatNumber,
} from '../utils/formatters';
import { buildReceiptWhatsAppMessage } from '../utils/whatsapp';
import { ConfirmModal } from './ConfirmModal';
import { InteractiveIconButton } from './InteractiveIconButton';
import { WhatsAppSendModal } from './WhatsAppSendModal';
import { useUnsavedChangesGuard } from '../utils/navigationGuard';
import { useI18n } from '../i18n';

interface ReceiptsViewProps {
  customers: Customer[];
  invoices: Invoice[];
  receipts: ReceiptVoucher[];
  customerProjects?: CustomerProject[];
  nextReceiptNumber: number;
  settings: StoreSettings;
  onCreateReceipt: (payload: {
    customerId: string;
    amount: number;
    date: string;
    method: ReceiptVoucher['method'];
    allocations: ReceiptAllocation[];
    unallocatedToOpening: number;
    projectId?: string;
    projectName?: string;
    note: string;
  }) => void;
  onDeleteReceipt: (id: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  onLogAction: (
    action: AuditLogEntry['action'],
    entity: string,
    details: string
  ) => void;
}

const METHOD_LABEL_KEYS: Record<ReceiptVoucher['method'], string> = {
  cash: 'receipts.methodCash',
  transfer: 'receipts.methodTransfer',
  cheque: 'receipts.methodCheque',
};

const PAGE_SIZE = 8;

export const ReceiptsView: React.FC<ReceiptsViewProps> = ({
  customers,
  invoices,
  receipts,
  customerProjects = [],
  nextReceiptNumber,
  settings,
  onCreateReceipt,
  onDeleteReceipt,
  onNotify,
  onLogAction,
}) => {
  const { t, dir } = useI18n();
  const currency = settings.currency;
  const methodLabel = (m: ReceiptVoucher['method']) => t(METHOD_LABEL_KEYS[m]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [amountInput, setAmountInput] = useState<string>('');
  const [method, setMethod] = useState<ReceiptVoucher['method']>('cash');
  const [dateInput, setDateInput] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [note, setNote] = useState('');

  useUnsavedChangesGuard(
    (Boolean(amountInput.trim()) && Number(amountInput) > 0) ||
      Boolean(note.trim())
  );

  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState<'all' | ReceiptVoucher['method']>('all');
  const [sortField, setSortField] = useState<'number' | 'date' | 'amount'>('number');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const [previewReceipt, setPreviewReceipt] = useState<ReceiptVoucher | null>(null);
  const [whatsappTarget, setWhatsappTarget] = useState<ReceiptVoucher | null>(null);
  const [paperSize, setPaperSize] = useState<InvoicePaperSize>(
    settings.printerPaperDefault || 'a4'
  );
  const [printingThermal, setPrintingThermal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ReceiptVoucher | null>(null);

  const receivableCustomers = useMemo(
    () =>
      customers
        .filter((c) => c.type !== 'supplier')
        .sort((a, b) => b.balance - a.balance),
    [customers]
  );

  const selectedCustomer = useMemo(
    () => receivableCustomers.find((c) => c.id === selectedCustomerId) || null,
    [receivableCustomers, selectedCustomerId]
  );

  const customerActiveProjects = useMemo(
    () =>
      selectedCustomerId
        ? customerProjects.filter((p) => p.customerId === selectedCustomerId)
        : [],
    [customerProjects, selectedCustomerId]
  );

  // Open credit invoices sorted oldest-first (FIFO)
  const openCreditInvoices = useMemo(() => {
    if (!selectedCustomerId) return [];
    return invoices
      .filter(
        (inv) => inv.customerId === selectedCustomerId && inv.remainingAmount > 0
      )
      .sort(
        (a, b) =>
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );
  }, [invoices, selectedCustomerId]);

  const numericAmount = Math.max(0, Number(amountInput) || 0);

  // Live FIFO distribution preview
  const distributionPreview = useMemo(() => {
    let remainingToDistribute = numericAmount;
    const allocations: ReceiptAllocation[] = openCreditInvoices.map((inv) => {
      const alloc = Math.min(inv.remainingAmount, remainingToDistribute);
      remainingToDistribute = Math.max(0, remainingToDistribute - alloc);
      return {
        invoiceId: inv.id,
        invoiceNumber: inv.invoiceNumber,
        allocatedAmount: alloc,
        invoiceTotal: inv.total,
        remainingAfter: Math.max(0, inv.remainingAmount - alloc),
      };
    });
    const usedOnInvoices = allocations.reduce((s, a) => s + a.allocatedAmount, 0);
    const unallocatedToOpening = Math.max(0, numericAmount - usedOnInvoices);
    return {
      allocations: allocations.filter((a) => a.allocatedAmount > 0),
      fullPreviewRows: allocations,
      unallocatedToOpening,
    };
  }, [openCreditInvoices, numericAmount]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) {
      onNotify(t('receipts.errSelectCustomer'), 'error');
      return;
    }
    if (numericAmount <= 0) {
      onNotify(t('receipts.errAmountPositive'), 'error');
      return;
    }
    if (selectedCustomer.balance > 0 && numericAmount > selectedCustomer.balance) {
      onNotify(t('receipts.errExceedsDebt'), 'error');
      return;
    }

    const linkedProject = selectedProjectId
      ? customerActiveProjects.find((p) => p.id === selectedProjectId)
      : undefined;

    onCreateReceipt({
      customerId: selectedCustomer.id,
      amount: numericAmount,
      date: new Date(`${dateInput}T12:00:00`).toISOString(),
      method,
      allocations: distributionPreview.allocations,
      unallocatedToOpening: distributionPreview.unallocatedToOpening,
      projectId: linkedProject?.id,
      projectName: linkedProject?.name,
      note:
        note.trim() ||
        t('receipts.defaultNote', { name: selectedCustomer.name }),
    });

    setAmountInput('');
    setSelectedProjectId('');
    setNote('');
  };

  const filteredReceipts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = receipts.filter((r) => {
      const matchesMethod = methodFilter === 'all' || r.method === methodFilter;
      const matchesQ =
        !q ||
        r.customerName.toLowerCase().includes(q) ||
        String(r.receiptNumber).includes(q) ||
        r.note.toLowerCase().includes(q);
      return matchesMethod && matchesQ;
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortField === 'number') cmp = a.receiptNumber - b.receiptNumber;
      else if (sortField === 'amount') cmp = a.amount - b.amount;
      else cmp = new Date(a.date).getTime() - new Date(b.date).getTime();
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [receipts, search, methodFilter, sortField, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredReceipts.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedReceipts = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredReceipts.slice(start, start + PAGE_SIZE);
  }, [filteredReceipts, safePage]);

  const totalCollected = useMemo(
    () => filteredReceipts.reduce((s, r) => s + r.amount, 0),
    [filteredReceipts]
  );

  const totalReceivables = useMemo(
    () => receivableCustomers.reduce((s, c) => s + c.balance, 0),
    [receivableCustomers]
  );

  const toggleSort = (field: 'number' | 'date' | 'amount') => {
    if (sortField === field) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortField(field);
      setSortDir('desc');
    }
  };

  const handleExportExcel = () => {
    const listSep = dir === 'rtl' ? '، ' : ', ';
    const rows = filteredReceipts.map((r) => ({
      [t('receipts.excelColReceiptNo')]: r.receiptNumber,
      [t('receipts.excelColDate')]: formatDateTimeArabic(r.date),
      [t('receipts.excelColCustomer')]: r.customerName,
      [t('receipts.excelColMethod')]: methodLabel(r.method),
      [t('receipts.excelColAmount')]: r.amount,
      [t('receipts.excelColPaidInvoices')]:
        r.allocations.length > 0
          ? r.allocations.map((a) => `#${a.invoiceNumber}`).join(listSep)
          : t('receipts.generalBalanceExcel'),
      [t('receipts.excelColNotes')]: r.note,
      [t('receipts.excelColActor')]: r.createdBy,
    }));
    exportToExcel(rows, t('receipts.exportSheetName'), 'receipts-vouchers.xlsx');
    onNotify(t('receipts.exportSuccess'));
    onLogAction(
      'export',
      t('receipts.exportLogEntity'),
      t('receipts.exportLogDetails', { count: rows.length })
    );
  };

  const resolveCustomerForReceipt = (r: ReceiptVoucher) =>
    customers.find((c) => c.id === r.customerId);

  const mapReceiptToEscPosInvoice = (r: ReceiptVoucher): Invoice => {
    const custBalance = resolveCustomerForReceipt(r)?.balance ?? 0;
    return {
      id: r.id,
      invoiceNumber: r.receiptNumber,
      customerId: r.customerId,
      customerName: r.customerName,
      items: [
        ...(r.allocations.length > 0
          ? r.allocations.map((a) => ({
              productId: a.invoiceId,
              barcode: '',
              name: t('receipts.escposInvoicePayment', { number: a.invoiceNumber }),
              unit: t('receipts.escposPaymentUnit'),
              quantity: 1,
              sellPrice: a.allocatedAmount,
              purchasePrice: 0,
              artwork: 'pvc_pipe' as const,
            }))
          : []),
        ...(r.unallocatedToOpening > 0 || r.allocations.length === 0
          ? [
              {
                productId: r.id,
                barcode: '',
                name: t('receipts.escposOnAccount'),
                unit: t('receipts.escposReceiptUnit'),
                quantity: 1,
                sellPrice:
                  r.allocations.length === 0 ? r.amount : r.unallocatedToOpening,
                purchasePrice: 0,
                artwork: 'pvc_pipe' as const,
              },
            ]
          : []),
      ],
      subtotal: r.amount,
      discount: 0,
      total: r.amount,
      paymentMethod: r.method === 'cash' ? 'cash' : 'credit',
      paidAmount: r.amount,
      remainingAmount: Math.max(0, custBalance),
      createdAt: r.date,
      cashierName: r.createdBy,
    };
  };

  const handlePrintThermal = async (r: ReceiptVoucher, downloadOnly: boolean) => {
    const width: '80mm' | '58mm' = paperSize === '58mm' ? '58mm' : '80mm';
    const bytes = buildEscPosReceiptBytes(
      mapReceiptToEscPosInvoice(r),
      settings,
      width
    );
    if (downloadOnly || !isWebSerialSupported()) {
      downloadEscPosBinary(bytes, `receipt-${r.receiptNumber}-${width}.prn`);
      onNotify(
        downloadOnly
          ? t('receipts.thermalDownloaded', { width })
          : t('receipts.thermalNoUsb')
      );
      return;
    }
    setPrintingThermal(true);
    try {
      await printViaWebSerial(bytes);
      onNotify(t('receipts.thermalSent'));
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : t('receipts.thermalError'),
        'error'
      );
    } finally {
      setPrintingThermal(false);
    }
  };

  return (
    <div className="flex flex-col h-full space-y-4 overflow-y-auto desktop-scroll pe-1">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {t('receipts.title')}
          </h1>
          <p className="text-xs text-slate-500">
            {t('receipts.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="px-3.5 py-2 rounded-xl bg-white border border-blue-100 text-xs flex items-center gap-2">
            <span className="text-slate-500 font-semibold">{t('receipts.totalReceivablesLabel')}</span>
            <span className="font-extrabold text-amber-700 tabular-nums">
              {formatCurrency(totalReceivables, currency)}
            </span>
          </div>
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
          >
            <Download className="w-4 h-4 text-emerald-600" />
            <span>{t('b3Common.exportExcel')}</span>
          </button>
        </div>
      </div>

      {/* Receipt Entry + FIFO Distribution Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 shrink-0">
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-5 bg-white rounded-xl border border-blue-100 p-4 space-y-3 text-xs"
        >
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Receipt className="w-4 h-4 text-emerald-600" />
              <span>{t('receipts.newTitle')}</span>
            </h2>
            <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-bold tabular-nums">
              {t('receipts.receiptBadge', { number: formatNumber(nextReceiptNumber) })}
            </span>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              {t('receipts.selectCustomerLabel')}
            </label>
            <select
              required
              value={selectedCustomerId}
              onChange={(e) => {
                setSelectedCustomerId(e.target.value);
                setSelectedProjectId('');
                setAmountInput('');
              }}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-500"
            >
              <option value="">{t('receipts.selectCustomerPlaceholder')}</option>
              {receivableCustomers.map((c) => (
                <option key={c.id} value={c.id}>
                  {t('receipts.customerBalanceOption', {
                    name: c.name,
                    balance: formatCurrency(c.balance, currency),
                  })}
                </option>
              ))}
            </select>
          </div>

          {customerActiveProjects.length > 0 && (
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                {t('receipts.projectLabel')}
              </label>
              <select
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-500"
              >
                <option value="">{t('receipts.projectGeneralOption')}</option>
                {customerActiveProjects.map((proj) => (
                  <option key={proj.id} value={proj.id}>
                    {proj.name} ({proj.location})
                  </option>
                ))}
              </select>
            </div>
          )}

          {selectedCustomer && (
            <div className="p-2.5 rounded-lg bg-amber-50/70 border border-amber-200 flex items-center justify-between">
              <div>
                <div className="text-[11px] text-amber-800 font-semibold">
                  {t('receipts.currentDebtLabel')}
                </div>
                <div className="text-sm font-extrabold text-amber-900 tabular-nums">
                  {formatCurrency(selectedCustomer.balance, currency)}
                </div>
              </div>
              {selectedCustomer.balance > 0 && (
                <button
                  type="button"
                  onClick={() => setAmountInput(String(selectedCustomer.balance))}
                  className="px-2.5 py-1 text-[11px] font-bold bg-amber-600 text-white hover:bg-amber-700 rounded-md cursor-pointer"
                >
                  {t('receipts.collectFullBtn')}
                </button>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                {t('receipts.collectedAmountLabel', { currency })}
              </label>
              <input
                type="number"
                min="1"
                step="0.5"
                required
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-bold tabular-nums focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">{t('b3Common.date')}</label>
              <input
                type="date"
                required
                value={dateInput}
                onChange={(e) => setDateInput(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                {t('receipts.methodLabel')}
              </label>
              <select
                value={method}
                onChange={(e) =>
                  setMethod(e.target.value as ReceiptVoucher['method'])
                }
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="cash">{t('receipts.methodCashTreasury')}</option>
                <option value="transfer">{t('receipts.methodTransfer')}</option>
                <option value="cheque">{t('receipts.methodCheque')}</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">{t('receipts.noteLabel')}</label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t('receipts.notePlaceholder')}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={!selectedCustomer || numericAmount <= 0}
            className="w-full py-2.5 font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 rounded-lg inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t('receipts.saveBtn')}</span>
          </button>
        </form>

        {/* Open Credit Invoices & FIFO Preview */}
        <div className="xl:col-span-7 bg-white rounded-xl border border-blue-100 p-4 flex flex-col">
          <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
            <h2 className="text-sm font-bold text-slate-900">
              {t('receipts.fifoTitle')}
            </h2>
            <span className="text-xs text-slate-500 tabular-nums">
              {selectedCustomer
                ? t('receipts.openInvoicesCount', { count: formatNumber(openCreditInvoices.length) })
                : t('receipts.selectCustomerPromptShort')}
            </span>
          </div>

          <div className="flex-1 overflow-auto desktop-scroll mt-2 max-h-64">
            {!selectedCustomer ? (
              <div className="py-12 text-center text-xs text-slate-400">
                {t('receipts.selectCustomerPromptLong')}
              </div>
            ) : openCreditInvoices.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500 space-y-1">
                <p className="font-bold text-slate-700">
                  {t('receipts.noOpenInvoices')}
                </p>
                {selectedCustomer.balance > 0 && (
                  <p className="text-amber-700">
                    {t('receipts.openingBalanceDeductHint', {
                      balance: formatCurrency(selectedCustomer.balance, currency),
                    })}
                  </p>
                )}
              </div>
            ) : (
              <table className="w-full text-start border-collapse text-xs">
                <thead className="bg-[#F4F8FF] text-slate-600 font-bold border-b border-blue-100">
                  <tr>
                    <th className="py-2 px-3">{t('receipts.colInvNo')}</th>
                    <th className="py-2 px-3">{t('b3Common.date')}</th>
                    <th className="py-2 px-3">{t('receipts.colInvTotal')}</th>
                    <th className="py-2 px-3">{t('receipts.colCurrentDue')}</th>
                    <th className="py-2 px-3 text-emerald-700">{t('receipts.colAllocated')}</th>
                    <th className="py-2 px-3">{t('receipts.colRemainingAfter')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {openCreditInvoices.map((inv, idx) => {
                    const previewRow = distributionPreview.fullPreviewRows[idx];
                    const alloc = previewRow?.allocatedAmount || 0;
                    const remAfter = previewRow?.remainingAfter ?? inv.remainingAmount;
                    return (
                      <tr key={inv.id} className={alloc > 0 ? 'bg-emerald-50/40' : ''}>
                        <td className="py-2 px-3 font-bold text-blue-700 tabular-nums">
                          #{formatNumber(inv.invoiceNumber)}
                        </td>
                        <td className="py-2 px-3 text-slate-500 tabular-nums">
                          {formatDateArabic(inv.createdAt)}
                        </td>
                        <td className="py-2 px-3 tabular-nums">
                          {formatCurrency(inv.total, currency)}
                        </td>
                        <td className="py-2 px-3 font-bold text-amber-700 tabular-nums">
                          {formatCurrency(inv.remainingAmount, currency)}
                        </td>
                        <td className="py-2 px-3 font-extrabold text-emerald-600 tabular-nums">
                          {alloc > 0 ? formatCurrency(alloc, currency) : '—'}
                        </td>
                        <td className="py-2 px-3 font-bold tabular-nums">
                          {remAfter === 0 ? (
                            <span className="text-emerald-700">{t('receipts.paidInFull')}</span>
                          ) : (
                            formatCurrency(remAfter, currency)
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {selectedCustomer && distributionPreview.unallocatedToOpening > 0 && (
            <div className="mt-2 px-3 py-2 rounded-lg bg-blue-50 border border-blue-100 text-xs text-blue-800 flex items-center justify-between">
              <span>{t('receipts.surplusToOpening')}</span>
              <strong className="tabular-nums">
                {formatCurrency(distributionPreview.unallocatedToOpening, currency)}
              </strong>
            </div>
          )}
        </div>
      </div>

      {/* Receipts History Table */}
      <div className="bg-white rounded-xl border border-blue-100 flex flex-col overflow-hidden min-h-[280px] flex-1">
        <div className="p-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative w-64">
              <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder={t('receipts.searchPlaceholder')}
                className="w-full ps-9 pe-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
              />
            </div>

            <select
              value={methodFilter}
              onChange={(e) => {
                setMethodFilter(e.target.value as 'all' | ReceiptVoucher['method']);
                setPage(1);
              }}
              className="px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 font-semibold"
            >
              <option value="all">{t('receipts.allMethods')}</option>
              <option value="cash">{t('receipts.methodCashShort')}</option>
              <option value="transfer">{t('receipts.methodTransferShort')}</option>
              <option value="cheque">{t('receipts.methodCheque')}</option>
            </select>
          </div>

          <div className="font-bold text-slate-700 tabular-nums">
            {t('receipts.totalDisplayedLabel')}{' '}
            <span className="text-emerald-600 text-sm">
              {formatCurrency(totalCollected, currency)}
            </span>
          </div>
        </div>

        <div className="flex-1 overflow-auto desktop-scroll">
          <table className="w-full text-start border-collapse text-xs">
            <thead className="bg-[#F4F8FF] text-slate-600 font-bold sticky top-0 border-b border-blue-100">
              <tr>
                <th className="py-2.5 px-4">
                  <button
                    type="button"
                    onClick={() => toggleSort('number')}
                    className="inline-flex items-center gap-1 cursor-pointer hover:text-blue-700"
                  >
                    <span>{t('receipts.colReceiptNo')}</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4">
                  <button
                    type="button"
                    onClick={() => toggleSort('date')}
                    className="inline-flex items-center gap-1 cursor-pointer hover:text-blue-700"
                  >
                    <span>{t('b3Common.date')}</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4">{t('b3Common.customer')}</th>
                <th className="py-2.5 px-4">{t('receipts.colMethod')}</th>
                <th className="py-2.5 px-4">{t('receipts.colPaidInvoices')}</th>
                <th className="py-2.5 px-4">
                  <button
                    type="button"
                    onClick={() => toggleSort('amount')}
                    className="inline-flex items-center gap-1 cursor-pointer hover:text-blue-700"
                  >
                    <span>{t('receipts.colAmount')}</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4 text-center">{t('b3Common.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pagedReceipts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    {t('receipts.emptyReceipts')}
                  </td>
                </tr>
              ) : (
                pagedReceipts.map((r) => (
                  <tr key={r.id} className="hover:bg-blue-50/40">
                    <td className="py-2.5 px-4 font-bold text-blue-700 tabular-nums">
                      #{formatNumber(r.receiptNumber)}
                    </td>
                    <td className="py-2.5 px-4 text-slate-500 tabular-nums">
                      {formatDateTimeArabic(r.date)}
                    </td>
                    <td className="py-2.5 px-4 font-bold text-slate-900">
                      <div>{r.customerName}</div>
                      {r.projectName && (
                        <div className="text-[10px] font-normal text-blue-700">
                          {t('receipts.projectPrefix', { name: r.projectName })}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">
                      {methodLabel(r.method)}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 tabular-nums">
                      {r.allocations.length > 0
                        ? r.allocations
                            .map((a) => `#${formatNumber(a.invoiceNumber)}`)
                            .join(dir === 'rtl' ? '، ' : ', ')
                        : t('receipts.generalBalanceShort')}
                    </td>
                    <td className="py-2.5 px-4 font-extrabold text-emerald-600 tabular-nums">
                      {formatCurrency(r.amount, currency)}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="flex items-center justify-center gap-1">
                        <InteractiveIconButton
                          onClick={() => setWhatsappTarget(r)}
                          title={t('receipts.whatsappTitle')}
                          className="w-8 h-8 rounded-lg text-emerald-600 hover:bg-emerald-50"
                        >
                          <MessageCircle className="w-4 h-4" />
                        </InteractiveIconButton>
                        <InteractiveIconButton
                          onClick={() => setPreviewReceipt(r)}
                          title={t('receipts.viewPrintTitle')}
                          className="w-8 h-8 rounded-lg text-blue-600 hover:bg-blue-100"
                        >
                          <Eye className="w-4 h-4" />
                        </InteractiveIconButton>
                        <InteractiveIconButton
                          onClick={() => setDeleteTarget(r)}
                          title={t('receipts.deleteReverseTitle')}
                          rippleColor="bg-rose-400/40"
                          className="w-8 h-8 rounded-lg text-rose-500 hover:bg-rose-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </InteractiveIconButton>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-2.5 border-t border-slate-100 bg-[#F8FAFF] flex items-center justify-between text-xs text-slate-600">
          <span className="tabular-nums">
            {t('receipts.paginationInfo', {
              total: formatNumber(filteredReceipts.length),
              page: formatNumber(safePage),
              pages: formatNumber(totalPages),
            })}
          </span>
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
              <span>{t('b3Common.prev')}</span>
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>{t('b3Common.next')}</span>
              {dir === 'rtl' ? (
                <ChevronLeft className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Printable Receipt Voucher Modal */}
      {previewReceipt && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-2xl w-full max-w-xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="no-print px-5 py-3 bg-[#F4F8FF] border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-bold text-slate-900">
                {t('receipts.previewTitle', { number: formatNumber(previewReceipt.receiptNumber) })}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <select
                  value={paperSize}
                  onChange={(e) => setPaperSize(e.target.value as InvoicePaperSize)}
                  aria-label={t('receipts.paperSizeLabel')}
                  className="px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-700"
                >
                  <option value="a4">{t('receipts.paperA4')}</option>
                  <option value="a5">{t('receipts.paperA5')}</option>
                  <option value="80mm">{t('receipts.paper80mm')}</option>
                  <option value="58mm">{t('receipts.paper58mm')}</option>
                </select>
                <button
                  type="button"
                  onClick={() => setWhatsappTarget(previewReceipt)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>{t('receipts.whatsappBtn')}</span>
                </button>
                <button
                  type="button"
                  disabled={printingThermal}
                  onClick={() => handlePrintThermal(previewReceipt, false)}
                  title={t('receipts.thermalTitle')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  <Usb className="w-3.5 h-3.5 text-blue-600" />
                  <span>{t('receipts.thermalBtn')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handlePrintThermal(previewReceipt, true)}
                  title={t('receipts.prnTitle')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>.PRN</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>{t('b3Common.print')}</span>
                </button>
                <InteractiveIconButton
                  onClick={() => setPreviewReceipt(null)}
                  className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
                >
                  <X className="w-4 h-4" />
                </InteractiveIconButton>
              </div>
            </div>

            <div
              data-paper={paperSize}
              className={`printable-section p-6 overflow-y-auto text-xs space-y-4 ${
                paperSize === '58mm'
                  ? 'max-w-[260px] mx-auto w-full'
                  : paperSize === '80mm'
                  ? 'max-w-[340px] mx-auto w-full'
                  : paperSize === 'a5'
                  ? 'max-w-lg mx-auto w-full'
                  : ''
              }`}
            >
              <div className="flex items-start justify-between border-b-2 border-blue-600 pb-4">
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">
                    {settings.storeName}
                  </h2>
                  <p className="text-slate-500">{settings.storeSubtitle}</p>
                  <p className="text-slate-500 mt-0.5">
                    {settings.address} · {settings.phone}
                  </p>
                </div>
                <div className="text-end">
                  <div className="inline-block px-3 py-1 rounded-lg bg-emerald-50 text-emerald-800 font-extrabold text-sm">
                    {t('receipts.voucherTitle')}
                  </div>
                  <div className="font-bold text-slate-800 mt-1 tabular-nums">
                    {t('receipts.voucherNoColon', { number: formatNumber(previewReceipt.receiptNumber) })}
                  </div>
                  <div className="text-slate-500 tabular-nums">
                    {t('receipts.voucherDateColon', { date: formatDateTimeArabic(previewReceipt.date) })}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                <div>
                  <span className="text-slate-500">{t('receipts.receivedFromLabel')}</span>
                  <div className="font-extrabold text-slate-900 text-sm mt-0.5">
                    {previewReceipt.customerName}
                  </div>
                </div>
                <div className="text-end">
                  <span className="text-slate-500">{t('receipts.amountOfLabel')}</span>
                  <div className="font-extrabold text-emerald-700 text-lg tabular-nums mt-0.5">
                    {formatCurrency(previewReceipt.amount, currency)}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">{t('receipts.paymentMethodColon')}</span>
                  <strong className="text-slate-800">
                    {methodLabel(previewReceipt.method)}
                  </strong>
                </div>
                <div className="text-end">
                  <span className="text-slate-500">{t('receipts.receivedByColon')}</span>
                  <strong className="text-slate-800">{previewReceipt.createdBy}</strong>
                </div>
              </div>

              <div>
                <div className="font-bold text-slate-800 mb-2">
                  {t('receipts.allocationDetailsTitle')}
                </div>
                <table className="w-full text-start border-collapse border border-slate-200">
                  <thead className="bg-slate-100 text-slate-700 font-bold">
                    <tr>
                      <th className="py-2 px-3 border border-slate-200">{t('receipts.colAllocItem')}</th>
                      <th className="py-2 px-3 border border-slate-200">{t('receipts.colAllocAmount')}</th>
                      <th className="py-2 px-3 border border-slate-200">{t('receipts.colAllocRemaining')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {previewReceipt.allocations.map((a) => (
                      <tr key={a.invoiceId}>
                        <td className="py-2 px-3 border border-slate-200 font-bold tabular-nums">
                          {t('receipts.salesInvoiceItem', { number: formatNumber(a.invoiceNumber) })}
                        </td>
                        <td className="py-2 px-3 border border-slate-200 font-bold text-emerald-700 tabular-nums">
                          {formatCurrency(a.allocatedAmount, currency)}
                        </td>
                        <td className="py-2 px-3 border border-slate-200 tabular-nums">
                          {a.remainingAfter === 0
                            ? t('receipts.paidInFull')
                            : formatCurrency(a.remainingAfter, currency)}
                        </td>
                      </tr>
                    ))}
                    {previewReceipt.unallocatedToOpening > 0 && (
                      <tr>
                        <td className="py-2 px-3 border border-slate-200 font-bold">
                          {t('receipts.openingPaymentItem')}
                        </td>
                        <td className="py-2 px-3 border border-slate-200 font-bold text-emerald-700 tabular-nums">
                          {formatCurrency(previewReceipt.unallocatedToOpening, currency)}
                        </td>
                        <td className="py-2 px-3 border border-slate-200">—</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {previewReceipt.note && (
                <div className="text-slate-600">
                  <strong>{t('receipts.notesColon')}</strong> {previewReceipt.note}
                </div>
              )}

              <div className="pt-6 grid grid-cols-2 gap-8 text-center text-slate-600">
                <div className="border-t border-dashed border-slate-300 pt-2">
                  {t('receipts.collectorSignature')}
                </div>
                <div className="border-t border-dashed border-slate-300 pt-2">
                  {t('receipts.customerSignature')}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={t('receipts.confirmDeleteTitle')}
        message={
          deleteTarget
            ? t('receipts.confirmDeleteMsg', { number: formatNumber(deleteTarget.receiptNumber) })
            : ''
        }
        confirmLabel={t('receipts.confirmDeleteBtn')}
        onConfirm={() => {
          if (deleteTarget) {
            onDeleteReceipt(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />

      <WhatsAppSendModal
        open={Boolean(whatsappTarget)}
        title={
          whatsappTarget
            ? t('receipts.whatsappModalTitle', { number: formatNumber(whatsappTarget.receiptNumber) })
            : t('receipts.whatsappModalDefault')
        }
        initialPhone={
          whatsappTarget
            ? resolveCustomerForReceipt(whatsappTarget)?.phone || ''
            : ''
        }
        initialMessage={
          whatsappTarget
            ? buildReceiptWhatsAppMessage(
                whatsappTarget,
                resolveCustomerForReceipt(whatsappTarget)?.balance ?? 0,
                settings
              )
            : ''
        }
        onClose={() => setWhatsappTarget(null)}
        onNotify={onNotify}
      />
    </div>
  );
};
