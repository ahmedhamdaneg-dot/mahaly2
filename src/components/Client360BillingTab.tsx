import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Edit3,
  FileText,
  Image as ImageIcon,
  MessageCircle,
  Plus,
  Printer,
  Save,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import {
  Client360Record,
  ClientPaymentRecord,
  ClientTimelineEvent,
  PAYMENT_METHOD_LABELS,
  PaymentMethod,
} from '../types/client360';
import { SaaSClientRecord } from '../types/marketing';
import {
  buildPaymentReminderMessage,
  buildPaymentReminderWhatsAppUrl,
  computeClientBillingSummary,
} from '../utils/client360Helpers';

interface Client360BillingTabProps {
  client: SaaSClientRecord;
  record: Client360Record;
  actorName: string;
  trustedNowMs: number;
  onUpdateRecord: (
    next: Client360Record,
    auditAction: string,
    auditDetails: string
  ) => Promise<void>;
  onRequestOwnerReauth?: (
    actionTitle: string,
    actionDescription: string,
    onConfirmed: () => Promise<void> | void
  ) => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

async function compressReceiptImage(file: File): Promise<string> {
  const raw = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('تعذر قراءة الصورة'));
    reader.readAsDataURL(file);
  });
  return await new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 640 / Math.max(img.width, img.height, 1));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(raw.slice(0, 90000));
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const out = canvas.toDataURL('image/jpeg', 0.65);
      resolve(out.length <= 115000 ? out : canvas.toDataURL('image/jpeg', 0.45));
    };
    img.onerror = () => resolve('');
    img.src = raw;
  });
}

