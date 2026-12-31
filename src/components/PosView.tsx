import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Barcode,
  Building2,
  Camera,
  Clock,
  Hand,
  Minus,
  PauseCircle,
  Plus,
  Printer,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { CATEGORIES } from '../data/seedData';
import {
  CartItem,
  CategoryId,
  Customer,
  CustomerProject,
  CustomerSpecialPrice,
  Employee,
  HeldInvoice,
  PaymentMethod,
  Product,
} from '../types/store';
import { formatCurrency, formatNumber, formatTimeArabic } from '../utils/formatters';
import { resolveEffectiveSellPrice } from '../utils/phase8';
import { clampNonNegative, roundMoney } from '../utils/rounding';
import { ProductSearchIndex } from '../utils/searchIndex';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { useTenantCustomization } from '../context/TenantCustomizationContext';
import { ConfirmModal } from './ConfirmModal';
import { InteractiveIconButton } from './InteractiveIconButton';
import { ProductArtworkIcon } from './ProductArtworkIcon';
import { useUnsavedChangesGuard } from '../utils/navigationGuard';

interface PosViewProps {
  products: Product[];
  customers: Customer[];
  onAddCustomer: (cust: Omit<Customer, 'id' | 'lastActivity'>) => string;
  heldInvoices: HeldInvoice[];
  nextInvoiceNumber: number;
  currency: string;
  vatEnabled: boolean;
  vatRate: number;
  initialCategory?: 'all' | CategoryId;
  customerProjects?: CustomerProject[];
  customerSpecialPrices?: CustomerSpecialPrice[];
  employees?: Employee[];
  posTouchMode?: boolean;
  canEditSellPrice?: boolean;
  maxDiscountPercent?: number;
  canSellBelowCost?: boolean;
  onToggleTouchMode?: (enabled: boolean) => void;
  onToggleFavoriteProduct?: (product: Product) => void;
  onCompleteSale: (payload: {
    items: CartItem[];
    customerId: string | null;
    customerName: string;
    discount: number;
    taxRate: number;
    taxAmount: number;
    paymentMethod: PaymentMethod;
    paidAmount: number;
    projectId?: string;
    projectName?: string;
    salespersonId?: string;
    salespersonName?: string;
  }) => void;
  onHoldInvoice: (payload: {
    items: CartItem[];
    customerId: string | null;
    discount: number;
  }) => void;
  onDeleteHeldInvoice: (id: string) => void;
}

