import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  Download,
  Eye,
  Plus,
  Printer,
  Search,
  Trash2,
  UserCheck,
  Wallet,
  X,
} from 'lucide-react';
import {
  Partner,
  PartnerWithdrawal,
  StoreSettings,
} from '../types/store';
import { useI18n } from '../i18n/I18nContext';
import { exportToExcel } from '../utils/excel';
import {
  formatCurrency,
  formatDateTimeArabic,
  formatNumber,
} from '../utils/formatters';
import { ConfirmModal } from './ConfirmModal';
import { InteractiveIconButton } from './InteractiveIconButton';
import { StoreLogo } from './StoreLogo';

interface PartnerWithdrawalsViewProps {
  withdrawals: PartnerWithdrawal[];
  partners: Partner[];
  ownerName: string;
  treasuryBalance: number;
  nextWithdrawalNumber: number;
  settings: StoreSettings;
  onCreateWithdrawal: (
    payload: Omit<PartnerWithdrawal, 'id' | 'withdrawalNumber' | 'createdBy'>
  ) => void;
  onDeleteWithdrawal: (id: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  onLogAction: (action: 'export', entity: string, details: string) => void;
}

export const PartnerWithdrawalsView: React.FC<PartnerWithdrawalsViewProps> = ({
  withdrawals,
  partners,
  ownerName,
  treasuryBalance,
  nextWithdrawalNumber,
  settings,
  onCreateWithdrawal,
  onDeleteWithdrawal,
  onNotify,
  onLogAction,
}) => {
  const { t, dir } = useI18n();
  const currency = settings.currency;
  const activePartners = useMemo(
    () => partners.filter((p) => p.status === 'active'),
    [partners]
  );

  const [search, setSearch] = useState('');
  const [drawFilter, setDrawFilter] = useState<'all' | 'profits' | 'capital'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [viewItem, setViewItem] = useState<PartnerWithdrawal | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PartnerWithdrawal | null>(null);

  // Modal fields
  const [personType, setPersonType] = useState<'owner' | 'partner'>('owner');
  const [partnerId, setPartnerId] = useState<string>(activePartners[0]?.id || '');
  const [drawFrom, setDrawFrom] = useState<'profits' | 'capital'>('profits');
  const [amount, setAmount] = useState<number>(0);
  const [note, setNote] = useState('');

  const totals = useMemo(() => {
    const ownerTotal = withdrawals
      .filter((w) => w.personType === 'owner')
      .reduce((s, w) => s + w.amount, 0);
    const partnerTotal = withdrawals
      .filter((w) => w.personType === 'partner')
      .reduce((s, w) => s + w.amount, 0);
    const fromProfits = withdrawals
      .filter((w) => w.drawFrom === 'profits')
      .reduce((s, w) => s + w.amount, 0);
    const fromCapital = withdrawals
      .filter((w) => w.drawFrom === 'capital')
      .reduce((s, w) => s + w.amount, 0);
    return { ownerTotal, partnerTotal, fromProfits, fromCapital };
  }, [withdrawals]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return withdrawals.filter((w) => {
      const mDraw = drawFilter === 'all' || w.drawFrom === drawFilter;
      const mQ =
        !q ||
        w.personName.toLowerCase().includes(q) ||
        (w.note || '').toLowerCase().includes(q) ||
        String(w.withdrawalNumber).includes(q);
      return mDraw && mQ;
    });
  }, [withdrawals, search, drawFilter]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (amount <= 0) {
      onNotify(t('partnerWithdrawals.errInvalidAmount'), 'error');
      return;
    }
    if (amount > treasuryBalance) {
      onNotify(t('partnerWithdrawals.errInsufficientTreasury'), 'error');
      return;
    }

    let personName = ownerName || t('partnerWithdrawals.ownerRole');
    let selectedPartnerId: string | undefined;

    if (personType === 'partner') {
      const partner = activePartners.find((p) => p.id === partnerId);
      if (!partner) {
        onNotify(t('partnerWithdrawals.errSelectPartner'), 'error');
        return;
      }
      if (drawFrom === 'capital' && amount >= partner.paidAmount) {
        onNotify(t('partnerWithdrawals.errFullCapital'), 'error');
        return;
      }
      personName = partner.name;
      selectedPartnerId = partner.id;
    }

    onCreateWithdrawal({
      date: new Date().toISOString(),
      personType,
      partnerId: selectedPartnerId,
      personName,
      drawFrom,
      amount,
      note: note.trim() || undefined,
    });

    setAmount(0);
    setNote('');
    setModalOpen(false);
  };

