import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Calculator,
  CheckCircle2,
  ExternalLink,
  GraduationCap,
  Package,
  Play,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingCart,
  UserCog,
} from 'lucide-react';
import { NavTab, UserRole } from '../types/store';
import { useI18n } from '../i18n/I18nContext';
import { formatNumber } from '../utils/formatters';

interface UserGuideViewProps {
  onNavigate: (tab: NavTab) => void;
  currentRole?: UserRole;
  trainingMode?: boolean;
  onToggleTrainingMode?: (enable: boolean) => void;
  onResetTrainingSandbox?: () => void;
}

interface GuideEntry {
  id: string;
  section: string;
  title: string;
  tab: NavTab;
  summary: string;
  steps: string[];
}

interface RoleTrainingGuide {
  role: UserRole;
  label: string;
  subtitle: string;
  screens: { label: string; tab: NavTab }[];
  steps: string[];
  shortcuts?: string[];
  practiceTip: string;
}

const roleIcon = (role: UserRole) => {
  switch (role) {
    case 'cashier':
      return <ShoppingCart className="w-4 h-4" />;
    case 'warehouse':
      return <Package className="w-4 h-4" />;
    case 'accountant':
      return <Calculator className="w-4 h-4" />;
    default:
      return <UserCog className="w-4 h-4" />;
  }
};

