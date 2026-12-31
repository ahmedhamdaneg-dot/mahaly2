import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Award,
  Building2,
  Calculator,
  Coins,
  Download,
  FileText,
  LogOut,
  Plus,
  Printer,
  Search,
  SlidersHorizontal,
  Trash2,
  TrendingDown,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  Customer,
  DisbursementRecord,
  Employee,
  Expense,
  InventoryValuationMethod,
  Invoice,
  Partner,
  PartnerWithdrawal,
  Product,
  ProfitDistribution,
  PurchaseInvoice,
  PurchaseReturn,
  SalesReturn,
  SharePricePoint,
  StockAdjustment,
  StoreSettings,
  TreasuryTransaction,
} from '../types/store';
import { exportToExcel } from '../utils/excel';
import {
  formatCurrency,
  formatDateTimeArabic,
  formatNumber,
} from '../utils/formatters';
import { roundMoney } from '../utils/rounding';
import { computeCompanyValuation } from '../utils/valuation';
import { useI18n } from '../i18n/I18nContext';
import { formatValuationMethodLabel } from '../i18n/valuationLabel';
import { useTenantCustomization } from '../context/TenantCustomizationContext';
import { ConfirmModal } from './ConfirmModal';
import { InteractiveIconButton } from './InteractiveIconButton';
import { WhatIfSimulatorTab } from './partners/WhatIfSimulatorTab';
import { PartnerContractView } from './partners/PartnerContractView';
import { PartnerStatementView } from './partners/PartnerStatementView';
import { OwnerReportView } from './partners/OwnerReportView';

type PartnersSubTab = 'overview' | 'whatIf' | 'contract' | 'statement' | 'owner';

interface PartnersViewProps {
  products: Product[];
  customers: Customer[];
  invoices: Invoice[];
  salesReturns?: SalesReturn[];
  purchaseInvoices: PurchaseInvoice[];
  purchaseReturns?: PurchaseReturn[];
  expenses?: Expense[];
  stockAdjustments?: StockAdjustment[];
  employees?: Employee[];
  disbursements?: DisbursementRecord[];
  partnerWithdrawals?: PartnerWithdrawal[];
  treasuryOpeningBalance: number;
  treasuryTransactions: TreasuryTransaction[];
  ownerName: string;
  ownerShares: number;
  ownerDistributedProfits: number;
  otherLiabilities: number;
  partners: Partner[];
  profitDistributions: ProfitDistribution[];
  sharePriceHistory: SharePricePoint[];
  settings: StoreSettings;
  onAddPartner: (payload: {
    name: string;
    phone: string;
    entryDate: string;
    paidAmount: number;
    depositToTreasury: boolean;
    notes: string;
  }) => void;
  onDistributeProfits: (payload: {
    totalAmount: number;
    date: string;
    deductFromTreasury: boolean;
    note: string;
  }) => void;
  onExitPartner: (payload: {
    partnerId: string;
    exitDate: string;
    settlementMethod: 'treasury' | 'liability';
    note: string;
  }) => void;
  onDeletePartner: (id: string) => void;
  onUpdateOwnerConfig: (payload: {
    ownerName: string;
    ownerShares: number;
    otherLiabilities: number;
    inventoryValuationMethod?: InventoryValuationMethod;
    valuationMidpointPercent?: number;
    goodwillAmount?: number;
    ownerMonthlySalary?: number;
    ownerEmployeeId?: string;
  }) => void;
  onRecordShareSnapshot: (eventLabel: string) => void;
  onOpenMonthlyReport?: () => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  onLogAction: (
    action: 'export',
    entity: string,
    details: string
  ) => void;
}

