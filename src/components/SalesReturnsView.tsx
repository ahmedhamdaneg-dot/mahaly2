import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Download,
  Eye,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  Customer,
  Invoice,
  Product,
  SalesReturn,
  SalesReturnItem,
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

interface SalesReturnsViewProps {
  products: Product[];
  customers: Customer[];
  invoices: Invoice[];
  salesReturns: SalesReturn[];
  nextSalesReturnNumber: number;
  settings: StoreSettings;
  onCreateSalesReturn: (
    payload: Omit<SalesReturn, 'id' | 'returnNumber' | 'createdBy'>
  ) => void;
  onDeleteSalesReturn: (id: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  onLogAction: (
    action: 'export',
    entity: string,
    details: string
  ) => void;
}

export const SalesReturnsView: React.FC<SalesReturnsViewProps> = ({
  products,
  customers,
  invoices,
  salesReturns,
  nextSalesReturnNumber,
  settings,
  onCreateSalesReturn,
  onDeleteSalesReturn,
  onNotify,
  onLogAction,
}) => {
  const currency = settings.currency;
  const [tab, setTab] = useState<'new' | 'history'>('new');
  const [mode, setMode] = useState<'by_invoice' | 'by_customer'>('by_invoice');

  // By invoice mode
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string>(invoices[0]?.id || '');
  const [returnQuantities, setReturnQuantities] = useState<Record<string, number>>({});

  // By customer/direct mode
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [directItems, setDirectItems] = useState<SalesReturnItem[]>([]);

  useUnsavedChangesGuard(
    directItems.length > 0 ||
      Object.values(returnQuantities).some((qty) => qty > 0)
  );
  const [pickerProductId, setPickerProductId] = useState<string>(products[0]?.id || '');
  const [pickerUnitName, setPickerUnitName] = useState<string>('');

  const [reason, setReason] = useState('');
  const [settlementMethod, setSettlementMethod] = useState<'reduce_balance' | 'cash_refund'>(
    'cash_refund'
  );
  const [includeVatReturn, setIncludeVatReturn] = useState<boolean>(settings.vatEnabled);

  // History filters & pagination
  const [search, setSearch] = useState('');
  const [sortAsc, setSortAsc] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [viewReturn, setViewReturn] = useState<SalesReturn | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SalesReturn | null>(null);
  const pageSize = 8;

  const retailCustomers = useMemo(
    () => customers.filter((c) => c.type !== 'supplier'),
    [customers]
  );

  const selectedInvoice = useMemo(
    () => invoices.find((inv) => inv.id === selectedInvoiceId) || null,
    [invoices, selectedInvoiceId]
  );

  const selectedInvoiceItems: SalesReturnItem[] = useMemo(() => {
    if (!selectedInvoice) return [];
    return selectedInvoice.items
      .map((item) => {
        const key = `${item.productId}::${item.unit}`;
        const qty = Math.min(item.quantity, Math.max(0, returnQuantities[key] || 0));
        if (qty <= 0) return null;
        const factor = item.conversionFactor || 1;
        return {
          productId: item.productId,
          name: item.name,
          unit: item.unit,
          conversionFactor: factor,
          baseQuantity: qty * factor,
          quantity: qty,
          unitPrice: item.sellPrice,
          purchasePrice: item.purchasePrice,
          lineTotal: Number((qty * item.sellPrice).toFixed(2)),
        } as SalesReturnItem;
      })
      .filter((x): x is SalesReturnItem => x !== null);
  }, [selectedInvoice, returnQuantities]);

  const activeItems = mode === 'by_invoice' ? selectedInvoiceItems : directItems;
  const subtotalReturn = useMemo(
    () => activeItems.reduce((s, i) => s + i.lineTotal, 0),
    [activeItems]
  );

  const vatReturnAmount = useMemo(() => {
    if (!includeVatReturn || !settings.vatEnabled || settings.vatRate <= 0) return 0;
    if (mode === 'by_invoice' && selectedInvoice && selectedInvoice.taxAmount && selectedInvoice.subtotal > 0) {
      return Number(((subtotalReturn / selectedInvoice.subtotal) * selectedInvoice.taxAmount).toFixed(2));
    }
    return Number(((subtotalReturn * settings.vatRate) / 100).toFixed(2));
  }, [includeVatReturn, settings.vatEnabled, settings.vatRate, mode, selectedInvoice, subtotalReturn]);

  const totalReturn = Number((subtotalReturn + vatReturnAmount).toFixed(2));

  const addDirectProduct = () => {
    const prod = products.find((p) => p.id === pickerProductId);
    if (!prod) return;
    const matchedUnit = prod.units?.find((u) => u.name === pickerUnitName);
    const unitName = matchedUnit ? matchedUnit.name : prod.unit;
    const factor = matchedUnit ? matchedUnit.conversionFactor : 1;
    const unitPrice = matchedUnit?.sellPrice ?? prod.sellPrice * factor;
    const unitCost = prod.purchasePrice * factor;

    setDirectItems((prev) => {
      const existing = prev.find((i) => i.productId === prod.id && i.unit === unitName);
      if (existing) {
        return prev.map((i) =>
          i.productId === prod.id && i.unit === unitName
            ? {
                ...i,
                quantity: i.quantity + 1,
                baseQuantity: (i.quantity + 1) * factor,
                lineTotal: Number(((i.quantity + 1) * i.unitPrice).toFixed(2)),
              }
            : i
        );
      }
      return [
        ...prev,
        {
          productId: prod.id,
          name: prod.name,
          unit: unitName,
          conversionFactor: factor,
          baseQuantity: factor,
          quantity: 1,
          unitPrice,
          purchasePrice: unitCost,
          lineTotal: Number(unitPrice.toFixed(2)),
        },
      ];
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (activeItems.length === 0) {
      onNotify('يرجى تحديد كمية مرتجعة لصنف واحد على الأقل', 'error');
      return;
    }

    let customerId: string | null = null;
    let customerName = 'عميل نقدي';
    if (mode === 'by_invoice' && selectedInvoice) {
      customerId = selectedInvoice.customerId;
      customerName = selectedInvoice.customerName;
    } else if (mode === 'by_customer') {
      const cust = retailCustomers.find((c) => c.id === selectedCustomerId);
      if (cust) {
        customerId = cust.id;
        customerName = cust.name;
      }
    }

    if (settlementMethod === 'reduce_balance' && !customerId) {
      onNotify('لا يمكن الخصم من المديونية لعميل نقدي بدون حساب — اختر رد نقدي أو حدد عميلاً', 'error');
      return;
    }

    onCreateSalesReturn({
      invoiceId: mode === 'by_invoice' ? selectedInvoice?.id || null : null,
      invoiceNumber: mode === 'by_invoice' ? selectedInvoice?.invoiceNumber : undefined,
      customerId,
      customerName,
      date: new Date().toISOString(),
      items: activeItems,
      taxAmount: vatReturnAmount,
      total: totalReturn,
      reason: reason.trim() || 'مرتجع مبيعات عميل',
      settlementMethod,
    });

    setReturnQuantities({});
    setDirectItems([]);
    setReason('');
    setTab('history');
  };

  const filteredHistory = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = salesReturns.filter((r) => {
      if (!q) return true;
      return (
        r.customerName.toLowerCase().includes(q) ||
        r.reason.toLowerCase().includes(q) ||
        String(r.returnNumber).includes(q) ||
        String(r.invoiceNumber || '').includes(q)
      );
    });
    return [...list].sort((a, b) => {
      const cmp = a.returnNumber - b.returnNumber;
      return sortAsc ? cmp : -cmp;
    });
  }, [salesReturns, search, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filteredHistory.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedHistory = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredHistory.slice(start, start + pageSize);
  }, [filteredHistory, safePage]);

  const handleExportExcel = () => {
    const rows = filteredHistory.map((r) => ({
      'رقم المرتجع': r.returnNumber,
      'رقم الفاتورة': r.invoiceNumber || 'مرتجع مباشر',
      العميل: r.customerName,
      التاريخ: formatDateTimeArabic(r.date),
      الضريبة: r.taxAmount || 0,
      الإجمالي: r.total,
      التسوية: r.settlementMethod === 'reduce_balance' ? 'خصم من المديونية' : 'رد نقدي من الخزينة',
      السبب: r.reason,
    }));
    exportToExcel(
      rows,
      'مرتجع المبيعات',
      `sales-returns-${new Date().toISOString().slice(0, 10)}.xlsx`
    );
    onLogAction('export', 'مرتجع البيع', `تصدير ${filteredHistory.length} إيصال مرتجع بيع`);
    onNotify('تم تصدير سجل مرتجعات البيع إلى Excel');
  };

  const pickedProd = products.find((p) => p.id === pickerProductId);

  return (
    <div className="flex flex-col h-full space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">مرتجع البيع</h1>
          <p className="text-xs text-slate-500">
            إرجاع أصناف من فواتير المبيعات أو مباشرةً، استعادة الرصيد للمخزون، وتسوية الخزينة أو حساب العميل وتعديل الأرباح والضرائب
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white border border-blue-100 rounded-lg text-xs">
          <button
            type="button"
            onClick={() => setTab('new')}
            className={`px-3.5 py-1.5 font-bold rounded-md cursor-pointer ${
              tab === 'new' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            + تسجيل مرتجع بيع
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`px-3.5 py-1.5 font-bold rounded-md cursor-pointer ${
              tab === 'history' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            سجل المرتجعات ({formatNumber(salesReturns.length)})
          </button>
        </div>
      </div>

      {tab === 'new' ? (
        <form
          onSubmit={handleSubmit}
          className="flex-1 min-h-0 flex flex-col lg:flex-row gap-4 overflow-hidden"
        >
          <div className="flex-1 bg-white rounded-xl border border-blue-100 p-4 flex flex-col min-h-0 space-y-3 overflow-hidden">
            {/* Mode Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F4F8FF] p-3 rounded-xl border border-blue-100 text-xs">
              <div className="flex items-center gap-1.5 bg-white p-1 rounded-lg border border-blue-100">
                <button
                  type="button"
                  onClick={() => setMode('by_invoice')}
                  className={`px-3 py-1.5 rounded-md font-bold cursor-pointer ${
                    mode === 'by_invoice' ? 'bg-blue-600 text-white' : 'text-slate-600'
                  }`}
                >
                  حسب الفاتورة الأصلية
                </button>
                <button
                  type="button"
                  onClick={() => setMode('by_customer')}
                  className={`px-3 py-1.5 rounded-md font-bold cursor-pointer ${
                    mode === 'by_customer' ? 'bg-blue-600 text-white' : 'text-slate-600'
                  }`}
                >
                  مرتجع مباشر / حسب العميل
                </button>
              </div>

              {mode === 'by_invoice' ? (
                <div className="flex-1 min-w-[240px]">
                  <select
                    value={selectedInvoiceId}
                    onChange={(e) => {
                      setSelectedInvoiceId(e.target.value);
                      setReturnQuantities({});
                      const inv = invoices.find((x) => x.id === e.target.value);
                      if (inv) {
                        setSettlementMethod(
                          inv.customerId && inv.remainingAmount > 0 ? 'reduce_balance' : 'cash_refund'
                        );
                      }
                    }}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-semibold"
                  >
                    {invoices.length === 0 ? (
                      <option value="">لا توجد فواتير مبيعات</option>
                    ) : (
                      invoices.map((inv) => (
                        <option key={inv.id} value={inv.id}>
                          فاتورة #{formatNumber(inv.invoiceNumber)} — {inv.customerName} (
                          {formatCurrency(inv.total, currency)})
                        </option>
                      ))
                    )}
                  </select>
                </div>
              ) : (
                <div className="flex-1 min-w-[240px]">
                  <select
                    value={selectedCustomerId}
                    onChange={(e) => {
                      setSelectedCustomerId(e.target.value);
                      if (!e.target.value) setSettlementMethod('cash_refund');
                    }}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-semibold"
                  >
                    <option value="">عميل نقدي (بدون حساب)</option>
                    {retailCustomers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} — الرصيد: {formatCurrency(c.balance, currency)}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {mode === 'by_customer' && (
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
                      {p.name} — {formatCurrency(p.sellPrice, currency)} / {p.unit}
                    </option>
                  ))}
                </select>

                {pickedProd && (pickedProd.units?.length || 0) > 0 && (
                  <select
                    value={pickerUnitName}
                    onChange={(e) => setPickerUnitName(e.target.value)}
                    className="px-3 py-2 border border-slate-200 rounded-lg bg-white font-semibold"
                  >
                    <option value="">{pickedProd.unit} (أساسي)</option>
                    {pickedProd.units?.map((u) => (
                      <option key={u.id} value={u.name}>
                        {u.name} (×{formatNumber(u.conversionFactor)})
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={addDirectProduct}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-lg cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>إضافة للمرتجع</span>
                </button>
              </div>
            )}

            {/* Items Table */}
            <div className="flex-1 overflow-auto desktop-scroll border border-slate-100 rounded-xl">
              {mode === 'by_invoice' ? (
                <table className="w-full text-right border-collapse text-xs">
                  <thead className="bg-[#F4F8FF] text-slate-600 font-bold sticky top-0 border-b border-blue-100">
                    <tr>
                      <th className="py-2.5 px-3">الصنف</th>
                      <th className="py-2.5 px-3 text-center">المباع</th>
                      <th className="py-2.5 px-3 text-center">سعر البيع</th>
                      <th className="py-2.5 px-3 text-center">الكمية المرتجعة</th>
                      <th className="py-2.5 px-3 text-left">قيمة المرتجع</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {!selectedInvoice ? (
                      <tr>
                        <td colSpan={5} className="py-12 text-center text-slate-400">
                          اختر فاتورة مبيعات لتحديد الأصناف المرتجعة.
                        </td>
                      </tr>
                    ) : (
                      selectedInvoice.items.map((item) => {
                        const key = `${item.productId}::${item.unit}`;
                        const retQty = returnQuantities[key] || 0;
                        return (
                          <tr key={key} className="hover:bg-blue-50/30">
                            <td className="py-2.5 px-3 font-bold text-slate-800">
                              {item.name}
                              <span className="text-[11px] font-normal text-slate-400 mr-1.5">
                                ({item.unit})
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-center tabular-nums">
                              {formatNumber(item.quantity)}
                            </td>
                            <td className="py-2.5 px-3 text-center tabular-nums">
                              {formatCurrency(item.sellPrice, currency)}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <input
                                type="number"
                                min="0"
                                max={item.quantity}
                                value={retQty || ''}
                                placeholder="0"
                                onChange={(e) =>
                                  setReturnQuantities((prev) => ({
                                    ...prev,
                                    [key]: Math.min(
                                      item.quantity,
                                      Math.max(0, Number(e.target.value) || 0)
                                    ),
                                  }))
                                }
                                className="w-20 px-2 py-1 text-center border border-amber-300 rounded font-bold tabular-nums"
                              />
                            </td>
                            <td className="py-2.5 px-3 text-left font-bold text-amber-700 tabular-nums">
                              {formatCurrency(retQty * item.sellPrice, currency)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-right border-collapse text-xs">
                  <thead className="bg-[#F4F8FF] text-slate-600 font-bold sticky top-0 border-b border-blue-100">
                    <tr>
                      <th className="py-2.5 px-3">الصنف</th>
                      <th className="py-2.5 px-3 text-center">الكمية المرتجعة</th>
                      <th className="py-2.5 px-3 text-center">سعر الإرجاع</th>
                      <th className="py-2.5 px-3 text-left">الإجمالي</th>
                      <th className="py-2.5 px-3 text-center">حذف</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {directItems.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-12 text-center text-slate-400">
                          أضف الأصناف المراد إرجاعها من القائمة أعلاه.
                        </td>
                      </tr>
                    ) : (
                      directItems.map((it) => (
                        <tr key={`${it.productId}::${it.unit}`} className="hover:bg-blue-50/30">
                          <td className="py-2 px-3 font-bold text-slate-800">
                            {it.name}
                            <span className="text-[11px] font-normal text-slate-400 mr-1.5">
                              ({it.unit})
                            </span>
                          </td>
                          <td className="py-2 px-3 text-center">
                            <input
                              type="number"
                              min="1"
                              value={it.quantity}
                              onChange={(e) => {
                                const q = Math.max(1, Number(e.target.value) || 1);
                                const factor = it.conversionFactor || 1;
                                setDirectItems((prev) =>
                                  prev.map((row) =>
                                    row.productId === it.productId && row.unit === it.unit
                                      ? {
                                          ...row,
                                          quantity: q,
                                          baseQuantity: q * factor,
                                          lineTotal: Number((q * row.unitPrice).toFixed(2)),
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
                              value={it.unitPrice}
                              onChange={(e) => {
                                const p = Math.max(0, Number(e.target.value) || 0);
                                setDirectItems((prev) =>
                                  prev.map((row) =>
                                    row.productId === it.productId && row.unit === it.unit
                                      ? {
                                          ...row,
                                          unitPrice: p,
                                          lineTotal: Number((row.quantity * p).toFixed(2)),
                                        }
                                      : row
                                  )
                                );
                              }}
                              className="w-24 px-2 py-1 text-center border border-slate-200 rounded font-bold tabular-nums"
                            />
                          </td>
                          <td className="py-2 px-3 text-left font-bold text-amber-700 tabular-nums">
                            {formatCurrency(it.lineTotal, currency)}
                          </td>
                          <td className="py-2 px-3 text-center">
                            <InteractiveIconButton
                              onClick={() =>
                                setDirectItems((prev) =>
                                  prev.filter(
                                    (row) => !(row.productId === it.productId && row.unit === it.unit)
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
              )}
            </div>
          </div>

          {/* Left Summary Panel */}
          <div className="w-full lg:w-80 xl:w-96 shrink-0 bg-white rounded-2xl border border-blue-100 p-4 flex flex-col justify-between space-y-4 text-xs">
            <div className="space-y-3">
              <div className="pb-2 border-b border-slate-100 flex items-center gap-2">
                <RotateCcw className="w-4 h-4 text-amber-600" />
                <h2 className="text-sm font-extrabold text-slate-900">
                  إيصال مرتجع بيع #{formatNumber(nextSalesReturnNumber)}
                </h2>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">طريقة التسوية</label>
                <div className="grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    onClick={() => setSettlementMethod('cash_refund')}
                    className={`p-2.5 text-right rounded-xl border font-bold cursor-pointer ${
                      settlementMethod === 'cash_refund'
                        ? 'border-blue-600 bg-blue-50 text-blue-800'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    رد نقدي من الخزينة للعميل
                  </button>
                  <button
                    type="button"
                    onClick={() => setSettlementMethod('reduce_balance')}
                    className={`p-2.5 text-right rounded-xl border font-bold cursor-pointer ${
                      settlementMethod === 'reduce_balance'
                        ? 'border-blue-600 bg-blue-50 text-blue-800'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    خصم من مديونية العميل
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">سبب الإرجاع</label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="مثال: مقاس غير مناسب أو فائض مشروع..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              {settings.vatEnabled && (
                <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeVatReturn}
                    onChange={(e) => setIncludeVatReturn(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span>استرداد ضريبة القيمة المضافة ({formatNumber(settings.vatRate)}٪)</span>
                </label>
              )}
            </div>

            <div className="pt-3 border-t border-slate-200 space-y-2">
              <div className="flex justify-between text-slate-600">
                <span>قيمة الأصناف المرتجعة:</span>
                <span className="font-bold tabular-nums">{formatCurrency(subtotalReturn, currency)}</span>
              </div>
              {vatReturnAmount > 0 && (
                <div className="flex justify-between text-blue-700">
                  <span>ضريبة المرتجع المستردة:</span>
                  <span className="font-bold tabular-nums">{formatCurrency(vatReturnAmount, currency)}</span>
                </div>
              )}
              <div className="flex justify-between items-center text-base font-extrabold pt-2 border-t border-slate-100">
                <span className="text-slate-900">إجمالي المرتجع:</span>
                <span className="text-amber-700 tabular-nums">{formatCurrency(totalReturn, currency)}</span>
              </div>
              <button
                type="submit"
                className="w-full py-2.5 px-4 bg-amber-600 hover:bg-amber-700 text-white text-sm font-extrabold rounded-xl shadow-sm cursor-pointer mt-2"
              >
                اعتماد مرتجع البيع وإعادة المخزون
              </button>
            </div>
          </div>
        </form>
      ) : (
        /* History */
        <div className="flex-1 min-h-0 flex flex-col space-y-3">
          <div className="bg-white rounded-xl border border-blue-100 p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-72">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="ابحث برقم المرتجع، العميل، أو السبب..."
                className="w-full pr-9 pl-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
              />
            </div>

            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-blue-300 rounded-lg cursor-pointer"
            >
              <Download className="w-4 h-4 text-slate-600" />
              <span>تصدير Excel</span>
            </button>
          </div>

          <div className="flex-1 min-h-0 bg-white rounded-xl border border-blue-100 flex flex-col overflow-hidden">
            <div className="flex-1 overflow-auto desktop-scroll">
              <table className="w-full text-right border-collapse text-xs">
                <thead className="bg-[#F4F8FF] text-slate-600 font-bold sticky top-0 border-b border-blue-100">
                  <tr>
                    <th className="py-2.5 px-4">
                      <button
                        type="button"
                        onClick={() => setSortAsc((v) => !v)}
                        className="inline-flex items-center gap-1 hover:text-blue-700 cursor-pointer"
                      >
                        <span>رقم المرتجع</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-2.5 px-4">الفاتورة الأصلية</th>
                    <th className="py-2.5 px-4">العميل</th>
                    <th className="py-2.5 px-4">التاريخ</th>
                    <th className="py-2.5 px-4">الإجمالي</th>
                    <th className="py-2.5 px-4">التسوية</th>
                    <th className="py-2.5 px-4">السبب</th>
                    <th className="py-2.5 px-4 text-center">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedHistory.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-400">
                        لا توجد مرتجعات مبيعات مسجلة.
                      </td>
                    </tr>
                  ) : (
                    paginatedHistory.map((r) => (
                      <tr key={r.id} className="hover:bg-blue-50/40">
                        <td className="py-2.5 px-4 font-bold text-amber-700 tabular-nums">
                          #{formatNumber(r.returnNumber)}
                        </td>
                        <td className="py-2.5 px-4 font-bold text-blue-700 tabular-nums">
                          {r.invoiceNumber ? `فاتورة #${formatNumber(r.invoiceNumber)}` : 'مرتجع مباشر'}
                        </td>
                        <td className="py-2.5 px-4 font-bold text-slate-900">{r.customerName}</td>
                        <td className="py-2.5 px-4 text-slate-500 tabular-nums">
                          {formatDateTimeArabic(r.date)}
                        </td>
                        <td className="py-2.5 px-4 font-extrabold text-slate-900 tabular-nums">
                          {formatCurrency(r.total, currency)}
                        </td>
                        <td className="py-2.5 px-4">
                          <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-semibold text-[11px]">
                            {r.settlementMethod === 'reduce_balance' ? 'خصم من الرصيد' : 'رد نقدي'}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-slate-600">{r.reason}</td>
                        <td className="py-2.5 px-4">
                          <div className="flex items-center justify-center gap-1">
                            <InteractiveIconButton
                              onClick={() => setViewReturn(r)}
                              title="معاينة وطباعة الإيصال"
                              className="w-7 h-7 rounded-lg text-blue-600 hover:bg-blue-100"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </InteractiveIconButton>
                            <InteractiveIconButton
                              onClick={() => setDeleteTarget(r)}
                              title="حذف المرتجع"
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
                إجمالي المرتجعات: {formatNumber(filteredHistory.length)}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1 rounded border border-slate-200 bg-white disabled:opacity-40 cursor-pointer"
                >
                  السابق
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
                  التالي
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Printable Sales Return Receipt Modal */}
      {viewReturn && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="no-print px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                إيصال مرتجع بيع #{formatNumber(viewReturn.returnNumber)}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-bold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>طباعة</span>
                </button>
                <InteractiveIconButton
                  onClick={() => setViewReturn(null)}
                  className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
                >
                  <X className="w-4 h-4" />
                </InteractiveIconButton>
              </div>
            </div>

            <div className="p-6 printable-section space-y-4 text-xs">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div className="flex items-center gap-2.5">
                  <StoreLogo logoUrl={settings.logoUrl} className="w-10 h-10" />
                  <div>
                    <div className="font-extrabold text-sm text-slate-900">{settings.storeName}</div>
                    <div className="text-slate-500">{settings.phone}</div>
                  </div>
                </div>
                <div className="text-left">
                  <div className="font-extrabold text-amber-700 text-sm">إيصال مرتجع مبيعات</div>
                  <div className="tabular-nums text-slate-500">
                    رقم #{formatNumber(viewReturn.returnNumber)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3 rounded-xl">
                <div>
                  <span className="text-slate-500">العميل: </span>
                  <span className="font-bold text-slate-900">{viewReturn.customerName}</span>
                </div>
                <div className="text-left tabular-nums">
                  <span className="text-slate-500">التاريخ: </span>
                  <span className="font-bold">{formatDateTimeArabic(viewReturn.date)}</span>
                </div>
                <div>
                  <span className="text-slate-500">المرجع: </span>
                  <span className="font-bold">
                    {viewReturn.invoiceNumber
                      ? `فاتورة بيع #${formatNumber(viewReturn.invoiceNumber)}`
                      : 'مرتجع مباشر'}
                  </span>
                </div>
                <div className="text-left">
                  <span className="text-slate-500">التسوية: </span>
                  <span className="font-bold">
                    {viewReturn.settlementMethod === 'reduce_balance'
                      ? 'خصم من الحساب'
                      : 'رد نقدي'}
                  </span>
                </div>
              </div>

              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-1.5">الصنف</th>
                    <th className="py-1.5 text-center">الكمية</th>
                    <th className="py-1.5 text-center">السعر</th>
                    <th className="py-1.5 text-left">الإجمالي</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {viewReturn.items.map((it, idx) => (
                    <tr key={`${it.productId}-${idx}`}>
                      <td className="py-1.5 font-semibold">
                        {it.name} ({it.unit})
                      </td>
                      <td className="py-1.5 text-center tabular-nums">{formatNumber(it.quantity)}</td>
                      <td className="py-1.5 text-center tabular-nums">
                        {formatCurrency(it.unitPrice, currency)}
                      </td>
                      <td className="py-1.5 text-left font-bold tabular-nums">
                        {formatCurrency(it.lineTotal, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="pt-2 border-t border-slate-200 space-y-1">
                {Number(viewReturn.taxAmount) > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>الضريبة المستردة:</span>
                    <span className="font-bold tabular-nums">
                      {formatCurrency(Number(viewReturn.taxAmount), currency)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-extrabold text-amber-800">
                  <span>إجمالي قيمة المرتجع:</span>
                  <span className="tabular-nums">{formatCurrency(viewReturn.total, currency)}</span>
                </div>
                <div className="text-[11px] text-slate-500 pt-1">السبب: {viewReturn.reason}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={deleteTarget !== null}
        title="تأكيد حذف إيصال مرتجع بيع"
        message={
          deleteTarget
            ? `هل أنت متأكد من حذف مرتجع البيع رقم #${deleteTarget.returnNumber}؟ سيتم خصم الكميات المرتجعة من المخزون.`
            : ''
        }
        onConfirm={() => {
          if (deleteTarget) onDeleteSalesReturn(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
