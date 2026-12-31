import React, { useState } from 'react';
import { CheckCircle2, Lock, LogOut, ScrollText, ShieldCheck } from 'lucide-react';
import { LegalDocumentRecord } from '../types/legal';
import { LegalDraftBanner } from './LegalDraftBanner';
import { useI18n } from '../i18n/I18nContext';

export interface LegalConsentModalProps {
  open: boolean;
  privacyDoc: LegalDocumentRecord;
  termsDoc: LegalDocumentRecord;
  userName: string;
  isReacceptance?: boolean;
  onAccept: () => Promise<void>;
  onLogout: () => void;
}

export const LegalConsentModal: React.FC<LegalConsentModalProps> = ({
  open,
  privacyDoc,
  termsDoc,
  userName,
  isReacceptance = false,
  onAccept,
  onLogout,
}) => {
  const { t, dir } = useI18n();
  const [activeDoc, setActiveDoc] = useState<'terms' | 'privacy'>('terms');
  const [checked, setChecked] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const shownDoc = activeDoc === 'privacy' ? privacyDoc : termsDoc;

  const handleConfirm = async () => {
    if (!checked || submitting) return;
    setSubmitting(true);
    try {
      await onAccept();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      dir={dir}
      role="dialog"
      aria-modal="true"
      aria-label={t('legalConsent.ariaLabel')}
      data-testid="legal-consent-modal"
      className="fixed inset-0 z-[100] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
    >
      <div className="w-full max-w-3xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </span>
              <div>
                <h2 className="font-extrabold text-base sm:text-lg text-slate-900 dark:text-white">
                  {isReacceptance ? t('legalConsent.reacceptTitle') : t('legalConsent.title')}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {t('legalConsent.subtitle', { name: userName })}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          <LegalDraftBanner compact text={shownDoc.draftBanner} />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
              <button
                type="button"
                onClick={() => setActiveDoc('terms')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
                  activeDoc === 'terms'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <ScrollText className="w-3.5 h-3.5" />
                <span>{t('legalConsent.termsTab', { ver: termsDoc.currentVersion })}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveDoc('privacy')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
                  activeDoc === 'privacy'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{t('legalConsent.privacyTab', { ver: privacyDoc.currentVersion })}</span>
              </button>
            </div>
            <span dir="ltr" className="text-[11px] font-mono text-slate-500">
              {shownDoc.updatedAt.slice(0, 10)}
            </span>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/60 p-4 max-h-72 overflow-y-auto text-xs sm:text-[13px] leading-7 text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
            {shownDoc.content}
          </div>

          <label className="flex items-start gap-2.5 p-3.5 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/60 dark:bg-blue-950/30 cursor-pointer">
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
              data-testid="legal-consent-checkbox"
              className="w-4 h-4 mt-1 rounded text-blue-600 shrink-0"
            />
            <span className="text-xs font-bold text-slate-800 dark:text-slate-100 leading-6">
              {t('legalConsent.agreePrefix')}{' '}
              <strong>{t('legalConsent.termsStrong', { ver: termsDoc.currentVersion })}</strong>{' '}
              {t('legalConsent.andWord')}{' '}
              <strong>{t('legalConsent.privacyStrong', { ver: privacyDoc.currentVersion })}</strong>
              {t('legalConsent.agreeSuffix')}
            </span>
          </label>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t('legalConsent.logout')}</span>
          </button>

          <button
            type="button"
            disabled={!checked || submitting}
            onClick={() => void handleConfirm()}
            data-testid="legal-consent-submit"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-extrabold cursor-pointer transition"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{submitting ? t('legalConsent.submitting') : t('legalConsent.acceptBtn')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
