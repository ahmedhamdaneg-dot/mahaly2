import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Barcode,
  Camera,
  ClipboardCheck,
  Download,
  Edit3,
  FileSpreadsheet,
  ImagePlus,
  Plus,
  RefreshCw,
  Search,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { CATEGORIES, CATEGORY_MAP } from '../data/seedData';
import {
  CategoryId,
  Customer,
  Product,
  ProductArtwork,
  ProductUnitOption,
} from '../types/store';
import {
  downloadEmptyExcelTemplate,
  exportToExcel,
  parseExcelFile,
} from '../utils/excel';
import { formatCurrency, formatNumber } from '../utils/formatters';
import { clampNonNegative, roundMoney } from '../utils/rounding';
import { ProductSearchIndex, paginateSlice } from '../utils/searchIndex';
import { BarcodeLabelsModal } from './BarcodeLabelsModal';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { CameraCaptureModal } from './CameraCaptureModal';
import { ConfirmModal } from './ConfirmModal';
import { InteractiveIconButton } from './InteractiveIconButton';
import { useTenantCustomization } from '../context/TenantCustomizationContext';
import { ProductArtworkIcon } from './ProductArtworkIcon';
import { useUnsavedChangesGuard } from '../utils/navigationGuard';
import { ActionBar } from './layout/AdaptiveLayout';

interface InventoryViewProps {
  products: Product[];
  suppliers?: Customer[];
  storeName: string;
  currency: string;
  defaultMinStock: number;
  initialStockFilter?: 'all' | 'low' | 'out';
  openNewProductNonce?: number;
  canViewCost?: boolean;
  onAddProduct: (product: Omit<Product, 'id'>) => void;
  onUpdateProduct: (product: Product) => void;
  onDeleteProduct: (id: string) => void;
  onAdjustStock: (id: string, newStock: number) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  onLogAction: (
    action: 'import' | 'export',
    entity: string,
    details: string
  ) => void;
}

const ARTWORK_OPTIONS: { value: ProductArtwork; label: string }[] = [
  { value: 'pvc_pipe', label: 'ماسورة / سباكة' },
  { value: 'faucet', label: 'خلاط مياه' },
  { value: 'pipe_valve', label: 'محبس مياه' },
  { value: 'wire_coil', label: 'لفة سلك كهرباء' },
  { value: 'socket_switch', label: 'مفتاح / بريزة' },
  { value: 'led_bulb', label: 'لمبة إضاءة' },
  { value: 'paint_bucket', label: 'جالون دهان' },
  { value: 'paint_roller', label: 'رول دهان' },
  { value: 'door_hinge', label: 'مفصلة / حدادة' },
  { value: 'screw_box', label: 'مسامير وبراغي' },
  { value: 'lock_padlock', label: 'قفل / كالون' },
  { value: 'wood_saw', label: 'منشار خشب' },
  { value: 'wood_plank', label: 'ألواح خشب' },
  { value: 'hammer', label: 'شاكوش نجار' },
  { value: 'tape_measure', label: 'شريط قياس' },
  { value: 'power_drill', label: 'شنيور / عدة كهربائية' },
  { value: 'toolbox_wrench', label: 'طقم مفاتيح / شنطة عدة' },
];

type SortKey = 'name' | 'stock' | 'purchasePrice' | 'sellPrice';

