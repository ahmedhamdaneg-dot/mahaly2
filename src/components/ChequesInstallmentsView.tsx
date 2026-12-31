import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Download,
  Eye,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  ChequeRecord,
  Customer,
  InstallmentEntry,
  InstallmentPlan,
  Invoice,
  StoreSettings,
} from '../types/store';
import { exportToExcel } from '../utils/excel';
import {
  formatCurrency,
  formatDateArabic,
  formatNumber,
} from '../utils/formatters';
import { ConfirmModal } from './ConfirmModal';
import { InteractiveIconButton } from './InteractiveIconButton';
import { StoreLogo } from './StoreLogo';
import { useUnsavedChangesGuard } from '../utils/navigationGuard';
import { useI18n } from '../i18n/I18nContext';

interface ChequesInstallmentsViewProps {
  cheques: ChequeRecord[];
  installmentPlans: InstallmentPlan[];
  customers: Customer[];
  invoices: Invoice[];
  nextInstallmentPlanNumber: number;
  settings: StoreSettings;
  onAddCheque: (payload: Omit<ChequeRecord, 'id' | 'createdBy'>) => void;
  onCollectCheque: (chequeId: string) => void;
  onBounceCheque: (chequeId: string) => void;
  onDeleteCheque: (chequeId: string) => void;
  onCreateInstallmentPlan: (
    payload: Omit<InstallmentPlan, 'id' | 'planNumber' | 'createdBy'>
  ) => void;
  onPayInstallment: (planId: string, installmentId: string, amount: number) => void;
  onDeleteInstallmentPlan: (planId: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  onLogAction: (action: 'export', entity: string, details: string) => void;
}

const CHEQUE_STATUS_META: Record<ChequeRecord['status'], { labelKey: string; style: string }> = {
  pending: { labelKey: 'cheques.statusPending', style: 'bg-amber-50 text-amber-700' },
  collected: { labelKey: 'cheques.statusCollected', style: 'bg-emerald-50 text-emerald-700' },
  bounced: { labelKey: 'cheques.statusBounced', style: 'bg-rose-50 text-rose-700' },
};

export const ChequesInstallmentsView: React.FC<ChequesInstallmentsViewProps> = ({
  cheques,
  installmentPlans,
  customers,
  invoices,
  nextInstallmentPlanNumber,
  settings,
  onAddCheque,
  onCollectCheque,
  onBounceCheque,
  onDeleteCheque,
  onCreateInstallmentPlan,
  onPayInstallment,
  onDeleteInstallmentPlan,
  onNotify,
  onLogAction,
}) => {
  const { t, dir } = useI18n();
  const currency = settings.currency;
  const todayIso = new Date().toISOString().slice(0, 10);

  const [subTab, setSubTab] = useState<'cheques' | 'installments'>('cheques');

  // Cheques state
  const [chequeSearch, setChequeSearch] = useState('');
  const [chequeDirectionFilter, setChequeDirectionFilter] = useState<'all' | 'incoming' | 'outgoing'>('all');
  const [chequeStatusFilter, setChequeStatusFilter] = useState<'all' | ChequeRecord['status']>('all');
  const [chequeModalOpen, setChequeModalOpen] = useState(false);
  const [deleteChequeTarget, setDeleteChequeTarget] = useState<ChequeRecord | null>(null);

  const [chequeNumber, setChequeNumber] = useState('');
  const [bankName, setBankName] = useState('');
  const [direction, setDirection] = useState<'incoming' | 'outgoing'>('incoming');
  const [partyId, setPartyId] = useState<string>('');
  const [partyName, setPartyName] = useState<string>('');
  const [chequeAmount, setChequeAmount] = useState<number>(0);
  const [issueDate, setIssueDate] = useState<string>(todayIso);
  const [dueDate, setDueDate] = useState<string>(
    new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
  );
  const [alertDaysBefore, setAlertDaysBefore] = useState<number>(3);
  const [chequeNotes, setChequeNotes] = useState('');

  // Installments state
  const [planSearch, setPlanSearch] = useState('');
  const [planModalOpen, setPlanModalOpen] = useState(false);

  useUnsavedChangesGuard(chequeModalOpen || planModalOpen);
  const [selectedPlan, setSelectedPlan] = useState<InstallmentPlan | null>(null);
  const [deletePlanTarget, setDeletePlanTarget] = useState<InstallmentPlan | null>(null);
  const [payTarget, setPayTarget] = useState<{ plan: InstallmentPlan; entry: InstallmentEntry } | null>(null);
  const [payAmount, setPayAmount] = useState<number>(0);

  const retailCustomers = useMemo(
    () => customers.filter((c) => c.type !== 'supplier'),
    [customers]
  );
  const suppliers = useMemo(
    () => customers.filter((c) => c.type === 'supplier'),
    [customers]
  );

  const [planCustomerId, setPlanCustomerId] = useState<string>(retailCustomers[0]?.id || '');
  const [planInvoiceId, setPlanInvoiceId] = useState<string>('');
  const [planTotalAmount, setPlanTotalAmount] = useState<number>(0);
  const [planDownPayment, setPlanDownPayment] = useState<number>(0);
  const [planCount, setPlanCount] = useState<number>(4);
  const [planFrequency, setPlanFrequency] = useState<'monthly' | 'weekly'>('monthly');
  const [planStartDate, setPlanStartDate] = useState<string>(
    new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
  );
  const [planNotes, setPlanNotes] = useState('');

  // Due-soon cheques calculation
  const dueSoonCheques = useMemo(() => {
    const todayMs = new Date(`${todayIso}T00:00:00`).getTime();
    return cheques.filter((c) => {
      if (c.status !== 'pending') return false;
      const dueMs = new Date(`${c.dueDate.slice(0, 10)}T00:00:00`).getTime();
      const diffDays = Math.ceil((dueMs - todayMs) / 86400000);
      return diffDays <= (c.alertDaysBefore || 3);
    });
  }, [cheques, todayIso]);

  const filteredCheques = useMemo(() => {
    const q = chequeSearch.trim().toLowerCase();
    return cheques.filter((c) => {
      const mDir = chequeDirectionFilter === 'all' || c.direction === chequeDirectionFilter;
      const mStatus = chequeStatusFilter === 'all' || c.status === chequeStatusFilter;
      const mQ =
        !q ||
        c.chequeNumber.toLowerCase().includes(q) ||
        c.bankName.toLowerCase().includes(q) ||
        c.partyName.toLowerCase().includes(q);
      return mDir && mStatus && mQ;
    });
  }, [cheques, chequeSearch, chequeDirectionFilter, chequeStatusFilter]);

  const chequeStats = useMemo(() => {
    const incomingPending = cheques
      .filter((c) => c.direction === 'incoming' && c.status === 'pending')
      .reduce((s, c) => s + c.amount, 0);
    const outgoingPending = cheques
      .filter((c) => c.direction === 'outgoing' && c.status === 'pending')
      .reduce((s, c) => s + c.amount, 0);
    const collectedTotal = cheques
      .filter((c) => c.status === 'collected')
      .reduce((s, c) => s + c.amount, 0);
    const bouncedCount = cheques.filter((c) => c.status === 'bounced').length;
    return { incomingPending, outgoingPending, collectedTotal, bouncedCount };
  }, [cheques]);

  const handleSaveCheque = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chequeNumber.trim() || !bankName.trim() || !partyName.trim() || chequeAmount <= 0) {
      onNotify(t('cheques.errChequeRequired'), 'error');
      return;
    }

