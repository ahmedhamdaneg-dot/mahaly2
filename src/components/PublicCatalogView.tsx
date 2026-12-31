import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  MapPin,
  Minus,
  PackageCheck,
  Phone,
  Plus,
  QrCode,
  Search,
  Share2,
  ShoppingBag,
  ShoppingCart,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import { CATEGORIES, INITIAL_STORE_STATE } from '../data/seedData';
import {
  CategoryId,
  OnlineOrder,
  OnlineOrderItem,
  PublicCatalogProduct,
  PublicCatalogStore,
  StoreState,
} from '../types/store';
import {
  fetchPublicCatalogFromCloud,
  submitPublicOnlineOrder,
} from '../services/firestoreSync';
import { getActiveStorageKey } from '../utils/appEnvironment';
import { formatCurrency } from '../utils/formatters';
import {
  buildPublicCatalogItems,
  buildPublicCatalogStore,
  createOnlineOrderDraft,
} from '../utils/phase9';
import { generateQrDataUrl } from '../utils/qrCode';
import { buildWhatsAppHref } from '../utils/whatsapp';
import { ProductArtworkIcon } from './ProductArtworkIcon';

export const PREVIEW_ORDERS_STORAGE_KEY = 'almakhzan_preview_online_orders_v1';

interface CartEntry {
  product: PublicCatalogProduct;
  unit: string;
  conversionFactor: number;
  sellPrice: number;
  quantity: number;
}

interface PublicCatalogViewProps {
  onOpenStaffPortal?: () => void;
}

function loadFallbackCatalog(): {
  store: PublicCatalogStore;
  items: PublicCatalogProduct[];
} {
  let baseState: Pick<StoreState, 'settings' | 'branches' | 'products'> =
    INITIAL_STORE_STATE;
  try {
    const raw = localStorage.getItem(getActiveStorageKey());
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoreState>;
      if (parsed && parsed.settings && Array.isArray(parsed.products)) {
        baseState = {
          settings: { ...INITIAL_STORE_STATE.settings, ...parsed.settings },
          branches: Array.isArray(parsed.branches)
            ? parsed.branches
            : INITIAL_STORE_STATE.branches,
          products: parsed.products,
        };
      }
    }
  } catch {
    // ignore storage read error
  }
  return {
    store: buildPublicCatalogStore(baseState),
    items: buildPublicCatalogItems(baseState.products),
  };
}

