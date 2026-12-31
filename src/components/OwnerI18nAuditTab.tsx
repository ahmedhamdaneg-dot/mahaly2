import React, { useMemo, useState } from 'react';
import { CheckCircle2, Languages, Search, AlertTriangle } from 'lucide-react';
import auditSnapshotData from '../i18n/auditSnapshot.json';
import { ar } from '../i18n/locales/ar';
import { en } from '../i18n/locales/en';
import { findMissingTranslationKeys, useI18n } from '../i18n';

interface AuditEntry {
  file: string;
  screen: string;
  scope?: 'B1' | 'B3' | 'later';
  inScope: boolean;
  tCalls: number;
  hardcodedCount: number;
  coveragePct: number;
  samples: string[];
}

interface SummaryBlock {
  screens: number;
  tCalls: number;
  hardcodedCount: number;
  coveragePct: number;
}

interface AuditSnapshot {
  generatedAt: string;
  b1Summary?: SummaryBlock;
  b3Summary?: SummaryBlock;
  inScopeSummary: SummaryBlock;
  overallSummary: SummaryBlock;
  entries: AuditEntry[];
}

const snapshot = auditSnapshotData as AuditSnapshot;

export const OwnerI18nAuditTab: React.FC = () => {
  const { t, formatNumber: fmtNum, formatDateTime } = useI18n();
  const [scopeFilter, setScopeFilter] = useState<'in_scope' | 'b3' | 'all'>('in_scope');
  const [query, setQuery] = useState('');

  const missingInEn = useMemo(() => findMissingTranslationKeys(ar, en), []);
  const missingInAr = useMemo(() => findMissingTranslationKeys(en, ar), []);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return snapshot.entries.filter((entry) => {
      if (scopeFilter === 'in_scope' && !entry.inScope) return false;
      if (scopeFilter === 'b3' && entry.scope !== 'B3') return false;
      if (!q) return true;
      return (
        entry.screen.toLowerCase().includes(q) ||
        entry.file.toLowerCase().includes(q) ||
        entry.samples.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [scopeFilter, query]);

  const parityOk = missingInEn.length === 0 && missingInAr.length === 0;

  return (
    <div className="space-y-4 text-xs" data-testid="owner-i18n-audit-tab">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 flex items-center justify-center text-blue-600 dark:text-blue-400">
              <Languages className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                {t('owner.i18nAuditTitle')}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {t('owner.i18nAuditSubtitle')} · {formatDateTime(snapshot.generatedAt)}
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border font-bold ${
              parityOk
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
            }`}
          >
            {parityOk ? (
              <CheckCircle2 className="w-3.5 h-3.5" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5" />
            )}
            <span>{parityOk ? t('owner.parityOk') : t('owner.parityMissing')}</span>
          </span>
        </div>

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {t('owner.inScopeCoverage')}
            </div>
            <div className="text-xl font-extrabold text-blue-600 dark:text-blue-400 tabular-nums mt-0.5">
              {fmtNum(snapshot.inScopeSummary.coveragePct)}%
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5 tabular-nums">
              {fmtNum(snapshot.inScopeSummary.screens)} screens · {fmtNum(snapshot.inScopeSummary.tCalls)} t()
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {t('owner.inScopeHardcoded')}
            </div>
            <div className="text-xl font-extrabold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
              {fmtNum(snapshot.inScopeSummary.hardcodedCount)}
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5 tabular-nums">
              B1: {fmtNum(snapshot.b1Summary?.coveragePct ?? 100)}% · B3: {fmtNum(snapshot.b3Summary?.coveragePct ?? 0)}%
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {t('owner.overallHardcoded')}
            </div>
            <div className="text-xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
              {fmtNum(snapshot.overallSummary.hardcodedCount)}
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5 tabular-nums">
              {fmtNum(snapshot.overallSummary.screens)} files · {fmtNum(snapshot.overallSummary.coveragePct)}%
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              AR ↔ EN Key Parity
            </div>
            <div className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
              {fmtNum(missingInEn.length)} / {fmtNum(missingInAr.length)}
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">
              Missing EN / AR
            </div>
          </div>
        </div>

        {/* Missing Keys Warning */}
        {!parityOk && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-1 text-[11px]">
            {missingInEn.length > 0 && (
              <div className="font-bold text-amber-900 dark:text-amber-200">
                Missing in EN ({missingInEn.length}): <span className="font-mono">{missingInEn.slice(0, 12).join(', ')}</span>
              </div>
            )}
            {missingInAr.length > 0 && (
              <div className="font-bold text-amber-900 dark:text-amber-200">
                Missing in AR ({missingInAr.length}): <span className="font-mono">{missingInAr.slice(0, 12).join(', ')}</span>
              </div>
            )}
          </div>
        )}

        {/* Filters */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 gap-1">
            <button
              type="button"
              onClick={() => setScopeFilter('in_scope')}
              className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                scopeFilter === 'in_scope'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {t('owner.filterInScope')} ({fmtNum(snapshot.inScopeSummary.screens)})
            </button>
            <button
              type="button"
              onClick={() => setScopeFilter('b3')}
              className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                scopeFilter === 'b3'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              45-B3 ({fmtNum(snapshot.b3Summary?.screens ?? 0)})
            </button>
            <button
              type="button"
              onClick={() => setScopeFilter('all')}
              className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                scopeFilter === 'all'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {t('owner.filterAll')} ({fmtNum(snapshot.entries.length)})
            </button>
          </div>

          <div className="relative flex-1 max-w-xs min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('common.searchPlaceholder')}
              className="w-full ps-8 pe-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-start border-collapse">
            <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-bold">
              <tr>
                <th className="py-2.5 px-3 text-start">{t('owner.colScreen')}</th>
                <th className="py-2.5 px-3 text-center">{t('owner.colScope')}</th>
                <th className="py-2.5 px-3 text-center">t()</th>
                <th className="py-2.5 px-3 text-center">{t('owner.colHardcoded')}</th>
                <th className="py-2.5 px-3 text-center">{t('owner.colCoverage')}</th>
                <th className="py-2.5 px-3 text-start">{t('owner.colSamples')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.map((entry) => (
                <tr key={entry.file} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="py-2 px-3 font-bold text-slate-900 dark:text-slate-100">
                    <div>{entry.screen}</div>
                    <div className="text-[10px] font-normal text-slate-400 font-mono" dir="ltr">
                      {entry.file}
                    </div>
                  </td>
                  <td className="py-2 px-3 text-center">
                    <span
                      className={`inline-block px-2 py-0.5 rounded-md font-bold text-[10px] ${
                        entry.scope === 'B3'
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                          : entry.inScope
                            ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                      }`}
                    >
                      {entry.scope === 'B3' ? 'B3' : entry.inScope ? 'B1' : 'Later'}
                    </span>
                  </td>
                  <td className="py-2 px-3 text-center tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                    {fmtNum(entry.tCalls)}
                  </td>
                  <td className="py-2 px-3 text-center tabular-nums font-bold text-amber-700 dark:text-amber-400">
                    {fmtNum(entry.hardcodedCount)}
                  </td>
                  <td className="py-2 px-3 text-center">
                    <div className="flex items-center justify-center gap-2">
                      <div className="w-14 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            entry.coveragePct >= 80
                              ? 'bg-emerald-500'
                              : entry.coveragePct >= 40
                                ? 'bg-amber-500'
                                : 'bg-rose-500'
                          }`}
                          style={{ width: `${entry.coveragePct}%` }}
                        />
                      </div>
                      <span className="tabular-nums font-bold w-9 text-end">
                        {fmtNum(entry.coveragePct)}%
                      </span>
                    </div>
                  </td>
                  <td className="py-2 px-3 text-[10px] text-slate-500 dark:text-slate-400 max-w-xs truncate">
                    {entry.samples.length > 0 ? entry.samples.join(' · ') : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
