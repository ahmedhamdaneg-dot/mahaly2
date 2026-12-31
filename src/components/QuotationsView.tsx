import React, { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  FileText,
  MessageCircle,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  Customer,
  CustomerProject,
  CustomerSpecialPrice,
  InvoicePaperSize,
  Product,
  Quotation,
  QuotationItem,
  StoreSettings,
} from '../types/store';
import { exportToExcel } from '../utils/excel';
import {
  formatCurrency,
  formatDateTimeArabic,
  formatNumber,
} from '../utils/formatters';
import { resolveEffectiveSellPrice } from '../utils/phase8';
import { buildQuotationWhatsAppMessage } from '../utils/whatsapp';
import { ConfirmModal } from './ConfirmModal';
import { InteractiveIconButton } from './InteractiveIconButton';
import { StoreLogo } from './StoreLogo';
import { WhatsAppSendModal } from './WhatsAppSendModal';
import { useUnsavedChangesGuard } from '../utils/navigationGuard';

interface QuotationsViewProps {
  products: Product[];
  customers: Customer[];
  quotations: Quotation[];
  nextQuotationNumber: number;
  settings: StoreSettings;
  customerProjects?: CustomerProject[];
  customerSpecialPrices?: CustomerSpecialPrice[];
  onSaveQuotation: (
    payload: Omit<Quotation, 'id' | 'quotationNumber' | 'createdBy'>,
    existingId?: string
  ) => void;
  onUpdateQuotationStatus: (id: string, status: Quotation['status']) => void;
  onConvertQuotationToInvoice: (
    quotationId: string,
    paymentMethod: 'cash' | 'credit'
  ) => void;
  onDeleteQuotation: (id: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  onLogAction: (action: 'export', entity: string, details: string) => void;
}

const STATUS_META: Record<
  Quotation['status'],
  { label: string; style: string }
> = {
  new: { label: 'جديد', style: 'bg-blue-50 text-blue-700' },
  accepted: { label: 'مقبول', style: 'bg-emerald-50 text-emerald-700' },
  rejected: { label: 'مرفوض', style: 'bg-rose-50 text-rose-700' },
  expired: { label: 'منتهي الصلاحية', style: 'bg-slate-100 text-slate-600' },
  converted: { label: 'تم التحويل لفاتورة', style: 'bg-indigo-50 text-indigo-700' },
};

export const QuotationsView: React.FC<QuotationsViewProps> = ({
  products,
  customers,
  quotations,
  nextQuotationNumber,
  settings,
  customerProjects = [],
  customerSpecialPrices = [],
  onSaveQuotation,
  onUpdateQuotationStatus,
  onConvertQuotationToInvoice,
  onDeleteQuotation,
  onNotify,
  onLogAction,
}) => {
  const currency = settings.currency;
  const [tab, setTab] = useState<'list' | 'new'>('list');

  // Form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [customerId, setCustomerId] = useState<string>('');
  const [projectId, setProjectId] = useState<string>('');
  const [customerName, setCustomerName] = useState<string>('عميل نقدي');
  const [customerPhone, setCustomerPhone] = useState<string>('');
  const [validDays, setValidDays] = useState<number>(7);
  const [items, setItems] = useState<QuotationItem[]>([]);
  const [discount, setDiscount] = useState<number>(0);
  const [applyVat, setApplyVat] = useState<boolean>(settings.vatEnabled);
  const [notes, setNotes] = useState<string>('');

  useUnsavedChangesGuard(
    tab === 'new' && (items.length > 0 || Boolean(editingId) || Boolean(notes.trim()))
  );
  const [pickerProductId, setPickerProductId] = useState<string>(products[0]?.id || '');
  const [pickerUnitName, setPickerUnitName] = useState<string>('');

  // List filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | Quotation['status']>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [viewQuotation, setViewQuotation] = useState<Quotation | null>(null);
  const [whatsappTarget, setWhatsappTarget] = useState<Quotation | null>(null);
  const [paperSize, setPaperSize] = useState<InvoicePaperSize>(
    settings.printerPaperDefault || 'a4'
  );
  const [convertTarget, setConvertTarget] = useState<Quotation | null>(null);
  const [convertPaymentMethod, setConvertPaymentMethod] = useState<'cash' | 'credit'>('cash');
  const [deleteTarget, setDeleteTarget] = useState<Quotation | null>(null);
  const pageSize = 8;

  const retailCustomers = useMemo(
    () => customers.filter((c) => c.type !== 'supplier'),
    [customers]
  );

  const subtotal = useMemo(
    () => items.reduce((s, i) => s + i.lineTotal, 0),
    [items]
  );
  const safeDiscount = Math.min(Math.max(0, discount), subtotal);
  const taxable = Math.max(0, subtotal - safeDiscount);
  const activeTaxRate = applyVat && settings.vatRate > 0 ? settings.vatRate : 0;
  const taxAmount = Number(((taxable * activeTaxRate) / 100).toFixed(2));
  const total = Number((taxable + taxAmount).toFixed(2));

  const addProductLine = () => {
    const prod = products.find((p) => p.id === pickerProductId);
    if (!prod) return;
    const cust = retailCustomers.find((c) => c.id === customerId);
    const matchedUnit = prod.units?.find((u) => u.name === pickerUnitName);
    const unitName = matchedUnit ? matchedUnit.name : prod.unit;
    const factor = matchedUnit ? matchedUnit.conversionFactor : 1;

    const unitSellPrice = resolveEffectiveSellPrice({
      product: prod,
      priceMode: cust?.type === 'contractor' ? 'contractor' : 'retail',
      customerId: customerId || null,
      specialPrices: customerSpecialPrices,
      unitName,
      conversionFactor: factor,
    }).price;

    setItems((prev) => {
      const existing = prev.find((i) => i.productId === prod.id && i.unit === unitName);
      if (existing) {
        return prev.map((i) =>
          i.productId === prod.id && i.unit === unitName
            ? {
                ...i,
                quantity: i.quantity + 1,
                lineTotal: Number(((i.quantity + 1) * i.sellPrice).toFixed(2)),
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
          quantity: 1,
          sellPrice: unitSellPrice,
          purchasePrice: prod.purchasePrice * factor,
          lineTotal: Number(unitSellPrice.toFixed(2)),
        },
      ];
    });
  };

  const resetForm = () => {
    setEditingId(null);
    setCustomerId('');
    setProjectId('');
    setCustomerName('عميل نقدي');
    setCustomerPhone('');
    setValidDays(7);
    setItems([]);
    setDiscount(0);
    setNotes('');
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim()) {
      onNotify('يرجى إدخال اسم العميل', 'error');
      return;
    }
    if (items.length === 0) {
      onNotify('أضف صنفاً واحداً على الأقل لعرض السعر', 'error');
      return;
    }

    const now = new Date();
    const until = new Date(now.getTime() + Math.max(1, validDays) * 86400000);
    const pickedProj = customerProjects.find((p) => p.id === projectId);
    onSaveQuotation(
      {
        date: now.toISOString(),
        validDays: Math.max(1, validDays),
        validUntil: until.toISOString(),
        customerId: customerId || null,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim() || undefined,
        ...(pickedProj ? { projectId: pickedProj.id, projectName: pickedProj.name } : {}),
        items,
        subtotal,
        discount: safeDiscount,
        taxRate: activeTaxRate,
        taxAmount,
        total,
        status: 'new',
        notes: notes.trim() || undefined,
      },
      editingId || undefined
    );
    resetForm();
    setTab('list');
  };

  const todayIso = new Date().toISOString().slice(0, 10);

  const normalizedQuotations = useMemo(
    () =>
      quotations.map((q) => {
        const isExpired =
          (q.status === 'new' || q.status === 'accepted') &&
          q.validUntil.slice(0, 10) < todayIso;
        return {
          ...q,
          effectiveStatus: isExpired ? ('expired' as const) : q.status,
        };
      }),
    [quotations, todayIso]
  );

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return normalizedQuotations.filter((item) => {
      const matchesStatus =
        statusFilter === 'all' || item.effectiveStatus === statusFilter;
      const matchesQ =
        !q ||
        item.customerName.toLowerCase().includes(q) ||
        String(item.quotationNumber).includes(q);
      return matchesStatus && matchesQ;
    });
  }, [normalizedQuotations, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredList.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedList = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredList.slice(start, start + pageSize);
  }, [filteredList, safePage]);

  const resolveQuotationPhone = (q: Quotation) =>
    q.customerPhone ||
    retailCustomers.find((c) => c.id === q.customerId)?.phone ||
    '';

  const handleCopyText = async (q: Quotation) => {
    try {
      await navigator.clipboard.writeText(buildQuotationWhatsAppMessage(q, settings));
      onNotify('تم نسخ نص عرض السعر للحافظة');
    } catch {
      onNotify('تعذر النسخ التلقائي — استخدم زر واتساب مباشرة', 'error');
    }
  };

  const handleExportExcel = () => {
    const rows = filteredList.map((q) => ({
      'رقم العرض': q.quotationNumber,
      العميل: q.customerName,
      التاريخ: formatDateTimeArabic(q.date),
      'صالح حتى': q.validUntil.slice(0, 10),
      الإجمالي: q.total,
      الحالة: STATUS_META[q.effectiveStatus].label,
    }));
    exportToExcel(
      rows,
      'عروض الأسعار',
      `quotations-${new Date().toISOString().slice(0, 10)}.xlsx`
    );
    onLogAction('export', 'عروض الأسعار', `تصدير ${filteredList.length} عرض سعر`);
    onNotify('تم تصدير عروض الأسعار إلى Excel');
  };

  const pickedProd = products.find((p) => p.id === pickerProductId);

  return (
    <div className="flex flex-col h-full space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">عروض الأسعار</h1>
          <p className="text-xs text-slate-500">
            إعداد عروض أسعار احترافية للعملاء والمقاولين بصلاحية محددة، ومشاركتها أو تحويلها لفاتورة بيع بضغطة واحدة
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white border border-blue-100 rounded-lg text-xs">
          <button
            type="button"
            onClick={() => setTab('list')}
            className={`px-3.5 py-1.5 font-bold rounded-md cursor-pointer ${
              tab === 'list' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            سجل العروض ({formatNumber(quotations.length)})
          </button>
          <button
            type="button"
            onClick={() => {
              resetForm();
              setTab('new');
            }}
            className={`px-3.5 py-1.5 font-bold rounded-md cursor-pointer ${
              tab === 'new' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            + إنشاء عرض سعر
          </button>
        </div>
      </div>

      {tab === 'new' ? (
        <form
          onSubmit={handleSave}
          className="flex-1 min-h-0 flex flex-col lg:flex-row gap-4 overflow-hidden"
        >
          <div className="flex-1 bg-white rounded-xl border border-blue-100 p-4 flex flex-col min-h-0 space-y-3 overflow-hidden">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs bg-[#F4F8FF] p-3 rounded-xl border border-blue-100">
              <div>
                <label className="block font-bold text-slate-700 mb-1">العميل المسجل</label>
                <select
                  value={customerId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setCustomerId(id);
                    setProjectId('');
                    const c = retailCustomers.find((x) => x.id === id);
                    if (c) {
                      setCustomerName(c.name);
                      setCustomerPhone(c.phone);
                    }
                  }}
                  className="w-full px-2.5 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">عميل جديد / نقدي</option>
                  {retailCustomers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {customerId &&
                  customerProjects.some((p) => p.customerId === customerId && p.status === 'active') && (
                    <select
                      value={projectId}
                      onChange={(e) => setProjectId(e.target.value)}
                      className="w-full mt-1.5 px-2.5 py-1.5 border border-blue-200 rounded-lg bg-white text-[11px] font-semibold text-blue-700"
                    >
                      <option value="">ربط بمشروع (اختياري)</option>
                      {customerProjects
                        .filter((p) => p.customerId === customerId && p.status === 'active')
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                    </select>
                  )}
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">اسم العميل بالعرض</label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full px-2.5 py-2 border border-slate-200 rounded-lg bg-white"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">هاتف واتساب</label>
                <input
                  type="text"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="01xxxxxxxxx"
                  className="w-full px-2.5 py-2 border border-slate-200 rounded-lg bg-white font-mono"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">صلاحية العرض (أيام)</label>
                <input
                  type="number"
                  min="1"
                  max="180"
                  value={validDays}
                  onChange={(e) => setValidDays(Math.max(1, Number(e.target.value) || 7))}
                  className="w-full px-2.5 py-2 border border-slate-200 rounded-lg bg-white font-bold tabular-nums"
                />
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
                onClick={addProductLine}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-lg cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة للعرض</span>
              </button>
            </div>

            <div className="flex-1 overflow-auto desktop-scroll border border-slate-100 rounded-xl">
              <table className="w-full text-right border-collapse text-xs">
                <thead className="bg-[#F4F8FF] text-slate-600 font-bold sticky top-0 border-b border-blue-100">
                  <tr>
                    <th className="py-2.5 px-3">الصنف</th>
                    <th className="py-2.5 px-3 text-center">الكمية</th>
                    <th className="py-2.5 px-3 text-center">السعر</th>
                    <th className="py-2.5 px-3 text-left">الإجمالي</th>
                    <th className="py-2.5 px-3 text-center">حذف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-slate-400">
                        أضف الأصناف لبناء عرض السعر.
                      </td>
                    </tr>
                  ) : (
                    items.map((it) => (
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
                              setItems((prev) =>
                                prev.map((row) =>
                                  row.productId === it.productId && row.unit === it.unit
                                    ? {
                                        ...row,
                                        quantity: q,
                                        lineTotal: Number((q * row.sellPrice).toFixed(2)),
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
                            value={it.sellPrice}
                            onChange={(e) => {
                              const p = Math.max(0, Number(e.target.value) || 0);
                              setItems((prev) =>
                                prev.map((row) =>
                                  row.productId === it.productId && row.unit === it.unit
                                    ? {
                                        ...row,
                                        sellPrice: p,
                                        lineTotal: Number((row.quantity * p).toFixed(2)),
                                      }
                                    : row
                                )
                              );
                            }}
                            className="w-24 px-2 py-1 text-center border border-slate-200 rounded font-bold tabular-nums"
                          />
                        </td>
                        <td className="py-2 px-3 text-left font-bold text-blue-700 tabular-nums">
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
                <FileText className="w-4 h-4 text-blue-600" />
                <h2 className="text-sm font-extrabold text-slate-900">
                  ملخص عرض السعر #{formatNumber(nextQuotationNumber)}
                </h2>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  خصم خاص للعرض ({currency})
                </label>
                <input
                  type="number"
                  min="0"
                  max={subtotal}
                  value={discount || ''}
                  onChange={(e) => setDiscount(Math.max(0, Number(e.target.value) || 0))}
                  placeholder="0.00"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-bold text-rose-600 tabular-nums"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">شروط وملاحظات العرض</label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="مثال: الأسعار شاملة التوصيل داخل المدينة..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              {settings.vatEnabled && (
                <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={applyVat}
                    onChange={(e) => setApplyVat(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span>إضافة ضريبة ق.م ({formatNumber(settings.vatRate)}٪)</span>
                </label>
              )}
            </div>

            <div className="pt-3 border-t border-slate-200 space-y-2">
              <div className="flex justify-between text-slate-600">
                <span>المجموع الفرعي:</span>
                <span className="font-bold tabular-nums">{formatCurrency(subtotal, currency)}</span>
              </div>
              {safeDiscount > 0 && (
                <div className="flex justify-between text-rose-600">
                  <span>الخصم:</span>
                  <span className="font-bold tabular-nums">-{formatCurrency(safeDiscount, currency)}</span>
                </div>
              )}
              {taxAmount > 0 && (
                <div className="flex justify-between text-blue-700">
                  <span>الضريبة:</span>
                  <span className="font-bold tabular-nums">+{formatCurrency(taxAmount, currency)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-extrabold pt-2 border-t border-slate-100">
                <span>الإجمالي النهائي:</span>
                <span className="text-emerald-600 tabular-nums">{formatCurrency(total, currency)}</span>
              </div>
              <button
                type="submit"
                className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white text-sm font-extrabold rounded-xl shadow-sm cursor-pointer mt-2"
              >
                حفظ عرض السعر
              </button>
            </div>
          </div>
        </form>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col space-y-3">
          <div className="bg-white rounded-xl border border-blue-100 p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative w-64">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="ابحث باسم العميل أو رقم العرض..."
                  className="w-full pr-9 pl-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as 'all' | Quotation['status']);
                  setCurrentPage(1);
                }}
                className="px-3 py-1.5 border border-slate-200 rounded-lg bg-white font-semibold"
              >
                <option value="all">كل الحالات</option>
                <option value="new">جديد</option>
                <option value="accepted">مقبول</option>
                <option value="rejected">مرفوض</option>
                <option value="expired">منتهي الصلاحية</option>
                <option value="converted">تم التحويل لفاتورة</option>
              </select>
            </div>

            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-slate-700 bg-white border border-slate-200 hover:border-blue-300 rounded-lg cursor-pointer"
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
                    <th className="py-2.5 px-4">رقم العرض</th>
                    <th className="py-2.5 px-4">العميل</th>
                    <th className="py-2.5 px-4">التاريخ</th>
                    <th className="py-2.5 px-4">صالح حتى</th>
                    <th className="py-2.5 px-4">الإجمالي</th>
                    <th className="py-2.5 px-4">الحالة</th>
                    <th className="py-2.5 px-4 text-center">إجراءات وتحويل</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedList.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        لا توجد عروض أسعار مسجلة.
                      </td>
                    </tr>
                  ) : (
                    paginatedList.map((q) => {
                      const badge = STATUS_META[q.effectiveStatus];
                      return (
                        <tr key={q.id} className="hover:bg-blue-50/40">
                          <td className="py-2.5 px-4 font-bold text-blue-700 tabular-nums">
                            #{formatNumber(q.quotationNumber)}
                          </td>
                          <td className="py-2.5 px-4 font-bold text-slate-900">
                            {q.customerName}
                            {q.customerPhone && (
                              <div className="text-[10px] font-mono text-slate-400">
                                {q.customerPhone}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-slate-500 tabular-nums">
                            {formatDateTimeArabic(q.date)}
                          </td>
                          <td className="py-2.5 px-4 text-slate-600 tabular-nums">
                            {q.validUntil.slice(0, 10)}
                          </td>
                          <td className="py-2.5 px-4 font-extrabold text-slate-900 tabular-nums">
                            {formatCurrency(q.total, currency)}
                          </td>
                          <td className="py-2.5 px-4">
                            {q.status === 'converted' ? (
                              <span className={`px-2 py-0.5 rounded font-bold text-[11px] ${badge.style}`}>
                                {badge.label} #{formatNumber(q.convertedInvoiceNumber || 0)}
                              </span>
                            ) : (
                              <select
                                value={q.effectiveStatus}
                                onChange={(e) =>
                                  onUpdateQuotationStatus(
                                    q.id,
                                    e.target.value as Quotation['status']
                                  )
                                }
                                className={`px-2 py-1 rounded font-bold text-[11px] border border-slate-200 cursor-pointer ${badge.style}`}
                              >
                                <option value="new">جديد</option>
                                <option value="accepted">مقبول</option>
                                <option value="rejected">مرفوض</option>
                                <option value="expired">منتهي</option>
                              </select>
                            )}
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="flex items-center justify-center gap-1 flex-wrap">
                              {q.status !== 'converted' && q.effectiveStatus !== 'rejected' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConvertTarget(q);
                                    setConvertPaymentMethod(q.customerId ? 'credit' : 'cash');
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] cursor-pointer"
                                >
                                  <ArrowRightLeft className="w-3 h-3" />
                                  <span>تحويل لفاتورة</span>
                                </button>
                              )}

                              <InteractiveIconButton
                                onClick={() => setWhatsappTarget(q)}
                                title="إرسال عبر واتساب"
                                className="w-7 h-7 rounded-lg text-emerald-600 hover:bg-emerald-50"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                              </InteractiveIconButton>

                              <InteractiveIconButton
                                onClick={() => setViewQuotation(q)}
                                title="معاينة وطباعة"
                                className="w-7 h-7 rounded-lg text-blue-600 hover:bg-blue-100"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </InteractiveIconButton>

                              <InteractiveIconButton
                                onClick={() => setDeleteTarget(q)}
                                title="حذف العرض"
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
              <span className="tabular-nums">إجمالي العروض: {formatNumber(filteredList.length)}</span>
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

      {/* Printable Preview & Share Modal */}
      {viewQuotation && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-2xl w-full max-w-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="no-print px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                عرض سعر #{formatNumber(viewQuotation.quotationNumber)}
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={paperSize}
                  onChange={(e) => setPaperSize(e.target.value as InvoicePaperSize)}
                  aria-label="مقاس الطباعة"
                  className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-700"
                >
                  <option value="a4">A4 قياسي</option>
                  <option value="a5">A5 نصفي</option>
                  <option value="80mm">حراري 80mm</option>
                  <option value="58mm">حراري 58mm</option>
                </select>
                <button
                  type="button"
                  onClick={() => handleCopyText(viewQuotation)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-white border border-slate-200 text-slate-700 rounded-lg text-xs font-bold cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>نسخ النص</span>
                </button>
                <button
                  type="button"
                  onClick={() => setWhatsappTarget(viewQuotation)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>إرسال واتساب</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-bold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>طباعة</span>
                </button>
                <InteractiveIconButton
                  onClick={() => setViewQuotation(null)}
                  className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
                >
                  <X className="w-4 h-4" />
                </InteractiveIconButton>
              </div>
            </div>

            <div
              data-paper={paperSize}
              className={`p-6 printable-section space-y-4 text-xs overflow-y-auto desktop-scroll ${
                paperSize === '58mm'
                  ? 'max-w-[260px] mx-auto w-full'
                  : paperSize === '80mm'
                  ? 'max-w-[340px] mx-auto w-full'
                  : paperSize === 'a5'
                  ? 'max-w-lg mx-auto w-full'
                  : ''
              }`}
            >
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div className="flex items-center gap-2.5">
                  <StoreLogo logoUrl={settings.logoUrl} className="w-11 h-11" />
                  <div>
                    <div className="font-extrabold text-sm text-slate-900">{settings.storeName}</div>
                    <div className="text-slate-500">{settings.address} · {settings.phone}</div>
                  </div>
                </div>
                <div className="text-left">
                  <div className="font-extrabold text-blue-700 text-base">عرض سعر رسمي</div>
                  <div className="tabular-nums text-slate-500">
                    #{formatNumber(viewQuotation.quotationNumber)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3 rounded-xl">
                <div>
                  <span className="text-slate-500">موجّه إلى: </span>
                  <span className="font-bold text-slate-900">{viewQuotation.customerName}</span>
                </div>
                <div className="text-left tabular-nums">
                  <span className="text-slate-500">تاريخ الإصدار: </span>
                  <span className="font-bold">{viewQuotation.date.slice(0, 10)}</span>
                </div>
                <div>
                  <span className="text-slate-500">صالح لمدة: </span>
                  <span className="font-bold tabular-nums">{formatNumber(viewQuotation.validDays)} أيام</span>
                </div>
                <div className="text-left tabular-nums">
                  <span className="text-slate-500">ينتهي في: </span>
                  <span className="font-bold">{viewQuotation.validUntil.slice(0, 10)}</span>
                </div>
              </div>

              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2">الصنف</th>
                    <th className="py-2 text-center">الكمية</th>
                    <th className="py-2 text-center">سعر الوحدة</th>
                    <th className="py-2 text-left">الإجمالي</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {viewQuotation.items.map((it, idx) => (
                    <tr key={`${it.productId}-${idx}`}>
                      <td className="py-2 font-semibold">{it.name} ({it.unit})</td>
                      <td className="py-2 text-center tabular-nums">{formatNumber(it.quantity)}</td>
                      <td className="py-2 text-center tabular-nums">{formatCurrency(it.sellPrice, currency)}</td>
                      <td className="py-2 text-left font-bold tabular-nums">{formatCurrency(it.lineTotal, currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="pt-3 border-t border-slate-200 space-y-1">
                <div className="flex justify-between text-slate-600">
                  <span>المجموع الفرعي:</span>
                  <span className="font-bold tabular-nums">{formatCurrency(viewQuotation.subtotal, currency)}</span>
                </div>
                {viewQuotation.discount > 0 && (
                  <div className="flex justify-between text-rose-600">
                    <span>الخصم:</span>
                    <span className="font-bold tabular-nums">-{formatCurrency(viewQuotation.discount, currency)}</span>
                  </div>
                )}
                {Number(viewQuotation.taxAmount) > 0 && (
                  <div className="flex justify-between text-blue-700">
                    <span>الضريبة ({formatNumber(viewQuotation.taxRate || 0)}٪):</span>
                    <span className="font-bold tabular-nums">+{formatCurrency(Number(viewQuotation.taxAmount), currency)}</span>
                  </div>
                )}
                <div className="flex justify-between text-base font-extrabold text-emerald-700 pt-1">
                  <span>إجمالي عرض السعر:</span>
                  <span className="tabular-nums">{formatCurrency(viewQuotation.total, currency)}</span>
                </div>
                {viewQuotation.notes && (
                  <div className="pt-2 text-slate-500">ملاحظات: {viewQuotation.notes}</div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Convert to Sales Invoice Modal */}
      {convertTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-xl w-full max-w-sm overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                تحويل العرض #{formatNumber(convertTarget.quotationNumber)} إلى فاتورة بيع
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
                سيتم خصم الكميات من المخزون وإنشاء فاتورة بيع للعميل{' '}
                <strong className="text-slate-900">{convertTarget.customerName}</strong> بمبلغ{' '}
                <strong className="text-emerald-700">
                  {formatCurrency(convertTarget.total, currency)}
                </strong>
                .
              </p>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConvertPaymentMethod('cash')}
                  className={`py-2 rounded-lg font-bold border cursor-pointer ${
                    convertPaymentMethod === 'cash'
                      ? 'border-blue-600 bg-blue-50 text-blue-700'
                      : 'border-slate-200 text-slate-600'
                  }`}
                >
                  نقدي (كاش)
                </button>
                <button
                  type="button"
                  disabled={!convertTarget.customerId}
                  onClick={() => setConvertPaymentMethod('credit')}
                  className={`py-2 rounded-lg font-bold border cursor-pointer disabled:opacity-40 ${
                    convertPaymentMethod === 'credit'
                      ? 'border-amber-600 bg-amber-50 text-amber-700'
                      : 'border-slate-200 text-slate-600'
                  }`}
                >
                  آجل (على الحساب)
                </button>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConvertTarget(null)}
                  className="px-4 py-2 font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onConvertQuotationToInvoice(convertTarget.id, convertPaymentMethod);
                    setConvertTarget(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-5 py-2 font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>تأكيد التحويل</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={deleteTarget !== null}
        title="حذف عرض سعر"
        message={
          deleteTarget
            ? `هل أنت متأكد من حذف عرض السعر رقم #${deleteTarget.quotationNumber}؟`
            : ''
        }
        onConfirm={() => {
          if (deleteTarget) onDeleteQuotation(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />

      <WhatsAppSendModal
        open={Boolean(whatsappTarget)}
        title={
          whatsappTarget
            ? `إرسال عرض سعر #${formatNumber(whatsappTarget.quotationNumber)} عبر واتساب`
            : 'إرسال عبر واتساب'
        }
        initialPhone={whatsappTarget ? resolveQuotationPhone(whatsappTarget) : ''}
        initialMessage={
          whatsappTarget ? buildQuotationWhatsAppMessage(whatsappTarget, settings) : ''
        }
        onClose={() => setWhatsappTarget(null)}
        onNotify={onNotify}
      />
    </div>
  );
};
