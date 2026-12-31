import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  Calculator,
  CheckCircle2,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { Partner } from '../../types/store';
import { useI18n } from '../../i18n/I18nContext';
import { formatValuationMethodLabel } from '../../i18n/valuationLabel';
import { formatCurrency, formatNumber } from '../../utils/formatters';
import { roundMoney } from '../../utils/rounding';
import { CompanyValuationResult } from '../../utils/valuation';

interface WhatIfSimulatorTabProps {
  valuation: CompanyValuationResult;
  ownerName: string;
  ownerShares: number;
  partners: Partner[];
  currency: string;
  onCommitPartner: (payload: {
    name: string;
    phone: string;
    entryDate: string;
    paidAmount: number;
    depositToTreasury: boolean;
    notes: string;
  }) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const WhatIfSimulatorTab: React.FC<WhatIfSimulatorTabProps> = ({
  valuation,
  ownerName,
  ownerShares,
  partners,
  currency,
  onCommitPartner,
  onNotify,
}) => {
  const { t, dir } = useI18n();
  const pctSuffix = dir === 'rtl' ? '٪' : '%';
  const [simAmount, setSimAmount] = useState<number>(25000);
  const [simName, setSimName] = useState<string>('');
  const [simPhone, setSimPhone] = useState<string>('');
  const [simDate, setSimDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [depositToTreasury, setDepositToTreasury] = useState<boolean>(true);
  const [simNotes, setSimNotes] = useState<string>('');

  const sim = useMemo(() => {
    const activePartners = partners.filter((p) => p.status === 'active');
    const cleanAmount = Math.max(0, roundMoney(simAmount || 0));
    const sharePriceBefore = valuation.sharePrice;
    const totalSharesBefore = valuation.totalShares;

    const canEnter = sharePriceBefore > 0 && cleanAmount > 0 && totalSharesBefore > 0;
    const newPartnerShares = canEnter
      ? Number((cleanAmount / sharePriceBefore).toFixed(4))
      : 0;
    const totalSharesAfter = Number((totalSharesBefore + newPartnerShares).toFixed(4));
    const companyEquityAfter = roundMoney(
      valuation.companyEquity + (depositToTreasury ? cleanAmount : 0)
    );
    const sharePriceAfter =
      totalSharesAfter > 0 ? roundMoney(companyEquityAfter / totalSharesAfter) : 0;

    const newPartnerPctAfter =
      totalSharesAfter > 0 ? (newPartnerShares / totalSharesAfter) * 100 : 0;

    const rows = [
      {
        id: 'owner',
        name: ownerName,
        roleLabel: t('whatIfSimulator.ownerRole'),
        isNew: false,
        sharesBefore: ownerShares,
        sharesAfter: ownerShares,
        pctBefore: totalSharesBefore > 0 ? (ownerShares / totalSharesBefore) * 100 : 0,
        pctAfter: totalSharesAfter > 0 ? (ownerShares / totalSharesAfter) * 100 : 0,
        valueAfter: roundMoney(ownerShares * sharePriceAfter),
      },
      ...activePartners.map((p) => ({
        id: p.id,
        name: p.name,
        roleLabel: t('whatIfSimulator.currentPartnerRole'),
        isNew: false,
        sharesBefore: p.shares,
        sharesAfter: p.shares,
        pctBefore: totalSharesBefore > 0 ? (p.shares / totalSharesBefore) * 100 : 0,
        pctAfter: totalSharesAfter > 0 ? (p.shares / totalSharesAfter) * 100 : 0,
        valueAfter: roundMoney(p.shares * sharePriceAfter),
      })),
      ...(newPartnerShares > 0
        ? [
            {
              id: 'prospective-partner',
              name: simName.trim() || t('whatIfSimulator.defaultPartnerName'),
              roleLabel: t('whatIfSimulator.prospectivePartnerRole'),
              isNew: true,
              sharesBefore: 0,
              sharesAfter: newPartnerShares,
              pctBefore: 0,
              pctAfter: newPartnerPctAfter,
              valueAfter: roundMoney(newPartnerShares * sharePriceAfter),
            },
          ]
        : []),
    ];

    const sumPctBefore = rows.reduce((s, r) => s + r.pctBefore, 0);
    const sumPctAfter = rows.reduce((s, r) => s + r.pctAfter, 0);

    return {
      cleanAmount,
      canEnter,
      sharePriceBefore,
      sharePriceAfter,
      companyEquityAfter,
      newPartnerShares,
      newPartnerPctAfter,
      totalSharesBefore,
      totalSharesAfter,
      rows,
      sumPctBefore,
      sumPctAfter,
    };
  }, [valuation, ownerName, ownerShares, partners, simAmount, simName, depositToTreasury, t]);

  const handleCommit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!simName.trim()) {
      onNotify(t('whatIfSimulator.notifyMissingName'), 'error');
      return;
    }
    if (sim.cleanAmount <= 0) {
      onNotify(t('whatIfSimulator.notifyInvalidAmount'), 'error');
      return;
    }
    if (valuation.sharePrice <= 0) {
      onNotify(t('whatIfSimulator.notifyInvalidSharePrice'), 'error');
      return;
    }

    onCommitPartner({
      name: simName.trim(),
      phone: simPhone.trim(),
      entryDate: new Date(`${simDate}T12:00:00`).toISOString(),
      paidAmount: sim.cleanAmount,
      depositToTreasury,
      notes: simNotes.trim(),
    });
    setSimName('');
    setSimPhone('');
    setSimNotes('');
  };

