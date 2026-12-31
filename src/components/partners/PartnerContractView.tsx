import React, { useEffect, useState } from 'react';
import { FileText, Printer, Scale } from 'lucide-react';
import { Partner, StoreSettings } from '../../types/store';
import { useI18n } from '../../i18n/I18nContext';
import { formatValuationMethodLabel } from '../../i18n/valuationLabel';
import {
  formatCurrency,
  formatDateArabic,
  formatNumber,
} from '../../utils/formatters';
import { CompanyValuationResult } from '../../utils/valuation';

interface PartnerContractViewProps {
  partners: Partner[];
  selectedPartnerId: string;
  onSelectPartnerId: (id: string) => void;
  ownerName: string;
  valuation: CompanyValuationResult;
  settings: StoreSettings;
}

export const PartnerContractView: React.FC<PartnerContractViewProps> = ({
  partners,
  selectedPartnerId,
  onSelectPartnerId,
  ownerName,
  valuation,
  settings,
}) => {
  const { t, dir } = useI18n();
  const pctSuffix = dir === 'rtl' ? '٪' : '%';
  const currency = settings.currency || t('b3Common.defaultCurrency');
  const [contractPartnerId, setContractPartnerId] = useState<string>(
    selectedPartnerId || partners[0]?.id || ''
  );

  useEffect(() => {
    if (selectedPartnerId && partners.some((p) => p.id === selectedPartnerId)) {
      setContractPartnerId(selectedPartnerId);
    } else if (!contractPartnerId && partners.length > 0) {
      setContractPartnerId(partners[0].id);
    }
  }, [selectedPartnerId, partners, contractPartnerId]);

  const partner = partners.find((p) => p.id === contractPartnerId) || partners[0] || null;

  if (!partner) {
    return (
      <div className="bg-white rounded-xl border border-blue-100 p-10 text-center space-y-2">
        <FileText className="w-10 h-10 text-slate-300 mx-auto" />
        <div className="text-sm font-bold text-slate-700">
          {t('partnerContract.emptyTitle')}
        </div>
        <p className="text-xs text-slate-500">
          {t('partnerContract.emptyDesc')}
        </p>
      </div>
    );
  }

  const entryMethodLabel = formatValuationMethodLabel(
    t,
    partner.entryValuationMethod || 'cost',
    partner.entryValuationMidpointPercent
  );
  const entryGoodwill = partner.entryGoodwillAmount ?? 0;
  const entryCompanyValue =
    partner.entryCompanyValue !== undefined ? partner.entryCompanyValue : null;
  const entryInventoryValue =
    partner.entryInventoryValue !== undefined ? partner.entryInventoryValue : null;
  const currentOwnershipPct =
    partner.status === 'active' && valuation.totalShares > 0
      ? (partner.shares / valuation.totalShares) * 100
      : 0;

  return (
    <div className="space-y-4">
      {/* Control Bar */}
      <div className="no-print bg-white rounded-xl border border-blue-100 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2">
          <Scale className="w-4 h-4 text-blue-600" />
          <span className="font-bold text-slate-800">
            {t('partnerContract.selectPartnerLabel')}
          </span>
          <select
            value={partner.id}
            onChange={(e) => {
              setContractPartnerId(e.target.value);
              onSelectPartnerId(e.target.value);
            }}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-bold text-slate-900"
          >
            {partners.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} (
                {p.status === 'active'
                  ? t('partnerContract.statusActive')
                  : t('partnerContract.statusExited')}
                )
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-sm cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          <span>{t('partnerContract.printBtn')}</span>
        </button>
      </div>

      {/* Printable Contract Sheet */}
      <div
        data-paper="a4"
        className="printable-section bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 max-w-4xl mx-auto space-y-6 text-slate-900 shadow-sm"
      >
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-800 pb-4">
          <div className="space-y-1">
            <div className="text-xs font-extrabold text-blue-700">
              {settings.storeName}
            </div>
            <div className="text-xl font-black text-slate-900">
              {t('partnerContract.title')}
            </div>
            <div className="text-[11px] text-slate-500">
              {settings.storeSubtitle}
            </div>
            <div className="text-[11px] text-slate-500">
              {settings.address}
              {settings.phone
                ? t('partnerContract.phonePrefix', { phone: settings.phone })
                : ''}
              {settings.taxNumber
                ? t('partnerContract.taxPrefix', { tax: settings.taxNumber })
                : ''}
            </div>
          </div>

          <div className="text-end text-xs bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 space-y-1">
            <div className="text-slate-500">{t('partnerContract.refNumberLabel')}</div>
            <div className="font-mono font-extrabold text-slate-900">{partner.id}</div>
            <div className="text-[11px] text-slate-600">
              {t('partnerContract.entryDateLabel', {
                date: formatDateArabic(partner.entryDate),
              })}
            </div>
          </div>
        </div>

        {/* Parties */}
        <div className="space-y-2 text-xs leading-relaxed">
          <p className="font-bold text-slate-800">
            {t('partnerContract.preamble', {
              date: formatDateArabic(partner.entryDate),
            })}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1">
              <div className="text-[11px] font-extrabold text-blue-700">
                {t('partnerContract.partyOneTitle')}
              </div>
              <div className="text-sm font-black text-slate-900">{ownerName}</div>
              <div className="text-[11px] text-slate-600">
                {t('partnerContract.partyOneRep', { store: settings.storeName })}
              </div>
            </div>

            <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/40 space-y-1">
              <div className="text-[11px] font-extrabold text-emerald-700">
                {t('partnerContract.partyTwoTitle')}
              </div>
              <div className="text-sm font-black text-slate-900">{partner.name}</div>
              <div className="text-[11px] text-slate-600 tabular-nums">
                {t('partnerContract.partyTwoMeta', {
                  phone: partner.phone || t('partnerContract.notRegistered'),
                  status:
                    partner.status === 'active'
                      ? t('partnerContract.statusActiveFull')
                      : t('partnerContract.statusExitedFull'),
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Financial Terms & Valuation Snapshot */}
        <div className="space-y-2">
          <h3 className="text-sm font-black text-slate-900 border-s-4 border-blue-600 ps-2.5">
            {t('partnerContract.sectionOneTitle')}
          </h3>
          <div className="overflow-hidden rounded-xl border border-slate-200">
            <table className="w-full text-start text-xs border-collapse">
              <tbody className="divide-y divide-slate-200">
                <tr className="bg-slate-50/70">
                  <td className="py-2.5 px-3 font-bold text-slate-600 w-1/3">
                    {t('partnerContract.rowPaidAmount')}
                  </td>
                  <td className="py-2.5 px-3 font-black text-emerald-700 tabular-nums">
                    {formatCurrency(partner.paidAmount, currency)}
                  </td>
                  <td className="py-2.5 px-3 font-bold text-slate-600 w-1/4">
                    {t('partnerContract.rowEntrySharePrice')}
                  </td>
                  <td className="py-2.5 px-3 font-black text-blue-700 tabular-nums">
                    {formatCurrency(partner.entrySharePrice, currency)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 font-bold text-slate-600">
                    {t('partnerContract.rowShares')}
                  </td>
                  <td className="py-2.5 px-3 font-black text-slate-900 tabular-nums">
                    {formatNumber(Number(partner.shares.toFixed(4)))}{' '}
                    {t('partnerContract.sharesUnit')}
                  </td>
                  <td className="py-2.5 px-3 font-bold text-slate-600">
                    {t('partnerContract.rowCurrentPct')}
                  </td>
                  <td className="py-2.5 px-3 font-extrabold text-slate-900 tabular-nums">
                    {partner.status === 'active'
                      ? `${formatNumber(Number(currentOwnershipPct.toFixed(2)))}${pctSuffix}`
                      : t('partnerContract.exitedPct')}
                  </td>
                </tr>
                <tr className="bg-slate-50/70">
                  <td className="py-2.5 px-3 font-bold text-slate-600">
                    {t('partnerContract.rowEntryMethod')}
                  </td>
                  <td className="py-2.5 px-3 font-extrabold text-slate-900">
                    {entryMethodLabel}
                  </td>
                  <td className="py-2.5 px-3 font-bold text-slate-600">
                    {t('partnerContract.rowGoodwill')}
                  </td>
                  <td className="py-2.5 px-3 font-extrabold text-slate-900 tabular-nums">
                    {formatCurrency(entryGoodwill, currency)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 font-bold text-slate-600">
                    {t('partnerContract.rowCompanyValue')}
                  </td>
                  <td className="py-2.5 px-3 font-black text-blue-800 tabular-nums">
                    {entryCompanyValue !== null
                      ? formatCurrency(entryCompanyValue, currency)
                      : t('partnerContract.legacyUnrecorded')}
                  </td>
                  <td className="py-2.5 px-3 font-bold text-slate-600">
                    {t('partnerContract.rowInventoryValue')}
                  </td>
                  <td className="py-2.5 px-3 font-bold text-slate-800 tabular-nums">
                    {entryInventoryValue !== null
                      ? formatCurrency(entryInventoryValue, currency)
                      : '—'}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Terms */}
        <div className="space-y-2 text-xs leading-relaxed">
          <h3 className="text-sm font-black text-slate-900 border-s-4 border-emerald-600 ps-2.5">
            {t('partnerContract.sectionTwoTitle')}
          </h3>
          <ol className="list-decimal ps-5 space-y-1.5 text-slate-700">
            <li>{t('partnerContract.term1')}</li>
            <li>{t('partnerContract.term2')}</li>
            <li>{t('partnerContract.term3')}</li>
            <li>{t('partnerContract.term4')}</li>
          </ol>
          {partner.notes && (
            <div className="mt-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
              <span className="font-bold text-slate-700">
                {t('partnerContract.additionalNotes')}
              </span>
              <span className="text-slate-800">{partner.notes}</span>
            </div>
          )}
        </div>

        {/* Signatures */}
        <div className="pt-4 border-t border-slate-300 grid grid-cols-2 sm:grid-cols-4 gap-4 text-center text-xs">
          <div className="p-3 rounded-xl border border-dashed border-slate-300 space-y-8">
            <div className="font-extrabold text-slate-800">
              {t('partnerContract.sigPartyOne')}
            </div>
            <div className="text-[11px] text-slate-500 border-t border-slate-200 pt-1">
              {ownerName}
            </div>
          </div>
          <div className="p-3 rounded-xl border border-dashed border-slate-300 space-y-8">
            <div className="font-extrabold text-slate-800">
              {t('partnerContract.sigPartyTwo')}
            </div>
            <div className="text-[11px] text-slate-500 border-t border-slate-200 pt-1">
              {partner.name}
            </div>
          </div>
          <div className="p-3 rounded-xl border border-dashed border-slate-300 space-y-8">
            <div className="font-extrabold text-slate-800">
              {t('partnerContract.sigWitnessOne')}
            </div>
            <div className="text-[11px] text-slate-400 border-t border-slate-200 pt-1">
              {t('partnerContract.sigWitnessOneLine')}
            </div>
          </div>
          <div className="p-3 rounded-xl border border-dashed border-slate-300 space-y-8">
            <div className="font-extrabold text-slate-800">
              {t('partnerContract.sigWitnessTwo')}
            </div>
            <div className="text-[11px] text-slate-400 border-t border-slate-200 pt-1">
              {t('partnerContract.sigWitnessTwoLine')}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
