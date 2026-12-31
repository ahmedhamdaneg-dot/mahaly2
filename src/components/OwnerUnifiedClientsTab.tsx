import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Ban,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Columns3,
  CreditCard,
  Crown,
  Download,
  Eye,
  EyeOff,
  Filter,
  KeyRound,
  LogIn,
  MessageCircle,
  MoreVertical,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  StickyNote,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  Client360Record,
  CLIENT_TIER_META,
  ClientTier,
} from '../types/client360';
import { BusinessProfile } from '../types/businessProfile';
import {
  ApprovalStartMode,
  ClientApprovalStatus,
  MarketingPlanItem,
  SaaSClientRecord,
  SaaSClientStatus,
  SubscriptionRequestRecord,
  SubscriptionRequestStatus,
} from '../types/marketing';
import {
  TenantLifecycleData,
  TenantPreserveOptions,
  TenantResetBackupRecord,
} from '../types/phase25';
import {
  LicensePlan,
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
  loadAllOwnerClient360,
  loadLocalAllClient360,
  saveOwnerClient360,
} from '../services/client360Sync';
import {
  loadTenantCustomizationFromCloud,
  saveTenantCustomization,
} from '../services/tenantCustomizationSync';
import {
  createDefaultClient360,
} from '../utils/client360Helpers';
import { exportToExcel } from '../utils/excel';
import { formatCurrency, formatDateTimeArabic, formatNumber } from '../utils/formatters';
import {
  applyClientApprovalTransition,
  applySubscriptionDurationChange,
  PLATFORM_DEFAULT_BRAND_NAME,
} from '../utils/phase33OwnerHelpers';
import {
  BUILT_IN_SCREEN_PRESETS,
  generateStrongTempPassword,
} from '../utils/tenantLifecycle';
import {
  buildUnifiedWhatsAppUrl,
  computeUnifiedClientsSummary,
  computeUnifiedStageCounts,
  DEFAULT_UNIFIED_COLUMN_PREFS,
  DEFAULT_UNIFIED_FILTERS,
  filterUnifiedClientRows,
  getVisibleOrderedColumns,
  mergeUnifiedClientRows,
  moveColumnKey,
  normalizeColumnPrefs,
  UNIFIED_CLIENT_COLUMNS,
  UNIFIED_STAGE_META,
  UnifiedClientRow,
  UnifiedClientsFilters,
  UnifiedColumnKey,
  UnifiedColumnPrefs,
  UnifiedStage,
  UnifiedStageTabId,
} from '../utils/unifiedClients';
import { KpiStrip } from './layout/AdaptiveLayout';
import { ConfirmModal } from './ConfirmModal';
import { OwnerApprovalModal } from './OwnerApprovalModal';
import { OwnerClient360View } from './OwnerClient360View';
import { OwnerClientCredentialsModal } from './OwnerClientCredentialsModal';
import { OwnerQuickPermissionsDrawer } from './OwnerQuickPermissionsDrawer';
import { OwnerSubscriptionDurationModal } from './OwnerSubscriptionDurationModal';

import { auth } from '../firebase';
import { buildUserScopedStorageKey } from '../utils/scopedStorage';

const COL_PREFS_STORAGE_KEY = 'almakhzan_owner_unified_clients_cols_v1';
const FOLLOWUP_STORAGE_KEY = 'almakhzan_owner_unified_followups_v1';

function getColPrefsKey(): string {
  return buildUserScopedStorageKey(COL_PREFS_STORAGE_KEY, auth.currentUser?.uid || 'anon');
}

function getFollowUpKey(): string {
  return buildUserScopedStorageKey(FOLLOWUP_STORAGE_KEY, auth.currentUser?.uid || 'anon');
}

interface FollowUpEntry {
  lastContactedAt?: string;
  nextFollowUpDate?: string;
  privateNotes?: string;
}

function loadColumnPrefs(): UnifiedColumnPrefs {
  if (typeof window === 'undefined' || !auth.currentUser?.uid) return DEFAULT_UNIFIED_COLUMN_PREFS;
  try {
    const raw = localStorage.getItem(getColPrefsKey());
    return normalizeColumnPrefs(raw ? (JSON.parse(raw) as Partial<UnifiedColumnPrefs>) : null);
  } catch {
    return DEFAULT_UNIFIED_COLUMN_PREFS;
  }
}

function loadFollowUps(): Record<string, FollowUpEntry> {
  if (typeof window === 'undefined' || !auth.currentUser?.uid) return {};
  try {
    const raw = localStorage.getItem(getFollowUpKey());
    return raw ? (JSON.parse(raw) as Record<string, FollowUpEntry>) : {};
  } catch {
    return {};
  }
}

export interface OwnerUnifiedClientsTabProps {
  requests: SubscriptionRequestRecord[];
  clients: SaaSClientRecord[];
  plans: MarketingPlanItem[];
  businessProfiles?: BusinessProfile[];
  lifecycleData?: TenantLifecycleData;
  onUpdateLifecycleData?: (next: TenantLifecycleData) => void;
  ownerVault?: OwnerVaultState;
  storeState?: StoreState;
  platformControl?: PlatformControlState;
  ownerAuditLogs?: OwnerAuditEntry[];
  cloudUsers?: CloudUser[];
  tenantSessions?: TenantSessionRecord[];
  trustedNowMs: number;
  onBack: () => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
  onUpdateRequest: (
    requestId: string,
    updates: Partial<Pick<SubscriptionRequestRecord, 'status' | 'ownerNotes' | 'convertedClientId'>>
  ) => Promise<void>;
  onDeleteRequest: (requestId: string) => Promise<void>;
  onConvertToClient: (
    request: SubscriptionRequestRecord,
    options: {
      trialDays: number;
      licensePlan: LicensePlan;
      maxUsers: number;
      maxBranches: number;
      status: SaaSClientStatus;
      businessProfileId?: string;
      startEmpty?: boolean;
      password?: string;
    }
  ) => Promise<void>;
  onSaveClientRecord?: (
    updatedClient: SaaSClientRecord,
    auditAction: string,
    auditDetails: string
  ) => Promise<void>;
  onDeleteClientRecord?: (client: SaaSClientRecord) => Promise<void>;
  onAddDirectClient?: (payload: {
    storeName: string;
    contactName: string;
    phone: string;
    email: string;
    password?: string;
    governorate: string;
    activity: string;
    trialDays: number;
    licensePlan: LicensePlan;
    maxUsers: number;
    maxBranches: number;
    status: SaaSClientStatus;
    businessProfileId: string;
    startEmpty: boolean;
  }) => Promise<SaaSClientRecord | null>;
  onOpenQuickTrial?: () => void;
  onEnterClient?: (
    client: SaaSClientRecord,
    mode: 'preview' | 'setup',
    initialRole?: UserRole
  ) => void;
  onExecuteTenantReset?: (params: {
    client: SaaSClientRecord;
    preserveOptions: TenantPreserveOptions;
  }) => Promise<void>;
  onRestoreTenantBackup?: (
    client: SaaSClientRecord,
    backup: TenantResetBackupRecord
  ) => Promise<void>;
  onAppendAudit?: (action: string, target: string, details: string) => Promise<void>;
  onRequestOwnerReauth?: (
    actionTitle: string,
    actionDescription: string,
    onConfirmed: () => Promise<void> | void
  ) => void;
}

const PLAN_LABELS: Record<LicensePlan, string> = {
  trial: 'تجريبي',
  monthly: 'شهري',
  yearly: 'سنوي',
  lifetime: 'دائم',
};

const APPROVAL_META: Record<
  ClientApprovalStatus | 'request_only',
  { label: string; cls: string }
