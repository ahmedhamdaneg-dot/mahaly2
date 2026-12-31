import React from 'react';
import { useI18n } from '../i18n';

export const HomeSkeleton: React.FC<{ darkMode?: boolean }> = ({ darkMode = false }) => {
  const { dir } = useI18n();
  return (
    <div
      dir={dir}
      className={`min-h-screen w-full flex flex-col ${
        darkMode ? 'theme-dark bg-[#0b1120]' : 'bg-[#F4F8FF]'
      }`}
    >
      {/* Top Header Skeleton */}
      <div className="h-16 bg-white dark:bg-slate-900 border-b border-blue-100 dark:border-slate-800 px-4 lg:px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
          <div className="space-y-1.5">
            <div className="w-32 h-3.5 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
            <div className="w-20 h-2.5 rounded bg-slate-100 dark:bg-slate-800/70 animate-pulse" />
          </div>
        </div>
        <div className="hidden md:block w-80 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
        <div className="flex items-center gap-2.5">
          <div className="w-24 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse hidden sm:block" />
          <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
          <div className="w-28 h-10 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
        </div>
      </div>

      {/* Main Content Skeleton */}
      <div className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto space-y-6">
        {/* 6 KPI Summary Cards Skeleton */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-blue-100/80 dark:border-slate-800 p-4 space-y-2.5"
            >
              <div className="w-20 h-3 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
              <div className="w-28 h-5 rounded bg-slate-100 dark:bg-slate-800/70 animate-pulse" />
            </div>
          ))}
        </div>

        {/* Section Skeletons */}
        {Array.from({ length: 3 }).map((_, secIdx) => (
          <div key={secIdx} className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-24 h-4 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
              <div className="flex-1 h-px bg-blue-100 dark:bg-slate-800" />
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6 gap-3.5">
              {Array.from({ length: secIdx === 0 ? 5 : 6 }).map((__, cardIdx) => (
                <div
                  key={cardIdx}
                  className={`bg-white dark:bg-slate-900 rounded-2xl border border-blue-100/80 dark:border-slate-800 p-4 min-h-[112px] flex flex-col justify-between ${
                    secIdx === 0 && cardIdx === 0 ? 'col-span-2' : ''
                  }`}
                >
                  <div className="w-11 h-11 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
                  <div className="space-y-1.5">
                    <div className="w-24 h-3.5 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                    <div className="w-32 h-2.5 rounded bg-slate-100 dark:bg-slate-800/70 animate-pulse" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
