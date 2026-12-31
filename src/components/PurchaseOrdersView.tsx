import React, { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  CheckCircle2,
  ClipboardList,
  Download,
  Eye,
  Plus,
  Printer,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  Customer,
  Product,
  PurchaseOrder,
  PurchaseOrderItem,
  StoreSettings,
} from '../types/store';
import { exportToExcel } from '../utils/excel';
import {
  formatCurrency,
  formatDateArabic,
  formatDateTimeArabic,
  formatNumber,
} from '../utils/formatters';
import { ConfirmModal } from './ConfirmModal';
import { InteractiveIconButton } from './InteractiveIconButton';
import { StoreLogo } from './StoreLogo';
import { useUnsavedChangesGuard } from '../utils/navigationGuard';
import { useI18n } from '../i18n';

interface PurchaseOrdersViewProps {
  products: Product[];
  customers: Customer[];
  purchaseOrders: PurchaseOrder[];
  nextPurchaseOrderNumber: number;
  settings: StoreSettings;
  onCreatePurchaseOrder: (
    payload: Omit<PurchaseOrder, 'id' | 'orderNumber' | 'createdBy'>
  ) => void;
  onUpdateStatus: (id: string, status: PurchaseOrder['status']) => void;
  onConvertToPurchase: (
    orderId: string,
    paymentMethod: 'cash' | 'credit' | 'partial',
    paidAmount: number
  ) => void;
  onDeletePurchaseOrder: (id: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  onLogAction: (action: 'export', entity: string, details: string) => void;
}

const STATUS_META_STYLE: Record<PurchaseOrder['status'], { labelKey: string; style: string }> = {
  draft: { labelKey: 'purchaseOrders.statusDraft', style: 'bg-slate-100 text-slate-700' },
  sent: { labelKey: 'purchaseOrders.statusSent', style: 'bg-blue-50 text-blue-700' },
  partial: { labelKey: 'purchaseOrders.statusPartial', style: 'bg-amber-50 text-amber-700' },
  received: { labelKey: 'purchaseOrders.statusReceived', style: 'bg-emerald-50 text-emerald-700' },
};

export const PurchaseOrdersView: React.FC<PurchaseOrdersViewProps> = ({
  products,
  customers,
  purchaseOrders,
  nextPurchaseOrderNumber,
  settings,
  onCreatePurchaseOrder,
  onUpdateStatus,
  onConvertToPurchase,
  onDeletePurchaseOrder,
  onNotify,
  onLogAction,
}) => {
  const { t, dir } = useI18n();
  const currency = settings.currency;
  const suppliers = useMemo(
    () => customers.filter((c) => c.type === 'supplier'),
    [customers]
  );
  const lowStockProducts = useMemo(
    () => products.filter((p) => p.stock <= p.minStock),
    [products]
  );

  const [tab, setTab] = useState<'list' | 'new'>('list');
  const [supplierId, setSupplierId] = useState<string>(suppliers[0]?.id || '');
  const [expectedDate, setExpectedDate] = useState<string>(
    new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10)
  );
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<PurchaseOrderItem[]>([]);
  const [pickerProductId, setPickerProductId] = useState<string>(products[0]?.id || '');
  const [pickerUnitName, setPickerUnitName] = useState<string>('');

  // List filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PurchaseOrder['status']>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [viewOrder, setViewOrder] = useState<PurchaseOrder | null>(null);
  const [convertTarget, setConvertTarget] = useState<PurchaseOrder | null>(null);
  const [convertPaymentMethod, setConvertPaymentMethod] = useState<'cash' | 'credit' | 'partial'>('credit');
  const [convertPaidAmount, setConvertPaidAmount] = useState<number>(0);
  const [deleteTarget, setDeleteTarget] = useState<PurchaseOrder | null>(null);
  const pageSize = 8;

  useUnsavedChangesGuard(items.length > 0);

  const orderTotal = useMemo(
    () => Number(items.reduce((s, i) => s + i.lineTotal, 0).toFixed(2)),
    [items]
  );

