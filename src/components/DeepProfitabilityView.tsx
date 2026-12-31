import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  Award,
  BarChart3,
  Download,
  FolderKanban,
  Scale,
  Search,
  Sliders,
  Truck,
  Users,
} from 'lucide-react';
import {
  Customer,
  CustomerProject,
  Expense,
  InstallmentPlan,
  Invoice,
  PaymentRecord,
  Product,
  PurchaseInvoice,
  PurchaseReturn,
  ReceiptVoucher,
  SalesReturn,
} from '../types/store';
import { exportToExcel } from '../utils/excel';
import { formatCurrency, formatNumber } from '../utils/formatters';
import { roundMoney } from '../utils/rounding';
import {
  CustomerCreditRating,
  computeDeepProfitability,
} from '../utils/phase10';

interface DeepProfitabilityViewProps {
  products: Product[];
  customers: Customer[];
  invoices: Invoice[];
  salesReturns?: SalesReturn[];
  receiptVouchers: ReceiptVoucher[];
  installmentPlans?: InstallmentPlan[];
  purchaseInvoices: PurchaseInvoice[];
  purchaseReturns?: PurchaseReturn[];
  customerProjects?: CustomerProject[];
  payments?: PaymentRecord[];
  expenses: Expense[];
  currency: string;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const CREDIT_BADGE: Record<
  CustomerCreditRating,
  { label: string; className: string }
> = {
  excellent: {
    label: 'ممتاز',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  good: {
    label: 'جيد',
    className: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  risk: {
    label: 'خطر',
    className: 'bg-rose-50 text-rose-700 border-rose-200',
  },
};

export const DeepProfitabilityView: React.FC<DeepProfitabilityViewProps> = ({
  products,
  customers,
  invoices,
  salesReturns = [],
  receiptVouchers,
  installmentPlans = [],
  purchaseInvoices,
  purchaseReturns = [],
  customerProjects = [],
  payments = [],
  expenses,
  currency,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<
    'customers' | 'suppliers' | 'projects' | 'breakeven'
  >('customers');
  const [month, setMonth] = useState<string>(new Date().toISOString().slice(0, 7));
  const [customerSearch, setCustomerSearch] = useState('');
  const [creditFilter, setCreditFilter] = useState<'all' | CustomerCreditRating>('all');
  const [customFixedCosts, setCustomFixedCosts] = useState<string>('');
  const [priceDeltaPct, setPriceDeltaPct] = useState<number>(5);

  const fixedCostsOverride = useMemo(() => {
    if (customFixedCosts.trim() === '') return undefined;
    const n = Number(customFixedCosts);
    return Number.isFinite(n) && n >= 0 ? n : undefined;
  }, [customFixedCosts]);

  const report = useMemo(
    () =>
      computeDeepProfitability({
        month,
        products,
        customers,
        invoices,
        salesReturns,
        receiptVouchers,
        installmentPlans,
        purchaseInvoices,
        purchaseReturns,
        customerProjects,
        payments,
        expenses,
        fixedCostsOverride,
      }),
    [
      month,
      products,
      customers,
      invoices,
      salesReturns,
      receiptVouchers,
      installmentPlans,
      purchaseInvoices,
      purchaseReturns,
      customerProjects,
      payments,
      expenses,
      fixedCostsOverride,
    ]
  );

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    return report.topProfitableCustomers.filter((c) => {
      if (creditFilter !== 'all' && c.creditRating !== creditFilter) return false;
      if (q && !c.customerName.toLowerCase().includes(q) && !c.phone.includes(q)) {
        return false;
      }
      return true;
    });
  }, [report.topProfitableCustomers, customerSearch, creditFilter]);

  const ratingCounts = useMemo(() => {
    const counts = { excellent: 0, good: 0, risk: 0 };
    report.customers.forEach((c) => {
      counts[c.creditRating] += 1;
    });
    return counts;
  }, [report.customers]);

  // Interactive custom price delta preview
  const customPricePreview = useMemo(() => {
    const be = report.breakEven;
    const baseRev =
      be.actualNetRevenue > 0 ? be.actualNetRevenue : be.breakEvenRevenue || 10000;
    const baseCogs =
      be.actualNetRevenue > 0
        ? be.actualCogs
        : roundMoney(baseRev * (1 - be.contributionMarginRatioPct / 100));
    const currentProfit = roundMoney(baseRev - baseCogs - be.fixedCosts);
    const projectedRevenue = roundMoney(baseRev * (1 + priceDeltaPct / 100));
    const marginRatio =
      projectedRevenue > 0
        ? Math.max(0.01, (projectedRevenue - baseCogs) / projectedRevenue)
        : 0.01;
    const newBreakEven = roundMoney(be.fixedCosts / marginRatio);
    const projectedProfit = roundMoney(projectedRevenue - baseCogs - be.fixedCosts);
    return {
      projectedRevenue,
      newMarginPct: roundMoney(marginRatio * 100),
      newBreakEven,
      projectedProfit,
      profitDiff: roundMoney(projectedProfit - currentProfit),
    };
  }, [report.breakEven, priceDeltaPct]);

  const handleExport = () => {
    if (subTab === 'customers') {
      exportToExcel(
        filteredCustomers.map((c) => ({
          العميل: c.customerName,
          النوع: c.customerType === 'contractor' ? 'مقاول' : 'قطاعي',
          'صافي المبيعات': c.netSales,
          'صافي الربح': c.netProfit,
          'الهامش %': c.marginPct,
          'الرصيد الحالي': c.currentBalance,
          'أيام التأخر': c.maxOverdueDays,
          'التقييم الائتماني': CREDIT_BADGE[c.creditRating].label,
          السبب: c.creditRatingReason,
        })),
        'ربحية العملاء',
        'customer-profitability.xlsx'
      );
    } else if (subTab === 'suppliers') {
      exportToExcel(
        report.suppliers.map((s) => ({
          المورد: s.supplierName,
          'صافي المشتريات': s.netPurchased,
          'المستحق للمورد': s.currentPayable,
          'قيمة المخزون بالتكلفة': s.stockValueAtCost,
          'المبيعات المحققة': s.realizedSalesRevenue,
          'الربح المحقق': s.realizedGrossProfit,
          'الهامش %': s.marginPct,
        })),
        'ربحية الموردين',
        'supplier-profitability.xlsx'
      );
    } else if (subTab === 'projects') {
      exportToExcel(
        report.projects.map((p) => ({
          المشروع: p.projectName,
          العميل: p.customerName,
          المسحوب: p.withdrawn,
          المدفوع: p.paid,
          المتبقي: p.remaining,
          'التكلفة COGS': p.cogs,
          'مجمل الربح': p.grossProfit,
          'الهامش %': p.marginPct,
        })),
        'ربحية المشاريع',
        'project-profitability.xlsx'
      );
    } else {
      exportToExcel(
        report.breakEven.scenarios.map((sc) => ({
          السيناريو: sc.label,
          'الإيراد المتوقع': sc.projectedRevenue,
          'نسبة الهامش %': sc.newMarginRatioPct,
          'نقطة التعادل الجديدة': sc.newBreakEvenRevenue,
          'صافي الربح المتوقع': sc.projectedNetProfit,
        })),
        'نقطة التعادل',
        `breakeven-${month}.xlsx`
      );
    }
    onNotify('تم تصدير تقرير تحليل الربحية إلى Excel بنجاح.', 'success');
  };

  return (
    <div className="h-full flex flex-col gap-4 overflow-y-auto desktop-scroll pl-1">
      {/* Header & Tabs */}
      <div className="bg-white rounded-2xl border border-blue-100 p-4 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-blue-600" />
            <span>تحليل الربحية العميق والائتمان ونقطة التعادل</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            ربحية كل عميل ومورد ومشروع، وتصنيف العملاء ائتمانياً، ومحاكاة تأثير الأسعار على نقطة التعادل
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setSubTab('customers')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold cursor-pointer ${
              subTab === 'customers'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-50 border border-slate-200 text-slate-700 hover:bg-blue-50'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>العملاء والائتمان</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('suppliers')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold cursor-pointer ${
              subTab === 'suppliers'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-50 border border-slate-200 text-slate-700 hover:bg-blue-50'
            }`}
          >
            <Truck className="w-4 h-4" />
            <span>الموردون</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('projects')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold cursor-pointer ${
              subTab === 'projects'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-50 border border-slate-200 text-slate-700 hover:bg-blue-50'
            }`}
          >
            <FolderKanban className="w-4 h-4" />
            <span>المشاريع</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('breakeven')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold cursor-pointer ${
              subTab === 'breakeven'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-50 border border-slate-200 text-slate-700 hover:bg-blue-50'
            }`}
          >
            <Scale className="w-4 h-4" />
            <span>نقطة التعادل والأسعار</span>
          </button>

          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 font-bold hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-4 h-4 text-emerald-600" />
            <span>Excel</span>
          </button>
        </div>
      </div>

      {/* Tab 1: Customers Profitability & Credit Rating */}
      {subTab === 'customers' && (
        <>
          {/* Dual Spotlight: Most Profitable & Most Overdue */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 shrink-0">
            <div className="bg-white rounded-2xl border border-emerald-100 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <Award className="w-4 h-4 text-emerald-600" />
                  <span>أكثر العملاء ربحاً للمحل</span>
                </h2>
                <span className="text-[11px] text-slate-500">أعلى 5 عملاء بصافي الربح</span>
              </div>
              <div className="divide-y divide-slate-100">
                {report.topProfitableCustomers.slice(0, 5).map((c, idx) => (
                  <div
                    key={c.customerId}
                    className="py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-6 h-6 rounded-lg bg-emerald-50 text-emerald-700 font-extrabold flex items-center justify-center shrink-0 tabular-nums">
                        {idx + 1}
                      </span>
                      <div className="truncate">
                        <div className="font-bold text-slate-900 truncate">
                          {c.customerName}
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          مبيعات: {formatCurrency(c.netSales, currency)} · هامش{' '}
                          {formatNumber(c.marginPct)}%
                        </div>
                      </div>
                    </div>
                    <div className="text-left shrink-0">
                      <div className="font-extrabold text-emerald-700 tabular-nums">
                        {formatCurrency(c.netProfit, currency)}
                      </div>
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold border ${
                          CREDIT_BADGE[c.creditRating].className
                        }`}
                      >
                        {CREDIT_BADGE[c.creditRating].label}
                      </span>
                    </div>
                  </div>
                ))}
                {report.topProfitableCustomers.length === 0 && (
                  <div className="py-6 text-center text-xs text-slate-400">
                    لا توجد بيانات مبيعات عملاء بعد
                  </div>
                )}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-rose-100 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <AlertOctagon className="w-4 h-4 text-rose-600" />
                  <span>أكثر العملاء تأخراً في السداد</span>
                </h2>
                <span className="text-[11px] text-slate-500">ترتيب حسب أيام التأخر والمديونية</span>
              </div>
              <div className="divide-y divide-slate-100">
                {report.mostOverdueCustomers.slice(0, 5).map((c) => (
                  <div
                    key={c.customerId}
                    className="py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">
                        {c.customerName}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {c.creditRatingReason}
                      </div>
                    </div>
                    <div className="text-left shrink-0">
                      <div className="font-extrabold text-rose-700 tabular-nums">
                        {formatCurrency(c.currentBalance, currency)}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        تأخر {formatNumber(c.maxOverdueDays)} يوم
                      </div>
                    </div>
                  </div>
                ))}
                {report.mostOverdueCustomers.length === 0 && (
                  <div className="py-6 text-center text-xs text-emerald-700 font-bold">
                    لا توجد مديونيات متأخرة حالياً
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Filter Bar & Full Table */}
          <div className="bg-white rounded-2xl border border-blue-100 overflow-hidden shrink-0">
            <div className="px-4 py-3 bg-[#F4F8FF] border-b border-blue-100 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {(
                  [
                    { key: 'all', label: `الكل (${report.customers.length})` },
                    { key: 'excellent', label: `ممتاز (${ratingCounts.excellent})` },
                    { key: 'good', label: `جيد (${ratingCounts.good})` },
                    { key: 'risk', label: `خطر (${ratingCounts.risk})` },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setCreditFilter(f.key)}
                    className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                      creditFilter === f.key
                        ? 'bg-blue-600 text-white'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-blue-50'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder="بحث باسم العميل أو الهاتف..."
                  className="w-full pr-9 pl-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs border-collapse">
                <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4">العميل</th>
                    <th className="py-2.5 px-3 text-center">الفواتير</th>
                    <th className="py-2.5 px-3 text-left">صافي المبيعات</th>
                    <th className="py-2.5 px-3 text-left">صافي الربح</th>
                    <th className="py-2.5 px-3 text-left">الهامش</th>
                    <th className="py-2.5 px-3 text-left">المديونية الحالية</th>
                    <th className="py-2.5 px-3 text-center">التأخر</th>
                    <th className="py-2.5 px-3 text-center">التقييم الائتماني</th>
                    <th className="py-2.5 px-4">تفاصيل التقييم</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredCustomers.map((c) => (
                    <tr key={c.customerId} className="hover:bg-blue-50/30">
                      <td className="py-2.5 px-4">
                        <div className="font-bold text-slate-900">{c.customerName}</div>
                        <div className="text-[11px] text-slate-500">
                          {c.customerType === 'contractor' ? 'مقاول' : 'قطاعي'}
                          {c.phone ? ` · ${c.phone}` : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center tabular-nums font-semibold">
                        {formatNumber(c.invoiceCount)}
                      </td>
                      <td className="py-2.5 px-3 text-left tabular-nums font-bold">
                        {formatCurrency(c.netSales, currency)}
                      </td>
                      <td className="py-2.5 px-3 text-left tabular-nums font-extrabold text-emerald-700">
                        {formatCurrency(c.netProfit, currency)}
                      </td>
                      <td className="py-2.5 px-3 text-left tabular-nums">
                        {formatNumber(c.marginPct)}%
                      </td>
                      <td className="py-2.5 px-3 text-left tabular-nums font-bold text-slate-900">
                        {formatCurrency(c.currentBalance, currency)}
                      </td>
                      <td className="py-2.5 px-3 text-center tabular-nums">
                        {c.maxOverdueDays > 0 ? `${formatNumber(c.maxOverdueDays)} يوم` : 'منتظم'}
                      </td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex px-2.5 py-1 rounded-lg border text-[11px] font-extrabold ${
                            CREDIT_BADGE[c.creditRating].className
                          }`}
                        >
                          {CREDIT_BADGE[c.creditRating].label}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">{c.creditRatingReason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Tab 2: Suppliers Profitability */}
      {subTab === 'suppliers' && (
        <div className="bg-white rounded-2xl border border-blue-100 overflow-hidden shrink-0">
          <div className="px-4 py-3 bg-[#F4F8FF] border-b border-blue-100">
            <h2 className="text-sm font-extrabold text-slate-900">
              تحليل ربحية الموردين وبضاعتهم المباعة
            </h2>
            <p className="text-[11px] text-slate-500">
              يقيس إجمالي التوريدات والربح الفعلي المحقق من بيع أصناف كل مورد وقيمة مخزونها الحالي
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs border-collapse">
              <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-4">المورد</th>
                  <th className="py-2.5 px-3 text-center">فواتير الشراء</th>
                  <th className="py-2.5 px-3 text-left">صافي المشتريات</th>
                  <th className="py-2.5 px-3 text-left">المستحق للمورد</th>
                  <th className="py-2.5 px-3 text-center">الأصناف</th>
                  <th className="py-2.5 px-3 text-left">قيمة المخزون بالتكلفة</th>
                  <th className="py-2.5 px-3 text-left">المبيعات المحققة</th>
                  <th className="py-2.5 px-3 text-left">إجمالي الربح المحقق</th>
                  <th className="py-2.5 px-4 text-left">الهامش %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.suppliers.map((sup) => (
                  <tr key={sup.supplierId} className="hover:bg-blue-50/30">
                    <td className="py-2.5 px-4 font-bold text-slate-900">
                      {sup.supplierName}
                    </td>
                    <td className="py-2.5 px-3 text-center tabular-nums">
                      {formatNumber(sup.purchaseInvoicesCount)}
                    </td>
                    <td className="py-2.5 px-3 text-left tabular-nums font-bold">
                      {formatCurrency(sup.netPurchased, currency)}
                    </td>
                    <td className="py-2.5 px-3 text-left tabular-nums text-rose-700 font-bold">
                      {formatCurrency(sup.currentPayable, currency)}
                    </td>
                    <td className="py-2.5 px-3 text-center tabular-nums">
                      {formatNumber(sup.linkedProductsCount)}
                    </td>
                    <td className="py-2.5 px-3 text-left tabular-nums">
                      {formatCurrency(sup.stockValueAtCost, currency)}
                    </td>
                    <td className="py-2.5 px-3 text-left tabular-nums font-bold">
                      {formatCurrency(sup.realizedSalesRevenue, currency)}
                    </td>
                    <td className="py-2.5 px-3 text-left tabular-nums font-extrabold text-emerald-700">
                      {formatCurrency(sup.realizedGrossProfit, currency)}
                    </td>
                    <td className="py-2.5 px-4 text-left tabular-nums font-bold">
                      {formatNumber(sup.marginPct)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Projects Profitability */}
      {subTab === 'projects' && (
        <div className="bg-white rounded-2xl border border-blue-100 overflow-hidden shrink-0">
          <div className="px-4 py-3 bg-[#F4F8FF] border-b border-blue-100">
            <h2 className="text-sm font-extrabold text-slate-900">
              تحليل ربحية المشاريع ومواقع المقاولين
            </h2>
            <p className="text-[11px] text-slate-500">
              مقارنة إجمالي المسحوب والمدفوع والمتبقي بتكلفة البضاعة ومجمل الربح لكل مشروع
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs border-collapse">
              <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-4">المشروع</th>
                  <th className="py-2.5 px-3">العميل / المقاول</th>
                  <th className="py-2.5 px-3 text-center">الفواتير</th>
                  <th className="py-2.5 px-3 text-left">المسحوب</th>
                  <th className="py-2.5 px-3 text-left">المدفوع</th>
                  <th className="py-2.5 px-3 text-left">المتبقي</th>
                  <th className="py-2.5 px-3 text-left">تكلفة البضاعة</th>
                  <th className="py-2.5 px-3 text-left">مجمل الربح</th>
                  <th className="py-2.5 px-4 text-left">الهامش %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.projects.map((p) => (
                  <tr key={p.projectId} className="hover:bg-blue-50/30">
                    <td className="py-2.5 px-4 font-bold text-slate-900">{p.projectName}</td>
                    <td className="py-2.5 px-3 text-slate-700">{p.customerName}</td>
                    <td className="py-2.5 px-3 text-center tabular-nums">
                      {formatNumber(p.invoiceCount)}
                    </td>
                    <td className="py-2.5 px-3 text-left tabular-nums font-bold">
                      {formatCurrency(p.withdrawn, currency)}
                    </td>
                    <td className="py-2.5 px-3 text-left tabular-nums text-emerald-700">
                      {formatCurrency(p.paid, currency)}
                    </td>
                    <td className="py-2.5 px-3 text-left tabular-nums text-amber-700 font-bold">
                      {formatCurrency(p.remaining, currency)}
                    </td>
                    <td className="py-2.5 px-3 text-left tabular-nums">
                      {formatCurrency(p.cogs, currency)}
                    </td>
                    <td className="py-2.5 px-3 text-left tabular-nums font-extrabold text-emerald-700">
                      {formatCurrency(p.grossProfit, currency)}
                    </td>
                    <td className="py-2.5 px-4 text-left tabular-nums font-bold">
                      {formatNumber(p.marginPct)}%
                    </td>
                  </tr>
                ))}
                {report.projects.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-slate-400">
                      لا توجد مشاريع عملاء مسجلة حالياً
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 4: Break-Even & Price Change Simulator */}
      {subTab === 'breakeven' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-blue-100 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="flex items-center gap-1.5 font-bold text-slate-700">
                <span>شهر الحساب:</span>
                <input
                  type="month"
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 font-mono"
                />
              </label>
              <label className="flex items-center gap-1.5 font-bold text-slate-700">
                <span>تعديل التكاليف الثابتة (اختياري):</span>
                <input
                  type="number"
                  min={0}
                  value={customFixedCosts}
                  placeholder={String(report.breakEven.fixedCosts)}
                  onChange={(e) => setCustomFixedCosts(e.target.value)}
                  className="w-32 px-2.5 py-1.5 rounded-lg border border-slate-200 text-left tabular-nums font-bold"
                />
              </label>
              {customFixedCosts !== '' && (
                <button
                  type="button"
                  onClick={() => setCustomFixedCosts('')}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-bold cursor-pointer"
                >
                  استخدام المصروفات المسجلة
                </button>
              )}
            </div>

            <span
              className={`px-3 py-1 rounded-lg border text-xs font-extrabold ${
                report.breakEven.aboveBreakEven
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}
            >
              {report.breakEven.aboveBreakEven
                ? `تجاوزت نقطة التعادل بمقدار ${formatCurrency(report.breakEven.safetyMarginAmount, currency)}`
                : `تحتاج مبيعات إضافية ${formatCurrency(Math.abs(report.breakEven.safetyMarginAmount), currency)} للوصول للتعادل`}
            </span>
          </div>

          {/* Break-even KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            <div className="bg-white rounded-2xl border border-blue-100 p-4 space-y-1">
              <div className="text-xs text-slate-500">نقطة التعادل الشهرية</div>
              <div className="text-xl font-extrabold text-blue-700 tabular-nums">
                {formatCurrency(report.breakEven.breakEvenRevenue, currency)}
              </div>
              <div className="text-[11px] text-slate-500">
                التكاليف الثابتة ÷ نسبة هامش المساهمة
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-blue-100 p-4 space-y-1">
              <div className="text-xs text-slate-500">صافي المبيعات الفعلية للشهر</div>
              <div className="text-xl font-extrabold text-slate-900 tabular-nums">
                {formatCurrency(report.breakEven.actualNetRevenue, currency)}
              </div>
              <div className="text-[11px] text-slate-500 tabular-nums">
                التغطية: {formatNumber(report.breakEven.breakEvenCoveragePct)}%
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-blue-100 p-4 space-y-1">
              <div className="text-xs text-slate-500">نسبة هامش المساهمة</div>
              <div className="text-xl font-extrabold text-emerald-700 tabular-nums">
                {formatNumber(report.breakEven.contributionMarginRatioPct)}%
              </div>
              <div className="text-[11px] text-slate-500 tabular-nums">
                الهامش: {formatCurrency(report.breakEven.contributionMarginAmount, currency)}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-blue-100 p-4 space-y-1">
              <div className="text-xs text-slate-500">التكاليف الثابتة الشهرية</div>
              <div className="text-xl font-extrabold text-slate-900 tabular-nums">
                {formatCurrency(report.breakEven.fixedCosts, currency)}
              </div>
              <div className="text-[11px] text-slate-500">إيجار، رواتب، كهرباء ومصروفات</div>
            </div>
          </div>

          {/* Interactive Price Change Simulator */}
          <div className="bg-white rounded-2xl border border-blue-100 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <Sliders className="w-4 h-4 text-blue-600" />
                <span>محاكاة تأثير تغيير الأسعار على نقطة التعادل والربح</span>
              </h2>
              <span className="text-xs font-extrabold text-blue-700 tabular-nums">
                تعديل الأسعار: {priceDeltaPct > 0 ? `+${priceDeltaPct}%` : `${priceDeltaPct}%`}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <input
                type="range"
                min={-15}
                max={20}
                step={1}
                value={priceDeltaPct}
                onChange={(e) => setPriceDeltaPct(Number(e.target.value))}
                className="flex-1 min-w-52 accent-blue-600 cursor-pointer"
              />
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs w-full lg:w-auto">
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">الإيراد المتوقع</div>
                  <div className="font-extrabold tabular-nums text-slate-900 mt-0.5">
                    {formatCurrency(customPricePreview.projectedRevenue, currency)}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">الهامش الجديد</div>
                  <div className="font-extrabold tabular-nums text-blue-700 mt-0.5">
                    {formatNumber(customPricePreview.newMarginPct)}%
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">نقطة التعادل الجديدة</div>
                  <div className="font-extrabold tabular-nums text-slate-900 mt-0.5">
                    {formatCurrency(customPricePreview.newBreakEven, currency)}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="text-emerald-700">تغيّر صافي الربح</div>
                  <div
                    className={`font-extrabold tabular-nums mt-0.5 ${
                      customPricePreview.profitDiff >= 0 ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {customPricePreview.profitDiff >= 0 ? '+' : ''}
                    {formatCurrency(customPricePreview.profitDiff, currency)}
                  </div>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto border-t border-slate-100 pt-3">
              <table className="w-full text-right text-xs border-collapse">
                <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-3">السيناريو</th>
                    <th className="py-2 px-3 text-left">الإيراد المتوقع</th>
                    <th className="py-2 px-3 text-left">نسبة الهامش الجديدة</th>
                    <th className="py-2 px-3 text-left">نقطة التعادل الجديدة</th>
                    <th className="py-2 px-3 text-left">صافي الربح المتوقع</th>
                    <th className="py-2 px-3 text-left">الفرق عن الوضع الحالي</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.breakEven.scenarios.map((sc) => (
                    <tr
                      key={sc.priceDeltaPct}
                      className={sc.priceDeltaPct === 0 ? 'bg-blue-50/50 font-bold' : ''}
                    >
                      <td className="py-2 px-3 font-bold text-slate-900">{sc.label}</td>
                      <td className="py-2 px-3 text-left tabular-nums">
                        {formatCurrency(sc.projectedRevenue, currency)}
                      </td>
                      <td className="py-2 px-3 text-left tabular-nums">
                        {formatNumber(sc.newMarginRatioPct)}%
                      </td>
                      <td className="py-2 px-3 text-left tabular-nums font-bold">
                        {formatCurrency(sc.newBreakEvenRevenue, currency)}
                      </td>
                      <td className="py-2 px-3 text-left tabular-nums font-bold text-slate-900">
                        {formatCurrency(sc.projectedNetProfit, currency)}
                      </td>
                      <td
                        className={`py-2 px-3 text-left tabular-nums font-extrabold ${
                          sc.profitDeltaVsCurrent >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {sc.profitDeltaVsCurrent >= 0 ? '+' : ''}
                        {formatCurrency(sc.profitDeltaVsCurrent, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
