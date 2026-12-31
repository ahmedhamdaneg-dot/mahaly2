import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Download,
  Eye,
  Minus,
  Plus,
  Printer,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { CATEGORIES, CATEGORY_MAP } from '../data/seedData';
import {
  AuditLogEntry,
  CategoryId,
  Product,
  StocktakeItem,
  StocktakeSession,
  StoreSettings,
  Warehouse,
} from '../types/store';
import { exportToExcel, parseExcelFile } from '../utils/excel';
import {
  formatCurrency,
  formatDateTimeArabic,
  formatNumber,
} from '../utils/formatters';
import { roundMoney } from '../utils/rounding';
import { ProductSearchIndex, paginateSlice } from '../utils/searchIndex';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { ConfirmModal } from './ConfirmModal';
import { InteractiveIconButton } from './InteractiveIconButton';
import { useUnsavedChangesGuard } from '../utils/navigationGuard';

interface StocktakeViewProps {
  products: Product[];
  warehouses: Warehouse[];
  warehouseStocks: Record<string, Record<string, number>>;
  stocktakes: StocktakeSession[];
  nextStocktakeNumber: number;
  settings: StoreSettings;
  onSaveStocktake: (
    payload: Omit<StocktakeSession, 'id' | 'stocktakeNumber' | 'createdBy' | 'status'>
  ) => string;
  onDeleteStocktake: (id: string) => void;
  onGoToAdjustment: (stocktakeId: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  onLogAction: (
    action: AuditLogEntry['action'],
    entity: string,
    details: string
  ) => void;
}

const PAGE_SIZE = 8;

export const StocktakeView: React.FC<StocktakeViewProps> = ({
  products,
  warehouses,
  warehouseStocks,
  stocktakes,
  nextStocktakeNumber,
  settings,
  onSaveStocktake,
  onDeleteStocktake,
  onGoToAdjustment,
  onNotify,
  onLogAction,
}) => {
  const currency = settings.currency;
  const [tab, setTab] = useState<'count' | 'history'>('count');
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>(
    warehouses[0]?.id || 'wh-main'
  );
  const [categoryFilter, setCategoryFilter] = useState<'all' | CategoryId>('all');
  const [search, setSearch] = useState('');
  const [note, setNote] = useState('');
  const [countedMap, setCountedMap] = useState<Record<string, number>>({});

  useUnsavedChangesGuard(
    tab === 'count' &&
      (Object.keys(countedMap).length > 0 || Boolean(note.trim()))
  );

  // History filters
  const [historySearch, setHistorySearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'settled'>('all');
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);

  const [previewSession, setPreviewSession] = useState<StocktakeSession | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StocktakeSession | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [lastScannedBanner, setLastScannedBanner] = useState<string | null>(null);
  const [countPage, setCountPage] = useState(1);
  const excelInputRef = useRef<HTMLInputElement>(null);

  const productIndex = useMemo(() => new ProductSearchIndex(products), [products]);

  const selectedWarehouse = useMemo(
    () => warehouses.find((w) => w.id === selectedWarehouseId) || warehouses[0],
    [warehouses, selectedWarehouseId]
  );

  const getBookQty = (productId: string): number => {
    const whMap = warehouseStocks[selectedWarehouseId] || {};
    return whMap[productId] ?? 0;
  };

  const scopeProducts = useMemo(() => {
    return productIndex.search(
      search,
      (p) => categoryFilter === 'all' || p.category === categoryFilter
    );
  }, [productIndex, categoryFilter, search]);

  const countRows: StocktakeItem[] = useMemo(() => {
    return products
      .filter((p) => categoryFilter === 'all' || p.category === categoryFilter)
      .map((p) => {
        const bookQty = getBookQty(p.id);
        const countedQty =
          countedMap[p.id] !== undefined ? countedMap[p.id] : bookQty;
        const diffQty = countedQty - bookQty;
        return {
          productId: p.id,
          barcode: p.barcode,
          name: p.name,
          category: p.category,
          unit: p.unit,
          bookQty,
          countedQty,
          diffQty,
          unitCost: p.purchasePrice,
          diffValue: roundMoney(diffQty * p.purchasePrice),
        };
      });
  }, [products, categoryFilter, countedMap, selectedWarehouseId, warehouseStocks]);

  const visibleCountRows = useMemo(() => {
    if (!search.trim()) return countRows;
    const matchedIds = new Set(scopeProducts.map((p) => p.id));
    return countRows.filter((r) => matchedIds.has(r.productId));
  }, [countRows, scopeProducts, search]);

  const countPagination = useMemo(
    () => paginateSlice(visibleCountRows, countPage, 40),
    [visibleCountRows, countPage]
  );

  const handleBarcodeDetected = (rawCode: string) => {
    const matched = productIndex.findByBarcodeExact(rawCode);
    if (!matched) {
      onNotify(`لم يتم العثور على صنف بالباركود: ${rawCode}`, 'error');
      return;
    }
    setTab('count');
    setCountedMap((prev) => {
      const nextCount = (prev[matched.id] ?? 0) + 1;
      const msg = `تم عدّ "${matched.name}" ← الكمية الممسوحة: ${formatNumber(nextCount)} ${matched.unit}`;
      setLastScannedBanner(msg);
      onNotify(msg);
      return { ...prev, [matched.id]: nextCount };
    });
  };

  const varianceSummary = useMemo(() => {
    const shortages = countRows.filter((r) => r.diffQty < 0).length;
    const surpluses = countRows.filter((r) => r.diffQty > 0).length;
    const totalVarianceValue = roundMoney(
      countRows.reduce((s, r) => s + r.diffValue, 0)
    );
    return { shortages, surpluses, totalVarianceValue };
  }, [countRows]);

  const handleSave = (andSettle: boolean) => {
    if (!selectedWarehouse) {
      onNotify('يرجى اختيار المخزن أولاً', 'error');
      return;
    }
    const itemsToSave = countRows;
    const createdId = onSaveStocktake({
      date: new Date().toISOString(),
      warehouseId: selectedWarehouse.id,
      warehouseName: selectedWarehouse.name,
      categoryFilter,
      items: itemsToSave,
      totalVarianceValue: varianceSummary.totalVarianceValue,
      note: note.trim() || 'جرد فعلي للمخزن',
    });
    setCountedMap({});
    setNote('');
    if (andSettle && createdId) {
      onGoToAdjustment(createdId);
    } else {
      setTab('history');
    }
  };

  const handleExportCountSheet = () => {
    const rows = countRows.map((r) => ({
      الباركود: r.barcode,
      'اسم الصنف': r.name,
      القسم: CATEGORY_MAP[r.category].label,
      الوحدة: r.unit,
      'الرصيد الدفتري': r.bookQty,
      'العد الفعلي': r.countedQty,
      'الفرق (كمية)': r.diffQty,
      'التكلفة': r.unitCost,
      'قيمة الفرق': r.diffValue,
    }));
    exportToExcel(
      rows,
      'كشف الجرد',
      `stocktake-${selectedWarehouse?.name || 'store'}.xlsx`
    );
    onLogAction('export', 'الجرد', `تصدير كشف جرد (${rows.length} صنف)`);
    onNotify('تم تصدير كشف الجرد إلى Excel');
  };

  const handleImportCounts = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const rows = await parseExcelFile(file);
      const nextMap: Record<string, number> = { ...countedMap };
      let updated = 0;
      rows.forEach((row) => {
        const barcode = String(row['الباركود'] || '').trim();
        const name = String(row['اسم الصنف'] || '').trim();
        const matched = products.find(
          (p) => (barcode && p.barcode === barcode) || (name && p.name === name)
        );
        if (matched && row['العد الفعلي'] !== '' && row['العد الفعلي'] !== undefined) {
          nextMap[matched.id] = Math.max(0, Number(row['العد الفعلي']) || 0);
          updated++;
        }
      });
      setCountedMap(nextMap);
      onNotify(`تم تحديث العدّ الفعلي لعدد ${formatNumber(updated)} صنف من الملف`);
    } catch {
      onNotify('تعذر قراءة ملف الجرد', 'error');
    }
    e.target.value = '';
  };

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    const list = stocktakes.filter((s) => {
      const matchesStatus = statusFilter === 'all' || s.status === statusFilter;
      const matchesQ =
        !q ||
        s.warehouseName.toLowerCase().includes(q) ||
        String(s.stocktakeNumber).includes(q) ||
        (s.note || '').toLowerCase().includes(q);
      return matchesStatus && matchesQ;
    });
    return [...list].sort((a, b) => {
      const cmp = new Date(a.date).getTime() - new Date(b.date).getTime();
      return sortAsc ? cmp : -cmp;
    });
  }, [stocktakes, historySearch, statusFilter, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filteredHistory.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedHistory = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredHistory.slice(start, start + PAGE_SIZE);
  }, [filteredHistory, safePage]);

  return (
    <div className="flex flex-col h-full overflow-y-auto md:overflow-hidden space-y-3 md:space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-xl font-bold text-slate-900">الجرد الفعلي للمخزون</h1>
          <p className="text-xs text-slate-500">
            مطابقة العدّ الفعلي مع الرصيد الدفتري لكل مخزن وقسم وإظهار العجز والزيادة بالكمية والقيمة
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <input
            ref={excelInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleImportCounts}
            className="hidden"
          />
          {tab === 'count' && (
            <>
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-xs whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>مسح بالكاميرا</span>
              </button>
              <button
                type="button"
                onClick={() => excelInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-blue-300 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="w-4 h-4 text-blue-600" />
                <span>استيراد Excel</span>
              </button>
              <button
                type="button"
                onClick={handleExportCountSheet}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-blue-300 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-4 h-4 text-emerald-600" />
                <span>تصدير كشف الجرد</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة الكشف</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Mode Switch & Summary */}
      <div className="bg-white rounded-xl border border-blue-100 p-3 flex flex-wrap items-center justify-between gap-3 text-xs shrink-0">
        <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('count')}
            className={`px-3.5 py-1.5 font-bold rounded-md cursor-pointer ${
              tab === 'count'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            جلسة جرد جديدة (#{formatNumber(nextStocktakeNumber)})
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`px-3.5 py-1.5 font-bold rounded-md cursor-pointer ${
              tab === 'history'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            سجل محاضر الجرد ({formatNumber(stocktakes.length)})
          </button>
        </div>

        {tab === 'count' && (
          <div className="flex flex-wrap items-center gap-4 tabular-nums">
            <span>
              أصناف بعجز:{' '}
              <strong className="text-rose-600">
                {formatNumber(varianceSummary.shortages)}
              </strong>
            </span>
            <span>
              أصناف بزيادة:{' '}
              <strong className="text-emerald-600">
                {formatNumber(varianceSummary.surpluses)}
              </strong>
            </span>
            <span>
              صافي قيمة الفرق:{' '}
              <strong
                className={
                  varianceSummary.totalVarianceValue < 0
                    ? 'text-rose-600'
                    : varianceSummary.totalVarianceValue > 0
                    ? 'text-emerald-600'
                    : 'text-slate-800'
                }
              >
                {formatCurrency(varianceSummary.totalVarianceValue, currency)}
              </strong>
            </span>
          </div>
        )}
      </div>

      {tab === 'count' ? (
        <>
          {/* Scope Controls */}
          <div className="bg-white rounded-xl border border-blue-100 p-3 flex flex-wrap items-center gap-3 text-xs shrink-0">
            <div>
              <label className="text-slate-500 font-semibold ml-1.5">المخزن:</label>
              <select
                value={selectedWarehouseId}
                onChange={(e) => {
                  setSelectedWarehouseId(e.target.value);
                  setCountedMap({});
                }}
                className="px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 font-bold text-slate-800"
              >
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-slate-500 font-semibold ml-1.5">القسم:</label>
              <select
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value as 'all' | CategoryId);
                  setCountedMap({});
                }}
                className="px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 font-semibold"
              >
                <option value="all">كل الأقسام ({formatNumber(scopeProducts.length)})</option>
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCountPage(1);
                }}
                placeholder="بحث بالصنف أو الباركود..."
                className="w-full pr-9 pl-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>

            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="ملاحظات الجرد..."
              className="w-full sm:w-52 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
            />
          </div>

          {lastScannedBanner && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-between gap-2 shrink-0">
              <span>{lastScannedBanner}</span>
              <button
                type="button"
                onClick={() => setLastScannedBanner(null)}
                className="text-emerald-600 hover:text-emerald-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Count Cards (Mobile Quick Counter) + Desktop Table */}
          <div className="md:flex-1 md:min-h-0 bg-white rounded-xl border border-blue-100 flex flex-col md:overflow-hidden printable-section">
            <div className="md:flex-1 md:overflow-auto desktop-scroll">
              {/* Mobile Touch Quick-Count Cards */}
              <div className="md:hidden divide-y divide-slate-100 p-2 space-y-2">
                {countPagination.rows.map((row) => (
                  <div
                    key={row.productId}
                    className={`rounded-xl border p-3 space-y-2.5 ${
                      row.diffQty < 0
                        ? 'border-rose-200 bg-rose-50/40'
                        : row.diffQty > 0
                        ? 'border-emerald-200 bg-emerald-50/40'
                        : 'border-slate-100 bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-slate-900 leading-snug">
                          {row.name}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400 tabular-nums mt-0.5">
                          {row.barcode} · {CATEGORY_MAP[row.category].shortLabel}
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-extrabold px-2 py-0.5 rounded shrink-0 tabular-nums ${
                          row.diffQty < 0
                            ? 'bg-rose-100 text-rose-700'
                            : row.diffQty > 0
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {row.diffQty === 0
                          ? 'مطابق'
                          : row.diffQty < 0
                          ? `عجز ${formatNumber(row.diffQty)}`
                          : `+${formatNumber(row.diffQty)}`}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        دفتري: <strong className="text-slate-800">{formatNumber(row.bookQty)}</strong> {row.unit}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setCountedMap((prev) => ({
                              ...prev,
                              [row.productId]: Math.max(0, row.countedQty - 1),
                            }))
                          }
                          className="w-9 h-9 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 flex items-center justify-center cursor-pointer"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <input
                          type="number"
                          min={0}
                          value={row.countedQty}
                          onChange={(e) =>
                            setCountedMap((prev) => ({
                              ...prev,
                              [row.productId]: Math.max(0, Number(e.target.value) || 0),
                            }))
                          }
                          className="w-16 h-9 text-center border border-blue-200 rounded-lg font-extrabold text-xs tabular-nums bg-white"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setCountedMap((prev) => ({
                              ...prev,
                              [row.productId]: row.countedQty + 1,
                            }))
                          }
                          className="w-9 h-9 rounded-lg bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <table className="hidden md:table w-full text-right border-collapse text-xs">
                <thead className="bg-[#F4F8FF] text-slate-600 font-bold sticky top-0 border-b border-blue-100">
                  <tr>
                    <th className="py-2.5 px-3">الباركود</th>
                    <th className="py-2.5 px-3">الصنف</th>
                    <th className="py-2.5 px-3">القسم</th>
                    <th className="py-2.5 px-3 text-center">الرصيد الدفتري</th>
                    <th className="py-2.5 px-3 text-center">العدّ الفعلي</th>
                    <th className="py-2.5 px-3 text-center">الفرق (كمية)</th>
                    <th className="py-2.5 px-3">قيمة الفرق</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {countPagination.rows.map((row) => (
                    <tr
                      key={row.productId}
                      className={
                        row.diffQty < 0
                          ? 'bg-rose-50/40'
                          : row.diffQty > 0
                          ? 'bg-emerald-50/40'
                          : ''
                      }
                    >
                      <td className="py-2 px-3 font-mono text-slate-500 tabular-nums">
                        {row.barcode}
                      </td>
                      <td className="py-2 px-3 font-bold text-slate-900">
                        {row.name}{' '}
                        <span className="text-[10px] font-normal text-slate-400">
                          ({row.unit})
                        </span>
                      </td>
                      <td className="py-2 px-3 text-slate-600">
                        {CATEGORY_MAP[row.category].shortLabel}
                      </td>
                      <td className="py-2 px-3 text-center font-bold text-slate-800 tabular-nums">
                        {formatNumber(row.bookQty)}
                      </td>
                      <td className="py-2 px-3 text-center">
                        <input
                          type="number"
                          min={0}
                          value={row.countedQty}
                          onChange={(e) =>
                            setCountedMap((prev) => ({
                              ...prev,
                              [row.productId]: Math.max(0, Number(e.target.value) || 0),
                            }))
                          }
                          className="w-24 text-center py-1 px-2 border border-blue-200 rounded-lg font-extrabold tabular-nums bg-white focus:outline-none focus:border-blue-600"
                        />
                      </td>
                      <td className="py-2 px-3 text-center tabular-nums font-extrabold">
                        {row.diffQty === 0 ? (
                          <span className="text-slate-400">مطابق (0)</span>
                        ) : row.diffQty < 0 ? (
                          <span className="text-rose-600">
                            عجز ({formatNumber(row.diffQty)})
                          </span>
                        ) : (
                          <span className="text-emerald-600">
                            زيادة (+{formatNumber(row.diffQty)})
                          </span>
                        )}
                      </td>
                      <td
                        className={`py-2 px-3 font-extrabold tabular-nums ${
                          row.diffValue < 0
                            ? 'text-rose-600'
                            : row.diffValue > 0
                            ? 'text-emerald-600'
                            : 'text-slate-400'
                        }`}
                      >
                        {row.diffValue === 0
                          ? '—'
                          : formatCurrency(row.diffValue, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {countPagination.meta.totalPages > 1 && (
              <div className="no-print px-4 py-2 border-t border-slate-100 bg-white flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <span className="tabular-nums">
                  صفحة {formatNumber(countPagination.meta.currentPage)} من{' '}
                  {formatNumber(countPagination.meta.totalPages)} (
                  {formatNumber(countPagination.meta.totalItems)} صنف)
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={countPagination.meta.currentPage <= 1}
                    onClick={() => setCountPage((p) => Math.max(1, p - 1))}
                    className="px-2.5 py-1 rounded border border-slate-200 disabled:opacity-40 cursor-pointer"
                  >
                    السابق
                  </button>
                  {countPagination.meta.pages.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setCountPage(p)}
                      className={`w-7 h-7 rounded font-bold tabular-nums cursor-pointer ${
                        p === countPagination.meta.currentPage
                          ? 'bg-blue-600 text-white'
                          : 'border border-slate-200 hover:bg-blue-50'
                      }`}
                    >
                      {formatNumber(p)}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={countPagination.meta.currentPage >= countPagination.meta.totalPages}
                    onClick={() =>
                      setCountPage((p) => Math.min(countPagination.meta.totalPages, p + 1))
                    }
                    className="px-2.5 py-1 rounded border border-slate-200 disabled:opacity-40 cursor-pointer"
                  >
                    التالي
                  </button>
                </div>
              </div>
            )}

            <div className="no-print px-4 py-3 border-t border-slate-100 bg-[#F8FAFF] flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setCountedMap({});
                  setLastScannedBanner(null);
                }}
                className="px-3 py-1.5 text-xs font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
              >
                إعادة مطابقة الكل للدفتري
              </button>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => handleSave(false)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ClipboardCheck className="w-4 h-4" />
                  <span>حفظ محضر الجرد</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSave(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>حفظ والانتقال للتسوية الجردية</span>
                </button>
              </div>
            </div>
          </div>
        </>
      ) : (
        /* Stocktake History Tab */
        <div className="flex-1 min-h-0 bg-white rounded-xl border border-blue-100 flex flex-col overflow-hidden">
          <div className="p-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative w-60">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => {
                    setHistorySearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="بحث برقم الجرد أو المخزن..."
                  className="w-full pr-9 pl-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as 'all' | 'pending' | 'settled');
                  setPage(1);
                }}
                className="px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 font-semibold"
              >
                <option value="all">كل الحالات</option>
                <option value="pending">بانتظار التسوية</option>
                <option value="settled">تمت تسويته</option>
              </select>
            </div>
          </div>

          <div className="flex-1 overflow-auto desktop-scroll">
            <table className="w-full text-right border-collapse text-xs">
              <thead className="bg-[#F4F8FF] text-slate-600 font-bold sticky top-0 border-b border-blue-100">
                <tr>
                  <th className="py-2.5 px-4">رقم المحضر</th>
                  <th className="py-2.5 px-4">
                    <button
                      type="button"
                      onClick={() => setSortAsc((v) => !v)}
                      className="inline-flex items-center gap-1 cursor-pointer hover:text-blue-700"
                    >
                      <span>تاريخ الجرد</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-4">المخزن</th>
                  <th className="py-2.5 px-4 text-center">الأصناف المجردة</th>
                  <th className="py-2.5 px-4">صافي قيمة الفروقات</th>
                  <th className="py-2.5 px-4 text-center">الحالة</th>
                  <th className="py-2.5 px-4 text-center">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagedHistory.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-400">
                      لا توجد محاضر جرد مسجلة.
                    </td>
                  </tr>
                ) : (
                  pagedHistory.map((s) => (
                    <tr key={s.id} className="hover:bg-blue-50/40">
                      <td className="py-2.5 px-4 font-bold text-blue-700 tabular-nums">
                        #{formatNumber(s.stocktakeNumber)}
                      </td>
                      <td className="py-2.5 px-4 text-slate-500 tabular-nums">
                        {formatDateTimeArabic(s.date)}
                      </td>
                      <td className="py-2.5 px-4 font-bold text-slate-900">
                        {s.warehouseName}
                      </td>
                      <td className="py-2.5 px-4 text-center tabular-nums">
                        {formatNumber(s.items.length)}
                      </td>
                      <td
                        className={`py-2.5 px-4 font-extrabold tabular-nums ${
                          s.totalVarianceValue < 0
                            ? 'text-rose-600'
                            : s.totalVarianceValue > 0
                            ? 'text-emerald-600'
                            : 'text-slate-600'
                        }`}
                      >
                        {formatCurrency(s.totalVarianceValue, currency)}
                      </td>
                      <td className="py-2.5 px-4 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded font-bold text-[11px] ${
                            s.status === 'settled'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {s.status === 'settled' ? 'تمت تسويته' : 'بانتظار التسوية'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="flex items-center justify-center gap-1">
                          <InteractiveIconButton
                            onClick={() => setPreviewSession(s)}
                            title="عرض تفاصيل الجرد"
                            className="w-8 h-8 rounded-lg text-blue-600 hover:bg-blue-100"
                          >
                            <Eye className="w-4 h-4" />
                          </InteractiveIconButton>
                          {s.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() => onGoToAdjustment(s.id)}
                              className="px-2.5 py-1 text-[11px] font-bold bg-emerald-600 text-white hover:bg-emerald-700 rounded-md cursor-pointer"
                            >
                              اعتماد تسوية
                            </button>
                          )}
                          <InteractiveIconButton
                            onClick={() => setDeleteTarget(s)}
                            title="حذف محضر الجرد"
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
              السجلات: <strong>{formatNumber(filteredHistory.length)}</strong> · صفحة{' '}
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

      {/* Preview Session Modal */}
      {previewSession && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-2xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="no-print px-5 py-3 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900">
                تفاصيل محضر الجرد #{formatNumber(previewSession.stocktakeNumber)} —{' '}
                {previewSession.warehouseName}
              </span>
              <InteractiveIconButton
                onClick={() => setPreviewSession(null)}
                className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
              >
                <X className="w-4 h-4" />
              </InteractiveIconButton>
            </div>
            <div className="p-5 overflow-y-auto text-xs space-y-3">
              <div className="flex flex-wrap justify-between gap-2 text-slate-600">
                <span>التاريخ: {formatDateTimeArabic(previewSession.date)}</span>
                <span>المسؤول: {previewSession.createdBy}</span>
                <span>
                  قيمة الفروقات:{' '}
                  <strong>
                    {formatCurrency(previewSession.totalVarianceValue, currency)}
                  </strong>
                </span>
              </div>
              <table className="w-full text-right border-collapse border border-slate-200">
                <thead className="bg-slate-100 font-bold">
                  <tr>
                    <th className="py-2 px-3 border border-slate-200">الصنف</th>
                    <th className="py-2 px-3 border border-slate-200">دفتري</th>
                    <th className="py-2 px-3 border border-slate-200">فعلي</th>
                    <th className="py-2 px-3 border border-slate-200">الفرق</th>
                    <th className="py-2 px-3 border border-slate-200">القيمة</th>
                  </tr>
                </thead>
                <tbody>
                  {previewSession.items.map((item) => (
                    <tr key={item.productId}>
                      <td className="py-1.5 px-3 border border-slate-200 font-semibold">
                        {item.name}
                      </td>
                      <td className="py-1.5 px-3 border border-slate-200 tabular-nums">
                        {formatNumber(item.bookQty)}
                      </td>
                      <td className="py-1.5 px-3 border border-slate-200 tabular-nums">
                        {formatNumber(item.countedQty)}
                      </td>
                      <td
                        className={`py-1.5 px-3 border border-slate-200 font-bold tabular-nums ${
                          item.diffQty < 0
                            ? 'text-rose-600'
                            : item.diffQty > 0
                            ? 'text-emerald-600'
                            : ''
                        }`}
                      >
                        {formatNumber(item.diffQty)}
                      </td>
                      <td className="py-1.5 px-3 border border-slate-200 tabular-nums">
                        {formatCurrency(item.diffValue, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <BarcodeScannerModal
        open={scannerOpen}
        title="مسح باركود الجرد السريع"
        onDetected={handleBarcodeDetected}
        onClose={() => setScannerOpen(false)}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="تأكيد حذف محضر الجرد"
        message={
          deleteTarget
            ? `هل تريد حذف محضر الجرد #${formatNumber(deleteTarget.stocktakeNumber)}؟`
            : ''
        }
        confirmLabel="نعم، احذف"
        onConfirm={() => {
          if (deleteTarget) {
            onDeleteStocktake(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
