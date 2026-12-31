import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Download,
  Eye,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  Customer,
  Product,
  PurchaseInvoice,
  PurchaseReturn,
  PurchaseReturnItem,
  StoreSettings,
} from '../types/store';
import { exportToExcel } from '../utils/excel';
import {
  formatCurrency,
  formatDateTimeArabic,
  formatNumber,
} from '../utils/formatters';
import { ConfirmModal } from './ConfirmModal';
import { InteractiveIconButton } from './InteractiveIconButton';
import { StoreLogo } from './StoreLogo';
import { useUnsavedChangesGuard } from '../utils/navigationGuard';
import { useI18n } from '../i18n';

interface PurchaseReturnsViewProps {
  products: Product[];
  suppliers: Customer[];
  purchaseInvoices: PurchaseInvoice[];
  purchaseReturns: PurchaseReturn[];
  nextReturnNumber: number;
  settings: StoreSettings;
  onCreatePurchaseReturn: (
    payload: Omit<PurchaseReturn, 'id' | 'returnNumber' | 'createdBy'>
  ) => void;
  onDeletePurchaseReturn: (id: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  onLogAction: (
    action: 'import' | 'export',
    entity: string,
    details: string
  ) => void;
}

const RETURN_REASON_KEYS = [
  'purchaseReturns.reasonDamaged',
  'purchaseReturns.reasonMismatch',
  'purchaseReturns.reasonExcess',
  'purchaseReturns.reasonDefect',
  'purchaseReturns.reasonOther',
] as const;

export const PurchaseReturnsView: React.FC<PurchaseReturnsViewProps> = ({
  products,
  suppliers,
  purchaseInvoices,
  purchaseReturns,
  nextReturnNumber,
  settings,
  onCreatePurchaseReturn,
  onDeletePurchaseReturn,
  onNotify,
  onLogAction,
}) => {
  const { t, dir } = useI18n();
  const currency = settings.currency;
  const [tab, setTab] = useState<'new' | 'history'>('new');

  // New Return state
  const [supplierId, setSupplierId] = useState<string>(suppliers[0]?.id || '');
  const [purchaseInvoiceId, setPurchaseInvoiceId] = useState<string>('');
  const [returnQuantities, setReturnQuantities] = useState<Record<string, number>>({});

  useUnsavedChangesGuard(
    Object.values(returnQuantities).some((qty) => qty > 0)
  );
  const [reasonKey, setReasonKey] = useState<string>(RETURN_REASON_KEYS[0]);
  const [customReason, setCustomReason] = useState<string>('');
  const [settlementMethod, setSettlementMethod] = useState<
    'reduce_balance' | 'cash_refund'
  >('reduce_balance');

  // History state
  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState<
    'all' | 'reduce_balance' | 'cash_refund'
  >('all');
  const [sortAsc, setSortAsc] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [viewReturn, setViewReturn] = useState<PurchaseReturn | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PurchaseReturn | null>(null);
  const pageSize = 8;

  const supplierPurchases = useMemo(
    () => purchaseInvoices.filter((p) => p.supplierId === supplierId),
    [purchaseInvoices, supplierId]
  );

  useEffect(() => {
    if (supplierPurchases.length > 0) {
      if (!supplierPurchases.some((p) => p.id === purchaseInvoiceId)) {
        setPurchaseInvoiceId(supplierPurchases[0].id);
        setReturnQuantities((prev) => (Object.keys(prev).length === 0 ? prev : {}));
      }
    } else {
      setPurchaseInvoiceId((prev) => (prev === '' ? prev : ''));
      setReturnQuantities((prev) => (Object.keys(prev).length === 0 ? prev : {}));
    }
  }, [supplierPurchases, purchaseInvoiceId]);

  const selectedPurchase = useMemo(
    () => purchaseInvoices.find((p) => p.id === purchaseInvoiceId) || null,
    [purchaseInvoices, purchaseInvoiceId]
  );

  // Calculate how much was already returned from this original invoice
  const previouslyReturnedMap = useMemo(() => {
    const map: Record<string, number> = {};
    if (!selectedPurchase) return map;
    purchaseReturns
      .filter((r) => r.purchaseInvoiceId === selectedPurchase.id)
      .forEach((r) => {
        r.items.forEach((it) => {
          map[it.productId] = (map[it.productId] || 0) + it.quantity;
        });
      });
    return map;
  }, [selectedPurchase, purchaseReturns]);

  const returnItemsList: PurchaseReturnItem[] = useMemo(() => {
    if (!selectedPurchase) return [];
    const list: PurchaseReturnItem[] = [];
    selectedPurchase.items.forEach((it) => {
      const qty = returnQuantities[it.productId] || 0;
      if (qty > 0) {
        list.push({
          productId: it.productId,
          name: it.name,
          unit: it.unit,
          quantity: qty,
          unitCost: it.unitCost,
          lineTotal: qty * it.unitCost,
        });
      }
    });
    return list;
  }, [selectedPurchase, returnQuantities]);

  const returnTotal = useMemo(
    () => returnItemsList.reduce((s, i) => s + i.lineTotal, 0),
    [returnItemsList]
  );

  const handleSubmitReturn = (e: React.FormEvent) => {
    e.preventDefault();
    const supplier = suppliers.find((s) => s.id === supplierId);
    if (!supplier || !selectedPurchase) {
      onNotify(t('purchaseReturns.errSelectSupplierInvoice'), 'error');
      return;
    }
    if (returnItemsList.length === 0) {
      onNotify(t('purchaseReturns.errSelectQty'), 'error');
      return;
    }

    // Validate stock availability
    for (const item of returnItemsList) {
      const prod = products.find((p) => p.id === item.productId);
      if (!prod || prod.stock < item.quantity) {
        onNotify(
          t('purchaseReturns.errInsufficientStock', { name: item.name }),
          'error'
        );
        return;
      }
    }

    const finalReason =
      reasonKey === 'purchaseReturns.reasonOther'
        ? customReason.trim() || t('purchaseReturns.defaultReasonFallback')
        : t(reasonKey);

    onCreatePurchaseReturn({
      purchaseInvoiceId: selectedPurchase.id,
      purchaseNumber: selectedPurchase.purchaseNumber,
      supplierId: supplier.id,
      supplierName: supplier.name,
      date: new Date().toISOString(),
      items: returnItemsList,
      total: returnTotal,
      reason: finalReason,
      settlementMethod,
    });

    setReturnQuantities({});
    setCustomReason('');
    setTab('history');
  };

  const filteredHistory = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = purchaseReturns.filter((r) => {
      const matchesMethod =
        methodFilter === 'all' || r.settlementMethod === methodFilter;
      const matchesQ =
        !q ||
        r.supplierName.toLowerCase().includes(q) ||
        r.reason.toLowerCase().includes(q) ||
        String(r.returnNumber).includes(q) ||
        String(r.purchaseNumber).includes(q);
      return matchesMethod && matchesQ;
    });
    return [...list].sort((a, b) => {
      const cmp = a.returnNumber - b.returnNumber;
      return sortAsc ? cmp : -cmp;
    });
  }, [purchaseReturns, search, methodFilter, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filteredHistory.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedHistory = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredHistory.slice(start, start + pageSize);
  }, [filteredHistory, safePage]);

  const handleExportExcel = () => {
    const rows = filteredHistory.map((r) => ({
      [t('purchaseReturns.excelColReturnNo')]: r.returnNumber,
      [t('purchaseReturns.excelColPurchaseInv')]: r.purchaseNumber,
      [t('purchaseReturns.excelColSupplier')]: r.supplierName,
      [t('purchaseReturns.excelColDate')]: formatDateTimeArabic(r.date),
      [t('purchaseReturns.excelColReason')]: r.reason,
      [t('purchaseReturns.excelColSettlement')]:
        r.settlementMethod === 'reduce_balance'
          ? t('purchaseReturns.settleReduceBalanceExcel')
          : t('purchaseReturns.settleCashRefundExcel'),
      [t('purchaseReturns.excelColTotal')]: r.total,
    }));
    exportToExcel(
      rows,
      t('purchaseReturns.exportSheetName'),
      `purchase-returns-${new Date().toISOString().slice(0, 10)}.xlsx`
    );
    onLogAction(
      'export',
      t('purchaseReturns.exportLogEntity'),
      t('purchaseReturns.exportLogDetails', { count: filteredHistory.length })
    );
    onNotify(t('purchaseReturns.exportSuccess'));
  };

  return (
    <div dir={dir} className="flex flex-col h-full space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{t('purchaseReturns.title')}</h1>
          <p className="text-xs text-slate-500">
            {t('purchaseReturns.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white border border-blue-100 rounded-lg text-xs">
          <button
            type="button"
            onClick={() => setTab('new')}
            className={`px-3.5 py-1.5 font-bold rounded-md cursor-pointer ${
              tab === 'new'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t('purchaseReturns.newTab')}
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`px-3.5 py-1.5 font-bold rounded-md cursor-pointer ${
              tab === 'history'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t('purchaseReturns.historyTab', { count: formatNumber(purchaseReturns.length) })}
          </button>
        </div>
      </div>

      {tab === 'new' ? (
        <form
          onSubmit={handleSubmitReturn}
          className="flex-1 min-h-0 flex flex-col lg:flex-row gap-4 overflow-hidden"
        >
          {/* Right: Select Supplier & Original Purchase Invoice */}
          <div className="flex-1 bg-white rounded-xl border border-blue-100 p-4 flex flex-col min-h-0 overflow-hidden space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-[#F4F8FF] p-3 rounded-xl border border-blue-100">
              <div>
                <label className="block font-bold text-slate-700 mb-1">{t('b3Common.supplier')}</label>
                <select
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {t('purchaseReturns.supplierBalanceOption', {
                        name: s.name,
                        balance: formatCurrency(s.balance, currency),
                      })}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {t('purchaseReturns.origInvoiceLabel')}
                </label>
                <select
                  value={purchaseInvoiceId}
                  onChange={(e) => {
                    setPurchaseInvoiceId(e.target.value);
                    setReturnQuantities({});
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  {supplierPurchases.length === 0 ? (
                    <option value="">{t('purchaseReturns.noSupplierInvoices')}</option>
                  ) : (
                    supplierPurchases.map((p) => (
                      <option key={p.id} value={p.id}>
                        {t('purchaseReturns.invoiceOption', {
                          number: formatNumber(p.purchaseNumber),
                          supInv: p.supplierInvoiceNumber,
                          total: formatCurrency(p.total, currency),
                        })}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            <div className="flex-1 overflow-auto desktop-scroll border border-slate-100 rounded-xl">
              <table className="w-full text-start border-collapse text-xs">
                <thead className="bg-[#F4F8FF] text-slate-600 font-bold sticky top-0 border-b border-blue-100">
                  <tr>
                    <th className="py-2.5 px-3 text-start">{t('purchaseReturns.colItem')}</th>
                    <th className="py-2.5 px-3 text-center">{t('purchaseReturns.colPurchasedQty')}</th>
                    <th className="py-2.5 px-3 text-center">{t('purchaseReturns.colReturnableQty')}</th>
                    <th className="py-2.5 px-3 text-center">{t('purchaseReturns.colStockBalance')}</th>
                    <th className="py-2.5 px-3 text-center">{t('purchaseReturns.colReturnedQty')}</th>
                    <th className="py-2.5 px-3 text-start">{t('purchaseReturns.colUnitPrice')}</th>
                    <th className="py-2.5 px-3 text-end">{t('purchaseReturns.colReturnValue')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {!selectedPurchase ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">
                        {t('purchaseReturns.emptySelectInvoice')}
                      </td>
                    </tr>
                  ) : (
                    selectedPurchase.items.map((item) => {
                      const prevReturned = previouslyReturnedMap[item.productId] || 0;
                      const prod = products.find((p) => p.id === item.productId);
                      const currentStock = prod ? prod.stock : 0;
                      const maxReturnable = Math.max(
                        0,
                        Math.min(item.quantity - prevReturned, currentStock)
                      );
                      const qty = returnQuantities[item.productId] || 0;

                      return (
                        <tr key={item.productId} className="hover:bg-blue-50/30">
                          <td className="py-2.5 px-3 font-bold text-slate-800">
                            {item.name}
                          </td>
                          <td className="py-2.5 px-3 text-center tabular-nums">
                            {formatNumber(item.quantity)} {item.unit}
                          </td>
                          <td className="py-2.5 px-3 text-center tabular-nums text-blue-700 font-semibold">
                            {formatNumber(Math.max(0, item.quantity - prevReturned))}
                          </td>
                          <td className="py-2.5 px-3 text-center tabular-nums text-slate-600">
                            {formatNumber(currentStock)}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <input
                              type="number"
                              min="0"
                              max={maxReturnable}
                              value={qty}
                              disabled={maxReturnable === 0}
                              onChange={(e) => {
                                const val = Math.min(
                                  maxReturnable,
                                  Math.max(0, Number(e.target.value) || 0)
                                );
                                setReturnQuantities((prev) => ({
                                  ...prev,
                                  [item.productId]: val,
                                }));
                              }}
                              className="w-20 px-2 py-1 text-center border border-slate-200 rounded font-bold tabular-nums disabled:bg-slate-100"
                            />
                          </td>
                          <td className="py-2.5 px-3 tabular-nums">
                            {formatCurrency(item.unitCost, currency)}
                          </td>
                          <td className="py-2.5 px-3 text-end font-extrabold text-rose-600 tabular-nums">
                            {formatCurrency(qty * item.unitCost, currency)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Left: Return Reason & Settlement */}
          <div className="w-full lg:w-80 xl:w-96 shrink-0 bg-white rounded-2xl border border-blue-100 p-4 flex flex-col justify-between space-y-4">
            <div className="space-y-3 text-xs">
              <div className="pb-2 border-b border-slate-100">
                <h2 className="text-sm font-extrabold text-slate-900">
                  {t('purchaseReturns.detailsTitle', { number: formatNumber(nextReturnNumber) })}
                </h2>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">{t('purchaseReturns.reasonLabel')}</label>
                <select
                  value={reasonKey}
                  onChange={(e) => setReasonKey(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  {RETURN_REASON_KEYS.map((rk) => (
                    <option key={rk} value={rk}>
                      {t(rk)}
                    </option>
                  ))}
                </select>
              </div>

              {reasonKey === 'purchaseReturns.reasonOther' && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t('purchaseReturns.customReasonLabel')}
                  </label>
                  <input
                    type="text"
                    required
                    value={customReason}
                    onChange={(e) => setCustomReason(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1.5">
                  {t('purchaseReturns.settlementLabel')}
                </label>
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setSettlementMethod('reduce_balance')}
                    className={`w-full text-start px-3 py-2.5 rounded-xl border font-bold cursor-pointer ${
                      settlementMethod === 'reduce_balance'
                        ? 'border-blue-500 bg-blue-50 text-blue-800'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    {t('purchaseReturns.settleReduceBalanceFull')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSettlementMethod('cash_refund')}
                    className={`w-full text-start px-3 py-2.5 rounded-xl border font-bold cursor-pointer ${
                      settlementMethod === 'cash_refund'
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    {t('purchaseReturns.settleCashRefundFull')}
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-slate-900">{t('purchaseReturns.totalReturnLabel')}</span>
                <span className="text-xl font-extrabold text-rose-600 tabular-nums">
                  {formatCurrency(returnTotal, currency)}
                </span>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white text-sm font-extrabold rounded-xl shadow-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{t('purchaseReturns.submitBtn')}</span>
              </button>
            </div>
          </div>
        </form>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col space-y-3">
          <div className="bg-white rounded-xl border border-blue-100 p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative w-64">
                <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('purchaseReturns.searchPlaceholder')}
                  className="w-full ps-9 pe-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="flex items-center gap-1 text-xs">
                {(
                  [
                    { id: 'all', label: t('b3Common.all') },
                    { id: 'reduce_balance', label: t('purchaseReturns.settleReduceBalanceShort') },
                    { id: 'cash_refund', label: t('purchaseReturns.settleCashRefundShort') },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMethodFilter(m.id)}
                    className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                      methodFilter === m.id
                        ? 'bg-blue-50 text-blue-700 border border-blue-200'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer"
            >
              <Download className="w-4 h-4 text-slate-600" />
              <span>{t('b3Common.exportExcel')}</span>
            </button>
          </div>

          <div className="flex-1 min-h-0 bg-white rounded-xl border border-blue-100 flex flex-col overflow-hidden">
            <div className="flex-1 overflow-auto desktop-scroll">
              <table className="w-full text-start border-collapse text-xs">
                <thead className="bg-[#F4F8FF] text-slate-600 font-bold sticky top-0 border-b border-blue-100">
                  <tr>
                    <th className="py-2.5 px-4 text-start">
                      <button
                        type="button"
                        onClick={() => setSortAsc((v) => !v)}
                        className="inline-flex items-center gap-1 hover:text-blue-700 cursor-pointer"
                      >
                        <span>{t('purchaseReturns.colReturnNo')}</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-2.5 px-4 text-start">{t('purchaseReturns.colOrigInvoice')}</th>
                    <th className="py-2.5 px-4 text-start">{t('b3Common.supplier')}</th>
                    <th className="py-2.5 px-4 text-start">{t('purchaseReturns.colReason')}</th>
                    <th className="py-2.5 px-4 text-start">{t('purchaseReturns.colSettlement')}</th>
                    <th className="py-2.5 px-4 text-start">{t('b3Common.date')}</th>
                    <th className="py-2.5 px-4 text-start">{t('b3Common.total')}</th>
                    <th className="py-2.5 px-4 text-center">{t('b3Common.actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedHistory.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-400">
                        {t('purchaseReturns.emptyHistory')}
                      </td>
                    </tr>
                  ) : (
                    paginatedHistory.map((r) => (
                      <tr key={r.id} className="hover:bg-blue-50/40">
                        <td className="py-2.5 px-4 font-bold text-blue-700 tabular-nums">
                          #{formatNumber(r.returnNumber)}
                        </td>
                        <td className="py-2.5 px-4 font-bold text-slate-600 tabular-nums">
                          #{formatNumber(r.purchaseNumber)}
                        </td>
                        <td className="py-2.5 px-4 font-bold text-slate-900">
                          {r.supplierName}
                        </td>
                        <td className="py-2.5 px-4 text-slate-600">{r.reason}</td>
                        <td className="py-2.5 px-4">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                              r.settlementMethod === 'cash_refund'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-blue-50 text-blue-700'
                            }`}
                          >
                            {r.settlementMethod === 'cash_refund'
                              ? t('purchaseReturns.settleCashRefundShort')
                              : t('purchaseReturns.settleReduceBalanceBadge')}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-slate-500 tabular-nums">
                          {formatDateTimeArabic(r.date)}
                        </td>
                        <td className="py-2.5 px-4 font-extrabold text-rose-600 tabular-nums">
                          {formatCurrency(r.total, currency)}
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="flex items-center justify-center gap-1">
                            <InteractiveIconButton
                              onClick={() => setViewReturn(r)}
                              title={t('b3Common.previewPrint')}
                              className="w-7 h-7 rounded-lg text-blue-600 hover:bg-blue-100"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </InteractiveIconButton>
                            <InteractiveIconButton
                              onClick={() => setDeleteTarget(r)}
                              title={t('purchaseReturns.deleteTitle')}
                              rippleColor="bg-rose-400/40"
                              className="w-7 h-7 rounded-lg text-rose-500 hover:bg-rose-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </InteractiveIconButton>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="px-4 py-2 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between text-xs text-slate-500">
              <span className="tabular-nums">
                {t('purchaseReturns.showingCount', {
                  shown: formatNumber(paginatedHistory.length),
                  total: formatNumber(filteredHistory.length),
                })}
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
                  {formatNumber(safePage)} / {formatNumber(totalPages)}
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
        </div>
      )}

      {/* Printable Return Receipt Modal */}
      {viewReturn && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-2xl w-full max-w-xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="no-print px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 tabular-nums">
                {t('purchaseReturns.modalTitle', { number: formatNumber(viewReturn.returnNumber) })}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold bg-blue-600 text-white rounded-lg cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{t('b3Common.print')}</span>
                </button>
                <InteractiveIconButton
                  onClick={() => setViewReturn(null)}
                  className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
                >
                  <X className="w-4 h-4" />
                </InteractiveIconButton>
              </div>
            </div>

            <div className="p-6 overflow-y-auto desktop-scroll text-xs space-y-4 printable-section">
              <div className="flex items-start justify-between border-b border-slate-200 pb-4">
                <div className="flex items-center gap-3">
                  <StoreLogo className="w-10 h-10" logoUrl={settings.logoUrl} />
                  <div>
                    <div className="text-base font-extrabold text-slate-900">
                      {settings.storeName}
                    </div>
                    <div className="text-[11px] text-slate-500">{settings.address}</div>
                  </div>
                </div>
                <div className="text-end">
                  <div className="text-sm font-extrabold text-rose-700">
                    {t('purchaseReturns.modalTitle', { number: formatNumber(viewReturn.returnNumber) })}
                  </div>
                  <div className="text-[11px] text-slate-500 tabular-nums">
                    {formatDateTimeArabic(viewReturn.date)}
                  </div>
                </div>
              </div>

              <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 grid grid-cols-2 gap-2">
                <div>
                  <span className="text-slate-500">{t('purchases.labelSupplierColon')}</span>
                  <strong>{viewReturn.supplierName}</strong>
                </div>
                <div>
                  <span className="text-slate-500">{t('purchaseReturns.labelPurchaseRefColon')}</span>
                  <strong className="tabular-nums">
                    #{formatNumber(viewReturn.purchaseNumber)}
                  </strong>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-500">{t('purchaseReturns.labelReasonColon')}</span>
                  <strong>{viewReturn.reason}</strong>
                </div>
              </div>

              <table className="w-full text-start border-collapse">
                <thead>
                  <tr className="border-b border-slate-300 text-slate-600 font-bold">
                    <th className="py-2 text-start">{t('b3Common.item')}</th>
                    <th className="py-2 text-center">{t('b3Common.qty')}</th>
                    <th className="py-2 text-center">{t('b3Common.unitPrice')}</th>
                    <th className="py-2 text-end">{t('b3Common.total')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {viewReturn.items.map((it, i) => (
                    <tr key={i}>
                      <td className="py-2 font-semibold">{it.name}</td>
                      <td className="py-2 text-center tabular-nums">
                        {formatNumber(it.quantity)} {it.unit}
                      </td>
                      <td className="py-2 text-center tabular-nums">
                        {formatCurrency(it.unitCost, currency)}
                      </td>
                      <td className="py-2 text-end font-bold tabular-nums">
                        {formatCurrency(it.lineTotal, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="border-t border-slate-200 pt-3 flex items-center justify-between font-extrabold">
                <span>
                  {t('purchaseReturns.labelSettlementColon')}{' '}
                  {viewReturn.settlementMethod === 'cash_refund'
                    ? t('purchaseReturns.settleCashRefundExcel')
                    : t('purchaseReturns.settleReduceBalanceExcel')}
                </span>
                <span className="text-base text-rose-700 tabular-nums">
                  {t('purchaseReturns.labelTotalColon')} {formatCurrency(viewReturn.total, currency)}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={deleteTarget !== null}
        title={t('purchaseReturns.confirmDeleteTitle')}
        message={
          deleteTarget
            ? t('purchaseReturns.confirmDeleteMsg', {
                number: formatNumber(deleteTarget.returnNumber),
              })
            : ''
        }
        onConfirm={() => {
          if (deleteTarget) onDeletePurchaseReturn(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
