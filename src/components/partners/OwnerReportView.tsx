import React, { useMemo } from 'react';
import {
  Award,
  Briefcase,
  Coins,
  PieChart,
  Printer,
  Settings,
  Wallet,
} from 'lucide-react';
import {
  DisbursementRecord,
  Employee,
  Expense,
  Invoice,
  PartnerWithdrawal,
  ProfitDistribution,
  SalesReturn,
  StockAdjustment,
  StoreSettings,
} from '../../types/store';
import { useI18n } from '../../i18n/I18nContext';
import { formatValuationMethodLabel } from '../../i18n/valuationLabel';
import {
  formatCurrency,
  formatDateArabic,
  formatNumber,
} from '../../utils/formatters';
import { roundMoney } from '../../utils/rounding';
import { CompanyValuationResult } from '../../utils/valuation';

interface OwnerReportViewProps {
  ownerName: string;
  ownerShares: number;
  ownerDistributedProfits: number;
  valuation: CompanyValuationResult;
  invoices: Invoice[];
  salesReturns: SalesReturn[];
  expenses: Expense[];
  stockAdjustments: StockAdjustment[];
  profitDistributions: ProfitDistribution[];
  partnerWithdrawals: PartnerWithdrawal[];
  employees: Employee[];
  disbursements: DisbursementRecord[];
  settings: StoreSettings;
  onOpenOwnerSettings: () => void;
}

