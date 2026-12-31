import React, { useEffect, useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  MessageCircle,
  Printer,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Partner,
  PartnerWithdrawal,
  ProfitDistribution,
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
import { WhatsAppSendModal } from '../WhatsAppSendModal';

interface PartnerStatementViewProps {
  partners: Partner[];
  selectedPartnerId: string;
  onSelectPartnerId: (id: string) => void;
  profitDistributions: ProfitDistribution[];
  partnerWithdrawals: PartnerWithdrawal[];
  valuation: CompanyValuationResult;
  settings: StoreSettings;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const PartnerStatementView: React.FC<PartnerStatementViewProps> = ({
  partners,
  selectedPartnerId,
  onSelectPartnerId,
  profitDistributions,
  partnerWithdrawals,
  valuation,
  settings,
  onNotify,
}) => {
  const { t, dir } = useI18n();
  const pctSuffix = dir === 'rtl' ? '٪' : '%';
  const currency = settings.currency || t('b3Common.defaultCurrency');
  const [stmtPartnerId, setStmtPartnerId] = useState<string>(
    selectedPartnerId || partners[0]?.id || ''
  );
  const [waOpen, setWaOpen] = useState(false);

  useEffect(() => {
    if (selectedPartnerId && partners.some((p) => p.id === selectedPartnerId)) {
      setStmtPartnerId(selectedPartnerId);
    } else if (!stmtPartnerId && partners.length > 0) {
      setStmtPartnerId(partners[0].id);
    }
  }, [selectedPartnerId, partners, stmtPartnerId]);

  const partner = partners.find((p) => p.id === stmtPartnerId) || partners[0] || null;

  const statement = useMemo(() => {
    if (!partner) return null;

    const isActive = partner.status === 'active';
    const entryMethodLabel = formatValuationMethodLabel(
      t,
      partner.entryValuationMethod || 'cost',
      partner.entryValuationMidpointPercent
    );

    const partnerDists = profitDistributions
      .map((d) => {
        const alloc = d.allocations.find((a) => a.partnerId === partner.id);
        return alloc && alloc.amount > 0
          ? {
              id: d.id,
              date: d.date,
              amount: roundMoney(alloc.amount),
              ownershipPercent: alloc.ownershipPercent,
              note: d.note || t('partnerStatement.defaultDistNote'),
            }
          : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const withdrawals = partnerWithdrawals.filter(
      (w) => w.personType === 'partner' && w.partnerId === partner.id
    );
    const profitWithdrawalsTotal = roundMoney(
      withdrawals
        .filter((w) => w.drawFrom === 'profits')
        .reduce((s, w) => s + w.amount, 0)
    );
    const capitalWithdrawalsTotal = roundMoney(
      withdrawals
        .filter((w) => w.drawFrom === 'capital')
        .reduce((s, w) => s + w.amount, 0)
    );
    const totalDistributedPool = roundMoney(
      partnerDists.reduce((s, d) => s + d.amount, 0)
    );

    // paidAmount on Partner is reduced when capital withdrawals occur, so original paid capital is reconstructed
    const originalPaidCapital = roundMoney(partner.paidAmount + capitalWithdrawalsTotal);
    const referenceSharePrice = isActive
      ? roundMoney(valuation.sharePrice)
      : roundMoney(partner.exitSharePrice ?? valuation.sharePrice);
    const sharePriceChange = roundMoney(referenceSharePrice - partner.entrySharePrice);
    const sharePriceChangePct =
      partner.entrySharePrice > 0
        ? roundMoney((sharePriceChange / partner.entrySharePrice) * 100)
        : 0;

    const currentStakeValue = isActive
      ? roundMoney(partner.shares * valuation.sharePrice)
      : roundMoney(partner.exitPayout || 0);
    const ownershipPercent =
      isActive && valuation.totalShares > 0
        ? roundMoney((partner.shares / valuation.totalShares) * 100)
        : 0;

    const capitalGain = roundMoney(currentStakeValue - partner.paidAmount);
    const totalProfitsCredited = roundMoney(
      Math.max(partner.distributedProfits, totalDistributedPool + profitWithdrawalsTotal)
    );
    const netFinancialPosition = roundMoney(
      currentStakeValue + totalProfitsCredited + capitalWithdrawalsTotal - originalPaidCapital
    );
    const roiPct =
      originalPaidCapital > 0
        ? roundMoney((netFinancialPosition / originalPaidCapital) * 100)
        : 0;

    // Chronological movement rows
    const movements: Array<{
      id: string;
      date: string;
      kind: 'entry' | 'distribution' | 'withdrawal_profit' | 'withdrawal_capital' | 'exit';
      label: string;
      details: string;
      amount: number;
      effect: string;
    }> = [
      {
        id: `entry-${partner.id}`,
        date: partner.entryDate,
        kind: 'entry' as const,
        label: t('partnerStatement.movEntryLabel'),
        details: t('partnerStatement.movEntryDetails', {
          price: formatCurrency(partner.entrySharePrice, currency),
          method: entryMethodLabel,
        }),
        amount: originalPaidCapital,
        effect: t('partnerStatement.movEntryEffect', {
          shares: formatNumber(
            Number((partner.shares + withdrawals.reduce((s, w) => s + (w.sharesReduced || 0), 0)).toFixed(2))
          ),
        }),
      },
      ...partnerDists.map((d) => ({
        id: `dist-${d.id}`,
        date: d.date,
        kind: 'distribution' as const,
        label: t('partnerStatement.movDistLabel'),
        details: t('partnerStatement.movDistDetails', {
          note: d.note,
          pct: `${formatNumber(Number(d.ownershipPercent.toFixed(2)))}${pctSuffix}`,
        }),
        amount: d.amount,
        effect: t('partnerStatement.movDistEffect'),
      })),
      ...withdrawals.map((w) => ({
        id: `wd-${w.id}`,
        date: w.date,
        kind:
          w.drawFrom === 'profits'
            ? ('withdrawal_profit' as const)
            : ('withdrawal_capital' as const),
        label:
          w.drawFrom === 'profits'
            ? t('partnerStatement.movWithdrawProfit')
            : t('partnerStatement.movWithdrawCapital'),
        details: t('partnerStatement.movWithdrawDetails', {
          number: formatNumber(w.withdrawalNumber),
          note: w.note ? ` — ${w.note}` : '',
        }),
        amount: -w.amount,
        effect:
          w.drawFrom === 'capital' && w.sharesReduced
            ? t('partnerStatement.movWithdrawCapitalEffect', {
                shares: formatNumber(Number(w.sharesReduced.toFixed(2))),
              })
            : t('partnerStatement.movWithdrawCashEffect'),
      })),
      ...(partner.status === 'exited' && partner.exitDate
        ? [
            {
              id: `exit-${partner.id}`,
              date: partner.exitDate,
              kind: 'exit' as const,
              label: t('partnerStatement.movExitLabel'),
              details: t('partnerStatement.movExitDetails', {
                price: formatCurrency(partner.exitSharePrice || 0, currency),
              }),
              amount: partner.exitPayout || 0,
              effect:
                partner.settlementMethod === 'liability'
                  ? t('partnerStatement.movExitLiability')
                  : t('partnerStatement.movExitTreasury'),
            },
          ]
        : []),
    ].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    const whatsappText = [
      t('partnerStatement.waTitle', { store: settings.storeName }),
      t('partnerStatement.waPartner', { name: partner.name }),
      t('partnerStatement.waEntryDate', { date: formatDateArabic(partner.entryDate) }),
      t('partnerStatement.waOriginalCapital', {
        amount: formatCurrency(originalPaidCapital, currency),
      }),
      t('partnerStatement.waCurrentShares', {
        shares: formatNumber(Number(partner.shares.toFixed(2))),
        pct: `${formatNumber(ownershipPercent)}${pctSuffix}`,
      }),
      t('partnerStatement.waSharePriceChange', {
        from: formatCurrency(partner.entrySharePrice, currency),
        to: formatCurrency(referenceSharePrice, currency),
        sign: sharePriceChange >= 0 ? '+' : '',
        pct: `${formatNumber(sharePriceChangePct)}${pctSuffix}`,
      }),
      t('partnerStatement.waCurrentStake', {
        amount: formatCurrency(currentStakeValue, currency),
      }),
      t('partnerStatement.waDistributedProfits', {
        amount: formatCurrency(totalDistributedPool, currency),
      }),
      t('partnerStatement.waTotalWithdrawals', {
        amount: formatCurrency(profitWithdrawalsTotal + capitalWithdrawalsTotal, currency),
      }),
      t('partnerStatement.waNetPosition', {
        sign: netFinancialPosition >= 0 ? '+' : '',
        amount: formatCurrency(netFinancialPosition, currency),
        roiSign: roiPct >= 0 ? '+' : '',
        roi: `${formatNumber(roiPct)}${pctSuffix}`,
      }),
    ].join('\n');

    return {
      isActive,
      entryMethodLabel,
      originalPaidCapital,
      referenceSharePrice,
      sharePriceChange,
      sharePriceChangePct,
      currentStakeValue,
      ownershipPercent,
      capitalGain,
      totalDistributedPool,
      profitWithdrawalsTotal,
      capitalWithdrawalsTotal,
      totalProfitsCredited,
      netFinancialPosition,
      roiPct,
      movements,
      whatsappText,
    };
  }, [partner, profitDistributions, partnerWithdrawals, valuation, currency, settings.storeName, t, pctSuffix]);

  if (!partner || !statement) {
    return (
      <div className="bg-white rounded-xl border border-blue-100 p-10 text-center space-y-2">
        <FileSpreadsheet className="w-10 h-10 text-slate-300 mx-auto" />
        <div className="text-sm font-bold text-slate-700">
          {t('partnerStatement.emptyTitle')}
        </div>
        <p className="text-xs text-slate-500">
          {t('partnerStatement.emptyDesc')}
        </p>
      </div>
    );
  }

  const priceUp = statement.sharePriceChange >= 0;
  const netUp = statement.netFinancialPosition >= 0;

  return (
    <div className="space-y-4">
      {/* Control Bar */}
      <div className="no-print bg-white rounded-xl border border-blue-100 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2">
          <Wallet className="w-4 h-4 text-blue-600" />
          <span className="font-bold text-slate-800">{t('partnerStatement.selectLabel')}</span>
          <select
            value={partner.id}
            onChange={(e) => {
              setStmtPartnerId(e.target.value);
              onSelectPartnerId(e.target.value);
            }}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-bold text-slate-900"
          >
            {partners.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} (
                {p.status === 'active'
                  ? t('partnerStatement.statusActive')
                  : t('partnerStatement.statusExited')}
                )
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>{t('partnerStatement.printBtn')}</span>
          </button>
          <button
            type="button"
            onClick={() => setWaOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
          >
            <MessageCircle className="w-4 h-4" />
            <span>{t('partnerStatement.whatsappBtn')}</span>
          </button>
        </div>
      </div>

      {/* Printable Account Statement */}
      <div
        data-paper="a4"
        className="printable-section bg-white rounded-2xl border border-blue-100 p-6 space-y-5"
      >
        {/* Masthead */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="space-y-1">
            <div className="text-xs font-extrabold text-blue-700">{settings.storeName}</div>
            <h2 className="text-xl font-black text-slate-900">
              {t('partnerStatement.sheetTitle')}
            </h2>
            <div className="text-xs text-slate-500">
              {t('partnerStatement.reportDate', {
                date: formatDateArabic(new Date().toISOString()),
              })}
            </div>
          </div>

          <div className="bg-[#F4F8FF] border border-blue-100 rounded-xl px-4 py-2.5 text-xs space-y-0.5">
            <div className="font-extrabold text-sm text-slate-900">{partner.name}</div>
            <div className="text-slate-600 tabular-nums">
              {t('partnerStatement.badgeMeta', {
                date: formatDateArabic(partner.entryDate),
                shares: formatNumber(Number(partner.shares.toFixed(2))),
                pct: `${formatNumber(statement.ownershipPercent)}${pctSuffix}`,
              })}
            </div>
            <div className="text-[11px] text-slate-500">
              {t('partnerStatement.entryValuationLabel', {
                method: statement.entryMethodLabel,
              })}
              {(partner.entryGoodwillAmount || 0) > 0
                ? t('partnerStatement.goodwillSuffix', {
                    amount: formatCurrency(partner.entryGoodwillAmount || 0, currency),
                  })
                : ''}
            </div>
          </div>
        </div>

        {/* 5 Financial Summary KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <div className="text-slate-500 font-semibold">
              {t('partnerStatement.kpiPaidCapital')}
            </div>
            <div className="text-base font-black text-slate-900 tabular-nums">
              {formatCurrency(statement.originalPaidCapital, currency)}
            </div>
            <div className="text-[11px] text-slate-500 tabular-nums">
              {t('partnerStatement.kpiRemaining', {
                amount: formatCurrency(partner.paidAmount, currency),
              })}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-1">
            <div className="text-emerald-800 font-semibold">
              {t('partnerStatement.kpiDistributedProfits')}
            </div>
            <div className="text-base font-black text-emerald-700 tabular-nums">
              {formatCurrency(statement.totalDistributedPool, currency)}
            </div>
            <div className="text-[11px] text-emerald-700/80 tabular-nums">
              {t('partnerStatement.kpiTotalCredited', {
                amount: formatCurrency(statement.totalProfitsCredited, currency),
              })}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-1">
            <div className="text-amber-900 font-semibold">
              {t('partnerStatement.kpiTotalWithdrawals')}
            </div>
            <div className="text-base font-black text-amber-800 tabular-nums">
              {formatCurrency(
                statement.profitWithdrawalsTotal + statement.capitalWithdrawalsTotal,
                currency
              )}
            </div>
            <div className="text-[11px] text-amber-800/80 tabular-nums">
              {t('partnerStatement.kpiWithdrawalsBreakdown', {
                profits: formatCurrency(statement.profitWithdrawalsTotal, currency),
                capital: formatCurrency(statement.capitalWithdrawalsTotal, currency),
              })}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 space-y-1">
            <div className="text-blue-900 font-semibold">
              {t('partnerStatement.kpiSharePriceChange')}
            </div>
            <div className="text-base font-black text-blue-800 tabular-nums">
              {formatCurrency(statement.referenceSharePrice, currency)}
            </div>
            <div
              className={`inline-flex items-center gap-1 text-[11px] font-bold tabular-nums ${
                priceUp ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              {priceUp ? (
                <TrendingUp className="w-3 h-3" />
              ) : (
                <TrendingDown className="w-3 h-3" />
              )}
              <span>
                {priceUp ? '+' : ''}
                {formatCurrency(statement.sharePriceChange, currency)} (
                {priceUp ? '+' : ''}
                {formatNumber(statement.sharePriceChangePct)}
                {pctSuffix})
              </span>
            </div>
          </div>

          <div
            className={`p-3.5 rounded-xl border-2 space-y-1 ${
              netUp
                ? 'bg-emerald-50 border-emerald-300'
                : 'bg-rose-50 border-rose-300'
            }`}
          >
            <div className="text-slate-700 font-bold">
              {t('partnerStatement.kpiNetPosition')}
            </div>
            <div
              className={`text-base font-black tabular-nums ${
                netUp ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              {netUp ? '+' : ''}
              {formatCurrency(statement.netFinancialPosition, currency)}
            </div>
            <div className="text-[11px] font-bold text-slate-600 tabular-nums">
              {t('partnerStatement.kpiStakeValueToday', {
                amount: formatCurrency(statement.currentStakeValue, currency),
                sign: statement.roiPct >= 0 ? '+' : '',
                roi: `${formatNumber(statement.roiPct)}${pctSuffix}`,
              })}
            </div>
          </div>
        </div>

        {/* Reconciliation Formula Breakdown */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="space-y-1.5">
            <div className="font-extrabold text-slate-900">
              {t('partnerStatement.summaryTitle')}
            </div>
            <div className="flex justify-between py-1 border-b border-slate-200/70">
              <span className="text-slate-600">
                {t('partnerStatement.sumCurrentValue', {
                  shares: formatNumber(Number(partner.shares.toFixed(2))),
                  price: formatCurrency(statement.referenceSharePrice, currency),
                })}
              </span>
              <strong className="tabular-nums text-blue-700">
                {formatCurrency(statement.currentStakeValue, currency)}
              </strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-200/70">
              <span className="text-slate-600">
                {t('partnerStatement.sumProfitsCredited')}
              </span>
              <strong className="tabular-nums text-emerald-700">
                {formatCurrency(statement.totalProfitsCredited, currency)}
              </strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-200/70">
              <span className="text-slate-600">
                {t('partnerStatement.sumCapitalWithdrawals')}
              </span>
              <strong className="tabular-nums text-amber-700">
                {formatCurrency(statement.capitalWithdrawalsTotal, currency)}
              </strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-200/70">
              <span className="text-slate-600">
                {t('partnerStatement.sumOriginalCapital')}
              </span>
              <strong className="tabular-nums text-slate-800">
                -{formatCurrency(statement.originalPaidCapital, currency)}
              </strong>
            </div>
            <div className="flex justify-between pt-1 font-black text-sm">
              <span>{t('partnerStatement.sumNetProfit')}</span>
              <span className={`tabular-nums ${netUp ? 'text-emerald-700' : 'text-rose-700'}`}>
                {netUp ? '+' : ''}
                {formatCurrency(statement.netFinancialPosition, currency)}
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="font-extrabold text-slate-900">
              {t('partnerStatement.shareEvalTitle')}
            </div>
            <div className="flex justify-between py-1 border-b border-slate-200/70">
              <span className="text-slate-600">{t('partnerStatement.evalEntryPrice')}</span>
              <strong className="tabular-nums">
                {formatCurrency(partner.entrySharePrice, currency)}
              </strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-200/70">
              <span className="text-slate-600">
                {statement.isActive
                  ? t('partnerStatement.evalCurrentPrice')
                  : t('partnerStatement.evalExitPrice')}
              </span>
              <strong className="tabular-nums text-blue-700">
                {formatCurrency(statement.referenceSharePrice, currency)}
              </strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-200/70">
              <span className="text-slate-600">{t('partnerStatement.evalCapitalGain')}</span>
              <strong
                className={`tabular-nums ${
                  statement.capitalGain >= 0 ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {statement.capitalGain >= 0 ? '+' : ''}
                {formatCurrency(statement.capitalGain, currency)}
              </strong>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-600">{t('partnerStatement.evalSavedMethod')}</span>
              <strong className="text-slate-800">{statement.entryMethodLabel}</strong>
            </div>
          </div>
        </div>

        {/* Chronological Ledger */}
        <div className="rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-2.5 bg-[#F4F8FF] border-b border-blue-100 font-extrabold text-xs text-slate-900">
            {t('partnerStatement.ledgerTitle', {
              count: formatNumber(statement.movements.length),
            })}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs border-collapse">
              <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3 text-start">{t('partnerStatement.colDate')}</th>
                  <th className="py-2.5 px-3 text-start">{t('partnerStatement.colType')}</th>
                  <th className="py-2.5 px-3 text-start">
                    {t('partnerStatement.colDetails')}
                  </th>
                  <th className="py-2.5 px-3 text-center">
                    {t('partnerStatement.colEffect')}
                  </th>
                  <th className="py-2.5 px-3 text-end">{t('partnerStatement.colAmount')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {statement.movements.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap tabular-nums">
                      {formatDateArabic(m.date)}
                    </td>
                    <td className="py-2.5 px-3 font-bold text-slate-900">{m.label}</td>
                    <td className="py-2.5 px-3 text-slate-600">{m.details}</td>
                    <td className="py-2.5 px-3 text-center font-semibold text-slate-700">
                      {m.effect}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-end font-extrabold tabular-nums ${
                        m.amount >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {m.amount >= 0 ? '+' : ''}
                      {formatCurrency(m.amount, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <WhatsAppSendModal
        open={waOpen}
        title={t('partnerStatement.waModalTitle', { name: partner.name })}
        initialPhone={partner.phone || ''}
        initialMessage={statement.whatsappText}
        onClose={() => setWaOpen(false)}
        onNotify={onNotify}
      />
    </div>
  );
};
