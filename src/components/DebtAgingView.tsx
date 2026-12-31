import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpDown,
  Clock,
  Download,
  ExternalLink,
  MessageCircle,
  Printer,
  Search,
  Send,
  X,
} from 'lucide-react';
import {
  Customer,
  Invoice,
  PurchaseInvoice,
  StoreSettings,
} from '../types/store';
import { exportToExcel } from '../utils/excel';
import { formatCurrency, formatNumber } from '../utils/formatters';
import {
  buildBulkDebtReminders,
  DEFAULT_WHATSAPP_TEMPLATES,
  renderWhatsAppTemplate,
} from '../utils/whatsapp';
import { WhatsAppSendModal } from './WhatsAppSendModal';

interface DebtAgingViewProps {
  customers: Customer[];
  invoices: Invoice[];
  purchaseInvoices: PurchaseInvoice[];
  settings: StoreSettings;
  onLogAction: (action: 'export', entity: string, details: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

interface AgingRow {
  id: string;
  name: string;
  phone: string;
  partyType: 'customer' | 'supplier';
  totalDebt: number;
  b0_30: number;
  b31_60: number;
  b61_90: number;
  b90Plus: number;
  oldestDays: number;
}

export const DebtAgingView: React.FC<DebtAgingViewProps> = ({
  customers,
  invoices,
  purchaseInvoices,
  settings,
  onLogAction,
  onNotify,
}) => {
  const currency = settings.currency;
  const [partyTab, setPartyTab] = useState<'customers' | 'suppliers'>('customers');
  const [search, setSearch] = useState('');
  const [onlyOverdue, setOnlyOverdue] = useState(false);
  const [sortBy, setSortBy] = useState<'total' | 'overdue'>('total');

  // WhatsApp single & bulk reminder state
  const [waModalTarget, setWaModalTarget] = useState<{
    phone: string;
    message: string;
    title: string;
  } | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkMinDays, setBulkMinDays] = useState<number>(30);
  const [bulkTemplate, setBulkTemplate] = useState<string>(
    settings.whatsappTemplates?.bulkDebtReminder ||
      DEFAULT_WHATSAPP_TEMPLATES.bulkDebtReminder
  );
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [sentIds, setSentIds] = useState<Record<string, boolean>>({});

  const nowMs = Date.now();

  const calcAgingRows = (kind: 'customers' | 'suppliers'): AgingRow[] => {
    const list = customers.filter((c) =>
      kind === 'customers' ? c.type !== 'supplier' : c.type === 'supplier'
    );

    return list
      .filter((party) => party.balance > 0.01)
      .map((party) => {
        let remainingToAllocate = Number(party.balance.toFixed(2));
        let b0_30 = 0;
        let b31_60 = 0;
        let b61_90 = 0;
        let b90Plus = 0;
        let oldestDays = 0;

        const openDocs =
          kind === 'customers'
            ? invoices
                .filter((inv) => inv.customerId === party.id && inv.remainingAmount > 0)
                .map((inv) => ({
                  date: inv.createdAt,
                  remaining: inv.remainingAmount,
                }))
                .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
            : purchaseInvoices
                .filter((p) => p.supplierId === party.id && p.remainingAmount > 0)
                .map((p) => ({
                  date: p.date,
                  remaining: p.remainingAmount,
                }))
                .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

        for (const doc of openDocs) {
          if (remainingToAllocate <= 0) break;
          const alloc = Math.min(remainingToAllocate, doc.remaining);
          const days = Math.max(
            0,
            Math.floor((nowMs - new Date(doc.date).getTime()) / 86400000)
          );
          oldestDays = Math.max(oldestDays, days);
          if (days <= 30) b0_30 += alloc;
          else if (days <= 60) b31_60 += alloc;
          else if (days <= 90) b61_90 += alloc;
          else b90Plus += alloc;
          remainingToAllocate = Number((remainingToAllocate - alloc).toFixed(2));
        }

        // Any remaining balance beyond itemized open invoices is treated as opening/older debt (90+)
        if (remainingToAllocate > 0.01) {
          b90Plus += remainingToAllocate;
          oldestDays = Math.max(oldestDays, 95);
        }

        return {
          id: party.id,
          name: party.name,
          phone: party.phone,
          partyType: kind === 'customers' ? 'customer' : 'supplier',
          totalDebt: Number(party.balance.toFixed(2)),
          b0_30: Number(b0_30.toFixed(2)),
          b31_60: Number(b31_60.toFixed(2)),
          b61_90: Number(b61_90.toFixed(2)),
          b90Plus: Number(b90Plus.toFixed(2)),
          oldestDays,
        };
      });
  };

  const customerRows = useMemo(() => calcAgingRows('customers'), [customers, invoices, nowMs]);
  const supplierRows = useMemo(
    () => calcAgingRows('suppliers'),
    [customers, purchaseInvoices, nowMs]
  );

  const activeRows = partyTab === 'customers' ? customerRows : supplierRows;

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeRows
      .filter((r) => {
        const mSearch = !q || r.name.toLowerCase().includes(q) || r.phone.includes(q);
        const mOverdue = !onlyOverdue || r.b61_90 + r.b90Plus > 0;
        return mSearch && mOverdue;
      })
      .sort((a, b) => {
        if (sortBy === 'overdue') {
          return b.b61_90 + b.b90Plus - (a.b61_90 + a.b90Plus);
        }
        return b.totalDebt - a.totalDebt;
      });
  }, [activeRows, search, onlyOverdue, sortBy]);

  const bucketTotals = useMemo(
    () =>
      filteredRows.reduce(
        (acc, r) => ({
          total: acc.total + r.totalDebt,
          b0_30: acc.b0_30 + r.b0_30,
          b31_60: acc.b31_60 + r.b31_60,
          b61_90: acc.b61_90 + r.b61_90,
          b90Plus: acc.b90Plus + r.b90Plus,
        }),
        { total: 0, b0_30: 0, b31_60: 0, b61_90: 0, b90Plus: 0 }
      ),
    [filteredRows]
  );

  const overdueCandidates = useMemo(
    () =>
      customerRows
        .filter((r) => r.oldestDays >= bulkMinDays)
        .sort((a, b) => b.oldestDays - a.oldestDays),
    [customerRows, bulkMinDays]
  );

  const bulkRendered = useMemo(() => {
    const picked = overdueCandidates.filter((c) => selectedIds[c.id] !== false);
    return buildBulkDebtReminders(
      picked.map((c) => ({
        customerId: c.id,
        customerName: c.name,
        phone: c.phone,
        balance: c.totalDebt,
        oldestDays: c.oldestDays,
      })),
      bulkTemplate,
      settings
    );
  }, [overdueCandidates, selectedIds, bulkTemplate, settings]);

  const handleExport = () => {
    const rows = filteredRows.map((r) => ({
      الاسم: r.name,
      الهاتف: r.phone,
      'إجمالي المديونية': r.totalDebt,
      '0 - 30 يوم': r.b0_30,
      '31 - 60 يوم': r.b31_60,
      '61 - 90 يوم': r.b61_90,
      '+90 يوم (متأخر جداً)': r.b90Plus,
    }));
    exportToExcel(
      rows,
      partyTab === 'customers' ? 'أعمار ديون العملاء' : 'أعمار ديون الموردين',
      `debt-aging-${partyTab}-${new Date().toISOString().slice(0, 10)}.xlsx`
    );
    onLogAction('export', 'أعمار الديون', `تصدير تقرير أعمار الديون (${filteredRows.length} حساب)`);
    onNotify('تم تصدير تقرير أعمار الديون إلى Excel');
  };

  return (
    <div className="flex flex-col h-full space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">تقرير أعمار الديون</h1>
          <p className="text-xs text-slate-500">
            تصنيف ديون العملاء والموردين حسب فترة التأخير (٠-٣٠ / ٣١-٦٠ / ٦١-٩٠ / +٩٠ يوم) مع تمييز المتأخرات باللون الأحمر
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white border border-blue-100 rounded-lg text-xs">
          <button
            type="button"
            onClick={() => setPartyTab('customers')}
            className={`px-3.5 py-1.5 font-bold rounded-md cursor-pointer ${
              partyTab === 'customers' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            ديون العملاء — ما لنا ({formatNumber(customerRows.length)})
          </button>
          <button
            type="button"
            onClick={() => setPartyTab('suppliers')}
            className={`px-3.5 py-1.5 font-bold rounded-md cursor-pointer ${
              partyTab === 'suppliers' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            مستحقات الموردين — ما علينا ({formatNumber(supplierRows.length)})
          </button>
        </div>
      </div>

      {/* Summary Buckets */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="bg-white p-3.5 rounded-xl border border-blue-100">
          <div className="text-[11px] text-slate-500">الإجمالي</div>
          <div className="text-base font-extrabold text-slate-900 tabular-nums mt-0.5">
            {formatCurrency(bucketTotals.total, currency)}
          </div>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-emerald-100">
          <div className="text-[11px] text-emerald-700">٠ – ٣٠ يوم (حديث)</div>
          <div className="text-base font-extrabold text-emerald-700 tabular-nums mt-0.5">
            {formatCurrency(bucketTotals.b0_30, currency)}
          </div>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-blue-100">
          <div className="text-[11px] text-blue-700">٣١ – ٦٠ يوم</div>
          <div className="text-base font-extrabold text-blue-700 tabular-nums mt-0.5">
            {formatCurrency(bucketTotals.b31_60, currency)}
          </div>
        </div>
        <div className="bg-amber-50/70 p-3.5 rounded-xl border border-amber-200">
          <div className="text-[11px] text-amber-800 font-semibold">٦١ – ٩٠ يوم (تحذير)</div>
          <div className="text-base font-extrabold text-amber-700 tabular-nums mt-0.5">
            {formatCurrency(bucketTotals.b61_90, currency)}
          </div>
        </div>
        <div className="bg-rose-50/80 p-3.5 rounded-xl border border-rose-200">
          <div className="text-[11px] text-rose-700 font-bold flex items-center gap-1">
            <AlertCircle className="w-3.5 h-3.5" />
            <span>+٩٠ يوم (متأخر حرج)</span>
          </div>
          <div className="text-base font-extrabold text-rose-700 tabular-nums mt-0.5">
            {formatCurrency(bucketTotals.b90Plus, currency)}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="no-print bg-white rounded-xl border border-blue-100 p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative w-64">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث بالاسم أو رقم الهاتف..."
              className="w-full pr-9 pl-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
            />
          </div>

          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={onlyOverdue}
              onChange={(e) => setOnlyOverdue(e.target.checked)}
              className="rounded border-rose-300 text-rose-600"
            />
            <span>المتأخرون (+٦٠ يوم) فقط</span>
          </label>

          <button
            type="button"
            onClick={() => setSortBy((s) => (s === 'total' ? 'overdue' : 'total'))}
            className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-200 rounded-lg bg-white font-semibold hover:border-blue-300 cursor-pointer"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-500" />
            <span>ترتيب: {sortBy === 'total' ? 'الأعلى مديونية' : 'الأكثر تأخراً'}</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          {partyTab === 'customers' && customerRows.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setBulkTemplate(
                  settings.whatsappTemplates?.bulkDebtReminder ||
                    DEFAULT_WHATSAPP_TEMPLATES.bulkDebtReminder
                );
                setBulkOpen(true);
              }}
              data-testid="open-bulk-whatsapp-btn"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer shadow-sm"
            >
              <MessageCircle className="w-4 h-4" />
              <span>تذكير جماعي واتساب</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-slate-700 bg-white border border-slate-200 hover:border-blue-300 rounded-lg cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>تصدير Excel</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة التقرير</span>
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="flex-1 min-h-0 bg-white rounded-xl border border-blue-100 flex flex-col overflow-hidden printable-section">
        <div className="flex-1 overflow-auto desktop-scroll">
          <table className="w-full text-right border-collapse text-xs">
            <thead className="bg-[#F4F8FF] text-slate-600 font-bold sticky top-0 border-b border-blue-100">
              <tr>
                <th className="py-2.5 px-4">{partyTab === 'customers' ? 'العميل' : 'المورد'}</th>
                <th className="py-2.5 px-4">إجمالي الدين</th>
                <th className="py-2.5 px-4">٠ – ٣٠ يوم</th>
                <th className="py-2.5 px-4">٣١ – ٦٠ يوم</th>
                <th className="py-2.5 px-4">٦١ – ٩٠ يوم</th>
                <th className="py-2.5 px-4 text-rose-700">+٩٠ يوم</th>
                <th className="py-2.5 px-4 text-center">أقدم دين</th>
                {partyTab === 'customers' && (
                  <th className="py-2.5 px-4 text-center no-print">تذكير واتساب</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={partyTab === 'customers' ? 8 : 7} className="py-10 text-center text-slate-400">
                    لا توجد مديونيات مطابقة للفلتر المحدد.
                  </td>
                </tr>
              ) : (
                filteredRows.map((r) => {
                  const hasCritical = r.b90Plus > 0;
                  const hasWarning = r.b61_90 > 0;
                  return (
                    <tr
                      key={r.id}
                      className={
                        hasCritical
                          ? 'bg-rose-50/45 hover:bg-rose-50'
                          : hasWarning
                          ? 'bg-amber-50/35 hover:bg-amber-50'
                          : 'hover:bg-blue-50/40'
                      }
                    >
                      <td className="py-2.5 px-4">
                        <div className="font-bold text-slate-900">{r.name}</div>
                        <div className="text-[11px] font-mono text-slate-400">{r.phone}</div>
                      </td>
                      <td className="py-2.5 px-4 font-extrabold text-slate-900 tabular-nums">
                        {formatCurrency(r.totalDebt, currency)}
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-emerald-700 tabular-nums">
                        {r.b0_30 > 0 ? formatCurrency(r.b0_30, currency) : '—'}
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-blue-700 tabular-nums">
                        {r.b31_60 > 0 ? formatCurrency(r.b31_60, currency) : '—'}
                      </td>
                      <td className="py-2.5 px-4 font-bold text-amber-700 tabular-nums">
                        {r.b61_90 > 0 ? formatCurrency(r.b61_90, currency) : '—'}
                      </td>
                      <td className="py-2.5 px-4 font-extrabold text-rose-700 tabular-nums">
                        {r.b90Plus > 0 ? (
                          <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800">
                            {formatCurrency(r.b90Plus, currency)}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-bold text-[11px] tabular-nums ${
                            r.oldestDays > 90
                              ? 'bg-rose-100 text-rose-800'
                              : r.oldestDays > 60
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          <Clock className="w-3 h-3" />
                          <span>{formatNumber(r.oldestDays)} يوم</span>
                        </span>
                      </td>
                      {partyTab === 'customers' && (
                        <td className="py-2.5 px-4 text-center no-print">
                          <button
                            type="button"
                            onClick={() =>
                              setWaModalTarget({
                                title: `تذكير بالمديونية — ${r.name}`,
                                phone: r.phone,
                                message: renderWhatsAppTemplate(
                                  settings.whatsappTemplates?.debtReminder ||
                                    DEFAULT_WHATSAPP_TEMPLATES.debtReminder,
                                  {
                                    name: r.name,
                                    balance: formatCurrency(r.totalDebt, currency),
                                    oldestDays: r.oldestDays,
                                    store: settings.storeName,
                                  }
                                ),
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-bold text-[11px] cursor-pointer"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>إرسال</span>
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Single WhatsApp Modal */}
      <WhatsAppSendModal
        open={Boolean(waModalTarget)}
        title={waModalTarget?.title || 'إرسال تذكير واتساب'}
        initialPhone={waModalTarget?.phone}
        initialMessage={waModalTarget?.message || ''}
        onClose={() => setWaModalTarget(null)}
        onNotify={onNotify}
      />

      {/* Bulk Overdue WhatsApp Reminder Drawer */}
      {bulkOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-2xl border border-emerald-200 shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 bg-emerald-50 border-b border-emerald-100 flex items-center justify-between">
              <div className="flex items-center gap-2 font-black text-sm text-emerald-900">
                <Send className="w-4 h-4 text-emerald-600" />
                <span>تذكير جماعي للعملاء المتأخرين عبر واتساب</span>
              </div>
              <button
                type="button"
                onClick={() => setBulkOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    تصفية حسب أقدمية التأخير
                  </label>
                  <select
                    value={bulkMinDays}
                    onChange={(e) => setBulkMinDays(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-bold"
                  >
                    <option value={0}>جميع أصحاب المديونيات ({customerRows.length})</option>
                    <option value={30}>متأخر أكثر من 30 يوم</option>
                    <option value={60}>متأخر أكثر من 60 يوم</option>
                    <option value={90}>متأخر أكثر من 90 يوم</option>
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">
                    قالب الرسالة الجماعية (المتغيرات: {'{name}'} · {'{balance}'} · {'{oldestDays}'} · {'{store}'})
                  </label>
                  <textarea
                    rows={2}
                    value={bulkTemplate}
                    onChange={(e) => setBulkTemplate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 leading-relaxed"
                  />
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between font-bold text-slate-700">
                  <span>قائمة العملاء ({overdueCandidates.length}) — محدد للإرسال: {bulkRendered.length}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      const allText = bulkRendered
                        .map((r) => `${r.customerName} (${r.phone}):\n${r.message}`)
                        .join('\n\n----------------\n\n');
                      await navigator.clipboard.writeText(allText);
                      onNotify(`تم نسخ ${bulkRendered.length} رسالة تذكير دفعة واحدة.`);
                    }}
                    className="px-3 py-1 rounded-lg bg-white border border-slate-200 text-blue-700 hover:bg-blue-50 cursor-pointer"
                  >
                    نسخ جميع الرسائل
                  </button>
                </div>

                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                  {overdueCandidates.length === 0 ? (
                    <div className="p-8 text-center text-slate-400">
                      لا يوجد عملاء متأخرون ضمن هذا الحد من الأيام.
                    </div>
                  ) : (
                    overdueCandidates.map((c) => {
                      const isChecked = selectedIds[c.id] !== false;
                      const previewRow = bulkRendered.find((b) => b.customerId === c.id);
                      const isSent = Boolean(sentIds[c.id]);
                      return (
                        <div key={c.id} className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <label className="flex items-start gap-2.5 cursor-pointer flex-1 min-w-0">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={(e) =>
                                setSelectedIds((prev) => ({ ...prev, [c.id]: e.target.checked }))
                              }
                              className="mt-0.5 rounded border-slate-300 text-emerald-600"
                            />
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900">
                                {c.name} —{' '}
                                <span className="text-rose-700">
                                  {formatCurrency(c.totalDebt, currency)}
                                </span>{' '}
                                <span className="text-slate-400 font-normal">
                                  ({c.oldestDays} يوم)
                                </span>
                              </div>
                              {previewRow && (
                                <div className="text-[11px] text-slate-500 line-clamp-2 mt-0.5">
                                  {previewRow.message}
                                </div>
                              )}
                            </div>
                          </label>

                          {previewRow && (
                            <a
                              href={previewRow.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() =>
                                setSentIds((prev) => ({ ...prev, [c.id]: true }))
                              }
                              className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold text-[11px] ${
                                isSent
                                  ? 'bg-slate-100 text-slate-600'
                                  : 'bg-emerald-600 text-white hover:bg-emerald-700'
                              }`}
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>{isSent ? 'تم الفتح ✓' : 'إرسال واتساب'}</span>
                            </a>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