export const OwnerReportView: React.FC<OwnerReportViewProps> = ({
  ownerName,
  ownerShares,
  ownerDistributedProfits,
  valuation,
  invoices,
  salesReturns,
  expenses,
  stockAdjustments,
  profitDistributions,
  partnerWithdrawals,
  employees,
  disbursements,
  settings,
  onOpenOwnerSettings,
}) => {
  const { t, dir } = useI18n();
  const pctSuffix = dir === 'rtl' ? '٪' : '%';
  const currency = settings.currency || t('b3Common.defaultCurrency');

  const report = useMemo(() => {
    // 1. Ownership & Shares Pillar
    const ownerPercent =
      valuation.totalShares > 0 ? (ownerShares / valuation.totalShares) * 100 : 0;
    const ownerEquityValue = roundMoney(ownerShares * valuation.sharePrice);

    // 2. Operating Profit & Owner Profit Share Pillar
    const netSales = roundMoney(
      invoices.reduce((s, inv) => s + Math.max(0, inv.total - (inv.taxAmount || 0)), 0) -
        salesReturns.reduce((s, r) => s + Math.max(0, r.total - (r.taxAmount || 0)), 0)
    );
    const netCogs = roundMoney(
      invoices.reduce(
        (s, inv) =>
          s + inv.items.reduce((is, it) => is + it.purchasePrice * it.quantity, 0),
        0
      ) -
        salesReturns.reduce(
          (s, r) =>
            s + r.items.reduce((is, it) => is + it.purchasePrice * it.quantity, 0),
          0
        )
    );
    const totalOperatingExpenses = roundMoney(
      expenses.reduce((s, e) => s + e.amount, 0)
    );
    const adjustmentVariance = roundMoney(
      stockAdjustments.reduce((s, a) => s + a.totalVarianceValue, 0)
    );
    const storeNetOperatingProfit = roundMoney(
      netSales - netCogs - totalOperatingExpenses + adjustmentVariance
    );
    const ownerTheoreticalProfitShare = roundMoney(
      storeNetOperatingProfit * (ownerPercent / 100)
    );
    const ownerPoolDistributions = roundMoney(
      profitDistributions.reduce((s, d) => s + d.ownerAmount, 0)
    );

    // 3. Owner Withdrawals Pillar
    const ownerWithdrawalsList = partnerWithdrawals.filter(
      (w) => w.personType === 'owner'
    );
    const ownerProfitDraws = roundMoney(
      ownerWithdrawalsList
        .filter((w) => w.drawFrom === 'profits')
        .reduce((s, w) => s + w.amount, 0)
    );
    const ownerCapitalDraws = roundMoney(
      ownerWithdrawalsList
        .filter((w) => w.drawFrom === 'capital')
        .reduce((s, w) => s + w.amount, 0)
    );
    const ownerCapitalSharesReduced = Number(
      ownerWithdrawalsList
        .filter((w) => w.drawFrom === 'capital')
        .reduce((s, w) => s + (w.sharesReduced || 0), 0)
        .toFixed(4)
    );
    const ownerTotalWithdrawals = roundMoney(ownerProfitDraws + ownerCapitalDraws);

    // 4. Owner Salary Pillar (strictly separated operating management compensation)
    const linkedEmployee = settings.ownerEmployeeId
      ? employees.find((e) => e.id === settings.ownerEmployeeId) || null
      : null;
    const ownerMonthlySalary = roundMoney(
      settings.ownerMonthlySalary !== undefined && settings.ownerMonthlySalary > 0
        ? settings.ownerMonthlySalary
        : linkedEmployee?.baseSalary || 0
    );
    const ownerSalaryDisbursements = disbursements.filter(
      (d) =>
        d.kind === 'salary' &&
        ((settings.ownerEmployeeId && d.employeeId === settings.ownerEmployeeId) ||
          (linkedEmployee && d.employeeName === linkedEmployee.name))
    );
    const ownerPaidSalariesTotal = roundMoney(
      ownerSalaryDisbursements.reduce((s, d) => s + d.amount, 0)
    );

    // Net distributed balance vs draws
    const netRetainedOrRemainingFromDistributions = roundMoney(
      ownerPoolDistributions - ownerProfitDraws
    );
    const totalOwnerFinancialBenefit = roundMoney(
      ownerEquityValue + ownerPoolDistributions + ownerPaidSalariesTotal - ownerCapitalDraws
    );

    return {
      ownerPercent,
      ownerEquityValue,
      storeNetOperatingProfit,
      ownerTheoreticalProfitShare,
      ownerPoolDistributions,
      ownerWithdrawalsList,
      ownerProfitDraws,
      ownerCapitalDraws,
      ownerCapitalSharesReduced,
      ownerTotalWithdrawals,
      linkedEmployee,
      ownerMonthlySalary,
      ownerSalaryDisbursements,
      ownerPaidSalariesTotal,
      netRetainedOrRemainingFromDistributions,
      totalOwnerFinancialBenefit,
    };
  }, [
    ownerShares,
    valuation,
    invoices,
    salesReturns,
    expenses,
    stockAdjustments,
    profitDistributions,
    partnerWithdrawals,
    employees,
    disbursements,
    settings.ownerEmployeeId,
    settings.ownerMonthlySalary,
  ]);

  const methodLabel = formatValuationMethodLabel(
    t,
    valuation.valuationMethod,
    valuation.valuationMidpointPercent
  );

  return (
    <div className="space-y-4">
      {/* Control Bar */}
      <div className="no-print bg-white rounded-xl border border-blue-100 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2">
          <Award className="w-4 h-4 text-emerald-600" />
          <div>
            <div className="font-extrabold text-slate-900">
              {t('ownerReport.barTitle', { name: ownerName })}
            </div>
            <div className="text-[11px] text-slate-500">
              {t('ownerReport.barSubtitle')}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenOwnerSettings}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:border-blue-300 text-slate-700 font-bold cursor-pointer"
          >
            <Settings className="w-4 h-4 text-blue-600" />
            <span>{t('ownerReport.editSettingsBtn')}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>{t('ownerReport.printBtn')}</span>
          </button>
        </div>
      </div>

      {/* Printable Owner Report */}
      <div
        data-paper="a4"
        className="printable-section bg-white rounded-2xl border border-blue-100 p-6 space-y-5"
      >
        {/* Masthead */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="space-y-1">
            <div className="text-xs font-extrabold text-emerald-700">{settings.storeName}</div>
            <h2 className="text-xl font-black text-slate-900">
              {t('ownerReport.sheetTitle')}
            </h2>
            <div className="text-xs text-slate-500">
              {t('ownerReport.sheetMeta', {
                date: formatDateArabic(new Date().toISOString()),
                method: methodLabel,
              })}
              {valuation.goodwillAmount > 0
                ? t('ownerReport.goodwillSuffix', {
                    amount: formatCurrency(valuation.goodwillAmount, currency),
                  })
                : ''}
            </div>
          </div>

          <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5 text-xs space-y-0.5">
            <div className="text-emerald-800 font-bold">{t('ownerReport.ownerBadge')}</div>
            <div className="text-sm font-black text-slate-900">{ownerName}</div>
            <div className="text-[11px] text-emerald-700 tabular-nums">
              {t('ownerReport.ownerSharesMeta', {
                shares: formatNumber(ownerShares),
                pct: `${formatNumber(Number(report.ownerPercent.toFixed(2)))}${pctSuffix}`,
              })}
            </div>
          </div>
        </div>

        {/* 4 Distinct Pillar Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          {/* Pillar 1: Owner Share of Profits */}
          <div className="rounded-xl border-2 border-emerald-200 bg-emerald-50/40 p-4 space-y-2.5">
            <div className="flex items-center justify-between border-b border-emerald-200/70 pb-2">
              <div className="flex items-center gap-2 font-black text-sm text-emerald-900">
                <Coins className="w-4 h-4 text-emerald-600" />
                <span>{t('ownerReport.pillar1Title', { num: formatNumber(1) })}</span>
              </div>
              <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold tabular-nums">
                {formatNumber(Number(report.ownerPercent.toFixed(2)))}
                {pctSuffix}
              </span>
            </div>

            <div className="flex justify-between py-1">
              <span className="text-slate-600">{t('ownerReport.pillar1NetProfit')}</span>
              <strong className="tabular-nums text-slate-900">
                {formatCurrency(report.storeNetOperatingProfit, currency)}
              </strong>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-600">
                {t('ownerReport.pillar1Theoretical', {
                  pct: `${formatNumber(Number(report.ownerPercent.toFixed(1)))}${pctSuffix}`,
                })}
              </span>
              <strong className="tabular-nums text-emerald-700">
                {formatCurrency(report.ownerTheoreticalProfitShare, currency)}
              </strong>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-600">{t('ownerReport.pillar1OfficialDist')}</span>
              <strong className="tabular-nums text-emerald-800">
                {formatCurrency(report.ownerPoolDistributions, currency)}
              </strong>
            </div>
            <div className="flex justify-between pt-2 border-t border-emerald-200/70 font-extrabold">
              <span className="text-slate-700">{t('ownerReport.pillar1TotalBalance')}</span>
              <span className="text-emerald-700 tabular-nums">
                {formatCurrency(ownerDistributedProfits, currency)}
              </span>
            </div>
          </div>

          {/* Pillar 2: Owner Equity / Shares */}
          <div className="rounded-xl border-2 border-blue-200 bg-blue-50/40 p-4 space-y-2.5">
            <div className="flex items-center justify-between border-b border-blue-200/70 pb-2">
              <div className="flex items-center gap-2 font-black text-sm text-blue-900">
                <PieChart className="w-4 h-4 text-blue-600" />
                <span>{t('ownerReport.pillar2Title', { num: formatNumber(2) })}</span>
              </div>
              <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-bold tabular-nums">
                {formatNumber(ownerShares)} {t('ownerReport.sharesUnit')}
              </span>
            </div>

            <div className="flex justify-between py-1">
              <span className="text-slate-600">{t('ownerReport.pillar2TotalShares')}</span>
              <strong className="tabular-nums text-slate-900">
                {formatNumber(Number(valuation.totalShares.toFixed(2)))}{' '}
                {t('ownerReport.sharesUnit')}
              </strong>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-600">{t('ownerReport.pillar2SharePrice')}</span>
              <strong className="tabular-nums text-blue-700">
                {formatCurrency(valuation.sharePrice, currency)}
              </strong>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-600">{t('ownerReport.pillar2CompanyEquity')}</span>
              <strong className="tabular-nums text-slate-900">
                {formatCurrency(valuation.companyEquity, currency)}
              </strong>
            </div>
            <div className="flex justify-between pt-2 border-t border-blue-200/70 font-black">
              <span className="text-blue-900">{t('ownerReport.pillar2OwnerValue')}</span>
              <span className="text-base text-blue-800 tabular-nums">
                {formatCurrency(report.ownerEquityValue, currency)}
              </span>
            </div>
          </div>

          {/* Pillar 3: Owner Personal Withdrawals */}
          <div className="rounded-xl border-2 border-amber-200 bg-amber-50/40 p-4 space-y-2.5">
            <div className="flex items-center justify-between border-b border-amber-200/70 pb-2">
              <div className="flex items-center gap-2 font-black text-sm text-amber-900">
                <Wallet className="w-4 h-4 text-amber-600" />
                <span>{t('ownerReport.pillar3Title', { num: formatNumber(3) })}</span>
              </div>
              <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold tabular-nums">
                {t('ownerReport.opsCount', {
                  count: formatNumber(report.ownerWithdrawalsList.length),
                })}
              </span>
            </div>

            <div className="flex justify-between py-1">
              <span className="text-slate-600">{t('ownerReport.pillar3ProfitDraws')}</span>
              <strong className="tabular-nums text-amber-800">
                {formatCurrency(report.ownerProfitDraws, currency)}
              </strong>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-600">{t('ownerReport.pillar3CapitalDraws')}</span>
              <strong className="tabular-nums text-rose-700">
                {formatCurrency(report.ownerCapitalDraws, currency)}
              </strong>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-600">{t('ownerReport.pillar3SharesReduced')}</span>
              <strong className="tabular-nums text-slate-800">
                {formatNumber(report.ownerCapitalSharesReduced)} {t('ownerReport.sharesUnit')}
              </strong>
            </div>
            <div className="flex justify-between pt-2 border-t border-amber-200/70 font-black">
              <span className="text-amber-950">{t('ownerReport.pillar3TotalDraws')}</span>
              <span className="text-base text-amber-800 tabular-nums">
                {formatCurrency(report.ownerTotalWithdrawals, currency)}
              </span>
            </div>
          </div>

          {/* Pillar 4: Owner Operating Salary */}
          <div className="rounded-xl border-2 border-indigo-200 bg-indigo-50/40 p-4 space-y-2.5">
            <div className="flex items-center justify-between border-b border-indigo-200/70 pb-2">
              <div className="flex items-center gap-2 font-black text-sm text-indigo-950">
                <Briefcase className="w-4 h-4 text-indigo-600" />
                <span>{t('ownerReport.pillar4Title', { num: formatNumber(4) })}</span>
              </div>
              <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 font-bold">
                {t('ownerReport.pillar4Badge')}
              </span>
            </div>

            <div className="flex justify-between py-1">
              <span className="text-slate-600">
                {t('ownerReport.pillar4LinkedEmployee')}
              </span>
              <strong className="text-slate-900">
                {report.linkedEmployee
                  ? report.linkedEmployee.name
                  : t('ownerReport.notLinkedEmployee')}
              </strong>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-600">
                {t('ownerReport.pillar4MonthlySalary')}
              </span>
              <strong className="tabular-nums text-indigo-800">
                {formatCurrency(report.ownerMonthlySalary, currency)}
              </strong>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-600">
                {t('ownerReport.pillar4PaymentsCount')}
              </span>
              <strong className="tabular-nums text-slate-900">
                {t('ownerReport.paymentsUnit', {
                  count: formatNumber(report.ownerSalaryDisbursements.length),
                })}
              </strong>
            </div>
            <div className="flex justify-between pt-2 border-t border-indigo-200/70 font-black">
              <span className="text-indigo-950">{t('ownerReport.pillar4TotalPaid')}</span>
              <span className="text-base text-indigo-800 tabular-nums">
                {formatCurrency(report.ownerPaidSalariesTotal, currency)}
              </span>
            </div>
          </div>
        </div>

        {/* Reconciliation Note & Summary Strip */}
        <div className="rounded-xl bg-slate-900 text-white p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
          <div>
            <div className="text-slate-400">{t('ownerReport.stripEquity')}</div>
            <div className="text-base font-black text-blue-300 tabular-nums mt-0.5">
              {formatCurrency(report.ownerEquityValue, currency)}
            </div>
          </div>
          <div>
            <div className="text-slate-400">{t('ownerReport.stripProfits')}</div>
            <div className="text-base font-black text-emerald-300 tabular-nums mt-0.5">
              {formatCurrency(report.ownerPoolDistributions, currency)}
            </div>
          </div>
          <div>
            <div className="text-slate-400">{t('ownerReport.stripSalaries')}</div>
            <div className="text-base font-black text-indigo-300 tabular-nums mt-0.5">
              {formatCurrency(report.ownerPaidSalariesTotal, currency)}
            </div>
          </div>
          <div>
            <div className="text-slate-400">{t('ownerReport.stripWithdrawals')}</div>
            <div className="text-base font-black text-amber-300 tabular-nums mt-0.5">
              -{formatCurrency(report.ownerTotalWithdrawals, currency)}
            </div>
          </div>
        </div>

        {/* Detailed Tables: Owner Withdrawals & Owner Salary Disbursements */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-100 font-extrabold text-amber-900">
              {t('ownerReport.withdrawalsTableTitle', {
                count: formatNumber(report.ownerWithdrawalsList.length),
              })}
            </div>
            {report.ownerWithdrawalsList.length === 0 ? (
              <div className="p-6 text-center text-slate-400">
                {t('ownerReport.withdrawalsEmpty')}
              </div>
            ) : (
              <table className="w-full text-start border-collapse">
                <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-3 text-start">{t('ownerReport.colDate')}</th>
                    <th className="py-2 px-3 text-start">{t('ownerReport.colType')}</th>
                    <th className="py-2 px-3 text-start">{t('ownerReport.colDesc')}</th>
                    <th className="py-2 px-3 text-end">{t('ownerReport.colAmount')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.ownerWithdrawalsList.map((w) => (
                    <tr key={w.id}>
                      <td className="py-2 px-3 text-slate-500 tabular-nums whitespace-nowrap">
                        {formatDateArabic(w.date)}
                      </td>
                      <td className="py-2 px-3 font-bold">
                        {w.drawFrom === 'profits'
                          ? t('ownerReport.fromProfits')
                          : t('ownerReport.fromCapital')}
                      </td>
                      <td className="py-2 px-3 text-slate-600">
                        {w.note ||
                          t('ownerReport.voucherRef', {
                            number: formatNumber(w.withdrawalNumber),
                          })}
                      </td>
                      <td className="py-2 px-3 text-end font-extrabold text-amber-800 tabular-nums">
                        {formatCurrency(w.amount, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-2.5 bg-indigo-50 border-b border-indigo-100 font-extrabold text-indigo-950">
              {t('ownerReport.salariesTableTitle', {
                count: formatNumber(report.ownerSalaryDisbursements.length),
              })}
            </div>
            {report.ownerSalaryDisbursements.length === 0 ? (
              <div className="p-6 text-center text-slate-400">
                {report.linkedEmployee
                  ? t('ownerReport.salariesEmptyLinked')
                  : t('ownerReport.salariesEmptyUnlinked')}
              </div>
            ) : (
              <table className="w-full text-start border-collapse">
                <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-3 text-start">{t('ownerReport.colDate')}</th>
                    <th className="py-2 px-3 text-start">{t('ownerReport.colMonth')}</th>
                    <th className="py-2 px-3 text-start">{t('ownerReport.colDesc')}</th>
                    <th className="py-2 px-3 text-end">{t('ownerReport.colNetPaid')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.ownerSalaryDisbursements.map((d) => (
                    <tr key={d.id}>
                      <td className="py-2 px-3 text-slate-500 tabular-nums whitespace-nowrap">
                        {formatDateArabic(d.date)}
                      </td>
                      <td className="py-2 px-3 font-mono font-bold text-slate-700">
                        {d.salaryMonth || '—'}
                      </td>
                      <td className="py-2 px-3 text-slate-600">{d.title}</td>
                      <td className="py-2 px-3 text-end font-extrabold text-indigo-700 tabular-nums">
                        {formatCurrency(d.amount, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
