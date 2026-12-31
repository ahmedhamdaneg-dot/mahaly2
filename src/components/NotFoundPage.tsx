import React from 'react';
import { ArrowLeft, ArrowRight, FileQuestion } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';

interface NotFoundPageProps {
  onGoHome: () => void;
  actionLabel?: string;
}

export const NotFoundPage: React.FC<NotFoundPageProps> = ({
  onGoHome,
  actionLabel,
}) => {
  const { t, dir } = useI18n();
  const ArrowIcon = dir === 'rtl' ? ArrowRight : ArrowLeft;
  return (
    <div
      dir={dir}
      className="min-h-screen bg-[#F4F8FF] dark:bg-slate-950 flex items-center justify-center p-6"
    >
      <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-lg p-8 text-center">
        <div className="w-16 h-16 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300 flex items-center justify-center mx-auto mb-5">
          <FileQuestion className="w-8 h-8" />
        </div>
        <div className="text-4xl font-black text-slate-300 dark:text-slate-700 tabular-nums mb-2">
          404
        </div>
        <h1 className="text-xl font-extrabold text-slate-900 dark:text-slate-100 mb-2">
          {t('notFound.title')}
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed mb-6">
          {t('notFound.subtitle')}
        </p>
        <button
          type="button"
          onClick={onGoHome}
          className="inline-flex items-center justify-center gap-2 w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold transition-colors cursor-pointer"
        >
          <ArrowIcon className="w-4 h-4" />
          <span>{actionLabel || t('notFound.goHome')}</span>
        </button>
      </div>
    </div>
  );
};
