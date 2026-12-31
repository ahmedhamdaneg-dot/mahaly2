import React, { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  Building2,
  Download,
  Edit3,
  FileText,
  Mail,
  MapPin,
  MessageCircle,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  Customer,
  CustomerProject,
  Invoice,
  PaymentRecord,
  ReceiptVoucher,
  SalesReturn,
  StoreSettings,
} from '../types/store';
import { exportToExcel } from '../utils/excel';
import {
  formatCurrency,
  formatDateArabic,
  formatDateTimeArabic,
  formatNumber,
} from '../utils/formatters';
import { buildProjectStatement, computeProjectSummary } from '../utils/phase8';
import { ConfirmModal } from './ConfirmModal';
import { InteractiveIconButton } from './InteractiveIconButton';
import { useUnsavedChangesGuard } from '../utils/navigationGuard';
import { useI18n } from '../i18n';

interface CustomerProjectsViewProps {
  customers: Customer[];
  projects: CustomerProject[];
  invoices: Invoice[];
  receiptVouchers: ReceiptVoucher[];
  payments: PaymentRecord[];
  salesReturns: SalesReturn[];
  settings: StoreSettings;
  initialCustomerId?: string | null;
  onAddProject: (project: Omit<CustomerProject, 'id' | 'createdAt'>) => void;
  onUpdateProject: (project: CustomerProject) => void;
  onDeleteProject: (id: string) => void;
  onCollectProjectPayment?: (
    customerId: string,
    projectId: string,
    amount: number,
    note: string
  ) => void;
  onViewInvoice?: (invoice: Invoice) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const STATUS_META: Record<
  CustomerProject['status'],
  { labelKey: string; className: string }
> = {
  active: {
    labelKey: 'customerProjects.statusActive',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  paused: {
    labelKey: 'customerProjects.statusPaused',
    className: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  completed: {
    labelKey: 'customerProjects.statusCompleted',
    className: 'bg-blue-50 text-blue-700 border-blue-200',
  },
};

export const CustomerProjectsView: React.FC<CustomerProjectsViewProps> = ({
  customers,
  projects,
  invoices,
  receiptVouchers,
  payments,
  salesReturns,
  settings,
  initialCustomerId = null,
  onAddProject,
  onUpdateProject,
  onDeleteProject,
  onCollectProjectPayment,
  onViewInvoice,
  onNotify,
}) => {
  const { t, dir } = useI18n();
  const currency = settings.currency;
  const clientCustomers = useMemo(
    () => customers.filter((c) => c.type !== 'supplier'),
    [customers]
  );

  const [customerFilter, setCustomerFilter] = useState<string>(initialCustomerId || 'all');
  const [statusFilter, setStatusFilter] = useState<'all' | CustomerProject['status']>('all');
  const [search, setSearch] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState<string>(projects[0]?.id || '');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<CustomerProject | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CustomerProject | null>(null);
  const [statementPrintOpen, setStatementPrintOpen] = useState(false);

  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentNote, setPaymentNote] = useState('');

  useUnsavedChangesGuard(modalOpen || paymentModalOpen);

  const [formState, setFormState] = useState<{
    customerId: string;
    name: string;
    location: string;
    status: CustomerProject['status'];
    budget: string;
    startDate: string;
    notes: string;
  }>({
    customerId: clientCustomers[0]?.id || '',
    name: '',
    location: '',
    status: 'active',
    budget: '',
    startDate: new Date().toISOString().slice(0, 10),
    notes: '',
  });

  useEffect(() => {
    if (initialCustomerId) {
      setCustomerFilter(initialCustomerId);
    }
  }, [initialCustomerId]);

  const summariesMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeProjectSummary>>();
    projects.forEach((p) => {
      map.set(
        p.id,
        computeProjectSummary(p, invoices, receiptVouchers, payments, salesReturns)
      );
    });
    return map;
  }, [projects, invoices, receiptVouchers, payments, salesReturns]);

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      if (customerFilter !== 'all' && p.customerId !== customerFilter) return false;
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.customerName.toLowerCase().includes(q) ||
        p.location.toLowerCase().includes(q)
      );
    });
  }, [projects, customerFilter, statusFilter, search]);

  useEffect(() => {
    if (
      filteredProjects.length > 0 &&
      !filteredProjects.some((p) => p.id === selectedProjectId)
    ) {
      setSelectedProjectId(filteredProjects[0].id);
    }
  }, [filteredProjects, selectedProjectId]);

  const selectedProject = useMemo(
    () =>
      filteredProjects.find((p) => p.id === selectedProjectId) ||
      filteredProjects[0] ||
      null,
    [filteredProjects, selectedProjectId]
  );

  const selectedSummary = useMemo(() => {
    if (!selectedProject) return null;
    return summariesMap.get(selectedProject.id) || null;
  }, [selectedProject, summariesMap]);

  const selectedStatement = useMemo(() => {
    if (!selectedProject) return [];
    return buildProjectStatement(
      selectedProject,
      invoices,
      receiptVouchers,
      payments,
      salesReturns
    );
  }, [selectedProject, invoices, receiptVouchers, payments, salesReturns]);

  const selectedInvoices = useMemo(() => {
    if (!selectedProject) return [];
    return invoices
      .filter((inv) => inv.projectId === selectedProject.id)
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
  }, [invoices, selectedProject]);

  const aggregateStats = useMemo(() => {
    return filteredProjects.reduce(
      (acc, p) => {
        const s = summariesMap.get(p.id);
        if (!s) return acc;
        return {
          withdrawn: acc.withdrawn + s.totalWithdrawn,
          paid: acc.paid + s.totalPaid,
          remaining: acc.remaining + s.remainingBalance,
        };
      },
      { withdrawn: 0, paid: 0, remaining: 0 }
    );
  }, [filteredProjects, summariesMap]);

  const openAddModal = () => {
    setEditingProject(null);
    setFormState({
      customerId:
        customerFilter !== 'all'
          ? customerFilter
          : clientCustomers[0]?.id || '',
      name: '',
      location: '',
      status: 'active',
      budget: '',
      startDate: new Date().toISOString().slice(0, 10),
      notes: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (project: CustomerProject) => {
    setEditingProject(project);
    setFormState({
      customerId: project.customerId,
      name: project.name,
      location: project.location,
      status: project.status,
      budget: project.budget ? String(project.budget) : '',
      startDate: project.startDate || new Date().toISOString().slice(0, 10),
      notes: project.notes || '',
    });
    setModalOpen(true);
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    const cust = clientCustomers.find((c) => c.id === formState.customerId);
    if (!cust) {
      onNotify(t('customerProjects.errSelectCustomer'), 'error');
      return;
    }
    if (!formState.name.trim()) {
      onNotify(t('customerProjects.errEnterName'), 'error');
      return;
    }
    const cleanBudget = Number(formState.budget) || 0;
    if (editingProject) {
      onUpdateProject({
        ...editingProject,
        customerId: cust.id,
        customerName: cust.name,
        name: formState.name.trim(),
        location: formState.location.trim() || t('customerProjects.unspecifiedLocation'),
        status: formState.status,
        budget: cleanBudget > 0 ? cleanBudget : undefined,
        startDate: formState.startDate,
        notes: formState.notes.trim(),
      });
    } else {
      onAddProject({
        customerId: cust.id,
        customerName: cust.name,
        name: formState.name.trim(),
        location: formState.location.trim() || t('customerProjects.unspecifiedLocation'),
        status: formState.status,
        budget: cleanBudget > 0 ? cleanBudget : undefined,
        startDate: formState.startDate,
        notes: formState.notes.trim(),
      });
    }
    setModalOpen(false);
  };

  const handleProjectPaymentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProject || !onCollectProjectPayment) return;
    const amt = Number(paymentAmount) || 0;
    if (amt <= 0) {
      onNotify(t('customerProjects.errInvalidAmount'), 'error');
      return;
    }
    onCollectProjectPayment(
      selectedProject.customerId,
      selectedProject.id,
      amt,
      paymentNote.trim() || t('customerProjects.defaultPaymentNote', { name: selectedProject.name })
    );
    setPaymentModalOpen(false);
    setPaymentAmount('');
    setPaymentNote('');
  };

  const handleExportProjectStatement = () => {
    if (!selectedProject) return;
    const rows = selectedStatement.map((line) => ({
      [t('customerProjects.colDate')]: formatDateTimeArabic(line.date),
      [t('customerProjects.colRef')]: line.reference,
      [t('customerProjects.colDesc')]: line.description,
      [t('customerProjects.colDebit')]: line.debit,
      [t('customerProjects.colCreditExport')]: line.credit,
      [t('customerProjects.colBalanceExport')]: line.runningBalance,
    }));
    exportToExcel(
      rows,
      t('customerProjects.exportStatementSheet'),
      `project-statement-${selectedProject.name}.xlsx`,
      dir === 'rtl'
    );
    onNotify(t('customerProjects.exportStatementSuccess'));
  };

  const handleExportAllProjects = () => {
    const rows = filteredProjects.map((p) => {
      const s = summariesMap.get(p.id);
      return {
        [t('customerProjects.colProject')]: p.name,
        [t('customerProjects.colCustomerContractor')]: p.customerName,
        [t('customerProjects.colLocation')]: p.location,
        [t('customerProjects.colStatus')]: t(STATUS_META[p.status].labelKey),
        [t('customerProjects.colInvoiceCount')]: s?.invoiceCount || 0,
        [t('customerProjects.colTotalWithdrawn')]: s?.totalWithdrawn || 0,
        [t('customerProjects.colTotalPaid')]: s?.totalPaid || 0,
        [t('customerProjects.colRemaining')]: s?.remainingBalance || 0,
      };
    });
    exportToExcel(rows, t('customerProjects.exportAllSheet'), 'customer-projects.xlsx', dir === 'rtl');
    onNotify(t('customerProjects.exportAllSuccess'));
  };

  const whatsappShareUrl = useMemo(() => {
    if (!selectedProject || !selectedSummary) return '#';
    const text = [
      t('customerProjects.waHeading', { name: selectedProject.name }),
      t('customerProjects.waCustomer', { name: selectedProject.customerName }),
      t('customerProjects.waLocation', { location: selectedProject.location }),
      t('customerProjects.waWithdrawn', { amount: formatCurrency(selectedSummary.totalWithdrawn, currency) }),
      t('customerProjects.waPaid', { amount: formatCurrency(selectedSummary.totalPaid, currency) }),
      t('customerProjects.waRemaining', { amount: formatCurrency(selectedSummary.remainingBalance, currency) }),
    ].join('\n');
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }, [selectedProject, selectedSummary, currency, t]);

  const mailtoShareUrl = useMemo(() => {
    if (!selectedProject || !selectedSummary) return '#';
    const subject = t('customerProjects.mailSubject', { name: selectedProject.name });
    const body = [
      `${settings.storeName}`,
      t('customerProjects.mailHeading', { name: selectedProject.name }),
      t('customerProjects.mailCustomer', { name: selectedProject.customerName }),
      t('customerProjects.mailAddress', { location: selectedProject.location }),
      t('customerProjects.mailWithdrawn', { amount: formatCurrency(selectedSummary.totalWithdrawn, currency) }),
      t('customerProjects.mailPaid', { amount: formatCurrency(selectedSummary.totalPaid, currency) }),
      t('customerProjects.mailRemaining', { amount: formatCurrency(selectedSummary.remainingBalance, currency) }),
    ].join('\n');
    return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }, [selectedProject, selectedSummary, settings.storeName, currency, t]);

  return (
    <div dir={dir} className="flex flex-col h-full space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{t('customerProjects.title')}</h1>
          <p className="text-xs text-slate-500">{t('customerProjects.subtitle')}</p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleExportAllProjects}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-blue-300 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-emerald-600" />
            <span>{t('customerProjects.exportAllBtn')}</span>
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{t('customerProjects.addBtn')}</span>
          </button>
        </div>
      </div>

      {/* Filters + KPIs */}
      <div className="bg-white rounded-xl border border-blue-100 p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap text-xs">
          <select
            value={customerFilter}
            onChange={(e) => setCustomerFilter(e.target.value)}
            className="px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 font-semibold text-slate-700"
          >
            <option value="all">{t('customerProjects.filterAllCustomers')}</option>
            {clientCustomers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'all' | CustomerProject['status'])
            }
            className="px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 font-semibold text-slate-700"
          >
            <option value="all">{t('customerProjects.filterAllStatuses')}</option>
            <option value="active">{t('customerProjects.statusActive')}</option>
            <option value="paused">{t('customerProjects.statusPaused')}</option>
            <option value="completed">{t('customerProjects.statusCompleted')}</option>
          </select>

          <div className="relative w-56">
            <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('customerProjects.searchPlaceholder')}
              className="w-full ps-9 pe-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs tabular-nums flex-wrap">
          <span className="text-slate-600">
            {t('customerProjects.statSites')} <strong className="text-slate-900">{formatNumber(filteredProjects.length)}</strong>
          </span>
          <span className="text-slate-600">
            {t('customerProjects.statWithdrawn')}{' '}
            <strong className="text-blue-700">
              {formatCurrency(aggregateStats.withdrawn, currency)}
            </strong>
          </span>
          <span className="text-slate-600">
            {t('customerProjects.statPaid')}{' '}
            <strong className="text-emerald-600">
              {formatCurrency(aggregateStats.paid, currency)}
            </strong>
          </span>
          <span className="text-slate-600">
            {t('customerProjects.statRemaining')}{' '}
            <strong className="text-amber-700">
              {formatCurrency(aggregateStats.remaining, currency)}
            </strong>
          </span>
        </div>
      </div>

      {/* Main Split: Projects List + Independent Project Statement */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Start: Projects List */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-blue-100 flex flex-col overflow-hidden">
          <div className="px-4 py-2.5 bg-[#F4F8FF] border-b border-blue-100 text-xs font-bold text-slate-700">
            {t('customerProjects.listTitle')}
          </div>
          <div className="flex-1 overflow-y-auto desktop-scroll divide-y divide-slate-100">
            {filteredProjects.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">
                {t('customerProjects.emptyList')}
              </div>
            ) : (
              filteredProjects.map((project) => {
                const s = summariesMap.get(project.id);
                const isSelected = selectedProject?.id === project.id;
                const statusInfo = STATUS_META[project.status];
                return (
                  <div
                    key={project.id}
                    onClick={() => setSelectedProjectId(project.id)}
                    className={`p-3.5 cursor-pointer transition-colors ${
                      isSelected ? 'bg-blue-50/80 border-s-4 border-blue-600' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-slate-900 truncate">
                          {project.name}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-blue-700">
                            {project.customerName}
                          </span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-0.5">
                            <MapPin className="w-3 h-3" />
                            {project.location}
                          </span>
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold rounded border shrink-0 ${statusInfo.className}`}
                      >
                        {t(statusInfo.labelKey)}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 mt-3 pt-2 border-t border-slate-100 text-[11px] tabular-nums">
                      <div>
                        <div className="text-slate-400">{t('customerProjects.labelWithdrawn')}</div>
                        <div className="font-bold text-slate-800">
                          {formatCurrency(s?.totalWithdrawn || 0, currency)}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400">{t('customerProjects.labelPaid')}</div>
                        <div className="font-bold text-emerald-600">
                          {formatCurrency(s?.totalPaid || 0, currency)}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400">{t('customerProjects.labelRemaining')}</div>
                        <div className="font-extrabold text-amber-700">
                          {formatCurrency(s?.remainingBalance || 0, currency)}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* End: Selected Project Independent Statement */}
        <div className="lg:col-span-7 bg-white rounded-xl border border-blue-100 flex flex-col overflow-hidden">
          {!selectedProject || !selectedSummary ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-400 text-xs">
              <Building2 className="w-10 h-10 mb-2 opacity-40" />
              {t('customerProjects.selectPrompt')}
            </div>
          ) : (
            <>
              {/* Project Header */}
              <div className="p-4 border-b border-slate-100 bg-[#F8FAFF] flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-base font-extrabold text-slate-900">
                      {selectedProject.name}
                    </h2>
                    <span
                      className={`px-2 py-0.5 text-[11px] font-bold rounded border ${
                        STATUS_META[selectedProject.status].className
                      }`}
                    >
                      {t(STATUS_META[selectedProject.status].labelKey)}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-1 flex items-center gap-2 flex-wrap">
                    <span>{t('customerProjects.metaCustomer')} <strong className="text-slate-800">{selectedProject.customerName}</strong></span>
                    <span>·</span>
                    <span>{t('customerProjects.metaLocation', { location: selectedProject.location })}</span>
                    <span>·</span>
                    <span className="tabular-nums">{t('customerProjects.metaStartedAt', { date: formatDateArabic(selectedProject.startDate) })}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {onCollectProjectPayment && (
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentAmount(
                          selectedSummary.remainingBalance > 0
                            ? String(selectedSummary.remainingBalance)
                            : ''
                        );
                        setPaymentModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      <Banknote className="w-3.5 h-3.5" />
                      <span>{t('customerProjects.collectPaymentBtn')}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setStatementPrintOpen(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-blue-300 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <Printer className="w-3.5 h-3.5 text-blue-600" />
                    <span>{t('customerProjects.statementPdfBtn')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportProjectStatement}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-emerald-300 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Excel</span>
                  </button>
                  <InteractiveIconButton
                    onClick={() => openEditModal(selectedProject)}
                    title={t('customerProjects.editTitle')}
                    className="w-8 h-8 rounded-lg text-slate-600 hover:bg-slate-200"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </InteractiveIconButton>
                  <InteractiveIconButton
                    onClick={() => setDeleteTarget(selectedProject)}
                    title={t('customerProjects.deleteTitle')}
                    rippleColor="bg-rose-400/40"
                    className="w-8 h-8 rounded-lg text-rose-500 hover:bg-rose-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </InteractiveIconButton>
                </div>
              </div>

              {/* Project Summary Metrics */}
              <div className="p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-2.5 border-b border-slate-100 text-xs tabular-nums">
                <div className="p-2.5 rounded-xl bg-blue-50/70 border border-blue-100">
                  <div className="text-slate-500 text-[11px]">{t('customerProjects.cardWithdrawn', { count: formatNumber(selectedSummary.invoiceCount) })}</div>
                  <div className="font-extrabold text-sm text-blue-800 mt-0.5">
                    {formatCurrency(selectedSummary.totalWithdrawn, currency)}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-100">
                  <div className="text-slate-500 text-[11px]">{t('customerProjects.cardPaid')}</div>
                  <div className="font-extrabold text-sm text-emerald-700 mt-0.5">
                    {formatCurrency(selectedSummary.totalPaid, currency)}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-100">
                  <div className="text-slate-500 text-[11px]">{t('customerProjects.cardRemaining')}</div>
                  <div className="font-extrabold text-sm text-amber-800 mt-0.5">
                    {formatCurrency(selectedSummary.remainingBalance, currency)}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-slate-500 text-[11px]">{t('customerProjects.cardBudget')}</div>
                  <div className="font-extrabold text-sm text-slate-800 mt-0.5">
                    {selectedProject.budget
                      ? formatCurrency(selectedProject.budget, currency)
                      : t('customerProjects.unspecifiedBudget')}
                  </div>
                </div>
              </div>

              {/* Project Statement Table */}
              <div className="flex-1 overflow-auto desktop-scroll">
                <table className="w-full text-start border-collapse text-xs">
                  <thead className="bg-[#F4F8FF] text-slate-600 font-bold sticky top-0 border-b border-blue-100">
                    <tr>
                      <th className="py-2 px-3 text-start">{t('customerProjects.colDate')}</th>
                      <th className="py-2 px-3 text-start">{t('customerProjects.colRef')}</th>
                      <th className="py-2 px-3 text-start">{t('customerProjects.colDesc')}</th>
                      <th className="py-2 px-3 text-start">{t('customerProjects.colDebit')}</th>
                      <th className="py-2 px-3 text-start">{t('customerProjects.colCredit')}</th>
                      <th className="py-2 px-3 text-start">{t('customerProjects.colBalance')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedStatement.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-slate-400">
                          {t('customerProjects.emptyStatement')}
                        </td>
                      </tr>
                    ) : (
                      selectedStatement.map((line) => (
                        <tr key={line.id} className="hover:bg-blue-50/30">
                          <td className="py-2 px-3 text-slate-500 tabular-nums whitespace-nowrap">
                            {formatDateArabic(line.date)}
                          </td>
                          <td className="py-2 px-3 font-bold text-blue-700 tabular-nums">
                            {line.type === 'invoice' && onViewInvoice ? (
                              <button
                                type="button"
                                onClick={() => {
                                  const inv = selectedInvoices.find(
                                    (i) => `#${i.invoiceNumber}` === line.reference
                                  );
                                  if (inv) onViewInvoice(inv);
                                }}
                                className="underline cursor-pointer hover:text-blue-900"
                              >
                                {line.reference}
                              </button>
                            ) : (
                              line.reference
                            )}
                          </td>
                          <td className="py-2 px-3 text-slate-800">{line.description}</td>
                          <td className="py-2 px-3 tabular-nums font-semibold text-slate-900">
                            {line.debit > 0 ? formatCurrency(line.debit, currency) : '—'}
                          </td>
                          <td className="py-2 px-3 tabular-nums font-semibold text-emerald-600">
                            {line.credit > 0 ? formatCurrency(line.credit, currency) : '—'}
                          </td>
                          <td className="py-2 px-3 tabular-nums font-extrabold text-amber-800">
                            {formatCurrency(line.runningBalance, currency)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Add / Edit Project Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {editingProject ? t('customerProjects.modalEditTitle') : t('customerProjects.modalAddTitle')}
              </h3>
              <InteractiveIconButton
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
              >
                <X className="w-4 h-4" />
              </InteractiveIconButton>
            </div>
            <form onSubmit={handleSaveForm} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t('customerProjects.labelCustomerContractor')}
                </label>
                <select
                  required
                  value={formState.customerId}
                  onChange={(e) => setFormState({ ...formState, customerId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  {clientCustomers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t('customerProjects.labelProjectName')}
                </label>
                <input
                  type="text"
                  required
                  value={formState.name}
                  onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                  placeholder={t('customerProjects.placeholderProjectName')}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('customerProjects.labelLocation')}</label>
                <input
                  type="text"
                  value={formState.location}
                  onChange={(e) => setFormState({ ...formState, location: e.target.value })}
                  placeholder={t('customerProjects.placeholderLocation')}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{t('customerProjects.labelStatus')}</label>
                  <select
                    value={formState.status}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        status: e.target.value as CustomerProject['status'],
                      })
                    }
                    className="w-full px-2.5 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="active">{t('customerProjects.statusActive')}</option>
                    <option value="paused">{t('customerProjects.statusPausedShort')}</option>
                    <option value="completed">{t('customerProjects.statusCompleted')}</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t('customerProjects.labelBudget', { currency })}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={formState.budget}
                    onChange={(e) => setFormState({ ...formState, budget: e.target.value })}
                    placeholder={t('customerProjects.placeholderOptional')}
                    className="w-full px-2.5 py-2 border border-slate-200 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{t('customerProjects.labelStartDate')}</label>
                  <input
                    type="date"
                    value={formState.startDate}
                    onChange={(e) => setFormState({ ...formState, startDate: e.target.value })}
                    className="w-full px-2 py-2 border border-slate-200 rounded-lg tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('customerProjects.labelNotes')}</label>
                <input
                  type="text"
                  value={formState.notes}
                  onChange={(e) => setFormState({ ...formState, notes: e.target.value })}
                  placeholder={t('customerProjects.placeholderNotes')}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  {t('customerProjects.cancelBtn')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                >
                  {t('customerProjects.saveProjectBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Collect Payment for Project Modal */}
      {paymentModalOpen && selectedProject && selectedSummary && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-xl w-full max-w-sm overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">{t('customerProjects.paymentModalTitle')}</h3>
              <InteractiveIconButton
                onClick={() => setPaymentModalOpen(false)}
                className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
              >
                <X className="w-4 h-4" />
              </InteractiveIconButton>
            </div>
            <form onSubmit={handleProjectPaymentSubmit} className="p-5 space-y-3 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="font-bold text-slate-900">{selectedProject.name}</div>
                <div className="text-slate-500 mt-0.5">{selectedProject.customerName}</div>
                <div className="mt-1 tabular-nums text-amber-800 font-bold">
                  {t('customerProjects.remainingOnProject', {
                    amount: formatCurrency(selectedSummary.remainingBalance, currency),
                  })}
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t('customerProjects.collectedAmountLabel', { currency })}
                </label>
                <input
                  type="number"
                  min="1"
                  step="0.5"
                  required
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('customerProjects.paymentNoteLabel')}</label>
                <input
                  type="text"
                  value={paymentNote}
                  onChange={(e) => setPaymentNote(e.target.value)}
                  placeholder={t('customerProjects.paymentNotePlaceholder', { name: selectedProject.name })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentModalOpen(false)}
                  className="px-4 py-2 font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  {t('customerProjects.cancelBtn')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                >
                  {t('customerProjects.confirmCollectBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Independent Project Statement Modal */}
      {statementPrintOpen && selectedProject && selectedSummary && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="no-print px-5 py-3 bg-[#F4F8FF] border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-blue-600" />
                <span className="text-sm font-bold text-slate-900">
                  {t('customerProjects.printStatementTitle', { name: selectedProject.name })}
                </span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <a
                  href={whatsappShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>{t('customerProjects.whatsappBtn')}</span>
                </a>
                <a
                  href={mailtoShareUrl}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-slate-700 bg-white border border-slate-200 rounded-lg"
                >
                  <Mail className="w-3.5 h-3.5 text-blue-600" />
                  <span>{t('customerProjects.emailBtn')}</span>
                </a>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>{t('customerProjects.printPdfBtn')}</span>
                </button>
                <InteractiveIconButton
                  onClick={() => setStatementPrintOpen(false)}
                  className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
                >
                  <X className="w-4 h-4" />
                </InteractiveIconButton>
              </div>
            </div>

            <div className="printable-section p-6 overflow-y-auto text-xs space-y-4">
              <div className="flex items-start justify-between border-b-2 border-blue-600 pb-4">
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">{settings.storeName}</h2>
                  <p className="text-slate-500">{settings.storeSubtitle}</p>
                  <p className="text-slate-500">{settings.address} · {settings.phone}</p>
                </div>
                <div className="text-end">
                  <div className="font-extrabold text-base text-blue-800">{t('customerProjects.printHeading')}</div>
                  <div className="font-bold text-slate-800 mt-1">{selectedProject.name}</div>
                  <div className="text-slate-500">{t('customerProjects.printCustomer', { name: selectedProject.customerName })}</div>
                  <div className="text-slate-500">{t('customerProjects.printLocation', { location: selectedProject.location })}</div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200 tabular-nums">
                <div>
                  <span className="text-slate-500">{t('customerProjects.printWithdrawn')}</span>
                  <div className="font-extrabold text-sm text-slate-900">
                    {formatCurrency(selectedSummary.totalWithdrawn, currency)}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">{t('customerProjects.printPaid')}</span>
                  <div className="font-extrabold text-sm text-emerald-700">
                    {formatCurrency(selectedSummary.totalPaid, currency)}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">{t('customerProjects.printRemaining')}</span>
                  <div className="font-extrabold text-sm text-amber-800">
                    {formatCurrency(selectedSummary.remainingBalance, currency)}
                  </div>
                </div>
              </div>

              <table className="w-full text-start border-collapse border border-slate-200">
                <thead className="bg-slate-100 text-slate-700 font-bold">
                  <tr>
                    <th className="py-2 px-3 border border-slate-200 text-start">{t('customerProjects.colDate')}</th>
                    <th className="py-2 px-3 border border-slate-200 text-start">{t('customerProjects.colRef')}</th>
                    <th className="py-2 px-3 border border-slate-200 text-start">{t('customerProjects.colDesc')}</th>
                    <th className="py-2 px-3 border border-slate-200 text-start">{t('customerProjects.colDebitShort')}</th>
                    <th className="py-2 px-3 border border-slate-200 text-start">{t('customerProjects.colCreditShort')}</th>
                    <th className="py-2 px-3 border border-slate-200 text-start">{t('customerProjects.colBalance')}</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedStatement.map((line) => (
                    <tr key={line.id}>
                      <td className="py-1.5 px-3 border border-slate-200 tabular-nums">
                        {formatDateArabic(line.date)}
                      </td>
                      <td className="py-1.5 px-3 border border-slate-200 font-bold tabular-nums">
                        {line.reference}
                      </td>
                      <td className="py-1.5 px-3 border border-slate-200">{line.description}</td>
                      <td className="py-1.5 px-3 border border-slate-200 tabular-nums">
                        {line.debit > 0 ? formatCurrency(line.debit, currency) : '—'}
                      </td>
                      <td className="py-1.5 px-3 border border-slate-200 tabular-nums text-emerald-700">
                        {line.credit > 0 ? formatCurrency(line.credit, currency) : '—'}
                      </td>
                      <td className="py-1.5 px-3 border border-slate-200 tabular-nums font-bold">
                        {formatCurrency(line.runningBalance, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={deleteTarget !== null}
        title={t('customerProjects.deleteConfirmTitle')}
        message={
          deleteTarget
            ? t('customerProjects.deleteConfirmMsg', { name: deleteTarget.name })
            : ''
        }
        onConfirm={() => {
          if (deleteTarget) onDeleteProject(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