  const handleExport = () => {
    const rows = filtered.map((w) => ({
      [t('partnerWithdrawals.excelColNo')]: w.withdrawalNumber,
      [t('partnerWithdrawals.excelColDate')]: formatDateTimeArabic(w.date),
      [t('partnerWithdrawals.excelColBeneficiary')]: w.personName,
      [t('partnerWithdrawals.excelColRole')]:
        w.personType === 'owner'
          ? t('partnerWithdrawals.ownerRole')
          : t('partnerWithdrawals.partnerRole'),
      [t('partnerWithdrawals.excelColSource')]:
        w.drawFrom === 'profits'
          ? t('partnerWithdrawals.fromProfits')
          : t('partnerWithdrawals.fromCapital'),
      [t('partnerWithdrawals.excelColAmount')]: w.amount,
      [t('partnerWithdrawals.excelColNotes')]: w.note || '-',
    }));
    exportToExcel(
      rows,
      t('partnerWithdrawals.excelSheetName'),
      `partner-withdrawals-${new Date().toISOString().slice(0, 10)}.xlsx`,
      dir === 'rtl'
    );
    onLogAction(
      'export',
      t('partnerWithdrawals.logEntity'),
      t('partnerWithdrawals.logExport', { count: filtered.length })
    );
    onNotify(t('partnerWithdrawals.exportSuccess'));
  };

  return (
    <div className="flex flex-col h-full space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {t('partnerWithdrawals.title')}
          </h1>
          <p className="text-xs text-slate-500">
            {t('partnerWithdrawals.subtitle')}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (activePartners[0] && !partnerId) setPartnerId(activePartners[0].id);
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-sm cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{t('partnerWithdrawals.newBtn')}</span>
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white p-3.5 rounded-xl border border-blue-100">
          <div className="text-[11px] text-slate-500 flex items-center gap-1">
            <UserCheck className="w-3.5 h-3.5 text-blue-600" />
            <span>{t('partnerWithdrawals.kpiOwnerTotal')}</span>
          </div>
          <div className="text-lg font-extrabold text-slate-900 tabular-nums mt-0.5">
            {formatCurrency(totals.ownerTotal, currency)}
          </div>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-blue-100">
          <div className="text-[11px] text-slate-500 flex items-center gap-1">
            <ArrowDownLeft className="w-3.5 h-3.5 text-indigo-600" />
            <span>{t('partnerWithdrawals.kpiPartnerTotal')}</span>
          </div>
          <div className="text-lg font-extrabold text-indigo-700 tabular-nums mt-0.5">
            {formatCurrency(totals.partnerTotal, currency)}
          </div>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-blue-100">
          <div className="text-[11px] text-slate-500">
            {t('partnerWithdrawals.kpiFromProfits')}
          </div>
          <div className="text-lg font-extrabold text-emerald-700 tabular-nums mt-0.5">
            {formatCurrency(totals.fromProfits, currency)}
          </div>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-blue-100">
          <div className="text-[11px] text-slate-500 flex items-center gap-1">
            <Wallet className="w-3.5 h-3.5 text-amber-600" />
            <span>{t('partnerWithdrawals.kpiTreasuryAvailable')}</span>
          </div>
          <div className="text-lg font-extrabold text-blue-700 tabular-nums mt-0.5">
            {formatCurrency(treasuryBalance, currency)}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-blue-100 p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative w-64">
            <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('partnerWithdrawals.searchPlaceholder')}
              className="w-full ps-9 pe-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
            />
          </div>
          <select
            value={drawFilter}
            onChange={(e) => setDrawFilter(e.target.value as 'all' | 'profits' | 'capital')}
            className="px-3 py-1.5 border border-slate-200 rounded-lg bg-white font-semibold"
          >
            <option value="all">{t('partnerWithdrawals.filterAll')}</option>
            <option value="profits">{t('partnerWithdrawals.filterProfits')}</option>
            <option value="capital">{t('partnerWithdrawals.filterCapital')}</option>
          </select>
        </div>

        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-slate-700 bg-white border border-slate-200 hover:border-blue-300 rounded-lg cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>{t('partnerWithdrawals.exportExcel')}</span>
        </button>
      </div>