export const Client360BillingTab: React.FC<Client360BillingTabProps> = ({
  client,
  record,
  actorName,
  trustedNowMs,
  onUpdateRecord,
  onRequestOwnerReauth,
  onNotify,
}) => {
  const summary = useMemo(
    () => computeClientBillingSummary(record, trustedNowMs),
    [record, trustedNowMs]
  );

  // Package price & discount editor
  const [agreedPrice, setAgreedPrice] = useState(String(record.billing.agreedPackagePrice ?? 0));
  const [billingCycle, setBillingCycle] = useState(record.billing.billingCycle);
  const [nextDueDate, setNextDueDate] = useState(record.billing.nextDueDate || client.endDate);
  const [discountType, setDiscountType] = useState<'percent' | 'fixed'>(
    record.billing.discount?.type || 'percent'
  );
  const [discountValue, setDiscountValue] = useState(String(record.billing.discount?.value ?? 0));
  const [discountExpiresAt, setDiscountExpiresAt] = useState(
    record.billing.discount?.expiresAt || ''
  );

  // Overdue policy
  const [notifyAfterDays, setNotifyAfterDays] = useState(
    String(record.billing.overduePolicy?.notifyAfterDays ?? 3)
  );
  const [autoLockEnabled, setAutoLockEnabled] = useState(
    Boolean(record.billing.overduePolicy?.autoLockEnabled)
  );
  const [autoLockAfterDays, setAutoLockAfterDays] = useState(
    String(record.billing.overduePolicy?.autoLockAfterDays ?? 14)
  );

  // Add / Edit payment modal state
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);
  const [payDate, setPayDate] = useState(() => new Date(trustedNowMs).toISOString().slice(0, 10));
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('vodafone_cash');
  const [payRef, setPayRef] = useState('');
  const [payNote, setPayNote] = useState('');
  const [payReceipt, setPayReceipt] = useState('');

  // WhatsApp reminder & Receipt Preview
  const [reminderOpen, setReminderOpen] = useState(false);
  const [reminderText, setReminderText] = useState('');
  const [receiptPreview, setReceiptPreview] = useState<ClientPaymentRecord | 'summary' | null>(null);
  const [receiptImageView, setReceiptImageView] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const runWithReauth = (title: string, desc: string, fn: () => Promise<void>) => {
    if (onRequestOwnerReauth) {
      onRequestOwnerReauth(title, desc, fn);
    } else {
      void fn();
    }
  };

  const handleSaveTerms = async () => {
    const price = Math.max(0, Number(agreedPrice) || 0);
    const dVal = Math.max(0, Number(discountValue) || 0);
    const execute = async () => {
      setBusy(true);
      try {
        const nowIso = new Date(trustedNowMs).toISOString();
        const next: Client360Record = {
          ...record,
          billing: {
            ...record.billing,
            agreedPackagePrice: price,
            billingCycle,
            nextDueDate,
            discount:
              dVal > 0
                ? {
                    type: discountType,
                    value: discountType === 'percent' ? Math.min(100, dVal) : dVal,
                    expiresAt: discountExpiresAt || undefined,
                  }
                : undefined,
            overduePolicy: {
              notifyAfterDays: Math.max(0, Number(notifyAfterDays) || 0),
              autoLockEnabled,
              autoLockAfterDays: Math.max(1, Number(autoLockAfterDays) || 14),
            },
          },
          timeline: [
            {
              id: `tl-billterms-${trustedNowMs}`,
              date: nowIso,
              type: 'upgrade' as const,
              title: 'تحديث شروط التسعير والمستحقات',
              detail: `سعر الباقة: ${price} ${record.billing.currency} — استحقاق: ${nextDueDate}`,
            },
            ...(record.timeline || []),
          ].slice(0, 80),
          updatedAt: nowIso,
        };
        await onUpdateRecord(
          next,
          'client_billing_terms_updated',
          `تعديل سعر الباقة/الخصم/سياسة التأخير للعميل "${client.storeName}" (${price} ${record.billing.currency}).`
        );
        onNotify('تم حفظ إعدادات المالية والخصم وسياسة التأخير.', 'success');
      } finally {
        setBusy(false);
      }
    };
    runWithReauth(
      'تعديل مستحقات العميل',
      `سيتم تعديل سعر الباقة المتفق عليه أو الخصم للعميل "${client.storeName}".`,
      execute
    );
  };

  const openAddPayment = () => {
    setEditingPaymentId(null);
    setPayDate(new Date(trustedNowMs).toISOString().slice(0, 10));
    setPayAmount(summary.remainingDue > 0 ? String(summary.remainingDue) : '');
    setPayMethod('vodafone_cash');
    setPayRef('');
    setPayNote('');
    setPayReceipt('');
    setPaymentModalOpen(true);
  };

  const openEditPayment = (p: ClientPaymentRecord) => {
    setEditingPaymentId(p.id);
    setPayDate(p.date);
    setPayAmount(String(p.amount));
    setPayMethod(p.method);
    setPayRef(p.referenceNumber);
    setPayNote(p.note);
    setPayReceipt(p.receiptImageUrl || '');
    setPaymentModalOpen(true);
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      onNotify('يرجى إدخال مبلغ صحيح أكبر من صفر.', 'error');
      return;
    }
    const nowIso = new Date(trustedNowMs).toISOString();
    setBusy(true);
    try {
      let nextPayments: ClientPaymentRecord[];
      let tl: ClientTimelineEvent;
      let action = 'client_payment_added';
      let details = '';

      if (editingPaymentId) {
        nextPayments = (record.billing.payments || []).map((p) =>
          p.id === editingPaymentId
            ? {
                ...p,
                date: payDate,
                amount: amt,
                method: payMethod,
                referenceNumber: payRef.trim(),
                note: payNote.trim(),
                receiptImageUrl: payReceipt || undefined,
                updatedAt: nowIso,
              }
            : p
        );
        action = 'client_payment_edited';
        details = `تعديل دفعة للعميل "${client.storeName}" إلى ${amt} ${record.billing.currency} (${PAYMENT_METHOD_LABELS[payMethod]}).`;
        tl = {
          id: `tl-payedit-${trustedNowMs}`,
          date: nowIso,
          type: 'payment',
          title: `تعديل دفعة (${amt} ${record.billing.currency})`,
          detail: `${PAYMENT_METHOD_LABELS[payMethod]} — مرجع: ${payRef || 'بدون'}`,
        };
      } else {
        const newPayment: ClientPaymentRecord = {
          id: `pay-${trustedNowMs}-${Math.random().toString(36).slice(2, 6)}`,
          date: payDate,
          amount: amt,
          method: payMethod,
          referenceNumber: payRef.trim(),
          note: payNote.trim(),
          receiptImageUrl: payReceipt || undefined,
          createdAt: nowIso,
          createdBy: actorName,
        };
        nextPayments = [newPayment, ...(record.billing.payments || [])];
        details = `تسجيل دفعة جديدة للعميل "${client.storeName}": ${amt} ${record.billing.currency} عبر ${PAYMENT_METHOD_LABELS[payMethod]}.`;
        tl = {
          id: `tl-pay-${trustedNowMs}`,
          date: nowIso,
          type: 'payment',
          title: `استلام دفعة (${amt} ${record.billing.currency})`,
          detail: `${PAYMENT_METHOD_LABELS[payMethod]} — مرجع: ${payRef || 'بدون'}`,
        };
      }

      const next: Client360Record = {
        ...record,
        billing: {
          ...record.billing,
          payments: nextPayments,
        },
        timeline: [tl, ...(record.timeline || [])].slice(0, 80),
        updatedAt: nowIso,
      };
      await onUpdateRecord(next, action, details);
      setPaymentModalOpen(false);
      onNotify(editingPaymentId ? 'تم تعديل الدفعة بنجاح.' : 'تم تسجيل الدفعة وتحديث المتبقي فوراً.', 'success');
    } finally {
      setBusy(false);
    }
  };

  const handleDeletePayment = (payment: ClientPaymentRecord) => {
    runWithReauth(
      'حذف دفعة مالية',
      `سيتم حذف دفعة بقيمة ${payment.amount} ${record.billing.currency} للعميل "${client.storeName}".`,
      async () => {
        const nowIso = new Date(trustedNowMs).toISOString();
        const next: Client360Record = {
          ...record,
          billing: {
            ...record.billing,
            payments: (record.billing.payments || []).filter((p) => p.id !== payment.id),
          },
          timeline: [
            {
              id: `tl-paydel-${trustedNowMs}`,
              date: nowIso,
              type: 'payment' as const,
              title: `حذف دفعة (${payment.amount} ${record.billing.currency})`,
              detail: `كانت بتاريخ ${payment.date} — ${PAYMENT_METHOD_LABELS[payment.method]}`,
            },
            ...(record.timeline || []),
          ].slice(0, 80),
          updatedAt: nowIso,
        };
        await onUpdateRecord(
          next,
          'client_payment_deleted',
          `حذف دفعة ${payment.amount} ${record.billing.currency} للعميل "${client.storeName}" (بتاريخ ${payment.date}).`
        );
        onNotify('تم حذف الدفعة وتسجيل العملية في سجل المالك.', 'success');
      }
    );
  };

  const curr = record.billing.currency || 'ج.م';

  return (
    <div className="space-y-5 text-xs">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50">
          <div className="text-slate-500 font-semibold">إجمالي ما اشترك به</div>
          <div className="text-xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">
            {summary.netSubscriptionTotal.toLocaleString('en-US')} {curr}
          </div>
          {summary.discountAmount > 0 && (
            <div className="text-[11px] text-emerald-600 font-bold mt-0.5">
              بعد خصم {summary.discountAmount} {curr}
            </div>
          )}
        </div>
        <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30">
          <div className="text-emerald-700 dark:text-emerald-300 font-semibold">إجمالي ما دفعه</div>
          <div className="text-xl font-black text-emerald-800 dark:text-emerald-200 mt-1 tabular-nums">
            {summary.totalPaid.toLocaleString('en-US')} {curr}
          </div>
          <div className="text-[11px] text-emerald-700/80 mt-0.5">
            آخر دفعة: {summary.lastPaymentDate || 'لا توجد دفعات'}
          </div>
        </div>
        <div
          className={`p-4 rounded-xl border ${
            summary.isOverdue
              ? 'border-rose-300 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/40'
              : summary.remainingDue > 0
                ? 'border-amber-200 bg-amber-50/70 dark:border-amber-800 dark:bg-amber-950/30'
                : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800/40'
          }`}
        >
          <div className={summary.isOverdue ? 'text-rose-700 font-bold' : 'text-slate-500 font-semibold'}>
            المتبقي عليه
          </div>
          <div
            data-testid="client360-remaining-due"
            className={`text-xl font-black mt-1 tabular-nums ${
              summary.isOverdue
                ? 'text-rose-700 dark:text-rose-300'
                : summary.remainingDue > 0
                  ? 'text-amber-800 dark:text-amber-200'
                  : 'text-emerald-700 dark:text-emerald-300'
            }`}
          >
            {summary.remainingDue.toLocaleString('en-US')} {curr}
          </div>
          <div className="text-[11px] font-bold mt-0.5">
            {summary.isOverdue ? (
              <span className="text-rose-600">متأخر {summary.overdueDays} يوم</span>
            ) : (
              <span className="text-slate-500">الاستحقاق: {record.billing.nextDueDate || client.endDate}</span>
            )}
          </div>
        </div>
        <div className="p-4 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/60 dark:bg-indigo-950/30">
          <div className="text-indigo-700 dark:text-indigo-300 font-semibold">عدد الدفعات / التجديدات</div>
          <div className="text-xl font-black text-indigo-900 dark:text-indigo-200 mt-1 tabular-nums">
            {(record.billing.payments || []).length} / {(record.billing.renewals || []).length}
          </div>
          <div className="text-[11px] text-indigo-700/80 mt-0.5">
            إجمالي مدى الحياة: {summary.lifetimePaid.toLocaleString('en-US')} {curr}
          </div>
        </div>
      </div>

      {/* Quick Billing Actions */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="client360-add-payment-btn"
          onClick={openAddPayment}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة دفعة جديدة</span>
        </button>
        <button
          type="button"
          data-testid="client360-whatsapp-reminder-btn"
          onClick={() => {
            setReminderText(buildPaymentReminderMessage(client, summary, curr));
            setReminderOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-green-600 hover:bg-green-700 text-white font-bold cursor-pointer"
        >
          <MessageCircle className="w-4 h-4" />
          <span>إرسال تذكير بالسداد (واتساب)</span>
        </button>
        <button
          type="button"
          onClick={() => setReceiptPreview('summary')}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          <span>إصدار فاتورة/كشف اشتراك PDF</span>
        </button>
      </div>

      {summary.shouldNotifyOverdue && (
        <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 flex items-center gap-2 font-bold">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            تجاوز العميل سياسة التأخير ({summary.overdueDays} يوم متأخر — الحد للتنبيه {record.billing.overduePolicy.notifyAfterDays} أيام).
            {summary.shouldAutoLockOverdue && ' تم تفعيل شرط الإيقاف التلقائي بدون حذف البيانات.'}
          </span>
        </div>
      )}

      {/* Payments Ledger */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-white dark:bg-slate-900">
        <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
          <h4 className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
            <Banknote className="w-4 h-4 text-emerald-600" />
            <span>سجل المدفوعات ({(record.billing.payments || []).length})</span>
          </h4>
        </div>
        {(record.billing.payments || []).length === 0 ? (
          <div className="p-6 text-center text-slate-500">
            لا توجد دفعات مسجلة لهذا العميل بعد.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50/70 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="py-2.5 px-3 font-bold">التاريخ</th>
                  <th className="py-2.5 px-3 font-bold">المبلغ</th>
                  <th className="py-2.5 px-3 font-bold">الطريقة</th>
                  <th className="py-2.5 px-3 font-bold">رقم العملية</th>
                  <th className="py-2.5 px-3 font-bold">ملاحظة</th>
                  <th className="py-2.5 px-3 font-bold">إيصال</th>
                  <th className="py-2.5 px-3 font-bold">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(record.billing.payments || []).map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 px-3 font-mono tabular-nums">{p.date}</td>
                    <td className="py-2.5 px-3 font-black text-emerald-700 dark:text-emerald-300 tabular-nums">
                      {p.amount.toLocaleString('en-US')} {curr}
                    </td>
                    <td className="py-2.5 px-3 font-bold">{PAYMENT_METHOD_LABELS[p.method]}</td>
                    <td className="py-2.5 px-3 font-mono">{p.referenceNumber || '—'}</td>
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">{p.note || '—'}</td>
                    <td className="py-2.5 px-3">
                      {p.receiptImageUrl ? (
                        <button
                          type="button"
                          onClick={() => setReceiptImageView(p.receiptImageUrl || null)}
                          className="inline-flex items-center gap-1 text-blue-600 font-bold cursor-pointer hover:underline"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>عرض</span>
                        </button>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setReceiptPreview(p)}
                          title="طباعة إيصال PDF"
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditPayment(p)}
                          title="تعديل"
                          className="p-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePayment(p)}
                          title="حذف (يتطلب إعادة تأكيد)"
                          className="p-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pricing, Discount & Overdue Policy */}
      <div className="grid lg:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3 bg-white dark:bg-slate-900">
          <h4 className="font-black text-slate-900 dark:text-white">سعر الباقة والخصم الخاص</h4>
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="font-bold text-slate-600 dark:text-slate-300">السعر المتفق عليه ({curr})</span>
              <input
                type="number"
                min={0}
                value={agreedPrice}
                onChange={(e) => setAgreedPrice(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-600 dark:text-slate-300">دورة السداد</span>
              <select
                value={billingCycle}
                onChange={(e) => setBillingCycle(e.target.value as 'monthly' | 'yearly' | 'custom')}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2"
              >
                <option value="monthly">شهري</option>
                <option value="yearly">سنوي</option>
                <option value="custom">مخصص</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-600 dark:text-slate-300">تاريخ الاستحقاق القادم</span>
              <input
                type="date"
                value={nextDueDate}
                onChange={(e) => setNextDueDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-600 dark:text-slate-300">نوع الخصم الخاص</span>
              <select
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value as 'percent' | 'fixed')}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2"
              >
                <option value="percent">نسبة مئوية (%)</option>
                <option value="fixed">مبلغ ثابت ({curr})</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-600 dark:text-slate-300">قيمة الخصم</span>
              <input
                type="number"
                min={0}
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-600 dark:text-slate-300">انتهاء الخصم (اختياري)</span>
              <input
                type="date"
                value={discountExpiresAt}
                onChange={(e) => setDiscountExpiresAt(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2"
              />
            </label>
          </div>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3 bg-white dark:bg-slate-900">
          <h4 className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4 text-amber-600" />
            <span>سياسة التأخير (اختيارية)</span>
          </h4>
          <label className="block space-y-1">
            <span className="font-bold text-slate-600 dark:text-slate-300">إشعار تلقائي للعميل عند التأخر (أيام)</span>
            <input
              type="number"
              min={0}
              value={notifyAfterDays}
              onChange={(e) => setNotifyAfterDays(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 tabular-nums"
            />
          </label>
          <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer">
            <span className="font-bold">تفعيل إيقاف تلقائي (قفل بدون حذف بيانات)</span>
            <input
              type="checkbox"
              checked={autoLockEnabled}
              onChange={(e) => setAutoLockEnabled(e.target.checked)}
              className="w-4 h-4 accent-rose-600"
            />
          </label>
          {autoLockEnabled && (
            <label className="block space-y-1">
              <span className="font-bold text-slate-600 dark:text-slate-300">عدد أيام التأخير قبل القفل</span>
              <input
                type="number"
                min={1}
                value={autoLockAfterDays}
                onChange={(e) => setAutoLockAfterDays(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 tabular-nums"
              />
            </label>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSaveTerms()}
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>حفظ إعدادات المالية وسياسة التأخير</span>
          </button>
        </div>
      </div>

      {/* Add / Edit Payment Modal */}
      {paymentModalOpen && (
        <div className="fixed inset-0 z-[120] bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSavePayment}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <h4 className="font-black text-sm">
                {editingPaymentId ? 'تعديل دفعة' : 'إضافة دفعة جديدة'}
              </h4>
              <button type="button" onClick={() => setPaymentModalOpen(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-bold">التاريخ</span>
                <input
                  type="date"
                  required
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">المبلغ ({curr}) *</span>
                <input
                  type="number"
                  required
                  min={0.01}
                  step="any"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 tabular-nums"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="font-bold">طريقة الدفع</span>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2"
              >
                <option value="vodafone_cash">فودافون كاش</option>
                <option value="instapay">إنستاباي</option>
                <option value="bank_transfer">تحويل بنكي</option>
                <option value="cash">نقدي</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="font-bold">رقم العملية / المرجع</span>
              <input
                type="text"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-bold">ملاحظة</span>
              <input
                type="text"
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-bold">صورة إيصال التحويل (اختيارية)</span>
              <input
                type="file"
                accept="image/*"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const compressed = await compressReceiptImage(file);
                  if (compressed) setPayReceipt(compressed);
                }}
                className="w-full text-[11px]"
              />
            </label>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPaymentModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-600 font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer"
              >
                {editingPaymentId ? 'حفظ التعديل' : 'تسجيل الدفعة'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Editable WhatsApp Reminder Modal */}
      {reminderOpen && (
        <div className="fixed inset-0 z-[120] bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
              <h4 className="font-black text-sm">رسالة تذكير بالسداد (واتساب)</h4>
              <button type="button" onClick={() => setReminderOpen(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              rows={6}
              value={reminderText}
              onChange={(e) => setReminderText(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 p-3 text-xs leading-relaxed"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setReminderOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 font-bold cursor-pointer"
              >
                إغلاق
              </button>
              <a
                href={buildPaymentReminderWhatsAppUrl(client.whatsapp || client.phone, reminderText)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-green-600 hover:bg-green-700 text-white font-extrabold"
              >
                <MessageCircle className="w-4 h-4" />
                <span>فتح واتساب وإرسال</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Receipt Image Lightbox */}
      {receiptImageView && (
        <div
          onClick={() => setReceiptImageView(null)}
          className="fixed inset-0 z-[130] bg-slate-950/80 flex items-center justify-center p-4 cursor-pointer"
        >
          <img
            src={receiptImageView}
            alt="إيصال التحويل"
            className="max-w-full max-h-[85vh] rounded-xl shadow-2xl border border-white/20"
          />
        </div>
      )}

      {/* Printable PDF Receipt / Invoice Modal */}
      {receiptPreview && (
        <div className="fixed inset-0 z-[130] bg-slate-950/70 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white text-slate-900 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-lg font-black">منصة المخزن الشامل</h3>
                <p className="text-[11px] text-slate-500">
                  {receiptPreview === 'summary' ? 'فاتورة / كشف حساب اشتراك' : 'إيصال استلام دفعة'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReceiptPreview(null)}
                className="p-1 rounded-lg hover:bg-slate-100 cursor-pointer print:hidden"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div><strong>العميل:</strong> {client.storeName}</div>
              <div><strong>المسؤول:</strong> {client.contactName}</div>
              <div><strong>الباقة:</strong> {client.planName}</div>
              <div><strong>تاريخ الإصدار:</strong> {new Date(trustedNowMs).toISOString().slice(0, 10)}</div>
            </div>
            {receiptPreview === 'summary' ? (
              <div className="rounded-xl border border-slate-200 p-4 space-y-2 text-xs">
                <div className="flex justify-between"><span>إجمالي الاشتراك:</span><strong className="tabular-nums">{summary.netSubscriptionTotal} {curr}</strong></div>
                <div className="flex justify-between"><span>إجمالي المدفوع:</span><strong className="text-emerald-700 tabular-nums">{summary.totalPaid} {curr}</strong></div>
                <div className="flex justify-between border-t border-slate-200 pt-2"><span>المتبقي:</span><strong className="text-rose-700 tabular-nums">{summary.remainingDue} {curr}</strong></div>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 p-4 space-y-2 text-xs">
                <div className="flex justify-between"><span>تاريخ الدفعة:</span><strong className="font-mono">{receiptPreview.date}</strong></div>
                <div className="flex justify-between"><span>المبلغ المستلم:</span><strong className="text-emerald-700 tabular-nums">{receiptPreview.amount} {curr}</strong></div>
                <div className="flex justify-between"><span>طريقة الدفع:</span><strong>{PAYMENT_METHOD_LABELS[receiptPreview.method]}</strong></div>
                <div className="flex justify-between"><span>رقم العملية:</span><strong className="font-mono">{receiptPreview.referenceNumber || '—'}</strong></div>
                {receiptPreview.note && <div><span>ملاحظة:</span> {receiptPreview.note}</div>}
              </div>
            )}
            <div className="flex items-center justify-end gap-2 pt-2 print:hidden">
              <button
                type="button"
                onClick={() => setReceiptPreview(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 font-bold cursor-pointer"
              >
                إغلاق
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white font-bold cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة / حفظ PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
