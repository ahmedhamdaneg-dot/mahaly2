import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  History,
  Percent,
  Plus,
  Search,
  Tag,
  Trash2,
} from 'lucide-react';
import { CATEGORIES } from '../data/seedData';
import {
  CategoryId,
  Customer,
  CustomerSpecialPrice,
  PriceChangeLog,
  Product,
  PurchaseInvoice,
  StoreSettings,
} from '../types/store';
import { formatCurrency, formatDateTimeArabic, formatNumber } from '../utils/formatters';
import {
  BulkPriceCriteria,
  BulkPricePreviewRow,
  detectPurchaseCostAlerts,
  previewBulkPriceUpdate,
} from '../utils/phase8';
import { ConfirmModal } from './ConfirmModal';
import { InteractiveIconButton } from './InteractiveIconButton';

interface PriceListsViewProps {
  products: Product[];
  suppliers: Customer[];
  customers: Customer[];
  purchaseInvoices: PurchaseInvoice[];
  priceChangeLogs: PriceChangeLog[];
  customerSpecialPrices: CustomerSpecialPrice[];
  settings: StoreSettings;
  canViewCost?: boolean;
  onApplyBulkPriceUpdate: (
    criteria: BulkPriceCriteria,
    rows: BulkPricePreviewRow[]
  ) => void;
  onSaveSpecialPrice: (
    payload: Omit<CustomerSpecialPrice, 'id' | 'updatedAt'>
  ) => void;
  onDeleteSpecialPrice: (id: string) => void;
  onUpdateProductSellPrice?: (productId: string, newSellPrice: number) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const PriceListsView: React.FC<PriceListsViewProps> = ({
  products,
  suppliers,
  customers,
  purchaseInvoices,
  priceChangeLogs,
  customerSpecialPrices,
  settings,
  canViewCost = true,
  onApplyBulkPriceUpdate,
  onSaveSpecialPrice,
  onDeleteSpecialPrice,
  onUpdateProductSellPrice,
  onNotify,
}) => {
  const currency = settings.currency;
  const [tab, setTab] = useState<'bulk' | 'special' | 'logs'>('bulk');

  // Bulk pricing criteria
  const [scope, setScope] = useState<'category' | 'supplier' | 'all'>('category');
  const [category, setCategory] = useState<CategoryId>('plumbing');
  const [supplierId, setSupplierId] = useState<string>(suppliers[0]?.id || '');
  const [mode, setMode] = useState<'percent' | 'fixed'>('percent');
  const [valueInput, setValueInput] = useState<string>('5');
  const [target, setTarget] = useState<BulkPriceCriteria['target']>('all_sell_tiers');
  const [roundStep, setRoundStep] = useState<BulkPriceCriteria['roundStep']>(0.5);
  const [confirmBulkOpen, setConfirmBulkOpen] = useState(false);

  // Customer special prices state
  const clientCustomers = useMemo(
    () => customers.filter((c) => c.type !== 'supplier'),
    [customers]
  );
  const [specialCustomerId, setSpecialCustomerId] = useState<string>(
    clientCustomers[0]?.id || ''
  );
  const [specialProductId, setSpecialProductId] = useState<string>(products[0]?.id || '');
  const [specialPriceInput, setSpecialPriceInput] = useState<string>('');
  const [specialNotes, setSpecialNotes] = useState('');
  const [specialSearch, setSpecialSearch] = useState('');

  // Quick cost-alert price adjustment inputs
  const [overrideSellMap, setOverrideSellMap] = useState<Record<string, string>>({});

  const numericValue = Number(valueInput) || 0;

  const criteria: BulkPriceCriteria = useMemo(
    () => ({
      scope,
      category: scope === 'category' ? category : undefined,
      supplierId: scope === 'supplier' ? supplierId : undefined,
      mode,
      value: numericValue,
      target,
      roundStep,
    }),
    [scope, category, supplierId, mode, numericValue, target, roundStep]
  );

  const previewRows = useMemo(
    () => previewBulkPriceUpdate(products, criteria),
    [products, criteria]
  );

  const belowCostCount = useMemo(
    () => previewRows.filter((r) => r.belowCostWarning).length,
    [previewRows]
  );

  const handleConfirmApplyBulk = () => {
    if (previewRows.length === 0) {
      onNotify('لا توجد أصناف مطابقة لنطاق التحديث', 'error');
      return;
    }
    if (numericValue === 0) {
      onNotify('يرجى إدخال نسبة أو قيمة تعديل غير صفرية', 'error');
      return;
    }
    setConfirmBulkOpen(true);
  };

  const handleSpecialSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cust = clientCustomers.find((c) => c.id === specialCustomerId);
    const prod = products.find((p) => p.id === specialProductId);
    const price = Number(specialPriceInput) || 0;
    if (!cust || !prod) {
      onNotify('يرجى اختيار العميل والصنف', 'error');
      return;
    }
    if (price <= 0) {
      onNotify('يرجى إدخال السعر الخاص أكبر من صفر', 'error');
      return;
    }
    onSaveSpecialPrice({
      customerId: cust.id,
      customerName: cust.name,
      productId: prod.id,
      productName: prod.name,
      specialPrice: price,
      notes: specialNotes.trim() || undefined,
    });
    setSpecialPriceInput('');
    setSpecialNotes('');
  };

