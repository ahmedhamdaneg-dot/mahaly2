import React, { useMemo, useState } from 'react';
import {
  Activity,
  Bell,
  Calculator,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  FileText,
  Gauge,
  History,
  KeyRound,
  Layers,
  Laptop,
  LayoutGrid,
  Lock,
  Palette,
  Printer,
  RotateCcw,
  Save,
  Shield,
  ShieldAlert,
  Sliders,
  StickyNote,
  Type,
  UserCog,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { BusinessProfile } from '../types/businessProfile';
import {
  OwnerImpersonationMode,
  OwnerTenantProfileExtras,
} from '../types/impersonation';
import { SaaSClientRecord } from '../types/marketing';
import {
  TenantLifecycleData,
  TenantPreserveOptions,
  TenantResetBackupRecord,
} from '../types/phase25';
import {
  OwnerAuditEntry,
  OwnerVaultState,
  PlatformControlState,
} from '../types/platform';
import {
  CloudUser,
  StoreState,
  TenantSessionRecord,
  UserRole,
} from '../types/store';
import { formatDateTimeArabic } from '../utils/formatters';
import {
  getDefaultTenantProfileExtras,
  loadAllTenantProfileExtras,
  saveTenantProfileExtras,
} from '../utils/impersonation';
import {
  evaluateDeliveryChecklist,
  getOrCreateTenantScreenConfig,
  isStoreEmptyForOnboarding,
  TENANT_SCREEN_CATALOG,
} from '../utils/tenantLifecycle';
import { flagEmployeeForcedPasswordChange, terminateEmployeeSessions } from '../services/employeeAuthService';
import { OwnerClientDetailsDrawer } from './OwnerClientDetailsDrawer';
import { OwnerClientCustomizationPanel } from './OwnerClientCustomizationPanel';
import { OwnerPermissionsInspector } from './OwnerPermissionsInspector';
import { loadTenantCustomizationFromCloud } from '../services/tenantCustomizationSync';
import { TenantCustomizationConfig } from '../types/tenantCustomization';
import { createDefaultTenantCustomization } from '../utils/tenantCustomization';

export type ClientProfileTab =
  | 'overview'
  | 'customization'
  | 'branding'
  | 'inspector'
  | 'screens'
  | 'fields'
  | 'permissions'
  | 'printing'
  | 'formulas'
  | 'terminology'
  | 'notifications'
  | 'limits'
  | 'devices'
  | 'users'
  | 'audit'
  | 'notes'
  | 'checklist';

interface OwnerClientProfileModalProps {
  client: SaaSClientRecord;
  allClients?: SaaSClientRecord[];
  lifecycleData: TenantLifecycleData;
  onUpdateLifecycleData: (next: TenantLifecycleData) => void;
  ownerVault: OwnerVaultState;
  storeState: StoreState;
  platformControl: PlatformControlState;
  businessProfiles: BusinessProfile[];
  ownerAuditLogs?: OwnerAuditEntry[];
  cloudUsers?: CloudUser[];
  tenantSessions?: TenantSessionRecord[];
  onEnterClient?: (
    client: SaaSClientRecord,
    mode: OwnerImpersonationMode,
    initialRole?: UserRole
  ) => void;
  onExecuteTenantReset: (params: {
    client: SaaSClientRecord;
    preserveOptions: TenantPreserveOptions;
  }) => Promise<void>;
  onRestoreTenantBackup: (
    client: SaaSClientRecord,
    backup: TenantResetBackupRecord
  ) => Promise<void>;
  onAppendAudit: (action: string, target: string, details: string) => Promise<void>;
  onRequestOwnerReauth?: (
    actionTitle: string,
    actionDescription: string,
    onConfirmed: () => Promise<void> | void
  ) => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
  onOpenDuration?: () => void;
  onOpenCredentials?: () => void;
  onClose: () => void;
}

const PROFILE_TABS: { id: ClientProfileTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'نظرة عامة', icon: Activity },
  { id: 'customization', label: 'تخصيص العميل', icon: Sliders },
  { id: 'branding', label: 'هوية المحل', icon: Palette },
  { id: 'inspector', label: 'مفتش الصلاحيات', icon: ShieldAlert },
  { id: 'screens', label: 'الشاشات', icon: LayoutGrid },
  { id: 'fields', label: 'الحقول والنماذج', icon: Sliders },
  { id: 'permissions', label: 'الصلاحيات', icon: Shield },
  { id: 'printing', label: 'الفواتير والطباعة', icon: Printer },
  { id: 'formulas', label: 'الأرقام والمعادلات', icon: Calculator },
  { id: 'terminology', label: 'المصطلحات', icon: Type },
  { id: 'notifications', label: 'الإشعارات', icon: Bell },
  { id: 'limits', label: 'الحدود', icon: Gauge },
  { id: 'devices', label: 'الأجهزة', icon: Laptop },
  { id: 'users', label: 'المستخدمون', icon: Users },
  { id: 'audit', label: 'السجل', icon: History },
  { id: 'notes', label: 'ملاحظات المالك', icon: StickyNote },
  { id: 'checklist', label: 'جاهزية التسليم', icon: ClipboardCheck },
];

