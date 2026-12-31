import React, { useState } from 'react';
import {
  Ban,
  CheckCircle2,
  MessageCircle,
  ShieldCheck,
  Undo2,
  X,
} from 'lucide-react';
import {
  ApprovalStartMode,
  ClientApprovalStatus,
  SaaSClientRecord,
} from '../types/marketing';
import { buildApprovalWhatsAppUrl } from '../utils/phase33OwnerHelpers';

interface OwnerApprovalModalProps {
  targets: SaaSClientRecord[];
  action: ClientApprovalStatus; // 'approved' | 'pending' (revoke) | 'blocked'
  brandName: string;
  onConfirm: (options: {
    startMode: ApprovalStartMode;
    reason: string;
  }) => Promise<void>;
  onClose: () => void;
}

export const OwnerApprovalModal: React.FC<OwnerApprovalModalProps> = ({
  targets,
  action,
  brandName,
  onConfirm,
  onClose,
}) => {
  const [startMode, setStartMode] = useState<ApprovalStartMode>('from_approval');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [approvedClients, setApprovedClients] = useState<SaaSClientRecord[] | null>(
    null
  );

  const isBulk = targets.length > 1;
  const title =
    action === 'approved'
      ? isBulk
        ? `اعتماد ${targets.length} عملاء دفعة واحدة`
        : `اعتماد العميل: ${targets[0]?.storeName || ''}`
      : action === 'blocked'
        ? isBulk
          ? `حظر ${targets.length} عملاء`
          : `حظر العميل: ${targets[0]?.storeName || ''}`
        : `إلغاء اعتماد: ${targets[0]?.storeName || ''}`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    setBusy(true);
    try {
      await onConfirm({ startMode, reason });
      if (action === 'approved') {
        setApprovedClients(targets);
      } else {
        onClose();
      }
    } catch (err) {
      setSubmitError(
        err instanceof Error && err.message
          ? err.message
          : 'تعذر حفظ تعديل العميل في Firestore بسبب الصلاحيات. تأكد من نشر أحدث قواعد firestore.rules في مشروع mahaly-77a84.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[107] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-5 space-y-4 text-xs"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                action === 'approved'
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : action === 'blocked'
                    ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                    : 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
              }`}
            >
              {action === 'approved' ? (
                <ShieldCheck className="w-5 h-5" />
              ) : action === 'blocked' ? (
                <Ban className="w-5 h-5" />
              ) : (
                <Undo2 className="w-5 h-5" />
              )}
            </div>
            <div>
              <h3 className="font-black text-sm text-slate-900 dark:text-white">
                {approvedClients ? 'تم الاعتماد بنجاح!' : title}
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {approvedClients
                  ? 'يمكنك الآن إرسال رسالة واتساب جاهزة للعميل تحتوي على رابطه الخاص.'
                  : action === 'approved'
                    ? 'بعد الاعتماد سيتمكن العميل من تسجيل الدخول واستخدام تطبيقه فوراً.'
                    : action === 'blocked'
                      ? 'سيتم منع العميل وجميع موظفيه من الدخول فوراً دون حذف أي بيانات.'
                      : 'سيعود العميل إلى حالة "بانتظار الاعتماد" ولن يتمكن من الدخول.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {approvedClients ? (
          <div className="space-y-3">
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-3 space-y-2">
              {approvedClients.map((cli) => (
                <div
                  key={cli.id}
                  className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 rounded-lg p-2.5 border border-emerald-100 dark:border-emerald-900"
                >
                  <div className="font-bold text-slate-900 dark:text-white">
                    {cli.storeName}
                  </div>
                  <a
                    href={buildApprovalWhatsAppUrl(cli, brandName)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>إرسال رسالة واتساب</span>
                  </a>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 rounded-xl bg-slate-900 text-white font-extrabold cursor-pointer"
            >
              إغلاق
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
            {action === 'approved' && (
              <div className="space-y-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 p-3">
                <div className="font-bold text-slate-800 dark:text-slate-200">
                  متى يبدأ عدّاد الاشتراك؟
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="startMode"
                    checked={startMode === 'from_approval'}
                    onChange={() => setStartMode('from_approval')}
                    className="accent-emerald-600"
                  />
                  <span>من لحظة الاعتماد الآن (موصى به)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="startMode"
                    checked={startMode === 'from_creation'}
                    onChange={() => setStartMode('from_creation')}
                    className="accent-emerald-600"
                  />
                  <span>من تاريخ الإنشاء الأصلي للعميل</span>
                </label>
              </div>
            )}

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                {action === 'blocked' ? 'سبب الحظر (يظهر للعميل عند محاولة الدخول)' : 'ملاحظة (اختيارية)'}
              </label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={
                  action === 'blocked'
                    ? 'مثال: عدم سداد الفاتورة المستحقة...'
                    : 'ملاحظة داخلية تُسجل في سجل المالك...'
                }
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
              />
            </div>

            {submitError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-[11px] font-bold text-rose-700 dark:text-rose-200 leading-relaxed"
              >
                {submitError}
              </div>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={busy}
                data-testid="confirm-approval-modal-btn"
                className={`flex-1 py-2.5 rounded-xl text-white font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  action === 'approved'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : action === 'blocked'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : 'bg-amber-600 hover:bg-amber-700'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {busy
                    ? 'جاري التنفيذ...'
                    : action === 'approved'
                      ? 'تأكيد الاعتماد'
                      : action === 'blocked'
                        ? 'تأكيد الحظر'
                        : 'تأكيد إلغاء الاعتماد'}
                </span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 font-bold cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
