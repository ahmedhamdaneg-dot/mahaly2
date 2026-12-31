import React from 'react';
import { Calendar, CheckCircle2, CreditCard, Crown, Sparkles, X } from 'lucide-react';
import {
  PAYMENT_METHOD_LABELS,
  PERK_CATALOG,
  TenantPerksProjection,
} from '../types/client360';

interface ClientSubscriptionPaymentsModalProps {
  open: boolean;
  onClose: () => void;
  perks: TenantPerksProjection | null;
  fallbackPlanName: string;
  fallbackEndDate: string;
  daysRemaining: number | null;
  isLoading?: boolean;
  isLifetime?: boolean;
}

/**
 * Safe, read-only subscription & paid-receipts modal for clients.
 * Strictly displays ONLY plan name, remaining days, active perks with expiry dates,
 * and already-paid payments. Never displays tier, private notes, overdue balance, or cost.
 */
export const ClientSubscriptionPaymentsModal: React.FC<
  ClientSubscriptionPaymentsModalProps
> = ({
  open,
  onClose,
  perks,
  fallbackPlanName,
  fallbackEndDate,
  daysRemaining,
  isLoading = false,
  isLifetime = false,
}) => {
  if (!open) return null;

  const planName = isLoading
    ? 'جاري التحقق'
    : fallbackPlanName || perks?.planName || 'جاري التحقق';
  const endDate = isLoading
    ? 'جاري التحقق'
    : isLifetime
      ? 'غير محدود'
      : fallbackEndDate || perks?.endDate || '—';
  const activePerks = (perks?.activePerkKeys || [])
    .map((key) => {
      const meta = PERK_CATALOG.find((item) => item.key === key);
      return meta
        ? {
            key,
            label: meta.label,
            endDate: perks?.perkEndDates?.[key] || '',
          }
        : null;
    })
    .filter((item): item is { key: NonNullable<typeof item>['key']; label: string; endDate: string } =>
      Boolean(item)
    );
  const paidPayments = [...(perks?.paidPayments || [])].sort((a, b) =>
    b.date.localeCompare(a.date)
  );
  const totalPaid = paidPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[120] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden max-h-[88vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 bg-gradient-to-l from-emerald-600 to-teal-600 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <CreditCard className="w-5 h-5" />
            <div>
              <h3 className="text-sm font-black">اشتراكي ومدفوعاتي</h3>
              <p className="text-[11px] text-emerald-50 font-medium">
                ملخص الباقة الحالية وسجل الدفعات المسددة
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Plan summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                الباقة الحالية
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-sm font-black text-slate-900 dark:text-white">
                {perks?.showVipBadge && (
                  <Crown className="w-4 h-4 text-amber-500 shrink-0" />
                )}
                <span>{planName}</span>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                <span>تاريخ الانتهاء</span>
              </div>
              <div className="mt-1 text-sm font-black text-slate-900 dark:text-white tabular-nums">
                {endDate}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
              <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                الأيام المتبقية
              </div>
              <div className="mt-1 text-sm font-black text-emerald-900 dark:text-emerald-200 tabular-nums">
                {isLoading
                  ? 'جاري التحقق'
                  : isLifetime
                    ? 'غير محدود'
                    : daysRemaining === null
                      ? 'جاري التحقق'
                      : daysRemaining > 0
                        ? `${daysRemaining} يوم`
                        : 'منتهي'}
              </div>
            </div>
          </div>

          {/* Active perks */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-black text-slate-800 dark:text-slate-100">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>المزايا المفعّلة لحسابك ({activePerks.length})</span>
            </div>
            {activePerks.length === 0 ? (
              <div className="text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 border border-dashed border-slate-200 dark:border-slate-700 rounded-xl p-3">
                لا توجد مزايا إضافية مفعّلة خارج الباقة الأساسية حالياً.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {activePerks.map((perk) => (
                  <div
                    key={perk.key}
                    className="flex items-start justify-between gap-2 p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/70"
                  >
                    <div className="flex items-start gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                      <span>{perk.label}</span>
                    </div>
                    {perk.endDate && (
                      <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 tabular-nums shrink-0">
                        حتى {perk.endDate}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Paid payments only */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-black text-slate-800 dark:text-slate-100">
              <span>سجل الدفعات المسددة ({paidPayments.length})</span>
              {totalPaid > 0 && (
                <span className="text-emerald-700 dark:text-emerald-300 tabular-nums">
                  الإجمالي: {totalPaid.toLocaleString('en-US')} ج.م
                </span>
              )}
            </div>
            {paidPayments.length === 0 ? (
              <div className="text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 border border-dashed border-slate-200 dark:border-slate-700 rounded-xl p-3">
                لم يتم تسجيل دفعات بعد.
              </div>
            ) : (
              <div className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    <tr>
                      <th className="py-2 px-3 text-right font-bold">التاريخ</th>
                      <th className="py-2 px-3 text-right font-bold">المبلغ</th>
                      <th className="py-2 px-3 text-right font-bold">الطريقة</th>
                      <th className="py-2 px-3 text-right font-bold">رقم العملية</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {paidPayments.map((payment) => (
                      <tr key={payment.id} className="text-slate-700 dark:text-slate-200">
                        <td className="py-2 px-3 tabular-nums">{payment.date}</td>
                        <td className="py-2 px-3 font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                          {Number(payment.amount || 0).toLocaleString('en-US')} ج.م
                        </td>
                        <td className="py-2 px-3">
                          {PAYMENT_METHOD_LABELS[payment.method] || payment.method}
                        </td>
                        <td className="py-2 px-3 font-mono text-[11px] text-slate-500">
                          {payment.referenceNumber || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex justify-end bg-slate-50 dark:bg-slate-900">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};
