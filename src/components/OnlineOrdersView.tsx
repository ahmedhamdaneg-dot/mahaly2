import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  MessageCircle,
  Package,
  QrCode,
  RefreshCw,
  Search,
  ShoppingBag,
  Truck,
} from 'lucide-react';
import { CATEGORIES } from '../data/seedData';
import {
  OnlineOrder,
  OnlineOrderStatus,
  PaymentMethod,
  Product,
  StoreSettings,
} from '../types/store';
import { formatCurrency, formatDateTimeArabic } from '../utils/formatters';
import { ONLINE_ORDER_STATUS_LABELS } from '../utils/phase9';
import { generateQrDataUrl, generateQrSvg } from '../utils/qrCode';
import { buildWhatsAppHref } from '../utils/whatsapp';

interface OnlineOrdersViewProps {
  orders: OnlineOrder[];
  products: Product[];
  settings: StoreSettings;
  onUpdateOrderStatus: (orderId: string, status: OnlineOrderStatus) => void;
  onConvertOrderToInvoice: (params: {
    orderId: string;
    paymentMethod: PaymentMethod;
    createDelivery: boolean;
    driverName: string;
    deliveryCost: number;
  }) => void;
  onToggleProductCatalogVisibility: (productId: string, visible: boolean) => void;
  onBulkCatalogVisibility: (visible: boolean) => void;
  onSyncPublicCatalog: () => Promise<void> | void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const STATUS_BADGE: Record<OnlineOrderStatus, string> = {
  new: 'bg-blue-100 text-blue-800 border-blue-200',
  preparing: 'bg-amber-100 text-amber-800 border-amber-200',
  ready: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  delivered: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  cancelled: 'bg-rose-100 text-rose-800 border-rose-200',
};

export const OnlineOrdersView: React.FC<OnlineOrdersViewProps> = ({
  orders,
  products,
  settings,
  onUpdateOrderStatus,
  onConvertOrderToInvoice,
  onToggleProductCatalogVisibility,
  onBulkCatalogVisibility,
  onSyncPublicCatalog,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<'orders' | 'catalog'>('orders');
  const [statusFilter, setStatusFilter] = useState<OnlineOrderStatus | 'all'>('all');
  const [search, setSearch] = useState('');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [syncingCatalog, setSyncingCatalog] = useState(false);

  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Convert to invoice modal state
  const [convertOrder, setConvertOrder] = useState<OnlineOrder | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [createDelivery, setCreateDelivery] = useState(true);
  const [driverName, setDriverName] = useState('سائق التوصيل السريع');
  const [deliveryCost, setDeliveryCost] = useState(0);

  const publicCatalogHref = useMemo(() => {
    if (typeof window === 'undefined') return '/?catalog=1';
    const url = new URL(window.location.href);
    url.searchParams.set('catalog', '1');
    return url.toString();
  }, []);

  const publicCatalogShareUrl = useMemo(() => {
    if (typeof window === 'undefined') return '/?catalog=1';
    const url = new URL(window.location.href);
    url.searchParams.set('catalog', '1');
    url.searchParams.delete('preview');
    return url.toString();
  }, []);

  useEffect(() => {
    let active = true;
    void generateQrDataUrl(publicCatalogShareUrl, 220).then((dataUrl) => {
      if (active) setQrDataUrl(dataUrl);
    });
    return () => {
      active = false;
    };
  }, [publicCatalogShareUrl]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((order) => {
      if (statusFilter !== 'all' && order.status !== statusFilter) return false;
      if (!q) return true;
      return (
        order.customerName.toLowerCase().includes(q) ||
        order.customerPhone.toLowerCase().includes(q) ||
        String(order.orderNumber).includes(q) ||
        order.address.toLowerCase().includes(q)
      );
    });
  }, [orders, statusFilter, search]);

  const filteredProducts = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q)
      );
    });
  }, [products, catalogSearch]);

  const stats = useMemo(() => {
    return {
      total: orders.length,
      newCount: orders.filter((o) => o.status === 'new').length,
      inProgress: orders.filter(
        (o) => o.status === 'preparing' || o.status === 'ready'
      ).length,
      converted: orders.filter((o) => Boolean(o.convertedInvoiceId)).length,
      visibleCatalog: products.filter((p) => p.showInCatalog !== false).length,
    };
  }, [orders, products]);

  const handleCopyCatalogUrl = async () => {
    try {
      await navigator.clipboard.writeText(publicCatalogShareUrl);
      setCopiedUrl(true);
      onNotify('تم نسخ رابط الكتالوج العام للعملاء.', 'success');
      setTimeout(() => setCopiedUrl(false), 2500);
    } catch {
      onNotify('تعذر نسخ الرابط تلقائياً.', 'error');
    }
  };

  const handleDownloadQrSvg = async () => {
    const svg = await generateQrSvg(publicCatalogShareUrl, 300);
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'store-catalog-qr.svg';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleManualSyncCatalog = async () => {
    try {
      setSyncingCatalog(true);
      await onSyncPublicCatalog();
      onNotify('تم تحديث بيانات الكتالوج العام على السحابة بنجاح.', 'success');
    } finally {
      setSyncingCatalog(false);
    }
  };

  const handleConfirmConvert = (e: React.FormEvent) => {
    e.preventDefault();
    if (!convertOrder) return;
    onConvertOrderToInvoice({
      orderId: convertOrder.id,
      paymentMethod,
      createDelivery,
      driverName,
      deliveryCost: Math.max(0, Number(deliveryCost) || 0),
    });
    setConvertOrder(null);
  };

  return (
    <div className="space-y-5">
      {/* Header & Tabs */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
        <div>
          <h2 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <ShoppingBag className="w-6 h-6 text-blue-600" />
            <span>الطلبات الواردة وكتالوج العملاء</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            متابعة طلبات العملاء من الكتالوج العام، تحويلها لفواتير بيع بضغطة واحدة، والتحكم في الأصناف الظاهرة للعملاء.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('orders')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
              subTab === 'orders'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            <span>الطلبات الواردة</span>
            {stats.newCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-emerald-400 text-slate-950 text-[10px] font-black">
                {stats.newCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSubTab('catalog')}
            data-testid="tab-catalog-manager"
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
              subTab === 'catalog'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            <QrCode className="w-4 h-4" />
            <span>إدارة الكتالوج والمشاركة ({stats.visibleCatalog})</span>
          </button>

          <a
            href={publicCatalogHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 text-xs font-bold hover:bg-emerald-100"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>معاينة الكتالوج العام</span>
          </a>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
          <div className="text-xs text-slate-500 font-semibold">إجمالي الطلبات</div>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">
            {stats.total}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
          <div className="text-xs text-blue-600 font-semibold">طلبات جديدة</div>
          <div className="text-2xl font-black text-blue-700 mt-1">{stats.newCount}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
          <div className="text-xs text-amber-600 font-semibold">قيد التجهيز / جاهز</div>
          <div className="text-2xl font-black text-amber-700 mt-1">{stats.inProgress}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
          <div className="text-xs text-emerald-600 font-semibold">محوّلة لفواتير بيع</div>
          <div className="text-2xl font-black text-emerald-700 mt-1">{stats.converted}</div>
        </div>
      </div>

      {subTab === 'orders' ? (
        <>
          {/* Filter Bar */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row gap-3 justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['all', 'new', 'preparing', 'ready', 'delivered', 'cancelled'] as const).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                      statusFilter === st
                        ? 'bg-slate-900 text-white dark:bg-blue-600'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {st === 'all' ? 'الكل' : ONLINE_ORDER_STATUS_LABELS[st]}
                  </button>
                )
              )}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="بحث برقم الطلب، العميل، الهاتف..."
                className="w-full pr-9 pl-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 dark:bg-slate-800 text-xs"
              />
            </div>
          </div>

          {/* Orders List */}
          {filteredOrders.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-12 text-center">
              <Package className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <p className="text-sm font-bold text-slate-600 dark:text-slate-300">
                لا توجد طلبات واردة مطابقة حالياً
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredOrders.map((order) => (
                <div
                  key={order.id}
                  data-testid={`online-order-${order.id}`}
                  className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-black text-slate-900 dark:text-white">
                          طلب #{order.orderNumber}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-lg border text-[11px] font-bold ${
                            STATUS_BADGE[order.status]
                          }`}
                        >
                          {ONLINE_ORDER_STATUS_LABELS[order.status]}
                        </span>
                        {order.convertedInvoiceNumber && (
                          <span className="px-2.5 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
                            تم التحويل لفاتورة #{order.convertedInvoiceNumber}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 flex flex-wrap gap-x-4 gap-y-1">
                        <span>
                          العميل:{' '}
                          <strong className="text-slate-800 dark:text-slate-200">
                            {order.customerName}
                          </strong>
                        </span>
                        <span>
                          الهاتف:{' '}
                          <strong dir="ltr" className="text-slate-800 dark:text-slate-200">
                            {order.customerPhone}
                          </strong>
                        </span>
                        <span>العنوان: {order.address}</span>
                        <span>التاريخ: {formatDateTimeArabic(order.createdAt)}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={buildWhatsAppHref(
                          order.customerPhone,
                          `مرحباً ${order.customerName}، بخصوص طلبكم رقم #${order.orderNumber} من ${settings.storeName} (حالة الطلب: ${ONLINE_ORDER_STATUS_LABELS[order.status]}) بإجمالي ${formatCurrency(order.total, settings.currency)}.`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold hover:bg-emerald-100"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>واتساب العميل</span>
                      </a>

                      {!order.convertedInvoiceId && order.status !== 'cancelled' && (
                        <>
                          {order.status === 'new' && (
                            <button
                              type="button"
                              onClick={() => onUpdateOrderStatus(order.id, 'preparing')}
                              className="px-3 py-1.5 rounded-xl bg-amber-100 text-amber-800 text-xs font-bold hover:bg-amber-200"
                            >
                              بدء التجهيز
                            </button>
                          )}
                          {(order.status === 'new' || order.status === 'preparing') && (
                            <button
                              type="button"
                              onClick={() => onUpdateOrderStatus(order.id, 'ready')}
                              className="px-3 py-1.5 rounded-xl bg-indigo-100 text-indigo-800 text-xs font-bold hover:bg-indigo-200"
                            >
                              تحديد كجاهز
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setConvertOrder(order);
                              setPaymentMethod('cash');
                              setCreateDelivery(true);
                              setDeliveryCost(0);
                            }}
                            data-testid={`convert-order-${order.id}`}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 shadow-sm"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>تحويل لفاتورة بيع</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onUpdateOrderStatus(order.id, 'cancelled')}
                            className="px-3 py-1.5 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold hover:bg-rose-100"
                          >
                            إلغاء
                          </button>
                        </>
                      )}

                      {order.convertedInvoiceId && order.status !== 'delivered' && (
                        <button
                          type="button"
                          onClick={() => onUpdateOrderStatus(order.id, 'delivered')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700"
                        >
                          <Truck className="w-3.5 h-3.5" />
                          <span>تم التسليم</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Items table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                          <th className="py-1.5 text-right font-bold">الصنف</th>
                          <th className="py-1.5 text-center font-bold">الوحدة</th>
                          <th className="py-1.5 text-center font-bold">الكمية</th>
                          <th className="py-1.5 text-center font-bold">السعر</th>
                          <th className="py-1.5 text-left font-bold">الإجمالي</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {order.items.map((item, idx) => (
                          <tr key={`${item.productId}-${idx}`}>
                            <td className="py-2 font-bold text-slate-800 dark:text-slate-200">
                              {item.name}
                            </td>
                            <td className="py-2 text-center text-slate-500">{item.unit}</td>
                            <td className="py-2 text-center font-bold">{item.quantity}</td>
                            <td className="py-2 text-center">
                              {formatCurrency(item.sellPrice, settings.currency)}
                            </td>
                            <td className="py-2 text-left font-bold text-slate-900 dark:text-white">
                              {formatCurrency(item.sellPrice * item.quantity, settings.currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs">
                    <div className="text-slate-500">
                      {order.notes ? `ملاحظات العميل: ${order.notes}` : ''}
                    </div>
                    <div className="text-sm font-black text-blue-700">
                      إجمالي الطلب: {formatCurrency(order.total, settings.currency)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      ) : (
        /* Catalog Visibility & Share QR Tab */
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Share & QR Card */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              رابط وباركود QR للمحل
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              شارك هذا الرابط أو اطبع رمز الاستجابة السريع (QR) على باب المحل أو الفواتير ليتمكن العملاء من تصفح الأصناف المتاحة وإرسال الطلبات مباشرة دون أسعار الشراء.
            </p>

            {qrDataUrl && (
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex justify-center">
                <img src={qrDataUrl} alt="QR الكتالوج العام" className="w-44 h-44" />
              </div>
            )}

            <div
              dir="ltr"
              className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-mono text-slate-600 dark:text-slate-300 break-all"
            >
              {publicCatalogShareUrl}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleCopyCatalogUrl}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copiedUrl ? 'تم النسخ' : 'نسخ الرابط'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadQrSvg}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Download className="w-3.5 h-3.5" />
                <span>تنزيل QR</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleManualSyncCatalog}
              disabled={syncingCatalog}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${syncingCatalog ? 'animate-spin' : ''}`} />
              <span>نشر وتحديث الكتالوج السحابي الآن</span>
            </button>
          </div>

          {/* Product Visibility Table */}
          <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  التحكم في الأصناف الظاهرة للعملاء
                </h3>
                <p className="text-xs text-slate-500">
                  سعر الشراء والتكلفة مخفيان دائماً عن الكتالوج العام.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onBulkCatalogVisibility(true)}
                  className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-bold hover:bg-emerald-100"
                >
                  إظهار الكل
                </button>
                <button
                  type="button"
                  onClick={() => onBulkCatalogVisibility(false)}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200"
                >
                  إخفاء الكل
                </button>
              </div>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                placeholder="تصفية الأصناف بالاسم أو الباركود..."
                className="w-full pr-9 pl-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 dark:bg-slate-800 text-xs"
              />
            </div>

            <div className="overflow-x-auto max-h-[520px] overflow-y-auto border border-slate-100 dark:border-slate-800 rounded-xl">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/70 sticky top-0">
                  <tr>
                    <th className="py-2.5 px-3 text-right font-bold">الصنف</th>
                    <th className="py-2.5 px-3 text-center font-bold">القسم</th>
                    <th className="py-2.5 px-3 text-center font-bold">قطاعي</th>
                    <th className="py-2.5 px-3 text-center font-bold">جملة</th>
                    <th className="py-2.5 px-3 text-center font-bold">الرصيد</th>
                    <th className="py-2.5 px-3 text-center font-bold">الحالة بالكتالوج</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredProducts.map((p) => {
                    const visible = p.showInCatalog !== false;
                    const catLabel =
                      CATEGORIES.find((c) => c.id === p.category)?.shortLabel ||
                      p.category;
                    return (
                      <tr key={p.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 px-3 font-bold text-slate-800 dark:text-slate-100">
                          {p.name}
                        </td>
                        <td className="py-2.5 px-3 text-center text-slate-500">{catLabel}</td>
                        <td className="py-2.5 px-3 text-center font-bold text-blue-700">
                          {formatCurrency(p.sellPrice, settings.currency)}
                        </td>
                        <td className="py-2.5 px-3 text-center text-slate-600">
                          {formatCurrency(p.wholesalePrice, settings.currency)}
                        </td>
                        <td className="py-2.5 px-3 text-center">{p.stock}</td>
                        <td className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => onToggleProductCatalogVisibility(p.id, !visible)}
                            data-testid={`toggle-catalog-${p.id}`}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                              visible
                                ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                                : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                            }`}
                          >
                            {visible ? (
                              <>
                                <Eye className="w-3.5 h-3.5" />
                                <span>ظاهر</span>
                              </>
                            ) : (
                              <>
                                <EyeOff className="w-3.5 h-3.5" />
                                <span>مخفي</span>
                              </>
                            )}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 1-Click Convert to Invoice Modal */}
      {convertOrder && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmConvert}
            className="max-w-md w-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4"
          >
            <h3 className="text-lg font-black text-slate-900 dark:text-white">
              تحويل الطلب #{convertOrder.orderNumber} إلى فاتورة بيع
            </h3>
            <p className="text-xs text-slate-500">
              سيتم خصم الكميات من المخزون، تسجيل قيد اليومية، وتجهيز الفاتورة باسم{' '}
              <strong>{convertOrder.customerName}</strong>.
            </p>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                طريقة السداد
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('cash')}
                  className={`py-2 rounded-xl text-xs font-bold border ${
                    paymentMethod === 'cash'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'border-slate-200 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  نقدي (تحصيل فوري)
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('credit')}
                  className={`py-2 rounded-xl text-xs font-bold border ${
                    paymentMethod === 'credit'
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'border-slate-200 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  آجل (ذمم العميل)
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={createDelivery}
                onChange={(e) => setCreateDelivery(e.target.checked)}
                className="rounded border-slate-300 text-blue-600"
              />
              <span>إنشاء أمر توصيل تلقائياً وربطه بالفاتورة</span>
            </label>

            {createDelivery && (
              <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    اسم السائق
                  </label>
                  <input
                    type="text"
                    value={driverName}
                    onChange={(e) => setDriverName(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 dark:bg-slate-900 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    رسوم التوصيل
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    value={deliveryCost}
                    onChange={(e) => setDeliveryCost(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 dark:bg-slate-900 text-xs"
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConvertOrder(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700"
              >
                إلغاء
              </button>
              <button
                type="submit"
                data-testid="confirm-convert-order"
                className="px-5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700"
              >
                تأكيد وإصدار الفاتورة
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