  const pickedProd = products.find((p) => p.id === pickerProductId);

  const addItemLine = (prod: Product, unitNameOverride?: string, qtyOverride?: number) => {
    const matchedUnit = prod.units?.find((u) => u.name === unitNameOverride);
    const unitName = matchedUnit ? matchedUnit.name : prod.unit;
    const factor = matchedUnit ? matchedUnit.conversionFactor : 1;
    const unitCost = Number((prod.purchasePrice * factor).toFixed(2));
    const qty = Math.max(1, qtyOverride || 1);

    setItems((prev) => {
      const existing = prev.find((i) => i.productId === prod.id && i.unit === unitName);
      if (existing) {
        const nextQty = existing.orderedQty + qty;
        return prev.map((i) =>
          i.productId === prod.id && i.unit === unitName
            ? {
                ...i,
                orderedQty: nextQty,
                lineTotal: Number((nextQty * i.unitCost).toFixed(2)),
              }
            : i
        );
      }
      return [
        ...prev,
        {
          productId: prod.id,
          barcode: matchedUnit?.barcode || prod.barcode,
          name: prod.name,
          unit: unitName,
          conversionFactor: factor,
          orderedQty: qty,
          receivedQty: 0,
          unitCost,
          lineTotal: Number((qty * unitCost).toFixed(2)),
        },
      ];
    });
  };

