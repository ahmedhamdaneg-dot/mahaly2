import React from 'react';
import { BellRing, ExternalLink, MessageCircle, X } from 'lucide-react';
import {
  buildOwnerRequestAlertWhatsAppText,
  formatNewRequestToastText,
  MinimalSubscriptionRequest,
} from '../utils/ownerRequestAlerts';
import { buildWhatsAppHref } from '../utils/whatsapp';
import { useI18n } from '../i18n/I18nContext';
import { formatNumber } from '../utils/formatters';

export interface OwnerNewRequestToastProps {
  requests: MinimalSubscriptionRequest[];
  onOpenRequest: (request: MinimalSubscriptionRequest) => void;
  onDismiss: (requestId: string) => void;
  onDismissAll: () => void;
}

export const OwnerNewRequestToast: React.FC<OwnerNewRequestToastProps> = ({
  requests,
  onOpenRequest,
  onDismiss,
  onDismissAll,
}) => {
  const { t, dir } = useI18n();
  if (!requests || requests.length === 0) return null;

  const visible = requests.slice(0, 3);
  const extraCount = Math.max(0, requests.length - visible.length);

  return (
    <div
      dir={dir}
      data-testid="owner-new-request-toast-stack"
      className="fixed top-3 left-1/2 -translate-x-1/2 z-[120] w-[calc(100%-1.5rem)] max-w-xl flex flex-col gap-2 pointer-events-none"
      role="alert"
      aria-live="assertive"
    >
      {visible.map((req) => {
        const phone = req.whatsapp || req.phone || '';
        const waHref = buildWhatsAppHref(
          phone,
          buildOwnerRequestAlertWhatsAppText(req)
        );
        return (
          <div
            key={req.id}
            data-testid="owner-new-request-toast"
            className="pointer-events-auto rounded-2xl border border-rose-300 dark:border-rose-700 bg-white dark:bg-slate-900 shadow-2xl px-4 py-3 text-slate-900 dark:text-slate-100 flex flex-col sm:flex-row sm:items-center gap-3"
          >
            <div className="flex items-start gap-2.5 flex-1 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
                <BellRing className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-black text-rose-600 dark:text-rose-400">
                  {t('ownerReqToast.newRequestTitle')}
                  {req.requestNumber ? ` · ${req.requestNumber}` : ''}
                </div>
                <div className="text-xs sm:text-sm font-extrabold leading-snug break-words">
                  {formatNewRequestToastText(req)}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0 justify-end">
              <button
                type="button"
                onClick={() => onOpenRequest(req)}
                data-testid="owner-toast-open-request-btn"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold cursor-pointer transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{t('ownerReqToast.openRequest')}</span>
              </button>

              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="owner-toast-whatsapp-btn"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>{t('ownerReqToast.whatsappContact')}</span>
              </a>

              <button
                type="button"
                onClick={() => onDismiss(req.id)}
                title={t('ownerReqToast.closeAria')}
                aria-label={t('ownerReqToast.closeAria')}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        );
      })}

      {extraCount > 0 && (
        <div className="pointer-events-auto self-center flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900/90 text-white text-[11px] font-bold shadow-lg">
          <span>{t('ownerReqToast.extraCount', { count: formatNumber(extraCount) })}</span>
          <button
            type="button"
            onClick={onDismissAll}
            className="underline hover:text-rose-200 cursor-pointer"
          >
            {t('ownerReqToast.clearAll')}
          </button>
        </div>
      )}
    </div>
  );
};