      <div className="flex-1 min-h-0 bg-white rounded-xl border border-blue-100 flex flex-col overflow-hidden">
        <div className="flex-1 overflow-auto desktop-scroll">
          <table className="w-full text-start border-collapse text-xs">
            <thead className="bg-[#F4F8FF] text-slate-600 font-bold sticky top-0 border-b border-blue-100">
              <tr>
                <th className="py-2.5 px-4 text-start">{t('partnerWithdrawals.colVoucherNo')}</th>
                <th className="py-2.5 px-4 text-start">{t('partnerWithdrawals.colBeneficiary')}</th>
                <th className="py-2.5 px-4 text-start">{t('partnerWithdrawals.colRole')}</th>
                <th className="py-2.5 px-4 text-start">{t('partnerWithdrawals.colSource')}</th>
                <th className="py-2.5 px-4 text-start">{t('partnerWithdrawals.colAmount')}</th>
                <th className="py-2.5 px-4 text-start">{t('partnerWithdrawals.colDate')}</th>
                <th className="py-2.5 px-4 text-start">{t('partnerWithdrawals.colNotes')}</th>
                <th className="py-2.5 px-4 text-center">{t('partnerWithdrawals.colActions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    {t('partnerWithdrawals.empty')}
                  </td>
                </tr>
              ) : (
                filtered.map((w) => (
                  <tr key={w.id} className="hover:bg-blue-50/40">
                    <td className="py-2.5 px-4 font-bold text-blue-700 tabular-nums">
                      #{formatNumber(w.withdrawalNumber)}
                    </td>
                    <td className="py-2.5 px-4 font-bold text-slate-900">{w.personName}</td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                          w.personType === 'owner'
                            ? 'bg-blue-50 text-blue-700'
                            : 'bg-indigo-50 text-indigo-700'
                        }`}
                      >
                        {w.personType === 'owner'
                          ? t('partnerWithdrawals.ownerRole')
                          : t('partnerWithdrawals.partnerRole')}
                      </span>
                    </td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                          w.drawFrom === 'profits'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {w.drawFrom === 'profits'
                          ? t('partnerWithdrawals.fromProfits')
                          : t('partnerWithdrawals.fromCapital')}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 font-extrabold text-rose-600 tabular-nums">
                      {formatCurrency(w.amount, currency)}
                    </td>
                    <td className="py-2.5 px-4 text-slate-500 tabular-nums">
                      {formatDateTimeArabic(w.date)}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">{w.note || '-'}</td>
                    <td className="py-2.5 px-4">
                      <div className="flex items-center justify-center gap-1">
                        <InteractiveIconButton
                          onClick={() => setViewItem(w)}
                          title={t('partnerWithdrawals.viewTitle')}
                          className="w-7 h-7 rounded-lg text-blue-600 hover:bg-blue-100"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </InteractiveIconButton>
                        <InteractiveIconButton
                          onClick={() => setDeleteTarget(w)}
                          title={t('partnerWithdrawals.deleteTitle')}
                          rippleColor="bg-rose-400/40"
                          className="w-7 h-7 rounded-lg text-rose-500 hover:bg-rose-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </InteractiveIconButton>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Withdrawal Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {t('partnerWithdrawals.modalTitle', {
                  number: formatNumber(nextWithdrawalNumber),
                })}
              </h3>
              <InteractiveIconButton
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
              >
                <X className="w-4 h-4" />
              </InteractiveIconButton>
            </div>
            <form onSubmit={handleCreate} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {t('partnerWithdrawals.beneficiaryLabel')}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPersonType('owner')}
                    className={`py-2 rounded-lg font-bold border cursor-pointer ${
                      personType === 'owner'
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    {t('partnerWithdrawals.ownerBtn', { name: ownerName })}
                  </button>
                  <button
                    type="button"
                    disabled={activePartners.length === 0}
                    onClick={() => {
                      setPersonType('partner');
                      if (!partnerId && activePartners[0]) setPartnerId(activePartners[0].id);
                    }}
                    className={`py-2 rounded-lg font-bold border cursor-pointer disabled:opacity-40 ${
                      personType === 'partner'
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    {t('partnerWithdrawals.activePartnerBtn')}
                  </button>
                </div>
              </div>

              {personType === 'partner' && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {t('partnerWithdrawals.selectPartnerLabel')}
                  </label>
                  <select
                    value={partnerId}
                    onChange={(e) => setPartnerId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-semibold"
                  >
                    {activePartners.map((p) => (
                      <option key={p.id} value={p.id}>
                        {t('partnerWithdrawals.partnerOptionMeta', {
                          name: p.name,
                          shares: formatNumber(p.shares),
                        })}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {t('partnerWithdrawals.deductAccountLabel')}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDrawFrom('profits')}
                    className={`py-2 rounded-lg font-bold border cursor-pointer ${
                      drawFrom === 'profits'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    {t('partnerWithdrawals.fromProfitsBtn')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDrawFrom('capital')}
                    className={`py-2 rounded-lg font-bold border cursor-pointer ${
                      drawFrom === 'capital'
                        ? 'border-amber-600 bg-amber-50 text-amber-700'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    {t('partnerWithdrawals.fromCapitalBtn')}
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {t('partnerWithdrawals.amountLabel', {
                    currency,
                    available: formatCurrency(treasuryBalance, currency),
                  })}
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  max={Math.max(1, treasuryBalance)}
                  step="0.5"
                  value={amount || ''}
                  onChange={(e) => setAmount(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-extrabold text-rose-600 tabular-nums"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t('partnerWithdrawals.noteLabel')}
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={t('partnerWithdrawals.notePlaceholder')}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  {t('partnerWithdrawals.cancelBtn')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                >
                  {t('partnerWithdrawals.submitBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Voucher Modal */}
      {viewItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-2xl w-full max-w-md overflow-hidden">
            <div className="no-print px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {t('partnerWithdrawals.modalTitle', {
                  number: formatNumber(viewItem.withdrawalNumber),
                })}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-bold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{t('partnerWithdrawals.printBtn')}</span>
                </button>
                <InteractiveIconButton
                  onClick={() => setViewItem(null)}
                  className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
                >
                  <X className="w-4 h-4" />
                </InteractiveIconButton>
              </div>
            </div>

            <div className="p-6 printable-section space-y-4 text-xs">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div className="flex items-center gap-2.5">
                  <StoreLogo logoUrl={settings.logoUrl} className="w-10 h-10" />
                  <div>
                    <div className="font-extrabold text-sm text-slate-900">{settings.storeName}</div>
                    <div className="text-slate-500">{settings.phone}</div>
                  </div>
                </div>
                <div className="text-end">
                  <div className="font-extrabold text-blue-700 text-sm">
                    {t('partnerWithdrawals.voucherDocTitle')}
                  </div>
                  <div className="tabular-nums text-slate-500">
                    #{formatNumber(viewItem.withdrawalNumber)}
                  </div>
                </div>
              </div>

              <div className="bg-slate-50 p-4 rounded-xl space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-500">
                    {t('partnerWithdrawals.voucherBeneficiary')}
                  </span>
                  <span className="font-bold text-slate-900">
                    {viewItem.personName} (
                    {viewItem.personType === 'owner'
                      ? t('partnerWithdrawals.ownerRole')
                      : t('partnerWithdrawals.partnerRole')}
                    )
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">
                    {t('partnerWithdrawals.voucherSource')}
                  </span>
                  <span className="font-bold">
                    {viewItem.drawFrom === 'profits'
                      ? t('partnerWithdrawals.fromProfits')
                      : t('partnerWithdrawals.fromCapital')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">
                    {t('partnerWithdrawals.voucherDate')}
                  </span>
                  <span className="font-bold tabular-nums">
                    {formatDateTimeArabic(viewItem.date)}
                  </span>
                </div>
                <div className="flex justify-between text-base font-extrabold text-rose-700 pt-2 border-t border-slate-200">
                  <span>{t('partnerWithdrawals.voucherAmount')}</span>
                  <span className="tabular-nums">
                    {formatCurrency(viewItem.amount, currency)}
                  </span>
                </div>
                {viewItem.note && (
                  <div className="text-slate-500 pt-1">
                    {t('partnerWithdrawals.voucherNote', { note: viewItem.note })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={deleteTarget !== null}
        title={t('partnerWithdrawals.deleteModalTitle')}
        message={
          deleteTarget
            ? t('partnerWithdrawals.deleteModalMsg', {
                number: formatNumber(deleteTarget.withdrawalNumber),
              })
            : ''
        }
        onConfirm={() => {
          if (deleteTarget) onDeleteWithdrawal(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