export const UserGuideView: React.FC<UserGuideViewProps> = ({
  onNavigate,
  currentRole = 'admin',
  trainingMode = false,
  onToggleTrainingMode,
  onResetTrainingSandbox,
}) => {
  const { t, dir } = useI18n();
  const [search, setSearch] = useState('');
  const [sectionFilter, setSectionFilter] = useState<string>('__all__');
  const [selectedRole, setSelectedRole] = useState<UserRole>(currentRole);

  const roleGuides: RoleTrainingGuide[] = useMemo(
    () => [
      {
        role: 'cashier',
        label: t('userGuide.roleCashierLabel'),
        subtitle: t('userGuide.roleCashierSub'),
        screens: [
          { label: t('userGuide.scrPos'), tab: 'pos' },
          { label: t('userGuide.scrShifts'), tab: 'cashierShifts' },
          { label: t('userGuide.scrSalesReturns'), tab: 'salesReturns' },
          { label: t('userGuide.scrOnlineOrders'), tab: 'onlineOrders' },
        ],
        steps: [
          t('userGuide.roleCashierS1'),
          t('userGuide.roleCashierS2'),
          t('userGuide.roleCashierS3'),
          t('userGuide.roleCashierS4'),
          t('userGuide.roleCashierS5'),
        ],
        shortcuts: [
          t('userGuide.roleCashierK1'),
          t('userGuide.roleCashierK2'),
          t('userGuide.roleCashierK3'),
        ],
        practiceTip: t('userGuide.roleCashierTip'),
      },
      {
        role: 'warehouse',
        label: t('userGuide.roleWarehouseLabel'),
        subtitle: t('userGuide.roleWarehouseSub'),
        screens: [
          { label: t('userGuide.scrInventory'), tab: 'inventory' },
          { label: t('userGuide.scrPurchases'), tab: 'purchases' },
          { label: t('userGuide.scrPurchaseOrders'), tab: 'purchaseOrders' },
          { label: t('userGuide.scrWarehouses'), tab: 'warehouses' },
          { label: t('userGuide.scrStocktake'), tab: 'stocktake' },
          { label: t('userGuide.scrStockAdj'), tab: 'stockAdjustments' },
          { label: t('userGuide.scrDeliveries'), tab: 'deliveries' },
        ],
        steps: [
          t('userGuide.roleWarehouseS1'),
          t('userGuide.roleWarehouseS2'),
          t('userGuide.roleWarehouseS3'),
          t('userGuide.roleWarehouseS4'),
          t('userGuide.roleWarehouseS5'),
        ],
        practiceTip: t('userGuide.roleWarehouseTip'),
      },
      {
        role: 'accountant',
        label: t('userGuide.roleAccountantLabel'),
        subtitle: t('userGuide.roleAccountantSub'),
        screens: [
          { label: t('userGuide.scrTreasury'), tab: 'treasury' },
          { label: t('userGuide.scrReceipts'), tab: 'receipts' },
          { label: t('userGuide.scrDisbursements'), tab: 'disbursements' },
          { label: t('userGuide.scrCheques'), tab: 'chequesInstallments' },
          { label: t('userGuide.scrJournal'), tab: 'journalLedger' },
          { label: t('userGuide.scrProfitLoss'), tab: 'profitLoss' },
          { label: t('userGuide.scrTaxes'), tab: 'taxes' },
          { label: t('userGuide.scrIntegrity'), tab: 'dataIntegrity' },
        ],
        steps: [
          t('userGuide.roleAccountantS1'),
          t('userGuide.roleAccountantS2'),
          t('userGuide.roleAccountantS3'),
          t('userGuide.roleAccountantS4'),
          t('userGuide.roleAccountantS5'),
        ],
        practiceTip: t('userGuide.roleAccountantTip'),
      },
      {
        role: 'admin',
        label: t('userGuide.roleAdminLabel'),
        subtitle: t('userGuide.roleAdminSub'),
        screens: [
          { label: t('userGuide.scrExecDash'), tab: 'executiveDashboard' },
          { label: t('userGuide.scrBudget'), tab: 'budgetPlanning' },
          { label: t('userGuide.scrCashFlow'), tab: 'cashFlowForecast' },
          { label: t('userGuide.scrPartners'), tab: 'partners' },
          { label: t('userGuide.scrUsers'), tab: 'users' },
          { label: t('userGuide.scrSettings'), tab: 'settings' },
        ],
        steps: [
          t('userGuide.roleAdminS1'),
          t('userGuide.roleAdminS2'),
          t('userGuide.roleAdminS3'),
          t('userGuide.roleAdminS4'),
          t('userGuide.roleAdminS5'),
        ],
        practiceTip: t('userGuide.roleAdminTip'),
      },
    ],
    [t]
  );

  const guideItems: GuideEntry[] = useMemo(
    () => [
      { id: 'g-exec', section: t('userGuide.secManagement'), title: t('userGuide.gExecTitle'), tab: 'executiveDashboard', summary: t('userGuide.gExecSummary'), steps: [t('userGuide.gExecS1'), t('userGuide.gExecS2')] },
      { id: 'g-pos', section: t('userGuide.secSales'), title: t('userGuide.gPosTitle'), tab: 'pos', summary: t('userGuide.gPosSummary'), steps: [t('userGuide.gPosS1'), t('userGuide.gPosS2'), t('userGuide.gPosS3')] },
      { id: 'g-budget', section: t('userGuide.secPlanning'), title: t('userGuide.gBudgetTitle'), tab: 'budgetPlanning', summary: t('userGuide.gBudgetSummary'), steps: [t('userGuide.gBudgetS1'), t('userGuide.gBudgetS2'), t('userGuide.gBudgetS3')] },
      { id: 'g-deep', section: t('userGuide.secPlanning'), title: t('userGuide.gDeepTitle'), tab: 'profitabilityDeep', summary: t('userGuide.gDeepSummary'), steps: [t('userGuide.gDeepS1'), t('userGuide.gDeepS2')] },
      { id: 'g-cashflow', section: t('userGuide.secFinance'), title: t('userGuide.gCashTitle'), tab: 'cashFlowForecast', summary: t('userGuide.gCashSummary'), steps: [t('userGuide.gCashS1'), t('userGuide.gCashS2')] },
      { id: 'g-partners', section: t('userGuide.secPartners'), title: t('userGuide.gPartnerTitle'), tab: 'partnerReport', summary: t('userGuide.gPartnerSummary'), steps: [t('userGuide.gPartnerS1'), t('userGuide.gPartnerS2')] },
      { id: 'g-accounting', section: t('userGuide.secAccounting'), title: t('userGuide.gAccTitle'), tab: 'dataIntegrity', summary: t('userGuide.gAccSummary'), steps: [t('userGuide.gAccS1'), t('userGuide.gAccS2')] },
    ],
    [t]
  );

  const humanReviewChecklist = useMemo(
    () => [
      { title: t('userGuide.hr1Title'), detail: t('userGuide.hr1Detail'), tab: 'taxes' as NavTab },
      { title: t('userGuide.hr2Title'), detail: t('userGuide.hr2Detail'), tab: 'taxes' as NavTab },
      { title: t('userGuide.hr3Title'), detail: t('userGuide.hr3Detail'), tab: 'users' as NavTab },
      { title: t('userGuide.hr4Title'), detail: t('userGuide.hr4Detail'), tab: 'budgetPlanning' as NavTab },
    ],
    [t]
  );

  const sections = useMemo(
    () => ['__all__', ...Array.from(new Set(guideItems.map((g) => g.section)))],
    [guideItems]
  );

  const activeRoleGuide = useMemo(
    () => roleGuides.find((r) => r.role === selectedRole) || roleGuides[0],
    [roleGuides, selectedRole]
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return guideItems.filter((item) => {
      if (sectionFilter !== '__all__' && item.section !== sectionFilter) return false;
      if (
        q &&
        !item.title.toLowerCase().includes(q) &&
        !item.summary.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [guideItems, search, sectionFilter]);

  return (
    <div dir={dir} className="h-full flex flex-col gap-4 overflow-y-auto desktop-scroll pe-1">
      <div className="bg-white rounded-2xl border border-blue-100 p-4 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-blue-600" />
            <span>{t('userGuide.title')}</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {t('userGuide.subtitle')}
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('userGuide.searchPlaceholder')}
            className="w-full ps-9 pe-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
          />
        </div>
      </div>

      <div
        className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-4 shrink-0 ${
          trainingMode
            ? 'bg-emerald-50 border-emerald-300'
            : 'bg-indigo-50/70 border-indigo-200'
        }`}
      >
        <div className="flex items-start gap-3 max-w-2xl">
          <span
            className={`w-11 h-11 rounded-2xl inline-flex items-center justify-center shrink-0 ${
              trainingMode
                ? 'bg-emerald-600 text-white'
                : 'bg-indigo-600 text-white'
            }`}
          >
            <GraduationCap className="w-6 h-6" />
          </span>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-extrabold text-slate-900">
                {t('userGuide.trainingTitle')}
              </h2>
              {trainingMode && (
                <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[11px] font-extrabold">
                  {t('userGuide.trainingActiveBadge')}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {trainingMode ? t('userGuide.trainingActiveDesc') : t('userGuide.trainingIdleDesc')}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {trainingMode ? (
            <>
              <button
                type="button"
                onClick={() => onNavigate('pos')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 cursor-pointer"
              >
                <ShoppingCart className="w-4 h-4" />
                <span>{t('userGuide.tryPosBtn')}</span>
              </button>
              {onResetTrainingSandbox && (
                <button
                  type="button"
                  onClick={onResetTrainingSandbox}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-emerald-300 text-emerald-800 text-xs font-bold hover:bg-emerald-100 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>{t('userGuide.resetSandboxBtn')}</span>
                </button>
              )}
              {onToggleTrainingMode && (
                <button
                  type="button"
                  onClick={() => onToggleTrainingMode(false)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 cursor-pointer"
                >
                  <span>{t('userGuide.endTrainingBtn')}</span>
                </button>
              )}
            </>
          ) : (
            onToggleTrainingMode && (
              <button
                type="button"
                onClick={() => onToggleTrainingMode(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-extrabold hover:bg-indigo-700 cursor-pointer shadow-xs"
              >
                <Play className="w-4 h-4" />
                <span>{t('userGuide.startTrainingBtn')}</span>
              </button>
            )
          )}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-blue-100 p-4 space-y-4 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              {t('userGuide.roleGuidesTitle')}
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {t('userGuide.roleGuidesSubtitle')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {roleGuides.map((rg) => (
              <button
                key={rg.role}
                type="button"
                onClick={() => setSelectedRole(rg.role)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                  selectedRole === rg.role
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-50 border border-slate-200 text-slate-700 hover:bg-blue-50'
                }`}
              >
                {roleIcon(rg.role)}
                <span>{rg.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                {roleIcon(activeRoleGuide.role)}
                <span>{activeRoleGuide.label}</span>
              </div>
              <p className="text-xs text-slate-600 mt-0.5">{activeRoleGuide.subtitle}</p>
            </div>
            {activeRoleGuide.shortcuts && (
              <div className="flex flex-wrap items-center gap-1.5">
                {activeRoleGuide.shortcuts.map((sc) => (
                  <span
                    key={sc}
                    className="px-2 py-1 rounded-lg bg-white border border-blue-200 text-[11px] font-bold text-blue-700"
                  >
                    {sc}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div>
            <div className="text-[11px] font-bold text-slate-500 mb-2">
              {t('userGuide.roleScreensLabel')}
            </div>
            <div className="flex flex-wrap gap-2">
              {activeRoleGuide.screens.map((scr) => (
                <button
                  key={scr.tab}
                  type="button"
                  onClick={() => onNavigate(scr.tab)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-bold text-blue-700 hover:bg-blue-50 cursor-pointer"
                >
                  <span>{scr.label}</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-[11px] font-bold text-slate-500">
              {t('userGuide.roleStepsLabel')}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
              {activeRoleGuide.steps.map((step, index) => (
                <div
                  key={index}
                  className="bg-white rounded-xl border border-slate-200 p-3 flex items-start gap-2.5"
                >
                  <span className="w-6 h-6 rounded-full bg-blue-600 text-white text-[11px] font-extrabold inline-flex items-center justify-center shrink-0 tabular-nums">
                    {formatNumber(index + 1)}
                  </span>
                  <span className="text-slate-800 leading-relaxed">{step}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl bg-blue-50 border border-blue-200 px-3.5 py-2.5 text-xs text-blue-900">
            <strong>{t('userGuide.practiceTipLabel')}</strong> {activeRoleGuide.practiceTip}
          </div>
        </div>
      </div>

      <div className="bg-amber-50/70 rounded-2xl border border-amber-200 p-4 space-y-3 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-amber-950 flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-amber-600" />
            <span>{t('userGuide.humanReviewTitle')}</span>
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('dataIntegrity')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-amber-300 text-amber-900 text-xs font-bold hover:bg-amber-100 cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>{t('userGuide.liveFormulaBtn')}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {humanReviewChecklist.map((chk, idx) => (
            <div
              key={idx}
              className="bg-white rounded-xl border border-amber-200 p-3.5 flex flex-col justify-between gap-2"
            >
              <div className="space-y-1">
                <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>{chk.title}</span>
                </div>
                <p className="text-slate-600 leading-relaxed">{chk.detail}</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate(chk.tab)}
                className="text-start text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
              >
                {t('userGuide.openReviewBtn')} {dir === 'rtl' ? '←' : '→'}
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs shrink-0">
        {sections.map((sec) => (
          <button
            key={sec}
            type="button"
            onClick={() => setSectionFilter(sec)}
            className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer ${
              sectionFilter === sec
                ? 'bg-blue-600 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-blue-50'
            }`}
          >
            {sec === '__all__' ? t('userGuide.allSections') : sec}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 shrink-0 pb-4">
        {filteredItems.map((item) => (
          <div
            key={item.id}
            className="bg-white rounded-2xl border border-blue-100 p-4 flex flex-col justify-between gap-3"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-blue-600">{item.section}</span>
                <button
                  type="button"
                  onClick={() => onNavigate(item.tab)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 text-[11px] font-bold hover:bg-blue-100 cursor-pointer"
                >
                  <span>{t('userGuide.openScreenBtn')}</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              </div>
              <h3 className="text-sm font-extrabold text-slate-900">{item.title}</h3>
              <p className="text-xs text-slate-600">{item.summary}</p>
              <ul className="list-disc ps-5 space-y-1 text-xs text-slate-700 pt-1">
                {item.steps.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
