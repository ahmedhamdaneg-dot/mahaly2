import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Building2,
  ChevronDown,
  Clock,
  CloudCheck,
  CloudOff,
  Crown,
  FlaskConical,
  GraduationCap,
  HardDrive,
  HelpCircle,
  Lock,
  LogOut,
  Moon,
  Palette,
  RefreshCw,
  Search,
  Settings,
  Sun,
  UserCircle2,
  X,
} from 'lucide-react';
import { CloudSyncMetadata } from '../services/firestoreSync';
import { AppEnvironment } from '../utils/appEnvironment';
import {
  HOME_SECTIONS,
  HomeCardAction,
  HomeCardConfig,
  ROLE_DISPLAY_NAMES,
} from '../config/navigationConfig';
import {
  Branch,
  CategoryId,
  ChequeRecord,
  Customer,
  Invoice,
  NavTab,
  PagePermission,
  Product,
  UserRole,
} from '../types/store';
import { formatCurrency, formatNumber, formatTimeArabic } from '../utils/formatters';
import { InteractiveIconButton } from './InteractiveIconButton';
import { PWAInstallButton } from './PWAInstallButton';
import { StoreLogo } from './StoreLogo';
import { CompactLanguageSwitcher, useI18n } from '../i18n';

interface OverdueInstallmentAlert {
  planId: string;
  planNumber: number;
  customerName: string;
  dueDate: string;
  amount: number;
}