    onAddCheque({
      chequeNumber: chequeNumber.trim(),
      bankName: bankName.trim(),
      direction,
      partyId: partyId || null,
      partyName: partyName.trim(),
      amount: chequeAmount,
      issueDate,
      dueDate,
      alertDaysBefore: Math.max(0, alertDaysBefore),
      status: 'pending',
      notes: chequeNotes.trim() || undefined,
    });

    setChequeNumber('');
    setBankName('');
    setChequeAmount(0);
    setChequeNotes('');
    setChequeModalOpen(false);
  };

  // Enrich installment entries with live overdue detection
  const enrichedPlans = useMemo(() => {
    return installmentPlans.map((plan) => {
      const normalizedEntries = plan.installments.map((entry) => {
        const isOverdue = entry.status !== 'paid' && entry.dueDate.slice(0, 10) < todayIso;
        return {
          ...entry,
          status: isOverdue ? ('overdue' as const) : entry.status,
        };
      });
      const paidTotal =
        plan.downPayment + normalizedEntries.reduce((s, i) => s + i.paidAmount, 0);
      const remainingTotal = Math.max(0, Number((plan.totalAmount - paidTotal).toFixed(2)));
      const overdueCount = normalizedEntries.filter((i) => i.status === 'overdue').length;
      return {
        ...plan,
        installments: normalizedEntries,
        paidTotal,
        remainingTotal,
        overdueCount,
      };
    });
  }, [installmentPlans, todayIso]);

  const filteredPlans = useMemo(() => {
    const q = planSearch.trim().toLowerCase();
    return enrichedPlans.filter(
      (p) =>
        !q ||
        p.customerName.toLowerCase().includes(q) ||
        String(p.planNumber).includes(q)
    );
  }, [enrichedPlans, planSearch]);

  const activeViewingPlan = useMemo(
    () => (selectedPlan ? enrichedPlans.find((p) => p.id === selectedPlan.id) || null : null),
    [selectedPlan, enrichedPlans]
  );

  const handleCreatePlan = (e: React.FormEvent) => {
    e.preventDefault();
    const customer = retailCustomers.find((c) => c.id === planCustomerId);
    if (!customer) {
      onNotify(t('cheques.errSelectCustomer'), 'error');
      return;
    }
    if (planTotalAmount <= 0 || planCount < 1) {
      onNotify(t('cheques.errPlanAmountCount'), 'error');
      return;
    }
    const safeDown = Math.min(Math.max(0, planDownPayment), planTotalAmount);
    const financed = Number((planTotalAmount - safeDown).toFixed(2));
    if (financed <= 0) {
      onNotify(t('cheques.errFinancedPositive'), 'error');
      return;
    }

    const perInstallment = Number((financed / planCount).toFixed(2));
    const entries: InstallmentEntry[] = [];
    let running = 0;

    for (let i = 0; i < planCount; i++) {
      const d = new Date(`${planStartDate}T00:00:00`);
      if (planFrequency === 'monthly') {
        d.setMonth(d.getMonth() + i);
      } else {
        d.setDate(d.getDate() + i * 7);
      }
      const dueStr = d.toISOString().slice(0, 10);
      const amount =
        i === planCount - 1
          ? Number((financed - running).toFixed(2))
          : perInstallment;
      running += amount;
      entries.push({
        id: `inst-${Date.now()}-${i + 1}`,
        installmentNo: i + 1,
        dueDate: dueStr,
        amount,
        paidAmount: 0,
        status: dueStr < todayIso ? 'overdue' : 'pending',
      });
    }

    const linkedInv = invoices.find((inv) => inv.id === planInvoiceId);

    onCreateInstallmentPlan({
      customerId: customer.id,
      customerName: customer.name,
      invoiceId: linkedInv?.id || null,
      invoiceNumber: linkedInv?.invoiceNumber,
      totalAmount: planTotalAmount,
      downPayment: safeDown,
      installmentsCount: planCount,
      frequency: planFrequency,
      startDate: planStartDate,
      installments: entries,
      status: 'active',
      notes: planNotes.trim() || undefined,
    });

    setPlanModalOpen(false);
    setPlanTotalAmount(0);
    setPlanDownPayment(0);
    setPlanNotes('');
  };

  const handleExportCheques = () => {
    const rows = filteredCheques.map((c) => ({
      [t('cheques.colExcelChequeNo')]: c.chequeNumber,
      [t('cheques.colExcelBank')]: c.bankName,
      [t('cheques.colExcelType')]:
        c.direction === 'incoming'
          ? t('cheques.dirIncomingLong')
          : t('cheques.dirOutgoingLong'),
      [t('cheques.colExcelParty')]: c.partyName,
      [t('cheques.colExcelAmount')]: c.amount,
      [t('cheques.colExcelIssueDate')]: formatDateArabic(c.issueDate),
      [t('cheques.colExcelDueDate')]: formatDateArabic(c.dueDate),
      [t('cheques.colExcelStatus')]: t(CHEQUE_STATUS_META[c.status].labelKey),
    }));
    exportToExcel(
      rows,
      t('cheques.sheetCheques'),
      `cheques-${todayIso}.xlsx`,
      dir === 'rtl'
    );
    onLogAction(
      'export',
      t('cheques.logEntityCheques'),
      t('cheques.logExportCheques', { count: filteredCheques.length })
    );
    onNotify(t('cheques.exportChequesSuccess'));
  };

  const handleExportPlans = () => {
    const rows = filteredPlans.map((p) => ({
      [t('cheques.colExcelPlanNo')]: p.planNumber,
      [t('cheques.colExcelCustomer')]: p.customerName,
      [t('cheques.colExcelTotal')]: p.totalAmount,
      [t('cheques.colExcelDownPayment')]: p.downPayment,
      [t('cheques.colExcelPaid')]: p.paidTotal,
      [t('cheques.colExcelRemaining')]: p.remainingTotal,
      [t('cheques.colExcelOverdue')]: p.overdueCount,
      [t('cheques.colExcelStatus')]:
        p.status === 'completed'
          ? t('cheques.planCompletedShort')
          : t('cheques.planActive'),
    }));
    exportToExcel(
      rows,
      t('cheques.sheetInstallments'),
      `installment-plans-${todayIso}.xlsx`,
      dir === 'rtl'
    );
    onLogAction(
      'export',
      t('cheques.logEntityInstallments'),
      t('cheques.logExportPlans', { count: filteredPlans.length })
    );
    onNotify(t('cheques.exportPlansSuccess'));
  };

  return (
    <div className="flex flex-col h-full space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{t('cheques.title')}</h1>
          <p className="text-xs text-slate-500">
            {t('cheques.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white border border-blue-100 rounded-lg text-xs">
          <button
            type="button"
            onClick={() => setSubTab('cheques')}
            className={`px-3.5 py-1.5 font-bold rounded-md cursor-pointer ${
              subTab === 'cheques' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t('cheques.tabCheques', { count: formatNumber(cheques.length) })}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('installments')}
            className={`px-3.5 py-1.5 font-bold rounded-md cursor-pointer ${
              subTab === 'installments' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t('cheques.tabInstallments', { count: formatNumber(installmentPlans.length) })}
          </button>
        </div>
      </div>

      {subTab === 'cheques' ? (
        <div className="flex-1 min-h-0 flex flex-col space-y-3">
          {dueSoonCheques.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  {t('cheques.dueSoonBanner', { count: formatNumber(dueSoonCheques.length) })}
                </span>
              </div>
              <span className="font-semibold text-amber-800">
                {t('cheques.nearestDue', {
                  date: formatDateArabic(dueSoonCheques[0].dueDate),
                  party: dueSoonCheques[0].partyName,
                })}
              </span>
            </div>
          )}

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white p-3.5 rounded-xl border border-blue-100">
              <div className="text-[11px] text-slate-500">{t('cheques.kpiIncomingPending')}</div>
              <div className="text-lg font-extrabold text-blue-700 tabular-nums mt-0.5">
                {formatCurrency(chequeStats.incomingPending, currency)}
              </div>
            </div>
            <div className="bg-white p-3.5 rounded-xl border border-blue-100">
              <div className="text-[11px] text-slate-500">{t('cheques.kpiOutgoingPending')}</div>
              <div className="text-lg font-extrabold text-amber-700 tabular-nums mt-0.5">
                {formatCurrency(chequeStats.outgoingPending, currency)}
              </div>
            </div>
            <div className="bg-white p-3.5 rounded-xl border border-blue-100">
              <div className="text-[11px] text-slate-500">{t('cheques.kpiCollectedTotal')}</div>
              <div className="text-lg font-extrabold text-emerald-700 tabular-nums mt-0.5">
                {formatCurrency(chequeStats.collectedTotal, currency)}
              </div>
            </div>
            <div className="bg-white p-3.5 rounded-xl border border-blue-100">
              <div className="text-[11px] text-slate-500">{t('cheques.kpiBouncedCount')}</div>
              <div className="text-lg font-extrabold text-rose-600 tabular-nums mt-0.5">
                {t('cheques.chequeCountUnit', { count: formatNumber(chequeStats.bouncedCount) })}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-blue-100 p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative w-60">
                <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={chequeSearch}
                  onChange={(e) => setChequeSearch(e.target.value)}
                  placeholder={t('cheques.searchChequePlaceholder')}
                  className="w-full ps-9 pe-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              <select
                value={chequeDirectionFilter}
                onChange={(e) => setChequeDirectionFilter(e.target.value as 'all' | 'incoming' | 'outgoing')}
                className="px-3 py-1.5 border border-slate-200 rounded-lg bg-white font-semibold"
              >
                <option value="all">{t('cheques.dirAll')}</option>
                <option value="incoming">{t('cheques.dirIncoming')}</option>
                <option value="outgoing">{t('cheques.dirOutgoing')}</option>
              </select>
              <select
                value={chequeStatusFilter}
                onChange={(e) => setChequeStatusFilter(e.target.value as 'all' | ChequeRecord['status'])}
                className="px-3 py-1.5 border border-slate-200 rounded-lg bg-white font-semibold"
              >
                <option value="all">{t('cheques.statusAll')}</option>
                <option value="pending">{t('cheques.statusFilterPending')}</option>
                <option value="collected">{t('cheques.statusFilterCollected')}</option>
                <option value="bounced">{t('cheques.statusFilterBounced')}</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportCheques}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-slate-700 bg-white border border-slate-200 hover:border-blue-300 rounded-lg cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{t('cheques.exportExcel')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDirection('incoming');
                  setPartyId(retailCustomers[0]?.id || '');
                  setPartyName(retailCustomers[0]?.name || '');
                  setChequeModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{t('cheques.addCheque')}</span>
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 bg-white rounded-xl border border-blue-100 flex flex-col overflow-hidden">
            <div className="flex-1 overflow-auto desktop-scroll">
              <table className="w-full text-start border-collapse text-xs">
                <thead className="bg-[#F4F8FF] text-slate-600 font-bold sticky top-0 border-b border-blue-100">
                  <tr>
                    <th className="py-2.5 px-4">{t('cheques.colChequeNo')}</th>
                    <th className="py-2.5 px-4">{t('cheques.colType')}</th>
                    <th className="py-2.5 px-4">{t('cheques.colParty')}</th>
                    <th className="py-2.5 px-4">{t('cheques.colBank')}</th>
                    <th className="py-2.5 px-4">{t('cheques.colAmount')}</th>
                    <th className="py-2.5 px-4">{t('cheques.colDueDate')}</th>
                    <th className="py-2.5 px-4">{t('cheques.colStatus')}</th>
                    <th className="py-2.5 px-4 text-center">{t('cheques.colActions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredCheques.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-400">
                        {t('cheques.emptyCheques')}
                      </td>
                    </tr>
                  ) : (
                    filteredCheques.map((c) => {
                      const badge = CHEQUE_STATUS_META[c.status];
                      const isDueAlert = dueSoonCheques.some((x) => x.id === c.id);
                      return (
                        <tr
                          key={c.id}
                          className={isDueAlert ? 'bg-amber-50/40 hover:bg-amber-50' : 'hover:bg-blue-50/40'}
                        >
                          <td className="py-2.5 px-4 font-mono font-bold text-slate-900">
                            {c.chequeNumber}
                          </td>
                          <td className="py-2.5 px-4">
                            <span
                              className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                                c.direction === 'incoming'
                                  ? 'bg-blue-50 text-blue-700'
                                  : 'bg-indigo-50 text-indigo-700'
                              }`}
                            >
                              {c.direction === 'incoming'
                                ? t('cheques.dirIncomingBadge')
                                : t('cheques.dirOutgoingBadge')}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 font-bold text-slate-900">{c.partyName}</td>
                          <td className="py-2.5 px-4 text-slate-600">{c.bankName}</td>
                          <td className="py-2.5 px-4 font-extrabold text-slate-900 tabular-nums">
                            {formatCurrency(c.amount, currency)}
                          </td>
                          <td className="py-2.5 px-4 tabular-nums">
                            <span className={isDueAlert ? 'text-amber-700 font-bold' : 'text-slate-600'}>
                              {formatDateArabic(c.dueDate)}
                            </span>
                            {isDueAlert && (
                              <span className="ms-1.5 text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-bold">
                                {t('cheques.dueSoonBadge')}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-4">
                            <span className={`px-2 py-0.5 rounded font-bold text-[11px] ${badge.style}`}>
                              {t(badge.labelKey)}
                            </span>
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="flex items-center justify-center gap-1">
                              {c.status === 'pending' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => onCollectCheque(c.id)}
                                    title={t('cheques.collectTitle')}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] cursor-pointer"
                                  >
                                    <CheckCircle2 className="w-3 h-3" />
                                    <span>
                                      {c.direction === 'incoming'
                                        ? t('cheques.actionCollect')
                                        : t('cheques.actionPayOut')}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onBounceCheque(c.id)}
                                    title={t('cheques.bounceTitle')}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-[11px] cursor-pointer"
                                  >
                                    <XCircle className="w-3 h-3" />
                                    <span>{t('cheques.actionBounce')}</span>
                                  </button>
                                </>
                              )}
                              <InteractiveIconButton
                                onClick={() => setDeleteChequeTarget(c)}
                                title={t('cheques.deleteChequeTitle')}
                                rippleColor="bg-rose-400/40"
                                className="w-7 h-7 rounded-lg text-rose-500 hover:bg-rose-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </InteractiveIconButton>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        /* Installment Plans Tab */
        <div className="flex-1 min-h-0 flex flex-col space-y-3">
          <div className="bg-white rounded-xl border border-blue-100 p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="relative w-64">
              <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={planSearch}
                onChange={(e) => setPlanSearch(e.target.value)}
                placeholder={t('cheques.searchPlanPlaceholder')}
                className="w-full ps-9 pe-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportPlans}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-slate-700 bg-white border border-slate-200 hover:border-blue-300 rounded-lg cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{t('cheques.exportExcel')}</span>
              </button>
              <button
                type="button"
                onClick={() => setPlanModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{t('cheques.addPlan')}</span>
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 bg-white rounded-xl border border-blue-100 flex flex-col overflow-hidden">
            <div className="flex-1 overflow-auto desktop-scroll">
              <table className="w-full text-start border-collapse text-xs">
                <thead className="bg-[#F4F8FF] text-slate-600 font-bold sticky top-0 border-b border-blue-100">
                  <tr>
                    <th className="py-2.5 px-4">{t('cheques.colPlanNo')}</th>
                    <th className="py-2.5 px-4">{t('cheques.colCustomer')}</th>
                    <th className="py-2.5 px-4">{t('cheques.colTotal')}</th>
                    <th className="py-2.5 px-4">{t('cheques.colPaid')}</th>
                    <th className="py-2.5 px-4">{t('cheques.colRemaining')}</th>
                    <th className="py-2.5 px-4 text-center">{t('cheques.colInstallments')}</th>
                    <th className="py-2.5 px-4">{t('cheques.colStatus')}</th>
                    <th className="py-2.5 px-4 text-center">{t('cheques.colPlanActions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPlans.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-400">
                        {t('cheques.emptyPlans')}
                      </td>
                    </tr>
                  ) : (
                    filteredPlans.map((p) => (
                      <tr key={p.id} className="hover:bg-blue-50/40">
                        <td className="py-2.5 px-4 font-bold text-blue-700 tabular-nums">
                          #{formatNumber(p.planNumber)}
                        </td>
                        <td className="py-2.5 px-4 font-bold text-slate-900">
                          {p.customerName}
                          {p.invoiceNumber && (
                            <div className="text-[10px] text-slate-400 font-normal">
                              {t('cheques.invoiceNoPrefix', { number: formatNumber(p.invoiceNumber) })}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-4 font-bold tabular-nums">
                          {formatCurrency(p.totalAmount, currency)}
                        </td>
                        <td className="py-2.5 px-4 font-bold text-emerald-700 tabular-nums">
                          {formatCurrency(p.paidTotal, currency)}
                        </td>
                        <td className="py-2.5 px-4 font-extrabold text-amber-700 tabular-nums">
                          {formatCurrency(p.remainingTotal, currency)}
                        </td>
                        <td className="py-2.5 px-4 text-center tabular-nums">
                          <span className="font-bold">
                            {formatNumber(p.installments.filter((i) => i.status === 'paid').length)} /{' '}
                            {formatNumber(p.installmentsCount)}
                          </span>
                          {p.overdueCount > 0 && (
                            <span className="ms-1.5 px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold">
                              {t('cheques.overdueCountBadge', { count: formatNumber(p.overdueCount) })}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-4">
                          <span
                            className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                              p.status === 'completed'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-blue-50 text-blue-700'
                            }`}
                          >
                            {p.status === 'completed'
                              ? t('cheques.planCompleted')
                              : t('cheques.planActive')}
                          </span>
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => setSelectedPlan(p)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-[11px] cursor-pointer"
                            >
                              <Eye className="w-3 h-3" />
                              <span>{t('cheques.viewScheduleAndPay')}</span>
                            </button>
                            <InteractiveIconButton
                              onClick={() => setDeletePlanTarget(p)}
                              title={t('cheques.deletePlanTitle')}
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
        </div>
      )}

      {/* Add Cheque Modal */}
      {chequeModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-blue-600" />
                <h3 className="text-sm font-bold text-slate-900">{t('cheques.chequeModalTitle')}</h3>
              </div>
              <InteractiveIconButton
                onClick={() => setChequeModalOpen(false)}
                className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
              >
                <X className="w-4 h-4" />
              </InteractiveIconButton>
            </div>
            <form onSubmit={handleSaveCheque} className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDirection('incoming');
                    setPartyId(retailCustomers[0]?.id || '');
                    setPartyName(retailCustomers[0]?.name || '');
                  }}
                  className={`py-2 rounded-lg font-bold border cursor-pointer ${
                    direction === 'incoming'
                      ? 'border-blue-600 bg-blue-50 text-blue-700'
                      : 'border-slate-200 text-slate-600'
                  }`}
                >
                  {t('cheques.incomingOption')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDirection('outgoing');
                    setPartyId(suppliers[0]?.id || '');
                    setPartyName(suppliers[0]?.name || '');
                  }}
                  className={`py-2 rounded-lg font-bold border cursor-pointer ${
                    direction === 'outgoing'
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                      : 'border-slate-200 text-slate-600'
                  }`}
                >
                  {t('cheques.outgoingOption')}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{t('cheques.colChequeNo')}</label>
                  <input
                    type="text"
                    required
                    value={chequeNumber}
                    onChange={(e) => setChequeNumber(e.target.value)}
                    placeholder="CHK-10293"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{t('cheques.labelBankDrawn')}</label>
                  <input
                    type="text"
                    required
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder={t('cheques.bankPlaceholder')}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {direction === 'incoming' ? t('cheques.labelCustomer') : t('cheques.labelSupplier')}
                </label>
                <select
                  value={partyId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setPartyId(id);
                    const list = direction === 'incoming' ? retailCustomers : suppliers;
                    const match = list.find((p) => p.id === id);
                    if (match) setPartyName(match.name);
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">{t('cheques.otherPartyOption')}</option>
                  {(direction === 'incoming' ? retailCustomers : suppliers).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{t('cheques.labelPartyName')}</label>
                  <input
                    type="text"
                    required
                    value={partyName}
                    onChange={(e) => setPartyName(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {t('cheques.labelAmountCurrency', { currency })}
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="0.5"
                    value={chequeAmount || ''}
                    onChange={(e) => setChequeAmount(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-bold tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{t('cheques.labelIssueDate')}</label>
                  <input
                    type="date"
                    value={issueDate}
                    onChange={(e) => setIssueDate(e.target.value)}
                    className="w-full px-2 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{t('cheques.colDueDate')}</label>
                  <input
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-2 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{t('cheques.labelAlertDays')}</label>
                  <input
                    type="number"
                    min="0"
                    max="30"
                    value={alertDaysBefore}
                    onChange={(e) => setAlertDaysBefore(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2 py-2 border border-slate-200 rounded-lg font-bold tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('cheques.labelNotes')}</label>
                <input
                  type="text"
                  value={chequeNotes}
                  onChange={(e) => setChequeNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setChequeModalOpen(false)}
                  className="px-4 py-2 font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  {t('cheques.cancel')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                >
                  {t('cheques.saveCheque')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Installment Plan Modal */}
      {planModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-blue-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  {t('cheques.planModalTitle', { number: formatNumber(nextInstallmentPlanNumber) })}
                </h3>
              </div>
              <InteractiveIconButton
                onClick={() => setPlanModalOpen(false)}
                className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
              >
                <X className="w-4 h-4" />
              </InteractiveIconButton>
            </div>
            <form onSubmit={handleCreatePlan} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">{t('cheques.labelCustomer')}</label>
                <select
                  required
                  value={planCustomerId}
                  onChange={(e) => setPlanCustomerId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-semibold"
                >
                  <option value="">{t('cheques.chooseCustomer')}</option>
                  {retailCustomers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {t('cheques.customerBalanceOption', {
                        name: c.name,
                        balance: formatCurrency(c.balance, currency),
                      })}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('cheques.labelLinkInvoice')}</label>
                <select
                  value={planInvoiceId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setPlanInvoiceId(id);
                    const inv = invoices.find((x) => x.id === id);
                    if (inv) {
                      setPlanCustomerId(inv.customerId || planCustomerId);
                      setPlanTotalAmount(inv.remainingAmount || inv.total);
                    }
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">{t('cheques.noLinkedInvoice')}</option>
                  {invoices
                    .filter((inv) => !planCustomerId || inv.customerId === planCustomerId)
                    .map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {t('cheques.linkedInvoiceOption', {
                          number: formatNumber(inv.invoiceNumber),
                          customer: inv.customerName,
                          total: formatCurrency(inv.total, currency),
                        })}
                      </option>
                    ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {t('cheques.labelTotalAmount', { currency })}
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={planTotalAmount || ''}
                    onChange={(e) => setPlanTotalAmount(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {t('cheques.labelDownPayment', { currency })}
                  </label>
                  <input
                    type="number"
                    min="0"
                    max={planTotalAmount}
                    value={planDownPayment || ''}
                    onChange={(e) => setPlanDownPayment(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-bold tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{t('cheques.labelPlanCount')}</label>
                  <input
                    type="number"
                    min="1"
                    max="60"
                    value={planCount}
                    onChange={(e) => setPlanCount(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full px-2.5 py-2 border border-slate-200 rounded-lg font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{t('cheques.labelFrequency')}</label>
                  <select
                    value={planFrequency}
                    onChange={(e) => setPlanFrequency(e.target.value as 'monthly' | 'weekly')}
                    className="w-full px-2 py-2 border border-slate-200 rounded-lg bg-white font-semibold"
                  >
                    <option value="monthly">{t('cheques.freqMonthly')}</option>
                    <option value="weekly">{t('cheques.freqWeekly')}</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{t('cheques.labelFirstInstallment')}</label>
                  <input
                    type="date"
                    required
                    value={planStartDate}
                    onChange={(e) => setPlanStartDate(e.target.value)}
                    className="w-full px-2 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              {planTotalAmount > planDownPayment && planCount > 0 && (
                <div className="bg-blue-50 border border-blue-100 rounded-xl p-2.5 text-blue-900 font-semibold flex justify-between">
                  <span>{t('cheques.approxInstallmentValue')}</span>
                  <span className="font-extrabold tabular-nums">
                    {formatCurrency((planTotalAmount - planDownPayment) / planCount, currency)}
                  </span>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('cheques.labelNotes')}</label>
                <input
                  type="text"
                  value={planNotes}
                  onChange={(e) => setPlanNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPlanModalOpen(false)}
                  className="px-4 py-2 font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  {t('cheques.cancel')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                >
                  {t('cheques.createSchedule')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Installment Plan Schedule Modal */}
      {activeViewingPlan && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-2xl w-full max-w-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="no-print px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {t('cheques.scheduleModalTitle', {
                  number: formatNumber(activeViewingPlan.planNumber),
                  customer: activeViewingPlan.customerName,
                })}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-bold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{t('cheques.printSchedule')}</span>
                </button>
                <InteractiveIconButton
                  onClick={() => setSelectedPlan(null)}
                  className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
                >
                  <X className="w-4 h-4" />
                </InteractiveIconButton>
              </div>
            </div>

            <div className="p-6 printable-section space-y-4 text-xs overflow-y-auto desktop-scroll">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div className="flex items-center gap-2.5">
                  <StoreLogo logoUrl={settings.logoUrl} className="w-10 h-10" />
                  <div>
                    <div className="font-extrabold text-sm text-slate-900">{settings.storeName}</div>
                    <div className="text-slate-500">{settings.phone}</div>
                  </div>
                </div>
                <div className="text-end">
                  <div className="font-extrabold text-blue-700 text-sm">{t('cheques.scheduleDocTitle')}</div>
                  <div className="text-slate-500">{activeViewingPlan.customerName}</div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 bg-slate-50 p-3 rounded-xl">
                <div>
                  <div className="text-slate-500">{t('cheques.scheduleTotal')}</div>
                  <div className="font-extrabold text-slate-900 tabular-nums">
                    {formatCurrency(activeViewingPlan.totalAmount, currency)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">{t('cheques.schedulePaidWithDown')}</div>
                  <div className="font-extrabold text-emerald-700 tabular-nums">
                    {formatCurrency(activeViewingPlan.paidTotal, currency)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">{t('cheques.scheduleRemaining')}</div>
                  <div className="font-extrabold text-amber-700 tabular-nums">
                    {formatCurrency(activeViewingPlan.remainingTotal, currency)}
                  </div>
                </div>
              </div>

              <table className="w-full text-start border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2">{t('cheques.colInstallment')}</th>
                    <th className="py-2">{t('cheques.colExcelDueDate')}</th>
                    <th className="py-2">{t('cheques.colInstallmentAmount')}</th>
                    <th className="py-2">{t('cheques.colPaid')}</th>
                    <th className="py-2">{t('cheques.colStatus')}</th>
                    <th className="no-print py-2 text-center">{t('cheques.colPayAction')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeViewingPlan.installments.map((entry) => {
                    const remaining = Math.max(0, Number((entry.amount - entry.paidAmount).toFixed(2)));
                    return (
                      <tr
                        key={entry.id}
                        className={entry.status === 'overdue' ? 'bg-rose-50/50' : ''}
                      >
                        <td className="py-2 font-bold tabular-nums">
                          {t('cheques.installmentRowLabel', { number: formatNumber(entry.installmentNo) })}
                        </td>
                        <td className="py-2 tabular-nums">{formatDateArabic(entry.dueDate)}</td>
                        <td className="py-2 font-bold tabular-nums">{formatCurrency(entry.amount, currency)}</td>
                        <td className="py-2 font-bold text-emerald-700 tabular-nums">
                          {formatCurrency(entry.paidAmount, currency)}
                        </td>
                        <td className="py-2">
                          <span
                            className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                              entry.status === 'paid'
                                ? 'bg-emerald-50 text-emerald-700'
                                : entry.status === 'overdue'
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {entry.status === 'paid'
                              ? t('cheques.instPaid')
                              : entry.status === 'overdue'
                              ? t('cheques.instOverdue')
                              : t('cheques.instUpcoming')}
                          </span>
                        </td>
                        <td className="no-print py-2 text-center">
                          {entry.status !== 'paid' && (
                            <button
                              type="button"
                              onClick={() => {
                                setPayTarget({ plan: activeViewingPlan, entry });
                                setPayAmount(remaining);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] cursor-pointer"
                            >
                              {t('cheques.collectInstallment')}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Pay Installment Modal */}
      {payTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-xl w-full max-w-xs p-5 space-y-3 text-xs">
            <h4 className="text-sm font-bold text-slate-900">
              {t('cheques.payModalTitle', {
                number: formatNumber(payTarget.entry.installmentNo),
                customer: payTarget.plan.customerName,
              })}
            </h4>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {t('cheques.labelPaidAmount', { currency })}
              </label>
              <input
                type="number"
                min="0.5"
                step="0.5"
                max={payTarget.entry.amount - payTarget.entry.paidAmount}
                value={payAmount}
                onChange={(e) => setPayAmount(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-extrabold text-emerald-700 tabular-nums"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPayTarget(null)}
                className="px-3 py-1.5 bg-slate-100 text-slate-600 rounded-lg font-semibold cursor-pointer"
              >
                {t('cheques.cancel')}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (payAmount <= 0) return;
                  onPayInstallment(payTarget.plan.id, payTarget.entry.id, payAmount);
                  setPayTarget(null);
                }}
                className="px-4 py-1.5 bg-emerald-600 text-white rounded-lg font-bold cursor-pointer"
              >
                {t('cheques.confirmPay')}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={deleteChequeTarget !== null}
        title={t('cheques.deleteChequeConfirmTitle')}
        message={
          deleteChequeTarget
            ? t('cheques.deleteChequeConfirmMsg', { number: deleteChequeTarget.chequeNumber })
            : ''
        }
        onConfirm={() => {
          if (deleteChequeTarget) onDeleteCheque(deleteChequeTarget.id);
          setDeleteChequeTarget(null);
        }}
        onCancel={() => setDeleteChequeTarget(null)}
      />

      <ConfirmModal
        open={deletePlanTarget !== null}
        title={t('cheques.deletePlanConfirmTitle')}
        message={
          deletePlanTarget
            ? t('cheques.deletePlanConfirmMsg', { number: formatNumber(deletePlanTarget.planNumber) })
            : ''
        }
        onConfirm={() => {
          if (deletePlanTarget) onDeleteInstallmentPlan(deletePlanTarget.id);
          setDeletePlanTarget(null);
        }}
        onCancel={() => setDeletePlanTarget(null)}
      />
    </div>
  );
};