const STATUS_BADGE: Record<SaaSClientRecord['status'], { label: string; cls: string }> = {
  trial: { label: 'فترة تجربة', cls: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800' },
  active: { label: 'مشترك نشط', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800' },
  suspended: { label: 'موقوف', cls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800' },
};

const ROLE_AR: Record<UserRole, string> = {
  admin: 'مدير',
  accountant: 'محاسب',
  cashier: 'كاشير',
  warehouse: 'أمين مخزن',
};

export const OwnerClientProfileModal: React.FC<OwnerClientProfileModalProps> = ({
  client,
  allClients = [],
  lifecycleData,
  onUpdateLifecycleData,
  ownerVault,
  storeState,
  platformControl,
  businessProfiles,
  ownerAuditLogs = [],
  cloudUsers = [],
  tenantSessions = [],
  onEnterClient,
  onExecuteTenantReset,
  onRestoreTenantBackup,
  onAppendAudit,
  onRequestOwnerReauth,
  onNotify,
  onOpenDuration,
  onOpenCredentials,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<ClientProfileTab>('overview');
  const [customizationSubTab, setCustomizationSubTab] = useState<
    | 'screens'
    | 'branding'
    | 'inspector'
    | 'fields'
    | 'actions'
    | 'sensitive'
    | 'restrictions'
    | 'invoice'
    | 'defaults'
    | 'terminology'
    | 'notifications'
    | 'locks'
    | 'templates'
    | 'audit'
    | 'verify'
  >('screens');
  const [drawerOpen, setDrawerOpen] = useState<'checklist' | 'screens' | 'account' | 'codes' | 'reset' | null>(null);
  const [canonicalCfg, setCanonicalCfg] = useState<TenantCustomizationConfig>(() =>
    createDefaultTenantCustomization(client.id)
  );
  const [loadingCanonical, setLoadingCanonical] = useState(true);

  React.useEffect(() => {
    let active = true;
    setLoadingCanonical(true);
    void loadTenantCustomizationFromCloud(client.id, {
      legacyScreenHiddenTabs: lifecycleData.screenConfigs[client.id]?.hiddenTabs,
    }).then((res) => {
      if (!active) return;
      setCanonicalCfg(res.config);
      setLoadingCanonical(false);
    });
    return () => {
      active = false;
    };
  }, [client.id, lifecycleData.screenConfigs[client.id]?.updatedAt]);

  const [extras, setExtras] = useState<OwnerTenantProfileExtras>(() => {
    const all = loadAllTenantProfileExtras();
    return all[client.id] || getDefaultTenantProfileExtras(client);
  });

  const saveExtras = async (next: OwnerTenantProfileExtras, auditLabel: string) => {
    setExtras(next);
    saveTenantProfileExtras(next);
    await onAppendAudit('client_profile_update', client.storeName, auditLabel);
    onNotify(`تم حفظ: ${auditLabel}`, 'success');
  };

  const screenConfig = useMemo(
    () => getOrCreateTenantScreenConfig(lifecycleData.screenConfigs, client.id),
    [lifecycleData.screenConfigs, client.id]
  );

  const readiness = useMemo(
    () =>
      evaluateDeliveryChecklist({
        client,
        screenConfig,
        brandingLogoUrl: platformControl.branding.logoUrl,
        brandingStoreName: platformControl.branding.storeName,
        provisionedAccounts: lifecycleData.provisionedAccounts.filter(
          (a) => a.tenantId === client.id
        ),
        storeIsEmptyOfDemo: isStoreEmptyForOnboarding(storeState),
        checklistState: lifecycleData.deliveryChecklists[client.id],
      }),
    [client, screenConfig, platformControl, lifecycleData, storeState]
  );

  const tenantAccounts = useMemo(
    () => lifecycleData.provisionedAccounts.filter((a) => a.tenantId === client.id),
    [lifecycleData.provisionedAccounts, client.id]
  );

  const tenantCloudUsers = useMemo(
    () => cloudUsers.filter((u) => !u.deleted && (u.tenantId || 'main_store') === client.id),
    [cloudUsers, client.id]
  );

  const relatedOwnerLogs = useMemo(
    () =>
      ownerAuditLogs.filter(
        (log) =>
          log.target.includes(client.storeName) ||
          log.details.includes(client.storeName) ||
          log.details.includes(client.id)
      ),
    [ownerAuditLogs, client.storeName, client.id]
  );

  const relatedSupportLogs = useMemo(
    () =>
      (storeState.auditLogs || []).filter(
        (l) => l.actor === 'دعم فني' || l.entity.includes('دعم فني')
      ),
    [storeState.auditLogs]
  );

  const activeSessions = useMemo(
    () => tenantSessions.filter((s) => s.active !== false && s.storeId === client.id),
    [tenantSessions, client.id]
  );

  const storeSizeKb = useMemo(() => {
    try {
      return Math.max(1, Math.round(JSON.stringify(storeState).length / 1024));
    } catch {
      return 0;
    }
  }, [storeState]);

  const badge = STATUS_BADGE[client.status];

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[95] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
    >
      <div className="w-full max-w-6xl h-[92vh] bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 bg-gradient-to-l from-slate-900 to-indigo-950 text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-black truncate">
                ملف العميل: {client.storeName}
              </h2>
              <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${badge.cls}`}>
                {badge.label}
              </span>
            </div>
            <p className="text-[11px] text-slate-300 mt-0.5">
              المسؤول: {client.contactName} · الباقة: {client.planName} · ينتهي: {client.endDate}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onOpenDuration && (
              <button
                type="button"
                data-testid="profile-open-duration-btn"
                onClick={onOpenDuration}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
              >
                <CalendarClock className="w-3.5 h-3.5" />
                <span>المدة</span>
              </button>
            )}
            {onOpenCredentials && (
              <button
                type="button"
                data-testid="profile-open-credentials-btn"
                onClick={onOpenCredentials}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-extrabold cursor-pointer"
              >
                <UserCog className="w-3.5 h-3.5" />
                <span>بيانات الدخول</span>
              </button>
            )}
            {onEnterClient && (
              <>
                <button
                  type="button"
                  data-testid="profile-enter-preview-btn"
                  onClick={() => onEnterClient(client, 'preview')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-500 hover:bg-blue-600 text-white text-xs font-extrabold cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>دخول (معاينة)</span>
                </button>
                <button
                  type="button"
                  data-testid="profile-enter-setup-btn"
                  onClick={() => onEnterClient(client, 'setup')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold cursor-pointer"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  <span>وضع التجهيز</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق ملف العميل"
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body: Side Tabs + Content */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row">
          {/* Tabs Rail */}
          <aside className="md:w-52 shrink-0 border-b md:border-b-0 md:border-l border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 overflow-x-auto md:overflow-y-auto p-2 flex md:flex-col gap-1">
            {PROFILE_TABS.map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  data-testid={`client-profile-tab-${t.id}`}
                  onClick={() => {
                    if (t.id === 'branding') {
                      setCustomizationSubTab('branding');
                    }
                    setActiveTab(t.id);
                  }}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                    active
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </aside>

          {/* Content Panel */}
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-5 text-xs">
            {/* 1. OVERVIEW */}
            {activeTab === 'overview' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
                    <div className="text-slate-500 font-semibold">حالة الاشتراك</div>
                    <div className="text-sm font-black text-slate-900 dark:text-white mt-1">
                      {badge.label} — {client.planName}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
                    <div className="text-slate-500 font-semibold">الفترة</div>
                    <div className="text-sm font-black text-slate-900 dark:text-white mt-1 tabular-nums">
                      {client.startDate} → {client.endDate}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
                    <div className="text-slate-500 font-semibold">الاستخدام</div>
                    <div className="text-sm font-black text-slate-900 dark:text-white mt-1 tabular-nums">
                      {storeSizeKb} KB · {client.maxUsers} مستخدمين
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
                    <div className="text-slate-500 font-semibold">جاهزية التسليم</div>
                    <div className="text-sm font-black text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
                      {readiness.completedCount}/{readiness.totalCount} مكتمل
                    </div>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                  <div><span className="text-slate-500">المسؤول:</span> <strong className="text-slate-900 dark:text-white">{client.contactName}</strong></div>
                  <div><span className="text-slate-500">الهاتف:</span> <strong dir="ltr" className="font-mono">{client.phone || '—'}</strong></div>
                  <div><span className="text-slate-500">البريد:</span> <strong dir="ltr" className="font-mono">{client.email || '—'}</strong></div>
                  <div><span className="text-slate-500">المحافظة والنشاط:</span> <strong>{client.governorate} · {client.activity}</strong></div>
                  <div><span className="text-slate-500">آخر نشاط مسجل:</span> <strong className="tabular-nums">{((client as SaaSClientRecord & { updatedAt?: string }).updatedAt || client.startDate).slice(0, 10)}</strong></div>
                  <div><span className="text-slate-500">الأكواد والطلبات:</span> <strong className="font-mono">{client.requestNumber || client.id}</strong></div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {onOpenDuration && (
                    <button
                      type="button"
                      onClick={onOpenDuration}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
                    >
                      <CalendarClock className="w-3.5 h-3.5" />
                      <span>تعديل المدة والباقة</span>
                    </button>
                  )}
                  {onOpenCredentials && (
                    <button
                      type="button"
                      onClick={onOpenCredentials}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer"
                    >
                      <UserCog className="w-3.5 h-3.5" />
                      <span>إدارة بيانات الدخول</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDrawerOpen('codes')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>إصدار كود تجديد مربوط</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen('reset')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-bold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>التصفير الأصفر وإعادة التجهيز</span>
                  </button>
                </div>
              </div>
            )}

            {/* 1B. PHASE 28-B / 28-C / 44 FULL TENANT CUSTOMIZATION & BRANDING */}
            {(activeTab === 'customization' || activeTab === 'branding') && (
              <OwnerClientCustomizationPanel
                key={`${client.id}-${activeTab === 'branding' ? 'branding' : customizationSubTab}`}
                client={client}
                allClients={allClients}
                products={storeState.products}
                warehouses={storeState.warehouses}
                usageSnapshot={{
                  monthlyInvoices: storeState.invoices.filter((inv) => {
                    const d = new Date(inv.createdAt);
                    const now = new Date();
                    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
                  }).length,
                  products: storeState.products.length,
                  users: Math.max(tenantCloudUsers.length, tenantAccounts.length, 1),
                  branches: Math.max(storeState.branches?.length || 1, 1),
                  dataMb: Math.round((storeSizeKb / 1024) * 100) / 100,
                }}
                lifecycleData={lifecycleData}
                onUpdateLifecycleData={onUpdateLifecycleData}
                onAppendAudit={onAppendAudit}
                onNotify={onNotify}
                onEnterClient={onEnterClient}
                platformControl={platformControl}
                rolePermissionsMap={storeState.rolePermissions}
                initialSubTab={activeTab === 'branding' ? 'branding' : customizationSubTab}
              />
            )}

            {/* 1C. PHASE 39 PERMISSIONS INSPECTOR */}
            {activeTab === 'inspector' && (
              <OwnerPermissionsInspector
                client={client}
                customization={canonicalCfg}
                legacyScreenHiddenTabs={lifecycleData.screenConfigs[client.id]?.hiddenTabs}
                platformControl={platformControl}
                rolePermissionsMap={storeState.rolePermissions}
                onEnterClient={onEnterClient}
                storeState={storeState}
              />
            )}

            {/* 2. SCREENS */}
            {activeTab === 'screens' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">التحكم في الشاشات الظاهرة للعميل</h3>
                    <p className="text-slate-500">
                      {loadingCanonical
                        ? 'جاري تحميل أحدث نسخة من السحابة...'
                        : `الشاشات المخفية: ${canonicalCfg.hiddenTabs.length} من أصل ${TENANT_SCREEN_CATALOG.length} (المصدر الموحّد: customization.hiddenTabs)`}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setCustomizationSubTab('screens');
                        setActiveTab('customization');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
                    >
                      <Sliders className="w-3.5 h-3.5" />
                      <span>تخصيص الشاشات والبلاطات والصفحة الأولى</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDrawerOpen('screens')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>فتح محرر الشاشات والقوالب الكامل</span>
                    </button>
                  </div>
                </div>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {TENANT_SCREEN_CATALOG.map((s) => {
                    const hidden = canonicalCfg.hiddenTabs.includes(s.tab);
                    return (
                      <div
                        key={s.tab}
                        className={`p-2.5 rounded-lg border flex items-center justify-between ${
                          hidden
                            ? 'bg-rose-50/60 border-rose-200 dark:bg-rose-950/20 dark:border-rose-900 text-rose-700 dark:text-rose-300'
                            : 'bg-emerald-50/60 border-emerald-200 dark:bg-emerald-950/20 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        <span className="font-bold">{s.label}</span>
                        <span className="text-[10px] font-black">{hidden ? 'مخفية' : 'ظاهرة'}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 3. FIELDS & FORMS */}
            {activeTab === 'fields' && (
              <div className="space-y-4">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">الحقول والنماذج</h3>
                <div className="grid sm:grid-cols-2 gap-3">
                  {(
                    [
                      ['hideBarcode', 'إخفاء حقل الباركود'],
                      ['hideTaxField', 'إخفاء حقل الضريبة'],
                      ['hideDiscountField', 'إخفاء حقل الخصم في الفاتورة'],
                      ['hideWholesalePrice', 'إخفاء سعر الجملة'],
                      ['hideNotesField', 'إخفاء حقل الملاحظات'],
                      ['hideSalesperson', 'إخفاء حقل المندوب'],
                      ['requireCustomerPhone', 'إلزام إدخال هاتف العميل'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer">
                      <span className="font-bold text-slate-800 dark:text-slate-200">{label}</span>
                      <input
                        type="checkbox"
                        checked={Boolean(extras.fieldRules[key])}
                        onChange={(e) =>
                          setExtras((prev) => ({
                            ...prev,
                            fieldRules: { ...prev.fieldRules, [key]: e.target.checked },
                          }))
                        }
                        className="w-4 h-4 accent-indigo-600"
                      />
                    </label>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => void saveExtras(extras, 'إعدادات الحقول والنماذج')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white font-bold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>حفظ الحقول والنماذج</span>
                </button>
              </div>
            )}

            {/* 4. PERMISSIONS */}
            {activeTab === 'permissions' && (
              <div className="space-y-4">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">ملخص صلاحيات أدوار العميل</h3>
                <p className="text-slate-500">لا يملك أي دور داخل حساب العميل صلاحية الوصول للوحة المالك أو بيانات عملاء آخرين.</p>
                <div className="grid sm:grid-cols-2 gap-3">
                  {(['admin', 'accountant', 'cashier', 'warehouse'] as UserRole[]).map((role) => {
                    const rolePerms = storeState.rolePermissions[role];
                    const allowedCount = rolePerms
                      ? Object.values(rolePerms).filter((p) => p?.view).length
                      : 0;
                    return (
                      <div key={role} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between">
                        <div>
                          <div className="font-black text-slate-900 dark:text-white">{ROLE_AR[role]}</div>
                          <div className="text-slate-500 mt-0.5">{allowedCount} شاشة مسموح عرضها</div>
                        </div>
                        {onEnterClient && (
                          <button
                            type="button"
                            onClick={() => onEnterClient(client, 'preview')}
                            className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300 font-bold cursor-pointer"
                          >
                            معاينة
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 5. PRINTING */}
            {activeTab === 'printing' && (
              <div className="space-y-4">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">الفواتير والطباعة</h3>
                <div className="grid sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700 dark:text-slate-300">مقاس الورق الافتراضي</span>
                    <select
                      value={extras.printDefaults.defaultPaperSize || 'a4'}
                      onChange={(e) =>
                        setExtras((p) => ({
                          ...p,
                          printDefaults: {
                            ...p.printDefaults,
                            defaultPaperSize: e.target.value as 'a4' | 'a5' | 'thermal80' | 'thermal58',
                          },
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                    >
                      <option value="a4">A4 قياسي</option>
                      <option value="a5">A5 نصفي</option>
                      <option value="thermal80">حراري 80mm</option>
                      <option value="thermal58">حراري 58mm</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700 dark:text-slate-300">بادئة رقم الفاتورة</span>
                    <input
                      type="text"
                      value={extras.printDefaults.invoicePrefix || ''}
                      onChange={(e) =>
                        setExtras((p) => ({
                          ...p,
                          printDefaults: { ...p.printDefaults, invoicePrefix: e.target.value },
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                    />
                  </label>
                  <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                    <span className="font-bold">إظهار الشعار بالفاتورة</span>
                    <input
                      type="checkbox"
                      checked={extras.printDefaults.showLogo !== false}
                      onChange={(e) =>
                        setExtras((p) => ({
                          ...p,
                          printDefaults: { ...p.printDefaults, showLogo: e.target.checked },
                        }))
                      }
                      className="w-4 h-4 accent-indigo-600"
                    />
                  </label>
                  <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                    <span className="font-bold">إظهار رمز QR</span>
                    <input
                      type="checkbox"
                      checked={extras.printDefaults.showQrCode !== false}
                      onChange={(e) =>
                        setExtras((p) => ({
                          ...p,
                          printDefaults: { ...p.printDefaults, showQrCode: e.target.checked },
                        }))
                      }
                      className="w-4 h-4 accent-indigo-600"
                    />
                  </label>
                </div>
                <label className="block space-y-1">
                  <span className="font-bold text-slate-700 dark:text-slate-300">تذييل الفاتورة</span>
                  <textarea
                    rows={2}
                    value={extras.printDefaults.footerNote || ''}
                    onChange={(e) =>
                      setExtras((p) => ({
                        ...p,
                        printDefaults: { ...p.printDefaults, footerNote: e.target.value },
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => void saveExtras(extras, 'إعدادات الفواتير والطباعة')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white font-bold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>حفظ إعدادات الطباعة</span>
                </button>
              </div>
            )}

            {/* 6. FORMULAS */}
            {activeTab === 'formulas' && (
              <div className="space-y-4">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">الأرقام والمعادلات الافتراضية</h3>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <label className="space-y-1">
                    <span className="font-bold">العملة</span>
                    <input
                      type="text"
                      value={extras.formulaDefaults.currency || 'ج.م'}
                      onChange={(e) =>
                        setExtras((p) => ({
                          ...p,
                          formulaDefaults: { ...p.formulaDefaults, currency: e.target.value },
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold">نسبة الضريبة (%)</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={extras.formulaDefaults.vatRate ?? 14}
                      onChange={(e) =>
                        setExtras((p) => ({
                          ...p,
                          formulaDefaults: { ...p.formulaDefaults, vatRate: Number(e.target.value) },
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 tabular-nums"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold">الحد الأدنى الافتراضي للمخزون</span>
                    <input
                      type="number"
                      min={0}
                      value={extras.formulaDefaults.defaultMinStock ?? 5}
                      onChange={(e) =>
                        setExtras((p) => ({
                          ...p,
                          formulaDefaults: { ...p.formulaDefaults, defaultMinStock: Number(e.target.value) },
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 tabular-nums"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold">طريقة تقييم المخزون</span>
                    <select
                      value={extras.formulaDefaults.inventoryValuationMethod || 'cost'}
                      onChange={(e) =>
                        setExtras((p) => ({
                          ...p,
                          formulaDefaults: {
                            ...p.formulaDefaults,
                            inventoryValuationMethod: e.target.value as 'cost' | 'sell' | 'midpoint',
                          },
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                    >
                      <option value="cost">بسعر التكلفة</option>
                      <option value="sell">بسعر البيع</option>
                      <option value="midpoint">متوسط البيع والتكلفة</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold">أقصى خصم (%)</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={extras.formulaDefaults.maxDiscountPercent ?? 100}
                      onChange={(e) =>
                        setExtras((p) => ({
                          ...p,
                          formulaDefaults: { ...p.formulaDefaults, maxDiscountPercent: Number(e.target.value) },
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 tabular-nums"
                    />
                  </label>
                  <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-700 self-end">
                    <span className="font-bold">تفعيل ضريبة القيمة المضافة</span>
                    <input
                      type="checkbox"
                      checked={Boolean(extras.formulaDefaults.vatEnabled)}
                      onChange={(e) =>
                        setExtras((p) => ({
                          ...p,
                          formulaDefaults: { ...p.formulaDefaults, vatEnabled: e.target.checked },
                        }))
                      }
                      className="w-4 h-4 accent-indigo-600"
                    />
                  </label>
                </div>
                <button
                  type="button"
                  onClick={() => void saveExtras(extras, 'الأرقام والمعادلات الافتراضية')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white font-bold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>حفظ القيم الافتراضية</span>
                </button>
              </div>
            )}

            {/* 7. TERMINOLOGY */}
            {activeTab === 'terminology' && (
              <div className="space-y-4">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">المصطلحات المخصصة للعميل</h3>
                <div className="grid sm:grid-cols-2 gap-3">
                  {(
                    [
                      ['invoiceLabel', 'مسمى الفاتورة (مثلاً: بون بيع / إيصال)'],
                      ['customerLabel', 'مسمى العميل (مثلاً: زبون / مريض / متعاقد)'],
                      ['supplierLabel', 'مسمى المورد'],
                      ['productLabel', 'مسمى الصنف (مثلاً: منتج / خدمة)'],
                      ['treasuryLabel', 'مسمى الخزينة'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="space-y-1">
                      <span className="font-bold text-slate-700 dark:text-slate-300">{label}</span>
                      <input
                        type="text"
                        value={extras.terminology[key] || ''}
                        onChange={(e) =>
                          setExtras((p) => ({
                            ...p,
                            terminology: { ...p.terminology, [key]: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                      />
                    </label>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => void saveExtras(extras, 'المصطلحات المخصصة')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white font-bold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>حفظ المصطلحات</span>
                </button>
              </div>
            )}

            {/* 8. NOTIFICATIONS */}
            {activeTab === 'notifications' && (
              <div className="space-y-4">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">تفضيلات الإشعارات والتنبيهات</h3>
                <div className="grid sm:grid-cols-2 gap-3">
                  {(
                    [
                      ['lowStockAlerts', 'تنبيهات انخفاض المخزون'],
                      ['debtOverdueAlerts', 'تنبيهات المديونيات المتأخرة'],
                      ['dailyClosingReminder', 'تذكير إغلاق اليومية'],
                      ['expiryAlerts', 'تنبيهات قرب انتهاء الصلاحية'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer">
                      <span className="font-bold">{label}</span>
                      <input
                        type="checkbox"
                        checked={Boolean(extras.notificationPrefs[key])}
                        onChange={(e) =>
                          setExtras((p) => ({
                            ...p,
                            notificationPrefs: { ...p.notificationPrefs, [key]: e.target.checked },
                          }))
                        }
                        className="w-4 h-4 accent-indigo-600"
                      />
                    </label>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => void saveExtras(extras, 'تفضيلات الإشعارات')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white font-bold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>حفظ الإشعارات</span>
                </button>
              </div>
            )}

            {/* 9. LIMITS */}
            {activeTab === 'limits' && (
              <div className="space-y-4">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">حدود الباقة والاستخدام للعميل</h3>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {(
                    [
                      ['maxUsers', 'الحد الأقصى للمستخدمين'],
                      ['maxBranches', 'الحد الأقصى للفروع'],
                      ['maxWarehouses', 'الحد الأقصى للمخازن'],
                      ['maxProducts', 'الحد الأقصى للأصناف'],
                      ['maxStorageMb', 'حد التخزين (MB)'],
                      ['maxRememberMeDays', 'سقف أيام «تذكرني»'],
                      ['maxDevices', 'الحد الأقصى للأجهزة المتزامنة'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="space-y-1">
                      <span className="font-bold">{label}</span>
                      <input
                        type="number"
                        min={1}
                        value={extras.limits[key] ?? 1}
                        onChange={(e) =>
                          setExtras((p) => ({
                            ...p,
                            limits: { ...p.limits, [key]: Math.max(1, Number(e.target.value)) },
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 tabular-nums"
                      />
                    </label>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => void saveExtras(extras, 'حدود العميل')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white font-bold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>حفظ الحدود</span>
                </button>
              </div>
            )}

            {/* 10. DEVICES */}
            {activeTab === 'devices' && (
              <div className="space-y-4">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">الأجهزة والجلسات النشطة للعميل</h3>
                {activeSessions.length === 0 ? (
                  <div className="p-6 text-center text-slate-500 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl">
                    لا توجد جلسات نشطة مسجلة حالياً لهذا العميل.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {activeSessions.map((s) => (
                      <div key={s.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white">{s.fullName} ({ROLE_AR[s.role] || s.role})</div>
                          <div className="text-slate-500">{s.deviceSummary} · آخر نشاط: {formatDateTimeArabic(s.lastActiveAt)}</div>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await terminateEmployeeSessions(client.id, s.uid, 'دعم فني');
                            await onAppendAudit('terminate_tenant_session', client.storeName, `إنهاء جلسة ${s.fullName}`);
                            onNotify('تم إنهاء جلسة الموظف بنجاح', 'success');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 font-bold cursor-pointer"
                        >
                          إنهاء الجلسة
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 11. USERS (NO passwords ever visible!) */}
            {activeTab === 'users' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">مستخدمو العميل</h3>
                    <p className="text-slate-500 flex items-center gap-1 mt-0.5">
                      <Lock className="w-3 h-3" />
                      <span>كلمات المرور مشفّرة بالكامل ولا يمكن رؤيتها — متاح إعادة التعيين فقط.</span>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {onOpenCredentials && (
                      <button
                        type="button"
                        onClick={onOpenCredentials}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                      >
                        <UserCog className="w-3.5 h-3.5" />
                        <span>إدارة بيانات الدخول (الكل)</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setDrawerOpen('account')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-600 text-white font-bold cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>تهيئة حساب العميل / إعادة تعيين</span>
                    </button>
                  </div>
                </div>
                {tenantAccounts.length === 0 && tenantCloudUsers.length === 0 ? (
                  <div className="p-6 text-center text-slate-500 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl">
                    لا توجد حسابات مسجلة لهذا العميل بعد.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {tenantAccounts.map((acc) => (
                      <div key={acc.id} className="p-3 rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/40 dark:bg-indigo-950/20 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white">
                            {acc.fullName} (@{acc.username}) <span className="text-[10px] font-bold text-indigo-700 dark:text-indigo-300 mr-1">[حساب مدير مُجهَّز]</span>
                          </div>
                          <div className="text-slate-500">
                            <span dir="ltr" className="font-mono">{acc.email}</span> · {acc.active ? 'نشط' : 'موقوف'}
                            {acc.mustChangePassword ? ' · يتطلب تغيير كلمة المرور' : ''}
                          </div>
                        </div>
                        {onOpenCredentials && (
                          <button
                            type="button"
                            onClick={onOpenCredentials}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer"
                          >
                            <UserCog className="w-3.5 h-3.5" />
                            <span>إدارة بيانات الدخول</span>
                          </button>
                        )}
                      </div>
                    ))}
                    {tenantCloudUsers.map((u) => (
                      <div key={u.uid} className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white">
                            {u.fullName} {u.username ? `(@${u.username})` : ''}
                          </div>
                          <div className="text-slate-500">
                            {ROLE_AR[u.role as UserRole] || u.role} · {u.active ? 'نشط' : 'معطل'}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {onOpenCredentials && (
                            <button
                              type="button"
                              onClick={onOpenCredentials}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold cursor-pointer"
                            >
                              <UserCog className="w-3.5 h-3.5" />
                              <span>بيانات الدخول</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              await flagEmployeeForcedPasswordChange(u.uid, client.id, 'دعم فني');
                              await onAppendAudit('force_password_reset', client.storeName, `فرض تغيير كلمة المرور للمستخدم ${u.fullName}`);
                              onNotify('تم فرض تغيير كلمة المرور وإنهاء جلسات المستخدم', 'success');
                            }}
                            className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 font-bold cursor-pointer"
                          >
                            إعادة تعيين كلمة المرور
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 12. AUDIT LOG */}
            {activeTab === 'audit' && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white mb-2">سجل المالك لهذا العميل</h3>
                  {relatedOwnerLogs.length === 0 ? (
                    <p className="text-slate-500">لا توجد سجلات مالك مرتبطة بهذا العميل بعد.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {relatedOwnerLogs.slice(0, 40).map((log) => (
                        <div key={log.id} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-wrap justify-between gap-2">
                          <div>
                            <span className="font-bold text-slate-900 dark:text-white">{log.action}</span>
                            <span className="text-slate-500"> — {log.details}</span>
                          </div>
                          <span className="text-slate-400 tabular-nums">{formatDateTimeArabic(log.timestamp)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white mb-2">سجل «دعم فني» داخل العميل</h3>
                  {relatedSupportLogs.length === 0 ? (
                    <p className="text-slate-500">لا توجد عمليات دعم فني مسجلة في مساحة العميل المعروضة حالياً.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {relatedSupportLogs.slice(0, 40).map((l) => (
                        <div key={l.id} className="p-2.5 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/40 dark:bg-blue-950/20 flex flex-wrap justify-between gap-2">
                          <div>
                            <span className="font-bold text-blue-800 dark:text-blue-300">{l.actor}</span>
                            <span className="text-slate-700 dark:text-slate-300"> — {l.details}</span>
                          </div>
                          <span className="text-slate-400 tabular-nums">{formatDateTimeArabic(l.timestamp)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 13. PRIVATE OWNER NOTES */}
            {activeTab === 'notes' && (
              <div className="space-y-3">
                <div className="flex items-center gap-1.5 text-amber-700 dark:text-amber-300 font-bold">
                  <FileText className="w-4 h-4" />
                  <span>ملاحظات خاصة بالمالك فقط (لا يراها العميل ولا تُحفظ في مساحة بياناته)</span>
                </div>
                <textarea
                  rows={8}
                  value={extras.privateOwnerNotes}
                  onChange={(e) => setExtras((p) => ({ ...p, privateOwnerNotes: e.target.value }))}
                  placeholder="اكتب ملاحظاتك الخاصة حول هذا العميل، الاتفاقات، الدعم المطلوب..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-3"
                />
                <button
                  type="button"
                  onClick={() => void saveExtras(extras, 'ملاحظات المالك الخاصة')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white font-bold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>حفظ الملاحظات الخاصة</span>
                </button>
              </div>
            )}

            {/* 14. DELIVERY CHECKLIST */}
            {activeTab === 'checklist' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">
                      قائمة جاهزية التسليم ({readiness.completedCount}/{readiness.totalCount})
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen('checklist')}
                    className="px-3 py-2 rounded-lg bg-indigo-600 text-white font-bold cursor-pointer"
                  >
                    إدارة القائمة الكاملة والأكواد والتصفير
                  </button>
                </div>
                <div className="space-y-2">
                  {readiness.items.map((item) => (
                    <div
                      key={item.id}
                      className={`p-3 rounded-xl border flex items-center justify-between ${
                        item.done
                          ? 'bg-emerald-50/70 border-emerald-200 dark:bg-emerald-950/30 dark:border-emerald-900'
                          : 'bg-slate-50 border-slate-200 dark:bg-slate-800/40 dark:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className={`w-4 h-4 ${item.done ? 'text-emerald-600' : 'text-slate-300'}`} />
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white">{item.label}</div>
                          <div className="text-slate-500">{item.detail}</div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Nested existing drawer for deep editing (screens presets, account provisioning, bound codes, yellow reset) */}
      {drawerOpen && (
        <OwnerClientDetailsDrawer
          client={client}
          lifecycleData={lifecycleData}
          onUpdateLifecycleData={onUpdateLifecycleData}
          ownerVault={ownerVault}
          storeState={storeState}
          platformControl={platformControl}
          businessProfiles={businessProfiles}
          onExecuteTenantReset={onExecuteTenantReset}
          onRestoreTenantBackup={onRestoreTenantBackup}
          onAppendAudit={onAppendAudit}
          onNotify={onNotify}
          onRequestOwnerReauth={onRequestOwnerReauth}
          onClose={() => setDrawerOpen(null)}
          initialTab={drawerOpen}
        />
      )}
    </div>
  );
};
