import React from 'react';
import { ArrowRight, Home } from 'lucide-react';
import { useI18n } from '../i18n';

interface PageBackBarProps {
  sectionTitle?: string;
  pageTitle: string;
  onBack: () => void;
}

export const PageBackBar: React.FC<PageBackBarProps> = ({
  sectionTitle,
  pageTitle,
  onBack,
}) => {
  const { t, dir } = useI18n();

  return (
    <div
      dir={dir}
      className="sticky top-0 z-20 -mx-4 lg:-mx-6 -mt-4 lg:-mt-5 mb-4 px-4 lg:px-6 py-2.5 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-blue-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0"
    >
      {/* Start side: Fixed Green Back Button + Breadcrumb */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onBack}
          data-testid="page-back-button"
          aria-label={t('common.back')}
          className="min-h-[44px] px-5 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] active:scale-[0.98] text-white font-extrabold text-sm inline-flex items-center gap-2 shadow-sm transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16A34A]/50"
        >
          <ArrowRight className="w-4 h-4 shrink-0 ltr:rotate-180" />
          <span>{t('common.back')}</span>
        </button>

        <nav
          aria-label={t('header.backToHome')}
          className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 min-w-0 truncate"
        >
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 hover:text-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer shrink-0"
          >
            <Home className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t('common.home')}</span>
          </button>
          {sectionTitle && (
            <>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                /
              </span>
              <span className="hidden md:inline truncate">{sectionTitle}</span>
            </>
          )}
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
            /
          </span>
          <span className="font-extrabold text-slate-900 dark:text-slate-100 truncate">
            {pageTitle}
          </span>
        </nav>
      </div>

      {/* End side: Keyboard shortcut hint */}
      <div className="hidden md:flex items-center gap-1.5 text-[11px] text-slate-400 dark:text-slate-500 shrink-0">
        <kbd className="px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-[10px] text-slate-600 dark:text-slate-300">
          Esc
        </kbd>
        <span>{t('common.escHint')}</span>
      </div>
    </div>
  );
};
