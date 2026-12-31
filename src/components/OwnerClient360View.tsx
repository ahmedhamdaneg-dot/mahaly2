import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Banknote,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  CheckSquare,
  Crown,
  Eye,
  Gift,
  History,
  KeyRound,
  Laptop,
  Lock,
  MessageCircle,
  Phone,
  Plus,
  RotateCcw,
  Save,
  Shield,
  ShieldCheck,
  Sparkles,
  StickyNote,
  Trash2,
  UserCog,
  Users,
  Wrench,
} from 'lucide-react';
import { BusinessProfile } from '../types/businessProfile';
import {
  CLIENT_TIER_META,
  Client360Record,
  Client360TabId,
  ClientOwnerTask,
  ClientTier,
} from '../types/client360';
import { OwnerImpersonationMode } from '../types/impersonation';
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
import {
  computeClientBillingSummary,
  computeClientHealthScore,
  computeTenureMonths,
  resolveEffectiveLimits,
  suggestClientTier,
} from '../utils/client360Helpers';
import {
  APPROVAL_STATUS_META,
  computeRemainingDaysFromServer,
  resolveClientApprovalStatus,
} from '../utils/phase33OwnerHelpers';
import { formatDateTimeArabic } from '../utils/formatters';
import { normalizeEgyptPhone } from '../utils/whatsapp';
import {
  evaluateDeliveryChecklist,
  isStoreEmptyForOnboarding,
} from '../utils/tenantLifecycle';
import {
  flagEmployeeForcedPasswordChange,
  terminateEmployeeSessions,
} from '../services/employeeAuthService';
import { Client360BillingTab } from './Client360BillingTab';
import { Client360PerksTab } from './Client360PerksTab';
import { Client360UsageTab } from './Client360UsageTab';
import { OwnerClientCustomizationPanel } from './OwnerClientCustomizationPanel';
import { OwnerClientDetailsDrawer } from './OwnerClientDetailsDrawer';

interface OwnerClient360ViewProps {
  client: SaaSClientRecord;
  allClients: SaaSClientRecord[];
  record: Client360Record;
  allRecordsMap: Record<string, Client360Record>;
  lifecycleData: TenantLifecycleData;
  onUpdateLifecycleData: (next: TenantLifecycleData) => void;
  ownerVault: OwnerVaultState;
  storeState: StoreState;
  platformControl: PlatformControlState;
  businessProfiles: BusinessProfile[];
  ownerAuditLogs: OwnerAuditEntry[];
  cloudUsers: CloudUser[];
  tenantSessions: TenantSessionRecord[];
  actorName: string;
  trustedNowMs: number;
  onUpdateRecord: (
    next: Client360Record,
    auditAction: string,
    auditDetails: string,
    featureActivatedNotice?: string
  ) => Promise<void>;
  onEnterClient?: (
    client: SaaSClientRecord,
    mode: OwnerImpersonationMode,
    initialRole?: UserRole
  ) => void;
  onOpenDuration: () => void;
  onOpenCredentials: () => void;
  onOpenApproval: (action: 'approved' | 'pending' | 'blocked') => void;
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
  onBack: () => void;
}

const TABS_360: {
  id: Client360TabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'overview', label: 'نظرة عامة', icon: Activity },
  { id: 'subscription', label: 'الاشتراك والمدة', icon: CalendarClock },
  { id: 'billing', label: 'المالية والمستحقات', icon: Banknote },
  { id: 'users', label: 'المستخدمون', icon: Users },
  { id: 'usage', label: 'الاستهلاك', icon: BarChart3 },
  { id: 'permissions', label: 'الصلاحيات والشاشات', icon: Shield },
  { id: 'perks', label: 'الامتيازات', icon: Gift },
  { id: 'devices', label: 'الأجهزة', icon: Laptop },
  { id: 'audit', label: 'السجل والنشاط', icon: History },
  { id: 'notes_tasks', label: 'ملاحظاتي الخاصة والمهام', icon: StickyNote },
];

