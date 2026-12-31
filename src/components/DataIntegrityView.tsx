import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  Gauge,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { NavTab, StoreState } from '../types/store';
import { BenchmarkResult, runScalePerformanceBenchmark } from '../utils/benchmark';
import { runDataIntegrityAudit } from '../utils/integrity';
import { formatCurrency, formatNumber } from '../utils/formatters';
import { runComprehensiveFormulaAudit } from '../utils/phase10';
import {
  FullLifecycleScenarioResult,
  runFullLifecycleScenario,
} from '../utils/scenarioSimulator';
import { useI18n } from '../i18n/I18nContext';

interface DataIntegrityViewProps {
  store: StoreState;
  onRepairAll: () => void;
  onNavigate?: (tab: NavTab) => void;
}

export const DataIntegrityView: React.FC<DataIntegrityViewProps> = ({
  store,
  onRepairAll,
  onNavigate,
}) => {
  const { t, dir } = useI18n();
  const [activeTab, setActiveTab] = useState<'audit' | 'benchmark' | 'scenario'>(
    'audit'
  );
  const [benchmarkResult, setBenchmarkResult] = useState<BenchmarkResult | null>(
    null
  );
  const [scenarioResult, setScenarioResult] =
    useState<FullLifecycleScenarioResult | null>(null);

  const report = useMemo(() => runDataIntegrityAudit(store), [store]);
  const formulaChecks = useMemo(
    () => runComprehensiveFormulaAudit(store),
    [store]
  );
  const formulaPassedCount = useMemo(
    () => formulaChecks.filter((c) => c.passed).length,
    [formulaChecks]
  );

  const handleRunBenchmark = () => {
    const res = runScalePerformanceBenchmark(10000, 50000);
    setBenchmarkResult(res);
  };

  const handleRunScenario = () => {
    const res = runFullLifecycleScenario();
    setScenarioResult(res);
  };

  return (
    <div dir={dir} className="h-full flex flex-col gap-4 overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {t('dataIntegrity.title')}
          </h1>
          <p className="text-xs text-slate-500">
            {t('dataIntegrity.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold whitespace-nowrap cursor-pointer ${
              activeTab === 'audit'
                ? 'bg-blue-600 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-blue-50'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{t('dataIntegrity.tabAudit', { pct: formatNumber(report.scorePercent) })}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('benchmark')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold whitespace-nowrap cursor-pointer ${
              activeTab === 'benchmark'
                ? 'bg-blue-600 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-blue-50'
            }`}
          >
            <Gauge className="w-4 h-4" />
            <span>{t('dataIntegrity.tabBenchmark')}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('scenario')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold whitespace-nowrap cursor-pointer ${
              activeTab === 'scenario'
                ? 'bg-blue-600 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-blue-50'
            }`}
          >
            <FlaskConical className="w-4 h-4" />
            <span>{t('dataIntegrity.tabScenario')}</span>
          </button>
        </div>
      </div>

      {/* Tab 1: Integrity Audit */}
      {activeTab === 'audit' && (
        <div className="flex-1 min-h-0 flex flex-col gap-4 overflow-auto desktop-scroll">
          {/* Overall Status Card */}
          <div
            className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-4 shrink-0 ${
              report.overallHealthy
                ? 'bg-emerald-50 border-emerald-200'
                : 'bg-amber-50 border-amber-200'
            }`}
          >
            <div className="flex items-center gap-3">
              <div
                className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                  report.overallHealthy
                    ? 'bg-emerald-600 text-white'
                    : 'bg-amber-600 text-white'
                }`}
              >
                {report.overallHealthy ? (
                  <CheckCircle2 className="w-6 h-6" />
                ) : (
                  <AlertTriangle className="w-6 h-6" />
                )}
              </div>
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  {report.overallHealthy
                    ? t('dataIntegrity.healthyTitle')
                    : t('dataIntegrity.issuesTitle', { count: formatNumber(report.discrepancies.length) })}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  {t('dataIntegrity.summaryLine', {
                    stock: formatNumber(report.totals.inventoryBookStock),
                    treasury: formatCurrency(report.totals.treasuryBalance, store.settings.currency),
                    trial: formatCurrency(report.totals.trialBalanceDebit, store.settings.currency),
                  })}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onRepairAll}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs shadow-xs whitespace-nowrap shrink-0 cursor-pointer ${
                report.overallHealthy
                  ? 'bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                  : 'bg-amber-600 hover:bg-amber-700 text-white'
              }`}
            >
              <Wrench className="w-4 h-4" />
              <span>
                {report.overallHealthy
                  ? t('dataIntegrity.preventiveRepair')
                  : t('dataIntegrity.repairAllNow')}
              </span>
            </button>
          </div>

          {/* 5 Check Matrix Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3 shrink-0">
            {report.checks.map((chk) => (
              <div
                key={chk.key}
                className={`bg-white rounded-xl border p-3.5 space-y-1.5 ${
                  chk.passed ? 'border-emerald-200' : 'border-rose-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                      chk.passed
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {chk.passed
                      ? t('dataIntegrity.checkPassed')
                      : t('dataIntegrity.checkIssues', { count: formatNumber(chk.issueCount) })}
                  </span>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {t('dataIntegrity.checkedCount', { count: formatNumber(chk.checkedCount) })}
                  </span>
                </div>
                <div className="font-bold text-xs text-slate-900">{chk.label}</div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  {chk.details}
                </p>
              </div>
            ))}
          </div>

          {/* Discrepancies Table */}
          <div className="bg-white rounded-xl border border-blue-100 overflow-hidden shrink-0">
            <div className="px-4 py-3 bg-[#F4F8FF] border-b border-blue-100 font-bold text-xs text-slate-800">
              {t('dataIntegrity.discrepanciesTitle')}
            </div>
            {report.discrepancies.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 space-y-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
                <div className="font-bold text-slate-700">
                  {t('dataIntegrity.noDiscrepancies')}
                </div>
              </div>
            ) : (
              <table className="w-full text-start text-xs border-collapse">
                <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4 text-start">{t('dataIntegrity.colItem')}</th>
                    <th className="py-2.5 px-4 text-end">{t('dataIntegrity.colExpected')}</th>
                    <th className="py-2.5 px-4 text-end">{t('dataIntegrity.colActual')}</th>
                    <th className="py-2.5 px-4 text-end">{t('dataIntegrity.colDiff')}</th>
                    <th className="py-2.5 px-4 text-start">{t('dataIntegrity.colHint')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.discrepancies.map((d) => (
                    <tr key={d.id} className="hover:bg-amber-50/40">
                      <td className="py-2.5 px-4 font-bold text-slate-900">
                        {d.title}
                      </td>
                      <td className="py-2.5 px-4 text-end tabular-nums text-emerald-700 font-bold">
                        {formatNumber(d.expectedValue)}
                      </td>
                      <td className="py-2.5 px-4 text-end tabular-nums text-rose-700 font-bold">
                        {formatNumber(d.actualValue)}
                      </td>
                      <td className="py-2.5 px-4 text-end tabular-nums font-extrabold text-amber-700">
                        {formatNumber(d.difference)}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">{d.repairHint}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Comprehensive Live 10-Formula Audit */}
          <div className="bg-white rounded-xl border border-blue-100 overflow-hidden shrink-0">
            <div className="px-4 py-3 bg-[#F4F8FF] border-b border-blue-100 flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-xs text-slate-800">
                {t('dataIntegrity.liveFormulaTitle')}
              </div>
              <span
                data-testid="live-formula-audit-summary"
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-extrabold tabular-nums ${
                  formulaPassedCount === formulaChecks.length
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200'
                }`}
              >
                {t('dataIntegrity.liveFormulaSummary', {
                  passed: formatNumber(formulaPassedCount),
                  total: formatNumber(formulaChecks.length),
                })}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs border-collapse">
                <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4 text-start">{t('dataIntegrity.colDomain')}</th>
                    <th className="py-2.5 px-3 text-start">{t('dataIntegrity.colFormulaCheck')}</th>
                    <th className="py-2.5 px-3 text-end">{t('dataIntegrity.colActualVal')}</th>
                    <th className="py-2.5 px-3 text-end">{t('dataIntegrity.colExpectedRef')}</th>
                    <th className="py-2.5 px-3 text-center">{t('dataIntegrity.colStatus')}</th>
                    {onNavigate && <th className="py-2.5 px-4 text-center">{t('dataIntegrity.colOpen')}</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {formulaChecks.map((chk) => (
                    <tr key={chk.id} className="hover:bg-blue-50/30">
                      <td className="py-2.5 px-4 font-bold text-blue-700 whitespace-nowrap">
                        {chk.category}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-slate-900">{chk.title}</div>
                        <div className="text-[11px] text-slate-500">{chk.formulaText}</div>
                      </td>
                      <td className="py-2.5 px-3 text-end tabular-nums font-bold text-slate-800">
                        {chk.actualValueText}
                      </td>
                      <td className="py-2.5 px-3 text-end tabular-nums text-slate-600">
                        {chk.expectedValueText}
                      </td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${
                            chk.passed
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          {chk.passed ? t('dataIntegrity.statusMatched') : t('dataIntegrity.statusNeedsCheck')}
                        </span>
                      </td>
                      {onNavigate && (
                        <td className="py-2.5 px-4 text-center">
                          <button
                            type="button"
                            onClick={() => onNavigate(chk.navTab)}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-700 font-bold text-[11px] cursor-pointer"
                          >
                            {t('dataIntegrity.viewBtn')}
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: 10,000 Products + 50,000 Invoices Performance Benchmark */}
      {activeTab === 'benchmark' && (
        <div className="flex-1 min-h-0 bg-white rounded-xl border border-blue-100 p-5 overflow-auto desktop-scroll space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                {t('dataIntegrity.benchTitle')}
              </h2>
              <p className="text-slate-500 mt-0.5">
                {t('dataIntegrity.benchSubtitle')}
              </p>
            </div>
            <button
              type="button"
              onClick={handleRunBenchmark}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
            >
              <Activity className="w-4 h-4" />
              <span>{t('dataIntegrity.benchRunBtn')}</span>
            </button>
          </div>

          {benchmarkResult && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-100">
                  <div className="text-slate-500">{t('dataIntegrity.benchSampleSize')}</div>
                  <div className="text-base font-extrabold text-blue-900 tabular-nums mt-1">
                    {t('dataIntegrity.benchSampleVal', {
                      products: formatNumber(benchmarkResult.productCount),
                      invoices: formatNumber(benchmarkResult.invoiceCount),
                    })}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-100">
                  <div className="text-slate-500">{t('dataIntegrity.benchIndexBuild')}</div>
                  <div className="text-base font-extrabold text-emerald-800 tabular-nums mt-1">
                    {formatNumber(benchmarkResult.productIndexBuildMs)} {t('dataIntegrity.msUnit')}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-100">
                  <div className="text-slate-500">{t('dataIntegrity.benchBarcodeLookup')}</div>
                  <div className="text-base font-extrabold text-emerald-800 tabular-nums mt-1">
                    {formatNumber(benchmarkResult.barcodeExactLookupMs)} {t('dataIntegrity.msUnit')}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-100">
                  <div className="text-slate-500">{t('dataIntegrity.benchInvoiceSearch')}</div>
                  <div className="text-base font-extrabold text-emerald-800 tabular-nums mt-1">
                    {formatNumber(benchmarkResult.invoiceSearchMs)} {t('dataIntegrity.msUnit')}
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <span className="text-slate-500">{t('dataIntegrity.benchPagination')}</span>{' '}
                  <strong className="tabular-nums">{formatNumber(benchmarkResult.paginationSliceMs)} ms</strong>
                </div>
                <div>
                  <span className="text-slate-500">{t('dataIntegrity.benchValuation')}</span>{' '}
                  <strong className="tabular-nums">{formatNumber(benchmarkResult.valuationScanMs)} ms</strong>
                </div>
                <div>
                  <span className="text-slate-500">{t('dataIntegrity.benchStatusLabel')}</span>{' '}
                  <strong
                    className={
                      benchmarkResult.passed ? 'text-emerald-700' : 'text-rose-700'
                    }
                  >
                    {benchmarkResult.passed ? t('dataIntegrity.benchPassed') : t('dataIntegrity.benchFailed')}
                  </strong>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: E2E Lifecycle Scenario Runner */}
      {activeTab === 'scenario' && (
        <div className="flex-1 min-h-0 bg-white rounded-xl border border-blue-100 p-5 overflow-auto desktop-scroll space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                {t('dataIntegrity.scenTitle')}
              </h2>
              <p className="text-slate-500 mt-0.5">
                {t('dataIntegrity.scenSubtitle')}
              </p>
            </div>
            <button
              type="button"
              onClick={handleRunScenario}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
            >
              <FlaskConical className="w-4 h-4" />
              <span>{t('dataIntegrity.scenRunBtn')}</span>
            </button>
          </div>

          {scenarioResult && (
            <div className="space-y-4">
              <div
                className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                  scenarioResult.passed
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                <div className="font-extrabold">
                  {scenarioResult.passed ? t('dataIntegrity.scenPassed') : t('dataIntegrity.scenFailed')}
                </div>
                <div className="tabular-nums font-bold">
                  {t('dataIntegrity.scenSummary', {
                    profit: formatCurrency(scenarioResult.netOperatingProfit, store.settings.currency),
                    sharePrice: formatCurrency(
                      scenarioResult.steps[scenarioResult.steps.length - 1].sharePrice,
                      store.settings.currency
                    ),
                  })}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-start border-collapse">
                  <thead className="bg-[#F4F8FF] text-slate-700 font-bold border-b border-blue-100">
                    <tr>
                      <th className="py-2.5 px-3 text-start">{t('dataIntegrity.colStep')}</th>
                      <th className="py-2.5 px-3 text-start">{t('dataIntegrity.colDesc')}</th>
                      <th className="py-2.5 px-3 text-end">{t('dataIntegrity.colInventory')}</th>
                      <th className="py-2.5 px-3 text-end">{t('dataIntegrity.colTreasury')}</th>
                      <th className="py-2.5 px-3 text-end">{t('dataIntegrity.colCustomers')}</th>
                      <th className="py-2.5 px-3 text-end">{t('dataIntegrity.colLiabilities')}</th>
                      <th className="py-2.5 px-3 text-end">{t('dataIntegrity.colEquity')}</th>
                      <th className="py-2.5 px-3 text-end">{t('dataIntegrity.colSharePrice')}</th>
                      <th className="py-2.5 px-3 text-center">{t('dataIntegrity.colBalance')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {scenarioResult.steps.map((s) => (
                      <tr key={s.stepNumber} className="hover:bg-blue-50/40">
                        <td className="py-2.5 px-3 font-extrabold text-blue-700 whitespace-nowrap">
                          {formatNumber(s.stepNumber)}. {s.title}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">{s.actionSummary}</td>
                        <td className="py-2.5 px-3 text-end tabular-nums font-semibold">
                          {formatNumber(s.inventoryCost)}
                        </td>
                        <td className="py-2.5 px-3 text-end tabular-nums font-semibold">
                          {formatNumber(s.treasuryBalance)}
                        </td>
                        <td className="py-2.5 px-3 text-end tabular-nums">
                          {formatNumber(s.receivables)}
                        </td>
                        <td className="py-2.5 px-3 text-end tabular-nums">
                          {formatNumber(s.payables)}
                        </td>
                        <td className="py-2.5 px-3 text-end tabular-nums font-bold text-slate-900">
                          {formatNumber(s.companyEquity)}
                        </td>
                        <td className="py-2.5 px-3 text-end tabular-nums font-extrabold text-emerald-700">
                          {formatCurrency(s.sharePrice, store.settings.currency)}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold">
                            {s.trialBalanced ? t('dataIntegrity.balanced') : t('dataIntegrity.unbalanced')}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