  const handleFillLowStock = () => {
    if (lowStockProducts.length === 0) {
      onNotify(t('purchaseOrders.notifyNoLowStock'));
      return;
    }
    const generated: PurchaseOrderItem[] = lowStockProducts.map((p) => {
      const suggestedQty = Math.max(1, p.minStock * 2 - p.stock);
      return {
        productId: p.id,
        barcode: p.barcode,
        name: p.name,
        unit: p.unit,
        conversionFactor: 1,
        orderedQty: suggestedQty,
        receivedQty: 0,
        unitCost: p.purchasePrice,
        lineTotal: Number((suggestedQty * p.purchasePrice).toFixed(2)),
      };
    });
    setItems(generated);
    setNotes(t('purchaseOrders.autoNotesLowStock'));
    if (!supplierId && suppliers[0]) setSupplierId(suppliers[0].id);
    setTab('new');
    onNotify(t('purchaseOrders.notifyGeneratedLowStock', { count: formatNumber(generated.length) }));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const supplier = suppliers.find((s) => s.id === supplierId);
    if (!supplier) {
      onNotify(t('purchaseOrders.errSelectSupplier'), 'error');
      return;
    }
    if (items.length === 0) {
      onNotify(t('purchaseOrders.errAddAtLeastOne'), 'error');
      return;
    }

    onCreatePurchaseOrder({
      date: new Date().toISOString(),
      expectedDate: expectedDate || undefined,
      supplierId: supplier.id,
      supplierName: supplier.name,
      status: 'sent',
      items,
      total: orderTotal,
      notes: notes.trim() || undefined,
    });

    setItems([]);
    setNotes('');
    setTab('list');
  };

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return purchaseOrders.filter((po) => {
      const matchesStatus = statusFilter === 'all' || po.status === statusFilter;
      const matchesQ =
        !q ||
        po.supplierName.toLowerCase().includes(q) ||
        String(po.orderNumber).includes(q);
      return matchesStatus && matchesQ;
    });
  }, [purchaseOrders, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedOrders = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredOrders.slice(start, start + pageSize);
  }, [filteredOrders, safePage]);

  const handleExportExcel = () => {
    const rows = filteredOrders.map((po) => ({
      [t('purchaseOrders.excelColOrderNo')]: po.orderNumber,
      [t('purchaseOrders.excelColSupplier')]: po.supplierName,
      [t('purchaseOrders.excelColDate')]: formatDateTimeArabic(po.date),
      [t('purchaseOrders.excelColExpectedDate')]: po.expectedDate
        ? formatDateArabic(po.expectedDate)
        : '-',
      [t('purchaseOrders.excelColLines')]: po.items.length,
      [t('purchaseOrders.excelColTotal')]: po.total,
      [t('purchaseOrders.excelColStatus')]: t(STATUS_META_STYLE[po.status].labelKey),
    }));
    exportToExcel(
      rows,
      t('purchaseOrders.exportSheetName'),
      `purchase-orders-${new Date().toISOString().slice(0, 10)}.xlsx`
    );
    onLogAction(
      'export',
      t('purchaseOrders.exportLogEntity'),
      t('purchaseOrders.exportLogDetails', { count: filteredOrders.length })
    );
    onNotify(t('purchaseOrders.exportSuccess'));
  };

  return (
    <div dir={dir} className="flex flex-col h-full space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{t('purchaseOrders.title')}</h1>
          <p className="text-xs text-slate-500">
            {t('purchaseOrders.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {lowStockProducts.length > 0 && (
            <button
              type="button"
              onClick={handleFillLowStock}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 rounded-xl cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-amber-600" />
              <span>
                {t('purchaseOrders.generateLowStockBtn', {
                  count: formatNumber(lowStockProducts.length),
                })}
              </span>
            </button>
          )}

          <div className="flex items-center gap-1 p-1 bg-white border border-blue-100 rounded-lg text-xs">
            <button
              type="button"
              onClick={() => setTab('list')}
              className={`px-3.5 py-1.5 font-bold rounded-md cursor-pointer ${
                tab === 'list' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t('purchaseOrders.listTab', { count: formatNumber(purchaseOrders.length) })}
            </button>
            <button
              type="button"
              onClick={() => setTab('new')}
              className={`px-3.5 py-1.5 font-bold rounded-md cursor-pointer ${
                tab === 'new' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t('purchaseOrders.newTab')}
            </button>
          </div>
        </div>
      </div>

      {tab === 'new' ? (
        <form
          onSubmit={handleSave}
          className="flex-1 min-h-0 flex flex-col lg:flex-row gap-4 overflow-hidden"
        >
          <div className="flex-1 bg-white rounded-xl border border-blue-100 p-4 flex flex-col min-h-0 space-y-3 overflow-hidden">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs bg-[#F4F8FF] p-3 rounded-xl border border-blue-100">
              <div>
                <label className="block font-bold text-slate-700 mb-1">{t('b3Common.supplier')}</label>
                <select
                  required
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-semibold"
                >
                  <option value="">{t('purchaseOrders.selectSupplierPlaceholder')}</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {t('purchaseOrders.expectedDateLabel')}
                </label>
                <input
                  type="date"
                  value={expectedDate}
                  onChange={(e) => setExpectedDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-semibold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {t('purchaseOrders.quickFillLabel')}
                </label>
                <button
                  type="button"
                  onClick={handleFillLowStock}
                  className="w-full py-2 px-3 bg-white border border-amber-300 text-amber-700 font-bold rounded-lg hover:bg-amber-50 cursor-pointer"
                >
                  {t('purchaseOrders.fetchLowStockBtn', {
                    count: formatNumber(lowStockProducts.length),
                  })}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={pickerProductId}
                onChange={(e) => {
                  setPickerProductId(e.target.value);
                  setPickerUnitName('');
                }}
                className="flex-1 min-w-[200px] px-3 py-2 border border-slate-200 rounded-lg bg-slate-50"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {t('purchaseOrders.productStockOption', {
                      name: p.name,
                      stock: formatNumber(p.stock),
                      unit: p.unit,
                    })}
                  </option>
                ))}
              </select>

              {pickedProd && (pickedProd.units?.length || 0) > 0 && (
                <select
                  value={pickerUnitName}
                  onChange={(e) => setPickerUnitName(e.target.value)}
                  className="px-3 py-2 border border-slate-200 rounded-lg bg-white font-semibold"
                >
                  <option value="">{t('purchaseOrders.baseUnitOption', { unit: pickedProd.unit })}</option>
                  {pickedProd.units?.map((u) => (
                    <option key={u.id} value={u.name}>
                      {u.name} (×{formatNumber(u.conversionFactor)})
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                onClick={() => {
                  if (pickedProd) addItemLine(pickedProd, pickerUnitName, 1);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-lg cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{t('purchaseOrders.addToOrderBtn')}</span>
              </button>
            </div>

            <div className="flex-1 overflow-auto desktop-scroll border border-slate-100 rounded-xl">
              <table className="w-full text-start border-collapse text-xs">
                <thead className="bg-[#F4F8FF] text-slate-600 font-bold sticky top-0 border-b border-blue-100">
                  <tr>
                    <th className="py-2.5 px-3 text-start">{t('b3Common.item')}</th>
                    <th className="py-2.5 px-3 text-center">{t('purchaseOrders.colOrderedQty')}</th>
                    <th className="py-2.5 px-3 text-center">{t('purchaseOrders.colExpectedCost')}</th>
                    <th className="py-2.5 px-3 text-end">{t('b3Common.total')}</th>
                    <th className="py-2.5 px-3 text-center">{t('purchaseOrders.colDelete')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-slate-400">
                        {t('purchaseOrders.emptyItems')}
                      </td>
                    </tr>
                  ) : (
                    items.map((it) => (
                      <tr key={`${it.productId}::${it.unit}`} className="hover:bg-blue-50/30">
                        <td className="py-2 px-3 font-bold text-slate-800">
                          {it.name}
                          <span className="text-[11px] font-normal text-slate-400 ms-1.5">
                            ({it.unit})
                          </span>
                        </td>
                        <td className="py-2 px-3 text-center">
                          <input
                            type="number"
                            min="1"
                            value={it.orderedQty}
                            onChange={(e) => {
                              const q = Math.max(1, Number(e.target.value) || 1);
                              setItems((prev) =>
                                prev.map((row) =>
                                  row.productId === it.productId && row.unit === it.unit
                                    ? {
                                        ...row,
                                        orderedQty: q,
                                        lineTotal: Number((q * row.unitCost).toFixed(2)),
                                      }
                                    : row
                                )
                              );
                            }}
                            className="w-20 px-2 py-1 text-center border border-slate-200 rounded font-bold tabular-nums"
                          />
                        </td>
                        <td className="py-2 px-3 text-center">
                          <input
                            type="number"
                            min="0"
                            step="0.5"
                            value={it.unitCost}
                            onChange={(e) => {
                              const c = Math.max(0, Number(e.target.value) || 0);
                              setItems((prev) =>
                                prev.map((row) =>
                                  row.productId === it.productId && row.unit === it.unit
                                    ? {
                                        ...row,
                                        unitCost: c,
                                        lineTotal: Number((row.orderedQty * c).toFixed(2)),
                                      }
                                    : row
                                )
                              );
                            }}
                            className="w-24 px-2 py-1 text-center border border-slate-200 rounded font-bold tabular-nums"
                          />
                        </td>
                        <td className="py-2 px-3 text-end font-bold text-blue-700 tabular-nums">
                          {formatCurrency(it.lineTotal, currency)}
                        </td>
                        <td className="py-2 px-3 text-center">
                          <InteractiveIconButton
                            onClick={() =>
                              setItems((prev) =>
                                prev.filter(
                                  (r) => !(r.productId === it.productId && r.unit === it.unit)
                                )
                              )
                            }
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
          </div>

          <div className="w-full lg:w-80 xl:w-96 shrink-0 bg-white rounded-2xl border border-blue-100 p-4 flex flex-col justify-between space-y-4 text-xs">
            <div className="space-y-3">
              <div className="pb-2 border-b border-slate-100 flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-blue-600" />
                <h2 className="text-sm font-extrabold text-slate-900">
                  {t('purchaseOrders.summaryTitle', {
                    number: formatNumber(nextPurchaseOrderNumber),
                  })}
                </h2>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t('purchaseOrders.notesForSupplier')}
                </label>
                <textarea
                  rows={4}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t('purchaseOrders.notesPlaceholder')}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="bg-slate-50 p-3 rounded-xl space-y-1">
                <div className="flex justify-between text-slate-600">
                  <span>{t('purchaseOrders.itemsCountLabel')}</span>
                  <span className="font-bold tabular-nums">{formatNumber(items.length)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>{t('purchaseOrders.totalQtyLabel')}</span>
                  <span className="font-bold tabular-nums">
                    {formatNumber(items.reduce((s, i) => s + i.orderedQty, 0))}
                  </span>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 space-y-2">
              <div className="flex justify-between text-base font-extrabold">
                <span>{t('purchaseOrders.estimatedCostLabel')}</span>
                <span className="text-blue-700 tabular-nums">{formatCurrency(orderTotal, currency)}</span>
              </div>
              <button
                type="submit"
                className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white text-sm font-extrabold rounded-xl shadow-sm cursor-pointer"
              >
                {t('purchaseOrders.saveBtn')}
              </button>
            </div>
          </div>
        </form>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col space-y-3">
          <div className="bg-white rounded-xl border border-blue-100 p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative w-64">
                <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder={t('purchaseOrders.searchPlaceholder')}
                  className="w-full ps-9 pe-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as 'all' | PurchaseOrder['status']);
                  setCurrentPage(1);
                }}
                className="px-3 py-1.5 border border-slate-200 rounded-lg bg-white font-semibold"
              >
                <option value="all">{t('purchaseOrders.allStatuses')}</option>
                <option value="draft">{t('purchaseOrders.statusDraft')}</option>
                <option value="sent">{t('purchaseOrders.statusSentShort')}</option>
                <option value="partial">{t('purchaseOrders.statusPartial')}</option>
                <option value="received">{t('purchaseOrders.statusReceivedShort')}</option>
              </select>
            </div>

            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-slate-700 bg-white border border-slate-200 hover:border-blue-300 rounded-lg cursor-pointer"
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
                    <th className="py-2.5 px-4 text-start">{t('purchaseOrders.colOrderNo')}</th>
                    <th className="py-2.5 px-4 text-start">{t('b3Common.supplier')}</th>
                    <th className="py-2.5 px-4 text-start">{t('b3Common.date')}</th>
                    <th className="py-2.5 px-4 text-start">{t('purchaseOrders.colExpectedDelivery')}</th>
                    <th className="py-2.5 px-4 text-center">{t('purchaseOrders.colLines')}</th>
                    <th className="py-2.5 px-4 text-start">{t('b3Common.total')}</th>
                    <th className="py-2.5 px-4 text-start">{t('b3Common.status')}</th>
                    <th className="py-2.5 px-4 text-center">{t('b3Common.actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedOrders.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-400">
                        {t('purchaseOrders.emptyList')}
                      </td>
                    </tr>
                  ) : (
                    paginatedOrders.map((po) => {
                      const badge = STATUS_META_STYLE[po.status];
                      return (
                        <tr key={po.id} className="hover:bg-blue-50/40">
                          <td className="py-2.5 px-4 font-bold text-blue-700 tabular-nums">
                            #{formatNumber(po.orderNumber)}
                          </td>
                          <td className="py-2.5 px-4 font-bold text-slate-900">{po.supplierName}</td>
                          <td className="py-2.5 px-4 text-slate-500 tabular-nums">
                            {formatDateTimeArabic(po.date)}
                          </td>
                          <td className="py-2.5 px-4 text-slate-600 tabular-nums">
                            {po.expectedDate ? formatDateArabic(po.expectedDate) : '-'}
                          </td>
                          <td className="py-2.5 px-4 text-center font-bold tabular-nums">
                            {formatNumber(po.items.length)}
                          </td>
                          <td className="py-2.5 px-4 font-extrabold text-slate-900 tabular-nums">
                            {formatCurrency(po.total, currency)}
                          </td>
                          <td className="py-2.5 px-4">
                            {po.status === 'received' ? (
                              <span className={`px-2 py-0.5 rounded font-bold text-[11px] ${badge.style}`}>
                                {t(badge.labelKey)}
                              </span>
                            ) : (
                              <select
                                value={po.status}
                                onChange={(e) =>
                                  onUpdateStatus(po.id, e.target.value as PurchaseOrder['status'])
                                }
                                className={`px-2 py-1 rounded font-bold text-[11px] border border-slate-200 cursor-pointer ${badge.style}`}
                              >
                                <option value="draft">{t('purchaseOrders.statusDraft')}</option>
                                <option value="sent">{t('purchaseOrders.statusSentShort')}</option>
                                <option value="partial">{t('purchaseOrders.statusPartial')}</option>
                              </select>
                            )}
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="flex items-center justify-center gap-1">
                              {po.status !== 'received' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConvertTarget(po);
                                    setConvertPaymentMethod('credit');
                                    setConvertPaidAmount(0);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] cursor-pointer"
                                >
                                  <ArrowRightLeft className="w-3 h-3" />
                                  <span>{t('purchaseOrders.convertBtn')}</span>
                                </button>
                              )}

                              <InteractiveIconButton
                                onClick={() => setViewOrder(po)}
                                title={t('b3Common.previewPrint')}
                                className="w-7 h-7 rounded-lg text-blue-600 hover:bg-blue-100"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </InteractiveIconButton>

                              <InteractiveIconButton
                                onClick={() => setDeleteTarget(po)}
                                title={t('purchaseOrders.deleteTitle')}
                                rippleColor="bg-rose-400/40"
                                className="w-7 h-7 rounded-lg text-rose-500 hover:bg-rose-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </InteractiveIconButton>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="px-4 py-2 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between text-xs text-slate-500">
              <span className="tabular-nums">
                {t('purchaseOrders.totalOrdersLabel', { count: formatNumber(filteredOrders.length) })}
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

      {/* Printable Purchase Order Modal */}
      {viewOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-2xl w-full max-w-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="no-print px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {t('purchaseOrders.modalTitle', { number: formatNumber(viewOrder.orderNumber) })}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-bold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{t('b3Common.print')}</span>
                </button>
                <InteractiveIconButton
                  onClick={() => setViewOrder(null)}
                  className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
                >
                  <X className="w-4 h-4" />
                </InteractiveIconButton>
              </div>
            </div>

            <div className="p-6 printable-section space-y-4 text-xs overflow-y-auto desktop-scroll">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div className="flex items-center gap-2.5">
                  <StoreLogo logoUrl={settings.logoUrl} className="w-10 h-10" />
                  <div>
                    <div className="font-extrabold text-sm text-slate-900">{settings.storeName}</div>
                    <div className="text-slate-500">{settings.address} · {settings.phone}</div>
                  </div>
                </div>
                <div className="text-end">
                  <div className="font-extrabold text-blue-700 text-base">{t('purchaseOrders.printTitle')}</div>
                  <div className="tabular-nums text-slate-500">#{formatNumber(viewOrder.orderNumber)}</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3 rounded-xl">
                <div>
                  <span className="text-slate-500">{t('purchaseOrders.labelSupplierColon')}</span>
                  <span className="font-bold text-slate-900">{viewOrder.supplierName}</span>
                </div>
                <div className="text-end tabular-nums">
                  <span className="text-slate-500">{t('purchaseOrders.labelDateColon')}</span>
                  <span className="font-bold">{formatDateArabic(viewOrder.date)}</span>
                </div>
                <div>
                  <span className="text-slate-500">{t('purchaseOrders.labelStatusColon')}</span>
                  <span className="font-bold">{t(STATUS_META_STYLE[viewOrder.status].labelKey)}</span>
                </div>
                <div className="text-end tabular-nums">
                  <span className="text-slate-500">{t('purchaseOrders.labelExpectedDeliveryColon')}</span>
                  <span className="font-bold">
                    {viewOrder.expectedDate
                      ? formatDateArabic(viewOrder.expectedDate)
                      : t('b3Common.unspecified')}
                  </span>
                </div>
              </div>

              <table className="w-full text-start border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 text-start">{t('b3Common.item')}</th>
                    <th className="py-2 text-center">{t('purchaseOrders.colOrderedQty')}</th>
                    <th className="py-2 text-center">{t('purchaseOrders.colExpectedCost')}</th>
                    <th className="py-2 text-end">{t('b3Common.total')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {viewOrder.items.map((it, idx) => (
                    <tr key={`${it.productId}-${idx}`}>
                      <td className="py-2 font-semibold">{it.name} ({it.unit})</td>
                      <td className="py-2 text-center tabular-nums">{formatNumber(it.orderedQty)}</td>
                      <td className="py-2 text-center tabular-nums">{formatCurrency(it.unitCost, currency)}</td>
                      <td className="py-2 text-end font-bold tabular-nums">{formatCurrency(it.lineTotal, currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="pt-3 border-t border-slate-200 flex justify-between text-base font-extrabold text-blue-700">
                <span>{t('purchaseOrders.labelEstimatedTotal')}</span>
                <span className="tabular-nums">{formatCurrency(viewOrder.total, currency)}</span>
              </div>
              {viewOrder.notes && (
                <div className="text-slate-500">
                  {t('purchaseOrders.labelNotesColon')} {viewOrder.notes}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Convert PO to Purchase Invoice Modal */}
      {convertTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-xl w-full max-w-sm overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {t('purchaseOrders.convertTitle', {
                  number: formatNumber(convertTarget.orderNumber),
                })}
              </h3>
              <InteractiveIconButton
                onClick={() => setConvertTarget(null)}
                className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
              >
                <X className="w-4 h-4" />
              </InteractiveIconButton>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <p className="text-slate-600">
                {t('purchaseOrders.convertDesc', {
                  supplier: convertTarget.supplierName,
                  amount: formatCurrency(convertTarget.total, currency),
                })}
              </p>

              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'cash', label: t('b3Common.cash') },
                    { id: 'credit', label: t('b3Common.credit') },
                    { id: 'partial', label: t('b3Common.partial') },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setConvertPaymentMethod(m.id);
                      if (m.id === 'cash') setConvertPaidAmount(convertTarget.total);
                      else if (m.id === 'credit') setConvertPaidAmount(0);
                      else setConvertPaidAmount(Math.round(convertTarget.total / 2));
                    }}
                    className={`py-2 rounded-lg font-bold border cursor-pointer ${
                      convertPaymentMethod === m.id
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {convertPaymentMethod === 'partial' && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {t('purchaseOrders.paidFromTreasuryLabel', { currency })}
                  </label>
                  <input
                    type="number"
                    min="0"
                    max={convertTarget.total}
                    value={convertPaidAmount}
                    onChange={(e) =>
                      setConvertPaidAmount(
                        Math.min(convertTarget.total, Math.max(0, Number(e.target.value) || 0))
                      )
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-bold tabular-nums"
                  />
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConvertTarget(null)}
                  className="px-4 py-2 font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  {t('b3Common.cancel')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const paid =
                      convertPaymentMethod === 'cash'
                        ? convertTarget.total
                        : convertPaymentMethod === 'credit'
                        ? 0
                        : convertPaidAmount;
                    onConvertToPurchase(convertTarget.id, convertPaymentMethod, paid);
                    setConvertTarget(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-5 py-2 font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{t('purchaseOrders.confirmConvertBtn')}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={deleteTarget !== null}
        title={t('purchaseOrders.confirmDeleteTitle')}
        message={
          deleteTarget
            ? t('purchaseOrders.confirmDeleteMsg', {
                number: formatNumber(deleteTarget.orderNumber),
              })
            : ''
        }
        onConfirm={() => {
          if (deleteTarget) onDeletePurchaseOrder(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