const SUB_STATUS_AR: Record<SaaSClientRecord['status'], string> = {
  trial: 'تجريبي',
  active: 'نشط',
  suspended: 'موقوف',
};

const ROLE_AR: Record<UserRole, string> = {
  admin: 'مدير',
  accountant: 'محاسب',
  cashier: 'كاشير',
  warehouse: 'أمين مخزن',
};

export const OwnerClient360View: React.FC<OwnerClient360ViewProps> = ({
  client,
  allClients,
  record,
  allRecordsMap,
  lifecycleData,
  onUpdateLifecycleData,
  ownerVault,
  storeState,
  platformControl,
  businessProfiles,
  ownerAuditLogs,
  cloudUsers,
  tenantSessions,
  actorName,
  trustedNowMs,
  onUpdateRecord,
  onEnterClient,
  onOpenDuration,
  onOpenCredentials,
  onOpenApproval,
  onExecuteTenantReset,
  onRestoreTenantBackup,
  onAppendAudit,
  onRequestOwnerReauth,
  onNotify,
  onBack,
}) => {
  const [activeTab, setActiveTab] = useState<Client360TabId>('overview');
  const [drawerOpen, setDrawerOpen] = useState<'checklist' | 'account' | 'codes' | 'reset' | null>(null);
  const [privateNotesDraft, setPrivateNotesDraft] = useState(record.privateNotes || '');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDue, setNewTaskDue] = useState('');
  const [overrideUsersInput, setOverrideUsersInput] = useState(
    record.overrideMaxUsers !== undefined ? String(record.overrideMaxUsers) : ''
  );

  const apprStatus = resolveClientApprovalStatus(client);
  const apprMeta = APPROVAL_STATUS_META[apprStatus];
  const tierMeta = CLIENT_TIER_META[record.tier] || CLIENT_TIER_META.regular;
  const health = useMemo(
    () => computeClientHealthScore(client, record, trustedNowMs),
    [client, record, trustedNowMs]
  );
  const suggestedTier = useMemo(
    () => suggestClientTier(client, record, trustedNowMs),
    [client, record, trustedNowMs]
  );
  const billingSummary = useMemo(
    () => computeClientBillingSummary(record, trustedNowMs),
    [record, trustedNowMs]
  );
  const tenureMonths = computeTenureMonths(record.firstSubscribedAt, trustedNowMs);
  const remDays = computeRemainingDaysFromServer(client.endDate, client.licensePlan, trustedNowMs);
  const effectiveLimits = useMemo(
    () => resolveEffectiveLimits(client, record, trustedNowMs),
    [client, record, trustedNowMs]
  );

  const tenantAccounts = useMemo(
    () => lifecycleData.provisionedAccounts.filter((a) => a.tenantId === client.id),
    [lifecycleData.provisionedAccounts, client.id]
  );
  const tenantCloudUsers = useMemo(
    () => cloudUsers.filter((u) => !u.deleted && (u.tenantId || 'main_store') === client.id),
    [cloudUsers, client.id]
  );
  const totalOpenUsers = Math.max(tenantCloudUsers.length, tenantAccounts.length);
  const activeSessions = useMemo(
    () => tenantSessions.filter((s) => s.active !== false && s.storeId === client.id),
    [tenantSessions, client.id]
  );
  const readiness = useMemo(
    () =>
      evaluateDeliveryChecklist({
        client,
        screenConfig: lifecycleData.screenConfigs[client.id],
        brandingLogoUrl: platformControl.branding.logoUrl,
        brandingStoreName: platformControl.branding.storeName,
        provisionedAccounts: tenantAccounts,
        storeIsEmptyOfDemo: isStoreEmptyForOnboarding(storeState),
        checklistState: lifecycleData.deliveryChecklists[client.id],
      }),
    [client, lifecycleData, platformControl, tenantAccounts, storeState]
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

  const cleanWa = normalizeEgyptPhone(client.whatsapp || client.phone);
  const waHref = cleanWa ? `https://wa.me/${cleanWa}` : '';

  const handleChangeTier = async (nextTier: ClientTier, autoSuggested = false) => {
    const nowIso = new Date(trustedNowMs).toISOString();
    await onUpdateRecord(
      {
        ...record,
        tier: nextTier,
        tierAutoSuggested: autoSuggested,
        timeline: [
          {
            id: `tl-tier-${trustedNowMs}`,
            date: nowIso,
            type: 'upgrade' as const,
            title: `تغيير التصنيف إلى ${CLIENT_TIER_META[nextTier].label}`,
            detail: autoSuggested ? 'تطبيق الاقتراح التلقائي' : 'تحديث يدوي بواسطة المالك',
          },
          ...(record.timeline || []),
        ].slice(0, 80),
        updatedAt: nowIso,
      },
      'client_tier_updated',
      `تغيير تصنيف العميل "${client.storeName}" إلى ${CLIENT_TIER_META[nextTier].label}.`
    );
    onNotify(`تم تحديث تصنيف "${client.storeName}" إلى ${CLIENT_TIER_META[nextTier].label}.`, 'success');
  };

  const handleSaveNotes = async () => {
    await onUpdateRecord(
      {
        ...record,
        privateNotes: privateNotesDraft,
        updatedAt: new Date(trustedNowMs).toISOString(),
      },
      'client_private_notes_updated',
      `تحديث الملاحظات الخاصة للعميل "${client.storeName}".`
    );
    onNotify('تم حفظ ملاحظاتك الخاصة (لا يراها العميل).', 'success');
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTaskTitle.trim();
    if (!title) return;
    const task: ClientOwnerTask = {
      id: `tsk-${trustedNowMs}-${Math.random().toString(36).slice(2, 5)}`,
      title,
      dueDate: newTaskDue || undefined,
      done: false,
      createdAt: new Date(trustedNowMs).toISOString(),
    };
    await onUpdateRecord(
      {
        ...record,
        tasks: [task, ...(record.tasks || [])],
        updatedAt: new Date(trustedNowMs).toISOString(),
      },
      'client_task_added',
      `إضافة مهمة متابعة للعميل "${client.storeName}": ${title}`
    );
    setNewTaskTitle('');
    setNewTaskDue('');
    onNotify('تمت إضافة المهمة.', 'success');
  };

  const handleSaveOverrideMaxUsers = async () => {
    const val = overrideUsersInput.trim() === '' ? undefined : Math.max(1, Number(overrideUsersInput) || 1);
    await onUpdateRecord(
      {
        ...record,
        overrideMaxUsers: val,
        updatedAt: new Date(trustedNowMs).toISOString(),
      },
      'client_max_users_override',
      `تعديل استثناء الحد الأقصى للمستخدمين للعميل "${client.storeName}" إلى ${val ?? 'حد الباقة'}.`
    );
    onNotify('تم حفظ حد المستخدمين للعميل.', 'success');
  };

  return (
    <div
      dir="rtl"
      data-testid="owner-client-360-view"
      className="fixed inset-0 z-[95] bg-[#F8FAFC] dark:bg-slate-950 flex flex-col overflow-hidden"
    >
      {/* Top Bar with Green Back Button */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0 shadow-xs">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            data-testid="client360-back-btn"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer shrink-0 shadow-xs"
          >
            <ArrowRight className="w-4 h-4" />
            <span>رجوع</span>
          </button>
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-600 to-blue-700 text-white flex items-center justify-center font-black text-base shrink-0">
            {(client.storeName || 'ع').slice(0, 2)}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white truncate">
                ملف العميل 360: {client.storeName}
              </h2>
              <span className={`px-2 py-0.5 rounded-md text-[10px] font-black border ${tierMeta.badgeCls}`}>
                {tierMeta.label}
              </span>
              <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${apprMeta.badgeCls}`}>
                {apprMeta.label}
              </span>
              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300">
                {SUB_STATUS_AR[client.status]}
              </span>
              <span className={`px-2 py-0.5 rounded-md text-[10px] font-black border tabular-nums ${health.colorCls}`}>
                صحة العميل: {health.score}/100
              </span>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-3 mt-0.5">
              <span>المسؤول: <strong>{client.contactName}</strong></span>
              <span dir="ltr" className="font-mono">{client.email || '—'}</span>
              <span dir="ltr" className="font-mono">{client.phone || '—'}</span>
              <span>{client.activity} · {client.governorate}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {waHref && (
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-green-600 hover:bg-green-700 text-white text-xs font-bold"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>واتساب</span>
            </a>
          )}
          {client.phone && (
            <a
              href={`tel:${client.phone}`}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold"
            >
              <Phone className="w-3.5 h-3.5 text-emerald-600" />
              <span className="hidden sm:inline">اتصال</span>
            </a>
          )}
          {onEnterClient && (
            <>
              <button
                type="button"
                onClick={() => onEnterClient(client, 'preview')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>دخول (معاينة)</span>
              </button>
              <button
                type="button"
                onClick={() => onEnterClient(client, 'setup')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold cursor-pointer"
              >
                <Wrench className="w-3.5 h-3.5" />
                <span>تجهيز</span>
              </button>
              <button
                type="button"
                onClick={() => onEnterClient(client, 'preview', 'cashier')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5" />
                <span>شاهد كـ كاشير</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* 10 Tabs Strip */}
      <nav className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center gap-1 overflow-x-auto shrink-0">
        {TABS_360.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              data-testid={`client360-tab-${t.id}`}
              onClick={() => setActiveTab(t.id)}
              className={`flex items-center gap-1.5 px-3.5 py-3 text-xs font-bold whitespace-nowrap border-b-2 transition cursor-pointer ${
                active
                  ? 'border-indigo-600 text-indigo-700 dark:text-indigo-300 bg-indigo-50/40 dark:bg-indigo-950/30'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Scrollable Content */}
      <main className="flex-1 overflow-y-auto p-4 sm:p-5 w-full space-y-5">
        {/* 1. OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="space-y-5 text-xs">
            {health.isAtRiskInactive14d && (
              <div className="p-3.5 rounded-xl border border-orange-300 bg-orange-50 dark:bg-orange-950/40 text-orange-900 dark:text-orange-200 flex items-center gap-2 font-bold">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>تحذير: لم يُسجّل دخول أو نشاط لهذا العميل منذ {health.daysSinceLastActivity} يوماً (خطر فقدان العميل).</span>
              </div>
            )}

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                <div className="text-slate-500 font-semibold">مشترك منذ</div>
                <div className="text-base font-black text-slate-900 dark:text-white mt-1 tabular-nums">
                  {record.firstSubscribedAt}
                </div>
                <div className="text-[11px] text-indigo-600 font-bold">منذ {tenureMonths} شهراً</div>
              </div>
              <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                <div className="text-slate-500 font-semibold">صحة العميل (Health Score)</div>
                <div className="text-2xl font-black text-slate-900 dark:text-white mt-0.5 tabular-nums">
                  {health.score} / 100
                </div>
                <div className="text-[11px] text-slate-500">
                  نشاط {health.factors.activityScore} · استخدام {health.factors.usageScore} · سداد {health.factors.paymentScore}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                <div className="text-slate-500 font-semibold">المتبقي عليه</div>
                <div className={`text-xl font-black mt-1 tabular-nums ${billingSummary.isOverdue ? 'text-rose-600' : 'text-emerald-700'}`}>
                  {billingSummary.remainingDue.toLocaleString('en-US')} {record.billing.currency}
                </div>
                <div className="text-[11px] text-slate-500">
                  {billingSummary.isOverdue ? `متأخر ${billingSummary.overdueDays} يوم` : 'منتظم في السداد'}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                <div className="text-slate-500 font-semibold">المستخدمون / الجاهزية</div>
                <div className="text-base font-black text-slate-900 dark:text-white mt-1 tabular-nums">
                  {totalOpenUsers} من {effectiveLimits.maxUsers} مستخدم
                </div>
                <div className="text-[11px] text-emerald-600 font-bold">
                  جاهزية التسليم: {readiness.completedCount}/{readiness.totalCount}
                </div>
              </div>
            </div>

            {/* Tier Manual & Auto-Suggest */}
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Crown className="w-4 h-4 text-amber-500" />
                  <span>تصنيف العميل (خاص بالمالك فقط — لا يراه العميل)</span>
                </h4>
                <button
                  type="button"
                  data-testid="client360-suggest-tier-btn"
                  onClick={() => void handleChangeTier(suggestedTier, true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>تطبيق الاقتراح التلقائي: {CLIENT_TIER_META[suggestedTier].label}</span>
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {(Object.keys(CLIENT_TIER_META) as ClientTier[]).map((t) => {
                  const meta = CLIENT_TIER_META[t];
                  const active = record.tier === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      data-testid={`client360-tier-btn-${t}`}
                      onClick={() => void handleChangeTier(t, false)}
                      className={`px-3.5 py-1.5 rounded-xl border text-xs font-extrabold cursor-pointer transition ${
                        active
                          ? `${meta.badgeCls} ring-2 ring-indigo-500/30`
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600'
                      }`}
                    >
                      {meta.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Renewals History & Timeline */}
            <div className="grid lg:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-2.5">
                <h4 className="font-black text-slate-900 dark:text-white">
                  تاريخ الاشتراك والتجديدات ({(record.billing.renewals || []).length})
                </h4>
                <div className="text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
                  <div>تاريخ أول اشتراك: <strong>{record.firstSubscribedAt}</strong></div>
                  <div>تاريخ الاعتماد: <strong>{client.approvedAt ? client.approvedAt.slice(0, 10) : 'عميل معتمد تلقائياً'}</strong></div>
                  <div>الاشتراك الحالي: <strong>{client.startDate}</strong> → <strong>{client.endDate}</strong></div>
                </div>
                {(record.billing.renewals || []).length === 0 ? (
                  <p className="text-slate-500 pt-2">لم تُسجّل تجديدات سابقة بعد.</p>
                ) : (
                  <div className="space-y-1.5 pt-2">
                    {(record.billing.renewals || []).map((ren) => (
                      <div key={ren.id} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex justify-between">
                        <span>{ren.date} · {ren.durationDays} يوم</span>
                        <strong className="tabular-nums">{ren.amount} {record.billing.currency}</strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-2.5">
                <h4 className="font-black text-slate-900 dark:text-white">تاريخ العميل (Timeline)</h4>
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {(record.timeline || []).map((ev) => (
                    <div key={ev.id} className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
                      <div className="flex justify-between gap-2">
                        <strong className="text-slate-900 dark:text-white">{ev.title}</strong>
                        <span className="text-[10px] text-slate-400 tabular-nums">{ev.date.slice(0, 10)}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{ev.detail}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 2. SUBSCRIPTION & DURATION (reuses Phase 33 modals) */}
        {activeTab === 'subscription' && (
          <div className="space-y-4 text-xs">
            <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800">
                  <div className="text-slate-500">الباقة</div>
                  <div className="text-base font-black mt-0.5">{client.planName}</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800">
                  <div className="text-slate-500">البداية</div>
                  <div className="text-base font-black mt-0.5 font-mono">{client.startDate}</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800">
                  <div className="text-slate-500">الانتهاء</div>
                  <div className="text-base font-black mt-0.5 font-mono">
                    {client.licensePlan === 'lifetime' ? 'دائم' : client.endDate}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40">
                  <div className="text-indigo-700">المتبقي</div>
                  <div className="text-base font-black text-indigo-900 dark:text-indigo-200 mt-0.5 tabular-nums">
                    {remDays === null ? 'غير محدود' : `${remDays} يوم`}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onOpenDuration}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold cursor-pointer"
                >
                  <CalendarClock className="w-4 h-4" />
                  <span>تعديل المدة والباقة (مع التراجع)</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenApproval('approved')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>إدارة الاعتماد</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerOpen('codes')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold cursor-pointer"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>أكواد التجديد المربوطة</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerOpen('reset')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>التصفير الأصفر</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 3. BILLING & RECEIVABLES */}
        {activeTab === 'billing' && (
          <Client360BillingTab
            client={client}
            record={record}
            actorName={actorName}
            trustedNowMs={trustedNowMs}
            onUpdateRecord={onUpdateRecord}
            onRequestOwnerReauth={onRequestOwnerReauth}
            onNotify={onNotify}
          />
        )}

        {/* 4. USERS */}
        {activeTab === 'users' && (
          <div className="space-y-4 text-xs">
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="font-black text-slate-900 dark:text-white text-sm">
                  عدّاد المستخدمين: {totalOpenUsers} من {effectiveLimits.maxUsers} مستخدم
                </h4>
                <div className="w-64 h-2.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden mt-1.5">
                  <div
                    className={`h-full rounded-full ${
                      totalOpenUsers > effectiveLimits.maxUsers
                        ? 'bg-rose-600'
                        : totalOpenUsers === effectiveLimits.maxUsers
                          ? 'bg-amber-500'
                          : 'bg-emerald-600'
                    }`}
                    style={{
                      width: `${Math.min(100, Math.round((totalOpenUsers / Math.max(1, effectiveLimits.maxUsers)) * 100))}%`,
                    }}
                  />
                </div>
                {totalOpenUsers >= effectiveLimits.maxUsers && (
                  <p className="text-[11px] font-bold text-rose-600 mt-1">
                    تنبيه: وصل العميل إلى الحد الأقصى للمستخدمين أو تجاوزه!
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={1}
                    placeholder={`حد الباقة (${client.maxUsers})`}
                    value={overrideUsersInput}
                    onChange={(e) => setOverrideUsersInput(e.target.value)}
                    className="w-32 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSaveOverrideMaxUsers()}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 text-white font-bold cursor-pointer"
                  >
                    استثناء الحد
                  </button>
                </div>
                <button
                  type="button"
                  onClick={onOpenCredentials}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer"
                >
                  <UserCog className="w-3.5 h-3.5" />
                  <span>إدارة بيانات الدخول</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerOpen('account')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة/تهيئة مستخدم</span>
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
                  <tr>
                    <th className="py-2.5 px-3 font-bold">الاسم / اسم المستخدم</th>
                    <th className="py-2.5 px-3 font-bold">الدور</th>
                    <th className="py-2.5 px-3 font-bold">الحالة</th>
                    <th className="py-2.5 px-3 font-bold">آخر دخول</th>
                    <th className="py-2.5 px-3 font-bold">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {tenantAccounts.map((acc) => (
                    <tr key={acc.id}>
                      <td className="py-2.5 px-3 font-bold">
                        {acc.fullName} <span className="text-slate-500 font-mono">(@{acc.username})</span>
                      </td>
                      <td className="py-2.5 px-3">{ROLE_AR[acc.role] || acc.role}</td>
                      <td className="py-2.5 px-3">
                        <span className={`px-2 py-0.5 rounded font-bold text-[10px] ${acc.active ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
                          {acc.active ? 'نشط' : 'معطل'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-500 tabular-nums">
                        {acc.lastLoginAt ? formatDateTimeArabic(acc.lastLoginAt) : 'لم يدخل بعد'}
                      </td>
                      <td className="py-2.5 px-3">
                        <button
                          type="button"
                          onClick={onOpenCredentials}
                          className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold cursor-pointer"
                        >
                          بيانات الدخول / إعادة تعيين
                        </button>
                      </td>
                    </tr>
                  ))}
                  {tenantCloudUsers.map((u) => (
                    <tr key={u.uid}>
                      <td className="py-2.5 px-3 font-bold">
                        {u.fullName} {u.username ? <span className="text-slate-500 font-mono">(@{u.username})</span> : ''}
                      </td>
                      <td className="py-2.5 px-3">{ROLE_AR[u.role as UserRole] || u.role}</td>
                      <td className="py-2.5 px-3">
                        <span className={`px-2 py-0.5 rounded font-bold text-[10px] ${u.active ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
                          {u.active ? 'نشط' : 'معطل'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-500">
                        {activeSessions.some((s) => s.uid === u.uid) ? (
                          <span className="text-emerald-600 font-bold">متصل الآن</span>
                        ) : (
                          'غير متصل'
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={onOpenCredentials}
                            className="px-2 py-1 rounded-lg bg-indigo-50 text-indigo-700 font-bold cursor-pointer"
                          >
                            بيانات الدخول
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await flagEmployeeForcedPasswordChange(u.uid, client.id, 'دعم فني');
                              await onAppendAudit('force_password_reset', client.storeName, `فرض تغيير كلمة المرور للمستخدم ${u.fullName}`);
                              onNotify('تم فرض تغيير كلمة المرور.', 'success');
                            }}
                            className="px-2 py-1 rounded-lg bg-amber-50 text-amber-800 font-bold cursor-pointer"
                          >
                            إعادة تعيين
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {tenantAccounts.length === 0 && tenantCloudUsers.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-500">
                        لا توجد حسابات مسجلة لهذا العميل بعد.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 5. USAGE (non-financial counts only!) */}
        {activeTab === 'usage' && (
          <Client360UsageTab
            client={client}
            record={record}
            allRecordsMap={allRecordsMap}
            storeState={storeState}
            usersCount={Math.max(1, totalOpenUsers)}
            trustedNowMs={trustedNowMs}
            onSaveUsageSnapshot={async (next) => {
              await onUpdateRecord(next, 'client_usage_refreshed', `تحديث عدادات استهلاك العميل "${client.storeName}".`);
            }}
            onNotify={onNotify}
          />
        )}

        {/* 6. PERMISSIONS & SCREENS (reuses Phase 28 panel directly) */}
        {activeTab === 'permissions' && (
          <OwnerClientCustomizationPanel
            client={client}
            allClients={allClients}
            products={storeState.products}
            warehouses={storeState.warehouses}
            usageSnapshot={{
              monthlyInvoices: record.usage?.invoicesThisMonth || 0,
              products: record.usage?.productsCount || storeState.products.length,
              users: Math.max(1, totalOpenUsers),
              branches: record.usage?.branchesCount || 1,
              dataMb: record.usage?.estimatedDbMb || 0.1,
            }}
            lifecycleData={lifecycleData}
            onUpdateLifecycleData={onUpdateLifecycleData}
            onAppendAudit={onAppendAudit}
            onNotify={onNotify}
            onEnterClient={onEnterClient}
            initialSubTab="screens"
          />
        )}

        {/* 7. PERKS */}
        {activeTab === 'perks' && (
          <Client360PerksTab
            client={client}
            record={record}
            actorName={actorName}
            trustedNowMs={trustedNowMs}
            onUpdateRecord={onUpdateRecord}
            onNotify={onNotify}
          />
        )}

        {/* 8. DEVICES */}
        {activeTab === 'devices' && (
          <div className="space-y-3 text-xs">
            <h4 className="font-black text-slate-900 dark:text-white text-sm">
              الأجهزة والجلسات النشطة ({activeSessions.length})
            </h4>
            {activeSessions.length === 0 ? (
              <div className="p-6 text-center text-slate-500 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
                لا توجد جلسات نشطة مسجلة حالياً لهذا العميل.
              </div>
            ) : (
              activeSessions.map((s) => (
                <div key={s.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold">{s.fullName} ({ROLE_AR[s.role] || s.role})</div>
                    <div className="text-slate-500">{s.deviceSummary} · آخر نشاط: {formatDateTimeArabic(s.lastActiveAt)}</div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await terminateEmployeeSessions(client.id, s.uid, 'دعم فني');
                      await onAppendAudit('terminate_tenant_session', client.storeName, `إنهاء جلسة ${s.fullName}`);
                      onNotify('تم إنهاء جلسة المستخدم.', 'success');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 font-bold cursor-pointer"
                  >
                    إنهاء الجلسة
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {/* 9. AUDIT & ACTIVITY */}
        {activeTab === 'audit' && (
          <div className="space-y-3 text-xs">
            <h4 className="font-black text-slate-900 dark:text-white text-sm">سجل المالك والعمليات المرتبطة</h4>
            {relatedOwnerLogs.length === 0 ? (
              <div className="p-6 text-center text-slate-500 rounded-xl border border-dashed border-slate-300 bg-white dark:bg-slate-900">
                لا توجد سجلات بعد لهذا العميل.
              </div>
            ) : (
              relatedOwnerLogs.slice(0, 60).map((log) => (
                <div key={log.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex flex-wrap justify-between gap-2">
                  <div>
                    <strong className="text-slate-900 dark:text-white">{log.action}</strong>
                    <span className="text-slate-500"> — {log.details}</span>
                  </div>
                  <span className="text-[11px] text-slate-400 tabular-nums">{formatDateTimeArabic(log.timestamp)}</span>
                </div>
              ))
            )}
          </div>
        )}

        {/* 10. PRIVATE NOTES & TASKS */}
        {activeTab === 'notes_tasks' && (
          <div className="grid lg:grid-cols-2 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 space-y-3">
              <div className="flex items-center gap-1.5 text-amber-800 dark:text-amber-300 font-black">
                <Lock className="w-4 h-4" />
                <span>ملاحظاتي الخاصة (سرية للمالك فقط — لا يراها العميل أبداً)</span>
              </div>
              <textarea
                rows={8}
                value={privateNotesDraft}
                onChange={(e) => setPrivateNotesDraft(e.target.value)}
                placeholder="سجّل اتفاقاتك وملاحظات المتابعة الخاصة بهذا العميل..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-3"
              />
              <button
                type="button"
                onClick={() => void handleSaveNotes()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>حفظ الملاحظات الخاصة</span>
              </button>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-3">
              <h4 className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                <CheckSquare className="w-4 h-4 text-indigo-600" />
                <span>مهام المتابعة ({(record.tasks || []).filter((t) => !t.done).length} معلّقة)</span>
              </h4>
              <form onSubmit={handleAddTask} className="flex flex-wrap gap-2">
                <input
                  type="text"
                  required
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="أضف مهمة متابعة جديدة..."
                  className="flex-1 min-w-[160px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                />
                <input
                  type="date"
                  value={newTaskDue}
                  onChange={(e) => setNewTaskDue(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-2"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer"
                >
                  إضافة
                </button>
              </form>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {(record.tasks || []).length === 0 ? (
                  <p className="text-slate-500 py-4 text-center">لا توجد مهام مسجلة.</p>
                ) : (
                  (record.tasks || []).map((task) => (
                    <div key={task.id} className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                      <label className="flex items-center gap-2 cursor-pointer flex-1">
                        <input
                          type="checkbox"
                          checked={task.done}
                          onChange={() =>
                            void onUpdateRecord(
                              {
                                ...record,
                                tasks: record.tasks.map((t) =>
                                  t.id === task.id ? { ...t, done: !t.done } : t
                                ),
                              },
                              'client_task_toggled',
                              `تغيير حالة مهمة "${task.title}" للعميل "${client.storeName}".`
                            )
                          }
                          className="accent-emerald-600"
                        />
                        <span className={task.done ? 'line-through text-slate-400' : 'font-bold'}>
                          {task.title}
                        </span>
                        {task.dueDate && (
                          <span className="text-[10px] text-slate-500 font-mono">({task.dueDate})</span>
                        )}
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          void onUpdateRecord(
                            {
                              ...record,
                              tasks: record.tasks.filter((t) => t.id !== task.id),
                            },
                            'client_task_deleted',
                            `حذف مهمة "${task.title}" للعميل "${client.storeName}".`
                          )
                        }
                        className="p-1 rounded text-rose-500 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Nested Existing Drawer for deep editing (account provisioning, bound codes, yellow reset, checklist) */}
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
