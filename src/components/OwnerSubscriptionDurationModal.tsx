import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Clock,
  History,
  RotateCcw,
  Save,
  ShieldCheck,
  X,
} from 'lucide-react';
import { SaaSClientRecord, SubscriptionHistoryEntry } from '../types/marketing';
import { LicensePlan } from '../types/platform';
import {
  applySubscriptionDurationChange,
  computeRemainingDaysFromServer,
  DurationUpdateInput,
  undoLastSubscriptionChange,
} from '../utils/phase33OwnerHelpers';
import { PLAN_LABELS_AR } from '../utils/platformControl';
import { formatDateTimeArabic, formatNumber } from '../utils/formatters';

interface OwnerSubscriptionDurationModalProps {
  client: SaaSClientRecord;
  trustedNowMs: number;
  actorName: string;
  onSaveClient: (
    updatedClient: SaaSClientRecord,
    auditAction: string,
    auditDetails: string
  ) => Promise<void>;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
  onClose: () => void;
}

const ACTION_LABELS: Record<SubscriptionHistoryEntry['action'], string> = {
  extend: 'تمديد مدة',
  reduce: 'تقليل مدة',
  manual_date: 'تعديل تاريخ الانتهاء',
  plan_change: 'تحويل الباقة',
  grace_change: 'تغيير فترة السماح',
  approval_start: 'بدء العداد من الاعتماد',
  undo: 'تراجع عن تعديل',
};