  const filteredSpecialPrices = useMemo(() => {
    const q = specialSearch.trim().toLowerCase();
    return customerSpecialPrices.filter((sp) => {
      if (!q) return true;
      return (
        sp.customerName.toLowerCase().includes(q) ||
        sp.productName.toLowerCase().includes(q)
      );
    });
  }, [customerSpecialPrices, specialSearch]);

  // Recent supplier purchase-cost alerts derived from last purchases vs current product cost/margins
  const recentCostInsights = useMemo(() => {
    const latestPurchase = purchaseInvoices[0];
    if (!latestPurchase) return [];
    // Also detect any product where lastPurchaseCost differs or sell margin < 12%
    const fromLatest = detectPurchaseCostAlerts(products, latestPurchase.items);
    const lowMargin = products
      .filter((p) => p.sellPrice > 0 && (p.sellPrice - p.purchasePrice) / p.sellPrice < 0.12)
      .slice(0, 6)
      .map((p) => ({
        productId: p.id,
        productName: p.name,
        oldPurchaseCost: p.lastPurchaseCost || p.purchasePrice,
        newPurchaseCost: p.purchasePrice,
        costChangePercent:
          p.lastPurchaseCost && p.lastPurchaseCost > 0
            ? Number((((p.purchasePrice - p.lastPurchaseCost) / p.lastPurchaseCost) * 100).toFixed(2))
            : 0,
        sellPrice: p.sellPrice,
        oldMarginPercent: Number((((p.sellPrice - p.purchasePrice) / p.sellPrice) * 100).toFixed(2)),
        newMarginPercent: Number((((p.sellPrice - p.purchasePrice) / p.sellPrice) * 100).toFixed(2)),
        marginDropPoints: 0,
        isLossRisk: p.purchasePrice >= p.sellPrice,
      }));
    const seen = new Set(fromLatest.map((a) => a.productId));
    return [...fromLatest, ...lowMargin.filter((x) => !seen.has(x.productId))];
  }, [purchaseInvoices, products]);

