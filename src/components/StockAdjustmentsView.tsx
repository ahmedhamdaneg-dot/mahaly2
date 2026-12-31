import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  AuditLogEntry,
  Product,
  StockAdjustment,
  StockAdjustmentItem,
  StocktakeSession,
  StoreSettings,
  Warehouse,
} from '../types/store';
import { exportToExcel } from '../utils/excel';
import {
  formatCurrency,
  formatDateTimeArabic,
  formatNumber,
} from '../utils/formatters';
import { ConfirmModal } from './ConfirmModal';
import { InteractiveIconButton } from './InteractiveIconButton';
import { useUnsavedChangesGuard } from '../utils/navigationGuard';

interface StockAdjustmentsViewProps {
  products: Product[];
  warehouses: Warehouse[];
  warehouseStocks: Record<string, Record<string, number>>;
  stocktakes: StocktakeSession[];
  adjustments: StockAdjustment[];
  nextAdjustmentNumber: number;
  initialStocktakeId?: string | null;
  settings: StoreSettings;
  onCreateAdjustment: (
    payload: Omit<StockAdjustment, 'id' | 'adjustmentNumber' | 'createdBy'>
  ) => void;
  onDeleteAdjustment: (id: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  onLogAction: (
    action: AuditLogEntry['action'],
    entity: string,
    details: string
  ) => void;
}

const PAGE_SIZE = 8;

export const StockAdjustmentsView: React.FC<StockAdjustmentsViewProps> = ({
  products,
  warehouses,
  warehouseStocks,
  stocktakes,
  adjustments,
  nextAdjustmentNumber,
  initialStocktakeId,
  settings,
  onCreateAdjustment,
  onDeleteAdjustment,
  onNotify,
  onLogAction,
}) => {
  const currency = settings.currency;
  const pendingStocktakes = useMemo(
    () => stocktakes.filter((s) => s.status === 'pending'),
    [stocktakes]
  );

  const [mode, setMode] = useState<'from_stocktake' | 'manual'>(
    initialStocktakeId ? 'from_stocktake' : 'from_stocktake'
  );
  const [selectedStocktakeId, setSelectedStocktakeId] = useState<string>(
    initialStocktakeId || pendingStocktakes[0]?.id || ''
  );

  // Manual mode state
  const [warehouseId, setWarehouseId] = useState<string>(
    warehouses[0]?.id || 'wh-main'
  );
  const [selectedProdId, setSelectedProdId] = useState<string>('');
  const [adjustedQtyInput, setAdjustedQtyInput] = useState<string>('');
  const [manualItems, setManualItems] = useState<StockAdjustmentItem[]>([]);
  const [reason, setReason] = useState('تسوية فروقات جرد دوري');

  useUnsavedChangesGuard(manualItems.length > 0);

  // History filters
  const [search, setSearch] = useState('');
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);

  const [previewAdj, setPreviewAdj] = useState<StockAdjustment | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StockAdjustment | null>(null);

  useEffect(() => {
    if (initialStocktakeId) {
      setMode('from_stocktake');
      setSelectedStocktakeId(initialStocktakeId);
    }
  }, [initialStocktakeId]);

  const selectedStocktake = useMemo(
    () => pendingStocktakes.find((s) => s.id === selectedStocktakeId) || null,
    [pendingStocktakes, selectedStocktakeId]
  );

  const stocktakeVarianceItems: StockAdjustmentItem[] = useMemo(() => {
    if (!selectedStocktake) return [];
    return selectedStocktake.items
      .filter((i) => i.diffQty !== 0)
      .map((i) => ({
        productId: i.productId,
        name: i.name,
        unit: i.unit,
        bookQty: i.bookQty,
        adjustedQty: i.countedQty,
        diffQty: i.diffQty,
        unitCost: i.unitCost,
        diffValue: i.diffValue,
      }));
  }, [selectedStocktake]);