interface AppHeaderProps {
  storeName: string;
  storeSubtitle: string;
  logoUrl?: string;
  showHeaderLogo?: boolean;
  isOwnerSuperAdmin?: boolean;
  currentUser: {
    id: string;
    fullName: string;
    role: UserRole;
    email?: string;
  };
  currency: string;
  branches: Branch[];
  activeBranchId?: string;
  globalSearch: string;
  onChangeGlobalSearch: (q: string) => void;
  globalSearchResults: {
    products: Product[];
    customers: Customer[];
    invoices: Invoice[];
  } | null;
  lowStockProducts: Product[];
  dueChequesAlerts: ChequeRecord[];
  overdueInstallmentAlerts: OverdueInstallmentAlert[];
  alertsOpen: boolean;
  onToggleAlerts: () => void;
  onCloseAlerts: () => void;
  formattedClock: string;
  formattedDate: string;
  isOnline?: boolean;
  syncMeta?: CloudSyncMetadata;
  lastSavedAt?: string;
  darkMode?: boolean;
  canAccess: (tab: NavTab, action?: keyof PagePermission) => boolean;
  onGoHome: () => void;
  onSelectNav: (tab: NavTab, action?: HomeCardAction) => void;
  onSelectProductFromSearch: (category: CategoryId) => void;
  onPreviewInvoice: (invoice: Invoice) => void;
  onSelectActiveBranch: (branchId: string) => void;
  onSelectLowStock: () => void;
  onOpenOnboarding: () => void;
  onOpenAppearance?: () => void;
  onToggleDarkMode: () => void;
  onLockSession: () => void;
  onLogout: () => void;
  activeEnv?: AppEnvironment;
  trainingMode?: boolean;
  onToggleTrainingMode?: (enable: boolean) => void;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  storeName,
  storeSubtitle,
  logoUrl,
  showHeaderLogo = true,
  isOwnerSuperAdmin = false,
  currentUser,
  currency,
  branches,
  activeBranchId,
  globalSearch,
  onChangeGlobalSearch,
  globalSearchResults,
  lowStockProducts,
  dueChequesAlerts,
  overdueInstallmentAlerts,
  alertsOpen,
  onToggleAlerts,
  onCloseAlerts,
  formattedClock,
  formattedDate,
  isOnline = true,
  syncMeta,
  lastSavedAt,
  darkMode = false,
  canAccess,
  onGoHome,
  onSelectNav,
  onSelectProductFromSearch,
  onPreviewInvoice,
  onSelectActiveBranch,
  onSelectLowStock,
  onOpenOnboarding,
  onOpenAppearance,
  onToggleDarkMode,
  onLockSession,
  onLogout,
  activeEnv = 'live',
  trainingMode = false,
  onToggleTrainingMode,
}) => {
  const { t, dir } = useI18n();
  const tr = (key: string, fallback: string) => {
    const val = t(key);
    return val === key ? fallback : val;
  };
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  const canViewProducts = canAccess('pos', 'view') || canAccess('inventory', 'view');
  const canViewCustomers = canAccess('customers', 'view');
  const canViewInvoices = canAccess('invoices', 'view');

  const visibleProducts = canViewProducts ? globalSearchResults?.products || [] : [];
  const visibleCustomers = canViewCustomers ? globalSearchResults?.customers || [] : [];
  const visibleInvoices = canViewInvoices ? globalSearchResults?.invoices || [] : [];

  const matchingScreens = useMemo<HomeCardConfig[]>(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return [];
    const seen = new Set<string>();
    const out: HomeCardConfig[] = [];
    for (const sec of HOME_SECTIONS) {
      for (const item of sec.items) {
        const primaryOk = canAccess(item.tab, item.requiredAction || 'view');
        const extraOk = item.extraRequiredTab
          ? canAccess(item.extraRequiredTab, 'view')
          : true;
        if (!primaryOk || !extraOk) continue;
        const translatedLabel = tr(`homeTiles.${item.key}.label`, item.label);
        const translatedDesc = tr(`homeTiles.${item.key}.desc`, item.description);
        const translatedSection = tr(`sections.${sec.id}`, sec.groupTitle);
        if (
          item.label.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          sec.groupTitle.toLowerCase().includes(q) ||
          translatedLabel.toLowerCase().includes(q) ||
          translatedDesc.toLowerCase().includes(q) ||
          translatedSection.toLowerCase().includes(q)
        ) {
          if (!seen.has(item.key)) {
            seen.add(item.key);
            out.push(item);
          }
        }
      }
    }
    return out.slice(0, 6);
  }, [globalSearch, canAccess, t]);

  const canViewInventoryAlerts = canAccess('inventory', 'view');
  const canViewChequesAlerts = canAccess('chequesInstallments', 'view');

  const visibleAlertsCount =
    (canViewInventoryAlerts ? lowStockProducts.length : 0) +
    (canViewChequesAlerts
      ? dueChequesAlerts.length + overdueInstallmentAlerts.length
      : 0);

  // Ctrl+K / Cmd+K global search shortcut
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (window.innerWidth < 768) {
          setMobileSearchOpen(true);
          window.setTimeout(() => mobileSearchInputRef.current?.focus(), 40);
        } else {
          searchInputRef.current?.focus();
          searchInputRef.current?.select();
        }
      } else if (e.key === 'Escape') {
        if (userMenuOpen || mobileSearchOpen || globalSearch) {
          e.preventDefault();
        }
        if (userMenuOpen) {
          setUserMenuOpen(false);
        }
        if (mobileSearchOpen) {
          setMobileSearchOpen(false);
        }
        if (globalSearch) {
          onChangeGlobalSearch('');
          searchInputRef.current?.blur();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [userMenuOpen, mobileSearchOpen, globalSearch, onChangeGlobalSearch]);

  // Close user menu on outside click
  useEffect(() => {
    if (!userMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [userMenuOpen]);

  const syncLabel = !isOnline
    ? t('header.syncOffline')
    : syncMeta?.hasPendingWrites
      ? t('header.syncSyncing')
      : t('header.syncOnline');

  const syncBadgeClass = !isOnline
    ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800'
    : syncMeta?.hasPendingWrites
      ? 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800'
      : 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800';

  const renderSearchDropdown = () => {
    if (!globalSearchResults) return null;
    const hasResults =
      matchingScreens.length > 0 ||
      visibleProducts.length > 0 ||
      visibleCustomers.length > 0 ||
      visibleInvoices.length > 0;

    return (
      <div className="absolute start-0 end-0 mt-1.5 bg-white dark:bg-slate-900 rounded-xl border border-blue-100 dark:border-slate-700 shadow-xl z-50 overflow-hidden text-xs max-h-96 overflow-y-auto desktop-scroll">
        {!hasResults ? (
          <div className="p-4 text-center text-slate-400">
            {t('empty.noResults')}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {matchingScreens.length > 0 && (
              <div className="bg-slate-50/70 dark:bg-slate-800/40 px-3.5 py-1.5 text-[10px] font-extrabold text-slate-500">
                {t('header.screensGroup')}
              </div>
            )}
            {matchingScreens.map((sc) => {
              const Icon = sc.icon;
              return (
                <button
                  key={`screen-${sc.key}`}
                  type="button"
                  onClick={() => {
                    onSelectNav(sc.tab, sc.action);
                    onChangeGlobalSearch('');
                    setMobileSearchOpen(false);
                  }}
                  className="w-full px-3.5 py-2 text-start hover:bg-blue-50 dark:hover:bg-slate-800 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 inline-flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="font-bold text-slate-800 dark:text-slate-100 truncate">
                        {tr(`homeTiles.${sc.key}.label`, sc.label)}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {tr(`homeTiles.${sc.key}.desc`, sc.description)}
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold text-blue-700 shrink-0">
                    {t('home.openScreen')}
                  </span>
                </button>
              );
            })}

            {visibleProducts.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  onSelectProductFromSearch(p.category);
                  onChangeGlobalSearch('');
                  setMobileSearchOpen(false);
                }}
                className="w-full px-3.5 py-2 text-start hover:bg-blue-50 dark:hover:bg-slate-800 flex items-center justify-between gap-2 cursor-pointer"
              >
                <div>
                  <div className="font-bold text-slate-800 dark:text-slate-100">{p.name}</div>
                  <div className="text-[10px] text-slate-400 tabular-nums">
                    {t('header.productResultMeta')}: {formatNumber(p.stock)} {p.unit}
                  </div>
                </div>
                <span className="font-bold text-emerald-600 tabular-nums">
                  {formatCurrency(p.sellPrice, currency)}
                </span>
              </button>
            ))}

            {visibleCustomers.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  onSelectNav('customers', {
                    subTab: c.type === 'supplier' ? 'suppliers' : 'customers',
                  });
                  onChangeGlobalSearch('');
                  setMobileSearchOpen(false);
                }}
                className="w-full px-3.5 py-2 text-start hover:bg-blue-50 dark:hover:bg-slate-800 flex items-center justify-between gap-2 cursor-pointer"
              >
                <div>
                  <div className="font-bold text-slate-800 dark:text-slate-100">{c.name}</div>
                  <div className="text-[10px] text-slate-400 tabular-nums">
                    {c.type === 'supplier' ? t('header.supplierLabel') : t('header.customerContractorLabel')} · {c.phone}
                  </div>
                </div>
                <span className="font-bold text-amber-700 tabular-nums">
                  {formatCurrency(c.balance, currency)}
                </span>
              </button>
            ))}

            {visibleInvoices.map((inv) => (
              <button
                key={inv.id}
                type="button"
                onClick={() => {
                  onPreviewInvoice(inv);
                  onChangeGlobalSearch('');
                  setMobileSearchOpen(false);
                }}
                className="w-full px-3.5 py-2 text-start hover:bg-blue-50 dark:hover:bg-slate-800 flex items-center justify-between gap-2 cursor-pointer"
              >
                <div>
                  <div className="font-bold text-blue-700 tabular-nums">
                    {t('header.invoiceWord')} #{formatNumber(inv.invoiceNumber)} · {inv.customerName}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {t('header.clickToPreviewInvoice')}
                  </div>
                </div>
                <span className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {formatCurrency(inv.total, currency)}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <header dir={dir} className="bg-white dark:bg-slate-900 border-b border-blue-100 dark:border-slate-800 shrink-0 z-30">
      <div className="h-16 px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-2 sm:gap-3">
        {/* Start Zone: Store Brand (Logo & Store Name -> Returns Home) */}
        <button
          type="button"
          onClick={onGoHome}
          title={t('header.backToHome')}
          className="flex items-center gap-2.5 min-w-0 min-h-[44px] px-2 py-1 -ms-2 rounded-xl hover:bg-blue-50/70 dark:hover:bg-slate-800 transition-colors cursor-pointer text-start shrink-0"
        >
          {showHeaderLogo && (
            <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#F4F8FF] border border-blue-100 flex items-center justify-center p-1.5 shrink-0">
              <StoreLogo className="w-full h-full" logoUrl={logoUrl} />
            </span>
          )}
          <div className="min-w-0 leading-tight">
            <div className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-slate-100 truncate max-w-[130px] sm:max-w-[210px]">
              {storeName}
            </div>
            <div className="hidden sm:block text-[10px] font-semibold text-blue-700 truncate max-w-[210px]">
              {storeSubtitle}
            </div>
          </div>
        </button>

        {/* Center Zone: Global Search with Ctrl+K */}
        <div ref={searchContainerRef} className="flex-1 max-w-md hidden md:block relative">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={globalSearch}
              onChange={(e) => onChangeGlobalSearch(e.target.value)}
              placeholder={t('header.searchPlaceholder')}
              aria-label={t('header.searchAria')}
              className="w-full ps-9 pe-16 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 focus:bg-white transition-colors"
            />
            {globalSearch ? (
              <button
                type="button"
                onClick={() => onChangeGlobalSearch('')}
                aria-label={t('header.clearSearch')}
                className="absolute end-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : (
              <kbd
                dir="ltr"
                className="pointer-events-none absolute end-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded border border-slate-200 bg-white text-[10px] font-mono text-slate-400"
              >
                {t('header.keyboardHint')}
              </kbd>
            )}
          </div>
          {renderSearchDropdown()}
        </div>

        {/* End Zone: Controls, Sync, Clock, Bell, User Menu */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Mobile Search Trigger */}
          <button
            type="button"
            onClick={() => {
              setMobileSearchOpen((prev) => !prev);
              window.setTimeout(() => mobileSearchInputRef.current?.focus(), 40);
            }}
            aria-label={t('header.searchAria')}
            className="md:hidden w-10 h-10 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 hover:bg-blue-50 hover:text-blue-700 inline-flex items-center justify-center shrink-0 cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>

          {branches.length > 0 && canAccess('branches', 'view') && (
            <div className="hidden lg:flex items-center gap-1.5 bg-blue-50/70 border border-blue-200 rounded-xl px-2.5 py-1.5 min-h-[38px]">
              <Building2 className="w-3.5 h-3.5 text-blue-700 shrink-0" />
              <select
                aria-label={t('header.branchLabel')}
                value={activeBranchId || 'all'}
                onChange={(e) => onSelectActiveBranch(e.target.value)}
                className="bg-transparent border-0 text-xs font-bold text-slate-800 focus:outline-none cursor-pointer max-w-[140px]"
              >
                <option value="all">{t('common.allBranches')}</option>
                {branches.map((br) => (
                  <option key={br.id} value={br.id}>
                    {br.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Connection & Sync Status */}
          <div
            title={
              lastSavedAt
                ? `${syncLabel} · ${t('header.lastSavedPrefix')} ${formatTimeArabic(lastSavedAt)}`
                : syncLabel
            }
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border whitespace-nowrap shrink-0 min-h-[38px] ${syncBadgeClass}`}
          >
            {!isOnline ? (
              <CloudOff className="w-3.5 h-3.5 shrink-0" />
            ) : syncMeta?.hasPendingWrites ? (
              <RefreshCw className="w-3.5 h-3.5 shrink-0 animate-spin" />
            ) : (
              <CloudCheck className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="hidden xl:inline">{syncLabel}</span>
          </div>

          {/* Environment Badge */}
          <button
            type="button"
            onClick={() => {
              if (canAccess('settings', 'view')) {
                onSelectNav('settings', { settingsSection: 'general' });
              }
            }}
            title={
              activeEnv === 'staging'
                ? t('header.envStagingTooltip')
                : t('header.envLiveTooltip')
            }
            className={`hidden xl:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold border whitespace-nowrap shrink-0 min-h-[38px] ${
              activeEnv === 'staging'
                ? 'bg-amber-50 text-amber-800 border-amber-300'
                : 'bg-emerald-50 text-emerald-800 border-emerald-200'
            } ${canAccess('settings', 'view') ? 'cursor-pointer hover:opacity-90' : 'cursor-default'}`}
          >
            <FlaskConical className="w-3.5 h-3.5 shrink-0" />
            <span>{activeEnv === 'staging' ? t('header.envTraining') : t('header.envLive')}</span>
          </button>

          {/* Training Mode Quick Toggle */}
          {onToggleTrainingMode && (
            <button
              type="button"
              onClick={() => onToggleTrainingMode(!trainingMode)}
              title={
                trainingMode
                  ? t('header.trainingToggleOn')
                  : t('header.trainingToggleOff')
              }
              className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[38px] ${
                trainingMode
                  ? 'bg-indigo-600 text-white border-indigo-700'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-indigo-50 hover:text-indigo-700'
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden 2xl:inline">
                {trainingMode ? t('header.trainingToggleOn') : t('header.envTraining')}
              </span>
            </button>
          )}

          <div className="hidden lg:block">
            <PWAInstallButton compact />
          </div>

          {/* Date & Time */}
          <div className="hidden xl:flex items-center gap-2 text-xs text-slate-600 px-2.5 border-x border-slate-200 dark:border-slate-700 py-0.5">
            <Clock className="w-4 h-4 text-blue-600 shrink-0" />
            <div className="text-end leading-tight tabular-nums">
              <div className="font-bold text-slate-800">{formattedClock}</div>
              <div className="text-[10px] text-slate-500">{formattedDate}</div>
            </div>
          </div>

          {/* Notification Bell */}
          {(canViewInventoryAlerts || canViewChequesAlerts) && (
            <div className="relative">
              <InteractiveIconButton
                onClick={onToggleAlerts}
                title={t('header.notificationsTitle')}
                className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 hover:bg-blue-50 hover:text-blue-700"
              >
                <Bell className="w-4 h-4" />
              </InteractiveIconButton>
              {visibleAlertsCount > 0 && (
                <span className="pointer-events-none absolute -top-1.5 -end-1.5 z-20 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-extrabold flex items-center justify-center tabular-nums shadow-xs">
                  {formatNumber(visibleAlertsCount)}
                </span>
              )}

              {alertsOpen && (
                <div className="absolute end-0 mt-2 w-80 sm:w-84 bg-white rounded-xl border border-blue-100 shadow-xl z-50 overflow-hidden">
                  <div className="px-4 py-2.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                      {t('header.notificationsTitle')} ({formatNumber(visibleAlertsCount)})
                    </span>
                    <button
                      type="button"
                      onClick={onCloseAlerts}
                      aria-label={t('common.close')}
                      className="text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto desktop-scroll divide-y divide-slate-100">
                    {visibleAlertsCount === 0 ? (
                      <div className="p-4 text-center text-xs text-slate-500">
                        {t('empty.noNotifications')}
                      </div>
                    ) : (
                      <>
                        {canViewChequesAlerts &&
                          dueChequesAlerts.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => {
                                onSelectNav('chequesInstallments');
                                onCloseAlerts();
                              }}
                              className="w-full px-4 py-2.5 flex items-center justify-between gap-2 text-xs hover:bg-amber-50/70 text-start cursor-pointer"
                            >
                              <div className="min-w-0">
                                <div className="font-bold text-amber-800 truncate">
                                  {t('header.chequeTitle', {
                                    dir: c.direction === 'incoming' ? t('header.chequeIncoming') : t('header.chequeOutgoing'),
                                    number: c.chequeNumber,
                                  })}
                                </div>
                                <div className="text-[10px] text-slate-500 truncate">
                                  {t('header.chequeDueMeta', { party: c.partyName, date: c.dueDate })}
                                </div>
                              </div>
                              <span className="font-bold text-rose-700 tabular-nums shrink-0">
                                {formatCurrency(c.amount, currency)}
                              </span>
                            </button>
                          ))}
                        {canViewChequesAlerts &&
                          overdueInstallmentAlerts.map((inst) => (
                            <button
                              key={`${inst.planId}-${inst.dueDate}`}
                              type="button"
                              onClick={() => {
                                onSelectNav('chequesInstallments');
                                onCloseAlerts();
                              }}
                              className="w-full px-4 py-2.5 flex items-center justify-between gap-2 text-xs hover:bg-rose-50/70 text-start cursor-pointer"
                            >
                              <div className="min-w-0">
                                <div className="font-bold text-rose-700 truncate">
                                  {t('header.installmentDueTitle', { name: inst.customerName })}
                                </div>
                                <div className="text-[10px] text-slate-500">
                                  {t('header.installmentPlanMeta', {
                                    plan: formatNumber(inst.planNumber),
                                    date: inst.dueDate,
                                  })}
                                </div>
                              </div>
                              <span className="font-bold text-rose-700 tabular-nums shrink-0">
                                {formatCurrency(inst.amount, currency)}
                              </span>
                            </button>
                          ))}
                        {canViewInventoryAlerts &&
                          lowStockProducts.map((p) => (
                            <div
                              key={p.id}
                              className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs hover:bg-slate-50"
                            >
                              <span className="font-semibold text-slate-800 truncate">
                                {p.name}
                              </span>
                              <span
                                className={`font-bold tabular-nums shrink-0 ${
                                  p.stock === 0 ? 'text-rose-600' : 'text-amber-700'
                                }`}
                              >
                                {p.stock === 0
                                  ? t('header.outOfStockBadge')
                                  : `${formatNumber(p.stock)} ${p.unit}`}
                              </span>
                            </div>
                          ))}
                      </>
                    )}
                  </div>
                  <div className="p-2 border-t border-slate-100 bg-slate-50 flex gap-2">
                    {canViewInventoryAlerts && (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectLowStock();
                          onCloseAlerts();
                        }}
                        className="flex-1 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-100/60 rounded-lg cursor-pointer"
                      >
                        {t('header.lowStockSectionTitle')}
                      </button>
                    )}
                    {canViewChequesAlerts &&
                      (dueChequesAlerts.length > 0 || overdueInstallmentAlerts.length > 0) && (
                        <button
                          type="button"
                          onClick={() => {
                            onSelectNav('chequesInstallments');
                            onCloseAlerts();
                          }}
                          className="flex-1 py-1.5 text-xs font-bold text-amber-700 hover:bg-amber-100/60 rounded-lg cursor-pointer"
                        >
                          {t('header.chequesInstallmentsTitle')}
                        </button>
                      )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* User Name + Dropdown Menu */}
          <div ref={userMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setUserMenuOpen((prev) => !prev)}
              data-testid="user-menu-button"
              aria-expanded={userMenuOpen}
              aria-haspopup="menu"
              className="min-h-[44px] px-2.5 py-1.5 rounded-xl bg-slate-50 hover:bg-blue-50/70 border border-slate-200 flex items-center gap-2 transition-colors cursor-pointer"
            >
              <span className="w-7 h-7 rounded-full bg-blue-100 text-blue-700 inline-flex items-center justify-center shrink-0">
                <UserCircle2 className="w-4 h-4" />
              </span>
              <div className="hidden sm:block text-start leading-tight">
                <div className="text-xs font-extrabold text-slate-900 max-w-[110px] truncate">
                  {currentUser.fullName}
                </div>
                <div className="text-[10px] text-blue-700 font-semibold truncate">
                  {t(`roles.${currentUser.role}`)}
                </div>
              </div>
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                  userMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {userMenuOpen && (
              <div
                role="menu"
                className="absolute end-0 mt-2 w-64 bg-white dark:bg-slate-900 rounded-xl border border-blue-100 dark:border-slate-700 shadow-xl z-50 overflow-hidden text-xs py-1"
              >
                <div className="px-3.5 py-2.5 border-b border-slate-100 dark:border-slate-800 bg-[#F4F8FF]/70 dark:bg-slate-800/50">
                  <div className="font-extrabold text-slate-900 truncate">
                    {currentUser.fullName}
                  </div>
                  <div className="text-[11px] text-blue-700 font-semibold">
                    {isOwnerSuperAdmin
                      ? t('roles.owner')
                      : t(`roles.${currentUser.role}`)}
                  </div>
                  {currentUser.email && (
                    <div
                      dir="ltr"
                      className="text-[10px] text-slate-400 truncate mt-0.5 font-mono text-start"
                    >
                      {currentUser.email}
                    </div>
                  )}
                </div>

                {/* Inline Language Switcher inside User Menu */}
                <CompactLanguageSwitcher variant="menu" />
                <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

                {canAccess('settings', 'view') && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false);
                      onSelectNav('settings', { settingsSection: 'general' });
                    }}
                    className="w-full px-3.5 py-2.5 min-h-[44px] text-start hover:bg-blue-50 flex items-center gap-2.5 font-bold text-slate-700 cursor-pointer"
                  >
                    <Settings className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>{t('header.storeSettings')}</span>
                  </button>
                )}

                {onOpenAppearance && (
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="header-open-appearance-btn"
                    onClick={() => {
                      setUserMenuOpen(false);
                      onOpenAppearance();
                    }}
                    className="w-full px-3.5 py-2.5 min-h-[44px] text-start hover:bg-blue-50 flex items-center gap-2.5 font-bold text-slate-700 cursor-pointer"
                  >
                    <Palette className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>{t('header.appearanceSettings')}</span>
                  </button>
                )}

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onToggleDarkMode();
                  }}
                  className="w-full px-3.5 py-2.5 min-h-[44px] text-start hover:bg-blue-50 flex items-center justify-between gap-2.5 font-bold text-slate-700 cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    {darkMode ? (
                      <Sun className="w-4 h-4 text-amber-500 shrink-0" />
                    ) : (
                      <Moon className="w-4 h-4 text-indigo-600 shrink-0" />
                    )}
                    <span>{darkMode ? t('header.lightMode') : t('header.darkMode')}</span>
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                    {darkMode ? t('appearance.darkMode') : t('appearance.lightMode')}
                  </span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setUserMenuOpen(false);
                    onOpenOnboarding();
                  }}
                  className="w-full px-3.5 py-2.5 min-h-[44px] text-start hover:bg-blue-50 flex items-center gap-2.5 font-bold text-slate-700 cursor-pointer"
                >
                  <HelpCircle className="w-4 h-4 text-slate-500 shrink-0" />
                  <span>{t('header.helpSupport')}</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setUserMenuOpen(false);
                    onLockSession();
                  }}
                  className="w-full px-3.5 py-2.5 min-h-[44px] text-start hover:bg-amber-50 flex items-center gap-2.5 font-bold text-amber-700 cursor-pointer"
                >
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>{t('header.lockScreenTemp')}</span>
                </button>

                <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setUserMenuOpen(false);
                    onLogout();
                  }}
                  className="w-full px-3.5 py-2.5 min-h-[44px] text-start hover:bg-rose-50 flex items-center gap-2.5 font-extrabold text-rose-700 cursor-pointer"
                >
                  <LogOut className="w-4 h-4 shrink-0" />
                  <span>{t('header.logout')}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Expandable Search Bar (Ctrl+K or Search Icon) */}
      {mobileSearchOpen && (
        <div className="md:hidden px-3 pb-3 pt-1 border-t border-slate-100 relative">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={mobileSearchInputRef}
              type="text"
              value={globalSearch}
              onChange={(e) => onChangeGlobalSearch(e.target.value)}
              placeholder={t('header.searchPlaceholder')}
              className="w-full ps-9 pe-9 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
            />
            <button
              type="button"
              onClick={() => {
                onChangeGlobalSearch('');
                setMobileSearchOpen(false);
              }}
              aria-label={t('common.close')}
              className="absolute end-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {renderSearchDropdown()}
        </div>
      )}
    </header>
  );
};