export const PartnersView: React.FC<PartnersViewProps> = ({
  products,
  customers,
  invoices,
  salesReturns = [],
  purchaseInvoices,
  purchaseReturns = [],
  expenses = [],
  stockAdjustments = [],
  employees = [],
  disbursements = [],
  partnerWithdrawals = [],
  treasuryOpeningBalance,
  treasuryTransactions,
  ownerName,
  ownerShares,
  ownerDistributedProfits,
  otherLiabilities,
  partners,
  profitDistributions,
  sharePriceHistory,
  settings,
  onAddPartner,
  onDistributeProfits,
  onExitPartner,
  onDeletePartner,
  onUpdateOwnerConfig,
  onRecordShareSnapshot,
  onOpenMonthlyReport,
  onNotify,
  onLogAction,
}) => {
  const { t, dir } = useI18n();
  const pctSuffix = dir === 'rtl' ? '٪' : '%';
  const { canViewSensitive } = useTenantCustomization();
  const canViewPartnerData = canViewSensitive('partnerShareData');
  const currency = settings.currency;
  const [activeSubTab, setActiveSubTab] = useState<PartnersSubTab>('overview');
  const [focusedPartnerId, setFocusedPartnerId] = useState<string>(
    partners[0]?.id || ''
  );

  // Table state
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'exited'>('all');
  const [sortAsc, setSortAsc] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 6;

  // Modals
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [distModalOpen, setDistModalOpen] = useState(false);
  const [ownerModalOpen, setOwnerModalOpen] = useState(false);
  const [exitTarget, setExitTarget] = useState<Partner | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Partner | null>(null);

  // Add Partner form
  const [newPartner, setNewPartner] = useState({
    name: '',
    phone: '',
    entryDate: new Date().toISOString().slice(0, 10),
    paidAmount: 10000,
    depositToTreasury: true,
    notes: '',
  });

  // Profit distribution form
  const [distForm, setDistForm] = useState({
    totalAmount: 5000,
    date: new Date().toISOString().slice(0, 10),
    deductFromTreasury: true,
    note: '',
  });

  // Exit partner form
  const [exitForm, setExitForm] = useState<{
    exitDate: string;
    settlementMethod: 'treasury' | 'liability';
    note: string;
  }>({
    exitDate: new Date().toISOString().slice(0, 10),
    settlementMethod: 'treasury',
    note: '',
  });

  // Owner & valuation config form
  const [ownerForm, setOwnerForm] = useState<{
    ownerName: string;
    ownerShares: number;
    otherLiabilities: number;
    inventoryValuationMethod: InventoryValuationMethod;
    valuationMidpointPercent: number;
    goodwillAmount: number;
    ownerMonthlySalary: number;
    ownerEmployeeId: string;
  }>({
    ownerName,
    ownerShares,
    otherLiabilities,
    inventoryValuationMethod: settings.inventoryValuationMethod || 'cost',
    valuationMidpointPercent: settings.valuationMidpointPercent ?? 50,
    goodwillAmount: settings.goodwillAmount || 0,
    ownerMonthlySalary: settings.ownerMonthlySalary || 0,
    ownerEmployeeId: settings.ownerEmployeeId || '',
  });

  const openOwnerSettingsModal = () => {
    setOwnerForm({
      ownerName,
      ownerShares,
      otherLiabilities,
      inventoryValuationMethod: settings.inventoryValuationMethod || 'cost',
      valuationMidpointPercent: settings.valuationMidpointPercent ?? 50,
      goodwillAmount: settings.goodwillAmount || 0,
      ownerMonthlySalary: settings.ownerMonthlySalary || 0,
      ownerEmployeeId: settings.ownerEmployeeId || '',
    });
    setOwnerModalOpen(true);
  };

  // Core Company Valuation & Share Price Calculation
  const valuation = useMemo(() => {
    const val = computeCompanyValuation({
      products,
      customers,
      invoices,
      salesReturns,
      purchaseInvoices,
      purchaseReturns,
      treasuryOpeningBalance,
      treasuryTransactions,
      ownerShares,
      partners,
      otherLiabilities,
      valuationMethod: settings.inventoryValuationMethod,
      valuationMidpointPercent: settings.valuationMidpointPercent,
      goodwillAmount: settings.goodwillAmount,
    });
    const activePartners = partners.filter((p) => p.status === 'active');
    const ownerPercent = val.totalShares > 0 ? (ownerShares / val.totalShares) * 100 : 0;
    const ownerCurrentValue = roundMoney(ownerShares * val.sharePrice);

    return {
      ...val,
      inventoryCostValue: val.inventoryCost,
      totalLiabilities: val.payables,
      activePartners,
      ownerPercent,
      ownerCurrentValue,
    };
  }, [
    products,
    customers,
    invoices,
    salesReturns,
    purchaseInvoices,
    purchaseReturns,
    treasuryOpeningBalance,
    treasuryTransactions,
    ownerShares,
    otherLiabilities,
    partners,
    settings.inventoryValuationMethod,
    settings.valuationMidpointPercent,
    settings.goodwillAmount,
  ]);

  const modalValuationPreview = useMemo(() => {
    return computeCompanyValuation({
      products,
      customers,
      invoices,
      salesReturns,
      purchaseInvoices,
      purchaseReturns,
      treasuryOpeningBalance,
      treasuryTransactions,
      ownerShares: ownerForm.ownerShares,
      partners,
      otherLiabilities: ownerForm.otherLiabilities,
      valuationMethod: ownerForm.inventoryValuationMethod,
      valuationMidpointPercent: ownerForm.valuationMidpointPercent,
      goodwillAmount: ownerForm.goodwillAmount,
    });
  }, [
    products,
    customers,
    invoices,
    salesReturns,
    purchaseInvoices,
    purchaseReturns,
    treasuryOpeningBalance,
    treasuryTransactions,
    partners,
    ownerForm,
  ]);

  const previewNewPartnerShares = useMemo(() => {
    if (valuation.sharePrice <= 0 || newPartner.paidAmount <= 0) return 0;
    return newPartner.paidAmount / valuation.sharePrice;
  }, [valuation.sharePrice, newPartner.paidAmount]);

  const previewNewOwnershipPct = useMemo(() => {
    const nextTotal = valuation.totalShares + previewNewPartnerShares;
    if (nextTotal <= 0) return 0;
    return (previewNewPartnerShares / nextTotal) * 100;
  }, [valuation.totalShares, previewNewPartnerShares]);

  // Filtered partners table
  const filteredPartners = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = partners.filter((p) => {
      const matchesStatus = statusFilter === 'all' || p.status === statusFilter;
      const matchesQ =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.phone || '').includes(q);
      return matchesStatus && matchesQ;
    });

    return [...list].sort((a, b) => {
      const cmp = a.shares - b.shares;
      return sortAsc ? cmp : -cmp;
    });
  }, [partners, search, statusFilter, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filteredPartners.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedPartners = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredPartners.slice(start, start + pageSize);
  }, [filteredPartners, safePage]);

  // SVG Share Price History Data (historical points + live current point)
  const chartPoints = useMemo(() => {
    const sorted = [...sharePriceHistory].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );
    return [
      ...sorted,
      {
        id: 'live-now',
        date: new Date().toISOString(),
        sharePrice: Number(valuation.sharePrice.toFixed(2)),
        companyValue: Number(valuation.companyEquity.toFixed(2)),
        totalShares: Number(valuation.totalShares.toFixed(2)),
        event: t('partners.liveValuationEvent'),
      },
    ];
  }, [sharePriceHistory, valuation, t]);

  const svgChart = useMemo(() => {
    const width = 620;
    const height = 180;
    const padX = 36;
    const padY = 24;
    const prices = chartPoints.map((pt) => pt.sharePrice);
    const minP = Math.min(...prices) * 0.94;
    const maxP = Math.max(...prices) * 1.06 || 100;
    const span = Math.max(1, maxP - minP);

    const coords = chartPoints.map((pt, idx) => {
      const x =
        chartPoints.length === 1
          ? width / 2
          : padX + (idx / (chartPoints.length - 1)) * (width - padX * 2);
      const y =
        height - padY - ((pt.sharePrice - minP) / span) * (height - padY * 2);
      return { x, y, pt };
    });

    const linePath = coords
      .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');
    const areaPath =
      coords.length > 0
        ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${
            height - padY
          } L ${coords[0].x.toFixed(1)} ${height - padY} Z`
        : '';

    return { width, height, padY, coords, linePath, areaPath };
  }, [chartPoints]);

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPartner.name.trim()) {
      onNotify(t('partners.errPartnerName'), 'error');
      return;
    }
    if (newPartner.paidAmount <= 0) {
      onNotify(t('partners.errPartnerAmount'), 'error');
      return;
    }
    if (valuation.sharePrice <= 0) {
      onNotify(t('partners.errSharePriceZero'), 'error');
      return;
    }

    onAddPartner({
      name: newPartner.name.trim(),
      phone: newPartner.phone.trim(),
      entryDate: new Date(`${newPartner.entryDate}T12:00:00`).toISOString(),
      paidAmount: newPartner.paidAmount,
      depositToTreasury: newPartner.depositToTreasury,
      notes: newPartner.notes.trim(),
    });
    setAddModalOpen(false);
    setNewPartner({
      name: '',
      phone: '',
      entryDate: new Date().toISOString().slice(0, 10),
      paidAmount: 10000,
      depositToTreasury: true,
      notes: '',
    });
  };

  const handleDistSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (distForm.totalAmount <= 0) {
      onNotify(t('partners.errDistAmount'), 'error');
      return;
    }
    onDistributeProfits({
      totalAmount: distForm.totalAmount,
      date: new Date(`${distForm.date}T12:00:00`).toISOString(),
      deductFromTreasury: distForm.deductFromTreasury,
      note: distForm.note.trim(),
    });
    setDistModalOpen(false);
    setDistForm({
      totalAmount: 5000,
      date: new Date().toISOString().slice(0, 10),
      deductFromTreasury: true,
      note: '',
    });
  };

  const handleExitSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!exitTarget) return;
    onExitPartner({
      partnerId: exitTarget.id,
      exitDate: new Date(`${exitForm.exitDate}T12:00:00`).toISOString(),
      settlementMethod: exitForm.settlementMethod,
      note: exitForm.note.trim(),
    });
    setExitTarget(null);
  };

  const handleOwnerSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ownerForm.ownerName.trim() || ownerForm.ownerShares <= 0) {
      onNotify(t('partners.errOwnerConfig'), 'error');
      return;
    }
    onUpdateOwnerConfig({
      ownerName: ownerForm.ownerName.trim(),
      ownerShares: ownerForm.ownerShares,
      otherLiabilities: Math.max(0, ownerForm.otherLiabilities),
      inventoryValuationMethod: ownerForm.inventoryValuationMethod,
      valuationMidpointPercent: Math.min(
        100,
        Math.max(0, Number(ownerForm.valuationMidpointPercent) || 0)
      ),
      goodwillAmount: Math.max(0, Number(ownerForm.goodwillAmount) || 0),
      ownerMonthlySalary: Math.max(0, Number(ownerForm.ownerMonthlySalary) || 0),
      ownerEmployeeId: ownerForm.ownerEmployeeId,
    });
    setOwnerModalOpen(false);
  };

  const handleExportExcel = () => {
    const rows = [
      {
        [t('partners.excelColName')]: ownerName,
        [t('partners.excelColRole')]: t('partners.excelOwnerRole'),
        [t('partners.excelColStatus')]: t('partners.statusActive'),
        [t('partners.excelColShares')]: ownerShares,
        [t('partners.excelColPct')]: Number(valuation.ownerPercent.toFixed(2)),
        [t('partners.excelColPaid')]: '-',
        [t('partners.excelColCurrent')]: Number(valuation.ownerCurrentValue.toFixed(2)),
        [t('partners.excelColPnl')]: '-',
        [t('partners.excelColDist')]: Number(ownerDistributedProfits.toFixed(2)),
      },
      ...filteredPartners.map((p) => {
        const isActive = p.status === 'active';
        const pct = isActive ? (p.shares / valuation.totalShares) * 100 : 0;
        const currVal = isActive
          ? p.shares * valuation.sharePrice
          : p.exitPayout || 0;
        const pnl = currVal - p.paidAmount;
        return {
          [t('partners.excelColName')]: p.name,
          [t('partners.excelColRole')]: t('partners.excelPartnerRole'),
          [t('partners.excelColStatus')]: isActive
            ? t('partners.statusActive')
            : t('partners.statusExited'),
          [t('partners.excelColShares')]: Number(p.shares.toFixed(2)),
          [t('partners.excelColPct')]: Number(pct.toFixed(2)),
          [t('partners.excelColPaid')]: Number(p.paidAmount.toFixed(2)),
          [t('partners.excelColCurrent')]: Number(currVal.toFixed(2)),
          [t('partners.excelColPnl')]: Number(pnl.toFixed(2)),
          [t('partners.excelColDist')]: Number(p.distributedProfits.toFixed(2)),
        };
      }),
    ];
    exportToExcel(
      rows,
      t('partners.excelSheetName'),
      `partners-equity-${new Date().toISOString().slice(0, 10)}.xlsx`,
      dir === 'rtl'
    );
    onLogAction('export', t('partners.logEntity'), t('partners.logExport'));
    onNotify(t('partners.exportSuccess'));
  };

  return (
    <div className="h-full overflow-y-auto desktop-scroll pe-1 space-y-4">
      {/* Header */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {t('partners.title')}
          </h1>
          <p className="text-xs text-slate-500">
            {t('partners.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={openOwnerSettingsModal}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:border-blue-400 rounded-lg cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600" />
            <span>{t('partners.settingsBtn')}</span>
          </button>
          <button
            type="button"
            onClick={() => onRecordShareSnapshot(t('partners.manualSnapshotEvent'))}
            className="px-3 py-2 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg cursor-pointer"
          >
            {t('partners.snapshotBtn')}
          </button>
          {onOpenMonthlyReport && (
            <button
              type="button"
              onClick={onOpenMonthlyReport}
              className="px-3 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 rounded-lg cursor-pointer"
            >
              {t('partners.monthlyReportBtn')}
            </button>
          )}
          {activeSubTab === 'overview' && (
            <>
              <button
                type="button"
                onClick={handleExportExcel}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-blue-300 rounded-lg cursor-pointer"
              >
                <Download className="w-4 h-4 text-slate-600" />
                <span>{t('partners.excelBtn')}</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-blue-300 rounded-lg cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>{t('partners.printBtn')}</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setDistModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
          >
            <Coins className="w-4 h-4" />
            <span>{t('partners.distributeBtn')}</span>
          </button>
          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t('partners.addPartnerBtn')}</span>
          </button>
        </div>
      </div>

      {/* Sub-Tabs Navigation */}
      <div className="no-print bg-white rounded-xl border border-blue-100 p-1.5 flex flex-wrap items-center gap-1.5 text-xs">
        {(
          [
            { id: 'overview', label: t('partners.tabOverview'), icon: Users },
            { id: 'whatIf', label: t('partners.tabWhatIf'), icon: Calculator },
            { id: 'contract', label: t('partners.tabContract'), icon: FileText },
            { id: 'statement', label: t('partners.tabStatement'), icon: Wallet },
            { id: 'owner', label: t('partners.tabOwner'), icon: Award },
          ] as const
        ).map((tabItem) => {
          const Icon = tabItem.icon;
          const active = activeSubTab === tabItem.id;
          return (
            <button
              key={tabItem.id}
              type="button"
              onClick={() => setActiveSubTab(tabItem.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-bold transition-colors cursor-pointer ${
                active
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-blue-50 hover:text-blue-700'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tabItem.label}</span>
            </button>
          );
        })}
      </div>

      {/* Active Sub-Tab Content */}
      {activeSubTab === 'whatIf' && (
        <WhatIfSimulatorTab
          valuation={valuation}
          ownerName={ownerName}
          ownerShares={ownerShares}
          partners={partners}
          currency={currency}
          onCommitPartner={(payload) => {
            onAddPartner(payload);
            setActiveSubTab('overview');
          }}
          onNotify={onNotify}
        />
      )}

      {activeSubTab === 'contract' && (
        <PartnerContractView
          partners={partners}
          selectedPartnerId={focusedPartnerId}
          onSelectPartnerId={setFocusedPartnerId}
          ownerName={ownerName}
          valuation={valuation}
          settings={settings}
        />
      )}

      {activeSubTab === 'statement' && (
        <PartnerStatementView
          partners={partners}
          selectedPartnerId={focusedPartnerId}
          onSelectPartnerId={setFocusedPartnerId}
          profitDistributions={profitDistributions}
          partnerWithdrawals={partnerWithdrawals}
          valuation={valuation}
          settings={settings}
          onNotify={onNotify}
        />
      )}

      {activeSubTab === 'owner' && (
        <OwnerReportView
          ownerName={ownerName}
          ownerShares={ownerShares}
          ownerDistributedProfits={ownerDistributedProfits}
          valuation={valuation}
          invoices={invoices}
          salesReturns={salesReturns}
          expenses={expenses}
          stockAdjustments={stockAdjustments}
          profitDistributions={profitDistributions}
          partnerWithdrawals={partnerWithdrawals}
          employees={employees}
          disbursements={disbursements}
          settings={settings}
          onOpenOwnerSettings={openOwnerSettingsModal}
        />
      )}

      {activeSubTab === 'overview' && (
        <div className="space-y-4 printable-section">
          {/* Top Row: Company Equity Valuation Equation + Share Price KPI + Owner Block */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            {/* Equity Equation Card */}
            <div className="xl:col-span-5 bg-white rounded-xl border border-blue-100 p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-blue-600" />
                  <span>{t('partners.equationTitle')}</span>
                </h2>
                <button
                  type="button"
                  onClick={openOwnerSettingsModal}
                  className="no-print text-[11px] font-bold px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 cursor-pointer"
                >
                  {formatValuationMethodLabel(
                    t,
                    valuation.valuationMethod,
                    valuation.valuationMidpointPercent
                  )}
                </button>
              </div>

              <div className="flex items-center justify-between py-1">
                <div>
                  <span className="text-slate-600 font-semibold">
                    {t('partners.eqInventory', {
                      method: formatValuationMethodLabel(
                        t,
                        valuation.valuationMethod,
                        valuation.valuationMidpointPercent
                      ),
                    })}
                  </span>
                  {valuation.valuationMethod !== 'cost' && (
                    <div className="text-[10px] text-slate-400 tabular-nums">
                      {t('partners.eqInventorySub', {
                        cost: formatCurrency(valuation.inventoryCost, currency),
                        sell: formatCurrency(valuation.inventorySellValue, currency),
                      })}
                    </div>
                  )}
                </div>
                <span className="font-bold text-slate-900 tabular-nums">
                  {formatCurrency(valuation.inventoryValuation, currency)}
                </span>
              </div>
              <div className="flex items-center justify-between py-1">
                <span className="text-slate-600 font-semibold">
                  {t('partners.eqTreasury')}
                </span>
                <span className="font-bold text-emerald-700 tabular-nums">
                  {formatCurrency(valuation.treasuryBalance, currency)}
                </span>
              </div>
              <div className="flex items-center justify-between py-1">
                <span className="text-slate-600 font-semibold">
                  {t('partners.eqReceivables')}
                </span>
                <span className="font-bold text-blue-700 tabular-nums">
                  {formatCurrency(valuation.receivables, currency)}
                </span>
              </div>
              {valuation.goodwillAmount > 0 && (
                <div className="flex items-center justify-between py-1 text-indigo-700">
                  <span className="font-semibold">{t('partners.eqGoodwill')}</span>
                  <span className="font-bold tabular-nums">
                    {formatCurrency(valuation.goodwillAmount, currency)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between py-1 text-rose-700">
                <span className="font-semibold">{t('partners.eqLiabilities')}</span>
                <span className="font-bold tabular-nums">
                  -{formatCurrency(valuation.totalLiabilities, currency)}
                </span>
              </div>
              <div className="text-[11px] text-slate-400 flex flex-wrap gap-3 ps-2">
                <span>
                  {t('partners.eqSuppliers', {
                    amount: formatCurrency(valuation.supplierPayables, currency),
                  })}
                </span>
                <span>
                  {t('partners.eqVat', {
                    amount: formatCurrency(valuation.vatLiability, currency),
                  })}
                </span>
                {valuation.otherLiabilities > 0 && (
                  <span>
                    {t('partners.eqOtherLiab', {
                      amount: formatCurrency(valuation.otherLiabilities, currency),
                    })}
                  </span>
                )}
              </div>
              <div className="pt-2 border-t border-slate-200 flex items-center justify-between font-extrabold text-slate-900">
                <span>{t('partners.eqNetEquity')}</span>
                <span className="text-base text-emerald-700 tabular-nums">
                  {formatCurrency(valuation.companyEquity, currency)}
                </span>
              </div>
            </div>

        {/* Share Price & Total Shares Card */}
        <div className="xl:col-span-3 bg-gradient-to-br from-blue-600 to-blue-800 rounded-xl p-4 text-white flex flex-col justify-between shadow-sm">
          <div>
            <div className="text-xs font-bold text-blue-100">
              {t('partners.sharePriceTitle')}
            </div>
            <div className="text-3xl font-extrabold tabular-nums mt-1">
              {canViewPartnerData
                ? formatCurrency(valuation.sharePrice, currency)
                : t('partners.hiddenValue')}
            </div>
            <div className="text-[11px] text-blue-100 mt-1">
              {t('partners.sharePriceFormula')}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-white/20 space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-blue-100">{t('partners.totalSharesLabel')}</span>
              <span className="font-extrabold tabular-nums">
                {formatNumber(Number(valuation.totalShares.toFixed(2)))}{' '}
                {t('partners.sharesUnit')}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-blue-100">{t('partners.ownerSharesLabel')}</span>
              <span className="font-bold tabular-nums">
                {formatNumber(ownerShares)} {t('partners.sharesUnit')}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-blue-100">
                {t('partners.activePartnerSharesLabel')}
              </span>
              <span className="font-bold tabular-nums">
                {t('partners.activePartnerCount', {
                  shares: formatNumber(Number(valuation.activePartnerShares.toFixed(2))),
                  count: formatNumber(valuation.activePartners.length),
                })}
              </span>
            </div>
          </div>
        </div>

        {/* Dedicated Owner Card */}
        <div className="xl:col-span-4 bg-white rounded-xl border-2 border-emerald-200 p-4 flex flex-col justify-between space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 inline-flex items-center justify-center shrink-0">
                <Award className="w-5 h-5" />
              </span>
              <div>
                <div className="text-[11px] font-bold text-emerald-700">
                  {t('partners.ownerCardBadge')}
                </div>
                <div className="text-sm font-extrabold text-slate-900">{ownerName}</div>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 text-xs font-extrabold tabular-nums">
              {t('partners.ownerPctBadge', {
                pct: `${formatNumber(Number(valuation.ownerPercent.toFixed(2)))}${pctSuffix}`,
              })}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="p-2.5 rounded-lg bg-[#F8FAFF] border border-blue-100">
              <div className="text-slate-500">{t('partners.ownerValueNow')}</div>
              <div className="text-sm font-extrabold text-blue-800 tabular-nums mt-0.5">
                {formatCurrency(valuation.ownerCurrentValue, currency)}
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-100">
              <div className="text-slate-500">{t('partners.ownerDistReceived')}</div>
              <div className="text-sm font-extrabold text-emerald-700 tabular-nums mt-0.5">
                {formatCurrency(ownerDistributedProfits, currency)}
              </div>
            </div>
          </div>

          <div className="text-[11px] text-slate-500 flex items-center justify-between pt-1 border-t border-slate-100">
            <span>
              {t('partners.ownerSharesFoot', { shares: formatNumber(ownerShares) })}
            </span>
            <span>{t('partners.ownerSeparateNote')}</span>
          </div>
        </div>
      </div>

      {/* Partners Table */}
      <div className="bg-white rounded-xl border border-blue-100 flex flex-col overflow-hidden">
        <div className="p-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-blue-600" />
            <h2 className="text-sm font-bold text-slate-900">
              {t('partners.tableTitle', {
                count: formatNumber(filteredPartners.length),
              })}
            </h2>
          </div>

          <div className="no-print flex items-center gap-2 flex-wrap">
            <div className="relative w-52">
              <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder={t('partners.searchPlaceholder')}
                className="w-full ps-9 pe-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'all', label: t('partners.filterAll') },
                  { id: 'active', label: t('partners.filterActive') },
                  { id: 'exited', label: t('partners.filterExited') },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(st.id);
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                    statusFilter === st.id
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-blue-50'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-start border-collapse text-xs">
            <thead className="bg-[#F4F8FF] text-slate-600 font-bold border-b border-blue-100">
              <tr>
                <th className="py-2.5 px-3 text-start">{t('partners.colPartner')}</th>
                <th className="py-2.5 px-3 text-start">{t('partners.colEntryDate')}</th>
                <th className="py-2.5 px-3 text-center">
                  <button
                    type="button"
                    onClick={() => setSortAsc((v) => !v)}
                    className="inline-flex items-center gap-1 hover:text-blue-700 cursor-pointer"
                  >
                    <span>{t('partners.colShares')}</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-center">{t('partners.colOwnership')}</th>
                <th className="py-2.5 px-3 text-center">{t('partners.colPaidAmount')}</th>
                <th className="py-2.5 px-3 text-center">{t('partners.colCurrentValue')}</th>
                <th className="py-2.5 px-3 text-center">{t('partners.colPnl')}</th>
                <th className="py-2.5 px-3 text-center">{t('partners.colDistributed')}</th>
                <th className="no-print py-2.5 px-3 text-center">
                  {t('partners.colActions')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedPartners.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-400">
                    {t('partners.emptyTable')}
                  </td>
                </tr>
              ) : (
                paginatedPartners.map((p) => {
                  const isActive = p.status === 'active';
                  const ownershipPct = isActive
                    ? (p.shares / valuation.totalShares) * 100
                    : 0;
                  const currentValue = isActive
                    ? p.shares * valuation.sharePrice
                    : p.exitPayout || 0;
                  const pnlAmount = currentValue - p.paidAmount;
                  const pnlPct =
                    p.paidAmount > 0 ? (pnlAmount / p.paidAmount) * 100 : 0;

                  return (
                    <tr key={p.id} className="hover:bg-blue-50/40">
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-slate-900 flex items-center gap-1.5">
                          <span>{p.name}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              isActive
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {isActive
                              ? t('partners.statusActive')
                              : t('partners.statusExited')}
                          </span>
                        </div>
                        {p.phone && (
                          <div className="text-[11px] text-slate-400 tabular-nums">
                            {p.phone}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-500 tabular-nums whitespace-nowrap">
                        <div>{formatDateTimeArabic(p.entryDate)}</div>
                        <div className="text-[10px] text-slate-400">
                          {t('partners.entryPriceMeta', {
                            price: formatCurrency(p.entrySharePrice, currency),
                          })}
                        </div>
                        <div className="text-[10px] text-blue-600 font-semibold">
                          {formatValuationMethodLabel(
                            t,
                            p.entryValuationMethod || 'cost',
                            p.entryValuationMidpointPercent
                          )}
                          {(p.entryGoodwillAmount || 0) > 0
                            ? t('partners.goodwillInline', {
                                amount: formatCurrency(p.entryGoodwillAmount || 0, currency),
                              })
                            : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center font-extrabold text-blue-700 tabular-nums">
                        {formatNumber(Number(p.shares.toFixed(2)))}{' '}
                        {t('partners.sharesUnit')}
                      </td>
                      <td className="py-2.5 px-3 text-center font-bold text-slate-800 tabular-nums">
                        {isActive
                          ? `${formatNumber(Number(ownershipPct.toFixed(2)))}${pctSuffix}`
                          : t('partners.exitedPctLabel')}
                      </td>
                      <td className="py-2.5 px-3 text-center font-semibold text-slate-700 tabular-nums">
                        {formatCurrency(p.paidAmount, currency)}
                      </td>
                      <td className="py-2.5 px-3 text-center font-extrabold text-slate-900 tabular-nums">
                        {formatCurrency(currentValue, currency)}
                      </td>
                      <td className="py-2.5 px-3 text-center tabular-nums">
                        <div
                          className={`inline-flex items-center gap-1 font-extrabold ${
                            pnlAmount >= 0 ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {pnlAmount >= 0 ? (
                            <TrendingUp className="w-3.5 h-3.5" />
                          ) : (
                            <TrendingDown className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {pnlAmount >= 0 ? '+' : ''}
                            {formatCurrency(pnlAmount, currency)}
                          </span>
                        </div>
                        <div
                          className={`text-[10px] font-bold ${
                            pnlAmount >= 0 ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          ({pnlPct >= 0 ? '+' : ''}
                          {formatNumber(Number(pnlPct.toFixed(2)))}
                          {pctSuffix})
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center font-bold text-emerald-700 tabular-nums">
                        {formatCurrency(p.distributedProfits, currency)}
                      </td>
                      <td className="no-print py-2.5 px-3">
                        <div className="flex items-center justify-center gap-1 flex-wrap">
                          <button
                            type="button"
                            onClick={() => {
                              setFocusedPartnerId(p.id);
                              setActiveSubTab('contract');
                            }}
                            title={t('partners.contractBtnTitle')}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg cursor-pointer"
                          >
                            <FileText className="w-3 h-3" />
                            <span>{t('partners.contractBtn')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setFocusedPartnerId(p.id);
                              setActiveSubTab('statement');
                            }}
                            title={t('partners.statementBtnTitle')}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg cursor-pointer"
                          >
                            <Wallet className="w-3 h-3" />
                            <span>{t('partners.statementBtn')}</span>
                          </button>
                          {isActive && (
                            <button
                              type="button"
                              onClick={() => {
                                setExitForm({
                                  exitDate: new Date().toISOString().slice(0, 10),
                                  settlementMethod: 'treasury',
                                  note: '',
                                });
                                setExitTarget(p);
                              }}
                              title={t('partners.exitBtnTitle')}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-lg cursor-pointer"
                            >
                              <LogOut className="w-3 h-3" />
                              <span>{t('partners.exitBtn')}</span>
                            </button>
                          )}
                          <InteractiveIconButton
                            onClick={() => setDeleteTarget(p)}
                            title={t('partners.deleteBtnTitle')}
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

        <div className="no-print px-4 py-2 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between text-xs text-slate-500">
          <span className="tabular-nums">
            {t('partners.footerCount', {
              shown: formatNumber(paginatedPartners.length),
              total: formatNumber(filteredPartners.length),
            })}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1 rounded border border-slate-200 bg-white disabled:opacity-40 cursor-pointer"
            >
              {t('partners.prev')}
            </button>
            <span className="px-2 font-bold tabular-nums">
              {formatNumber(safePage)} / {formatNumber(totalPages)}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="px-2.5 py-1 rounded border border-slate-200 bg-white disabled:opacity-40 cursor-pointer"
            >
              {t('partners.next')}
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Split: Share Price Chart + Profit Distributions History */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Share Price History Chart */}
        <div className="xl:col-span-7 bg-white rounded-xl border border-blue-100 p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {t('partners.chartTitle')}
              </h2>
              <p className="text-[11px] text-slate-500">
                {t('partners.chartSubtitle')}
              </p>
            </div>
            <span className="text-xs font-extrabold text-blue-700 tabular-nums">
              {t('partners.chartCurrentPrice', {
                price: canViewPartnerData
                  ? formatCurrency(valuation.sharePrice, currency)
                  : t('partners.hiddenValue'),
              })}
            </span>
          </div>

          <svg
            viewBox={`0 0 ${svgChart.width} ${svgChart.height}`}
            className="w-full h-44 overflow-visible"
            aria-label={t('partners.chartAriaLabel')}
          >
            <defs>
              <linearGradient id="sharePriceGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2563EB" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#2563EB" stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {svgChart.areaPath && (
              <path d={svgChart.areaPath} fill="url(#sharePriceGrad)" />
            )}
            {svgChart.linePath && (
              <path
                d={svgChart.linePath}
                fill="none"
                stroke="#2563EB"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {svgChart.coords.map((c, idx) => (
              <g key={c.pt.id}>
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={idx === svgChart.coords.length - 1 ? 6 : 4.5}
                  fill={idx === svgChart.coords.length - 1 ? '#059669' : '#2563EB'}
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
                <text
                  x={c.x}
                  y={c.y - 10}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="700"
                  fill="#1E3A8A"
                >
                  {formatNumber(Number(c.pt.sharePrice.toFixed(1)))}
                </text>
              </g>
            ))}
          </svg>

          <div className="max-h-36 overflow-y-auto desktop-scroll divide-y divide-slate-100 text-xs">
            {[...chartPoints].reverse().map((pt) => (
              <div
                key={pt.id}
                className="py-2 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-800 truncate">
                    {pt.event}
                  </div>
                  <div className="text-[10px] text-slate-400 tabular-nums">
                    {t('partners.chartPointMeta', {
                      date: formatDateTimeArabic(pt.date),
                      shares: formatNumber(Number(pt.totalShares.toFixed(2))),
                    })}
                  </div>
                </div>
                <div className="text-end shrink-0 tabular-nums">
                  <div className="font-extrabold text-blue-700">
                    {formatCurrency(pt.sharePrice, currency)}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {t('partners.chartCompanyVal', {
                      amount: formatCurrency(pt.companyValue, currency),
                    })}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Profit Distributions Log */}
        <div className="xl:col-span-5 bg-white rounded-xl border border-blue-100 p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h2 className="text-sm font-bold text-slate-900">
              {t('partners.distLogTitle', {
                count: formatNumber(profitDistributions.length),
              })}
            </h2>
            <button
              type="button"
              onClick={() => setDistModalOpen(true)}
              className="no-print text-xs font-bold text-blue-700 hover:underline cursor-pointer"
            >
              {t('partners.distNewBtn')}
            </button>
          </div>

          <div className="max-h-72 overflow-y-auto desktop-scroll divide-y divide-slate-100 text-xs">
            {profitDistributions.length === 0 ? (
              <div className="py-10 text-center text-slate-400">
                {t('partners.distEmpty')}
              </div>
            ) : (
              profitDistributions.map((d) => (
                <div key={d.id} className="py-2.5 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-emerald-700 tabular-nums">
                      {t('partners.distTotalLabel', {
                        amount: formatCurrency(d.totalAmount, currency),
                      })}
                    </span>
                    <span className="text-[10px] text-slate-400 tabular-nums">
                      {formatDateTimeArabic(d.date)}
                    </span>
                  </div>
                  <div className="text-[11px] bg-emerald-50/70 rounded-lg px-2.5 py-1.5 flex justify-between">
                    <span className="font-bold text-slate-800">
                      {t('partners.distOwnerLabel', {
                        pct: `${formatNumber(Number(d.ownerPercent.toFixed(1)))}${pctSuffix}`,
                      })}
                    </span>
                    <span className="font-extrabold text-emerald-700 tabular-nums">
                      {formatCurrency(d.ownerAmount, currency)}
                    </span>
                  </div>
                  {d.allocations.map((al) => (
                    <div
                      key={al.partnerId}
                      className="text-[11px] bg-slate-50 rounded-lg px-2.5 py-1 flex justify-between"
                    >
                      <span className="text-slate-700">
                        {al.partnerName} (
                        {formatNumber(Number(al.ownershipPercent.toFixed(1)))}
                        {pctSuffix}):
                      </span>
                      <span className="font-bold text-blue-700 tabular-nums">
                        {formatCurrency(al.amount, currency)}
                      </span>
                    </div>
                  ))}
                  {d.note && <div className="text-[11px] text-slate-400">{d.note}</div>}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
        </div>
      )}

      {/* Add Partner Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {t('partners.addModalTitle')}
              </h3>
              <InteractiveIconButton
                onClick={() => setAddModalOpen(false)}
                className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
              >
                <X className="w-4 h-4" />
              </InteractiveIconButton>
            </div>
            <form onSubmit={handleAddSubmit} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t('partners.partnerNameLabel')}
                </label>
                <input
                  type="text"
                  required
                  value={newPartner.name}
                  onChange={(e) =>
                    setNewPartner({ ...newPartner, name: e.target.value })
                  }
                  placeholder={t('partners.partnerNamePlaceholder')}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t('partners.phoneLabel')}
                  </label>
                  <input
                    type="text"
                    value={newPartner.phone}
                    onChange={(e) =>
                      setNewPartner({ ...newPartner, phone: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t('partners.entryDateLabel')}
                  </label>
                  <input
                    type="date"
                    required
                    value={newPartner.entryDate}
                    onChange={(e) =>
                      setNewPartner({ ...newPartner, entryDate: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t('partners.paidAmountLabel', { currency })}
                </label>
                <input
                  type="number"
                  min="1"
                  step="10"
                  required
                  value={newPartner.paidAmount || ''}
                  onChange={(e) =>
                    setNewPartner({
                      ...newPartner,
                      paidAmount: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-extrabold text-blue-700 tabular-nums"
                />
              </div>

              <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={newPartner.depositToTreasury}
                  onChange={(e) =>
                    setNewPartner({
                      ...newPartner,
                      depositToTreasury: e.target.checked,
                    })
                  }
                  className="rounded border-slate-300 text-blue-600"
                />
                <span>{t('partners.depositToTreasuryLabel')}</span>
              </label>

              {/* Live Calculation Preview */}
              <div className="bg-blue-50 border border-blue-100 rounded-xl p-3 space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{t('partners.previewEntryPrice')}</span>
                  <span className="font-extrabold text-blue-800 tabular-nums">
                    {formatCurrency(valuation.sharePrice, currency)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">{t('partners.previewMethod')}</span>
                  <span className="font-bold text-slate-800">
                    {formatValuationMethodLabel(
                      t,
                      valuation.valuationMethod,
                      valuation.valuationMidpointPercent
                    )}
                    {valuation.goodwillAmount > 0
                      ? t('partners.previewGoodwill', {
                          amount: formatCurrency(valuation.goodwillAmount, currency),
                        })
                      : ''}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">{t('partners.previewShares')}</span>
                  <span className="font-extrabold text-emerald-700 tabular-nums">
                    {formatNumber(Number(previewNewPartnerShares.toFixed(2)))}{' '}
                    {t('partners.sharesUnit')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">{t('partners.previewPct')}</span>
                  <span className="font-bold text-slate-800 tabular-nums">
                    {formatNumber(Number(previewNewOwnershipPct.toFixed(2)))}
                    {pctSuffix}
                  </span>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t('partners.notesLabel')}
                </label>
                <input
                  type="text"
                  value={newPartner.notes}
                  onChange={(e) =>
                    setNewPartner({ ...newPartner, notes: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="px-4 py-2 font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  {t('partners.cancelBtn')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                >
                  {t('partners.commitAddBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Distribute Profits Modal */}
      {distModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {t('partners.distModalTitle')}
              </h3>
              <InteractiveIconButton
                onClick={() => setDistModalOpen(false)}
                className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
              >
                <X className="w-4 h-4" />
              </InteractiveIconButton>
            </div>
            <form onSubmit={handleDistSubmit} className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t('partners.distTotalAmountLabel', { currency })}
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="10"
                    required
                    value={distForm.totalAmount || ''}
                    onChange={(e) =>
                      setDistForm({
                        ...distForm,
                        totalAmount: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-extrabold text-emerald-700 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t('partners.distDateLabel')}
                  </label>
                  <input
                    type="date"
                    required
                    value={distForm.date}
                    onChange={(e) =>
                      setDistForm({ ...distForm, date: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={distForm.deductFromTreasury}
                  onChange={(e) =>
                    setDistForm({
                      ...distForm,
                      deductFromTreasury: e.target.checked,
                    })
                  }
                  className="rounded border-slate-300 text-blue-600"
                />
                <span>{t('partners.distDeductLabel')}</span>
              </label>

              {/* Allocation Preview */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1.5 max-h-48 overflow-y-auto desktop-scroll">
                <div className="font-bold text-slate-700 mb-1">
                  {t('partners.distPreviewTitle')}
                </div>
                <div className="flex justify-between text-emerald-800 font-bold bg-emerald-50 px-2.5 py-1.5 rounded-lg">
                  <span>
                    {ownerName} (
                    {formatNumber(Number(valuation.ownerPercent.toFixed(2)))}
                    {pctSuffix})
                  </span>
                  <span className="tabular-nums">
                    {formatCurrency(
                      distForm.totalAmount * (ownerShares / valuation.totalShares),
                      currency
                    )}
                  </span>
                </div>
                {valuation.activePartners.map((p) => {
                  const pct = (p.shares / valuation.totalShares) * 100;
                  const amt = distForm.totalAmount * (p.shares / valuation.totalShares);
                  return (
                    <div
                      key={p.id}
                      className="flex justify-between px-2.5 py-1.5 bg-white rounded-lg border border-slate-100"
                    >
                      <span className="font-semibold text-slate-700">
                        {p.name} ({formatNumber(Number(pct.toFixed(2)))}
                        {pctSuffix})
                      </span>
                      <span className="font-bold text-blue-700 tabular-nums">
                        {formatCurrency(amt, currency)}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t('partners.distNoteLabel')}
                </label>
                <input
                  type="text"
                  value={distForm.note}
                  onChange={(e) =>
                    setDistForm({ ...distForm, note: e.target.value })
                  }
                  placeholder={t('partners.distNotePlaceholder')}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDistModalOpen(false)}
                  className="px-4 py-2 font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  {t('partners.cancelBtn')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                >
                  {t('partners.distSubmitBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Partner Exit Settlement Modal */}
      {exitTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-amber-200 shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 bg-amber-50 border-b border-amber-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-amber-900">
                {t('partners.exitModalTitle', { name: exitTarget.name })}
              </h3>
              <InteractiveIconButton
                onClick={() => setExitTarget(null)}
                className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
              >
                <X className="w-4 h-4" />
              </InteractiveIconButton>
            </div>
            <form onSubmit={handleExitSubmit} className="p-5 space-y-3 text-xs">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{t('partners.exitSharesLabel')}</span>
                  <span className="font-bold tabular-nums">
                    {formatNumber(Number(exitTarget.shares.toFixed(2)))}{' '}
                    {t('partners.sharesUnit')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">{t('partners.exitPriceLabel')}</span>
                  <span className="font-bold text-blue-700 tabular-nums">
                    {formatCurrency(valuation.sharePrice, currency)}
                  </span>
                </div>
                <div className="flex justify-between pt-1.5 border-t border-slate-200 text-sm font-extrabold">
                  <span>{t('partners.exitSettlementLabel')}</span>
                  <span className="text-emerald-700 tabular-nums">
                    {formatCurrency(
                      exitTarget.shares * valuation.sharePrice,
                      currency
                    )}
                  </span>
                </div>
                <div className="flex justify-between text-[11px] text-slate-500">
                  <span>{t('partners.exitPnlLabel')}</span>
                  <span className="font-bold tabular-nums">
                    {formatCurrency(
                      exitTarget.shares * valuation.sharePrice - exitTarget.paidAmount,
                      currency
                    )}
                  </span>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t('partners.exitDateLabel')}
                </label>
                <input
                  type="date"
                  required
                  value={exitForm.exitDate}
                  onChange={(e) =>
                    setExitForm({ ...exitForm, exitDate: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t('partners.exitMethodLabel')}
                </label>
                <select
                  value={exitForm.settlementMethod}
                  onChange={(e) =>
                    setExitForm({
                      ...exitForm,
                      settlementMethod: e.target.value as 'treasury' | 'liability',
                    })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-semibold"
                >
                  <option value="treasury">{t('partners.exitMethodTreasury')}</option>
                  <option value="liability">{t('partners.exitMethodLiability')}</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t('partners.exitNotesLabel')}
                </label>
                <input
                  type="text"
                  value={exitForm.note}
                  onChange={(e) =>
                    setExitForm({ ...exitForm, note: e.target.value })
                  }
                  placeholder={t('partners.exitNotesPlaceholder')}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setExitTarget(null)}
                  className="px-4 py-2 font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  {t('partners.cancelBtn')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-lg cursor-pointer"
                >
                  {t('partners.exitSubmitBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Owner, Valuation Method, Goodwill & Salary Settings Modal */}
      {ownerModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-xl w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between shrink-0">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-blue-600" />
                <span>{t('partners.ownerModalTitle')}</span>
              </h3>
              <InteractiveIconButton
                onClick={() => setOwnerModalOpen(false)}
                className="w-8 h-8 rounded-lg text-slate-500 hover:bg-white"
              >
                <X className="w-4 h-4" />
              </InteractiveIconButton>
            </div>
            <form onSubmit={handleOwnerSave} className="p-5 space-y-4 text-xs overflow-y-auto desktop-scroll">
              {/* Inventory Valuation Method */}
              <div className="space-y-2">
                <label className="block font-extrabold text-slate-800">
                  {t('partners.valMethodTitle')}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(
                    [
                      {
                        id: 'cost',
                        title: t('partners.valCostTitle'),
                        desc: t('partners.valCostDesc'),
                      },
                      {
                        id: 'sell',
                        title: t('partners.valSellTitle'),
                        desc: t('partners.valSellDesc'),
                      },
                      {
                        id: 'midpoint',
                        title: t('partners.valMidTitle'),
                        desc: t('partners.valMidDesc'),
                      },
                    ] as const
                  ).map((opt) => {
                    const selected = ownerForm.inventoryValuationMethod === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setOwnerForm({
                            ...ownerForm,
                            inventoryValuationMethod: opt.id,
                          })
                        }
                        className={`p-2.5 rounded-xl border text-start transition-colors cursor-pointer ${
                          selected
                            ? 'border-blue-600 bg-blue-50 text-blue-900'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <div className="font-extrabold">{opt.title}</div>
                        <div className="text-[10px] opacity-75">{opt.desc}</div>
                      </button>
                    );
                  })}
                </div>

                {ownerForm.inventoryValuationMethod === 'midpoint' && (
                  <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-100 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="font-bold text-blue-900">
                        {t('partners.valMidPctLabel')}
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="1"
                        value={ownerForm.valuationMidpointPercent}
                        onChange={(e) =>
                          setOwnerForm({
                            ...ownerForm,
                            valuationMidpointPercent: Math.min(
                              100,
                              Math.max(0, Number(e.target.value) || 0)
                            ),
                          })
                        }
                        className="w-24 px-2.5 py-1 border border-blue-200 rounded-lg bg-white text-center font-extrabold text-blue-800 tabular-nums"
                      />
                    </div>
                    <div className="text-[10px] text-blue-700">
                      {t('partners.valMidFormula', {
                        pct: `${formatNumber(ownerForm.valuationMidpointPercent)}${pctSuffix}`,
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Goodwill + Other Liabilities */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t('partners.goodwillLabel', { currency })}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="100"
                    value={ownerForm.goodwillAmount}
                    onChange={(e) =>
                      setOwnerForm({
                        ...ownerForm,
                        goodwillAmount: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-extrabold text-indigo-700 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t('partners.otherLiabLabel', { currency })}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="10"
                    value={ownerForm.otherLiabilities}
                    onChange={(e) =>
                      setOwnerForm({
                        ...ownerForm,
                        otherLiabilities: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-bold tabular-nums"
                  />
                </div>
              </div>

              {/* Owner Name & Shares */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t('partners.ownerNameLabel')}
                  </label>
                  <input
                    type="text"
                    required
                    value={ownerForm.ownerName}
                    onChange={(e) =>
                      setOwnerForm({ ...ownerForm, ownerName: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t('partners.ownerSharesInputLabel')}
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={ownerForm.ownerShares}
                    onChange={(e) =>
                      setOwnerForm({
                        ...ownerForm,
                        ownerShares: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-bold tabular-nums"
                  />
                </div>
              </div>

              {/* Owner Salary Separation Settings */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="font-extrabold text-slate-800">
                  {t('partners.ownerSalarySection')}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {t('partners.linkEmployeeLabel')}
                    </label>
                    <select
                      value={ownerForm.ownerEmployeeId}
                      onChange={(e) => {
                        const empId = e.target.value;
                        const emp = employees.find((item) => item.id === empId);
                        setOwnerForm({
                          ...ownerForm,
                          ownerEmployeeId: empId,
                          ownerMonthlySalary:
                            emp && ownerForm.ownerMonthlySalary === 0
                              ? emp.baseSalary
                              : ownerForm.ownerMonthlySalary,
                        });
                      }}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-semibold"
                    >
                      <option value="">{t('partners.noEmployeeLink')}</option>
                      {employees.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.name} ({emp.role})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {t('partners.ownerSalaryLabel', { currency })}
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="100"
                      value={ownerForm.ownerMonthlySalary}
                      onChange={(e) =>
                        setOwnerForm({
                          ...ownerForm,
                          ownerMonthlySalary: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg font-bold tabular-nums"
                    />
                  </div>
                </div>
              </div>

              {/* Live Preview Box */}
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 space-y-1 text-xs">
                <div className="font-extrabold text-emerald-900">
                  {t('partners.modalPreviewTitle')}
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">{t('partners.modalPreviewInv')}</span>
                  <strong className="tabular-nums">
                    {formatCurrency(modalValuationPreview.inventoryValuation, currency)}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">{t('partners.modalPreviewEquity')}</span>
                  <strong className="tabular-nums text-emerald-700">
                    {formatCurrency(modalValuationPreview.companyEquity, currency)}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">{t('partners.modalPreviewPrice')}</span>
                  <strong className="tabular-nums text-blue-700">
                    {formatCurrency(modalValuationPreview.sharePrice, currency)}
                  </strong>
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setOwnerModalOpen(false)}
                  className="px-4 py-2 font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  {t('partners.cancelBtn')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                >
                  {t('partners.saveSettingsBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmModal
        open={deleteTarget !== null}
        title={t('partners.deleteModalTitle')}
        message={
          deleteTarget
            ? t('partners.deleteModalMsg', { name: deleteTarget.name })
            : ''
        }
        onConfirm={() => {
          if (deleteTarget) onDeletePartner(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