> = {
  approved: {
    label: 'معتمد',
    cls: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800',
  },
  pending: {
    label: 'بانتظار الاعتماد',
    cls: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800',
  },
  blocked: {
    label: 'محظور',
    cls: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800',
  },
  request_only: {
    label: 'لم يُحوّل بعد',
    cls: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
};

export const OwnerUnifiedClientsTab: React.FC<OwnerUnifiedClientsTabProps> = ({
  requests,
  clients,
  plans,
  businessProfiles = [],
  lifecycleData,
  onUpdateLifecycleData,
  ownerVault,
  storeState,
  platformControl,
  ownerAuditLogs = [],
  cloudUsers = [],
  tenantSessions = [],
  trustedNowMs,
  onBack,
  onNotify,
  onUpdateRequest,
  onDeleteRequest,
  onConvertToClient,
  onSaveClientRecord,
  onDeleteClientRecord,
  onAddDirectClient,
  onOpenQuickTrial,
  onEnterClient,
  onExecuteTenantReset,
  onRestoreTenantBackup,
  onAppendAudit,
  onRequestOwnerReauth,
}) => {
  const actorLabel = ownerVault?.username || 'صاحب التطبيق';
  const brandName = platformControl?.branding?.storeName || PLATFORM_DEFAULT_BRAND_NAME;

  const [client360Map, setClient360Map] = useState<Record<string, Client360Record>>(() =>
    loadLocalAllClient360()
  );
  const [loading360, setLoading360] = useState(true);
  const [followUpMap, setFollowUpMap] = useState<Record<string, FollowUpEntry>>(() =>
    loadFollowUps()
  );
  const [columnPrefs, setColumnPrefs] = useState<UnifiedColumnPrefs>(() => loadColumnPrefs());
  const [colsMenuOpen, setColsMenuOpen] = useState(false);

  const [filters, setFilters] = useState<UnifiedClientsFilters>(DEFAULT_UNIFIED_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedRowIds, setSelectedRowIds] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [openMenuRowId, setOpenMenuRowId] = useState<string | null>(null);

  // Modals / Drawers
  const [quickPermTarget, setQuickPermTarget] = useState<SaaSClientRecord | null>(null);
  const [client360Target, setClient360Target] = useState<SaaSClientRecord | null>(null);
  const [durationTarget, setDurationTarget] = useState<SaaSClientRecord | null>(null);
  const [credentialsTarget, setCredentialsTarget] = useState<SaaSClientRecord | null>(null);
  const [approvalModal, setApprovalModal] = useState<{
    targets: SaaSClientRecord[];
    action: ClientApprovalStatus;
  } | null>(null);
  const [convertTarget, setConvertTarget] = useState<SubscriptionRequestRecord | null>(null);
  const [convertTrialDays, setConvertTrialDays] = useState(14);
  const [convertPlan, setConvertPlan] = useState<LicensePlan>('trial');
  const [convertMaxUsers, setConvertMaxUsers] = useState(5);
  const [convertMaxBranches, setConvertMaxBranches] = useState(2);
  const [convertBusy, setConvertBusy] = useState(false);
  const [convertPassword, setConvertPassword] = useState('');
  const [showConvertPassword, setShowConvertPassword] = useState(false);

  const [addDirectOpen, setAddDirectOpen] = useState(false);
  const [directBusy, setDirectBusy] = useState(false);
  const [showDirectPassword, setShowDirectPassword] = useState(false);
  const [directForm, setDirectForm] = useState({
    storeName: '',
    contactName: '',
    phone: '',
    email: '',
    password: '',
    governorate: '',
    activity: 'تجارة عامة',
    trialDays: 14,
    licensePlan: 'trial' as LicensePlan,
    maxUsers: 5,
    maxBranches: 1,
    status: 'trial' as SaaSClientStatus,
    businessProfileId: businessProfiles[0]?.id || '',
    startEmpty: true,
  });

  const [noteTarget, setNoteTarget] = useState<UnifiedClientRow | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [followDateDraft, setFollowDateDraft] = useState('');
  const [lastContactDraft, setLastContactDraft] = useState('');

  const [deleteClientTarget, setDeleteClientTarget] = useState<SaaSClientRecord | null>(null);
  const [bulkDeleteConfirmOpen, setBulkDeleteConfirmOpen] = useState(false);
  const [deleteReqTarget, setDeleteReqTarget] = useState<SubscriptionRequestRecord | null>(null);

  const [bulkPresetId, setBulkPresetId] = useState('');
  const [bulkTier, setBulkTier] = useState<ClientTier | ''>('');
  const [bulkWaOpen, setBulkWaOpen] = useState(false);
  const [bulkWaTemplate, setBulkWaTemplate] = useState(
    'مرحباً أ/ {name}، بخصوص حساب متجر "{store}" على منصة المخزن الشامل.'
  );
  const colsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    loadAllOwnerClient360()
      .then((map) => {
        if (active) setClient360Map(map);
      })
      .finally(() => {
        if (active) setLoading360(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!auth.currentUser?.uid) return;
    try {
      localStorage.setItem(getColPrefsKey(), JSON.stringify(columnPrefs));
    } catch {
      // ignore quota errors
    }
  }, [columnPrefs]);

  useEffect(() => {
    if (!auth.currentUser?.uid) return;
    try {
      localStorage.setItem(getFollowUpKey(), JSON.stringify(followUpMap));
    } catch {
      // ignore quota errors
    }
  }, [followUpMap]);

  useEffect(() => {
    const closeMenus = () => {
      setOpenMenuRowId(null);
    };
    window.addEventListener('click', closeMenus);
    return () => window.removeEventListener('click', closeMenus);
  }, []);

  const get360 = (cli: SaaSClientRecord): Client360Record =>
    client360Map[cli.id] || createDefaultClient360(cli, trustedNowMs);

  const handleSaveClient360Record = async (
    client: SaaSClientRecord,
    next: Client360Record,
    auditAction: string,
    auditDetails: string,
    featureNotice?: string
  ) => {
    const { record } = await saveOwnerClient360(client, next, {
      featureActivatedNotice: featureNotice,
      trustedNowMs,
    });
    setClient360Map((prev) => ({ ...prev, [client.id]: record }));
    if (onAppendAudit) {
      await onAppendAudit(auditAction, client.storeName, auditDetails);
    }
  };

  const allRows = useMemo(
    () =>
      mergeUnifiedClientRows({
        requests,
        clients,
        client360Map,
        tenantSessions,
        trustedNowMs,
        followUpMap,
      }),
    [requests, clients, client360Map, tenantSessions, trustedNowMs, followUpMap]
  );

  const stageCounts = useMemo(
    () => computeUnifiedStageCounts(allRows, filters.showArchived),
    [allRows, filters.showArchived]
  );
  const summary = useMemo(() => computeUnifiedClientsSummary(allRows), [allRows]);

  const distinctOptions = useMemo(() => {
    const planSet = new Set<string>();
    const actSet = new Set<string>();
    const govSet = new Set<string>();
    for (const r of allRows) {
      if (r.planName && r.planName !== '—') planSet.add(r.planName);
      if (r.activity) actSet.add(r.activity);
      if (r.governorate) govSet.add(r.governorate);
    }
    return {
      plans: Array.from(planSet),
      activities: Array.from(actSet),
      governorates: Array.from(govSet),
    };
  }, [allRows]);

  const filteredRows = useMemo(
    () => filterUnifiedClientRows(allRows, filters),
    [allRows, filters]
  );

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, safePage, pageSize]);

  const visibleColumns = useMemo(
    () => getVisibleOrderedColumns(columnPrefs),
    [columnPrefs]
  );

  const selectedClients = useMemo(
    () =>
      filteredRows
        .filter((r) => selectedRowIds.includes(r.rowId) && r.client)
        .map((r) => r.client!),
    [filteredRows, selectedRowIds]
  );

  const selectedAllOnPage =
    pagedRows.length > 0 && pagedRows.every((r) => selectedRowIds.includes(r.rowId));

  const toggleSelectAllOnPage = () => {
    if (selectedAllOnPage) {
      const pageSet = new Set(pagedRows.map((r) => r.rowId));
      setSelectedRowIds((prev) => prev.filter((id) => !pageSet.has(id)));
    } else {
      const next = new Set(selectedRowIds);
      pagedRows.forEach((r) => next.add(r.rowId));
      setSelectedRowIds(Array.from(next));
    }
  };

  const toggleSelectRow = (rowId: string) => {
    setSelectedRowIds((prev) =>
      prev.includes(rowId) ? prev.filter((id) => id !== rowId) : [...prev, rowId]
    );
  };

  const toggleColumnVisibility = (key: UnifiedColumnKey) => {
    const meta = UNIFIED_CLIENT_COLUMNS.find((c) => c.key === key);
    if (meta?.locked) return;
    setColumnPrefs((prev) => {
      const isHidden = prev.hidden.includes(key);
      return {
        ...prev,
        hidden: isHidden ? prev.hidden.filter((k) => k !== key) : [...prev.hidden, key],
      };
    });
  };

  const handleMoveColumn = (key: UnifiedColumnKey, dir: 'up' | 'down') => {
    setColumnPrefs((prev) => ({
      ...prev,
      order: moveColumnKey(prev.order, key, dir),
    }));
  };

  const handleExportRows = (rowsToExport: UnifiedClientRow[]) => {
    const data = rowsToExport.map((r) => ({
      'اسم المحل': r.storeName,
      المسؤول: r.contactName,
      'رقم الطلب': r.requestNumber,
      النشاط: r.activity,
      المحافظة: r.governorate,
      الهاتف: r.phone,
      الإيميل: r.email,
      الباقة: r.planName,
      المرحلة: UNIFIED_STAGE_META[r.stage].label,
      'مشترك منذ': r.subscribedSinceIso ? r.subscribedSinceIso.slice(0, 10) : '',
      'تاريخ الانتهاء': r.endDate ? r.endDate.slice(0, 10) : '',
      'الأيام المتبقية': r.daysRemaining ?? '—',
      الاعتماد: APPROVAL_META[r.approvalStatus].label,
      المستخدمون: `${r.usersCount}/${r.maxUsers}`,
      'المتبقي عليه': r.remainingBalance,
      التصنيف: r.tierLabel,
      'آخر نشاط': r.lastActivityAt ? r.lastActivityAt.slice(0, 16).replace('T', ' ') : '',
    }));
    exportToExcel(
      data,
      'العملاء',
      `clients-unified-${new Date().toISOString().slice(0, 10)}.xlsx`
    );
    onNotify(`تم تصدير ${formatNumber(rowsToExport.length)} سجل إلى Excel.`, 'success');
  };

  const handleStageChangeForRequest = async (
    req: SubscriptionRequestRecord,
    nextStatus: SubscriptionRequestStatus
  ) => {
    await onUpdateRequest(req.id, { status: nextStatus });
    if (onAppendAudit) {
      await onAppendAudit('تغيير مرحلة طلب', req.storeName, `الحالة: ${req.status} ← ${nextStatus}`);
    }
    onNotify('تم تحديث مرحلة الطلب.', 'success');
  };

  const handleConfirmConvert = async () => {
    if (!convertTarget) return;
    const pwd = convertPassword.trim();
    if (pwd && (!convertTarget.email || !convertTarget.email.includes('@'))) {
      onNotify('هذا الطلب لا يحتوي على بريد إلكتروني صحيح لإنشاء حساب Firebase.', 'error');
      return;
    }
    setConvertBusy(true);
    try {
      await onConvertToClient(convertTarget, {
        trialDays: Math.max(1, convertTrialDays),
        licensePlan: convertPlan,
        maxUsers: Math.max(1, convertMaxUsers),
        maxBranches: Math.max(1, convertMaxBranches),
        status: convertPlan === 'trial' ? 'trial' : 'active',
        startEmpty: true,
        password: pwd || undefined,
      });
      setConvertTarget(null);
      setConvertPassword('');
      setShowConvertPassword(false);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر تحويل الطلب.', 'error');
    } finally {
      setConvertBusy(false);
    }
  };

  const handleConfirmApproval = async (options: {
    startMode: ApprovalStartMode;
    reason: string;
  }) => {
    if (!approvalModal || !onSaveClientRecord) return;
    for (const cli of approvalModal.targets) {
      const { updatedClient, auditAction, auditDetails } = applyClientApprovalTransition(
        cli,
        approvalModal.action,
        {
          actor: actorLabel,
          startMode: options.startMode,
          reason: options.reason,
          trustedNowMs,
        }
      );
      await onSaveClientRecord(updatedClient, auditAction, auditDetails);
    }
    setSelectedRowIds([]);
    onNotify(`تم تحديث حالة اعتماد ${formatNumber(approvalModal.targets.length)} عميل.`, 'success');
  };

  const handleBulkExtend30Days = async () => {
    if (!onSaveClientRecord || selectedClients.length === 0) return;
    for (const cli of selectedClients) {
      if (cli.licensePlan === 'lifetime') continue;
      const res = applySubscriptionDurationChange(cli, {
        mode: 'extend_days',
        daysDelta: 30,
        reason: 'تمديد جماعي من صفحة العملاء الموحدة',
        actor: actorLabel,
        trustedNowMs,
      });
      if (!res.ok || !res.updatedClient || !res.historyEntry) continue;
      await onSaveClientRecord(
        res.updatedClient,
        'تمديد اشتراك جماعي',
        `${res.historyEntry.previousEndDate} ← ${res.historyEntry.newEndDate}`
      );
    }
    setSelectedRowIds([]);
    onNotify(`تم تمديد الاشتراك 30 يوماً للعملاء المحددين.`, 'success');
  };

  const handleBulkApplyPreset = async (presetId: string) => {
    const preset = BUILT_IN_SCREEN_PRESETS.find((p) => p.id === presetId);
    if (!preset || selectedClients.length === 0) return;
    for (const cli of selectedClients) {
      const loaded = await loadTenantCustomizationFromCloud(cli.id);
      const oldCfg = loaded.config;
      const nextCfg = {
        ...oldCfg,
        tenantId: cli.id,
        appliedPresetId: preset.id,
        hiddenTabs: [...preset.hiddenTabs],
        migratedScreens: true,
        updatedAt: new Date(trustedNowMs).toISOString(),
        updatedBy: actorLabel,
      };
      await saveTenantCustomization(
        nextCfg,
        {
          tenantName: cli.storeName,
          actor: actorLabel,
          action: 'apply_template',
          customSummary: `تطبيق قالب جماعي: ${preset.name}`,
          prev: oldCfg,
        },
        {
          expectedVersion: oldCfg.version,
          expectedUpdatedAt: oldCfg.updatedAt,
          clearLocalAfterCloudSave: true,
        }
      );
    }
    if (onAppendAudit) {
      await onAppendAudit(
        'تطبيق قالب صلاحيات جماعي',
        `${selectedClients.length} عميل`,
        `القالب: ${preset.name}`
      );
    }
    setBulkPresetId('');
    setSelectedRowIds([]);
    onNotify(`تم تطبيق قالب "${preset.name}" على ${formatNumber(selectedClients.length)} عميل.`, 'success');
  };

  const handleBulkChangeTier = async (tier: ClientTier) => {
    if (selectedClients.length === 0) return;
    for (const cli of selectedClients) {
      const cur = get360(cli);
      await handleSaveClient360Record(
        cli,
        { ...cur, tier, tierAutoSuggested: false },
        'تغيير تصنيف عميل (جماعي)',
        `${CLIENT_TIER_META[cur.tier].label} ← ${CLIENT_TIER_META[tier].label}`
      );
    }
    setBulkTier('');
    setSelectedRowIds([]);
    onNotify(`تم تحديث التصنيف لـ ${formatNumber(selectedClients.length)} عميل.`, 'success');
  };

  const handleSaveNotesModal = async () => {
    if (!noteTarget) return;
    const key = noteTarget.client ? noteTarget.client.id : `req:${noteTarget.request?.id}`;
    setFollowUpMap((prev) => ({
      ...prev,
      [key]: {
        privateNotes: noteDraft,
        nextFollowUpDate: followDateDraft,
        lastContactedAt: lastContactDraft,
      },
    }));

    if (noteTarget.client) {
      const cur = get360(noteTarget.client);
      await handleSaveClient360Record(
        noteTarget.client,
        { ...cur, privateNotes: noteDraft },
        'تحديث ملاحظة خاصة وموعد متابعة',
        `متابعة قادمة: ${followDateDraft || 'غير محدد'}`
      );
    } else if (noteTarget.request) {
      await onUpdateRequest(noteTarget.request.id, { ownerNotes: noteDraft });
    }
    setNoteTarget(null);
    onNotify('تم حفظ الملاحظات وموعد المتابعة.', 'success');
  };

  const handleCreateDirectClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddDirectClient || !directForm.storeName.trim()) return;
    const cleanEmail = directForm.email.trim().toLowerCase();
    const pwd = directForm.password.trim();
    if (pwd && (!cleanEmail || !cleanEmail.includes('@'))) {
      onNotify('يرجى إدخال بريد إلكتروني صحيح لإنشاء حساب العميل في Firebase.', 'error');
      return;
    }
    setDirectBusy(true);
    try {
      const created = await onAddDirectClient({
        ...directForm,
        email: cleanEmail,
        password: pwd || undefined,
      });
      if (created) {
        setAddDirectOpen(false);
        setShowDirectPassword(false);
        setDirectForm((prev) => ({
          ...prev,
          storeName: '',
          contactName: '',
          phone: '',
          email: '',
          password: '',
          governorate: '',
        }));
      }
    } catch {
      onNotify('تعذر إضافة العميل الجديد. تأكد من صلاحية المالك ونشر أحدث قواعد firestore.rules ثم حاول مجدداً.', 'error');
    } finally {
      setDirectBusy(false);
    }
  };

  const stageTabs: { id: UnifiedStageTabId; label: string; count: number }[] = [
    { id: 'all', label: 'الكل', count: stageCounts.all },
    { id: 'new', label: 'طلبات جديدة', count: stageCounts.new },
    { id: 'trial', label: 'تجربة', count: stageCounts.trial },
    { id: 'subscribed', label: 'مشتركون', count: stageCounts.subscribed },
    { id: 'inactive', label: 'منتهي/موقوف', count: stageCounts.inactive },
  ];

  // If Client 360 is open, render it full-screen reusing existing Phase 34 screen!
  if (
    client360Target &&
    lifecycleData &&
    onUpdateLifecycleData &&
    ownerVault &&
    storeState &&
    platformControl &&
    onExecuteTenantReset &&
    onRestoreTenantBackup &&
    onAppendAudit
  ) {
    const liveClient = clients.find((c) => c.id === client360Target.id) || client360Target;
    return (
      <OwnerClient360View
        client={liveClient}
        allClients={clients}
        record={get360(liveClient)}
        allRecordsMap={client360Map}
        lifecycleData={lifecycleData}
        onUpdateLifecycleData={onUpdateLifecycleData}
        ownerVault={ownerVault}
        storeState={storeState}
        platformControl={platformControl}
        businessProfiles={businessProfiles}
        ownerAuditLogs={ownerAuditLogs}
        cloudUsers={cloudUsers}
        tenantSessions={tenantSessions}
        actorName={actorLabel}
        trustedNowMs={trustedNowMs}
        onUpdateRecord={(next, action, details, notice) =>
          handleSaveClient360Record(liveClient, next, action, details, notice)
        }
        onEnterClient={
          onEnterClient
            ? (cli, mode, initialRole) => {
                setClient360Target(null);
                onEnterClient(cli, mode, initialRole);
              }
            : undefined
        }
        onOpenDuration={() => setDurationTarget(liveClient)}
        onOpenCredentials={() => setCredentialsTarget(liveClient)}
        onOpenApproval={(action) => setApprovalModal({ targets: [liveClient], action })}
        onExecuteTenantReset={onExecuteTenantReset}
        onRestoreTenantBackup={onRestoreTenantBackup}
        onAppendAudit={onAppendAudit}
        onRequestOwnerReauth={onRequestOwnerReauth}
        onNotify={onNotify}
        onBack={() => setClient360Target(null)}
      />
    );
  }

  const renderCell = (row: UnifiedClientRow, key: UnifiedColumnKey) => {
    switch (key) {
      case 'store':
        return (
          <div className="min-w-[180px]">
            <button
              type="button"
              onClick={() => {
                if (row.client) setClient360Target(row.client);
                else {
                  setNoteTarget(row);
                  setNoteDraft(row.privateNotes);
                  setFollowDateDraft(row.nextFollowUpDate);
                  setLastContactDraft(row.lastContactedAt);
                }
              }}
              className="text-right font-extrabold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer flex items-center gap-1.5"
            >
              {row.isOnlineNow && (
                <span
                  title="متصل الآن"
                  className="w-2 h-2 rounded-full bg-emerald-500 shrink-0 animate-pulse"
                />
              )}
              <span className="truncate">{row.storeName}</span>
            </button>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5 flex items-center gap-1.5">
              <span>{row.contactName || row.email || '—'}</span>
              {row.requestNumber && (
                <span className="font-mono text-[10px] text-slate-400">#{row.requestNumber}</span>
              )}
              {row.isRequestOverdue24h && (
                <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200 text-[9px] font-black">
                  تأخر +24س
                </span>
              )}
            </div>
          </div>
        );

      case 'activity':
        return (
          <div className="text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
            <div>{row.activity || '—'}</div>
            {row.governorate && (
              <div className="text-[10px] text-slate-400">{row.governorate}</div>
            )}
          </div>
        );

      case 'phone': {
        const waUrl = buildUnifiedWhatsAppUrl(
          row,
          row.kind === 'request'
            ? 'request_welcome'
            : row.isOverdue
              ? 'overdue'
              : row.isExpiringSoon
                ? 'renewal'
                : 'general'
        );
        return (
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums">
              {row.phone || '—'}
            </span>
            {waUrl && (
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="واتساب مباشر"
                className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-300 inline-flex items-center justify-center shrink-0"
              >
                <MessageCircle className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        );
      }

      case 'plan':
        return (
          <span className="text-xs font-bold text-slate-800 dark:text-slate-200 whitespace-nowrap">
            {row.planName}
          </span>
        );

      case 'stage': {
        const meta = UNIFIED_STAGE_META[row.stage];
        return (
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold whitespace-nowrap ${meta.badgeCls}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${meta.dotCls}`} />
            <span>{meta.label}</span>
          </span>
        );
      }

      case 'subscribedSince':
        return row.subscribedSinceIso ? (
          <div className="whitespace-nowrap">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
              {row.subscribedSinceIso.slice(0, 10)}
            </div>
            <div className="text-[10px] text-slate-400">{row.tenureLabel}</div>
          </div>
        ) : (
          <span className="text-xs text-slate-400">—</span>
        );

      case 'expiry':
        if (row.kind === 'request') return <span className="text-xs text-slate-400">—</span>;
        if (row.licensePlan === 'lifetime') {
          return <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">دائم</span>;
        }
        return (
          <div className="whitespace-nowrap tabular-nums">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              {row.endDate ? row.endDate.slice(0, 10) : '—'}
            </div>
            {row.daysRemaining !== null && (
              <div
                className={`text-[10px] font-bold ${
                  row.daysRemaining < 0
                    ? 'text-rose-600'
                    : row.daysRemaining <= 15
                      ? 'text-amber-600'
                      : 'text-slate-400'
                }`}
              >
                {row.daysRemaining < 0
                  ? `منتهي منذ ${formatNumber(Math.abs(row.daysRemaining))} يوم`
                  : `متبقي ${formatNumber(row.daysRemaining)} يوم`}
              </div>
            )}
          </div>
        );

      case 'approval': {
        const am = APPROVAL_META[row.approvalStatus];
        return (
          <span className={`inline-flex px-2 py-0.5 rounded-lg border text-[11px] font-bold whitespace-nowrap ${am.cls}`}>
            {am.label}
          </span>
        );
      }

      case 'users':
        return (
          <span className="text-xs font-bold tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
            {formatNumber(row.usersCount)}/{formatNumber(row.maxUsers)}
          </span>
        );

      case 'remainingBalance':
        if (row.remainingBalance <= 0) {
          return <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">—</span>;
        }
        return (
          <span
            className={`text-xs font-extrabold tabular-nums whitespace-nowrap ${
              row.isOverdue ? 'text-rose-600 dark:text-rose-400' : 'text-amber-700 dark:text-amber-400'
            }`}
          >
            {formatCurrency(row.remainingBalance, row.currency)}
          </span>
        );

      case 'lastActivity':
        return (
          <div className="whitespace-nowrap flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                row.isOnlineNow
                  ? 'bg-emerald-500'
                  : row.isInactive14d
                    ? 'bg-amber-400'
                    : 'bg-slate-300 dark:bg-slate-600'
              }`}
            />
            <span>{row.isOnlineNow ? 'متصل الآن' : row.lastActivityAt ? formatDateTimeArabic(row.lastActivityAt) : '—'}</span>
          </div>
        );

      case 'tier': {
        if (row.kind === 'request') return <span className="text-[11px] text-slate-400">طلب</span>;
        const tm = CLIENT_TIER_META[row.tier];
        return (
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-bold whitespace-nowrap ${tm.badgeCls}`}
          >
            {row.tier === 'vip' && <Crown className="w-3 h-3" />}
            <span>{tm.label}</span>
          </span>
        );
      }
    }
  };

  const renderRowActions = (row: UnifiedClientRow) => {
    const waUrl = buildUnifiedWhatsAppUrl(
      row,
      row.kind === 'request' ? 'request_welcome' : 'general'
    );

    if (row.kind === 'request' && row.request) {
      const req = row.request;
      return (
        <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
          {waUrl && (
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 text-[11px] font-bold"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>واتساب</span>
            </a>
          )}
          <select
            aria-label="تغيير المرحلة"
            value={req.status}
            onChange={(e) =>
              handleStageChangeForRequest(req, e.target.value as SubscriptionRequestStatus)
            }
            className="px-2 py-1.5 min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-bold"
          >
            <option value="new">طلب جديد</option>
            <option value="contacted">تم التواصل</option>
            <option value="rejected">مرفوض</option>
          </select>
          <button
            type="button"
            data-testid={`convert-request-${req.id}`}
            onClick={() => {
              setConvertTarget(req);
              setConvertTrialDays(14);
              setConvertPlan('trial');
              setConvertMaxUsers(Math.max(1, req.expectedUsers || 5));
              setConvertMaxBranches(2);
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-extrabold cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>تحويل لعميل</span>
          </button>
          <button
            type="button"
            onClick={() => setDeleteReqTarget(req)}
            title="حذف الطلب"
            className="w-8 h-8 rounded-lg text-rose-500 hover:bg-rose-50 inline-flex items-center justify-center cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      );
    }

    if (!row.client) return null;
    const cli = row.client;
    const isMenuOpen = openMenuRowId === row.rowId;
    const effApproval = row.approvalStatus === 'request_only' ? 'pending' : row.approvalStatus;

    return (
      <div className="flex items-center justify-end gap-1.5 whitespace-nowrap relative">
        <button
          type="button"
          data-testid={`quick-perms-btn-${cli.id}`}
          onClick={() => setQuickPermTarget(cli)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200 hover:bg-indigo-100 dark:bg-indigo-950/50 dark:text-indigo-200 dark:border-indigo-800 text-[11px] font-bold cursor-pointer"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>الصلاحيات</span>
        </button>

        {onEnterClient && (
          <button
            type="button"
            data-testid={`view-as-btn-${cli.id}`}
            onClick={() => onEnterClient(cli, 'preview', 'admin')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-lg bg-slate-100 text-slate-800 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 text-[11px] font-bold cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>شاهد كـ</span>
          </button>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setOpenMenuRowId(isMenuOpen ? null : row.rowId);
          }}
          aria-label="المزيد من الإجراءات"
          className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 inline-flex items-center justify-center cursor-pointer"
        >
          <MoreVertical className="w-4 h-4" />
        </button>

        {isMenuOpen && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute left-0 top-10 z-30 w-56 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200"
          >
            <button
              type="button"
              onClick={() => {
                setOpenMenuRowId(null);
                setClient360Target(cli);
              }}
              className="w-full px-3 py-2 flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Users className="w-4 h-4 text-blue-600" />
              <span>فتح ملف العميل 360</span>
            </button>
            {onEnterClient && (
              <button
                type="button"
                onClick={() => {
                  setOpenMenuRowId(null);
                  onEnterClient(cli, 'setup', 'admin');
                }}
                className="w-full px-3 py-2 flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <LogIn className="w-4 h-4 text-emerald-600" />
                <span>دخول (وضع التجهيز)</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setOpenMenuRowId(null);
                setQuickPermTarget(cli);
              }}
              className="w-full px-3 py-2 flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-indigo-600" />
              <span>الصلاحيات (لوحة سريعة)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOpenMenuRowId(null);
                setDurationTarget(cli);
              }}
              className="w-full px-3 py-2 flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <CalendarClock className="w-4 h-4 text-sky-600" />
              <span>المدة والتمديد</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOpenMenuRowId(null);
                setCredentialsTarget(cli);
              }}
              className="w-full px-3 py-2 flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <KeyRound className="w-4 h-4 text-amber-600" />
              <span>بيانات الدخول</span>
            </button>
            {effApproval !== 'approved' ? (
              <button
                type="button"
                onClick={() => {
                  setOpenMenuRowId(null);
                  setApprovalModal({ targets: [cli], action: 'approved' });
                }}
                className="w-full px-3 py-2 flex items-center gap-2 text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>اعتماد العميل</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setOpenMenuRowId(null);
                  setApprovalModal({ targets: [cli], action: 'pending' });
                }}
                className="w-full px-3 py-2 flex items-center gap-2 text-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/30 cursor-pointer"
              >
                <Clock className="w-4 h-4" />
                <span>إلغاء الاعتماد</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setOpenMenuRowId(null);
                setApprovalModal({ targets: [cli], action: 'blocked' });
              }}
              className="w-full px-3 py-2 flex items-center gap-2 text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
            >
              <Ban className="w-4 h-4" />
              <span>حظر العميل</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOpenMenuRowId(null);
                setClient360Target(cli);
              }}
              className="w-full px-3 py-2 flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <CreditCard className="w-4 h-4 text-emerald-600" />
              <span>تسجيل دفعة (ملف 360)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOpenMenuRowId(null);
                setNoteTarget(row);
                setNoteDraft(row.privateNotes);
                setFollowDateDraft(row.nextFollowUpDate);
                setLastContactDraft(row.lastContactedAt);
              }}
              className="w-full px-3 py-2 flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <StickyNote className="w-4 h-4 text-amber-500" />
              <span>ملاحظاتي وموعد المتابعة</span>
            </button>
            {waUrl && (
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setOpenMenuRowId(null)}
                className="w-full px-3 py-2 flex items-center gap-2 text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
              >
                <MessageCircle className="w-4 h-4" />
                <span>رسالة واتساب</span>
              </a>
            )}
            <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
            {onSaveClientRecord && (
              <button
                type="button"
                onClick={async () => {
                  setOpenMenuRowId(null);
                  const nextArchived = !cli.archived;
                  const nextClient: SaaSClientRecord = {
                    ...cli,
                    archived: nextArchived,
                    ...(nextArchived ? { archivedAt: new Date(trustedNowMs).toISOString() } : {}),
                  };
                  if (!nextArchived) {
                    delete nextClient.archivedAt;
                  }
                  await onSaveClientRecord(
                    nextClient,
                    cli.archived ? 'إلغاء أرشفة عميل' : 'أرشفة عميل',
                    cli.storeName
                  );
                }}
                className="w-full px-3 py-2 flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Archive className="w-4 h-4 text-slate-500" />
                <span>{cli.archived ? 'استعادة من الأرشيف' : 'أرشفة'}</span>
              </button>
            )}
            {onDeleteClientRecord && (
              <button
                type="button"
                onClick={() => {
                  setOpenMenuRowId(null);
                  setDeleteClientTarget(cli);
                }}
                className="w-full px-3 py-2 flex items-center gap-2 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>حذف آمن</span>
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="w-full space-y-4" dir="rtl" data-testid="owner-unified-clients-page">
      {/* Header Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-xs cursor-pointer shrink-0"
          >
            <ArrowRight className="w-4 h-4" />
            <span>رجوع</span>
          </button>
          <div className="min-w-0">
            <h1 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="w-5 h-5 text-blue-600 shrink-0" />
              <span>العملاء</span>
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              جميع الطلبات والمشتركين في جدول موحد · صلاحيات سريعة ومتابعة كاملة
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {onOpenQuickTrial && (
            <button
              type="button"
              onClick={onOpenQuickTrial}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>إنشاء عميل تجريبي سريع</span>
            </button>
          )}
          {onAddDirectClient && (
            <button
              type="button"
              onClick={() => setAddDirectOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة عميل</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => handleExportRows(filteredRows)}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-4 h-4 text-emerald-600" />
            <span>Excel</span>
          </button>

          {/* Column visibility & ordering popover */}
          <div className="relative" ref={colsRef}>
            <button
              type="button"
              onClick={() => setColsMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-50 cursor-pointer"
            >
              <Columns3 className="w-4 h-4 text-blue-600" />
              <span>الأعمدة</span>
            </button>
            {colsMenuOpen && (
              <div className="absolute left-0 top-12 z-40 w-64 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between font-extrabold text-slate-900 dark:text-white pb-1 border-b border-slate-100 dark:border-slate-800">
                  <span>إظهار وترتيب الأعمدة</span>
                  <button
                    type="button"
                    onClick={() => setColumnPrefs(DEFAULT_UNIFIED_COLUMN_PREFS)}
                    className="text-[10px] text-blue-600 hover:underline cursor-pointer"
                  >
                    استعادة الافتراضي
                  </button>
                </div>
                <div className="max-h-72 overflow-y-auto space-y-1">
                  {columnPrefs.order.map((key, idx) => {
                    const meta = UNIFIED_CLIENT_COLUMNS.find((c) => c.key === key);
                    if (!meta) return null;
                    const visible = !columnPrefs.hidden.includes(key);
                    return (
                      <div
                        key={key}
                        className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                          <input
                            type="checkbox"
                            checked={visible}
                            disabled={meta.locked}
                            onChange={() => toggleColumnVisibility(key)}
                            className="w-3.5 h-3.5 accent-blue-600"
                          />
                          <span className="truncate font-bold text-slate-700 dark:text-slate-200">
                            {meta.label}
                          </span>
                        </label>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveColumn(key, 'up')}
                            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === columnPrefs.order.length - 1}
                            onClick={() => handleMoveColumn(key, 'down')}
                            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 24h Overdue Alert */}
      {summary.overdue24hRequests > 0 && (
        <div className="rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50/90 dark:bg-rose-950/40 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-extrabold text-rose-900 dark:text-rose-200">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              تنبيه: يوجد {formatNumber(summary.overdue24hRequests)} طلب جديد بدون رد لأكثر من 24 ساعة.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setFilters((f) => ({ ...f, tab: 'new' }))}
            className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
          >
            عرض الطلبات الجديدة
          </button>
        </div>
      )}

      {/* Top KPI Cards */}
      <KpiStrip
        items={[
          {
            key: 'total',
            node: (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 h-full">
                <div className="text-[11px] font-bold text-slate-500">إجمالي العملاء</div>
                <div className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-1">
                  {formatNumber(summary.totalClients)}
                </div>
              </div>
            ),
          },
          {
            key: 'active',
            node: (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 p-4 h-full">
                <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">المشتركون النشطون</div>
                <div className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums mt-1">
                  {formatNumber(summary.activeSubscribers)}
                </div>
              </div>
            ),
          },
          {
            key: 'trial',
            node: (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-sky-200/80 dark:border-sky-900/60 p-4 h-full">
                <div className="text-[11px] font-bold text-sky-700 dark:text-sky-400">في التجربة</div>
                <div className="text-2xl font-extrabold text-sky-700 dark:text-sky-300 tabular-nums mt-1">
                  {formatNumber(summary.inTrial)}
                </div>
              </div>
            ),
          },
          {
            key: 'newReq',
            node: (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-rose-200/80 dark:border-rose-900/60 p-4 h-full">
                <div className="text-[11px] font-bold text-rose-700 dark:text-rose-400">طلبات تنتظر الرد</div>
                <div className="text-2xl font-extrabold text-rose-700 dark:text-rose-300 tabular-nums mt-1">
                  {formatNumber(summary.newRequestsWaiting)}
                </div>
              </div>
            ),
          },
          {
            key: 'expiring',
            node: (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-amber-200/80 dark:border-amber-900/60 p-4 h-full">
                <div className="text-[11px] font-bold text-amber-700 dark:text-amber-400">ينتهي قريباً (30 يوم)</div>
                <div className="text-2xl font-extrabold text-amber-700 dark:text-amber-300 tabular-nums mt-1">
                  {formatNumber(summary.expiringSoon)}
                </div>
              </div>
            ),
          },
        ]}
      />

      {/* Quick Stage Tabs + Search + Filter Toggle */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            {stageTabs.map((t) => {
              const active = filters.tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  data-testid={`unified-tab-${t.id}`}
                  onClick={() => {
                    setFilters((f) => ({ ...f, tab: t.id }));
                    setPage(1);
                  }}
                  className={`px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                    active
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-slate-700'
                  }`}
                >
                  {t.label} ({formatNumber(t.count)})
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 flex-1 sm:flex-none justify-end">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={filters.search}
                onChange={(e) => {
                  setFilters((f) => ({ ...f, search: e.target.value }));
                  setPage(1);
                }}
                placeholder="بحث بالاسم، الهاتف، الإيميل، رقم الطلب..."
                className="w-full min-h-[40px] pr-9 pl-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs focus:outline-none focus:border-blue-500"
              />
              {filters.search && (
                <button
                  type="button"
                  onClick={() => setFilters((f) => ({ ...f, search: '' }))}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setFiltersOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border text-xs font-bold cursor-pointer ${
                filtersOpen
                  ? 'bg-blue-50 border-blue-300 text-blue-700 dark:bg-blue-950/40 dark:border-blue-700 dark:text-blue-300'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              <Filter className="w-4 h-4" />
              <span>فلاتر</span>
            </button>
          </div>
        </div>

        {/* Expanded Filter Drawer */}
        {filtersOpen && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
              <select
                value={filters.stage}
                onChange={(e) => setFilters((f) => ({ ...f, stage: e.target.value as UnifiedStage | 'all' }))}
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
              >
                <option value="all">كل المراحل</option>
                {Object.entries(UNIFIED_STAGE_META).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
              </select>
              <select
                value={filters.plan}
                onChange={(e) => setFilters((f) => ({ ...f, plan: e.target.value }))}
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
              >
                <option value="all">كل الباقات</option>
                {distinctOptions.plans.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
              <select
                value={filters.activity}
                onChange={(e) => setFilters((f) => ({ ...f, activity: e.target.value }))}
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
              >
                <option value="all">كل الأنشطة</option>
                {distinctOptions.activities.map((a) => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
              <select
                value={filters.governorate}
                onChange={(e) => setFilters((f) => ({ ...f, governorate: e.target.value }))}
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
              >
                <option value="all">كل المحافظات</option>
                {distinctOptions.governorates.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
              <select
                value={filters.approval}
                onChange={(e) =>
                  setFilters((f) => ({
                    ...f,
                    approval: e.target.value as ClientApprovalStatus | 'request_only' | 'all',
                  }))
                }
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
              >
                <option value="all">كل حالات الاعتماد</option>
                <option value="approved">معتمد</option>
                <option value="pending">بانتظار الاعتماد</option>
                <option value="blocked">محظور</option>
                <option value="request_only">طلبات لم تُحوّل</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {[
                { key: 'onlyOverdue' as const, label: 'متأخرون في السداد' },
                { key: 'onlyExpiringSoon' as const, label: 'ينتهي قريباً (30 يوم)' },
                { key: 'onlyInactive14d' as const, label: 'غير نشط منذ 14 يوماً' },
                { key: 'onlyVip' as const, label: 'VIP فقط' },
                { key: 'showArchived' as const, label: 'عرض المؤرشفين' },
              ].map((flag) => (
                <label
                  key={flag.key}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-bold cursor-pointer ${
                    filters[flag.key]
                      ? 'bg-blue-50 border-blue-300 text-blue-700 dark:bg-blue-950/40 dark:border-blue-700 dark:text-blue-200'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={filters[flag.key]}
                    onChange={(e) => setFilters((f) => ({ ...f, [flag.key]: e.target.checked }))}
                    className="w-3.5 h-3.5 accent-blue-600"
                  />
                  <span>{flag.label}</span>
                </label>
              ))}
              <button
                type="button"
                onClick={() => setFilters(DEFAULT_UNIFIED_FILTERS)}
                className="text-xs font-bold text-rose-600 hover:underline mr-auto cursor-pointer"
              >
                مسح كل الفلاتر
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bulk Actions Bar */}
      {selectedRowIds.length > 0 && (
        <div className="rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 p-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="font-extrabold text-blue-900 dark:text-blue-200 ml-2 tabular-nums">
            المحدد: {formatNumber(selectedRowIds.length)}
          </span>
          {selectedClients.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => setApprovalModal({ targets: selectedClients, action: 'approved' })}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
              >
                اعتماد المحدد
              </button>
              <button
                type="button"
                onClick={handleBulkExtend30Days}
                className="px-3 py-1.5 rounded-lg bg-sky-600 text-white font-bold cursor-pointer"
              >
                تمديد +30 يوم
              </button>
              <select
                value={bulkPresetId}
                onChange={(e) => {
                  const val = e.target.value;
                  setBulkPresetId(val);
                  if (val) handleBulkApplyPreset(val);
                }}
                className="px-2.5 py-1.5 rounded-lg border border-blue-300 bg-white dark:bg-slate-900 font-bold"
              >
                <option value="">تطبيق قالب صلاحيات...</option>
                {BUILT_IN_SCREEN_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              <select
                value={bulkTier}
                onChange={(e) => {
                  const val = e.target.value as ClientTier;
                  setBulkTier(val);
                  if (val) handleBulkChangeTier(val);
                }}
                className="px-2.5 py-1.5 rounded-lg border border-blue-300 bg-white dark:bg-slate-900 font-bold"
              >
                <option value="">تغيير التصنيف...</option>
                {(Object.keys(CLIENT_TIER_META) as ClientTier[]).map((t) => (
                  <option key={t} value={t}>{CLIENT_TIER_META[t].label}</option>
                ))}
              </select>
              {onDeleteClientRecord && (
                <button
                  type="button"
                  data-testid="bulk-delete-clients-btn"
                  onClick={() => setBulkDeleteConfirmOpen(true)}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>حذف المحددين ({formatNumber(selectedClients.length)})</span>
                </button>
              )}
            </>
          )}
          <button
            type="button"
            onClick={() => setBulkWaOpen(true)}
            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer inline-flex items-center gap-1"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>رسالة واتساب</span>
          </button>
          <button
            type="button"
            onClick={() =>
              handleExportRows(filteredRows.filter((r) => selectedRowIds.includes(r.rowId)))
            }
            className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-bold cursor-pointer"
          >
            تصدير المحدد
          </button>
          <button
            type="button"
            onClick={() => setSelectedRowIds([])}
            className="text-rose-600 font-bold mr-auto cursor-pointer"
          >
            إلغاء التحديد
          </button>
        </div>
      )}

      {/* Desktop Unified Table / Loading Skeletons / Mobile Cards */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        {loading360 && allRows.length === 0 ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="h-12 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
            ))}
          </div>
        ) : pagedRows.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500 dark:text-slate-400">
            لا توجد سجلات مطابقة للبحث أو الفلاتر الحالية.
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto desktop-scroll">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 text-[11px] font-extrabold text-slate-600 dark:text-slate-300">
                    <th className="py-3 px-3 w-10">
                      <input
                        type="checkbox"
                        checked={selectedAllOnPage}
                        onChange={toggleSelectAllOnPage}
                        aria-label="تحديد الكل"
                        className="w-4 h-4 accent-blue-600"
                      />
                    </th>
                    {visibleColumns.map((col) => (
                      <th key={col.key} className="py-3 px-3 whitespace-nowrap">
                        {col.label}
                      </th>
                    ))}
                    <th className="py-3 px-3 text-left whitespace-nowrap">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {pagedRows.map((row) => (
                    <tr
                      key={row.rowId}
                      data-testid={`unified-row-${row.rowId}`}
                      className="hover:bg-blue-50/40 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-3">
                        <input
                          type="checkbox"
                          checked={selectedRowIds.includes(row.rowId)}
                          onChange={() => toggleSelectRow(row.rowId)}
                          aria-label={`تحديد ${row.storeName}`}
                          className="w-4 h-4 accent-blue-600"
                        />
                      </td>
                      {visibleColumns.map((col) => (
                        <td key={col.key} className="py-3 px-3 align-middle">
                          {renderCell(row, col.key)}
                        </td>
                      ))}
                      <td className="py-3 px-3 align-middle">{renderRowActions(row)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards View */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {pagedRows.map((row) => (
                <div key={row.rowId} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={selectedRowIds.includes(row.rowId)}
                        onChange={() => toggleSelectRow(row.rowId)}
                        className="w-4 h-4 accent-blue-600 mt-1 shrink-0"
                      />
                      {renderCell(row, 'store')}
                    </div>
                    {renderCell(row, 'stage')}
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <div className="text-[10px] text-slate-400">الباقة</div>
                      {renderCell(row, 'plan')}
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">الانتهاء</div>
                      {renderCell(row, 'expiry')}
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">المستخدمون</div>
                      {renderCell(row, 'users')}
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">المتبقي عليه</div>
                      {renderCell(row, 'remainingBalance')}
                    </div>
                  </div>
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap justify-between gap-2">
                    {renderCell(row, 'phone')}
                    {renderRowActions(row)}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {/* Pagination Footer */}
        <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
          <div className="flex items-center gap-3 tabular-nums">
            <span>
              إجمالي النتائج: <strong>{formatNumber(filteredRows.length)}</strong> · صفحة{' '}
              <strong>{formatNumber(safePage)}</strong> من <strong>{formatNumber(totalPages)}</strong>
            </span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold"
            >
              <option value={25}>25 / صفحة</option>
              <option value={50}>50 / صفحة</option>
              <option value={100}>100 / صفحة</option>
            </select>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 inline-flex items-center justify-center disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 inline-flex items-center justify-center disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Quick Permissions Drawer */}
      {quickPermTarget && (
        <OwnerQuickPermissionsDrawer
          client={clients.find((c) => c.id === quickPermTarget.id) || quickPermTarget}
          client360={get360(quickPermTarget)}
          actorName={actorLabel}
          trustedNowMs={trustedNowMs}
          onSaveClient360={(next, action, details, notice) =>
            handleSaveClient360Record(
              clients.find((c) => c.id === quickPermTarget.id) || quickPermTarget,
              next,
              action,
              details,
              notice
            )
          }
          onAppendOwnerAudit={onAppendAudit}
          onOpenAdvanced360={() => {
            const cli = clients.find((c) => c.id === quickPermTarget.id) || quickPermTarget;
            setQuickPermTarget(null);
            setClient360Target(cli);
          }}
          onPreviewAsClient={
            onEnterClient
              ? (cli, role) => {
                  setQuickPermTarget(null);
                  onEnterClient(cli, 'preview', role || 'admin');
                }
              : undefined
          }
          onNotify={onNotify}
          onClose={() => setQuickPermTarget(null)}
        />
      )}

      {/* Duration Modal */}
      {durationTarget && onSaveClientRecord && (
        <OwnerSubscriptionDurationModal
          client={clients.find((c) => c.id === durationTarget.id) || durationTarget}
          trustedNowMs={trustedNowMs}
          actorName={actorLabel}
          onSaveClient={onSaveClientRecord}
          onNotify={onNotify}
          onClose={() => setDurationTarget(null)}
        />
      )}

      {/* Approval Modal */}
      {approvalModal && (
        <OwnerApprovalModal
          targets={approvalModal.targets}
          action={approvalModal.action}
          brandName={brandName}
          onConfirm={handleConfirmApproval}
          onClose={() => setApprovalModal(null)}
        />
      )}

      {/* Credentials Modal */}
      {credentialsTarget && lifecycleData && onUpdateLifecycleData && onSaveClientRecord && (
        <OwnerClientCredentialsModal
          client={clients.find((c) => c.id === credentialsTarget.id) || credentialsTarget}
          allClients={clients}
          lifecycleData={lifecycleData}
          onUpdateLifecycleData={onUpdateLifecycleData}
          cloudUsers={cloudUsers}
          actorName={actorLabel}
          onSaveClient={onSaveClientRecord}
          onAppendAudit={onAppendAudit || (async () => {})}
          onRequestOwnerReauth={onRequestOwnerReauth}
          onNotify={onNotify}
          onClose={() => setCredentialsTarget(null)}
        />
      )}

      {/* Convert Request -> Client Modal */}
      {convertTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setConvertTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-5 space-y-4 text-xs"
          >
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              تحويل الطلب إلى عميل: {convertTarget.storeName}
            </h3>
            <p className="text-slate-500 dark:text-slate-400">
              سيُنشأ العميل بنفس بيانات الطلب ({convertTarget.requestNumber}) دون تكرار صفه، وبحالة «بانتظار الاعتماد».
            </p>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-bold">نوع الباقة</span>
                <select
                  value={convertPlan}
                  onChange={(e) => setConvertPlan(e.target.value as LicensePlan)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
                >
                  {(Object.keys(PLAN_LABELS) as LicensePlan[]).map((p) => (
                    <option key={p} value={p}>{PLAN_LABELS[p]}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-bold">مدة التجربة (أيام)</span>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={convertTrialDays}
                  onChange={(e) => setConvertTrialDays(Number(e.target.value) || 14)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">حد المستخدمين</span>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={convertMaxUsers}
                  onChange={(e) => setConvertMaxUsers(Number(e.target.value) || 5)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">حد الفروع</span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={convertMaxBranches}
                  onChange={(e) => setConvertMaxBranches(Number(e.target.value) || 1)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold tabular-nums"
                />
              </label>
            </div>
            {convertTarget.email && (
              <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-emerald-900 dark:text-emerald-200 inline-flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5" />
                    إنشاء حساب الدخول في Firebase (اختياري)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setConvertPassword(generateStrongTempPassword(10));
                      setShowConvertPassword(true);
                    }}
                    className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
                  >
                    توليد كلمة مرور
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showConvertPassword ? 'text' : 'password'}
                    dir="ltr"
                    value={convertPassword}
                    onChange={(e) => setConvertPassword(e.target.value)}
                    placeholder="6 أحرف على الأقل — تُضاف تلقائياً"
                    className="w-full px-3 py-2 pl-9 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-800 font-mono text-right"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConvertPassword((p) => !p)}
                    aria-label={showConvertPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700 cursor-pointer"
                  >
                    {showConvertPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <p className="text-[11px] text-emerald-800/85 dark:text-emerald-300/85">
                  سيُضاف <span dir="ltr" className="font-mono font-bold">{convertTarget.email}</span> وكلمة المرور تلقائياً في Firebase Auth دون تسجيل خروجك.
                </p>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setConvertTarget(null);
                  setConvertPassword('');
                  setShowConvertPassword(false);
                }}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={convertBusy}
                onClick={handleConfirmConvert}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold cursor-pointer disabled:opacity-50"
              >
                {convertBusy ? 'جارٍ التحويل...' : 'تأكيد التحويل'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Private Notes & Follow-Up Modal */}
      {noteTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setNoteTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-5 space-y-4 text-xs"
          >
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              ملاحظاتي الخاصة ومتابعة: {noteTarget.storeName}
            </h3>
            <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 p-2 rounded-lg border border-amber-200 dark:border-amber-800">
              هذه الملاحظات ومواعيد المتابعة خاصة بالمالك فقط ولا يراها العميل نهائياً.
            </p>
            <label className="block space-y-1">
              <span className="font-bold">الملاحظات الخاصة</span>
              <textarea
                rows={4}
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-bold">آخر تواصل</span>
                <input
                  type="date"
                  value={lastContactDraft}
                  onChange={(e) => setLastContactDraft(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">موعد المتابعة القادمة</span>
                <input
                  type="date"
                  value={followDateDraft}
                  onChange={(e) => setFollowDateDraft(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNoteTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleSaveNotesModal}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold cursor-pointer"
              >
                حفظ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Direct Client Modal */}
      {addDirectOpen && onAddDirectClient && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setAddDirectOpen(false)}
        >
          <form
            onSubmit={handleCreateDirectClient}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-5 space-y-4 text-xs"
          >
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              إضافة عميل جديد مباشرة
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-bold">اسم المحل *</span>
                <input
                  required
                  value={directForm.storeName}
                  onChange={(e) => setDirectForm((p) => ({ ...p, storeName: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">اسم المسؤول</span>
                <input
                  value={directForm.contactName}
                  onChange={(e) => setDirectForm((p) => ({ ...p, contactName: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">الهاتف / واتساب</span>
                <input
                  value={directForm.phone}
                  onChange={(e) => setDirectForm((p) => ({ ...p, phone: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">البريد الإلكتروني</span>
                <input
                  type="email"
                  dir="ltr"
                  value={directForm.email}
                  onChange={(e) => setDirectForm((p) => ({ ...p, email: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-right"
                />
              </label>
              <div className="sm:col-span-2 p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-emerald-900 dark:text-emerald-200 inline-flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5" />
                    كلمة مرور الدخول (تُضاف تلقائياً في Firebase Auth)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setDirectForm((p) => ({ ...p, password: generateStrongTempPassword(10) }));
                      setShowDirectPassword(true);
                    }}
                    className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
                  >
                    توليد كلمة مرور
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showDirectPassword ? 'text' : 'password'}
                    dir="ltr"
                    value={directForm.password}
                    onChange={(e) => setDirectForm((p) => ({ ...p, password: e.target.value }))}
                    placeholder="اختياري — 6 أحرف على الأقل لإنشاء حساب الدخول فوراً"
                    className="w-full px-3 py-2 pl-9 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-800 font-mono text-right"
                  />
                  <button
                    type="button"
                    onClick={() => setShowDirectPassword((p) => !p)}
                    aria-label={showDirectPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700 cursor-pointer"
                  >
                    {showDirectPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <p className="text-[11px] text-emerald-800/85 dark:text-emerald-300/85">
                  عند إدخال البريد وكلمة المرور سيتم إنشاء حساب العميل تلقائياً في Firebase Authentication وتهيئة متجره دون تسجيل خروجك.
                </p>
              </div>
              <label className="space-y-1">
                <span className="font-bold">المحافظة</span>
                <input
                  value={directForm.governorate}
                  onChange={(e) => setDirectForm((p) => ({ ...p, governorate: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">الباقة</span>
                <select
                  value={directForm.licensePlan}
                  onChange={(e) =>
                    setDirectForm((p) => ({
                      ...p,
                      licensePlan: e.target.value as LicensePlan,
                      status: e.target.value === 'trial' ? 'trial' : 'active',
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
                >
                  {plans.length > 0
                    ? (Object.keys(PLAN_LABELS) as LicensePlan[]).map((k) => (
                        <option key={k} value={k}>{PLAN_LABELS[k]}</option>
                      ))
                    : (Object.keys(PLAN_LABELS) as LicensePlan[]).map((k) => (
                        <option key={k} value={k}>{PLAN_LABELS[k]}</option>
                      ))}
                </select>
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setAddDirectOpen(false);
                  setShowDirectPassword(false);
                  setDirectForm((p) => ({ ...p, password: '' }));
                }}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={directBusy}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-extrabold cursor-pointer"
              >
                {directBusy ? 'جاري الإنشاء...' : 'إضافة العميل'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Safe Delete Client */}
      <ConfirmModal
        open={Boolean(deleteClientTarget)}
        title="حذف عميل نهائياً من Firebase"
        message={`هل أنت متأكد من حذف العميل "${deleteClientTarget?.storeName || ''}" نهائياً؟ سيتم حذف سجل العميل وملفات المستخدمين ومساحة المتجر من Firebase وحذف حساب الدخول${deleteClientTarget?.email ? ` (${deleteClientTarget.email})` : ''} لإتاحة إعادة الاشتراك بنفس البريد الإلكتروني مرة أخرى. لا يمكن التراجع عن هذا الإجراء.`}
        confirmLabel="حذف نهائي"
        danger
        onCancel={() => setDeleteClientTarget(null)}
        onConfirm={async () => {
          if (!deleteClientTarget || !onDeleteClientRecord) return;
          const target = deleteClientTarget;
          setDeleteClientTarget(null);
          if (onRequestOwnerReauth) {
            onRequestOwnerReauth(
              'حذف عميل نهائياً',
              `سيتم حذف "${target.storeName}" نهائياً من Firebase وإتاحة إعادة استخدام البريد الإلكتروني. يرجى تأكيد هويتك أولاً.`,
              () => onDeleteClientRecord(target)
            );
            return;
          }
          await onDeleteClientRecord(target);
        }}
      />

      {/* Confirm Bulk Delete Clients */}
      <ConfirmModal
        open={bulkDeleteConfirmOpen && selectedClients.length > 0}
        title={`حذف ${formatNumber(selectedClients.length)} عملاء نهائياً`}
        message={`سيتم حذف العملاء المحددين نهائياً من Firebase (السجلات + ملفات المستخدمين + مساحات المتاجر + حسابات الدخول إن كانت دالة السحابة منشورة) لإتاحة إعادة الاشتراك بنفس البريد الإلكتروني. لا يمكن التراجع عن هذا الإجراء.`}
        confirmLabel={`نعم، حذف ${formatNumber(selectedClients.length)} عملاء`}
        danger
        onCancel={() => setBulkDeleteConfirmOpen(false)}
        onConfirm={async () => {
          if (!onDeleteClientRecord || selectedClients.length === 0) return;
          const targets = [...selectedClients];
          setBulkDeleteConfirmOpen(false);
          const runDelete = async () => {
            for (const cli of targets) {
              await onDeleteClientRecord(cli);
            }
            setSelectedRowIds([]);
          };
          if (onRequestOwnerReauth) {
            onRequestOwnerReauth(
              'حذف جماعي للعملاء',
              `سيتم حذف ${formatNumber(targets.length)} عملاء نهائياً من Firebase. يرجى تأكيد هويتك أولاً.`,
              runDelete
            );
            return;
          }
          await runDelete();
        }}
      />

      {/* Confirm Safe Delete Request */}
      <ConfirmModal
        open={Boolean(deleteReqTarget)}
        title="حذف طلب اشتراك"
        message={`سيتم حذف طلب "${deleteReqTarget?.storeName || ''}" نهائياً.`}
        confirmLabel="حذف الطلب"
        danger
        onCancel={() => setDeleteReqTarget(null)}
        onConfirm={async () => {
          if (!deleteReqTarget) return;
          const target = deleteReqTarget;
          setDeleteReqTarget(null);
          await onDeleteRequest(target.id);
        }}
      />
      {/* Bulk WhatsApp Modal */}
      {bulkWaOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setBulkWaOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-5 space-y-4 text-xs"
            dir="rtl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <MessageCircle className="w-4 h-4 text-emerald-600" />
                إرسال واتساب للمحددين ({formatNumber(selectedRowIds.length)})
              </h3>
              <button
                type="button"
                onClick={() => setBulkWaOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <label className="block space-y-1">
              <span className="font-bold text-slate-700 dark:text-slate-300">
                نص الرسالة (يمكن استخدام {'{name}'} و {'{store}'})
              </span>
              <textarea
                rows={3}
                value={bulkWaTemplate}
                onChange={(e) => setBulkWaTemplate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold"
              />
            </label>
            <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl">
              {filteredRows
                .filter((r) => selectedRowIds.includes(r.rowId))
                .map((row) => {
                  const phoneDigits = String(row.whatsapp || row.phone || '').replace(/[^\d]/g, '');
                  const cleanPhone = phoneDigits.startsWith('00')
                    ? phoneDigits.slice(2)
                    : phoneDigits.startsWith('0') && phoneDigits.length === 11
                    ? `20${phoneDigits.slice(1)}`
                    : phoneDigits;
                  const msg = bulkWaTemplate
                    .replace(/\{name\}/g, row.contactName || row.storeName)
                    .replace(/\{store\}/g, row.storeName);
                  const href = cleanPhone
                    ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`
                    : null;
                  return (
                    <div
                      key={row.rowId}
                      className="flex items-center justify-between gap-2 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-800 dark:text-slate-100 truncate">
                          {row.storeName}
                        </div>
                        <div className="text-[11px] text-slate-500" dir="ltr">
                          {row.whatsapp || row.phone || 'بدون رقم'}
                        </div>
                      </div>
                      {href ? (
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="shrink-0 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>فتح واتساب</span>
                        </a>
                      ) : (
                        <span className="text-[11px] text-slate-400">لا يوجد رقم</span>
                      )}
                    </div>
                  );
                })}
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setBulkWaOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-bold cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
