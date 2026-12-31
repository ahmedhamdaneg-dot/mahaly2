import React, { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, MessageCircle, X } from 'lucide-react';
import { buildWhatsAppHref } from '../utils/whatsapp';
import { useI18n } from '../i18n/I18nContext';

interface WhatsAppSendModalProps {
  open: boolean;
  title: string;
  initialPhone?: string;
  initialMessage: string;
  onClose: () => void;
  onNotify?: (msg: string, type?: 'success' | 'error') => void;
}

export const WhatsAppSendModal: React.FC<WhatsAppSendModalProps> = ({
  open,
  title,
  initialPhone = '',
  initialMessage,
  onClose,
  onNotify,
}) => {
  const { t, dir } = useI18n();
  const [phone, setPhone] = useState(initialPhone);
  const [message, setMessage] = useState(initialMessage);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      setPhone(initialPhone || '');
      setMessage(initialMessage || '');
      setCopied(false);
    }
  }, [open, initialPhone, initialMessage]);

  if (!open) return null;

  const href = buildWhatsAppHref(phone, message);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      onNotify?.(t('whatsapp.copiedSuccess'), 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify?.(t('whatsapp.copyError'), 'error');
    }
  };

  return (
    <div
      dir={dir}
      className="fixed inset-0 z-[70] bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-emerald-200 dark:border-slate-700 shadow-2xl w-full max-w-lg overflow-hidden">
        <div className="px-5 py-3.5 bg-emerald-50 dark:bg-emerald-950/40 border-b border-emerald-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2 font-black text-sm text-emerald-900 dark:text-emerald-300">
            <MessageCircle className="w-5 h-5 text-emerald-600" />
            <span>{title}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-white/70"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1 text-start">
              {t('whatsapp.phoneLabel')}
            </label>
            <input
              type="tel"
              dir="ltr"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder={t('whatsapp.phonePlaceholder')}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 dark:bg-slate-800 font-mono text-sm"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1 text-start">
              {t('whatsapp.messageLabel')}
            </label>
            <textarea
              rows={7}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 dark:bg-slate-800 text-xs leading-relaxed text-start"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold hover:bg-slate-50"
            >
              {copied ? (
                <Check className="w-4 h-4 text-emerald-600" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
              <span>{copied ? t('whatsapp.copiedBtn') : t('whatsapp.copyBtn')}</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold"
              >
                {t('common.close')}
              </button>
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="whatsapp-send-link"
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 text-white font-bold hover:bg-emerald-700 shadow-sm"
              >
                <ExternalLink className="w-4 h-4" />
                <span>{t('whatsapp.openAndSend')}</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
