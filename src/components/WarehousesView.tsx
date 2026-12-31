import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  Eye,
  Plus,
  Printer,
  Search,
  Trash2,
  Warehouse as WarehouseIcon,
  X,
} from 'lucide-react';
import { CATEGORY_MAP } from '../data/seedData';
import {
  AuditLogEntry,
  Product,
  StockTransfer,
  StockTransferItem,
  StoreSettings,
  Warehouse,
} from '../types/store';
import { exportToExcel } from '../utils/excel';
import { formatDateTimeArabic, formatNumber } from '../utils/formatters';
import { ConfirmModal } from './ConfirmModal';
import { InteractiveIconButton } from './InteractiveIconButton';
import { useUnsavedChangesGuard } from '../utils/navigationGuard';

interface WarehousesViewProps {
  products: Product[];
  warehouses: Warehouse[];
  warehouseStocks: Record<string, Record<string, number>>;
  transfers: StockTransfer[];
  nextTransferNumber: number;
  settings: StoreSettings;
  onAddWarehouse: (w: Omit<Warehouse, 'id'>) => void;
  onUpdateWarehouse: (w: Warehouse) => void;
  onDeleteWarehouse: (id: string) => void;
  onCreateTransfer: (
    payload: Omit<StockTransfer, 'id' | 'transferNumber' | 'createdBy'>
  ) => void;
  onDeleteTransfer: (id: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  onLogAction: (
    action: AuditLogEntry['action'],
    entity: string,
    details: string
  ) => void;
}

const WH_TYPE_LABELS: Record<Warehouse['type'], string> = {
  main: 'مخزن رئيسي',
  showroom: 'معرض / صالة بيع',
  branch: 'مخزن فرعي',
};

const PAGE_SIZE = 8;

export const WarehousesView: React.FC<WarehousesViewProps> = ({
  products,
  warehouses,
  warehouseStocks,
  transfers,
  nextTransferNumber,
  settings,
  onAddWarehouse,
  onUpdateWarehouse,
  onDeleteWarehouse,
  onCreateTransfer,
  onDeleteTransfer,
  onNotify,
  onLogAction,
}) => {
  const [subTab, setSubTab] = useState<'transfer' | 'balances' | 'warehouses'>(
    'transfer'
  );

  // Transfer builder state
  const [fromWhId, setFromWhId] = useState(warehouses[0]?.id || 'wh-main');
  const [toWhId, setToWhId] = useState(warehouses[1]?.id || warehouses[0]?.id || '');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [qtyInput, setQtyInput] = useState('1');
  const [draftItems, setDraftItems] = useState<StockTransferItem[]>([]);
  const [transferNote, setTransferNote] = useState('');

  // Warehouse modal state
  const [whModalOpen, setWhModalOpen] = useState(false);

  useUnsavedChangesGuard(draftItems.length > 0 || whModalOpen);
  const [editingWh, setEditingWh] = useState<Warehouse | null>(null);
  const [whForm, setWhForm] = useState<Omit<Warehouse, 'id'>>({
    name: '',
    type: 'branch',
    location: '',
    manager: '',
  });

  // Table search/sort/pagination
  const [search, setSearch] = useState('');
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);

  const [previewTransfer, setPreviewTransfer] = useState<StockTransfer | null>(null);
  const [deleteWhTarget, setDeleteWhTarget] = useState<Warehouse | null>(null);
  const [deleteTrfTarget, setDeleteTrfTarget] = useState<StockTransfer | null>(null);

  const getWhStock = (whId: string, prodId: string): number =>
    (warehouseStocks[whId] || {})[prodId] ?? 0;

  const handleAddDraftItem = () => {
    const prod = products.find((p) => p.id === selectedProductId);
    if (!prod) {
      onNotify('يرجى اختيار الصنف', 'error');
      return;
    }
    const qty = Math.max(0, Number(qtyInput) || 0);
    if (qty <= 0) {
      onNotify('يرجى إدخال كمية صحيحة أكبر من صفر', 'error');
      return;
    }
    const available = getWhStock(fromWhId, prod.id);
    const alreadyInDraft =
      draftItems.find((i) => i.productId === prod.id)?.quantity || 0;
    if (qty + alreadyInDraft > available) {
      onNotify(
        `الرصيد المتاح بالمخزن المرسل هو ${formatNumber(available)} ${prod.unit} فقط`,
        'error'
      );
      return;
    }

    setDraftItems((prev) => {
      const existing = prev.find((i) => i.productId === prod.id);
      if (existing) {
        return prev.map((i) =>
          i.productId === prod.id ? { ...i, quantity: i.quantity + qty } : i
        );
      }
      return [
        ...prev,
        {
          productId: prod.id,
          name: prod.name,
          unit: prod.unit,
          quantity: qty,
        },
      ];
    });
    setSelectedProductId('');
    setQtyInput('1');
  };