export const OwnerSubscriptionDurationModal: React.FC<OwnerSubscriptionDurationModalProps> = ({
  client,
  trustedNowMs,
  actorName,
  onSaveClient,
  onNotify,
  onClose,
}) => {
  const [customDays, setCustomDays] = useState<string>('30');
  const [reduceDays, setReduceDays] = useState<string>('7');
  const [manualEndDate, setManualEndDate] = useState<string>(client.endDate || '');
  const [selectedPlan, setSelectedPlan] = useState<LicensePlan>(client.licensePlan || 'trial');
  const [graceDays, setGraceDays] = useState<number>(
    typeof client.graceDays === 'number' ? client.graceDays : 7
  );
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<{
    input: DurationUpdateInput;
    previewEndDate: string;
  } | null>(null);

  const remainingDays = useMemo(
    () => computeRemainingDaysFromServer(client.endDate, client.licensePlan, trustedNowMs),
    [client.endDate, client.licensePlan, trustedNowMs]
  );

  const history = client.subscriptionHistory || [];

  const executeChange = async (input: DurationUpdateInput, forceSkipConfirm = false) => {
    const res = applySubscriptionDurationChange(client, input);
    if (!res.ok || !res.updatedClient) {
      onNotify(res.error || 'تعذر تحديث المدة.', 'error');
      return;
    }

    if (res.locksSubscriptionNow && !forceSkipConfirm) {
      setPendingConfirm({
        input,
        previewEndDate: res.updatedClient.endDate,
      });
      return;
    }

    setBusy(true);
    try {
      await onSaveClient(
        res.updatedClient,
        'client_subscription_updated',
        res.auditSummary || `تحديث مدة اشتراك ${client.storeName}`
      );
      setReason('');
      setPendingConfirm(null);
      setManualEndDate(res.updatedClient.endDate);
      setSelectedPlan(res.updatedClient.licensePlan);
      setGraceDays(res.updatedClient.graceDays ?? 7);
      onNotify('تم تحديث مدة الاشتراك وسرى التغيير فوراً على حساب العميل.', 'success');
    } catch (err) {
      if (err instanceof Error && err.message) {
        onNotify(err.message, 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleUndo = async (entryId: string) => {
    const res = undoLastSubscriptionChange(client, entryId, actorName, trustedNowMs);
    if (!res.ok || !res.updatedClient) {
      onNotify(res.error || 'تعذر التراجع عن هذا التعديل.', 'error');
      return;
    }
    setBusy(true);
    try {
      await onSaveClient(
        res.updatedClient,
        'client_subscription_undo',
        res.auditSummary || `تراجع عن تعديل اشتراك ${client.storeName}`
      );
      setManualEndDate(res.updatedClient.endDate);
      setSelectedPlan(res.updatedClient.licensePlan);
      setGraceDays(res.updatedClient.graceDays ?? 7);
      onNotify('تم التراجع بنجاح وإرجاع القيم السابقة للعميل.', 'info');
    } catch (err) {
      if (err instanceof Error && err.message) {
        onNotify(err.message, 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label={`تعديل مدة اشتراك ${client.storeName}`}
      className="fixed inset-0 z-[105] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[92vh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Calendar className="w-4 h-4 text-blue-600" />
              <span className="truncate">إدارة مدة الاشتراك: {client.storeName}</span>
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>يتم الحساب والتحقق بوقت السيرفر الموثوق ويسري التغيير فوراً دون فقد بيانات.</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {/* Current Status Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3">
              <div className="text-[11px] text-slate-500">تاريخ البداية</div>
              <div className="font-mono font-black text-slate-900 dark:text-white mt-0.5 tabular-nums">
                {client.startDate}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3">
              <div className="text-[11px] text-slate-500">تاريخ الانتهاء</div>
              <div className="font-mono font-black text-slate-900 dark:text-white mt-0.5 tabular-nums">
                {client.licensePlan === 'lifetime' ? 'دائم' : client.endDate}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3">
              <div className="text-[11px] text-slate-500">الأيام المتبقية</div>
              <div
                className={`font-black text-sm mt-0.5 tabular-nums ${
                  remainingDays === null
                    ? 'text-emerald-600'
                    : remainingDays < 0
                      ? 'text-rose-600'
                      : remainingDays <= 7
                        ? 'text-amber-600'
                        : 'text-emerald-600'
                }`}
              >
                {remainingDays === null
                  ? 'غير محدود'
                  : remainingDays < 0
                    ? `منتهي منذ ${formatNumber(Math.abs(remainingDays))} يوم`
                    : `${formatNumber(remainingDays)} يوم`}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3">
              <div className="text-[11px] text-slate-500">الباقة / السماح</div>
              <div className="font-black text-slate-900 dark:text-white mt-0.5">
                {PLAN_LABELS_AR[client.licensePlan]} · {client.graceDays ?? 7} يوم سماح
              </div>
            </div>
          </div>

          {/* Optional Reason Field */}
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
              السبب / ملاحظة التعديل (اختياري — يُسجل في سجل المالك وسجل العميل)
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="مثال: تجديد شهري مدفوع بتحويل بنكي / تعويض فترة صيانة..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Past-date lock explicit confirmation */}
          {pendingConfirm && (
            <div className="rounded-xl border-2 border-rose-400 bg-rose-50 dark:bg-rose-950/40 p-4 space-y-3">
              <div className="flex items-start gap-2.5 text-rose-900 dark:text-rose-200">
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-rose-600" />
                <div>
                  <div className="font-black text-sm">
                    تأكيد صريح: تقليل المدة لتاريخ سابق ({pendingConfirm.previewEndDate})
                  </div>
                  <p className="text-xs mt-1 leading-relaxed">
                    هذا التعديل سيجعل اشتراك العميل <strong>منتهياً فوراً</strong> ويُطبّق قفل الاشتراك المعتاد على حسابه <strong>دون حذف أي بيانات</strong>. هل أنت متأكد من المتابعة؟
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  data-testid="confirm-past-date-lock-btn"
                  onClick={() => void executeChange(pendingConfirm.input, true)}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold cursor-pointer"
                >
                  نعم، تأكيد وتطبيق قفل الاشتراك
                </button>
                <button
                  type="button"
                  onClick={() => setPendingConfirm(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-bold cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </div>
          )}

          {/* Extend Quick Actions */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-3">
            <h4 className="font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-emerald-600" />
              <span>تمديد الاشتراك بسرعة</span>
            </h4>
            <div className="flex flex-wrap gap-2">
              {[7, 30, 90, 365].map((days) => (
                <button
                  key={days}
                  type="button"
                  disabled={busy}
                  data-testid={`extend-days-btn-${days}`}
                  onClick={() =>
                    void executeChange({
                      mode: 'extend_days',
                      daysDelta: days,
                      reason,
                      actor: actorName,
                      trustedNowMs,
                    })
                  }
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-extrabold cursor-pointer tabular-nums"
                >
                  +{days} يوم
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                type="number"
                min={1}
                max={3650}
                value={customDays}
                onChange={(e) => setCustomDays(e.target.value)}
                className="w-28 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 tabular-nums"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void executeChange({
                    mode: 'extend_days',
                    daysDelta: Number(customDays),
                    reason,
                    actor: actorName,
                    trustedNowMs,
                  })
                }
                className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-800 font-bold cursor-pointer"
              >
                إضافة أيام يدوياً
              </button>

              <span className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-1 hidden sm:block" />

              <input
                type="number"
                min={1}
                max={3650}
                value={reduceDays}
                onChange={(e) => setReduceDays(e.target.value)}
                className="w-24 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 tabular-nums"
              />
              <button
                type="button"
                disabled={busy}
                data-testid="reduce-days-btn"
                onClick={() =>
                  void executeChange({
                    mode: 'reduce_days',
                    daysDelta: Number(reduceDays),
                    reason,
                    actor: actorName,
                    trustedNowMs,
                  })
                }
                className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-200 dark:border-rose-800 font-bold cursor-pointer"
              >
                تقليل أيام
              </button>
            </div>
          </div>

          {/* Specific End Date + Plan + Grace Days */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-2">
              <label className="block font-bold text-slate-800 dark:text-slate-200">
                تحديد تاريخ انتهاء محدد
              </label>
              <input
                type="date"
                value={manualEndDate}
                onChange={(e) => setManualEndDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 font-mono"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void executeChange({
                    mode: 'set_end_date',
                    targetEndDate: manualEndDate,
                    reason,
                    actor: actorName,
                    trustedNowMs,
                  })
                }
                className="w-full py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>حفظ التاريخ</span>
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-2">
              <label className="block font-bold text-slate-800 dark:text-slate-200">
                تحويل الباقة
              </label>
              <select
                value={selectedPlan}
                onChange={(e) => setSelectedPlan(e.target.value as LicensePlan)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 font-bold"
              >
                <option value="trial">تجريبي</option>
                <option value="monthly">شهري</option>
                <option value="yearly">سنوي</option>
                <option value="lifetime">دائم</option>
              </select>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void executeChange({
                    mode: 'change_plan',
                    targetPlan: selectedPlan,
                    reason,
                    actor: actorName,
                    trustedNowMs,
                  })
                }
                className="w-full py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer"
              >
                تطبيق الباقة
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-2">
              <label className="block font-bold text-slate-800 dark:text-slate-200">
                فترة السماح (أيام)
              </label>
              <input
                type="number"
                min={0}
                max={90}
                value={graceDays}
                onChange={(e) => setGraceDays(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 tabular-nums"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void executeChange({
                    mode: 'set_grace_days',
                    graceDays,
                    reason,
                    actor: actorName,
                    trustedNowMs,
                  })
                }
                className="w-full py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 text-white font-bold cursor-pointer"
              >
                حفظ السماح
              </button>
            </div>
          </div>

          {/* History & Undo */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
              <History className="w-4 h-4 text-blue-600" />
              <span>سجل تعديلات مدة الاشتراك ({history.length})</span>
            </div>
            {history.length === 0 ? (
              <div className="p-5 text-center text-slate-500">
                لم يتم تسجيل تعديلات يدوية على المدة لهذا العميل بعد.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
                {history.map((h, idx) => (
                  <div
                    key={h.id}
                    className={`p-3 flex flex-wrap items-center justify-between gap-2 ${
                      h.undone ? 'opacity-55 line-through' : ''
                    }`}
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="font-bold text-slate-900 dark:text-white flex flex-wrap items-center gap-1.5">
                        <span>{ACTION_LABELS[h.action]}</span>
                        <span className="text-[11px] font-mono text-slate-500">
                          {h.previousEndDate} ← {h.newEndDate}
                        </span>
                        {h.previousPlan !== h.newPlan && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300">
                            {PLAN_LABELS_AR[h.previousPlan]} ← {PLAN_LABELS_AR[h.newPlan]}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {h.actor} · {formatDateTimeArabic(h.date)}
                        {h.reason ? ` · ${h.reason}` : ''}
                      </div>
                    </div>
                    {idx === 0 && !h.undone && h.action !== 'undo' && (
                      <button
                        type="button"
                        disabled={busy}
                        data-testid="undo-last-duration-btn"
                        onClick={() => void handleUndo(h.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold text-[11px] cursor-pointer shrink-0"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>تراجع</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