export const InventoryView: React.FC<InventoryViewProps> = ({
  products,
  suppliers = [],
  storeName,
  currency,
  defaultMinStock,
  initialStockFilter = 'all',
  openNewProductNonce = 0,
  canViewCost = true,
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
  onAdjustStock,
  onNotify,
  onLogAction,
}) => {
  const {
    canAction,
    canViewSensitive,
    isFieldVisible,
    isFieldReadOnly,
    isFieldRequired,
    getFieldLabel,
  } = useTenantCustomization();
  const effectiveCanViewCost = canViewCost && canViewSensitive('purchasePrice');
  const canDeleteAction = canAction('delete');
  const canEditAction = canAction('edit');
  const canExportAction = canAction('exportExcel');
  const canImportAction = canAction('import');
  const canPrintAction = canAction('print');

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'all' | CategoryId>('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'available' | 'low' | 'out'>(
    initialStockFilter
  );

  useEffect(() => {
    setStockFilter(initialStockFilter);
  }, [initialStockFilter]);
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortAsc, setSortAsc] = useState(true);
  const [stocktakeMode, setStocktakeMode] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [barcodeModalOpen, setBarcodeModalOpen] = useState(false);
  const [barcodeProductId, setBarcodeProductId] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(12);
  const excelInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const [formState, setFormState] = useState<Omit<Product, 'id'>>({
    barcode: '',
    name: '',
    category: 'plumbing',
    subCategory: '',
    unit: 'قطعة',
    purchasePrice: 0,
    sellPrice: 0,
    wholesalePrice: 0,
    contractorPrice: 0,
    units: [],
    stock: 0,
    minStock: defaultMinStock,
    location: '',
    imageUrl: '',
    artwork: 'pvc_pipe',
    supplierId: '',
    warrantyMonths: 0,
    isFavorite: false,
    showInCatalog: true,
  });

  const summary = useMemo(() => {
    const total = products.length;
    const out = products.filter((p) => p.stock === 0).length;
    const low = products.filter((p) => p.stock > 0 && p.stock <= p.minStock).length;
    const available = products.filter((p) => p.stock > p.minStock).length;
    const totalValue = products.reduce((sum, p) => sum + p.stock * p.purchasePrice, 0);
    return { total, available, low, out, totalValue };
  }, [products]);

  const productIndex = useMemo(() => new ProductSearchIndex(products), [products]);

  const filteredProducts = useMemo(() => {
    const list = productIndex.search(search, (p) => {
      const matchesCat = selectedCategory === 'all' || p.category === selectedCategory;
      const matchesStatus =
        stockFilter === 'all' ||
        (stockFilter === 'available' && p.stock > p.minStock) ||
        (stockFilter === 'low' && p.stock > 0 && p.stock <= p.minStock) ||
        (stockFilter === 'out' && p.stock === 0);
      return matchesCat && matchesStatus;
    });

    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'name') cmp = a.name.localeCompare(b.name, 'ar');
      else cmp = a[sortKey] - b[sortKey];
      return sortAsc ? cmp : -cmp;
    });
  }, [productIndex, search, selectedCategory, stockFilter, sortKey, sortAsc]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, selectedCategory, stockFilter, pageSize]);

  const { rows: paginatedProducts, meta: paginationMeta } = useMemo(
    () => paginateSlice(filteredProducts, currentPage, pageSize),
    [filteredProducts, currentPage, pageSize]
  );
  const totalPages = paginationMeta.totalPages;
  const safePage = paginationMeta.currentPage;

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((v) => !v);
    else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const openAddModal = () => {
    setEditingProduct(null);
    setFormState({
      barcode: `4230090${Math.floor(100000 + Math.random() * 899999)}`,
      name: '',
      category: selectedCategory === 'all' ? 'plumbing' : selectedCategory,
      subCategory: '',
      unit: 'قطعة',
      purchasePrice: 0,
      sellPrice: 0,
      wholesalePrice: 0,
      contractorPrice: 0,
      units: [],
      stock: 10,
      minStock: defaultMinStock,
      location: '',
      imageUrl: '',
      artwork: 'pvc_pipe',
      supplierId: '',
      warrantyMonths: 0,
      isFavorite: false,
      showInCatalog: true,
    });
    setModalOpen(true);
  };

  useEffect(() => {
    if (openNewProductNonce > 0) {
      openAddModal();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openNewProductNonce]);

  useUnsavedChangesGuard(modalOpen && formState.name.trim().length > 0);

  const openEditModal = (product: Product) => {
    setEditingProduct(product);
    setFormState({
      barcode: product.barcode,
      name: product.name,
      category: product.category,
      subCategory: product.subCategory || '',
      unit: product.unit,
      purchasePrice: product.purchasePrice,
      sellPrice: product.sellPrice,
      wholesalePrice: product.wholesalePrice || product.sellPrice,
      contractorPrice:
        product.contractorPrice || product.wholesalePrice || product.sellPrice,
      units: (product.units || []).map((u) => ({ ...u })),
      stock: product.stock,
      minStock: product.minStock,
      location: product.location || '',
      imageUrl: product.imageUrl || '',
      artwork: product.artwork,
      supplierId: product.supplierId || '',
      warrantyMonths: product.warrantyMonths || 0,
      isFavorite: Boolean(product.isFavorite),
      showInCatalog: product.showInCatalog !== false,
    });
    setModalOpen(true);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 180 * 1024) {
      onNotify('حجم صورة الصنف يجب أن يكون أقل من ١٨٠ كيلوبايت للمزامنة السحابية', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (dataUrl.length > 245000) {
        onNotify('حجم الصورة كبير جداً بعد الترميز، اختر صورة أصغر', 'error');
        return;
      }
      setFormState((prev) => ({ ...prev, imageUrl: dataUrl }));
    };
    reader.readAsDataURL(file);
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.name.trim()) {
      onNotify('يرجى إدخال اسم الصنف', 'error');
      return;
    }
    if (formState.sellPrice < 0 || formState.purchasePrice < 0) {
      onNotify('الأسعار يجب أن تكون موجبة', 'error');
      return;
    }

    const cleanPurchase = clampNonNegative(formState.purchasePrice);
    const cleanSell = clampNonNegative(formState.sellPrice);
    const cleanWholesale =
      formState.wholesalePrice > 0
        ? roundMoney(formState.wholesalePrice)
        : cleanSell;
    const cleanContractor =
      (formState.contractorPrice || 0) > 0
        ? roundMoney(formState.contractorPrice || 0)
        : cleanWholesale;
    const cleanUnits: ProductUnitOption[] = (formState.units || [])
      .filter((u) => u.name.trim() && Number(u.conversionFactor) > 0)
      .map((u) => ({
        ...u,
        name: u.name.trim(),
        conversionFactor: Math.max(1, Number(u.conversionFactor) || 1),
        sellPrice: clampNonNegative(u.sellPrice ?? cleanSell),
        wholesalePrice: clampNonNegative(u.wholesalePrice ?? cleanWholesale),
        contractorPrice: clampNonNegative(u.contractorPrice ?? cleanContractor),
      }));

    const payload: Omit<Product, 'id'> = {
      ...formState,
      subCategory: formState.subCategory?.trim() || '',
      purchasePrice: cleanPurchase,
      sellPrice: cleanSell,
      wholesalePrice: cleanWholesale,
      contractorPrice: cleanContractor,
      stock: clampNonNegative(formState.stock),
      minStock: Math.max(0, Math.round(formState.minStock)),
      units: cleanUnits,
      supplierId: formState.supplierId || undefined,
      warrantyMonths: Math.max(0, Math.round(formState.warrantyMonths || 0)),
      isFavorite: Boolean(formState.isFavorite),
      showInCatalog: formState.showInCatalog !== false,
    };

    if (editingProduct) {
      onUpdateProduct({ ...payload, id: editingProduct.id });
    } else {
      onAddProduct(payload);
    }
    setModalOpen(false);
  };

  const handleExportExcel = () => {
    const rows = filteredProducts.map((p) => {
      const base: Record<string, unknown> = {
        الباركود: p.barcode,
        'اسم الصنف': p.name,
        القسم: CATEGORY_MAP[p.category].label,
        'التصنيف الفرعي': p.subCategory || '',
        الوحدة: p.unit,
        'الكمية المتوفرة': p.stock,
        'حد إعادة الطلب': p.minStock,
      };
      if (effectiveCanViewCost) {
        base['سعر الشراء'] = p.purchasePrice;
      }
      base['سعر البيع قطاعي'] = p.sellPrice;
      base['سعر البيع جملة'] = p.wholesalePrice || p.sellPrice;
      base['سعر المقاول'] = p.contractorPrice || p.wholesalePrice || p.sellPrice;
      base['مكان التخزين'] = p.location || '';
      return base;
    });
    exportToExcel(
      rows,
      'الأصناف والمخزون',
      `inventory-${new Date().toISOString().slice(0, 10)}.xlsx`
    );
    onLogAction('export', 'المخزون', `تصدير ${filteredProducts.length} صنف إلى Excel`);
    onNotify('تم تصدير جدول المخزون إلى Excel بنجاح');
  };

  const handleDownloadTemplate = () => {
    downloadEmptyExcelTemplate(
      [
        'الباركود',
        'اسم الصنف',
        'القسم',
        'التصنيف الفرعي',
        'الوحدة',
        'الكمية المتوفرة',
        'حد إعادة الطلب',
        'سعر الشراء',
        'سعر البيع قطاعي',
        'سعر البيع جملة',
        'سعر المقاول',
        'مكان التخزين',
      ],
      {
        الباركود: '4230090999001',
        'اسم الصنف': 'مثال: محبس دفن إيطالي 1/2 بوصة',
        القسم: 'السباكة والمواسير',
        'التصنيف الفرعي': 'محابس وصمامات',
        الوحدة: 'قطعة',
        'الكمية المتوفرة': 25,
        'حد إعادة الطلب': 8,
        'سعر الشراء': 140,
        'سعر البيع قطاعي': 185,
        'سعر البيع جملة': 165,
        'سعر المقاول': 160,
        'مكان التخزين': 'ممر أ - رف 2',
      },
      'نموذج الأصناف',
      'inventory-import-template.xlsx'
    );
    onNotify('تم تحميل نموذج Excel الفارغ للاستيراد');
  };

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const rows = await parseExcelFile(file);
      let addedCount = 0;
      rows.forEach((row) => {
        const name = String(row['اسم الصنف'] || row['name'] || '').trim();
        if (!name || name.startsWith('مثال:')) return;
        const catStr = String(row['القسم'] || row['category'] || '');
        const catMatch = CATEGORIES.find(
          (c) => c.label === catStr || c.shortLabel === catStr
        );
        const sellPrice = Math.max(
          0,
          Number(row['سعر البيع قطاعي'] || row['سعر البيع'] || 0)
        );
        const wholesalePrice = Math.max(
          0,
          Number(row['سعر البيع جملة'] || sellPrice)
        );
        const contractorPrice = Math.max(
          0,
          Number(row['سعر المقاول'] || wholesalePrice)
        );
        onAddProduct({
          barcode:
            String(row['الباركود'] || '').trim() ||
            `4230090${Math.floor(100000 + Math.random() * 899999)}`,
          name,
          category: catMatch ? catMatch.id : 'tools',
          subCategory: String(row['التصنيف الفرعي'] || '').trim(),
          unit: String(row['الوحدة'] || 'قطعة'),
          stock: Math.max(0, Number(row['الكمية المتوفرة'] || 0)),
          minStock: Math.max(1, Number(row['حد إعادة الطلب'] || defaultMinStock)),
          purchasePrice: Math.max(0, Number(row['سعر الشراء'] || 0)),
          sellPrice,
          wholesalePrice,
          contractorPrice,
          location: String(row['مكان التخزين'] || ''),
          artwork: 'toolbox_wrench',
        });
        addedCount++;
      });

      if (addedCount > 0) {
        onLogAction('import', 'المخزون', `استيراد ${addedCount} صنف من ملف Excel`);
        onNotify(`تم استيراد ${formatNumber(addedCount)} صنف بنجاح`);
      } else {
        onNotify('لم يتم العثور على أصناف صالحة في الملف', 'error');
      }
    } catch {
      onNotify('تعذر قراءة ملف Excel، تأكد من صيغة الملف', 'error');
    }
    e.target.value = '';
  };

  return (
    <div className="flex flex-col h-full space-y-4">
      {/* Header & Top Action Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">إدارة المخزون والأصناف</h1>
          <p className="text-xs text-slate-500">
            متابعة الأرصدة، أسعار الشراء والبيع (قطاعي وجملة)، أماكن التخزين، وطباعة الباركود
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <input
            ref={excelInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleImportExcel}
            className="hidden"
          />
          <ActionBar
            items={[
              {
                key: 'template',
                node: (
                  <button
                    type="button"
                    onClick={handleDownloadTemplate}
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-semibold text-slate-600 bg-white border border-slate-200 hover:border-blue-300 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                    <span>نموذج فارغ</span>
                  </button>
                ),
              },
              {
                key: 'import',
                visible: canImportAction,
                node: (
                  <button
                    type="button"
                    onClick={() => excelInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-blue-300 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Upload className="w-4 h-4 text-blue-600" />
                    <span>استيراد Excel</span>
                  </button>
                ),
              },
              {
                key: 'export',
                visible: canExportAction,
                node: (
                  <button
                    type="button"
                    onClick={handleExportExcel}
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-blue-300 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="w-4 h-4 text-slate-600" />
                    <span>تصدير Excel</span>
                  </button>
                ),
              },
              {
                key: 'print',
                visible: canPrintAction,
                node: (
                  <button
                    type="button"
                    onClick={() => {
                      setBarcodeProductId(null);
                      setBarcodeModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Barcode className="w-4 h-4" />
                    <span>ملصقات الباركود والرفوف</span>
                  </button>
                ),
              },
              {
                key: 'stocktake',
                node: (
                  <button
                    type="button"
                    onClick={() => setStocktakeMode((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
                      stocktakeMode
                        ? 'bg-blue-800 text-white shadow-sm'
                        : 'bg-blue-600 text-white hover:bg-blue-700'
                    }`}
                  >
                    <ClipboardCheck className="w-4 h-4" />
                    <span>{stocktakeMode ? 'إنهاء الجرد' : 'جرد المخزن'}</span>
                  </button>
                ),
              },
              {
                key: 'add',
                node: (
                  <button
                    type="button"
                    onClick={openAddModal}
                    className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>إضافة صنف جديد</span>
                  </button>
                ),
              },
            ]}
          />
        </div>
      </div>

      {/* Summary Metrics Strip */}
      <div className="bg-white rounded-xl border border-blue-100 px-4 py-3 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={() => setStockFilter('all')}
            className={`font-semibold cursor-pointer ${
              stockFilter === 'all'
                ? 'text-blue-700 underline underline-offset-4'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            إجمالي الأصناف:{' '}
            <span className="tabular-nums font-bold">{formatNumber(summary.total)}</span>
          </button>
          <span className="text-slate-300">|</span>
          <button
            type="button"
            onClick={() => setStockFilter('available')}
            className={`font-semibold cursor-pointer ${
              stockFilter === 'available'
                ? 'text-emerald-700 underline underline-offset-4'
                : 'text-emerald-700/80 hover:text-emerald-800'
            }`}
          >
            متوفر:{' '}
            <span className="tabular-nums font-bold">
              {formatNumber(summary.available)} صنف
            </span>
          </button>
          <span className="text-slate-300">|</span>
          <button
            type="button"
            onClick={() => setStockFilter('low')}
            className={`font-semibold cursor-pointer ${
              stockFilter === 'low'
                ? 'text-amber-700 underline underline-offset-4'
                : 'text-amber-700/90 hover:text-amber-800'
            }`}
          >
            حد إعادة الطلب:{' '}
            <span className="tabular-nums font-bold">{formatNumber(summary.low)} صنف</span>
          </button>
          <span className="text-slate-300">|</span>
          <button
            type="button"
            onClick={() => setStockFilter('out')}
            className={`font-semibold cursor-pointer ${
              stockFilter === 'out'
                ? 'text-rose-700 underline underline-offset-4'
                : 'text-rose-600 hover:text-rose-800'
            }`}
          >
            نفذت الكمية:{' '}
            <span className="tabular-nums font-bold">{formatNumber(summary.out)} صنف</span>
          </button>
        </div>

        {effectiveCanViewCost && (
          <div className="text-blue-800 font-bold tabular-nums">
            القيمة الإجمالية للمخزون: {formatCurrency(summary.totalValue, currency)}
          </div>
        )}
      </div>

      {/* Search & Category Filter Toolbar */}
      <div className="bg-white rounded-xl border border-blue-100 p-3 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث باسم الصنف، الباركود، مكان التخزين، أو القسم..."
              className="w-full pr-9 pl-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500 focus:bg-white"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            title="بحث بالباركود بالكاميرا"
            className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Camera className="w-4 h-4" />
            <span className="hidden sm:inline">كاميرا</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
              selectedCategory === 'all'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-600 hover:bg-blue-50 hover:text-blue-700'
            }`}
          >
            الكل ({formatNumber(products.length)})
          </button>
          {CATEGORIES.map((cat) => {
            const count = products.filter((p) => p.category === cat.id).length;
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-blue-50 hover:text-blue-700'
                }`}
              >
                {cat.shortLabel} ({formatNumber(count)})
              </button>
            );
          })}
        </div>
      </div>

      {/* Inventory Table */}
      <div className="flex-1 min-h-0 bg-white rounded-xl border border-blue-100 flex flex-col overflow-hidden">
        <div className="flex-1 overflow-auto desktop-scroll">
          <table className="w-full text-right border-collapse">
            <thead className="bg-[#F4F8FF] text-slate-600 text-xs font-bold sticky top-0 z-10 border-b border-blue-100">
              <tr>
                <th className="py-2.5 px-3">الباركود</th>
                <th className="py-2.5 px-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('name')}
                    className="inline-flex items-center gap-1 hover:text-blue-700 cursor-pointer"
                  >
                    <span>اسم الصنف</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3">القسم</th>
                <th className="py-2.5 px-3">مكان التخزين</th>
                <th className="py-2.5 px-3 text-center">
                  <button
                    type="button"
                    onClick={() => toggleSort('stock')}
                    className="inline-flex items-center gap-1 hover:text-blue-700 cursor-pointer"
                  >
                    <span>الكمية</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                {effectiveCanViewCost && (
                  <th className="py-2.5 px-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('purchasePrice')}
                      className="inline-flex items-center gap-1 hover:text-blue-700 cursor-pointer"
                    >
                      <span>متوسط الشراء</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                )}
                <th className="py-2.5 px-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('sellPrice')}
                    className="inline-flex items-center gap-1 hover:text-blue-700 cursor-pointer"
                  >
                    <span>قطاعي / جملة</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-center">الحالة</th>
                <th className="py-2.5 px-3 text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {paginatedProducts.length === 0 ? (
                <tr>
                  <td colSpan={effectiveCanViewCost ? 9 : 8} className="py-12 text-center text-slate-400">
                    لا توجد أصناف مطابقة للفلترة الحالية.
                  </td>
                </tr>
              ) : (
                paginatedProducts.map((product) => {
                  const isOut = product.stock === 0;
                  const isLow = product.stock > 0 && product.stock <= product.minStock;
                  return (
                    <tr key={product.id} className="hover:bg-blue-50/40 transition-colors">
                      <td className="py-2.5 px-3 font-mono text-slate-500 tabular-nums">
                        {product.barcode}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2.5">
                          {product.imageUrl ? (
                            <img
                              src={product.imageUrl}
                              alt={product.name}
                              className="w-8 h-8 rounded-lg object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <ProductArtworkIcon
                              artwork={product.artwork}
                              className="w-8 h-8 shrink-0"
                            />
                          )}
                          <div>
                            <div className="font-semibold text-slate-800">{product.name}</div>
                            <div className="text-[10px] text-slate-400 tabular-nums flex flex-wrap items-center gap-1.5">
                              <span>
                                الوحدة: {product.unit} · حد الطلب: {formatNumber(product.minStock)}
                                {(product.warrantyMonths || 0) > 0
                                  ? ` · ضمان ${formatNumber(product.warrantyMonths || 0)} شهر`
                                  : ''}
                              </span>
                              {product.subCategory && (
                                <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 font-semibold">
                                  {product.subCategory}
                                </span>
                              )}
                              {product.units && product.units.length > 0 && (
                                <span className="px-1.5 py-0.2 rounded bg-blue-50 text-blue-700 font-semibold">
                                  +{formatNumber(product.units.length)} وحدات
                                </span>
                              )}
                              {product.showInCatalog === false && (
                                <span className="px-1.5 py-0.2 rounded bg-rose-50 text-rose-700 font-semibold">
                                  مخفي عن الكتالوج
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">
                        <div>{CATEGORY_MAP[product.category].shortLabel}</div>
                        {product.subCategory && (
                          <div className="text-[10px] text-slate-400">{product.subCategory}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-500">
                        {product.location || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        {stocktakeMode ? (
                          <input
                            type="number"
                            min={0}
                            value={product.stock}
                            onChange={(e) =>
                              onAdjustStock(
                                product.id,
                                Math.max(0, Number(e.target.value) || 0)
                              )
                            }
                            className="w-20 text-center py-1 px-2 border border-blue-300 rounded-md font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                        ) : (
                          <span className="font-bold text-slate-900 tabular-nums">
                            {formatNumber(product.stock)}
                          </span>
                        )}
                      </td>
                      {effectiveCanViewCost && (
                        <td className="py-2.5 px-3 text-slate-700 tabular-nums">
                          {formatCurrency(product.purchasePrice, currency)}
                        </td>
                      )}
                      <td className="py-2.5 px-3 tabular-nums">
                        <div className="font-bold text-blue-700">
                          {formatCurrency(product.sellPrice, currency)}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          جملة:{' '}
                          {formatCurrency(
                            product.wholesalePrice || product.sellPrice,
                            currency
                          )}
                          {product.contractorPrice && product.contractorPrice > 0
                            ? ` · مقاول: ${formatCurrency(product.contractorPrice, currency)}`
                            : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md font-semibold text-[11px] ${
                            isOut
                              ? 'bg-rose-50 text-rose-700'
                              : isLow
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {isOut ? 'نفذت الكمية' : isLow ? 'منخفض' : 'متوفر'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <ActionBar
                          align="center"
                          wrap={false}
                          items={[
                            {
                              key: 'fav',
                              node: (
                                <InteractiveIconButton
                                  onClick={() =>
                                    onUpdateProduct({
                                      ...product,
                                      isFavorite: !product.isFavorite,
                                    })
                                  }
                                  title={
                                    product.isFavorite
                                      ? 'إزالة من مفضلة نقطة البيع'
                                      : 'إضافة إلى مفضلة نقطة البيع'
                                  }
                                  className={`w-7 h-7 rounded-lg ${
                                    product.isFavorite
                                      ? 'text-amber-500 bg-amber-50 hover:bg-amber-100'
                                      : 'text-slate-400 hover:bg-slate-100'
                                  }`}
                                >
                                  <Star
                                    className="w-3.5 h-3.5"
                                    fill={product.isFavorite ? 'currentColor' : 'none'}
                                  />
                                </InteractiveIconButton>
                              ),
                            },
                            {
                              key: 'edit',
                              visible: canEditAction,
                              node: (
                                <InteractiveIconButton
                                  onClick={() => openEditModal(product)}
                                  title="تعديل الصنف"
                                  className="w-7 h-7 rounded-lg text-slate-600 hover:bg-blue-100 hover:text-blue-700"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </InteractiveIconButton>
                              ),
                            },
                            {
                              key: 'barcode',
                              visible: canPrintAction,
                              node: (
                                <InteractiveIconButton
                                  onClick={() => {
                                    setBarcodeProductId(product.id);
                                    setBarcodeModalOpen(true);
                                  }}
                                  title="طباعة ملصق باركود"
                                  className="w-7 h-7 rounded-lg text-blue-600 hover:bg-blue-100"
                                >
                                  <Barcode className="w-3.5 h-3.5" />
                                </InteractiveIconButton>
                              ),
                            },
                            {
                              key: 'restock',
                              visible: canEditAction,
                              node: (
                                <InteractiveIconButton
                                  onClick={() => onAdjustStock(product.id, product.stock + 10)}
                                  title="تزويد سريع (+10)"
                                  className="w-7 h-7 rounded-lg text-emerald-600 hover:bg-emerald-100"
                                >
                                  <RefreshCw className="w-3.5 h-3.5" />
                                </InteractiveIconButton>
                              ),
                            },
                            {
                              key: 'delete',
                              visible: canDeleteAction,
                              node: (
                                <InteractiveIconButton
                                  onClick={() => setDeleteTarget(product)}
                                  title="حذف الصنف"
                                  rippleColor="bg-rose-400/40"
                                  className="w-7 h-7 rounded-lg text-rose-500 hover:bg-rose-50 hover:text-rose-700"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </InteractiveIconButton>
                              ),
                            },
                          ]}
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer Pagination (Sliding Window for large catalogs) */}
        <div className="px-4 py-2.5 border-t border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex items-center gap-3">
            <span className="tabular-nums">
              عرض{' '}
              {filteredProducts.length === 0
                ? 0
                : formatNumber(paginationMeta.startIndex + 1)}{' '}
              – {formatNumber(paginationMeta.endIndex)} من أصل{' '}
              {formatNumber(filteredProducts.length)} صنف
            </span>
            <select
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value) || 12)}
              className="px-2 py-1 rounded border border-slate-200 bg-white text-slate-700 font-semibold"
            >
              {[12, 25, 50, 100].map((size) => (
                <option key={size} value={size}>
                  {formatNumber(size)} / صفحة
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-blue-50 disabled:opacity-40 cursor-pointer"
            >
              السابق
            </button>
            {paginationMeta.pages[0] > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => setCurrentPage(1)}
                  className="w-7 h-7 rounded-md font-bold tabular-nums bg-white border border-slate-200 text-slate-600 hover:bg-blue-50 cursor-pointer"
                >
                  {formatNumber(1)}
                </button>
                <span className="px-1 text-slate-400">...</span>
              </>
            )}
            {paginationMeta.pages.map((pageNum) => (
              <button
                key={pageNum}
                type="button"
                onClick={() => setCurrentPage(pageNum)}
                className={`w-7 h-7 rounded-md font-bold tabular-nums cursor-pointer ${
                  pageNum === safePage
                    ? 'bg-blue-600 text-white'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-blue-50'
                }`}
              >
                {formatNumber(pageNum)}
              </button>
            ))}
            {paginationMeta.pages[paginationMeta.pages.length - 1] < totalPages && (
              <>
                <span className="px-1 text-slate-400">...</span>
                <button
                  type="button"
                  onClick={() => setCurrentPage(totalPages)}
                  className="w-7 h-7 rounded-md font-bold tabular-nums bg-white border border-slate-200 text-slate-600 hover:bg-blue-50 cursor-pointer"
                >
                  {formatNumber(totalPages)}
                </button>
              </>
            )}
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="px-2.5 py-1 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-blue-50 disabled:opacity-40 cursor-pointer"
            >
              التالي
            </button>
          </div>

          <span className="text-emerald-700 font-semibold">فهرسة بحث سريعة</span>
        </div>
      </div>

      {/* Add / Edit Product Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-[#F4F8FF]">
              <h3 className="text-base font-bold text-slate-900">
                {editingProduct ? 'تعديل بيانات الصنف' : 'إضافة صنف جديد للمخزن'}
              </h3>
              <InteractiveIconButton
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
              >
                <X className="w-4 h-4" />
              </InteractiveIconButton>
            </div>

            <form
              onSubmit={handleSaveForm}
              className="p-5 space-y-4 text-xs overflow-y-auto desktop-scroll"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">اسم الصنف</label>
                  <input
                    type="text"
                    required
                    value={formState.name}
                    onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                    placeholder="مثال: ماسورة PVC 1 بوصة (الشريف)"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>

                {isFieldVisible('product', 'barcode') && (
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {getFieldLabel('product', 'barcode', 'الكود / الباركود')}
                      {isFieldRequired('product', 'barcode') && (
                        <span className="text-rose-600 mr-1">*</span>
                      )}
                    </label>
                    <input
                      type="text"
                      required={isFieldRequired('product', 'barcode')}
                      readOnly={isFieldReadOnly('product', 'barcode')}
                      value={formState.barcode}
                      onChange={(e) => setFormState({ ...formState, barcode: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums focus:outline-none focus:border-blue-500 read-only:bg-slate-100"
                    />
                  </div>
                )}

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">القسم</label>
                  <select
                    value={formState.category}
                    onChange={(e) =>
                      setFormState({ ...formState, category: e.target.value as CategoryId })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-500"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    التصنيف الفرعي (اختياري)
                  </label>
                  <input
                    type="text"
                    value={formState.subCategory || ''}
                    onChange={(e) =>
                      setFormState({ ...formState, subCategory: e.target.value })
                    }
                    placeholder="مثال: مواسير ضغط عالي / مفاتيح ذكية"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    الوحدة الأساسية
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.unit}
                    onChange={(e) => setFormState({ ...formState, unit: e.target.value })}
                    placeholder="قطعة / متر / لفة / جالون"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    مكان التخزين
                  </label>
                  <input
                    type="text"
                    value={formState.location || ''}
                    onChange={(e) => setFormState({ ...formState, location: e.target.value })}
                    placeholder="مثال: ممر أ - رف 2"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>

                {effectiveCanViewCost && (
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      سعر الشراء ({currency})
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      required
                      value={formState.purchasePrice}
                      onChange={(e) =>
                        setFormState({
                          ...formState,
                          purchasePrice: Number(e.target.value) || 0,
                        })
                      }
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums focus:outline-none focus:border-blue-500"
                    />
                  </div>
                )}

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    سعر البيع قطاعي ({currency})
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    required
                    value={formState.sellPrice}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        sellPrice: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    سعر البيع جملة ({currency})
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    required
                    value={formState.wholesalePrice}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        wholesalePrice: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    سعر المقاولين ({currency})
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={formState.contractorPrice || 0}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        contractorPrice: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    الكمية الحالية ({formState.unit || 'وحدة'})
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={formState.stock}
                    onChange={(e) =>
                      setFormState({ ...formState, stock: Number(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    حد إعادة الطلب
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={formState.minStock}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        minStock: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    الأيقونة الافتراضية
                  </label>
                  <select
                    value={formState.artwork}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        artwork: e.target.value as ProductArtwork,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-500"
                  >
                    {ARTWORK_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    المورد الافتراضي (لقوائم الأسعار والضمان)
                  </label>
                  <select
                    value={formState.supplierId || ''}
                    onChange={(e) =>
                      setFormState({ ...formState, supplierId: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-500"
                  >
                    <option value="">غير محدد</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    مدة الضمان (بالشهور — 0 بدون ضمان)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="120"
                    value={formState.warrantyMonths || 0}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        warrantyMonths: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="inline-flex items-center gap-2 p-2.5 rounded-lg bg-amber-50/70 border border-amber-200 cursor-pointer w-full">
                    <input
                      type="checkbox"
                      checked={Boolean(formState.isFavorite)}
                      onChange={(e) =>
                        setFormState({ ...formState, isFavorite: e.target.checked })
                      }
                      className="rounded border-amber-300 text-amber-500"
                    />
                    <span className="font-semibold text-slate-800">
                      إظهار في شريط المفضلة بنقطة البيع
                    </span>
                  </label>

                  <label className="inline-flex items-center gap-2 p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200 cursor-pointer w-full">
                    <input
                      type="checkbox"
                      checked={formState.showInCatalog !== false}
                      onChange={(e) =>
                        setFormState({
                          ...formState,
                          showInCatalog: e.target.checked,
                        })
                      }
                      className="rounded border-emerald-300 text-emerald-600"
                    />
                    <span className="font-semibold text-slate-800">
                      إظهار الصنف في الكتالوج العام للعملاء (بدون سعر الشراء)
                    </span>
                  </label>
                </div>

                {/* Multi-unit options builder */}
                <div className="sm:col-span-2 p-3 rounded-xl bg-blue-50/50 border border-blue-100 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-800">
                        وحدات القياس الإضافية (مثل كرتونة / ربطة / لفة)
                      </div>
                      <div className="text-[11px] text-slate-500">
                        يُخصم المخزون تلقائياً بالوحدة الأساسية ({formState.unit || 'قطعة'}) مضروباً في معامل التحويل
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setFormState((prev) => ({
                          ...prev,
                          units: [
                            ...(prev.units || []),
                            {
                              id: `u-${Date.now()}`,
                              name: 'كرتونة',
                              conversionFactor: 10,
                              sellPrice: (prev.sellPrice || 0) * 10,
                              wholesalePrice: (prev.wholesalePrice || prev.sellPrice || 0) * 10,
                              contractorPrice:
                                (prev.contractorPrice || prev.wholesalePrice || prev.sellPrice || 0) * 10,
                              barcode: '',
                            },
                          ],
                        }))
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 text-white font-bold text-[11px] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>إضافة وحدة</span>
                    </button>
                  </div>

                  {(formState.units || []).length > 0 && (
                    <div className="space-y-2 pt-1">
                      {(formState.units || []).map((u, idx) => (
                        <div
                          key={u.id}
                          className="grid grid-cols-2 sm:grid-cols-6 gap-2 bg-white p-2 rounded-lg border border-blue-100 items-end"
                        >
                          <div>
                            <label className="block text-[10px] text-slate-500 mb-0.5">اسم الوحدة</label>
                            <input
                              type="text"
                              value={u.name}
                              onChange={(e) => {
                                const val = e.target.value;
                                setFormState((prev) => ({
                                  ...prev,
                                  units: (prev.units || []).map((item, i) =>
                                    i === idx ? { ...item, name: val } : item
                                  ),
                                }));
                              }}
                              className="w-full px-2 py-1 border border-slate-200 rounded text-xs font-semibold"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-slate-500 mb-0.5">
                              تساوي ({formState.unit})
                            </label>
                            <input
                              type="number"
                              min="1"
                              value={u.conversionFactor}
                              onChange={(e) => {
                                const val = Math.max(1, Number(e.target.value) || 1);
                                setFormState((prev) => ({
                                  ...prev,
                                  units: (prev.units || []).map((item, i) =>
                                    i === idx ? { ...item, conversionFactor: val } : item
                                  ),
                                }));
                              }}
                              className="w-full px-2 py-1 border border-slate-200 rounded text-xs font-bold tabular-nums"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-slate-500 mb-0.5">سعر قطاعي</label>
                            <input
                              type="number"
                              min="0"
                              step="0.5"
                              value={u.sellPrice ?? 0}
                              onChange={(e) => {
                                const val = Math.max(0, Number(e.target.value) || 0);
                                setFormState((prev) => ({
                                  ...prev,
                                  units: (prev.units || []).map((item, i) =>
                                    i === idx ? { ...item, sellPrice: val } : item
                                  ),
                                }));
                              }}
                              className="w-full px-2 py-1 border border-slate-200 rounded text-xs font-bold tabular-nums"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-slate-500 mb-0.5">سعر جملة</label>
                            <input
                              type="number"
                              min="0"
                              step="0.5"
                              value={u.wholesalePrice ?? 0}
                              onChange={(e) => {
                                const val = Math.max(0, Number(e.target.value) || 0);
                                setFormState((prev) => ({
                                  ...prev,
                                  units: (prev.units || []).map((item, i) =>
                                    i === idx ? { ...item, wholesalePrice: val } : item
                                  ),
                                }));
                              }}
                              className="w-full px-2 py-1 border border-slate-200 rounded text-xs tabular-nums"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-slate-500 mb-0.5">سعر مقاول</label>
                            <input
                              type="number"
                              min="0"
                              step="0.5"
                              value={u.contractorPrice ?? 0}
                              onChange={(e) => {
                                const val = Math.max(0, Number(e.target.value) || 0);
                                setFormState((prev) => ({
                                  ...prev,
                                  units: (prev.units || []).map((item, i) =>
                                    i === idx ? { ...item, contractorPrice: val } : item
                                  ),
                                }));
                              }}
                              className="w-full px-2 py-1 border border-slate-200 rounded text-xs tabular-nums"
                            />
                          </div>
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() =>
                                setFormState((prev) => ({
                                  ...prev,
                                  units: (prev.units || []).filter((_, i) => i !== idx),
                                }))
                              }
                              className="p-1.5 text-rose-500 hover:bg-rose-50 rounded cursor-pointer"
                              title="حذف الوحدة"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Image upload */}
                <div className="sm:col-span-2 flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="flex items-center gap-3">
                    {formState.imageUrl ? (
                      <img
                        src={formState.imageUrl}
                        alt="معاينة"
                        className="w-12 h-12 rounded-lg object-cover border border-slate-200"
                      />
                    ) : (
                      <ProductArtworkIcon artwork={formState.artwork} className="w-12 h-12" />
                    )}
                    <div>
                      <div className="font-bold text-slate-800">صورة الصنف (اختياري)</div>
                      <div className="text-[11px] text-slate-500">
                        ارفع صورة خاصة للصنف أو اعتمد على الأيقونة الهندسية
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <input
                      ref={imageInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                    {formState.imageUrl && (
                      <button
                        type="button"
                        onClick={() => setFormState({ ...formState, imageUrl: '' })}
                        className="px-2.5 py-1.5 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                      >
                        إزالة
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setCameraModalOpen(true)}
                      data-testid="open-product-camera-btn"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-emerald-700 bg-white border border-emerald-200 hover:bg-emerald-50 rounded-lg cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>التقاط بالكاميرا</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => imageInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-blue-700 bg-white border border-blue-200 hover:bg-blue-50 rounded-lg cursor-pointer"
                    >
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>اختيار صورة</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm cursor-pointer"
                >
                  {editingProduct ? 'حفظ التعديلات' : 'إضافة للمخزن'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Barcode Labels Printer Modal */}
      <BarcodeLabelsModal
        open={barcodeModalOpen}
        products={products}
        initialProductId={barcodeProductId}
        storeName={storeName}
        currency={currency}
        onClose={() => setBarcodeModalOpen(false)}
      />

      <CameraCaptureModal
        open={cameraModalOpen}
        onClose={() => setCameraModalOpen(false)}
        onCapture={(dataUrl) => {
          setFormState((prev) => ({ ...prev, imageUrl: dataUrl }));
          onNotify('تم التقاط صورة الصنف بنجاح');
        }}
      />

      <BarcodeScannerModal
        open={scannerOpen}
        title="بحث عن صنف بالكاميرا"
        onDetected={(code) => {
          setSearch(code);
          setScannerOpen(false);
        }}
        onClose={() => setScannerOpen(false)}
      />

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        open={deleteTarget !== null}
        title="تأكيد حذف صنف"
        message={
          deleteTarget
            ? `هل أنت متأكد من حذف الصنف "${deleteTarget.name}" نهائياً من قاعدة بيانات المخزون؟`
            : ''
        }
        onConfirm={() => {
          if (deleteTarget) {
            onDeleteProduct(deleteTarget.id);
          }
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