export const PosView: React.FC<PosViewProps> = ({
  products,
  customers,
  onAddCustomer,
  heldInvoices,
  nextInvoiceNumber,
  currency,
  vatEnabled,
  vatRate,
  initialCategory = 'all',
  customerProjects = [],
  customerSpecialPrices = [],
  employees = [],
  posTouchMode = false,
  canEditSellPrice = true,
  maxDiscountPercent = 100,
  canSellBelowCost = true,
  onToggleTouchMode,
  onToggleFavoriteProduct,
  onCompleteSale,
  onHoldInvoice,
  onDeleteHeldInvoice,
}) => {
  const {
    canAction,
    isFieldVisible,
    restrictions,
    filterPosProducts,
  } = useTenantCustomization();
  const effectiveProducts = useMemo(
    () => filterPosProducts(products),
    [filterPosProducts, products]
  );
  const visibleCategories = useMemo(() => {
    const counts = new Map<CategoryId, number>();
    for (const p of effectiveProducts) {
      if (restrictions.posHiddenCategories.includes(p.category)) continue;
      counts.set(p.category, (counts.get(p.category) || 0) + 1);
    }
    const knownById = new Map(CATEGORIES.map((c) => [c.id, c]));
    const result: { id: CategoryId; label: string; count: number }[] = [];
    for (const cat of CATEGORIES) {
      const count = counts.get(cat.id) || 0;
      if (count > 0) {
        result.push({ id: cat.id, label: cat.label, count });
        counts.delete(cat.id);
      }
    }
    for (const [catId, count] of counts.entries()) {
      if (count > 0) {
        result.push({
          id: catId,
          label: knownById.get(catId)?.label || String(catId),
          count,
        });
      }
    }
    return result;
  }, [effectiveProducts, restrictions.posHiddenCategories]);
  const effectiveCanEditSellPrice = canEditSellPrice && canAction('editPrice');
  const effectiveCanDiscount =
    canAction('discount') && isFieldVisible('salesInvoice', 'discount');
  const effectiveMaxDiscountPercent = canAction('discount')
    ? Math.min(maxDiscountPercent, restrictions.maxDiscountPercent)
    : 0;
  const effectiveCanSellBelowCost =
    canSellBelowCost && !restrictions.preventSellBelowCost;

  const [selectedCategory, setSelectedCategory] = useState<'all' | CategoryId>(
    initialCategory
  );
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [discount, setDiscount] = useState<number>(0);
  const [applyVat, setApplyVat] = useState<boolean>(vatEnabled);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [newCustomer, setNewCustomer] = useState<{
    name: string;
    phone: string;
    type: 'retail' | 'contractor';
  }>({ name: '', phone: '', type: 'retail' });
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [selectedSalespersonId, setSelectedSalespersonId] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [partialPaid, setPartialPaid] = useState<string>('');
  const [cashReceived, setCashReceived] = useState<string>('');
  const [customerPickerOpen, setCustomerPickerOpen] = useState(false);
  const [heldModalOpen, setHeldModalOpen] = useState(false);
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [priceMode, setPriceMode] = useState<'retail' | 'wholesale' | 'contractor'>('retail');
  const [localTouchMode, setLocalTouchMode] = useState<boolean>(posTouchMode);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(48);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);

  useUnsavedChangesGuard(
    cart.length > 0,
    'لديك فاتورة مفتوحة في نقطة البيع لم يتم إتمامها، هل تريد الخروج؟'
  );

  useEffect(() => {
    setLocalTouchMode(posTouchMode);
  }, [posTouchMode]);

  const touchMode = onToggleTouchMode ? posTouchMode : localTouchMode;

  useEffect(() => {
    setSelectedCategory(initialCategory);
  }, [initialCategory]);

  useEffect(() => {
    setVisibleLimit(48);
  }, [selectedCategory, search]);

  useEffect(() => {
    setApplyVat(vatEnabled);
  }, [vatEnabled]);

  const showToast = (msg: string) => {
    setFeedbackMsg(msg);
    window.setTimeout(() => setFeedbackMsg(null), 2600);
  };

  const resolveProductUnitPricing = (
    product: Product,
    unitName: string,
    mode: 'retail' | 'wholesale' | 'contractor',
    custId: string | null = selectedCustomerId
  ): {
    sellPrice: number;
    purchasePrice: number;
    conversionFactor: number;
    isSpecialPrice: boolean;
  } => {
    const unitOpt = (product.units || []).find((u) => u.name === unitName);
    const factor = unitOpt ? Math.max(1, unitOpt.conversionFactor || 1) : 1;
    const eff = resolveEffectiveSellPrice({
      product,
      priceMode: mode,
      customerId: custId,
      specialPrices: customerSpecialPrices,
      unitName,
      conversionFactor: factor,
    });

    return {
      sellPrice: Number(eff.price.toFixed(2)),
      purchasePrice: Number((product.purchasePrice * factor).toFixed(2)),
      conversionFactor: factor,
      isSpecialPrice: eff.isSpecialPrice,
    };
  };

  const retailAndContractors = useMemo(
    () => customers.filter((c) => c.type !== 'supplier'),
    [customers]
  );

  const selectedCustomer = useMemo(
    () => retailAndContractors.find((c) => c.id === selectedCustomerId) || null,
    [retailAndContractors, selectedCustomerId]
  );

  const customerActiveProjects = useMemo(() => {
    if (!selectedCustomerId) return [];
    return customerProjects.filter(
      (p) => p.customerId === selectedCustomerId && p.status === 'active'
    );
  }, [customerProjects, selectedCustomerId]);

  const activeEmployees = useMemo(
    () => employees.filter((e) => e.active),
    [employees]
  );

  const productIndex = useMemo(
    () => new ProductSearchIndex(effectiveProducts),
    [effectiveProducts]
  );

  const filteredProducts = useMemo(() => {
    return productIndex.search(
      search,
      (p) => selectedCategory === 'all' || p.category === selectedCategory
    );
  }, [productIndex, selectedCategory, search]);

  const visibleProducts = useMemo(
    () => filteredProducts.slice(0, visibleLimit),
    [filteredProducts, visibleLimit]
  );

  const subtotal = useMemo(
    () => roundMoney(cart.reduce((sum, item) => sum + item.sellPrice * item.quantity, 0)),
    [cart]
  );

  const safeDiscount = canAction('discount')
    ? roundMoney(Math.min(clampNonNegative(discount), subtotal))
    : 0;
  const taxableAmount = roundMoney(Math.max(0, subtotal - safeDiscount));
  const activeTaxRate = applyVat && vatRate > 0 ? vatRate : 0;
  const taxAmount = roundMoney((taxableAmount * activeTaxRate) / 100);
  const grandTotal = roundMoney(taxableAmount + taxAmount);

  const addToCart = (product: Product) => {
    if (product.stock <= 0) {
      showToast('هذا الصنف نفذت كميته من المخزن');
      return;
    }

    setCart((prev) => {
      const existing = prev.find((i) => i.productId === product.id);
      if (existing) {
        const factor = existing.conversionFactor || 1;
        const nextBaseQty = (existing.quantity + 1) * factor;
        if (nextBaseQty > product.stock) {
          showToast(`الحد الأقصى المتوفر في المخزن هو ${product.stock} ${product.unit}`);
          return prev;
        }
        return prev.map((i) =>
          i.productId === product.id
            ? {
                ...i,
                quantity: i.quantity + 1,
                baseQuantity: nextBaseQty,
              }
            : i
        );
      }
      const pricing = resolveProductUnitPricing(product, product.unit, priceMode);
      return [
        ...prev,
        {
          productId: product.id,
          barcode: product.barcode,
          name: product.name,
          unit: product.unit,
          conversionFactor: pricing.conversionFactor,
          baseQuantity: pricing.conversionFactor,
          sellPrice: pricing.sellPrice,
          purchasePrice: pricing.purchasePrice,
          quantity: 1,
          artwork: product.artwork,
        },
      ];
    });
  };

  const applyPricingForCustomerAndMode = (
    custId: string | null,
    nextMode: 'retail' | 'wholesale' | 'contractor'
  ) => {
    setPriceMode(nextMode);
    setCart((prev) =>
      prev.map((item) => {
        const prod = products.find((p) => p.id === item.productId);
        if (!prod) return item;
        const pricing = resolveProductUnitPricing(prod, item.unit, nextMode, custId);
        return {
          ...item,
          sellPrice: pricing.sellPrice,
          purchasePrice: pricing.purchasePrice,
          conversionFactor: pricing.conversionFactor,
          baseQuantity: item.quantity * pricing.conversionFactor,
        };
      })
    );
  };

  const handleChangePriceMode = (nextMode: 'retail' | 'wholesale' | 'contractor') => {
    applyPricingForCustomerAndMode(selectedCustomerId, nextMode);
  };

  const updateCartUnit = (productId: string, nextUnitName: string) => {
    const prod = products.find((p) => p.id === productId);
    if (!prod) return;
    const pricing = resolveProductUnitPricing(prod, nextUnitName, priceMode);
    setCart((prev) =>
      prev.map((item) => {
        if (item.productId !== productId) return item;
        const maxQty = Math.floor(prod.stock / pricing.conversionFactor);
        if (maxQty <= 0) {
          showToast(
            `الرصيد (${prod.stock} ${prod.unit}) غير كافٍ لوحدة "${nextUnitName}" (معامل ${pricing.conversionFactor})`
          );
          return item;
        }
        const safeQty = Math.min(item.quantity, maxQty);
        return {
          ...item,
          unit: nextUnitName,
          conversionFactor: pricing.conversionFactor,
          baseQuantity: safeQty * pricing.conversionFactor,
          sellPrice: pricing.sellPrice,
          purchasePrice: pricing.purchasePrice,
          quantity: safeQty,
        };
      })
    );
  };

  const updateCartQty = (productId: string, delta: number) => {
    const prod = products.find((p) => p.id === productId);
    const maxStock = prod ? prod.stock : 9999;

    setCart((prev) =>
      prev
        .map((item) => {
          if (item.productId !== productId) return item;
          const nextQty = item.quantity + delta;
          if (nextQty <= 0) return null;
          const factor = item.conversionFactor || 1;
          const nextBaseQty = nextQty * factor;
          if (nextBaseQty > maxStock) {
            showToast(`الكمية المتوفرة بالمخزن ${maxStock} ${prod?.unit || ''} فقط`);
            return item;
          }
          return {
            ...item,
            quantity: nextQty,
            baseQuantity: nextBaseQty,
          };
        })
        .filter((item): item is CartItem => item !== null)
    );
  };

  const updateCartPrice = (productId: string, newPrice: number) => {
    if (!effectiveCanEditSellPrice) {
      showToast('ليس لديك صلاحية تعديل سعر البيع');
      return;
    }
    setCart((prev) =>
      prev.map((item) =>
        item.productId === productId
          ? { ...item, sellPrice: clampNonNegative(newPrice) }
          : item
      )
    );
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.productId !== productId));
  };

  const resetCart = () => {
    setCart([]);
    setDiscount(0);
    setSelectedCustomerId(null);
    setSelectedProjectId('');
    setPaymentMethod('cash');
    setPartialPaid('');
    setCashReceived('');
  };

  const handleCheckout = () => {
    if (cart.length === 0) {
      showToast('أضف أصنافاً للفاتورة أولاً');
      return;
    }
    if (paymentMethod === 'credit' && !selectedCustomer) {
      showToast('يرجى اختيار عميل أو مقاول لإتمام البيع الآجل');
      setCustomerPickerOpen(true);
      return;
    }

    // Enforce Phase 27 & Phase 28-B permissions: maxDiscountPercent & sellBelowCost
    if (subtotal > 0) {
      const allowedMaxDiscount = roundMoney((subtotal * Math.max(0, Math.min(100, effectiveMaxDiscountPercent))) / 100);
      if (safeDiscount > allowedMaxDiscount + 0.01) {
        showToast(`أقصى خصم مسموح لك هو ${effectiveMaxDiscountPercent}% (${formatCurrency(allowedMaxDiscount, currency)})`);
        return;
      }
    }
    if (!effectiveCanSellBelowCost) {
      const hasBelowCost = cart.some(
        (item) => item.purchasePrice > 0 && item.sellPrice < item.purchasePrice - 0.001
      );
      if (hasBelowCost) {
        showToast('غير مسموح بالبيع بسعر أقل من التكلفة حسب قيود هذا العميل.');
        return;
      }
    }

    const paid = roundMoney(
      paymentMethod === 'cash'
        ? grandTotal
        : Math.min(grandTotal, clampNonNegative(Number(partialPaid) || 0))
    );

    const pickedProject = customerActiveProjects.find((p) => p.id === selectedProjectId);
    const pickedSalesperson = activeEmployees.find((e) => e.id === selectedSalespersonId);

    onCompleteSale({
      items: cart,
      customerId: selectedCustomer ? selectedCustomer.id : null,
      customerName: selectedCustomer ? selectedCustomer.name : 'عميل نقدي',
      discount: safeDiscount,
      taxRate: activeTaxRate,
      taxAmount,
      paymentMethod,
      paidAmount: paid,
      ...(pickedProject
        ? { projectId: pickedProject.id, projectName: pickedProject.name }
        : {}),
      ...(pickedSalesperson
        ? { salespersonId: pickedSalesperson.id, salespersonName: pickedSalesperson.name }
        : {}),
    });

    resetCart();
  };

  const handleHold = () => {
    if (cart.length === 0) {
      showToast('الفاتورة فارغة لا يمكن تعليقها');
      return;
    }
    onHoldInvoice({
      items: cart,
      customerId: selectedCustomerId,
      discount: safeDiscount,
    });
    resetCart();
    showToast('تم تعليق الفاتورة بنجاح');
  };

  const handleResumeHeld = (held: HeldInvoice) => {
    setCart(held.items);
    setDiscount(held.discount);
    setSelectedCustomerId(held.customerId);
    onDeleteHeldInvoice(held.id);
    setHeldModalOpen(false);
  };

  // Barcode scan Enter key handler
  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && search.trim()) {
      const exact = productIndex.findByBarcodeExact(search);
      if (exact) {
        addToCart(exact);
        setSearch('');
      }
    }
  };

  const handleCameraBarcodeDetected = (code: string) => {
    const exact = productIndex.findByBarcodeExact(code);
    if (exact) {
      addToCart(exact);
      showToast(`تمت إضافة "${exact.name}" للفاتورة`);
    } else {
      showToast(`الباركود غير مسجل: ${code}`);
    }
  };

  // Global keyboard shortcuts for POS [F2], [F9], [F12]
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'F9') {
        e.preventDefault();
        handleHold();
      } else if (e.key === 'F12') {
        e.preventDefault();
        handleCheckout();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div className="h-auto lg:h-full flex flex-col lg:flex-row gap-4 min-h-0 lg:overflow-hidden">
      {/* Right/Center Pane: Catalog & Categories */}
      <div className="flex-none lg:flex-1 flex flex-col min-w-0 lg:min-h-0 space-y-3">
        {/* Top Search & Title Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-bold text-slate-900">نقطة البيع والكاشير السريع</h1>
            {heldInvoices.length > 0 && (
              <button
                type="button"
                onClick={() => setHeldModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 rounded-lg cursor-pointer"
              >
                <Clock className="w-3.5 h-3.5" />
                <span className="tabular-nums">
                  فواتير معلقة ({formatNumber(heldInvoices.length)})
                </span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap">
            <div className="relative flex-1 sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder="ابحث باسم الصنف أو امسح الباركود [F2]..."
                className={`w-full pr-9 pl-9 text-xs bg-white border border-blue-200 rounded-lg focus:outline-none focus:border-blue-600 shadow-xs ${
                  touchMode ? 'py-2.5 text-sm' : 'py-2'
                }`}
              />
              <Barcode className="w-4 h-4 text-blue-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              title="مسح الباركود بالكاميرا"
              className={`inline-flex items-center gap-1.5 px-3 text-xs font-bold text-blue-700 bg-white border border-blue-200 hover:bg-blue-50 rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
                touchMode ? 'py-2.5 min-h-[42px]' : 'py-2'
              }`}
            >
              <Camera className="w-4 h-4" />
              <span className="hidden sm:inline">كاميرا</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const nextVal = !touchMode;
                setLocalTouchMode(nextVal);
                onToggleTouchMode?.(nextVal);
              }}
              title="تفعيل أو إيقاف وضع الأزرار الكبيرة للشاشات اللمسية"
              aria-pressed={touchMode}
              className={`inline-flex items-center gap-1.5 px-3 text-xs font-bold rounded-lg border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                touchMode ? 'py-2.5 min-h-[42px]' : 'py-2'
              } ${
                touchMode
                  ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                  : 'bg-white text-slate-700 border-blue-200 hover:bg-blue-50'
              }`}
            >
              <Hand className="w-4 h-4" />
              <span>الوضع اللمسي</span>
            </button>
          </div>
        </div>

        {/* Toast Feedback */}
        {feedbackMsg && (
          <div className="bg-blue-900 text-white text-xs font-semibold px-4 py-2 rounded-lg shadow-sm flex items-center justify-between">
            <span>{feedbackMsg}</span>
            <button
              type="button"
              onClick={() => setFeedbackMsg(null)}
              className="text-blue-200 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Profession Filter Tabs */}
        <div className="bg-white rounded-xl border border-blue-100 p-1.5 flex items-center gap-1.5 overflow-x-auto desktop-scroll shrink-0">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              touchMode ? 'px-4 py-2.5 text-sm min-h-[44px]' : 'px-3.5 py-2 text-xs'
            } ${
              selectedCategory === 'all'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-blue-50 hover:text-blue-700'
            }`}
          >
            الكل ({formatNumber(effectiveProducts.length)})
          </button>
          {visibleCategories.map((cat) => {
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  touchMode ? 'px-4 py-2.5 text-sm min-h-[44px]' : 'px-3.5 py-2 text-xs'
                } ${
                  active
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-blue-50 hover:text-blue-700'
                }`}
              >
                {cat.label} ({formatNumber(cat.count)})
              </button>
            );
          })}
        </div>

        {/* Product Cards Grid */}
        <div className="max-h-[420px] lg:max-h-none lg:flex-1 overflow-y-auto desktop-scroll pl-1 min-h-0">
          {filteredProducts.length === 0 ? (
            <div className="bg-white rounded-xl border border-blue-100 p-12 text-center text-sm text-slate-400">
              لا توجد أصناف مطابقة لبحثك في هذا القسم.
            </div>
          ) : (
            <div className="space-y-3 pb-2">
              <div
                className="grid gap-3"
                style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(12rem, 1fr))' }}
              >
              {visibleProducts.map((product) => {
                const isOut = product.stock <= 0;
                const isLow = product.stock > 0 && product.stock <= product.minStock;
                const inCartQty =
                  cart.find((c) => c.productId === product.id)?.quantity || 0;
                const eff = resolveEffectiveSellPrice({
                  product,
                  priceMode,
                  customerId: selectedCustomerId,
                  specialPrices: customerSpecialPrices,
                });

                return (
                  <div
                    key={product.id}
                    onClick={() => !isOut && addToCart(product)}
                    className={`group bg-white rounded-xl border flex flex-col justify-between transition-all duration-150 ${
                      touchMode ? 'p-3.5' : 'p-3'
                    } ${
                      isOut
                        ? 'border-slate-200 opacity-65 cursor-not-allowed'
                        : 'border-blue-100 hover:border-blue-400 hover:shadow-md cursor-pointer'
                    }`}
                  >
                    <div>
                      <div className="h-40 w-full rounded-lg bg-slate-50 flex items-center justify-center overflow-hidden">
                        {product.imageUrl ? (
                          <img
                            src={product.imageUrl}
                            alt={product.name}
                            loading="lazy"
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <ProductArtworkIcon artwork={product.artwork} className="w-32 h-32" />
                        )}
                      </div>
                      <h3 className="mt-2 text-sm font-bold text-slate-900 leading-snug line-clamp-2 group-hover:text-blue-700">
                        {product.name}
                      </h3>
                      <div className="text-[11px] font-mono text-slate-400 tabular-nums mt-1 flex items-center gap-1.5 flex-wrap">
                        <span>{product.barcode}</span>
                        {product.subCategory && (
                          <span className="font-sans px-1.5 rounded bg-slate-100 text-slate-600 text-[10px]">
                            {product.subCategory}
                          </span>
                        )}
                        {product.units && product.units.length > 0 && (
                          <span className="font-sans px-1.5 rounded bg-blue-50 text-blue-700 text-[10px] font-semibold">
                            +{formatNumber(product.units.length)} وحدة
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-end justify-between gap-2">
                      <div>
                        <div
                          className={`text-[11px] font-semibold tabular-nums ${
                            isOut
                              ? 'text-rose-600'
                              : isLow
                              ? 'text-amber-600'
                              : 'text-slate-500'
                          }`}
                        >
                          {isOut
                            ? 'نفذت الكمية'
                            : `المتوفر: ${formatNumber(product.stock)} ${product.unit}`}
                          {inCartQty > 0 && (
                            <span className="text-blue-600 font-bold mr-1.5">
                              (بالفاتورة: {formatNumber(inCartQty)})
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="text-base font-extrabold text-emerald-600 tabular-nums">
                            {formatCurrency(eff.price, currency)}
                          </span>
                          {eff.isSpecialPrice && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                              سعر خاص
                            </span>
                          )}
                        </div>
                      </div>

                      <InteractiveIconButton
                        disabled={isOut}
                        onClick={(e) => {
                          e.stopPropagation();
                          addToCart(product);
                        }}
                        title="إضافة للفاتورة"
                        rippleColor="bg-emerald-300/60"
                        className={`${
                          touchMode ? 'w-11 h-11 rounded-xl' : 'w-9 h-9 rounded-lg'
                        } text-white shrink-0 ${
                          isOut
                            ? 'bg-slate-300 cursor-not-allowed'
                            : 'bg-emerald-500 hover:bg-emerald-600 shadow-xs'
                        }`}
                      >
                        <Plus className={touchMode ? 'w-6 h-6' : 'w-5 h-5'} />
                      </InteractiveIconButton>
                    </div>
                  </div>
                );
              })}
              </div>
              {filteredProducts.length > visibleLimit && (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((v) => v + 48)}
                    className="px-4 py-2 text-xs font-bold text-blue-700 bg-white border border-blue-200 hover:bg-blue-50 rounded-xl shadow-xs cursor-pointer"
                  >
                    عرض المزيد من الأصناف (متبقي{' '}
                    {formatNumber(filteredProducts.length - visibleLimit)} صنف)
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Left Pane: Fixed Cashier Receipt Panel */}
      <aside className="w-full lg:w-[375px] xl:w-[400px] shrink-0 bg-white rounded-2xl border border-blue-100 shadow-[0_4px_20px_rgba(37,99,235,0.06)] flex flex-col lg:min-h-0 lg:overflow-hidden">
        {/* Invoice Header */}
        <div className="px-4 py-3 border-b border-slate-100 bg-[#F4F8FF]/70 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 tabular-nums">
                الفاتورة الحالية #{formatNumber(nextInvoiceNumber)}
              </h2>
              <span className="text-xs font-semibold text-blue-700">
                {selectedCustomer ? selectedCustomer.name : 'عميل نقدي'}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <div className="flex items-center bg-white border border-blue-200 rounded-lg p-0.5 text-[10px] font-bold">
                <button
                  type="button"
                  onClick={() => handleChangePriceMode('retail')}
                  className={`px-2 py-1 rounded-md cursor-pointer ${
                    priceMode === 'retail'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  قطاعي
                </button>
                <button
                  type="button"
                  onClick={() => handleChangePriceMode('wholesale')}
                  className={`px-2 py-1 rounded-md cursor-pointer ${
                    priceMode === 'wholesale'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  جملة
                </button>
                <button
                  type="button"
                  onClick={() => handleChangePriceMode('contractor')}
                  className={`px-2 py-1 rounded-md cursor-pointer ${
                    priceMode === 'contractor'
                      ? 'bg-amber-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  مقاول
                </button>
              </div>

              <button
                type="button"
                onClick={() => setCustomerPickerOpen(true)}
                className={`inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 bg-white border border-blue-200 hover:bg-blue-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  touchMode ? 'px-3 py-2' : 'px-2.5 py-1.5'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{selectedCustomer ? 'تغيير' : 'عميل'}</span>
              </button>
            </div>
          </div>

          {(customerActiveProjects.length > 0 || activeEmployees.length > 0) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
              {customerActiveProjects.length > 0 && (
                <div className="flex items-center gap-1.5 bg-white border border-blue-100 rounded-lg px-2 py-1">
                  <Building2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <select
                    aria-label="مشروع العميل"
                    value={selectedProjectId}
                    onChange={(e) => setSelectedProjectId(e.target.value)}
                    className="w-full bg-transparent text-[11px] font-bold text-slate-800 focus:outline-none cursor-pointer"
                  >
                    <option value="">بدون مشروع / عام</option>
                    {customerActiveProjects.map((proj) => (
                      <option key={proj.id} value={proj.id}>
                        مشروع: {proj.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {activeEmployees.length > 0 && (
                <div className="flex items-center gap-1.5 bg-white border border-blue-100 rounded-lg px-2 py-1">
                  <UserCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <select
                    aria-label="البائع المسؤول"
                    value={selectedSalespersonId}
                    onChange={(e) => setSelectedSalespersonId(e.target.value)}
                    className="w-full bg-transparent text-[11px] font-bold text-slate-800 focus:outline-none cursor-pointer"
                  >
                    <option value="">البائع: تلقائي</option>
                    {activeEmployees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Cart Items List */}
        <div className="flex-1 overflow-y-auto desktop-scroll p-3 space-y-2.5 min-h-[160px]">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center text-slate-400 py-10 px-4">
              <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-400 flex items-center justify-center mb-3">
                <Plus className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold text-slate-600">الفاتورة فارغة</p>
              <p className="text-xs text-slate-400 mt-1">
                اضغط على أي صنف من القائمة لإضافته فوراً للفاتورة
              </p>
            </div>
          ) : (
            cart.map((item) => {
              const prod = products.find((p) => p.id === item.productId);
              const hasMultiUnits = Boolean(prod?.units && prod.units.length > 0);
              return (
              <div
                key={item.productId}
                className="p-2.5 rounded-xl border border-slate-100 bg-slate-50/60 hover:border-blue-200 transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ProductArtworkIcon artwork={item.artwork} className="w-9 h-9 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">
                        {item.name}
                      </div>
                      <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5 flex-wrap">
                        {effectiveCanEditSellPrice && editingPriceId === item.productId ? (
                          <input
                            type="number"
                            min="0"
                            step="0.5"
                            autoFocus
                            value={item.sellPrice}
                            onChange={(e) =>
                              updateCartPrice(
                                item.productId,
                                Number(e.target.value) || 0
                              )
                            }
                            onBlur={() => setEditingPriceId(null)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') setEditingPriceId(null);
                            }}
                            className="w-20 px-1.5 py-0.5 text-xs border border-blue-400 rounded bg-white tabular-nums"
                          />
                        ) : effectiveCanEditSellPrice ? (
                          <button
                            type="button"
                            onClick={() => setEditingPriceId(item.productId)}
                            title="اضغط لتعديل السعر"
                            className="hover:text-blue-700 border-b border-dotted border-slate-400 hover:border-blue-600 pb-0.5 leading-normal cursor-pointer tabular-nums"
                          >
                            {formatCurrency(item.sellPrice, currency)} / {item.unit}
                          </button>
                        ) : (
                          <span className="tabular-nums text-slate-600">
                            {formatCurrency(item.sellPrice, currency)} / {item.unit}
                          </span>
                        )}
                        {hasMultiUnits && prod && (
                          <select
                            value={item.unit}
                            onChange={(e) => updateCartUnit(item.productId, e.target.value)}
                            className="px-1.5 py-0.5 text-[10px] font-bold bg-white border border-blue-200 rounded text-blue-700 cursor-pointer"
                          >
                            <option value={prod.unit}>{prod.unit}</option>
                            {(prod.units || []).map((u) => (
                              <option key={u.id} value={u.name}>
                                {u.name} (×{formatNumber(u.conversionFactor)})
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </div>
                  </div>

                  <InteractiveIconButton
                    onClick={() => removeFromCart(item.productId)}
                    title="حذف الصنف"
                    rippleColor="bg-rose-400/40"
                    className="w-7 h-7 rounded-md text-rose-500 hover:bg-rose-50 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </InteractiveIconButton>
                </div>

                <div className="mt-2 pt-2 border-t border-slate-200/70 flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <InteractiveIconButton
                      onClick={() => updateCartQty(item.productId, -1)}
                      className={`${
                        touchMode ? 'w-9 h-9 rounded-lg' : 'w-7 h-7 rounded-md'
                      } bg-white border border-slate-200 text-slate-700 hover:bg-blue-50`}
                    >
                      <Minus className={touchMode ? 'w-4 h-4' : 'w-3.5 h-3.5'} />
                    </InteractiveIconButton>
                    <span className="w-8 text-center text-xs font-extrabold text-slate-900 tabular-nums">
                      {formatNumber(item.quantity)}
                    </span>
                    <InteractiveIconButton
                      onClick={() => updateCartQty(item.productId, 1)}
                      className={`${
                        touchMode ? 'w-9 h-9 rounded-lg' : 'w-7 h-7 rounded-md'
                      } bg-white border border-slate-200 text-slate-700 hover:bg-blue-50`}
                    >
                      <Plus className={touchMode ? 'w-4 h-4' : 'w-3.5 h-3.5'} />
                    </InteractiveIconButton>
                    {(item.conversionFactor || 1) > 1 && prod && (
                      <span className="text-[10px] text-slate-400 tabular-nums mr-1">
                        ({formatNumber(item.quantity * (item.conversionFactor || 1))} {prod.unit})
                      </span>
                    )}
                  </div>

                  <span className="text-sm font-extrabold text-blue-700 tabular-nums">
                    {formatCurrency(item.sellPrice * item.quantity, currency)}
                  </span>
                </div>
              </div>
            );
            })
          )}
        </div>

        {/* Totals, Payment Mode & Checkout Actions */}
        <div className="p-4 border-t border-slate-200 bg-[#F8FAFC] space-y-3 shrink-0">
          {/* Payment Type Selector */}
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-200/70 rounded-lg text-xs">
            <button
              type="button"
              onClick={() => setPaymentMethod('cash')}
              className={`py-1.5 font-bold rounded-md transition-colors cursor-pointer ${
                paymentMethod === 'cash'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              دفع نقدي (كاش)
            </button>
            <button
              type="button"
              onClick={() => setPaymentMethod('credit')}
              className={`py-1.5 font-bold rounded-md transition-colors cursor-pointer ${
                paymentMethod === 'credit'
                  ? 'bg-white text-amber-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              آجل (على الحساب)
            </button>
          </div>

          {paymentMethod === 'credit' && (
            <div className="flex items-center justify-between gap-2 text-xs bg-amber-50/70 border border-amber-200 rounded-lg px-3 py-2">
              <label className="font-semibold text-amber-900 whitespace-nowrap">
                دفعة مقدمة:
              </label>
              <input
                type="number"
                min="0"
                max={grandTotal}
                value={partialPaid}
                onChange={(e) => setPartialPaid(e.target.value)}
                placeholder="0.00"
                className="w-28 px-2 py-1 text-left bg-white border border-amber-300 rounded font-bold tabular-nums focus:outline-none focus:border-blue-500"
              />
            </div>
          )}

          {/* Subtotal & Discount */}
          <div className="space-y-1.5 text-xs">
            <div className="flex items-center justify-between text-slate-600">
              <span>المجموع الفرعي:</span>
              <span className="font-bold text-slate-900 tabular-nums">
                {formatCurrency(subtotal, currency)}
              </span>
            </div>
            {effectiveCanDiscount && (
              <div className="flex items-center justify-between text-slate-600">
                <span>الخصم ({currency}):</span>
                <input
                  type="number"
                  min="0"
                  max={subtotal}
                  value={discount || ''}
                  onChange={(e) => setDiscount(Math.max(0, Number(e.target.value) || 0))}
                  placeholder="0.00"
                  className="w-24 px-2 py-0.5 text-left text-rose-600 font-bold bg-white border border-slate-200 rounded tabular-nums focus:outline-none focus:border-blue-500"
                />
              </div>
            )}
            <div className="flex items-center justify-between text-slate-600">
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={applyVat}
                  onChange={(e) => setApplyVat(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                <span>ضريبة ق.م ({formatNumber(vatRate)}٪):</span>
              </label>
              <span className="font-bold text-blue-700 tabular-nums">
                {formatCurrency(taxAmount, currency)}
              </span>
            </div>
            <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
              <span className="text-sm font-extrabold text-slate-900">الإجمالي النهائي:</span>
              <span className="text-xl font-extrabold text-emerald-600 tabular-nums">
                {formatCurrency(grandTotal, currency)}
              </span>
            </div>

            {paymentMethod === 'cash' && grandTotal > 0 && (
              <div className="pt-1.5 flex items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-600 font-semibold">المدفوع:</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={cashReceived}
                    onChange={(e) => setCashReceived(e.target.value)}
                    placeholder={String(grandTotal)}
                    className="w-24 px-2 py-0.5 text-left bg-white border border-slate-200 rounded font-bold tabular-nums focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div className="tabular-nums font-bold">
                  <span className="text-slate-500">الباقي: </span>
                  <span
                    className={
                      (Number(cashReceived) || grandTotal) - grandTotal >= 0
                        ? 'text-blue-700'
                        : 'text-rose-600'
                    }
                  >
                    {formatCurrency(
                      Math.max(0, (Number(cashReceived) || grandTotal) - grandTotal),
                      currency
                    )}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={handleCheckout}
              className={`w-full px-4 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-extrabold rounded-xl shadow-sm flex items-center justify-center gap-2 transition-all cursor-pointer ${
                touchMode ? 'py-3.5 text-base min-h-[50px]' : 'py-2.5 text-sm'
              }`}
            >
              <Printer className="w-4 h-4" />
              <span>إتمام الدفع وطباعة الفاتورة [F12]</span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleHold}
                className={`px-3 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  touchMode ? 'py-3 min-h-[42px]' : 'py-2'
                }`}
              >
                <PauseCircle className="w-3.5 h-3.5" />
                <span>تعليق الفاتورة [F9]</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (cart.length > 0) setConfirmClearOpen(true);
                  else resetCart();
                }}
                className={`px-3 bg-white border border-slate-300 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-slate-700 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                  touchMode ? 'py-3 min-h-[42px]' : 'py-2'
                }`}
              >
                إلغاء الفاتورة
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Customer Picker Modal */}
      {customerPickerOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">اختيار العميل أو المقاول</h3>
              <InteractiveIconButton
                onClick={() => setCustomerPickerOpen(false)}
                className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
              >
                <X className="w-4 h-4" />
              </InteractiveIconButton>
            </div>
            <div className="p-3 max-h-80 overflow-y-auto desktop-scroll space-y-1.5">
              <button
                type="button"
                onClick={() => {
                  setSelectedCustomerId(null);
                  setSelectedProjectId('');
                  setPaymentMethod('cash');
                  applyPricingForCustomerAndMode(null, 'retail');
                  setCustomerPickerOpen(false);
                }}
                className={`w-full text-right px-3.5 py-2.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                  selectedCustomerId === null
                    ? 'border-blue-500 bg-blue-50 text-blue-800'
                    : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                }`}
              >
                عميل نقدي (بدون حساب آجل)
              </button>
              <details className="rounded-xl border border-dashed border-blue-300 bg-blue-50/40 text-xs">
                <summary className="px-3.5 py-2.5 font-bold text-blue-700 cursor-pointer">
                  + إضافة عميل جديد
                </summary>
                <div className="p-3 pt-0 space-y-2">
                  <input
                    value={newCustomer.name}
                    onChange={(e) => setNewCustomer({ ...newCustomer, name: e.target.value })}
                    placeholder="اسم العميل"
                    aria-label="اسم العميل"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  />
                  <input
                    value={newCustomer.phone}
                    onChange={(e) => setNewCustomer({ ...newCustomer, phone: e.target.value })}
                    placeholder="رقم الهاتف"
                    aria-label="رقم الهاتف"
                    inputMode="tel"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  />
                  <select
                    value={newCustomer.type}
                    onChange={(e) =>
                      setNewCustomer({
                        ...newCustomer,
                        type: e.target.value as 'retail' | 'contractor',
                      })
                    }
                    aria-label="نوع العميل"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="retail">عميل قطاعي</option>
                    <option value="contractor">مقاول</option>
                  </select>
                  <button
                    type="button"
                    disabled={!newCustomer.name.trim()}
                    onClick={() => {
                      const phone = newCustomer.phone.trim();
                      const existing = phone
                        ? retailAndContractors.find((c) => c.phone === phone)
                        : undefined;
                      const type = existing
                        ? existing.type === 'contractor' ? 'contractor' : 'retail'
                        : newCustomer.type;
                      const id =
                        existing?.id ??
                        onAddCustomer({
                          name: newCustomer.name.trim(),
                          phone,
                          type,
                          openingBalance: 0,
                          balance: 0,
                          creditLimit: 0,
                        });
                      if (existing) showToast(`الرقم مسجل للعميل ${existing.name} وتم اختياره`);
                      setSelectedCustomerId(id);
                      setSelectedProjectId('');
                      applyPricingForCustomerAndMode(id, type === 'contractor' ? 'contractor' : priceMode);
                      setNewCustomer({ name: '', phone: '', type: 'retail' });
                      setCustomerPickerOpen(false);
                    }}
                    className="w-full py-2 rounded-lg bg-blue-600 text-white font-bold disabled:opacity-50 cursor-pointer"
                  >
                    حفظ واختيار العميل
                  </button>
                </div>
              </details>
              {retailAndContractors.map((cust) => (
                <button
                  key={cust.id}
                  type="button"
                  onClick={() => {
                    setSelectedCustomerId(cust.id);
                    setSelectedProjectId('');
                    const nextMode =
                      cust.type === 'contractor' ? 'contractor' : priceMode;
                    applyPricingForCustomerAndMode(cust.id, nextMode);
                    setCustomerPickerOpen(false);
                  }}
                  className={`w-full text-right px-3.5 py-2.5 rounded-xl border transition-colors flex items-center justify-between cursor-pointer ${
                    selectedCustomerId === cust.id
                      ? 'border-blue-500 bg-blue-50'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      {cust.name}
                      {cust.type === 'contractor' && (
                        <span className="mr-1.5 px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 text-[10px]">
                          مقاول
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                      {cust.phone}
                    </div>
                  </div>
                  <div className="text-left">
                    <div className="text-[11px] text-slate-500">الرصيد الآجل</div>
                    <div className="text-xs font-bold text-amber-700 tabular-nums">
                      {formatCurrency(cust.balance, currency)}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Held Invoices Modal */}
      {heldModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">الفواتير المعلقة</h3>
              <InteractiveIconButton
                onClick={() => setHeldModalOpen(false)}
                className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
              >
                <X className="w-4 h-4" />
              </InteractiveIconButton>
            </div>
            <div className="p-3 max-h-80 overflow-y-auto desktop-scroll space-y-2">
              {heldInvoices.map((h) => {
                const sum = h.items.reduce(
                  (acc, it) => acc + it.sellPrice * it.quantity,
                  0
                );
                return (
                  <div
                    key={h.id}
                    className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-900 tabular-nums">
                        {formatNumber(h.items.length)} أصناف · {formatCurrency(sum - h.discount, currency)}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        الساعة {formatTimeArabic(h.createdAt)}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleResumeHeld(h)}
                        className="px-3 py-1.5 text-xs font-bold bg-blue-600 text-white rounded-lg hover:bg-blue-700 cursor-pointer"
                      >
                        استرجاع
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteHeldInvoice(h.id)}
                        className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <BarcodeScannerModal
        open={scannerOpen}
        title="مسح الباركود لإضافة صنف للكاشير"
        onDetected={handleCameraBarcodeDetected}
        onClose={() => setScannerOpen(false)}
      />

      <ConfirmModal
        open={confirmClearOpen}
        title="تأكيد إلغاء الفاتورة"
        message="هل تريد مسح جميع الأصناف الحالية من سلة الكاشير؟"
        confirmLabel="نعم، امسح السلة"
        onConfirm={() => {
          resetCart();
          setConfirmClearOpen(false);
        }}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </div>
  );
};