export const PublicCatalogView: React.FC<PublicCatalogViewProps> = ({
  onOpenStaffPortal,
}) => {
  const [storeInfo, setStoreInfo] = useState<PublicCatalogStore | null>(null);
  const [items, setItems] = useState<PublicCatalogProduct[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<CategoryId | 'all'>('all');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [priceMode, setPriceMode] = useState<'retail' | 'wholesale'>('retail');
  const [selectedUnitByProduct, setSelectedUnitByProduct] = useState<Record<string, string>>({});

  const [cart, setCart] = useState<Record<string, CartEntry>>({});
  const [cartOpen, setCartOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  // Checkout state
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [address, setAddress] = useState('');
  const [branchId, setBranchId] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submittedOrder, setSubmittedOrder] = useState<OnlineOrder | null>(null);

  const isPreview =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('preview') === '1';

  const shareUrl = useMemo(() => {
    if (typeof window === 'undefined') return '?catalog=1';
    const url = new URL(window.location.href);
    url.searchParams.set('catalog', '1');
    url.searchParams.delete('preview');
    return url.toString();
  }, []);

  useEffect(() => {
    let active = true;
    const loadCatalog = async () => {
      setLoading(true);
      try {
        if (!isPreview) {
          const cloud = await fetchPublicCatalogFromCloud();
          if (active && cloud && cloud.items.length > 0) {
            setStoreInfo(cloud.store);
            setItems(cloud.items);
            if (cloud.store.branches?.[0]) {
              setBranchId(cloud.store.branches[0].id);
            }
            setLoading(false);
            return;
          }
        }
      } catch {
        // fallback below
      }
      if (!active) return;
      const fallback = loadFallbackCatalog();
      setStoreInfo(fallback.store);
      setItems(fallback.items);
      if (fallback.store.branches?.[0]) {
        setBranchId(fallback.store.branches[0].id);
      }
      setLoading(false);
    };
    void loadCatalog();
    return () => {
      active = false;
    };
  }, [isPreview]);

  useEffect(() => {
    if (!shareModalOpen) return;
    let active = true;
    void generateQrDataUrl(shareUrl, 240).then((url) => {
      if (active) setQrDataUrl(url);
    });
    return () => {
      active = false;
    };
  }, [shareModalOpen, shareUrl]);

  const activeCurrency = storeInfo?.currency || 'ج.م';

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
      if (inStockOnly && item.stock <= 0) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.barcode.toLowerCase().includes(q) ||
        (item.subCategory || '').toLowerCase().includes(q)
      );
    });
  }, [items, selectedCategory, inStockOnly, search]);

  const getProductPricing = (item: PublicCatalogProduct) => {
    const chosenUnitName = selectedUnitByProduct[item.id] || item.unit;
    const altUnit = item.units?.find((u) => u.name === chosenUnitName);
    const conversionFactor = altUnit?.conversionFactor || 1;
    const sellPrice =
      priceMode === 'wholesale'
        ? altUnit?.wholesalePrice ?? item.wholesalePrice * conversionFactor
        : altUnit?.sellPrice ?? item.sellPrice * conversionFactor;
    return {
      unit: chosenUnitName,
      conversionFactor,
      sellPrice,
    };
  };

  const addToCart = (item: PublicCatalogProduct) => {
    if (item.stock <= 0) return;
    const pricing = getProductPricing(item);
    const key = `${item.id}::${pricing.unit}`;
    setCart((prev) => {
      const existing = prev[key];
      const nextQty = (existing?.quantity || 0) + 1;
      return {
        ...prev,
        [key]: {
          product: item,
          unit: pricing.unit,
          conversionFactor: pricing.conversionFactor,
          sellPrice: pricing.sellPrice,
          quantity: nextQty,
        },
      };
    });
  };

  const updateCartQty = (key: string, delta: number) => {
    setCart((prev) => {
      const entry = prev[key];
      if (!entry) return prev;
      const nextQty = entry.quantity + delta;
      if (nextQty <= 0) {
        const clone = { ...prev };
        delete clone[key];
        return clone;
      }
      return {
        ...prev,
        [key]: { ...entry, quantity: nextQty },
      };
    });
  };

  const cartEntries = useMemo(() => Object.entries(cart), [cart]);
  const cartCount = useMemo(
    () => cartEntries.reduce((sum, [, e]) => sum + e.quantity, 0),
    [cartEntries]
  );
  const cartSubtotal = useMemo(
    () => cartEntries.reduce((sum, [, e]) => sum + e.sellPrice * e.quantity, 0),
    [cartEntries]
  );
  const cartVat = useMemo(() => {
    if (!storeInfo?.vatEnabled) return 0;
    return Math.round(((cartSubtotal * (storeInfo.vatRate || 0)) / 100) * 100) / 100;
  }, [cartSubtotal, storeInfo]);
  const cartTotal = useMemo(
    () => Math.round((cartSubtotal + cartVat) * 100) / 100,
    [cartSubtotal, cartVat]
  );

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    if (!storeInfo) return;

    const orderItems: OnlineOrderItem[] = cartEntries.map(([, entry]) => ({
      productId: entry.product.id,
      barcode: entry.product.barcode,
      name: entry.product.name,
      unit: entry.unit,
      conversionFactor: entry.conversionFactor,
      sellPrice: entry.sellPrice,
      quantity: entry.quantity,
      artwork: entry.product.artwork,
    }));

    try {
      setSubmitting(true);
      const orderNumber = Number(String(Date.now()).slice(-5));
      const order = createOnlineOrderDraft({
        orderNumber,
        customerName,
        customerPhone,
        address,
        branchId: branchId || undefined,
        notes,
        items: orderItems,
        vatEnabled: storeInfo.vatEnabled,
        vatRate: storeInfo.vatRate,
      });

      if (!isPreview) {
        try {
          await submitPublicOnlineOrder(order);
        } catch (err) {
          if (!(err instanceof Error && err.message === 'OFFLINE_FALLBACK')) {
            throw err;
          }
        }
      }

      // Always mirror to localStorage preview queue so offline/preview sessions receive it immediately
      try {
        const existingRaw = localStorage.getItem(PREVIEW_ORDERS_STORAGE_KEY);
        const existing: OnlineOrder[] = existingRaw ? JSON.parse(existingRaw) : [];
        localStorage.setItem(
          PREVIEW_ORDERS_STORAGE_KEY,
          JSON.stringify([order, ...existing.filter((o) => o.id !== order.id)])
        );
      } catch {
        // ignore storage error
      }

      setSubmittedOrder(order);
      setCart({});
      setNotes('');
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'تعذر إرسال الطلب، يرجى المحاولة مرة أخرى.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (!loading && storeInfo && !storeInfo.catalogEnabled) {
    return (
      <div dir="rtl" className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 shadow-sm p-8 text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-100 text-slate-600 flex items-center justify-center mb-4">
            <Store className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 mb-2">
            {storeInfo.storeName}
          </h1>
          <p className="text-sm text-slate-600 mb-6">
            الكتالوج الإلكتروني غير مفعّل حالياً من قبل إدارة المحل. يمكنك التواصل معنا مباشرة عبر الهاتف: {storeInfo.phone}
          </p>
          {onOpenStaffPortal && (
            <button
              type="button"
              onClick={onOpenStaffPortal}
              className="px-5 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-bold hover:bg-blue-700"
            >
              دخول الموظفين
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div dir="rtl" className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Storefront Navigation */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-600 to-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <Store className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 truncate">
                {storeInfo?.storeName || 'المخزن الشامل'}
              </h1>
              <p className="text-xs text-slate-500 truncate">
                {storeInfo?.storeSubtitle || 'كتالوج الأصناف والطلب المباشر'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {storeInfo?.phone && (
              <a
                href={`tel:${storeInfo.phone}`}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <Phone className="w-4 h-4 text-emerald-600" />
                <span dir="ltr">{storeInfo.phone}</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => setShareModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <QrCode className="w-4 h-4 text-blue-600" />
              <span>مشاركة / QR</span>
            </button>
            {onOpenStaffPortal && (
              <button
                type="button"
                onClick={onOpenStaffPortal}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-100"
              >
                <span>بوابة الموظفين</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setSubmittedOrder(null);
                setCartOpen(true);
              }}
              data-testid="catalog-open-cart"
              className="relative inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-bold hover:bg-blue-700 shadow-sm"
            >
              <ShoppingCart className="w-4 h-4" />
              <span>سلة الطلب</span>
              {cartCount > 0 && (
                <span className="px-2 py-0.5 rounded-lg bg-emerald-400 text-slate-950 text-xs font-black">
                  {cartCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Store Welcome Strip */}
      <section className="bg-gradient-to-l from-slate-900 via-blue-950 to-slate-900 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-7 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-emerald-300 mb-2">
              <PackageCheck className="w-4 h-4" />
              <span>الكتالوج المباشر — اطلب أصنافك ويصلك الرد من المحل فوراً</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight mb-2">
              {storeInfo?.storeName || 'المخزن الشامل'}
            </h2>
            <p className="text-sm text-slate-200 leading-relaxed">
              {storeInfo?.catalogWelcomeNote ||
                'تصفح الأصناف المتوفرة بأسعار القطاعى والجملة وأرسل طلبك مباشرة للتجهيز والتوصيل.'}
            </p>
            {storeInfo?.address && (
              <div className="mt-3 flex items-center gap-1.5 text-xs text-slate-300">
                <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>{storeInfo.address}</span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 bg-white/10 border border-white/15 rounded-2xl p-2">
            <button
              type="button"
              onClick={() => setPriceMode('retail')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
                priceMode === 'retail'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-white/80 hover:text-white'
              }`}
            >
              أسعار القطاعي
            </button>
            <button
              type="button"
              onClick={() => setPriceMode('wholesale')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
                priceMode === 'wholesale'
                  ? 'bg-emerald-500 text-white shadow-sm'
                  : 'text-white/80 hover:text-white'
              }`}
            >
              أسعار الجملة
            </button>
          </div>
        </div>
      </section>

      {/* Filters & Search Bar */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ابحث باسم الصنف أو الباركود أو النوع..."
                className="w-full pr-10 pl-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <label className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => setInStockOnly(e.target.checked)}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span>المتوفر حالياً فقط</span>
            </label>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                selectedCategory === 'all'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              جميع الأقسام ({items.length})
            </button>
            {CATEGORIES.map((cat) => {
              const count = items.filter((i) => i.category === cat.id).length;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                    selectedCategory === cat.id
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {cat.shortLabel} ({count})
                </button>
              );
            })}
          </div>
        </div>

        {/* Product Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <div
                key={n}
                className="h-72 rounded-2xl bg-white border border-slate-200 animate-pulse"
              />
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
            <ShoppingBag className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <p className="text-base font-bold text-slate-700">
              لا توجد أصناف مطابقة لبحثك
            </p>
            <p className="text-xs text-slate-500 mt-1">
              جرّب تغيير كلمة البحث أو اختيار قسم آخر
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredItems.map((item) => {
              const pricing = getProductPricing(item);
              const cartKey = `${item.id}::${pricing.unit}`;
              const inCart = cart[cartKey];
              const isOut = item.stock <= 0;
              const isLow = item.stock > 0 && item.stock <= Math.max(1, item.minStock);
              const catLabel =
                CATEGORIES.find((c) => c.id === item.category)?.shortLabel ||
                item.category;

              return (
                <div
                  key={item.id}
                  data-testid={`catalog-card-${item.id}`}
                  className="bg-white rounded-2xl border border-slate-200 overflow-hidden flex flex-col hover:shadow-md transition"
                >
                  <div className="relative h-44 bg-slate-50 flex items-center justify-center p-4 border-b border-slate-100">
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <ProductArtworkIcon artwork={item.artwork} className="w-24 h-24" />
                    )}
                    <span
                      className={`absolute top-3 right-3 px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                        isOut
                          ? 'bg-rose-100 text-rose-700'
                          : isLow
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-700'
                      }`}
                    >
                      {isOut ? 'غير متوفر' : isLow ? 'كمية محدودة' : 'متوفر'}
                    </span>
                    {typeof item.warrantyMonths === 'number' &&
                      item.warrantyMonths > 0 && (
                        <span className="absolute bottom-2.5 left-2.5 px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[10px] font-bold">
                          ضمان {item.warrantyMonths} شهر
                        </span>
                      )}
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-semibold text-slate-400 mb-1">
                        {catLabel}
                        {item.subCategory ? ` • ${item.subCategory}` : ''}
                      </div>
                      <h3 className="text-sm font-extrabold text-slate-900 line-clamp-2 leading-snug">
                        {item.name}
                      </h3>
                    </div>

                    {item.units && item.units.length > 0 && (
                      <select
                        value={pricing.unit}
                        onChange={(e) =>
                          setSelectedUnitByProduct((prev) => ({
                            ...prev,
                            [item.id]: e.target.value,
                          }))
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-slate-50 font-semibold text-slate-700"
                      >
                        <option value={item.unit}>{item.unit} (أساسي)</option>
                        {item.units.map((u) => (
                          <option key={u.id} value={u.name}>
                            {u.name}
                          </option>
                        ))}
                      </select>
                    )}

                    <div className="flex items-end justify-between pt-2 border-t border-slate-100">
                      <div>
                        <div className="text-[11px] text-slate-500">
                          {priceMode === 'wholesale' ? 'سعر الجملة' : 'السعر'} / {pricing.unit}
                        </div>
                        <div className="text-lg font-black text-blue-700">
                          {formatCurrency(pricing.sellPrice, activeCurrency)}
                        </div>
                      </div>

                      {inCart ? (
                        <div className="inline-flex items-center gap-1.5 bg-slate-100 rounded-xl p-1">
                          <button
                            type="button"
                            onClick={() => updateCartQty(cartKey, 1)}
                            className="w-7 h-7 rounded-lg bg-white text-slate-800 flex items-center justify-center shadow-sm hover:bg-blue-50"
                            aria-label="زيادة الكمية"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-2 text-xs font-black text-slate-900">
                            {inCart.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(cartKey, -1)}
                            className="w-7 h-7 rounded-lg bg-white text-rose-600 flex items-center justify-center shadow-sm hover:bg-rose-50"
                            aria-label="تقليل الكمية"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isOut}
                          onClick={() => addToCart(item)}
                          data-testid={`catalog-add-${item.id}`}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed transition"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>أضف للطلب</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Slide-over Cart & Checkout Drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex justify-end">
          <div className="w-full max-w-md bg-white h-full shadow-2xl flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShoppingCart className="w-5 h-5 text-blue-600" />
                <h3 className="text-base font-extrabold text-slate-900">
                  سلة الطلب ({cartCount})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {submittedOrder ? (
                <div className="text-center py-6 space-y-4">
                  <div className="w-16 h-16 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-9 h-9" />
                  </div>
                  <div>
                    <h4 className="text-xl font-black text-slate-900">
                      تم استلام طلبك بنجاح!
                    </h4>
                    <p className="text-sm text-slate-600 mt-1">
                      رقم الطلب المرجعي:{' '}
                      <span className="font-black text-blue-700">
                        #{submittedOrder.orderNumber}
                      </span>
                    </p>
                  </div>
                  <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 text-right text-xs space-y-1.5">
                    <div>
                      <span className="text-slate-500">العميل: </span>
                      <span className="font-bold">{submittedOrder.customerName}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">الهاتف: </span>
                      <span className="font-bold" dir="ltr">
                        {submittedOrder.customerPhone}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">العنوان: </span>
                      <span className="font-bold">{submittedOrder.address}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">الإجمالي التقديري: </span>
                      <span className="font-black text-blue-700">
                        {formatCurrency(submittedOrder.total, activeCurrency)}
                      </span>
                    </div>
                  </div>
                  {storeInfo?.phone && (
                    <a
                      href={buildWhatsAppHref(
                        storeInfo.phone,
                        `مرحباً ${storeInfo.storeName}، أرسلت طلباً عبر الكتالوج برقم #${submittedOrder.orderNumber} باسم ${submittedOrder.customerName} بإجمالي ${formatCurrency(submittedOrder.total, activeCurrency)}.`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700"
                    >
                      <span>تأكيد سريع عبر واتساب المحل</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSubmittedOrder(null);
                      setCartOpen(false);
                    }}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-bold text-slate-700 hover:bg-slate-50"
                  >
                    العودة لتصفح الكتالوج
                  </button>
                </div>
              ) : cartEntries.length === 0 ? (
                <div className="text-center py-16 text-slate-400">
                  <ShoppingBag className="w-12 h-12 mx-auto mb-3 opacity-40" />
                  <p className="text-sm font-bold text-slate-600">السلة فارغة حالياً</p>
                  <p className="text-xs mt-1">أضف الأصناف المطلوبة من الكتالوج</p>
                </div>
              ) : (
                <>
                  <div className="space-y-2.5">
                    {cartEntries.map(([key, entry]) => (
                      <div
                        key={key}
                        className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/70"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-extrabold text-slate-900 truncate">
                            {entry.product.name}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {formatCurrency(entry.sellPrice, activeCurrency)} × {entry.quantity}{' '}
                            {entry.unit}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => updateCartQty(key, 1)}
                            className="w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center hover:bg-blue-50"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-6 text-center text-xs font-bold">
                            {entry.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(key, -1)}
                            className="w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center hover:bg-rose-50 text-rose-600"
                          >
                            {entry.quantity <= 1 ? (
                              <Trash2 className="w-3.5 h-3.5" />
                            ) : (
                              <Minus className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1.5 text-xs">
                    <div className="flex justify-between text-slate-600">
                      <span>المجموع الفرعي</span>
                      <span className="font-bold">
                        {formatCurrency(cartSubtotal, activeCurrency)}
                      </span>
                    </div>
                    {storeInfo?.vatEnabled && (
                      <div className="flex justify-between text-slate-600">
                        <span>الضريبة ({storeInfo.vatRate}%)</span>
                        <span className="font-bold">
                          {formatCurrency(cartVat, activeCurrency)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between text-sm font-black text-slate-900 pt-1.5 border-t border-slate-200">
                      <span>الإجمالي</span>
                      <span className="text-blue-700">
                        {formatCurrency(cartTotal, activeCurrency)}
                      </span>
                    </div>
                  </div>

                  <form onSubmit={handleSubmitOrder} className="space-y-3 pt-2">
                    <h4 className="text-sm font-extrabold text-slate-900">
                      بيانات العميل والتوصيل
                    </h4>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        الاسم الكامل *
                      </label>
                      <input
                        type="text"
                        required
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="مثال: م. خالد عبدالعزيز"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        رقم الهاتف / واتساب *
                      </label>
                      <input
                        type="tel"
                        required
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="010xxxxxxxx"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        عنوان التوصيل أو موقع العمل *
                      </label>
                      <input
                        type="text"
                        required
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="المنطقة / الشارع / علامة مميزة"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                      />
                    </div>
                    {storeInfo?.branches && storeInfo.branches.length > 1 && (
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          الفرع المطلوب التجهيز منه
                        </label>
                        <select
                          value={branchId}
                          onChange={(e) => setBranchId(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                        >
                          {storeInfo.branches.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name} — {b.location}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        ملاحظات إضافية (اختياري)
                      </label>
                      <textarea
                        rows={2}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="موعد التسليم المفضل أو أي مواصفات إضافية..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                      />
                    </div>

                    {submitError && (
                      <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
                        {submitError}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submitting}
                      data-testid="catalog-submit-order"
                      className="w-full py-3 rounded-xl bg-emerald-600 text-white text-sm font-black hover:bg-emerald-700 disabled:opacity-50 shadow-sm"
                    >
                      {submitting ? 'جاري إرسال الطلب...' : 'إرسال الطلب الآن'}
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Share Link & QR Modal */}
      {shareModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="max-w-sm w-full bg-white rounded-2xl border border-slate-200 shadow-2xl p-6 text-center space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-extrabold text-slate-900">
                <Share2 className="w-4 h-4 text-blue-600" />
                <span>رابط وباركود الكتالوج</span>
              </div>
              <button
                type="button"
                onClick={() => setShareModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {qrDataUrl && (
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 inline-block">
                <img
                  src={qrDataUrl}
                  alt="QR الكتالوج"
                  className="w-44 h-44 mx-auto"
                />
              </div>
            )}

            <div className="text-xs text-slate-500 break-all bg-slate-50 border border-slate-200 rounded-xl p-2.5" dir="ltr">
              {shareUrl}
            </div>

            <button
              type="button"
              onClick={handleCopyShareLink}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700"
            >
              <Copy className="w-4 h-4" />
              <span>{copiedLink ? 'تم نسخ الرابط بنجاح' : 'نسخ رابط الكتالوج'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