  const handleAddManualLine = () => {
    const prod = products.find((p) => p.id === selectedProdId);
    if (!prod) {
      onNotify('يرجى اختيار الصنف أولاً', 'error');
      return;
    }
    const newQty = Math.max(0, Number(adjustedQtyInput) || 0);
    const bookQty = (warehouseStocks[warehouseId] || {})[prod.id] ?? 0;
    const diffQty = newQty - bookQty;
    if (diffQty === 0) {
      onNotify('الكمية المعدلة مطابقة للرصيد الدفتري بالفعل', 'error');
      return;
    }
    const line: StockAdjustmentItem = {
      productId: prod.id,
      name: prod.name,
      unit: prod.unit,
      bookQty,
      adjustedQty: newQty,
      diffQty,
      unitCost: prod.purchasePrice,
      diffValue: Number((diffQty * prod.purchasePrice).toFixed(2)),
    };
    setManualItems((prev) => [
      ...prev.filter((i) => i.productId !== prod.id),
      line,
    ]);
    setSelectedProdId('');
    setAdjustedQtyInput('');
  };

  const handleApproveAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      onNotify('يرجى كتابة قيد وسبب التسوية الجردية', 'error');
      return;
    }

    if (mode === 'from_stocktake') {
      if (!selectedStocktake) {
        onNotify('لا يوجد محضر جرد محدد للتسوية', 'error');
        return;
      }
      const itemsToApply =
        stocktakeVarianceItems.length > 0
          ? stocktakeVarianceItems
          : selectedStocktake.items.map((i) => ({
              productId: i.productId,
              name: i.name,
              unit: i.unit,
              bookQty: i.bookQty,
              adjustedQty: i.countedQty,
              diffQty: i.diffQty,
              unitCost: i.unitCost,
              diffValue: i.diffValue,
            }));

      const totalVarianceValue = itemsToApply.reduce((s, i) => s + i.diffValue, 0);
      onCreateAdjustment({
        date: new Date().toISOString(),
        warehouseId: selectedStocktake.warehouseId,
        warehouseName: selectedStocktake.warehouseName,
        stocktakeId: selectedStocktake.id,
        stocktakeNumber: selectedStocktake.stocktakeNumber,
        reason: reason.trim(),
        items: itemsToApply,
        totalVarianceValue,
      });
      setSelectedStocktakeId('');
    } else {
      if (manualItems.length === 0) {
        onNotify('أضف صنفاً واحداً على الأقل للتسوية المباشرة', 'error');
        return;
      }
      const wh = warehouses.find((w) => w.id === warehouseId);
      const totalVarianceValue = manualItems.reduce((s, i) => s + i.diffValue, 0);
      onCreateAdjustment({
        date: new Date().toISOString(),
        warehouseId,
        warehouseName: wh?.name || 'المخزن الرئيسي',
        reason: reason.trim(),
        items: manualItems,
        totalVarianceValue,
      });
      setManualItems([]);
    }
  };

  const filteredAdjustments = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = adjustments.filter((a) => {
      if (!q) return true;
      return (
        a.reason.toLowerCase().includes(q) ||
        a.warehouseName.toLowerCase().includes(q) ||
        String(a.adjustmentNumber).includes(q) ||
        a.items.some((i) => i.name.toLowerCase().includes(q))
      );
    });
    return [...list].sort((a, b) => {
      const cmp = new Date(a.date).getTime() - new Date(b.date).getTime();
      return sortAsc ? cmp : -cmp;
    });
  }, [adjustments, search, sortAsc]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredAdjustments.length / PAGE_SIZE)
  );
  const safePage = Math.min(page, totalPages);
  const pagedAdjustments = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredAdjustments.slice(start, start + PAGE_SIZE);
  }, [filteredAdjustments, safePage]);

  const handleExportExcel = () => {
    const rows = filteredAdjustments.map((a) => ({
      'رقم التسوية': a.adjustmentNumber,
      التاريخ: formatDateTimeArabic(a.date),
      المخزن: a.warehouseName,
      'محضر الجرد': a.stocktakeNumber ? `#${a.stocktakeNumber}` : 'تسوية مباشرة',
      'السبب والقيد': a.reason,
      'عدد الأصناف': a.items.length,
      'قيمة الفروقات': a.totalVarianceValue,
      المسؤول: a.createdBy,
    }));
    exportToExcel(rows, 'التسويات الجردية', 'stock-adjustments.xlsx');
    onLogAction('export', 'التسويات الجردية', `تصدير ${rows.length} قيد تسوية إلى Excel`);
    onNotify('تم تصدير سجل التسويات الجردية إلى Excel');
  };

  return (
    <div className="flex flex-col h-full space-y-4 overflow-y-auto desktop-scroll pl-1">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-xl font-bold text-slate-900">التسويات الجردية</h1>
          <p className="text-xs text-slate-500">
            اعتماد فروقات الجرد وتعديل أرصدة المخازن بقيد وسبب واضح مع حفظ تاريخ كل جرد وكل تسوية
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportExcel}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
        >
          <Download className="w-4 h-4 text-emerald-600" />
          <span>تصدير Excel</span>
        </button>
      </div>

      {/* Create Adjustment Form */}
      <form
        onSubmit={handleApproveAdjustment}
        className="bg-white rounded-xl border border-blue-100 p-4 space-y-3 text-xs shrink-0"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-slate-100">
          <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setMode('from_stocktake')}
              className={`px-3 py-1.5 font-bold rounded-md cursor-pointer ${
                mode === 'from_stocktake'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600'
              }`}
            >
              اعتماد من محضر جرد ({formatNumber(pendingStocktakes.length)})
            </button>
            <button
              type="button"
              onClick={() => setMode('manual')}
              className={`px-3 py-1.5 font-bold rounded-md cursor-pointer ${
                mode === 'manual' ? 'bg-blue-600 text-white' : 'text-slate-600'
              }`}
            >
              تسوية جردية مباشرة
            </button>
          </div>

          <span className="px-2.5 py-1 rounded bg-blue-50 text-blue-700 font-bold tabular-nums">
            قيد تسوية #{formatNumber(nextAdjustmentNumber)}
          </span>
        </div>

        {mode === 'from_stocktake' ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  محضر الجرد المراد تسويته
                </label>
                <select
                  value={selectedStocktakeId}
                  onChange={(e) => setSelectedStocktakeId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">-- اختر محضر جرد معلق --</option>
                  {pendingStocktakes.map((s) => (
                    <option key={s.id} value={s.id}>
                      محضر #{formatNumber(s.stocktakeNumber)} · {s.warehouseName} · فروقات:{' '}
                      {formatCurrency(s.totalVarianceValue, currency)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  سبب التسوية والقيد
                </label>
                <input
                  type="text"
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="مثال: اعتماد فروقات الجرد الفعلي الشهري"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            {selectedStocktake && (
              <div className="max-h-44 overflow-auto desktop-scroll border border-slate-200 rounded-lg">
                <table className="w-full text-right border-collapse">
                  <thead className="bg-slate-50 text-slate-600 font-bold">
                    <tr>
                      <th className="py-1.5 px-3">الصنف</th>
                      <th className="py-1.5 px-3">دفتري</th>
                      <th className="py-1.5 px-3">فعلي</th>
                      <th className="py-1.5 px-3">الفرق</th>
                      <th className="py-1.5 px-3">القيمة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {stocktakeVarianceItems.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-4 text-center text-slate-500">
                          هذا المحضر مطابق بالكامل دون أي فروقات كمية — يمكنك اعتماده لإغلاق تاريخ الجرد.
                        </td>
                      </tr>
                    ) : (
                      stocktakeVarianceItems.map((i) => (
                        <tr key={i.productId}>
                          <td className="py-1.5 px-3 font-semibold">{i.name}</td>
                          <td className="py-1.5 px-3 tabular-nums">
                            {formatNumber(i.bookQty)}
                          </td>
                          <td className="py-1.5 px-3 tabular-nums font-bold">
                            {formatNumber(i.adjustedQty)}
                          </td>
                          <td
                            className={`py-1.5 px-3 tabular-nums font-bold ${
                              i.diffQty < 0 ? 'text-rose-600' : 'text-emerald-600'
                            }`}
                          >
                            {i.diffQty > 0 ? `+${formatNumber(i.diffQty)}` : formatNumber(i.diffQty)}
                          </td>
                          <td className="py-1.5 px-3 tabular-nums">
                            {formatCurrency(i.diffValue, currency)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">المخزن</label>
                <select
                  value={warehouseId}
                  onChange={(e) => {
                    setWarehouseId(e.target.value);
                    setManualItems([]);
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="lg:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">الصنف</label>
                <select
                  value={selectedProdId}
                  onChange={(e) => {
                    setSelectedProdId(e.target.value);
                    const q = (warehouseStocks[warehouseId] || {})[e.target.value] ?? 0;
                    setAdjustedQtyInput(String(q));
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">-- اختر الصنف --</option>
                  {products.map((p) => {
                    const whQty = (warehouseStocks[warehouseId] || {})[p.id] ?? 0;
                    return (
                      <option key={p.id} value={p.id}>
                        {p.name} (الدفتري: {formatNumber(whQty)} {p.unit})
                      </option>
                    );
                  })}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  الرصيد الفعلي الجديد
                </label>
                <input
                  type="number"
                  min={0}
                  value={adjustedQtyInput}
                  onChange={(e) => setAdjustedQtyInput(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-bold tabular-nums"
                />
              </div>
              <button
                type="button"
                onClick={handleAddManualLine}
                className="py-2 px-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة للبند</span>
              </button>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                سبب التسوية (تلف / كسر / عجز / زيادة)
              </label>
              <input
                type="text"
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>

            {manualItems.length > 0 && (
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-right border-collapse">
                  <thead className="bg-slate-50 font-bold">
                    <tr>
                      <th className="py-1.5 px-3">الصنف</th>
                      <th className="py-1.5 px-3">دفتري</th>
                      <th className="py-1.5 px-3">فعلي</th>
                      <th className="py-1.5 px-3">الفرق</th>
                      <th className="py-1.5 px-3">حذف</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {manualItems.map((m) => (
                      <tr key={m.productId}>
                        <td className="py-1.5 px-3 font-semibold">{m.name}</td>
                        <td className="py-1.5 px-3 tabular-nums">{formatNumber(m.bookQty)}</td>
                        <td className="py-1.5 px-3 tabular-nums font-bold">
                          {formatNumber(m.adjustedQty)}
                        </td>
                        <td
                          className={`py-1.5 px-3 tabular-nums font-bold ${
                            m.diffQty < 0 ? 'text-rose-600' : 'text-emerald-600'
                          }`}
                        >
                          {formatNumber(m.diffQty)}
                        </td>
                        <td className="py-1.5 px-3">
                          <button
                            type="button"
                            onClick={() =>
                              setManualItems((prev) =>
                                prev.filter((x) => x.productId !== m.productId)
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
          </div>
        )}

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={
              mode === 'from_stocktake' ? !selectedStocktake : manualItems.length === 0
            }
            className="inline-flex items-center gap-2 px-5 py-2 font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 rounded-lg cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>اعتماد التسوية وتحديث أرصدة المخزن</span>
          </button>
        </div>
      </form>

      {/* History Table */}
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
              placeholder="بحث برقم القيد، المخزن، أو السبب..."
              className="w-full pr-9 pl-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
            />
          </div>
        </div>

        <div className="flex-1 overflow-auto desktop-scroll">
          <table className="w-full text-right border-collapse text-xs">
            <thead className="bg-[#F4F8FF] text-slate-600 font-bold sticky top-0 border-b border-blue-100">
              <tr>
                <th className="py-2.5 px-4">رقم القيد</th>
                <th className="py-2.5 px-4">
                  <button
                    type="button"
                    onClick={() => setSortAsc((v) => !v)}
                    className="inline-flex items-center gap-1 cursor-pointer hover:text-blue-700"
                  >
                    <span>تاريخ التسوية</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4">المخزن</th>
                <th className="py-2.5 px-4">المرجع</th>
                <th className="py-2.5 px-4">السبب</th>
                <th className="py-2.5 px-4">قيمة الأثر</th>
                <th className="py-2.5 px-4 text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pagedAdjustments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    لا توجد تسويات جردية مسجلة.
                  </td>
                </tr>
              ) : (
                pagedAdjustments.map((a) => (
                  <tr key={a.id} className="hover:bg-blue-50/40">
                    <td className="py-2.5 px-4 font-bold text-blue-700 tabular-nums">
                      #{formatNumber(a.adjustmentNumber)}
                    </td>
                    <td className="py-2.5 px-4 text-slate-500 tabular-nums">
                      {formatDateTimeArabic(a.date)}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-slate-900">
                      {a.warehouseName}
                    </td>
                    <td className="py-2.5 px-4 tabular-nums text-slate-600">
                      {a.stocktakeNumber
                        ? `محضر جرد #${formatNumber(a.stocktakeNumber)}`
                        : 'تسوية مباشرة'}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">{a.reason}</td>
                    <td
                      className={`py-2.5 px-4 font-extrabold tabular-nums ${
                        a.totalVarianceValue < 0
                          ? 'text-rose-600'
                          : a.totalVarianceValue > 0
                          ? 'text-emerald-600'
                          : 'text-slate-600'
                      }`}
                    >
                      {formatCurrency(a.totalVarianceValue, currency)}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="flex items-center justify-center gap-1">
                        <InteractiveIconButton
                          onClick={() => setPreviewAdj(a)}
                          title="معاينة وطباعة قيد التسوية"
                          className="w-8 h-8 rounded-lg text-blue-600 hover:bg-blue-100"
                        >
                          <Eye className="w-4 h-4" />
                        </InteractiveIconButton>
                        <InteractiveIconButton
                          onClick={() => setDeleteTarget(a)}
                          title="حذف وعكس التسوية"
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
            السجلات: <strong>{formatNumber(filteredAdjustments.length)}</strong> · صفحة{' '}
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

      {/* Printable Adjustment Voucher */}
      {previewAdj && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[88vh]">
            <div className="no-print px-5 py-3 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900">
                إذن تسوية جردية #{formatNumber(previewAdj.adjustmentNumber)}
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
                  onClick={() => setPreviewAdj(null)}
                  className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
                >
                  <X className="w-4 h-4" />
                </InteractiveIconButton>
              </div>
            </div>

            <div className="printable-section p-6 overflow-y-auto text-xs space-y-4">
              <div className="flex items-start justify-between border-b-2 border-blue-600 pb-3">
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">
                    {settings.storeName}
                  </h2>
                  <p className="text-slate-500">{previewAdj.warehouseName}</p>
                </div>
                <div className="text-left">
                  <div className="font-extrabold text-blue-700 text-sm">
                    قيد تسوية جردية #{formatNumber(previewAdj.adjustmentNumber)}
                  </div>
                  <div className="text-slate-500 tabular-nums">
                    {formatDateTimeArabic(previewAdj.date)}
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <strong>السبب:</strong> {previewAdj.reason}
              </div>

              <table className="w-full text-right border-collapse border border-slate-200">
                <thead className="bg-slate-100 font-bold">
                  <tr>
                    <th className="py-2 px-3 border border-slate-200">الصنف</th>
                    <th className="py-2 px-3 border border-slate-200">الرصيد الدفتري</th>
                    <th className="py-2 px-3 border border-slate-200">الرصيد المعتمد</th>
                    <th className="py-2 px-3 border border-slate-200">الفرق</th>
                    <th className="py-2 px-3 border border-slate-200">القيمة</th>
                  </tr>
                </thead>
                <tbody>
                  {previewAdj.items.map((i) => (
                    <tr key={i.productId}>
                      <td className="py-1.5 px-3 border border-slate-200 font-semibold">
                        {i.name}
                      </td>
                      <td className="py-1.5 px-3 border border-slate-200 tabular-nums">
                        {formatNumber(i.bookQty)}
                      </td>
                      <td className="py-1.5 px-3 border border-slate-200 tabular-nums font-bold">
                        {formatNumber(i.adjustedQty)}
                      </td>
                      <td className="py-1.5 px-3 border border-slate-200 tabular-nums font-bold">
                        {formatNumber(i.diffQty)}
                      </td>
                      <td className="py-1.5 px-3 border border-slate-200 tabular-nums">
                        {formatCurrency(i.diffValue, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="text-left font-extrabold text-sm tabular-nums">
                صافي أثر التسوية: {formatCurrency(previewAdj.totalVarianceValue, currency)}
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="تأكيد حذف قيد التسوية"
        message={
          deleteTarget
            ? `هل أنت متأكد من حذف قيد التسوية #${formatNumber(
                deleteTarget.adjustmentNumber
              )} وإرجاع الأرصدة لما كانت عليه؟`
            : ''
        }
        confirmLabel="نعم، احذف واعكس الأرصدة"
        onConfirm={() => {
          if (deleteTarget) {
            onDeleteAdjustment(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