  const handleSubmitTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromWhId || !toWhId || fromWhId === toWhId) {
      onNotify('يجب اختيار مخزنين مختلفين لإتمام التحويل', 'error');
      return;
    }
    if (draftItems.length === 0) {
      onNotify('أضف صنفاً واحداً على الأقل للتحويل', 'error');
      return;
    }
    const fromWh = warehouses.find((w) => w.id === fromWhId);
    const toWh = warehouses.find((w) => w.id === toWhId);
    if (!fromWh || !toWh) return;

    onCreateTransfer({
      date: new Date().toISOString(),
      fromWarehouseId: fromWh.id,
      fromWarehouseName: fromWh.name,
      toWarehouseId: toWh.id,
      toWarehouseName: toWh.name,
      items: draftItems,
      note: transferNote.trim(),
    });

    setDraftItems([]);
    setTransferNote('');
  };

  const handleSaveWarehouse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!whForm.name.trim()) {
      onNotify('يرجى إدخال اسم المخزن', 'error');
      return;
    }
    if (editingWh) {
      onUpdateWarehouse({ ...whForm, id: editingWh.id });
    } else {
      onAddWarehouse(whForm);
    }
    setWhModalOpen(false);
  };

  const filteredTransfers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = transfers.filter((t) => {
      if (!q) return true;
      return (
        String(t.transferNumber).includes(q) ||
        t.fromWarehouseName.toLowerCase().includes(q) ||
        t.toWarehouseName.toLowerCase().includes(q) ||
        t.items.some((i) => i.name.toLowerCase().includes(q))
      );
    });
    return [...list].sort((a, b) => {
      const cmp = new Date(a.date).getTime() - new Date(b.date).getTime();
      return sortAsc ? cmp : -cmp;
    });
  }, [transfers, search, sortAsc]);

  const filteredBalances = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter(
      (p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q)
    );
  }, [products, search]);

  const activeTotal =
    subTab === 'balances' ? filteredBalances.length : filteredTransfers.length;
  const totalPages = Math.max(1, Math.ceil(activeTotal / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  const pagedTransfers = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredTransfers.slice(start, start + PAGE_SIZE);
  }, [filteredTransfers, safePage]);

  const pagedBalances = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredBalances.slice(start, start + PAGE_SIZE);
  }, [filteredBalances, safePage]);

  const handleExportExcel = () => {
    if (subTab === 'balances') {
      const rows = filteredBalances.map((p) => {
        const entry: Record<string, unknown> = {
          الباركود: p.barcode,
          'اسم الصنف': p.name,
          القسم: CATEGORY_MAP[p.category].shortLabel,
        };
        warehouses.forEach((w) => {
          entry[w.name] = getWhStock(w.id, p.id);
        });
        entry['الإجمالي'] = p.stock;
        return entry;
      });
      exportToExcel(rows, 'أرصدة المخازن', 'warehouse-balances.xlsx');
      onLogAction('export', 'المخازن والتحويلات', `تصدير أرصدة ${rows.length} صنف بالمخازن`);
      onNotify('تم تصدير أرصدة المخازن إلى Excel');
    } else {
      const rows = filteredTransfers.map((t) => ({
        'رقم الإذن': t.transferNumber,
        التاريخ: formatDateTimeArabic(t.date),
        'من مخزن': t.fromWarehouseName,
        'إلى مخزن': t.toWarehouseName,
        'عدد الأصناف': t.items.length,
        المسؤول: t.createdBy,
        ملاحظات: t.note || '',
      }));
      exportToExcel(rows, 'سجل التحويلات المخزنية', 'stock-transfers.xlsx');
      onLogAction('export', 'المخازن والتحويلات', `تصدير ${rows.length} إذن تحويل`);
      onNotify('تم تصدير سجل التحويلات إلى Excel');
    }
  };

  return (
    <div className="flex flex-col h-full space-y-4 overflow-y-auto desktop-scroll pl-1">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            المخازن والتحويلات المخزنية
          </h1>
          <p className="text-xs text-slate-500">
            إدارة الفروع والمخازن المتعددة ونقل الأصناف بينها ومتابعة رصيد كل صنف في كل مخزن
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
          >
            <Download className="w-4 h-4 text-emerald-600" />
            <span>تصدير Excel</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingWh(null);
              setWhForm({ name: '', type: 'branch', location: '', manager: '' });
              setWhModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة مخزن جديد</span>
          </button>
        </div>
      </div>

      {/* Sub Tabs */}
      <div className="bg-white rounded-xl border border-blue-100 p-2 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-lg text-xs">
          <button
            type="button"
            onClick={() => {
              setSubTab('transfer');
              setPage(1);
            }}
            className={`px-3.5 py-1.5 font-bold rounded-md inline-flex items-center gap-1.5 cursor-pointer ${
              subTab === 'transfer'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600'
            }`}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>تحويل بين المخازن</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSubTab('balances');
              setPage(1);
            }}
            className={`px-3.5 py-1.5 font-bold rounded-md cursor-pointer ${
              subTab === 'balances'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600'
            }`}
          >
            أرصدة الأصناف بكل مخزن
          </button>
          <button
            type="button"
            onClick={() => {
              setSubTab('warehouses');
              setPage(1);
            }}
            className={`px-3.5 py-1.5 font-bold rounded-md inline-flex items-center gap-1.5 cursor-pointer ${
              subTab === 'warehouses'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600'
            }`}
          >
            <WarehouseIcon className="w-3.5 h-3.5" />
            <span>قائمة المخازن ({formatNumber(warehouses.length)})</span>
          </button>
        </div>

        <span className="text-xs font-bold text-slate-500 px-2 tabular-nums">
          إذن تحويل قادم: <strong className="text-blue-700">#{formatNumber(nextTransferNumber)}</strong>
        </span>
      </div>

      {subTab === 'transfer' && (
        <>
          {/* Transfer Builder Form */}
          <form
            onSubmit={handleSubmitTransfer}
            className="bg-white rounded-xl border border-blue-100 p-4 space-y-3 text-xs shrink-0"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  من مخزن (المُرسل)
                </label>
                <select
                  value={fromWhId}
                  onChange={(e) => {
                    setFromWhId(e.target.value);
                    setDraftItems([]);
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-bold"
                >
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  إلى مخزن (المُستلم)
                </label>
                <select
                  value={toWhId}
                  onChange={(e) => setToWhId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-bold"
                >
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">ملاحظات التحويل</label>
                <input
                  type="text"
                  value={transferNote}
                  onChange={(e) => setTransferNote(e.target.value)}
                  placeholder="مثال: تغذية صالة المعرض"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end pt-1">
              <div className="sm:col-span-7">
                <label className="block font-semibold text-slate-700 mb-1">الصنف المراد نقله</label>
                <select
                  value={selectedProductId}
                  onChange={(e) => setSelectedProductId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">-- اختر الصنف --</option>
                  {products.map((p) => {
                    const avail = getWhStock(fromWhId, p.id);
                    return (
                      <option key={p.id} value={p.id} disabled={avail <= 0}>
                        {p.name} — المتاح: {formatNumber(avail)} {p.unit}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div className="sm:col-span-3">
                <label className="block font-semibold text-slate-700 mb-1">الكمية</label>
                <input
                  type="number"
                  min="1"
                  value={qtyInput}
                  onChange={(e) => setQtyInput(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-bold tabular-nums"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="button"
                  onClick={handleAddDraftItem}
                  className="w-full py-2 px-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>إضافة</span>
                </button>
              </div>
            </div>

            {draftItems.length > 0 && (
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-right border-collapse">
                  <thead className="bg-slate-50 font-bold">
                    <tr>
                      <th className="py-1.5 px-3">الصنف</th>
                      <th className="py-1.5 px-3">الكمية المنقولة</th>
                      <th className="py-1.5 px-3 text-center">إزالة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {draftItems.map((item) => (
                      <tr key={item.productId}>
                        <td className="py-1.5 px-3 font-semibold">{item.name}</td>
                        <td className="py-1.5 px-3 font-bold text-blue-700 tabular-nums">
                          {formatNumber(item.quantity)} {item.unit}
                        </td>
                        <td className="py-1.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              setDraftItems((prev) =>
                                prev.filter((x) => x.productId !== item.productId)
                              )
                            }
                            className="text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={draftItems.length === 0 || fromWhId === toWhId}
                className="inline-flex items-center gap-2 px-5 py-2 font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 rounded-lg cursor-pointer"
              >
                <ArrowLeftRight className="w-4 h-4" />
                <span>اعتماد التحويل المخزني</span>
              </button>
            </div>
          </form>

          {/* Transfers History Table */}
          <div className="bg-white rounded-xl border border-blue-100 flex flex-col overflow-hidden flex-1 min-h-[250px]">
            <div className="p-3 border-b border-slate-100 flex items-center justify-between gap-3 text-xs">
              <div className="relative w-64">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="بحث برقم الإذن، المخزن، أو الصنف..."
                  className="w-full pr-9 pl-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="flex-1 overflow-auto desktop-scroll">
              <table className="w-full text-right border-collapse text-xs">
                <thead className="bg-[#F4F8FF] text-slate-600 font-bold sticky top-0 border-b border-blue-100">
                  <tr>
                    <th className="py-2.5 px-4">رقم الإذن</th>
                    <th className="py-2.5 px-4">
                      <button
                        type="button"
                        onClick={() => setSortAsc((v) => !v)}
                        className="inline-flex items-center gap-1 cursor-pointer hover:text-blue-700"
                      >
                        <span>التاريخ</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-2.5 px-4">من مخزن</th>
                    <th className="py-2.5 px-4">إلى مخزن</th>
                    <th className="py-2.5 px-4 text-center">الأصناف</th>
                    <th className="py-2.5 px-4">ملاحظات</th>
                    <th className="py-2.5 px-4 text-center">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedTransfers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        لا توجد تحويلات مسجلة.
                      </td>
                    </tr>
                  ) : (
                    pagedTransfers.map((t) => (
                      <tr key={t.id} className="hover:bg-blue-50/40">
                        <td className="py-2.5 px-4 font-bold text-blue-700 tabular-nums">
                          #{formatNumber(t.transferNumber)}
                        </td>
                        <td className="py-2.5 px-4 text-slate-500 tabular-nums">
                          {formatDateTimeArabic(t.date)}
                        </td>
                        <td className="py-2.5 px-4 font-semibold text-rose-700">
                          {t.fromWarehouseName}
                        </td>
                        <td className="py-2.5 px-4 font-semibold text-emerald-700">
                          {t.toWarehouseName}
                        </td>
                        <td className="py-2.5 px-4 text-center tabular-nums">
                          {formatNumber(t.items.length)} صنف
                        </td>
                        <td className="py-2.5 px-4 text-slate-500">{t.note || '—'}</td>
                        <td className="py-2.5 px-4">
                          <div className="flex items-center justify-center gap-1">
                            <InteractiveIconButton
                              onClick={() => setPreviewTransfer(t)}
                              title="طباعة إذن التحويل"
                              className="w-8 h-8 rounded-lg text-blue-600 hover:bg-blue-100"
                            >
                              <Eye className="w-4 h-4" />
                            </InteractiveIconButton>
                            <InteractiveIconButton
                              onClick={() => setDeleteTrfTarget(t)}
                              title="حذف وعكس التحويل"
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

            <div className="px-4 py-2.5 border-t border-slate-100 bg-[#F8FAFF] flex items-center justify-between text-xs text-slate-600">
              <span className="tabular-nums">
                السجلات: <strong>{formatNumber(filteredTransfers.length)}</strong> · صفحة{' '}
                <strong>{formatNumber(safePage)}</strong> من{' '}
                <strong>{formatNumber(totalPages)}</strong>
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                  <span>السابق</span>
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>التالي</span>
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {subTab === 'balances' && (
        <div className="bg-white rounded-xl border border-blue-100 flex flex-col overflow-hidden flex-1 min-h-[300px]">
          <div className="p-3 border-b border-slate-100 flex items-center justify-between gap-3 text-xs">
            <div className="relative w-64">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="بحث باسم الصنف أو الباركود..."
                className="w-full pr-9 pl-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="flex-1 overflow-auto desktop-scroll">
            <table className="w-full text-right border-collapse text-xs">
              <thead className="bg-[#F4F8FF] text-slate-600 font-bold sticky top-0 border-b border-blue-100">
                <tr>
                  <th className="py-2.5 px-3">الباركود</th>
                  <th className="py-2.5 px-3">اسم الصنف</th>
                  {warehouses.map((w) => (
                    <th key={w.id} className="py-2.5 px-3 text-center">
                      {w.name}
                    </th>
                  ))}
                  <th className="py-2.5 px-3 text-center text-blue-700">الإجمالي</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagedBalances.map((p) => (
                  <tr key={p.id} className="hover:bg-blue-50/40">
                    <td className="py-2.5 px-3 font-mono text-slate-500 tabular-nums">
                      {p.barcode}
                    </td>
                    <td className="py-2.5 px-3 font-bold text-slate-900">
                      {p.name}{' '}
                      <span className="text-[10px] font-normal text-slate-400">
                        ({p.unit})
                      </span>
                    </td>
                    {warehouses.map((w) => {
                      const q = getWhStock(w.id, p.id);
                      return (
                        <td
                          key={w.id}
                          className={`py-2.5 px-3 text-center tabular-nums font-bold ${
                            q === 0 ? 'text-slate-300' : 'text-slate-800'
                          }`}
                        >
                          {formatNumber(q)}
                        </td>
                      );
                    })}
                    <td className="py-2.5 px-3 text-center font-extrabold text-blue-700 tabular-nums">
                      {formatNumber(p.stock)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-2.5 border-t border-slate-100 bg-[#F8FAFF] flex items-center justify-between text-xs text-slate-600">
            <span className="tabular-nums">
              الأصناف: <strong>{formatNumber(filteredBalances.length)}</strong> · صفحة{' '}
              <strong>{formatNumber(safePage)}</strong> من{' '}
              <strong>{formatNumber(totalPages)}</strong>
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
                <span>السابق</span>
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>التالي</span>
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {subTab === 'warehouses' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {warehouses.map((w) => {
            const whMap = warehouseStocks[w.id] || {};
            const totalUnits = Object.values(whMap).reduce((s, q) => s + q, 0);
            const activeSkus = Object.values(whMap).filter((q) => q > 0).length;
            return (
              <div
                key={w.id}
                className="bg-white rounded-xl border border-blue-100 p-4 flex flex-col justify-between space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="inline-block px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-bold mb-1">
                      {WH_TYPE_LABELS[w.type]}
                    </span>
                    <h3 className="text-sm font-extrabold text-slate-900">{w.name}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">{w.location}</p>
                    <p className="text-xs text-slate-600 mt-1">
                      أمين المخزن: <strong>{w.manager}</strong>
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <InteractiveIconButton
                      onClick={() => {
                        setEditingWh(w);
                        setWhForm({
                          name: w.name,
                          type: w.type,
                          location: w.location,
                          manager: w.manager,
                        });
                        setWhModalOpen(true);
                      }}
                      title="تعديل المخزن"
                      className="w-8 h-8 rounded-lg text-blue-600 hover:bg-blue-50"
                    >
                      <Edit3 className="w-4 h-4" />
                    </InteractiveIconButton>
                    {warehouses.length > 1 && (
                      <InteractiveIconButton
                        onClick={() => setDeleteWhTarget(w)}
                        title="حذف المخزن"
                        rippleColor="bg-rose-400/40"
                        className="w-8 h-8 rounded-lg text-rose-500 hover:bg-rose-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </InteractiveIconButton>
                    )}
                  </div>
                </div>

                <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs tabular-nums">
                  <span className="text-slate-500">
                    أصناف متوفرة: <strong className="text-slate-800">{formatNumber(activeSkus)}</strong>
                  </span>
                  <span className="text-slate-500">
                    إجمالي الوحدات:{' '}
                    <strong className="text-emerald-700">{formatNumber(totalUnits)}</strong>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add/Edit Warehouse Modal */}
      {whModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {editingWh ? 'تعديل بيانات المخزن' : 'إضافة مخزن جديد'}
              </h3>
              <InteractiveIconButton
                onClick={() => setWhModalOpen(false)}
                className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
              >
                <X className="w-4 h-4" />
              </InteractiveIconButton>
            </div>
            <form onSubmit={handleSaveWarehouse} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">اسم المخزن</label>
                <input
                  type="text"
                  required
                  value={whForm.name}
                  onChange={(e) => setWhForm({ ...whForm, name: e.target.value })}
                  placeholder="مثال: مخزن التجمع الخامس"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">النوع</label>
                <select
                  value={whForm.type}
                  onChange={(e) =>
                    setWhForm({ ...whForm, type: e.target.value as Warehouse['type'] })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="main">مخزن رئيسي</option>
                  <option value="showroom">معرض / صالة بيع</option>
                  <option value="branch">مخزن فرعي</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">العنوان / الموقع</label>
                <input
                  type="text"
                  value={whForm.location}
                  onChange={(e) => setWhForm({ ...whForm, location: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">المسؤول / أمين المخزن</label>
                <input
                  type="text"
                  value={whForm.manager}
                  onChange={(e) => setWhForm({ ...whForm, manager: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setWhModalOpen(false)}
                  className="px-4 py-2 font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                >
                  حفظ المخزن
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Transfer Voucher Modal */}
      {previewTransfer && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-2xl w-full max-w-xl overflow-hidden flex flex-col">
            <div className="no-print px-5 py-3 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900">
                إذن تحويل مخزني #{formatNumber(previewTransfer.transferNumber)}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>طباعة</span>
                </button>
                <InteractiveIconButton
                  onClick={() => setPreviewTransfer(null)}
                  className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
                >
                  <X className="w-4 h-4" />
                </InteractiveIconButton>
              </div>
            </div>

            <div className="printable-section p-6 text-xs space-y-4">
              <div className="flex items-start justify-between border-b-2 border-blue-600 pb-3">
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">
                    {settings.storeName}
                  </h2>
                  <p className="text-slate-500">{settings.address}</p>
                </div>
                <div className="text-left">
                  <div className="font-extrabold text-blue-700 text-sm">
                    إذن نقل وتحويل مخزني #{formatNumber(previewTransfer.transferNumber)}
                  </div>
                  <div className="text-slate-500 tabular-nums">
                    {formatDateTimeArabic(previewTransfer.date)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div>
                  <span className="text-slate-500">من مخزن:</span>
                  <div className="font-bold text-rose-700">
                    {previewTransfer.fromWarehouseName}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">إلى مخزن:</span>
                  <div className="font-bold text-emerald-700">
                    {previewTransfer.toWarehouseName}
                  </div>
                </div>
              </div>

              <table className="w-full text-right border-collapse border border-slate-200">
                <thead className="bg-slate-100 font-bold">
                  <tr>
                    <th className="py-2 px-3 border border-slate-200">الصنف</th>
                    <th className="py-2 px-3 border border-slate-200">الكمية المنقولة</th>
                  </tr>
                </thead>
                <tbody>
                  {previewTransfer.items.map((i) => (
                    <tr key={i.productId}>
                      <td className="py-1.5 px-3 border border-slate-200 font-semibold">
                        {i.name}
                      </td>
                      <td className="py-1.5 px-3 border border-slate-200 font-bold tabular-nums">
                        {formatNumber(i.quantity)} {i.unit}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {previewTransfer.note && (
                <div>
                  <strong>ملاحظات:</strong> {previewTransfer.note}
                </div>
              )}

              <div className="pt-6 grid grid-cols-2 gap-8 text-center text-slate-600">
                <div className="border-t border-dashed border-slate-300 pt-2">
                  توقيع أمين المخزن المرسل
                </div>
                <div className="border-t border-dashed border-slate-300 pt-2">
                  توقيع أمين المخزن المستلم
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteWhTarget)}
        title="تأكيد حذف مخزن"
        message={
          deleteWhTarget
            ? `هل أنت متأكد من حذف "${deleteWhTarget.name}"؟ تأكد أولاً من عدم وجود أرصدة داخله.`
            : ''
        }
        confirmLabel="نعم، احذف"
        onConfirm={() => {
          if (deleteWhTarget) {
            onDeleteWarehouse(deleteWhTarget.id);
            setDeleteWhTarget(null);
          }
        }}
        onCancel={() => setDeleteWhTarget(null)}
      />

      <ConfirmModal
        open={Boolean(deleteTrfTarget)}
        title="تأكيد حذف التحويل المخزني"
        message={
          deleteTrfTarget
            ? `هل أنت متأكد من حذف إذن التحويل #${formatNumber(
                deleteTrfTarget.transferNumber
              )} وإرجاع الكميات للمخزن المرسل؟`
            : ''
        }
        confirmLabel="نعم، احذف واعكس"
        onConfirm={() => {
          if (deleteTrfTarget) {
            onDeleteTransfer(deleteTrfTarget.id);
            setDeleteTrfTarget(null);
          }
        }}
        onCancel={() => setDeleteTrfTarget(null)}
      />
    </div>
  );
};