  const methodLabel = formatValuationMethodLabel(
    t,
    valuation.valuationMethod,
    valuation.valuationMidpointPercent
  );

  return (
    <div className="space-y-4">
      {/* Unsaved Simulation Notice */}
      <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-amber-900 font-bold">
          <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
          <span>{t('whatIfSimulator.noticeText')}</span>
        </div>
        <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-white border border-amber-200 text-amber-800">
          {t('whatIfSimulator.valuationUsed', { method: methodLabel })}
          {valuation.goodwillAmount > 0
            ? t('whatIfSimulator.goodwillSuffix', {
                amount: formatCurrency(valuation.goodwillAmount, currency),
              })
            : ''}
        </span>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Simulation Form */}
        <form
          onSubmit={handleCommit}
          className="xl:col-span-5 bg-white rounded-xl border border-blue-100 p-4 space-y-3 text-xs"
        >
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <Calculator className="w-4 h-4 text-blue-600" />
            <h2 className="text-sm font-bold text-slate-900">
              {t('whatIfSimulator.formTitle')}
            </h2>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              {t('whatIfSimulator.proposedAmountLabel', { currency })}
            </label>
            <input
              type="number"
              min="1"
              step="100"
              value={simAmount || ''}
              onChange={(e) => setSimAmount(Math.max(0, Number(e.target.value) || 0))}
              placeholder={t('whatIfSimulator.proposedAmountPlaceholder')}
              className="w-full px-3 py-2.5 border-2 border-blue-200 focus:border-blue-600 rounded-xl text-base font-extrabold text-blue-800 tabular-nums focus:outline-none"
            />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {[10000, 25000, 50000, 100000].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setSimAmount(preset)}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 font-bold tabular-nums cursor-pointer"
                >
                  {formatNumber(preset)} {currency}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                {t('whatIfSimulator.partnerNameLabel')}
              </label>
              <input
                type="text"
                value={simName}
                onChange={(e) => setSimName(e.target.value)}
                placeholder={t('whatIfSimulator.partnerNamePlaceholder')}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                {t('whatIfSimulator.phoneLabel')}
              </label>
              <input
                type="text"
                value={simPhone}
                onChange={(e) => setSimPhone(e.target.value)}
                placeholder="010..."
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                {t('whatIfSimulator.expectedDateLabel')}
              </label>
              <input
                type="date"
                value={simDate}
                onChange={(e) => setSimDate(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                {t('whatIfSimulator.notesLabel')}
              </label>
              <input
                type="text"
                value={simNotes}
                onChange={(e) => setSimNotes(e.target.value)}
                placeholder={t('whatIfSimulator.notesPlaceholder')}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={depositToTreasury}
              onChange={(e) => setDepositToTreasury(e.target.checked)}
              className="rounded border-slate-300 text-blue-600"
            />
            <span>{t('whatIfSimulator.depositToTreasuryLabel')}</span>
          </label>

          {!sim.canEnter && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2 font-bold">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{t('whatIfSimulator.cannotEnterError')}</span>
            </div>
          )}

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500">
              {t('whatIfSimulator.unsavedHint')}
            </span>
            <button
              type="submit"
              disabled={!sim.canEnter}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white font-bold shadow-sm cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>{t('whatIfSimulator.commitBtn')}</span>
            </button>
          </div>
        </form>

        {/* Live Simulation Output Cards + Before/After Ownership Table */}
        <div className="xl:col-span-7 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white rounded-xl border border-blue-100 p-3.5 space-y-1">
              <div className="text-[11px] text-slate-500 font-semibold">
                {t('whatIfSimulator.kpiCurrentSharePrice')}
              </div>
              <div className="text-lg font-extrabold text-blue-700 tabular-nums">
                {formatCurrency(sim.sharePriceBefore, currency)}
              </div>
              <div className="text-[10px] text-slate-400 tabular-nums">
                {t('whatIfSimulator.kpiCompanyValue', {
                  amount: formatCurrency(valuation.companyEquity, currency),
                })}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-emerald-200 p-3.5 space-y-1">
              <div className="text-[11px] text-slate-500 font-semibold">
                {t('whatIfSimulator.kpiAcquiredShares')}
              </div>
              <div className="text-lg font-extrabold text-emerald-700 tabular-nums">
                {formatNumber(Number(sim.newPartnerShares.toFixed(4)))}{' '}
                {t('whatIfSimulator.sharesUnit')}
              </div>
              <div className="text-[10px] text-slate-400 tabular-nums">
                {t('whatIfSimulator.kpiAcquiredFormula')}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-indigo-200 p-3.5 space-y-1">
              <div className="text-[11px] text-slate-500 font-semibold">
                {t('whatIfSimulator.kpiPartnerPct')}
              </div>
              <div className="text-lg font-extrabold text-indigo-700 tabular-nums">
                {formatNumber(Number(sim.newPartnerPctAfter.toFixed(2)))}
                {pctSuffix}
              </div>
              <div className="text-[10px] text-slate-400 tabular-nums">
                {t('whatIfSimulator.kpiOutOfShares', {
                  count: formatNumber(Number(sim.totalSharesAfter.toFixed(2))),
                })}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-1">
              <div className="text-[11px] text-slate-500 font-semibold">
                {t('whatIfSimulator.kpiCompanyAfter')}
              </div>
              <div className="text-lg font-extrabold text-slate-900 tabular-nums">
                {formatCurrency(sim.companyEquityAfter, currency)}
              </div>
              <div className="text-[10px] text-slate-400 tabular-nums">
                {t('whatIfSimulator.kpiSharePriceAfter', {
                  amount: formatCurrency(sim.sharePriceAfter, currency),
                })}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-blue-100 overflow-hidden">
            <div className="px-4 py-3 bg-[#F4F8FF] border-b border-blue-100 flex items-center justify-between text-xs">
              <div className="font-extrabold text-slate-900 flex items-center gap-2">
                <ArrowLeftRight className="w-4 h-4 text-blue-600" />
                <span>{t('whatIfSimulator.tableTitle')}</span>
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>
                  {t('whatIfSimulator.tableSumCheck', {
                    pct: `${formatNumber(100)}${pctSuffix}`,
                  })}
                </span>
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs border-collapse">
                <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3 text-start">
                      {t('whatIfSimulator.colShareholder')}
                    </th>
                    <th className="py-2.5 px-3 text-center">
                      {t('whatIfSimulator.colShares')}
                    </th>
                    <th className="py-2.5 px-3 text-center">
                      {t('whatIfSimulator.colPctBefore')}
                    </th>
                    <th className="py-2.5 px-3 text-center">
                      {t('whatIfSimulator.colPctAfter')}
                    </th>
                    <th className="py-2.5 px-3 text-center">
                      {t('whatIfSimulator.colPctChange')}
                    </th>
                    <th className="py-2.5 px-3 text-center">
                      {t('whatIfSimulator.colValueAfter')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sim.rows.map((r) => {
                    const delta = r.pctAfter - r.pctBefore;
                    return (
                      <tr
                        key={r.id}
                        className={r.isNew ? 'bg-emerald-50/70' : 'hover:bg-slate-50'}
                      >
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-slate-900">{r.name}</div>
                          <div className="text-[10px] text-slate-500">{r.roleLabel}</div>
                        </td>
                        <td className="py-2.5 px-3 text-center font-bold tabular-nums">
                          {formatNumber(Number(r.sharesAfter.toFixed(2)))}{' '}
                          {t('whatIfSimulator.sharesUnit')}
                        </td>
                        <td className="py-2.5 px-3 text-center font-semibold text-slate-600 tabular-nums">
                          {formatNumber(Number(r.pctBefore.toFixed(2)))}
                          {pctSuffix}
                        </td>
                        <td className="py-2.5 px-3 text-center font-extrabold text-blue-700 tabular-nums">
                          {formatNumber(Number(r.pctAfter.toFixed(2)))}
                          {pctSuffix}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-center font-bold tabular-nums ${
                            delta > 0
                              ? 'text-emerald-700'
                              : delta < 0
                                ? 'text-amber-700'
                                : 'text-slate-500'
                          }`}
                        >
                          {delta > 0 ? '+' : ''}
                          {formatNumber(Number(delta.toFixed(2)))}
                          {pctSuffix}
                        </td>
                        <td className="py-2.5 px-3 text-center font-extrabold text-slate-900 tabular-nums">
                          {formatCurrency(r.valueAfter, currency)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="bg-slate-50 border-t-2 border-slate-200 font-extrabold text-slate-900">
                  <tr>
                    <td className="py-2.5 px-3">{t('whatIfSimulator.totalRow')}</td>
                    <td className="py-2.5 px-3 text-center tabular-nums">
                      {formatNumber(Number(sim.totalSharesAfter.toFixed(2)))}{' '}
                      {t('whatIfSimulator.sharesUnit')}
                    </td>
                    <td className="py-2.5 px-3 text-center tabular-nums">
                      {formatNumber(Number(sim.sumPctBefore.toFixed(2)))}
                      {pctSuffix}
                    </td>
                    <td className="py-2.5 px-3 text-center text-emerald-700 tabular-nums">
                      {formatNumber(Number(sim.sumPctAfter.toFixed(2)))}
                      {pctSuffix}
                    </td>
                    <td className="py-2.5 px-3 text-center">—</td>
                    <td className="py-2.5 px-3 text-center tabular-nums">
                      {formatCurrency(sim.companyEquityAfter, currency)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
