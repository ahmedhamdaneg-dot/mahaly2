import React from 'react';
import { ArrowLeft, ArrowRight, FileText, Lock, LogIn, Moon, ShieldCheck, Sun } from 'lucide-react';
import { LegalDocumentRecord } from '../types/legal';
import { MarketingSiteConfig } from '../types/marketing';
import { LEGAL_DRAFT_NOTICE } from '../utils/legal';
import { MARKETING_ACCENT_STYLES } from '../utils/marketing';
import { LegalDraftBanner } from './LegalDraftBanner';
import { useI18n } from '../i18n/I18nContext';

export interface PublicLegalPageProps {
  page: 'privacy' | 'terms';
  config: MarketingSiteConfig;
  legalDoc?: LegalDocumentRecord;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onBackHome: () => void;
  onOpenLogin: () => void;
  onSwitchLegalPage: (page: 'privacy' | 'terms') => void;
}

function renderSafeLegalParagraphs(rawText: string, emptyFallback: string) {
  const blocks = String(rawText || '')
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  if (blocks.length === 0) {
    return (
      <p className="text-slate-600 dark:text-slate-300 leading-8">
        {emptyFallback}
      </p>
    );
  }

  return blocks.map((block, idx) => {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    const isNumberedHeading = lines.length > 1 && /^\d+[\.\-\)]\s+/.test(lines[0]);
    const isSingleHeading = lines.length === 1 && /^\d+[\.\-\)]\s+/.test(lines[0]) && lines[0].length < 80;

    if (isNumberedHeading) {
      return (
        <section key={`legal-sec-${idx}`} className="space-y-2.5">
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
            {lines[0]}
          </h2>
          {lines.slice(1).map((line, li) => (
            <p
              key={`legal-p-${idx}-${li}`}
              className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-8"
            >
              {line}
            </p>
          ))}
        </section>
      );
    }

    if (isSingleHeading) {
      return (
        <h2
          key={`legal-h-${idx}`}
          className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white pt-2"
        >
          {lines[0]}
        </h2>
      );
    }

    return (
      <p
        key={`legal-blk-${idx}`}
        className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-8 whitespace-pre-line"
      >
        {block}
      </p>
    );
  });
}

export const PublicLegalPage: React.FC<PublicLegalPageProps> = ({
  page,
  config,
  legalDoc,
  darkMode,
  onToggleDarkMode,
  onBackHome,
  onOpenLogin,
  onSwitchLegalPage,
}) => {
  const { t, dir } = useI18n();
  const ArrowIcon = dir === 'rtl' ? ArrowRight : ArrowLeft;
  const accent = MARKETING_ACCENT_STYLES[config.accentColor] || MARKETING_ACCENT_STYLES.blue;
  const isPrivacy = page === 'privacy';
  const title = legalDoc?.title || (isPrivacy ? config.privacyTitle : config.termsTitle);
  const rawContent = legalDoc?.content || (isPrivacy ? config.privacyContent : config.termsContent);
  const draftBanner = legalDoc?.draftBanner || LEGAL_DRAFT_NOTICE;
  const content = rawContent.replace(/\{\{draftNotice\}\}\s*/g, '').replace(draftBanner, '').trim();
  const updatedAt = legalDoc?.updatedAt?.slice(0, 10) || (isPrivacy ? config.privacyUpdatedAt : config.termsUpdatedAt);
  const version = legalDoc?.currentVersion || '1.0';

  return (
    <div
      dir={dir}
      className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col"
    >
      <header className="sticky top-0 z-40 h-16 bg-white/95 dark:bg-slate-950/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-5xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackHome}
            className="flex items-center gap-2.5 text-slate-900 dark:text-white hover:opacity-80 transition cursor-pointer"
          >
            <span
              className={`w-9 h-9 rounded-lg ${accent.buttonBg} text-white flex items-center justify-center shrink-0`}
            >
              <ShieldCheck className="w-5 h-5" />
            </span>
            <span className="font-bold text-base sm:text-lg whitespace-nowrap">
              {config.brandName}
            </span>
          </button>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label={darkMode ? t('publicLegal.enableLight') : t('publicLegal.enableDark')}
              className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer whitespace-nowrap"
            >
              <ArrowIcon className="w-4 h-4" />
              <span>{t('publicLegal.home')}</span>
            </button>
            <button
              type="button"
              onClick={onOpenLogin}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg ${accent.buttonBg} ${accent.buttonHover} text-white text-xs sm:text-sm font-semibold transition cursor-pointer whitespace-nowrap`}
            >
              <LogIn className="w-4 h-4" />
              <span>{t('publicLegal.login')}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-14">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-10 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-6 mb-8 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3.5">
              <div
                className={`w-11 h-11 rounded-xl ${accent.softBg} ${accent.text} ${accent.darkText} flex items-center justify-center shrink-0`}
              >
                {isPrivacy ? <Lock className="w-5 h-5" /> : <FileText className="w-5 h-5" />}
              </div>
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                  {title}
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-2">
                  <span>
                    {t('publicLegal.lastUpdated')}{' '}
                    <span dir="ltr" className="font-mono tabular-nums inline-block">
                      {updatedAt || '2026-12-20'}
                    </span>
                  </span>
                  <span>·</span>
                  <span
                    dir="ltr"
                    data-testid="public-legal-version"
                    className="font-mono font-bold text-slate-700 dark:text-slate-200 inline-block"
                  >
                    v{version}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 border border-slate-200 dark:border-slate-700 rounded-xl p-1 bg-slate-50 dark:bg-slate-800/60">
              <button
                type="button"
                onClick={() => onSwitchLegalPage('privacy')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  isPrivacy
                    ? `${accent.buttonBg} text-white`
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t('publicLegal.privacyTab')}
              </button>
              <button
                type="button"
                onClick={() => onSwitchLegalPage('terms')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  !isPrivacy
                    ? `${accent.buttonBg} text-white`
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t('publicLegal.termsTab')}
              </button>
            </div>
          </div>

          <LegalDraftBanner text={draftBanner} className="mb-8" />

          <article className="space-y-6">
            {renderSafeLegalParagraphs(content, t('publicLegal.emptyText'))}
          </article>
        </div>
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 py-6">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          <span>{config.copyrightText}</span>
          <button
            type="button"
            onClick={onBackHome}
            className="hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
          >
            {t('publicLegal.backToBrand', { brand: config.brandName })}
          </button>
        </div>
      </footer>
    </div>
  );
};
