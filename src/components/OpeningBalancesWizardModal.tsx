import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, PackagePlus, Sparkles, Vault, X } from 'lucide-react';
import { NavTab } from '../types/store';
import { useI18n } from '../i18n';

interface OpeningBalancesWizardModalProps {
  open: boolean;
  storeName: string;
  onApplyTreasuryOpening: (amount: number) => void;
  onNavigate: (tab: NavTab) => void;
  onClose: () => void;
}

export const OpeningBalancesWizardModal: React.FC<OpeningBalancesWizardModalProps> = ({
  open,
  storeName,
  onApplyTreasuryOpening,
  onNavigate,
  onClose,
}) => {
  const { t, dir } = useI18n();
  const [openingCash, setOpeningCash] = useState('0');
  const [savedCash, setSavedCash] = useState(false);

  if (!open) return null;

  const handleSaveCash = () => {
    const val = Math.max(0, Number(openingCash) || 0);
    onApplyTreasuryOpening(val);
    setSavedCash(true);
  };

  const ForwardIcon = dir === 'rtl' ? ArrowLeft : ArrowRight;

  return (
    <div
      dir={dir}
      role="dialog"
      aria-modal="true"
      aria-label={t('openingBalances.ariaLabel')}
      className="fixed inset-0 z-[105] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 flex items-center justify-center shrink-0">
              <Sparkles className="w-6 h-6 text-emerald-600" />
            </div>
            <div>
              <h2 className="text-base font-black text-slate-900 dark:text-white">
                {t('openingBalances.welcomeTitle', { storeName })}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {t('openingBalances.welcomeSubtitle')}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="cursor-pointer text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-2.5 bg-slate-50 dark:bg-slate-800/40">
            <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900 dark:text-white">
              <Vault className="w-4 h-4 text-blue-600" />
              <span>{t('openingBalances.step1Title')}</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                value={openingCash}
                onChange={(e) => setOpeningCash(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
              />
              <button
                type="button"
                onClick={handleSaveCash}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
              >
                {savedCash ? t('openingBalances.savedBtn') : t('openingBalances.saveBtn')}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigate('inventory');
              }}
              className="rounded-xl border border-slate-200 dark:border-slate-700 hover:border-blue-400 p-3.5 text-start flex items-center justify-between gap-2 cursor-pointer"
            >
              <div>
                <div className="text-xs font-extrabold text-slate-900 dark:text-white">{t('openingBalances.step2Title')}</div>
                <div className="text-[10px] text-slate-500">{t('openingBalances.step2Subtitle')}</div>
              </div>
              <PackagePlus className="w-4 h-4 text-emerald-600 shrink-0" />
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigate('customers');
              }}
              className="rounded-xl border border-slate-200 dark:border-slate-700 hover:border-blue-400 p-3.5 text-start flex items-center justify-between gap-2 cursor-pointer"
            >
              <div>
                <div className="text-xs font-extrabold text-slate-900 dark:text-white">{t('openingBalances.step3Title')}</div>
                <div className="text-[10px] text-slate-500">{t('openingBalances.step3Subtitle')}</div>
              </div>
              <ForwardIcon className="w-4 h-4 text-blue-600 shrink-0" />
            </button>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{t('openingBalances.goHomeBtn')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