  return (
    <div className="flex flex-col h-full space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            قوائم الأسعار والتحديث الجماعي
          </h1>
          <p className="text-xs text-slate-500">
            تحديث أسعار قسم أو مورد بالكامل مع معاينة الهامش قبل الاعتماد، وإدارة الأسعار الخاصة للعملاء
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white border border-blue-100 rounded-lg text-xs">
          <button
            type="button"
            onClick={() => setTab('bulk')}
            className={`px-3.5 py-1.5 font-bold rounded-md cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
              tab === 'bulk' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Percent className="w-3.5 h-3.5" />
            <span>التحديث الجماعي</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('special')}
            className={`px-3.5 py-1.5 font-bold rounded-md cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
              tab === 'special'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Tag className="w-3.5 h-3.5" />
            <span>أسعار خاصة للعملاء ({formatNumber(customerSpecialPrices.length)})</span>
          </button>
          {canViewCost && (
            <button
              type="button"
              onClick={() => setTab('logs')}
              className={`px-3.5 py-1.5 font-bold rounded-md cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                tab === 'logs' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>السجل وتنبيهات الهامش</span>
            </button>
          )}
        </div>
      </div>

      {tab === 'bulk' && (
        <div className="flex-1 min-h-0 flex flex-col space-y-3">
          {/* Bulk Controls */}
          <div className="bg-white rounded-xl border border-blue-100 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs items-end">
            <div>
              <label className="block font-bold text-slate-700 mb-1">نطاق التحديث</label>
              <select
                value={scope}
                onChange={(e) =>
                  setScope(e.target.value as 'category' | 'supplier' | 'all')
                }
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50 font-semibold"
              >
                <option value="category">حسب القسم</option>
                <option value="supplier">حسب المورد الافتراضي</option>
                <option value="all">جميع أصناف المخزن</option>
              </select>
            </div>

            {scope === 'category' && (
              <div>
                <label className="block font-bold text-slate-700 mb-1">اختر القسم</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as CategoryId)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {scope === 'supplier' && (
              <div>
                <label className="block font-bold text-slate-700 mb-1">اختر المورد</label>
                <select
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block font-bold text-slate-700 mb-1">نوع التعديل</label>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as 'percent' | 'fixed')}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="percent">نسبة مئوية (%)</option>
                <option value="fixed">مبلغ ثابت ({currency})</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                القيمة ({mode === 'percent' ? '%' : currency})
              </label>
              <input
                type="number"
                step="0.5"
                value={valueInput}
                onChange={(e) => setValueInput(e.target.value)}
                placeholder="مثال: 10 أو -5"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-bold tabular-nums"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">الفئة المستهدفة</label>
              <select
                value={target}
                onChange={(e) =>
                  setTarget(e.target.value as BulkPriceCriteria['target'])
                }
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="all_sell_tiers">جميع الأسعار (قطاعي/جملة/مقاول)</option>
                <option value="sell_only">القطاعي فقط</option>
                <option value="wholesale_only">الجملة فقط</option>
                <option value="contractor_only">المقاول فقط</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">تقريب السعر</label>
              <select
                value={roundStep}
                onChange={(e) =>
                  setRoundStep(Number(e.target.value) as BulkPriceCriteria['roundStep'])
                }
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white tabular-nums"
              >
                <option value={0}>بدون تقريب (قرشين)</option>
                <option value={0.5}>لأقرب 0.50</option>
                <option value={1}>لأقرب 1 {currency}</option>
                <option value={5}>لأقرب 5 {currency}</option>
              </select>
            </div>
          </div>

          {/* Preview Summary Bar */}
          <div className="bg-white rounded-xl border border-blue-100 p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-4 flex-wrap tabular-nums">
              <span>
                الأصناف المشمولة في المعاينة:{' '}
                <strong className="text-blue-700">{formatNumber(previewRows.length)}</strong>
              </span>
              {canViewCost && belowCostCount > 0 && (
                <span className="inline-flex items-center gap-1 font-bold text-rose-600">
                  <AlertTriangle className="w-4 h-4" />
                  تحذير: {formatNumber(belowCostCount)} صنف سيصبح أقل من سعر الشراء!
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={handleConfirmApplyBulk}
              disabled={previewRows.length === 0 || numericValue === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 rounded-lg shadow-sm cursor-pointer whitespace-nowrap"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>اعتماد وتطبيق الأسعار الجديدة</span>
            </button>
          </div>

          {/* Live Diff Preview Table */}
          <div className="flex-1 min-h-0 bg-white rounded-xl border border-blue-100 flex flex-col overflow-hidden">
            <div className="flex-1 overflow-auto desktop-scroll">
              <table className="w-full text-right border-collapse text-xs">
                <thead className="bg-[#F4F8FF] text-slate-600 font-bold sticky top-0 border-b border-blue-100">
                  <tr>
                    <th className="py-2.5 px-3">الصنف</th>
                    <th className="py-2.5 px-3">القسم</th>
                    {canViewCost && <th className="py-2.5 px-3">التكلفة</th>}
                    <th className="py-2.5 px-3">قطاعي (قبل ← بعد)</th>
                    <th className="py-2.5 px-3">جملة (قبل ← بعد)</th>
                    <th className="py-2.5 px-3">مقاول (قبل ← بعد)</th>
                    {canViewCost && <th className="py-2.5 px-3 text-center">الهامش الجديد</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {previewRows.length === 0 ? (
                    <tr>
                      <td colSpan={canViewCost ? 7 : 5} className="py-10 text-center text-slate-400">
                        لا توجد أصناف ضمن النطاق المحدد. ربط الأصناف بمورد افتراضي من شاشة المخزون يظهرها هنا عند الفلترة بالمورد.
                      </td>
                    </tr>
                  ) : (
                    previewRows.map((row) => (
                      <tr
                        key={row.productId}
                        className={canViewCost && row.belowCostWarning ? 'bg-rose-50/70' : 'hover:bg-blue-50/30'}
                      >
                        <td className="py-2 px-3 font-bold text-slate-900">{row.name}</td>
                        <td className="py-2 px-3 text-slate-500">{row.categoryLabel}</td>
                        {canViewCost && (
                          <td className="py-2 px-3 text-slate-600">
                            {formatCurrency(row.purchasePrice, currency)}
                          </td>
                        )}
                        <td className="py-2 px-3">
                          <span className="text-slate-400 line-through ml-1.5">
                            {row.oldSellPrice}
                          </span>
                          <span className="font-extrabold text-blue-700">
                            {formatCurrency(row.newSellPrice, currency)}
                          </span>
                        </td>
                        <td className="py-2 px-3">
                          <span className="text-slate-400 line-through ml-1.5">
                            {row.oldWholesalePrice}
                          </span>
                          <span className="font-bold text-slate-800">
                            {formatCurrency(row.newWholesalePrice, currency)}
                          </span>
                        </td>
                        <td className="py-2 px-3">
                          <span className="text-slate-400 line-through ml-1.5">
                            {row.oldContractorPrice}
                          </span>
                          <span className="font-bold text-slate-800">
                            {formatCurrency(row.newContractorPrice, currency)}
                          </span>
                        </td>
                        {canViewCost && (
                          <td className="py-2 px-3 text-center font-bold">
                            <span
                              className={
                                row.belowCostWarning
                                  ? 'text-rose-600'
                                  : row.newMarginPercent < 12
                                  ? 'text-amber-700'
                                  : 'text-emerald-600'
                              }
                            >
                              {formatNumber(row.newMarginPercent)}٪
                            </span>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'special' && (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4">
          <form
            onSubmit={handleSpecialSubmit}
            className="lg:col-span-4 bg-white rounded-xl border border-blue-100 p-4 space-y-3 text-xs h-fit"
          >
            <h2 className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-100">
              تحديد سعر خاص لعميل / مقاول
            </h2>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">العميل</label>
              <select
                value={specialCustomerId}
                onChange={(e) => setSpecialCustomerId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                {clientCustomers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">الصنف</label>
              <select
                value={specialProductId}
                onChange={(e) => setSpecialProductId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (قطاعي: {p.sellPrice} {currency}{canViewCost ? ` · تكلفة: ${p.purchasePrice}` : ''})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                السعر الخاص المتفق عليه ({currency} للوحدة الأساسية)
              </label>
              <input
                type="number"
                min="0.5"
                step="0.5"
                required
                value={specialPriceInput}
                onChange={(e) => setSpecialPriceInput(e.target.value)}
                placeholder="مثال: 41.5"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-bold tabular-nums"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">ملاحظات الاتفاق</label>
              <input
                type="text"
                value={specialNotes}
                onChange={(e) => setSpecialNotes(e.target.value)}
                placeholder="مثال: تعاقد توريد سنوي"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>حفظ السعر الخاص للعميل</span>
            </button>
          </form>

          <div className="lg:col-span-8 bg-white rounded-xl border border-blue-100 flex flex-col overflow-hidden">
            <div className="p-3 border-b border-slate-100 flex items-center justify-between gap-2 text-xs">
              <div className="font-bold text-slate-900">
                قائمة الأسعار الخاصة الفعالة (تُطبق تلقائياً في نقطة البيع)
              </div>
              <div className="relative w-56">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={specialSearch}
                  onChange={(e) => setSpecialSearch(e.target.value)}
                  placeholder="بحث بالعميل أو الصنف..."
                  className="w-full pr-9 pl-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>
            </div>
            <div className="flex-1 overflow-auto desktop-scroll">
              <table className="w-full text-right border-collapse text-xs">
                <thead className="bg-[#F4F8FF] text-slate-600 font-bold sticky top-0 border-b border-blue-100">
                  <tr>
                    <th className="py-2.5 px-3">العميل</th>
                    <th className="py-2.5 px-3">الصنف</th>
                    <th className="py-2.5 px-3">السعر العام</th>
                    <th className="py-2.5 px-3">السعر الخاص</th>
                    {canViewCost && <th className="py-2.5 px-3">الهامش</th>}
                    <th className="py-2.5 px-3 text-center">حذف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {filteredSpecialPrices.length === 0 ? (
                    <tr>
                      <td colSpan={canViewCost ? 6 : 5} className="py-10 text-center text-slate-400">
                        لا توجد أسعار خاصة مسجلة بعد.
                      </td>
                    </tr>
                  ) : (
                    filteredSpecialPrices.map((sp) => {
                      const prod = products.find((p) => p.id === sp.productId);
                      const margin =
                        prod && sp.specialPrice > 0
                          ? ((sp.specialPrice - prod.purchasePrice) / sp.specialPrice) * 100
                          : 0;
                      return (
                        <tr key={sp.id} className="hover:bg-blue-50/30">
                          <td className="py-2.5 px-3 font-bold text-slate-900">
                            {sp.customerName}
                          </td>
                          <td className="py-2.5 px-3 text-slate-800">
                            <div>{sp.productName}</div>
                            {sp.notes && (
                              <div className="text-[10px] text-slate-400">{sp.notes}</div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-slate-500">
                            {prod ? formatCurrency(prod.sellPrice, currency) : '—'}
                          </td>
                          <td className="py-2.5 px-3 font-extrabold text-blue-700">
                            {formatCurrency(sp.specialPrice, currency)}
                          </td>
                          {canViewCost && (
                            <td className="py-2.5 px-3">
                              <span
                                className={`font-bold ${
                                  margin <= 0
                                    ? 'text-rose-600'
                                    : margin < 10
                                    ? 'text-amber-700'
                                    : 'text-emerald-600'
                                }`}
                              >
                                {formatNumber(Number(margin.toFixed(1)))}٪
                              </span>
                            </td>
                          )}
                          <td className="py-2.5 px-3 text-center">
                            <InteractiveIconButton
                              onClick={() => onDeleteSpecialPrice(sp.id)}
                              rippleColor="bg-rose-400/40"
                              className="w-7 h-7 rounded-lg text-rose-500 hover:bg-rose-50 mx-auto"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </InteractiveIconButton>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {canViewCost && tab === 'logs' && (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Margin / Cost Change Alerts */}
          <div className="lg:col-span-6 bg-white rounded-xl border border-blue-100 flex flex-col overflow-hidden">
            <div className="px-4 py-3 bg-amber-50/70 border-b border-amber-100 flex items-center justify-between">
              <div className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <span>تنبيهات تغير تكلفة المورد وضعف هامش الربح</span>
              </div>
            </div>
            <div className="flex-1 overflow-auto desktop-scroll divide-y divide-slate-100">
              {recentCostInsights.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  جميع هوامش الربح الحالية في النطاق الآمن.
                </div>
              ) : (
                recentCostInsights.map((alert) => (
                  <div
                    key={alert.productId}
                    className="p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-bold text-slate-900">{alert.productName}</div>
                      <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                        التكلفة: {formatCurrency(alert.newPurchaseCost, currency)} · البيع الحالي:{' '}
                        {formatCurrency(alert.sellPrice, currency)} · الهامش:{' '}
                        <strong
                          className={
                            alert.isLossRisk ? 'text-rose-600' : 'text-amber-700'
                          }
                        >
                          {formatNumber(alert.newMarginPercent)}٪
                        </strong>
                      </div>
                    </div>
                    {onUpdateProductSellPrice && (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          step="0.5"
                          placeholder={String(Math.ceil(alert.newPurchaseCost * 1.2))}
                          value={overrideSellMap[alert.productId] ?? ''}
                          onChange={(e) =>
                            setOverrideSellMap((prev) => ({
                              ...prev,
                              [alert.productId]: e.target.value,
                            }))
                          }
                          className="w-20 px-2 py-1 border border-slate-200 rounded font-bold tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const nextSell =
                              Number(overrideSellMap[alert.productId]) ||
                              Math.ceil(alert.newPurchaseCost * 1.2);
                            onUpdateProductSellPrice(alert.productId, nextSell);
                          }}
                          className="px-2.5 py-1 text-[11px] font-bold bg-blue-600 hover:bg-blue-700 text-white rounded cursor-pointer whitespace-nowrap"
                        >
                          تعديل البيع
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Price Change Audit Log */}
          <div className="lg:col-span-6 bg-white rounded-xl border border-blue-100 flex flex-col overflow-hidden">
            <div className="px-4 py-3 bg-[#F4F8FF] border-b border-blue-100 text-xs font-bold text-slate-800">
              سجل تحديثات الأسعار الجماعية والفردية
            </div>
            <div className="flex-1 overflow-auto desktop-scroll divide-y divide-slate-100">
              {priceChangeLogs.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  لم يتم تسجيل أي تحديثات جماعية للأسعار بعد.
                </div>
              ) : (
                priceChangeLogs.map((log) => (
                  <div key={log.id} className="p-3.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">{log.scopeLabel}</span>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {formatDateTimeArabic(log.date)}
                      </span>
                    </div>
                    <div className="text-slate-600 mt-1">{log.summary}</div>
                    <div className="text-[10px] text-slate-400 mt-1 tabular-nums">
                      الأصناف المتأثرة: {formatNumber(log.affectedCount)} · بواسطة: {log.actor}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={confirmBulkOpen}
        title="تأكيد التحديث الجماعي للأسعار"
        message={
          belowCostCount > 0
            ? `سيتم تعديل أسعار ${formatNumber(
                previewRows.length
              )} صنف، علماً بأن ${formatNumber(
                belowCostCount
              )} صنف سيصبح أقل من التكلفة. هل تريد المتابعة؟`
            : `هل أنت متأكد من اعتماد وتطبيق الأسعار الجديدة على ${formatNumber(
                previewRows.length
              )} صنف وتسجيل العملية في سجل الأسعار؟`
        }
        confirmLabel="اعتماد الأسعار"
        onConfirm={() => {
          onApplyBulkPriceUpdate(criteria, previewRows);
          setConfirmBulkOpen(false);
        }}
        onCancel={() => setConfirmBulkOpen(false)}
      />
    </div>
  );
};
