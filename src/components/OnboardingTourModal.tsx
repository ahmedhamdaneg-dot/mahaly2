import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  FileBarChart2,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Tag,
  Truck,
  X,
} from 'lucide-react';
import { NavTab } from '../types/store';
import { StoreLogo } from './StoreLogo';
import { useI18n } from '../i18n/I18nContext';
import { formatNumber } from '../utils/formatters';

interface OnboardingTourModalProps {
  open: boolean;
  storeName: string;
  logoUrl?: string;
  userName: string;
  onClose: (markCompleted: boolean) => void;
  onNavigate?: (tab: NavTab) => void;
}

interface TourStep {
  title: string;
  subtitle: string;
  description: string;
  highlights: string[];
  targetTab?: NavTab;
  targetLabel?: string;
  icon: React.FC<{ className?: string }>;
}

export const OnboardingTourModal: React.FC<OnboardingTourModalProps> = ({
  open,
  storeName,
  logoUrl,
  userName,
  onClose,
  onNavigate,
}) => {
  const { t, dir } = useI18n();
  const [stepIdx, setStepIdx] = useState(0);

  const tourSteps: TourStep[] = useMemo(
    () => [
      {
        title: t('onboarding.s1Title'),
        subtitle: t('onboarding.s1Subtitle'),
        description: t('onboarding.s1Desc'),
        highlights: [t('onboarding.s1H1'), t('onboarding.s1H2'), t('onboarding.s1H3')],
        targetTab: 'dashboard',
        targetLabel: t('onboarding.s1Target'),
        icon: Sparkles,
      },
      {
        title: t('onboarding.s2Title'),
        subtitle: t('onboarding.s2Subtitle'),
        description: t('onboarding.s2Desc'),
        highlights: [t('onboarding.s2H1'), t('onboarding.s2H2'), t('onboarding.s2H3')],
        targetTab: 'pos',
        targetLabel: t('onboarding.s2Target'),
        icon: ShoppingCart,
      },
      {
        title: t('onboarding.s3Title'),
        subtitle: t('onboarding.s3Subtitle'),
        description: t('onboarding.s3Desc'),
        highlights: [t('onboarding.s3H1'), t('onboarding.s3H2'), t('onboarding.s3H3')],
        targetTab: 'projects',
        targetLabel: t('onboarding.s3Target'),
        icon: Building2,
      },
      {
        title: t('onboarding.s4Title'),
        subtitle: t('onboarding.s4Subtitle'),
        description: t('onboarding.s4Desc'),
        highlights: [t('onboarding.s4H1'), t('onboarding.s4H2'), t('onboarding.s4H3')],
        targetTab: 'priceLists',
        targetLabel: t('onboarding.s4Target'),
        icon: Tag,
      },
      {
        title: t('onboarding.s5Title'),
        subtitle: t('onboarding.s5Subtitle'),
        description: t('onboarding.s5Desc'),
        highlights: [t('onboarding.s5H1'), t('onboarding.s5H2'), t('onboarding.s5H3')],
        targetTab: 'reports',
        targetLabel: t('onboarding.s5Target'),
        icon: FileBarChart2,
      },
    ],
    [t]
  );

  if (!open) return null;

  const current = tourSteps[stepIdx];
  const Icon = current.icon;
  const isFirst = stepIdx === 0;
  const isLast = stepIdx === tourSteps.length - 1;
  const PrevArrow = dir === 'rtl' ? ArrowRight : ArrowLeft;
  const NextArrow = dir === 'rtl' ? ArrowLeft : ArrowRight;

  return (
    <div
      dir={dir}
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
    >
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl border border-blue-100 dark:border-slate-700 shadow-2xl overflow-hidden">
        <div className="px-6 py-4 rtl:bg-gradient-to-l ltr:bg-gradient-to-r from-blue-600 to-blue-700 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 backdrop-blur flex items-center justify-center p-1.5 shrink-0">
              <StoreLogo className="w-8 h-8" logoUrl={logoUrl} />
            </div>
            <div className="min-w-0">
              <div className="text-xs text-blue-100 font-semibold truncate">
                {t('onboarding.welcomeUser', {
                  name: userName || t('onboarding.defaultUser'),
                  store: storeName,
                })}
              </div>
              <div className="text-sm font-extrabold truncate">
                {t('onboarding.stepCounter', {
                  current: formatNumber(stepIdx + 1),
                  total: formatNumber(tourSteps.length),
                })}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onClose(true)}
            className="p-2 rounded-lg text-white/80 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
            aria-label={t('onboarding.closeAria')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="h-1.5 bg-slate-100 dark:bg-slate-800">
          <div
            className="h-full bg-blue-600 transition-all duration-300"
            style={{ width: `${((stepIdx + 1) / tourSteps.length) * 100}%` }}
          />
        </div>

        <div className="p-6 space-y-5">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/50 border border-blue-100 dark:border-blue-800/40 text-blue-600 flex items-center justify-center shrink-0">
              <Icon className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h2
                id="onboarding-title"
                className="text-lg font-extrabold text-slate-900 dark:text-slate-100"
              >
                {current.title}
              </h2>
              <p className="text-xs font-bold text-blue-600">{current.subtitle}</p>
            </div>
          </div>

          <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            {current.description}
          </p>

          <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-2.5">
            {current.highlights.map((item) => (
              <div
                key={item}
                className="flex items-start gap-2.5 text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{item}</span>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-center gap-2 pt-1">
            {tourSteps.map((st, idx) => (
              <button
                key={st.title}
                type="button"
                onClick={() => setStepIdx(idx)}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  idx === stepIdx
                    ? 'w-7 bg-blue-600'
                    : 'w-2 bg-slate-300 dark:bg-slate-600 hover:bg-slate-400'
                }`}
                aria-label={t('onboarding.stepAria', { num: formatNumber(idx + 1) })}
              />
            ))}
          </div>
        </div>

        <div className="px-6 py-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-100 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onClose(true)}
              className="px-3.5 py-2 text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 rounded-xl cursor-pointer"
            >
              {t('onboarding.skipTour')}
            </button>
            {current.targetTab && onNavigate && (
              <button
                type="button"
                onClick={() => {
                  onNavigate(current.targetTab!);
                  onClose(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl cursor-pointer"
              >
                {current.targetTab === 'projects' && <Truck className="w-3.5 h-3.5 hidden" />}
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{current.targetLabel}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {!isFirst && (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                <PrevArrow className="w-3.5 h-3.5" />
                <span>{t('onboarding.prev')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isLast) {
                  onClose(true);
                } else {
                  setStepIdx((i) => Math.min(tourSteps.length - 1, i + 1));
                }
              }}
              className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-extrabold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-sm cursor-pointer"
            >
              <span>{isLast ? t('onboarding.startNow') : t('onboarding.next')}</span>
              {!isLast && <NextArrow className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
