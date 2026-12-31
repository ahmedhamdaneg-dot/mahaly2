import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Archive,
  Ban,
  Calendar,
  Check,
  CheckCircle2,
  Columns,
  Crown,
  Download,
  Eye,
  EyeOff,
  FileSignature,
  Inbox,
  KeyRound,
  LogIn,
  MessageCircle,
  MoreVertical,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  Trash2,
  Undo2,
  UserCheck,
  UserCog,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  LegalAcceptanceRecord,
  LegalDocumentRecord,
} from '../types/legal';
import {
  ApprovalStartMode,
  ClientApprovalStatus,
  MarketingPlanItem,
  MarketingSiteConfig,
  SaaSClientRecord,
  SaaSClientStatus,
  SubscriptionRequestRecord,
  SubscriptionRequestStatus,
} from '../types/marketing';
import { BusinessProfile } from '../types/businessProfile';
import {
  OwnerVaultState,
  PlatformControlState,
  LicensePlan,
} from '../types/platform';
import {
  TenantLifecycleData,
  TenantPreserveOptions,
  TenantResetBackupRecord,
} from '../types/phase25';
import { StoreState } from '../types/store';
import { exportToExcel } from '../utils/excel';
import {
  buildPlanWhatsAppUrl,
  DEFAULT_MARKETING_SITE_CONFIG,
  filterSubscriptionRequests,
  REQUEST_STATUS_CLASSES,
  REQUEST_STATUS_LABELS,
} from '../utils/marketing';
import { buildDefaultLegalDocuments } from '../utils/legal';
import {
  evaluateDeliveryChecklist,
  generateStrongTempPassword,
  isStoreEmptyForOnboarding,
} from '../utils/tenantLifecycle';
import { OwnerAuditEntry } from '../types/platform';
import { OwnerImpersonationMode } from '../types/impersonation';
import { CloudUser, TenantSessionRecord, UserRole } from '../types/store';
import {
  APPROVAL_STATUS_META,
  applyClientApprovalTransition,
  applySubscriptionDurationChange,
  computeRemainingDaysFromServer,
  resolveClientApprovalStatus,
} from '../utils/phase33OwnerHelpers';
import {
  CLIENT_TIER_META,
  Client360Record,
  ClientTier,
} from '../types/client360';
import {
  computeClientBillingSummary,
  computeClientHealthScore,
  computeOwnerFinancialOverview,
  computeTenureMonths,
  createDefaultClient360,
  resolveEffectiveLimits,
} from '../utils/client360Helpers';
import {
  loadAllOwnerClient360,
  loadLocalAllClient360,
  saveOwnerClient360,
} from '../services/client360Sync';
import { ClientContractModal } from './ClientContractModal';
import { OwnerApprovalModal } from './OwnerApprovalModal';
import { OwnerClient360View } from './OwnerClient360View';
import { OwnerClientCredentialsModal } from './OwnerClientCredentialsModal';
import { OwnerClientDetailsDrawer } from './OwnerClientDetailsDrawer';
import { OwnerClientProfileModal } from './OwnerClientProfileModal';
import { OwnerSubscriptionDurationModal } from './OwnerSubscriptionDurationModal';

export interface OwnerOrdersTabProps {
  requests: SubscriptionRequestRecord[];
  clients: SaaSClientRecord[];
  plans: MarketingPlanItem[];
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
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
  legalContractDoc?: LegalDocumentRecord;
  legalAcceptances?: LegalAcceptanceRecord[];
  siteConfig?: MarketingSiteConfig;
  businessProfiles?: BusinessProfile[];
  onUpdateClientProfile?: (client: SaaSClientRecord, businessProfileId: string) => Promise<void>;
  lifecycleData?: TenantLifecycleData;
  onUpdateLifecycleData?: (next: TenantLifecycleData) => void;
  ownerVault?: OwnerVaultState;
  storeState?: StoreState;
  platformControl?: PlatformControlState;
  onExecuteTenantReset?: (params: {
    client: SaaSClientRecord;
    preserveOptions: TenantPreserveOptions;
  }) => Promise<void>;
  onRestoreTenantBackup?: (
    client: SaaSClientRecord,
    backup: TenantResetBackupRecord
  ) => Promise<void>;
  onAppendAudit?: (action: string, target: string, details: string) => Promise<void>;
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
  onRequestOwnerReauth?: (
    actionTitle: string,
    actionDescription: string,
    onConfirmed: () => Promise<void> | void
  ) => void;
  onEnterClient?: (
    client: SaaSClientRecord,
    mode: OwnerImpersonationMode,
    initialRole?: UserRole
  ) => void;
  ownerAuditLogs?: OwnerAuditEntry[];
  cloudUsers?: CloudUser[];
  tenantSessions?: TenantSessionRecord[];
  trustedNowMs?: number;
  onSaveClientRecord?: (
    updatedClient: SaaSClientRecord,
    auditAction: string,
    auditDetails: string
  ) => Promise<void>;
  onDeleteClientRecord?: (client: SaaSClientRecord) => Promise<void>;
  focusedRequestId?: string | null;
  onClearFocusedRequest?: () => void;
  lockedSubView?: 'requests' | 'clients';
  onOpenConvertedClientsPage?: () => void;
}

const ALL_STATUSES: SubscriptionRequestStatus[] = [
  'new',
  'contacted',
  'trial_active',
  'subscribed',
  'rejected',
];

const CLIENT_STATUS_LABELS: Record<SaaSClientStatus, string> = {
  trial: 'فترة تجربة',
  active: 'مشترك نشط',
  suspended: 'موقوف',
};

const LICENSE_PLAN_LABELS: Record<LicensePlan, string> = {
  trial: 'تجريبي',
  monthly: 'شهري',
  yearly: 'سنوي',
  lifetime: 'دائم',
};

function parseFirstNumber(raw: string, fallback: number): number {
  const match = String(raw || '').match(/\d+/);
  return match ? Math.max(1, Number(match[0])) : fallback;
}

export const OwnerOrdersTab: React.FC<OwnerOrdersTabProps> = ({
  requests,
  clients,
  plans,
  onUpdateRequest,
  onDeleteRequest,
  onConvertToClient,
  onNotify,
  legalContractDoc,
  legalAcceptances = [],
  siteConfig,
  businessProfiles = [],
  onUpdateClientProfile,
  lifecycleData,
  onUpdateLifecycleData,
  ownerVault,
  storeState,
  platformControl,
  onExecuteTenantReset,
  onRestoreTenantBackup,
  onAppendAudit,
  onAddDirectClient,
  onOpenQuickTrial,
  onRequestOwnerReauth,
  onEnterClient,
  ownerAuditLogs = [],
  cloudUsers = [],
  tenantSessions = [],
  trustedNowMs = Date.now(),
  onSaveClientRecord,
  onDeleteClientRecord,
  focusedRequestId,
  onClearFocusedRequest,
  lockedSubView,
  onOpenConvertedClientsPage,
}) => {
  const [subView, setSubView] = useState<'requests' | 'clients'>(lockedSubView || 'requests');
  const [highlightedRequestId, setHighlightedRequestId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | SubscriptionRequestStatus>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (lockedSubView) {
      setSubView(lockedSubView);
    }
  }, [lockedSubView]);

  useEffect(() => {
    if (!focusedRequestId) return;
    if (lockedSubView !== 'clients') {
      setSubView('requests');
    }
    setStatusFilter('all');
    setDateFrom('');
    setDateTo('');
    setSearch('');
    setHighlightedRequestId(focusedRequestId);

    const scrollTimer = window.setTimeout(() => {
      const el = document.getElementById(`sub-req-row-${focusedRequestId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 120);

    const clearTimer = window.setTimeout(() => {
      setHighlightedRequestId((curr) => (curr === focusedRequestId ? null : curr));
      onClearFocusedRequest?.();
    }, 8000);

    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearTimer);
    };
  }, [focusedRequestId, onClearFocusedRequest]);

  const [editingNotesId, setEditingNotesId] = useState<string>('');
  const [notesDraft, setNotesDraft] = useState<string>('');

  const [convertTarget, setConvertTarget] = useState<SubscriptionRequestRecord | null>(null);
  const [trialDays, setTrialDays] = useState<number>(14);
  const [licensePlan, setLicensePlan] = useState<LicensePlan>('trial');
  const [maxUsers, setMaxUsers] = useState<number>(3);
  const [maxBranches, setMaxBranches] = useState<number>(1);
  const [clientStatus, setClientStatus] = useState<SaaSClientStatus>('trial');
  const [selectedProfileId, setSelectedProfileId] = useState<string>('general');
  const [startEmpty, setStartEmpty] = useState<boolean>(false);
  const [converting, setConverting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<SubscriptionRequestRecord | null>(null);
  const [deletingClientBusy, setDeletingClientBusy] = useState(false);
  const [contractTarget, setContractTarget] = useState<SaaSClientRecord | null>(null);
  const [detailsTarget, setDetailsTarget] = useState<SaaSClientRecord | null>(null);
  const [profileTarget, setProfileTarget] = useState<SaaSClientRecord | null>(null);
  const [detailsInitialTab, setDetailsInitialTab] = useState<'checklist' | 'screens' | 'account' | 'codes' | 'reset'>('checklist');

  // Phase 33: Approval filter, bulk selection, inline end-date editing, action menu & modals
  const [approvalFilter, setApprovalFilter] = useState<'all' | ClientApprovalStatus | 'archived'>('all');
  const [selectedClientIds, setSelectedClientIds] = useState<string[]>([]);
  const [openMenuClientId, setOpenMenuClientId] = useState<string | null>(null);
  const [openMenuPos, setOpenMenuPos] = useState<{ top: number; left: number; openUp: boolean } | null>(null);

  useEffect(() => {
    if (!openMenuClientId) return;
    const closeMenu = () => {
      setOpenMenuClientId(null);
      setOpenMenuPos(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMenu();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', closeMenu);
    window.addEventListener('scroll', closeMenu, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', closeMenu);
      window.removeEventListener('scroll', closeMenu, true);
    };
  }, [openMenuClientId]);
  const [inlineEditEndDateId, setInlineEditEndDateId] = useState<string | null>(null);
  const [inlineEndDateValue, setInlineEndDateValue] = useState<string>('');
  const [durationTarget, setDurationTarget] = useState<SaaSClientRecord | null>(null);
  const [credentialsTarget, setCredentialsTarget] = useState<SaaSClientRecord | null>(null);
  const [approvalModal, setApprovalModal] = useState<{
    targets: SaaSClientRecord[];
    action: ClientApprovalStatus;
  } | null>(null);
  const [deleteClientTarget, setDeleteClientTarget] = useState<SaaSClientRecord | null>(null);

  // Phase 34: Client 360 state, customizable columns, filters & sorting
  const [client360Map, setClient360Map] = useState<Record<string, Client360Record>>(() =>
    loadLocalAllClient360()
  );
  const [client360Target, setClient360Target] = useState<SaaSClientRecord | null>(null);
  const [segmentFilter, setSegmentFilter] = useState<
    'all' | 'vip' | 'overdue' | 'expiring_soon' | 'inactive_14d' | 'high_usage'
  >('all');
  const [planFilter, setPlanFilter] = useState<'all' | LicensePlan>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'due_desc' | 'usage_desc' | 'ending_soon'>('newest');
  const [showColumnsMenu, setShowColumnsMenu] = useState(false);
  const [visibleCols, setVisibleCols] = useState({
    tier: true,
    since: true,
    due: true,
    lastPayment: true,
    users: true,
    usage: true,
    lastActivity: true,
    approval: true,
    readiness: true,
  });

  useEffect(() => {
    let active = true;
    void loadAllOwnerClient360().then((loaded) => {
      if (active) setClient360Map(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  const get360 = (cli: SaaSClientRecord): Client360Record =>
    client360Map[cli.id] || createDefaultClient360(cli, trustedNowMs);

  const handleSaveClient360Record = async (
    client: SaaSClientRecord,
    next: Client360Record,
    auditAction: string,
    auditDetails: string,
    featureActivatedNotice?: string
  ) => {
    const saved = await saveOwnerClient360(client, next, {
      featureActivatedNotice,
      trustedNowMs,
    });
    setClient360Map((prev) => ({ ...prev, [client.id]: saved.record }));
    if (onAppendAudit) {
      await onAppendAudit(auditAction, `${client.storeName} (${client.id})`, auditDetails);
    }
  };

  const [showAddClientModal, setShowAddClientModal] = useState(false);
  const [newStoreName, setNewStoreName] = useState('');
  const [newContactName, setNewContactName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [convertPassword, setConvertPassword] = useState('');
  const [showConvertPassword, setShowConvertPassword] = useState(false);
  const [newGovernorate, setNewGovernorate] = useState('القاهرة');
  const [newActivity, setNewActivity] = useState('مواد بناء وأدوات');
  const [newPlan, setNewPlan] = useState<LicensePlan>('trial');
  const [newTrialDays, setNewTrialDays] = useState(14);
  const [newMaxUsers, setNewMaxUsers] = useState(3);
  const [newMaxBranches, setNewMaxBranches] = useState(1);
  const [newClientStatus, setNewClientStatus] = useState<SaaSClientStatus>('trial');
  const [newProfileId, setNewProfileId] = useState<string>(businessProfiles[0]?.id || 'building');
  const [newStartEmpty, setNewStartEmpty] = useState(true);
  const [addingClient, setAddingClient] = useState(false);

  const resolvedContractDoc = useMemo(
    () => legalContractDoc || buildDefaultLegalDocuments().saas_contract,
    [legalContractDoc]
  );
  const resolvedSiteConfig = siteConfig || DEFAULT_MARKETING_SITE_CONFIG;

  const statusCounts = useMemo(() => {
    const counts: Record<SubscriptionRequestStatus, number> = {
      new: 0,
      contacted: 0,
      trial_active: 0,
      subscribed: 0,
      rejected: 0,
    };
    for (const r of requests) {
      counts[r.status] = (counts[r.status] || 0) + 1;
    }
    return counts;
  }, [requests]);

  const filteredRequests = useMemo(
    () =>
      filterSubscriptionRequests(requests, {
        status: statusFilter,
        dateFrom,
        dateTo,
        search,
      }),
    [requests, statusFilter, dateFrom, dateTo, search]
  );

  const financialOverview = useMemo(
    () => computeOwnerFinancialOverview(clients, client360Map, trustedNowMs),
    [clients, client360Map, trustedNowMs]
  );

  const vipCount = useMemo(
    () => clients.filter((c) => !c.archived && (client360Map[c.id]?.tier === 'vip')).length,
    [clients, client360Map]
  );

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = [...clients].filter((c) => {
      const appr = resolveClientApprovalStatus(c);
      if (approvalFilter === 'archived') {
        if (!c.archived) return false;
      } else {
        if (c.archived) return false;
        if (approvalFilter !== 'all' && appr !== approvalFilter) return false;
      }
      if (planFilter !== 'all' && c.licensePlan !== planFilter) return false;

      const rec = get360(c);
      const sum = computeClientBillingSummary(rec, trustedNowMs);
      const health = computeClientHealthScore(c, rec, trustedNowMs);
      const rem = computeRemainingDaysFromServer(c.endDate, c.licensePlan, trustedNowMs);
      const lim = resolveEffectiveLimits(c, rec, trustedNowMs);
      const usedPct = Math.round(((rec.usage?.invoicesThisMonth || 0) / Math.max(1, lim.maxMonthlyInvoices)) * 100);

      if (segmentFilter === 'vip' && rec.tier !== 'vip') return false;
      if (segmentFilter === 'overdue' && !sum.isOverdue) return false;
      if (segmentFilter === 'expiring_soon' && (rem === null || rem < 0 || rem > 7)) return false;
      if (segmentFilter === 'inactive_14d' && !health.isAtRiskInactive14d) return false;
      if (segmentFilter === 'high_usage' && usedPct < 50) return false;

      if (!q) return true;
      const tierLabel = CLIENT_TIER_META[rec.tier]?.label || '';
      return `${c.storeName} ${c.contactName} ${c.phone} ${c.email || ''} ${c.planName} ${c.governorate} ${c.activity} ${c.requestNumber} ${tierLabel}`
        .toLowerCase()
        .includes(q);
    });

    return list.sort((a, b) => {
      const recA = get360(a);
      const recB = get360(b);
      if (sortBy === 'due_desc') {
        return computeClientBillingSummary(recB, trustedNowMs).remainingDue -
          computeClientBillingSummary(recA, trustedNowMs).remainingDue;
      }
      if (sortBy === 'usage_desc') {
        return (recB.usage?.invoicesThisMonth || 0) - (recA.usage?.invoicesThisMonth || 0);
      }
      if (sortBy === 'ending_soon') {
        const ra = computeRemainingDaysFromServer(a.endDate, a.licensePlan, trustedNowMs) ?? 99999;
        const rb = computeRemainingDaysFromServer(b.endDate, b.licensePlan, trustedNowMs) ?? 99999;
        return ra - rb;
      }
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [clients, search, approvalFilter, planFilter, segmentFilter, sortBy, client360Map, trustedNowMs]);

  const approvalCounts = useMemo(() => {
    const counts = { pending: 0, approved: 0, blocked: 0, archived: 0 };
    for (const c of clients) {
      if (c.archived) {
        counts.archived += 1;
      } else {
        counts[resolveClientApprovalStatus(c)] += 1;
      }
    }
    return counts;
  }, [clients]);

  const actorLabel = `المالك (${ownerVault?.username || 'admin'})`;

  const saveClientWrapper = async (
    updatedClient: SaaSClientRecord,
    auditAction: string,
    auditDetails: string
  ) => {
    if (onSaveClientRecord) {
      await onSaveClientRecord(updatedClient, auditAction, auditDetails);
    } else if (onAppendAudit) {
      await onAppendAudit(auditAction, updatedClient.storeName, auditDetails);
    }
    if (durationTarget?.id === updatedClient.id) {
      setDurationTarget(updatedClient);
    }
    if (profileTarget?.id === updatedClient.id) {
      setProfileTarget(updatedClient);
    }
    if (credentialsTarget?.id === updatedClient.id) {
      setCredentialsTarget(updatedClient);
    }
  };

  const handleConfirmInlineEndDate = async (cli: SaaSClientRecord) => {
    const nextDate = inlineEndDateValue.trim().slice(0, 10);
    setInlineEditEndDateId(null);
    if (!nextDate || nextDate === cli.endDate) return;
    const res = applySubscriptionDurationChange(cli, {
      mode: 'set_end_date',
      targetEndDate: nextDate,
      reason: 'تعديل سريع من جدول المشتركين',
      actor: actorLabel,
      trustedNowMs,
    });
    if (!res.ok || !res.updatedClient) {
      onNotify(res.error || 'تاريخ غير صالح.', 'error');
      return;
    }
    if (res.locksSubscriptionNow) {
      // Require explicit confirmation inside modal for past-date lock!
      setDurationTarget(cli);
      onNotify('التاريخ المختار سابق لليوم — يرجى التأكيد الصريح من نافذة تعديل المدة.', 'info');
      return;
    }
    await saveClientWrapper(
      res.updatedClient,
      'client_subscription_updated',
      res.auditSummary || `تعديل تاريخ انتهاء ${cli.storeName}`
    );
    onNotify(`تم تحديث تاريخ انتهاء "${cli.storeName}" إلى ${nextDate}.`, 'success');
  };

  const handleApprovalConfirm = async (options: {
    startMode: ApprovalStartMode;
    reason: string;
  }) => {
    if (!approvalModal) return;
    for (const target of approvalModal.targets) {
      const tr = applyClientApprovalTransition(target, approvalModal.action, {
        startMode: options.startMode,
        reason: options.reason,
        actor: actorLabel,
        trustedNowMs,
      });
      await saveClientWrapper(tr.updatedClient, tr.auditAction, tr.auditDetails);
    }
    if (approvalModal.targets.length > 1) {
      setSelectedClientIds([]);
    }
    onNotify(
      approvalModal.action === 'approved'
        ? `تم اعتماد ${approvalModal.targets.length} عميل بنجاح.`
        : approvalModal.action === 'blocked'
          ? `تم حظر ${approvalModal.targets.length} عميل.`
          : 'تم إلغاء اعتماد العميل.',
      'success'
    );
  };

  const handleToggleArchiveClient = async (cli: SaaSClientRecord) => {
    const nextArchived = !cli.archived;
    const updated: SaaSClientRecord = {
      ...cli,
      archived: nextArchived,
      ...(nextArchived ? { archivedAt: new Date(trustedNowMs).toISOString() } : {}),
      updatedAt: new Date(trustedNowMs).toISOString(),
    };
    if (!nextArchived) {
      delete updated.archivedAt;
    }
    try {
      await saveClientWrapper(
        updated,
        nextArchived ? 'client_archived' : 'client_restored',
        `${nextArchived ? 'أرشفة' : 'استعادة'} ملف العميل "${cli.storeName}"`
      );
      onNotify(nextArchived ? 'تمت أرشفة العميل بنجاح.' : 'تمت استعادة العميل من الأرشيف.', 'info');
    } catch {
      // Error notification already shown by handleSaveClientRecord
    }
  };

  const toggleSelectClient = (id: string) => {
    setSelectedClientIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const openConvertModal = (req: SubscriptionRequestRecord) => {
    const matchedPlan = plans.find((p) => p.id === req.planId);
    setConvertTarget(req);
    setTrialDays(14);
    setLicensePlan(matchedPlan?.licensePlan || 'trial');
    setMaxUsers(Math.max(1, req.expectedUsers || parseFirstNumber(matchedPlan?.maxUsers || '', 3)));
    setMaxBranches(parseFirstNumber(matchedPlan?.maxBranches || '', 1));
    setClientStatus('trial');
    setSelectedProfileId(businessProfiles[0]?.id || 'building');
    setStartEmpty(false);
    setConvertPassword('');
    setShowConvertPassword(false);
  };

  const handleConfirmConvert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!convertTarget) return;
    const pwd = convertPassword.trim();
    if (pwd && (!convertTarget.email || !convertTarget.email.includes('@'))) {
      onNotify('هذا الطلب لا يحتوي على بريد إلكتروني صحيح لإنشاء حساب Firebase.', 'error');
      return;
    }
    setConverting(true);
    try {
      await onConvertToClient(convertTarget, {
        trialDays: Math.max(1, Math.min(3650, Number(trialDays) || 14)),
        licensePlan,
        maxUsers: Math.max(1, Number(maxUsers) || 3),
        maxBranches: Math.max(1, Number(maxBranches) || 1),
        status: clientStatus,
        businessProfileId: selectedProfileId,
        startEmpty,
        password: pwd || undefined,
      });
      setConvertTarget(null);
      setConvertPassword('');
      setShowConvertPassword(false);
      if (lockedSubView === 'requests' && onOpenConvertedClientsPage) {
        onOpenConvertedClientsPage();
      } else {
        setSubView('clients');
      }
    } catch {
      onNotify('تعذر تحويل الطلب إلى عميل. يرجى المحاولة مجدداً.', 'error');
    } finally {
      setConverting(false);
    }
  };

  const handleConfirmAddDirectClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddDirectClient) return;
    if (!newStoreName.trim() || !newContactName.trim()) {
      onNotify('يرجى إدخال اسم المحل واسم المسؤول.', 'error');
      return;
    }
    const cleanEmail = newEmail.trim().toLowerCase();
    const pwd = newPassword.trim();
    if (pwd && (!cleanEmail || !cleanEmail.includes('@'))) {
      onNotify('يرجى إدخال بريد إلكتروني صحيح لإنشاء حساب العميل في Firebase.', 'error');
      return;
    }
    setAddingClient(true);
    try {
      const created = await onAddDirectClient({
        storeName: newStoreName.trim(),
        contactName: newContactName.trim(),
        phone: newPhone.trim(),
        email: cleanEmail,
        password: pwd || undefined,
        governorate: newGovernorate.trim() || 'القاهرة',
        activity: newActivity.trim() || 'عام',
        trialDays: Math.max(1, Math.min(3650, Number(newTrialDays) || 14)),
        licensePlan: newPlan,
        maxUsers: Math.max(1, Number(newMaxUsers) || 3),
        maxBranches: Math.max(1, Number(newMaxBranches) || 1),
        status: newClientStatus,
        businessProfileId: newProfileId,
        startEmpty: newStartEmpty,
      });
      if (!created) return;
      setShowAddClientModal(false);
      setNewStoreName('');
      setNewContactName('');
      setNewPhone('');
      setNewEmail('');
      setNewPassword('');
      setShowNewPassword(false);
      if (lockedSubView === 'requests' && onOpenConvertedClientsPage) {
        onOpenConvertedClientsPage();
      } else {
        setSubView('clients');
      }
      setDetailsInitialTab('account');
      setDetailsTarget(created);
    } catch {
      onNotify('تعذر إضافة العميل الجديد. يرجى المحاولة مجدداً.', 'error');
    } finally {
      setAddingClient(false);
    }
  };

  const handleSaveNotes = async (reqId: string) => {
    await onUpdateRequest(reqId, { ownerNotes: notesDraft });
    setEditingNotesId('');
    setNotesDraft('');
    onNotify('تم حفظ الملاحظة الداخلية للطلب.', 'success');
  };

  const handleExportExcel = () => {
    if (subView === 'requests') {
      if (filteredRequests.length === 0) {
        onNotify('لا توجد طلبات لتصديرها حسب الفلاتر الحالية.', 'info');
        return;
      }
      exportToExcel(
        filteredRequests.map((r) => ({
          'رقم الطلب': r.requestNumber,
          'اسم المحل': r.storeName,
          'اسم المسؤول': r.contactName,
          'الهاتف': r.phone,
          'واتساب': r.whatsapp,
          'البريد': r.email || '',
          'المحافظة': r.governorate,
          'النشاط': r.activity,
          'عدد المستخدمين': r.expectedUsers,
          'الباقة': r.planName,
          'الحالة': REQUEST_STATUS_LABELS[r.status],
          'تاريخ الطلب': r.createdAt.slice(0, 10),
          'ملاحظات العميل': r.notes,
          'ملاحظاتي': r.ownerNotes,
        })),
        'طلبات الاشتراك',
        `subscription-requests-${new Date().toISOString().slice(0, 10)}.xlsx`
      );
      onNotify(`تم تصدير ${filteredRequests.length} طلب إلى Excel.`, 'success');
      return;
    }

    if (filteredClients.length === 0) {
      onNotify('لا يوجد عملاء محوّلون لتصديرهم.', 'info');
      return;
    }
    const approxStoreKb = storeState
      ? Math.max(1, Math.round(JSON.stringify(storeState).length / 1024))
      : 0;
    exportToExcel(
      filteredClients.map((c) => {
        const rec = get360(c);
        const sum = computeClientBillingSummary(rec, trustedNowMs);
        const lim = resolveEffectiveLimits(c, rec, trustedNowMs);
        const openUsers = Math.max(
          cloudUsers.filter((u) => !u.deleted && (u.tenantId || 'main_store') === c.id).length,
          lifecycleData?.provisionedAccounts.filter((a) => a.tenantId === c.id).length || 0
        );
        const usagePct = Math.round(((rec.usage?.invoicesThisMonth || 0) / Math.max(1, lim.maxMonthlyInvoices)) * 100);
        const lastAct = rec.usage?.lastActivityAt || c.updatedAt || c.startDate;
        return {
          'رقم الطلب': c.requestNumber,
          'اسم المحل': c.storeName,
          'المسؤول': c.contactName,
          'التصنيف': CLIENT_TIER_META[rec.tier].label,
          'مشترك منذ': rec.firstSubscribedAt,
          'الأشهر': computeTenureMonths(rec.firstSubscribedAt, trustedNowMs),
          'البريد الإلكتروني': c.email || '',
          'الهاتف': c.phone,
          'المحافظة': c.governorate,
          'النشاط': c.activity,
          'الباقة': c.planName,
          'نوع الترخيص': LICENSE_PLAN_LABELS[c.licensePlan],
          'تاريخ الانتهاء': c.endDate,
          'المتبقي عليه': sum.remainingDue,
          'أيام التأخير': sum.overdueDays,
          'آخر دفعة': sum.lastPaymentDate || '',
          'مبلغ آخر دفعة': sum.lastPaymentAmount || 0,
          'المستخدمون': `${openUsers}/${lim.maxUsers}`,
          'نسبة الاستهلاك (%)': usagePct,
          'آخر نشاط': lastAct ? String(lastAct).slice(0, 10) : '',
          'حالة الاعتماد': APPROVAL_STATUS_META[resolveClientApprovalStatus(c)].label,
          'الحالة': CLIENT_STATUS_LABELS[c.status],
        };
      }),
      'المشتركون',
      `platform-clients-360-${new Date().toISOString().slice(0, 10)}.xlsx`
    );
    onNotify(`تم تصدير ${filteredClients.length} مشترك (بكل بيانات 360) إلى Excel.`, 'success');
  };

  return (
    <div className="space-y-5" dir="rtl">
      {/* Header & Sub-view switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            {subView === 'clients' ? (
              <Users className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            ) : (
              <Inbox className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            )}
            <span>
              {lockedSubView === 'clients'
                ? 'العملاء المحوّلون'
                : lockedSubView === 'requests'
                  ? 'طلبات الاشتراك'
                  : 'طلبات الاشتراك والعملاء المحوّلون'}
            </span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {subView === 'clients'
              ? 'إدارة المشتركين والعملاء المحوّلين والاعتماد والمدد وملف العميل 360.'
              : 'متابعة الطلبات الواردة من الصفحة التسويقية العامة وتحويلها إلى عملاء دون إعادة كتابة البيانات.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!lockedSubView && (
            <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-1">
              <button
                type="button"
                onClick={() => setSubView('requests')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 ${
                  subView === 'requests'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Inbox className="w-3.5 h-3.5" />
                <span>الطلبات ({requests.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setSubView('clients')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 ${
                  subView === 'clients'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>العملاء المحوّلون ({clients.length})</span>
              </button>
            </div>
          )}

          {onOpenQuickTrial && (
            <button
              type="button"
              data-testid="orders-quick-trial-btn"
              onClick={onOpenQuickTrial}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>إنشاء عميل تجريبي سريع</span>
            </button>
          )}

          {onAddDirectClient && (
            <button
              type="button"
              data-testid="add-direct-client-btn"
              onClick={() => {
                setNewProfileId(businessProfiles[0]?.id || 'building');
                setShowAddClientModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة عميل جديد</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>تصدير Excel</span>
          </button>
        </div>
      </div>

      {/* KPI Status Strip */}
      {subView === 'clients' ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 p-3">
              <p className="text-[11px] font-semibold text-slate-500">إجمالي العملاء</p>
              <p className="text-xl font-black tabular-nums text-slate-900 dark:text-white mt-0.5">{clients.filter((c) => !c.archived).length}</p>
            </div>
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 p-3">
              <p className="text-[11px] font-semibold text-emerald-700">النشطون</p>
              <p className="text-xl font-black tabular-nums text-emerald-800 dark:text-emerald-200 mt-0.5">{clients.filter((c) => !c.archived && c.status === 'active').length}</p>
            </div>
            <button
              type="button"
              onClick={() => setSegmentFilter(segmentFilter === 'vip' ? 'all' : 'vip')}
              className={`text-right rounded-xl border p-3 cursor-pointer transition ${segmentFilter === 'vip' ? 'border-amber-500 ring-2 ring-amber-400/30 bg-amber-50' : 'border-amber-200 bg-amber-50/50 dark:bg-amber-950/20'}`}
            >
              <p className="text-[11px] font-semibold text-amber-800 flex items-center gap-1"><Crown className="w-3 h-3" /> عملاء VIP</p>
              <p className="text-xl font-black tabular-nums text-amber-900 dark:text-amber-200 mt-0.5">{vipCount}</p>
            </button>
            <button
              type="button"
              onClick={() => setSegmentFilter(segmentFilter === 'overdue' ? 'all' : 'overdue')}
              className={`text-right rounded-xl border p-3 cursor-pointer transition ${segmentFilter === 'overdue' ? 'border-rose-500 ring-2 ring-rose-400/30 bg-rose-50' : 'border-rose-200 bg-rose-50/50 dark:bg-rose-950/20'}`}
            >
              <p className="text-[11px] font-semibold text-rose-700">متأخرون في السداد</p>
              <p className="text-xl font-black tabular-nums text-rose-800 dark:text-rose-200 mt-0.5">{financialOverview.overdueClients.length}</p>
            </button>
            <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-white dark:bg-slate-800/60 p-3">
              <p className="text-[11px] font-semibold text-slate-500">إجمالي المستحق</p>
              <p className="text-lg font-black tabular-nums text-rose-700 dark:text-rose-300 mt-0.5">{financialOverview.totalDue.toLocaleString('en-US')} ج.م</p>
            </div>
            <div className="rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/50 dark:bg-indigo-950/20 p-3">
              <p className="text-[11px] font-semibold text-indigo-700">إيرادات الشهر</p>
              <p className="text-lg font-black tabular-nums text-indigo-900 dark:text-indigo-200 mt-0.5">{financialOverview.monthlyRevenue.toLocaleString('en-US')} ج.م</p>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3">
              <div className="font-black text-slate-800 dark:text-slate-100 mb-1.5">أفضل العملاء (الأكثر سداداً)</div>
              {financialOverview.topClients.filter((x) => x.totalPaid > 0).length === 0 ? (
                <p className="text-[11px] text-slate-500">سجّل أول دفعة من داخل ملف العميل 360 لإظهار الترتيب.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {financialOverview.topClients.filter((x) => x.totalPaid > 0).slice(0, 3).map((item) => (
                    <button
                      key={item.client.id}
                      type="button"
                      onClick={() => setClient360Target(item.client)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-[11px] cursor-pointer"
                    >
                      {item.client.storeName}: {item.totalPaid.toLocaleString('en-US')} ج.م
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3">
              <div className="font-black text-slate-800 dark:text-slate-100 mb-1.5">ملخص التحصيل الكلي</div>
              <div className="flex flex-wrap items-center gap-4 text-[11px] font-bold">
                <span>إجمالي الإيرادات: <strong className="tabular-nums">{financialOverview.totalRevenue.toLocaleString('en-US')} ج.م</strong></span>
                <span className="text-emerald-700">المحصّل: <strong className="tabular-nums">{financialOverview.totalCollected.toLocaleString('en-US')} ج.م</strong></span>
                <span className="text-rose-700">المستحق: <strong className="tabular-nums">{financialOverview.totalDue.toLocaleString('en-US')} ج.م</strong></span>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {ALL_STATUSES.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => {
                setSubView('requests');
                setStatusFilter(statusFilter === st ? 'all' : st);
              }}
              className={`text-right rounded-xl border p-3 transition cursor-pointer ${
                statusFilter === st
                  ? 'border-blue-500 ring-2 ring-blue-500/20 bg-blue-50/40 dark:bg-blue-950/30'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 hover:border-slate-300'
              }`}
            >
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {REQUEST_STATUS_LABELS[st]}
              </p>
              <p className="text-2xl font-black tabular-nums text-slate-900 dark:text-white mt-0.5">
                {statusCounts[st]}
              </p>
            </button>
          ))}
        </div>
      )}

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl p-3">
        <div className={`relative ${subView === 'clients' ? 'sm:col-span-2 lg:col-span-2' : ''}`}>
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث بالاسم، المحل، الهاتف، الرقم..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 pr-9 pl-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {subView === 'requests' && (
          <>
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | SubscriptionRequestStatus)
              }
              aria-label="تصفية حسب الحالة"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">كل الحالات</option>
              {ALL_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {REQUEST_STATUS_LABELS[st]}
                </option>
              ))}
            </select>

            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              aria-label="من تاريخ"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              aria-label="إلى تاريخ"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </>
        )}
        {subView === 'clients' && (
          <>
            <select
              value={segmentFilter}
              onChange={(e) => setSegmentFilter(e.target.value as typeof segmentFilter)}
              aria-label="تصفية حسب الشريحة"
              data-testid="clients-segment-filter"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold"
            >
              <option value="all">كل الشرائح</option>
              <option value="vip">VIP فقط ({vipCount})</option>
              <option value="overdue">المتأخرون في السداد ({financialOverview.overdueClients.length})</option>
              <option value="expiring_soon">قريبو الانتهاء (≤ 7 أيام)</option>
              <option value="inactive_14d">غير النشطين (≥ 14 يوماً)</option>
              <option value="high_usage">الأعلى استهلاكاً (≥ 50%)</option>
            </select>
            <div className="flex flex-wrap items-center gap-2 lg:col-span-4">
              <select
                value={approvalFilter}
                onChange={(e) =>
                  setApprovalFilter(e.target.value as 'all' | ClientApprovalStatus | 'archived')
                }
                aria-label="تصفية حسب حالة الاعتماد"
                data-testid="clients-approval-filter"
                className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-bold"
              >
                <option value="all">كل الاعتمادات ({clients.filter((c) => !c.archived).length})</option>
                <option value="pending">بانتظار الاعتماد ({approvalCounts.pending})</option>
                <option value="approved">معتمد ({approvalCounts.approved})</option>
                <option value="blocked">محظور ({approvalCounts.blocked})</option>
                <option value="archived">المؤرشفون ({approvalCounts.archived})</option>
              </select>
              <select
                value={planFilter}
                onChange={(e) => setPlanFilter(e.target.value as 'all' | LicensePlan)}
                aria-label="تصفية حسب الباقة"
                className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-bold"
              >
                <option value="all">كل الباقات</option>
                <option value="trial">تجريبي</option>
                <option value="monthly">شهري</option>
                <option value="yearly">سنوي</option>
                <option value="lifetime">دائم</option>
              </select>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                aria-label="ترتيب"
                className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-bold"
              >
                <option value="newest">الأحدث تسجيلاً</option>
                <option value="due_desc">الأعلى مستحقاً</option>
                <option value="usage_desc">الأعلى استهلاكاً</option>
                <option value="ending_soon">الأقرب انتهاءً</option>
              </select>

              <div className="relative mr-auto">
                <button
                  type="button"
                  onClick={() => setShowColumnsMenu((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-bold cursor-pointer"
                >
                  <Columns className="w-3.5 h-3.5" />
                  <span>الأعمدة</span>
                </button>
                {showColumnsMenu && (
                  <div className="absolute left-0 top-9 z-40 w-48 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl p-2.5 space-y-1.5 text-xs">
                    {(
                      [
                        ['tier', 'التصنيف'],
                        ['since', 'مشترك منذ'],
                        ['due', 'المتبقي عليه'],
                        ['lastPayment', 'آخر دفعة'],
                        ['users', 'المستخدمون'],
                        ['usage', 'نسبة الاستهلاك'],
                        ['lastActivity', 'آخر نشاط'],
                        ['approval', 'حالة الاعتماد'],
                        ['readiness', 'الجاهزية'],
                      ] as const
                    ).map(([k, lbl]) => (
                      <label key={k} className="flex items-center gap-2 cursor-pointer font-bold">
                        <input
                          type="checkbox"
                          checked={visibleCols[k]}
                          onChange={(e) => setVisibleCols((prev) => ({ ...prev, [k]: e.target.checked }))}
                          className="accent-blue-600"
                        />
                        <span>{lbl}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </div>
            {selectedClientIds.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 lg:col-span-4 pt-1 border-t border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  data-testid="bulk-approve-clients-btn"
                  onClick={() => {
                    const targets = clients.filter((c) => selectedClientIds.includes(c.id));
                    if (targets.length > 0) {
                      setApprovalModal({ targets, action: 'approved' });
                    }
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>اعتماد المحدد ({selectedClientIds.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const targets = clients.filter((c) => selectedClientIds.includes(c.id));
                    const applyBulkVip = async () => {
                      for (const cli of targets) {
                        const rec = get360(cli);
                        await handleSaveClient360Record(
                          cli,
                          { ...rec, tier: 'vip', updatedAt: new Date(trustedNowMs).toISOString() },
                          'client_bulk_tier_vip',
                          `ترقية تصنيف العميل "${cli.storeName}" إلى VIP ضمن عملية جماعية.`
                        );
                      }
                      setSelectedClientIds([]);
                      onNotify(`تم تصنيف ${targets.length} عميل كـ VIP.`, 'success');
                    };
                    if (onRequestOwnerReauth) {
                      onRequestOwnerReauth(
                        'تغيير تصنيف عملاء دفعة واحدة',
                        `سيتم ترقية تصنيف ${targets.length} عميل إلى VIP.`,
                        applyBulkVip
                      );
                    } else {
                      void applyBulkVip();
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold cursor-pointer"
                >
                  <Crown className="w-3.5 h-3.5" />
                  <span>تصنيف كـ VIP</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedClientIds([])}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-bold cursor-pointer"
                >
                  إلغاء التحديد
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Sub-view 1: Requests Table */}
      {subView === 'requests' ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
          {filteredRequests.length === 0 ? (
            <div className="py-12 px-4 text-center text-slate-500 dark:text-slate-400">
              <Inbox className="w-10 h-10 mx-auto mb-3 opacity-40" />
              <p className="font-bold text-sm">لا توجد طلبات اشتراك مطابقة</p>
              <p className="text-xs mt-1">
                ستظهر هنا جميع الطلبات المرسلة من الصفحة التسويقية العامة فور وصولها.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="py-3 px-3 font-bold whitespace-nowrap">الاسم والمحل</th>
                    <th className="py-3 px-3 font-bold whitespace-nowrap">التواصل</th>
                    <th className="py-3 px-3 font-bold whitespace-nowrap">الباقة</th>
                    <th className="py-3 px-3 font-bold whitespace-nowrap">التاريخ</th>
                    <th className="py-3 px-3 font-bold whitespace-nowrap">الحالة</th>
                    <th className="py-3 px-3 font-bold min-w-[190px]">ملاحظاتي</th>
                    <th className="py-3 px-3 font-bold whitespace-nowrap">الإجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredRequests.map((req) => {
                    const isEditingNotes = editingNotesId === req.id;
                    const waUrl = buildPlanWhatsAppUrl(
                      req.whatsapp || req.phone,
                      req.planName,
                      'المخزن الشامل',
                      req.requestNumber
                    );
                    const isHighlighted = highlightedRequestId === req.id;
                    return (
                      <tr
                        key={req.id}
                        id={`sub-req-row-${req.id}`}
                        data-testid={isHighlighted ? 'highlighted-subscription-request-row' : undefined}
                        className={`align-top transition-colors ${
                          isHighlighted
                            ? 'bg-rose-50/90 dark:bg-rose-950/40 ring-2 ring-inset ring-rose-500'
                            : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="py-3 px-3">
                          <div className="font-bold text-slate-900 dark:text-white">
                            {req.storeName}
                          </div>
                          <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                            {req.contactName} · {req.governorate}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                            {req.requestNumber} · {req.activity} · {req.expectedUsers} مستخدمين
                          </div>
                          {req.notes && (
                            <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 bg-slate-50 dark:bg-slate-800/60 rounded px-2 py-1">
                              ملاحظة العميل: {req.notes}
                            </p>
                          )}
                        </td>

                        <td className="py-3 px-3 whitespace-nowrap">
                          <div dir="ltr" className="font-mono text-right text-slate-700 dark:text-slate-200">
                            {req.phone}
                          </div>
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 hover:underline mt-1"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>واتساب</span>
                          </a>
                        </td>

                        <td className="py-3 px-3 whitespace-nowrap font-semibold text-slate-800 dark:text-slate-100">
                          {req.planName}
                        </td>

                        <td className="py-3 px-3 whitespace-nowrap font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {req.createdAt.slice(0, 10)}
                        </td>

                        <td className="py-3 px-3 whitespace-nowrap">
                          <select
                            aria-label={`حالة طلب ${req.storeName}`}
                            value={req.status}
                            onChange={async (e) => {
                              await onUpdateRequest(req.id, {
                                status: e.target.value as SubscriptionRequestStatus,
                              });
                              onNotify('تم تحديث حالة الطلب.', 'success');
                            }}
                            className={`rounded-lg border px-2 py-1 text-[11px] font-bold cursor-pointer focus:outline-none ${REQUEST_STATUS_CLASSES[req.status]}`}
                          >
                            {ALL_STATUSES.map((st) => (
                              <option key={st} value={st} className="bg-white text-slate-900">
                                {REQUEST_STATUS_LABELS[st]}
                              </option>
                            ))}
                          </select>
                        </td>

                        <td className="py-3 px-3">
                          {isEditingNotes ? (
                            <div className="space-y-1.5">
                              <textarea
                                rows={2}
                                value={notesDraft}
                                onChange={(e) => setNotesDraft(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 p-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                              />
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleSaveNotes(req.id)}
                                  className="px-2.5 py-1 rounded bg-blue-600 text-white text-[11px] font-bold cursor-pointer"
                                >
                                  حفظ
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingNotesId('');
                                    setNotesDraft('');
                                  }}
                                  className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-600 text-[11px] cursor-pointer"
                                >
                                  إلغاء
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingNotesId(req.id);
                                setNotesDraft(req.ownerNotes || '');
                              }}
                              className="w-full text-right rounded-lg border border-dashed border-slate-300 dark:border-slate-700 px-2 py-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition cursor-pointer min-h-[34px]"
                            >
                              {req.ownerNotes || 'أضف ملاحظة داخلية...'}
                            </button>
                          )}
                        </td>

                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            {req.convertedClientId ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold">
                                <UserCheck className="w-3.5 h-3.5" />
                                <span>تم التحويل</span>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openConvertModal(req)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold transition cursor-pointer"
                              >
                                <UserPlus className="w-3.5 h-3.5" />
                                <span>تحويل إلى عميل</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => setDeleteTarget(req)}
                              title="حذف الطلب"
                              aria-label="حذف الطلب"
                              className="w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-700 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center transition cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        /* Sub-view 2: Converted Clients Registry */
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
          {filteredClients.length === 0 ? (
            <div className="py-12 px-4 text-center text-slate-500 dark:text-slate-400">
              <Users className="w-10 h-10 mx-auto mb-3 opacity-40" />
              <p className="font-bold text-sm">لا يوجد عملاء محوّلون بعد</p>
              <p className="text-xs mt-1">
                اضغط &quot;تحويل إلى عميل&quot; أمام أي طلب اشتراك لإنشاء سجل عميل جديد تلقائياً.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="py-3 px-2 w-8">
                      <input
                        type="checkbox"
                        aria-label="تحديد الكل"
                        checked={
                          filteredClients.length > 0 &&
                          filteredClients.every((c) => selectedClientIds.includes(c.id))
                        }
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedClientIds(filteredClients.map((c) => c.id));
                          } else {
                            setSelectedClientIds([]);
                          }
                        }}
                        className="accent-blue-600"
                      />
                    </th>
                    <th className="py-3 px-3 font-bold whitespace-nowrap min-w-[170px]">اسم المحل والمسؤول (ملف 360)</th>
                    {visibleCols.tier && <th className="py-3 px-3 font-bold whitespace-nowrap">التصنيف</th>}
                    {visibleCols.since && <th className="py-3 px-3 font-bold whitespace-nowrap">مشترك منذ</th>}
                    {visibleCols.due && <th className="py-3 px-3 font-bold whitespace-nowrap">المتبقي عليه</th>}
                    {visibleCols.lastPayment && <th className="py-3 px-3 font-bold whitespace-nowrap">آخر دفعة</th>}
                    {visibleCols.users && <th className="py-3 px-3 font-bold whitespace-nowrap">المستخدمون</th>}
                    {visibleCols.usage && <th className="py-3 px-3 font-bold whitespace-nowrap">الاستهلاك</th>}
                    {visibleCols.lastActivity && <th className="py-3 px-3 font-bold whitespace-nowrap">آخر نشاط</th>}
                    <th className="py-3 px-3 font-bold whitespace-nowrap">الانتهاء (تعديل سريع)</th>
                    {visibleCols.approval && <th className="py-3 px-3 font-bold whitespace-nowrap">الاعتماد</th>}
                    {visibleCols.readiness && <th className="py-3 px-3 font-bold whitespace-nowrap">الجاهزية</th>}
                    <th className="py-3 px-3 font-bold whitespace-nowrap">الإجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredClients.map((cli) => {
                    const apprStatus = resolveClientApprovalStatus(cli);
                    const apprMeta = APPROVAL_STATUS_META[apprStatus];
                    const rec360 = get360(cli);
                    const tierMeta = CLIENT_TIER_META[rec360.tier] || CLIENT_TIER_META.regular;
                    const billSum = computeClientBillingSummary(rec360, trustedNowMs);
                    const limits = resolveEffectiveLimits(cli, rec360, trustedNowMs);
                    const openUsers = Math.max(
                      cloudUsers.filter((u) => !u.deleted && (u.tenantId || 'main_store') === cli.id).length,
                      lifecycleData?.provisionedAccounts.filter((a) => a.tenantId === cli.id).length || 0
                    );
                    const usagePct = Math.min(100, Math.round(((rec360.usage?.invoicesThisMonth || 0) / Math.max(1, limits.maxMonthlyInvoices)) * 100));
                    const tenureMo = computeTenureMonths(rec360.firstSubscribedAt, trustedNowMs);
                    const lastActDate = (rec360.usage?.lastActivityAt || cli.updatedAt || cli.startDate).slice(0, 10);
                    const remDays = computeRemainingDaysFromServer(
                      cli.endDate,
                      cli.licensePlan,
                      trustedNowMs
                    );
                    const isEditingEnd = inlineEditEndDateId === cli.id;
                    const menuOpen = openMenuClientId === cli.id;
                    const readiness =
                      lifecycleData && storeState && platformControl
                        ? evaluateDeliveryChecklist({
                            client: cli,
                            screenConfig: lifecycleData.screenConfigs[cli.id],
                            brandingLogoUrl: platformControl.branding.logoUrl,
                            brandingStoreName: platformControl.branding.storeName,
                            provisionedAccounts: lifecycleData.provisionedAccounts.filter(
                              (a) => a.tenantId === cli.id
                            ),
                            storeIsEmptyOfDemo: isStoreEmptyForOnboarding(storeState),
                            checklistState: lifecycleData.deliveryChecklists[cli.id],
                          })
                        : null;
                    return (
                      <tr key={cli.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-2">
                          <input
                            type="checkbox"
                            aria-label={`تحديد ${cli.storeName}`}
                            checked={selectedClientIds.includes(cli.id)}
                            onChange={() => toggleSelectClient(cli.id)}
                            className="accent-blue-600"
                          />
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap min-w-[170px]">
                          <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <button
                              type="button"
                              data-testid={`open-client-360-${cli.id}`}
                              onClick={() => setClient360Target(cli)}
                              className="text-blue-700 dark:text-blue-400 hover:underline font-black cursor-pointer text-right"
                            >
                              {cli.storeName}
                            </button>
                            {cli.archived && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[10px] font-bold">
                                مؤرشف
                              </span>
                            )}
                          </div>
                          <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                            {cli.contactName} · <span className="font-mono">{cli.phone || cli.requestNumber}</span>
                          </div>
                        </td>
                        {visibleCols.tier && (
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10px] font-black ${tierMeta.badgeCls}`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${tierMeta.dotCls}`} />
                              {tierMeta.label}
                            </span>
                          </td>
                        )}
                        {visibleCols.since && (
                          <td className="py-3 px-3 whitespace-nowrap font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            <div>{rec360.firstSubscribedAt}</div>
                            <div className="text-[10px] font-sans text-slate-400">منذ {tenureMo} شهراً</div>
                          </td>
                        )}
                        {visibleCols.due && (
                          <td className="py-3 px-3 whitespace-nowrap tabular-nums">
                            <span className={`font-black ${billSum.isOverdue ? 'text-rose-600' : billSum.remainingDue > 0 ? 'text-amber-700' : 'text-emerald-600'}`}>
                              {billSum.remainingDue.toLocaleString('en-US')} {rec360.billing.currency}
                            </span>
                            {billSum.isOverdue && (
                              <div className="text-[10px] font-bold text-rose-500">متأخر {billSum.overdueDays} يوم</div>
                            )}
                          </td>
                        )}
                        {visibleCols.lastPayment && (
                          <td className="py-3 px-3 whitespace-nowrap font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            {billSum.lastPaymentDate ? (
                              <>
                                <div>{billSum.lastPaymentDate}</div>
                                <div className="text-[10px] font-sans font-bold text-emerald-600">{billSum.lastPaymentAmount} {rec360.billing.currency}</div>
                              </>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                        )}
                        {visibleCols.users && (
                          <td className="py-3 px-3 whitespace-nowrap font-bold tabular-nums">
                            <span className={openUsers > limits.maxUsers ? 'text-rose-600' : ''}>
                              {openUsers}/{limits.maxUsers}
                            </span>
                          </td>
                        )}
                        {visibleCols.usage && (
                          <td className="py-3 px-3 whitespace-nowrap">
                            <div className="w-16 space-y-0.5">
                              <div className="text-[10px] font-bold tabular-nums">{usagePct}%</div>
                              <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${usagePct >= 100 ? 'bg-rose-600' : usagePct >= 80 ? 'bg-amber-500' : 'bg-emerald-600'}`}
                                  style={{ width: `${usagePct}%` }}
                                />
                              </div>
                            </div>
                          </td>
                        )}
                        {visibleCols.lastActivity && (
                          <td className="py-3 px-3 whitespace-nowrap font-mono tabular-nums text-slate-500">
                            {lastActDate}
                          </td>
                        )}

                        <td className="py-3 px-3 whitespace-nowrap font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {isEditingEnd ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="date"
                                value={inlineEndDateValue}
                                onChange={(e) => setInlineEndDateValue(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') void handleConfirmInlineEndDate(cli);
                                  if (e.key === 'Escape') setInlineEditEndDateId(null);
                                }}
                                autoFocus
                                className="rounded border border-blue-500 bg-white dark:bg-slate-800 px-1.5 py-0.5 text-[11px]"
                              />
                              <button
                                type="button"
                                onClick={() => void handleConfirmInlineEndDate(cli)}
                                className="p-1 rounded bg-emerald-600 text-white cursor-pointer"
                                title="حفظ"
                              >
                                <Check className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setInlineEditEndDateId(null)}
                                className="p-1 rounded bg-slate-200 dark:bg-slate-700 cursor-pointer"
                                title="إلغاء"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setInlineEditEndDateId(cli.id);
                                setInlineEndDateValue(cli.endDate);
                              }}
                              title="انقر لتعديل تاريخ الانتهاء بسرعة"
                              className="text-right hover:text-blue-600 cursor-pointer group"
                            >
                              <div className="font-bold underline decoration-dashed decoration-slate-300 group-hover:decoration-blue-500">
                                {cli.licensePlan === 'lifetime' ? 'دائم' : cli.endDate}
                              </div>
                              <div
                                className={`text-[10px] font-sans font-bold ${
                                  remDays === null
                                    ? 'text-emerald-600'
                                    : remDays < 0
                                      ? 'text-rose-600'
                                      : remDays <= 7
                                        ? 'text-amber-600'
                                        : 'text-emerald-600'
                                }`}
                              >
                                {remDays === null
                                  ? 'غير محدود'
                                  : remDays < 0
                                    ? `منتهي منذ ${Math.abs(remDays)} يوم`
                                    : `متبقي ${remDays} يوم`}
                              </div>
                            </button>
                          )}
                        </td>
                        {visibleCols.approval && (
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span
                              data-testid={`client-approval-badge-${cli.id}`}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-extrabold ${apprMeta.badgeCls}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${apprMeta.dotCls}`} />
                              <span>{apprMeta.label}</span>
                            </span>
                          </td>
                        )}
                        {visibleCols.readiness && (
                          <td className="py-3 px-3 whitespace-nowrap">
                            {readiness ? (
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-extrabold tabular-nums border ${
                                  readiness.allReady
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                                    : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
                                }`}
                              >
                                {readiness.completedCount}/{readiness.totalCount}
                              </span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                        )}
                        <td className="py-3 px-3 whitespace-nowrap relative">
                          <div className="flex items-center gap-1.5">
                            {apprStatus === 'pending' && (
                              <button
                                type="button"
                                data-testid={`quick-approve-client-${cli.id}`}
                                onClick={() => setApprovalModal({ targets: [cli], action: 'approved' })}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold cursor-pointer"
                              >
                                <ShieldCheck className="w-3.5 h-3.5" />
                                <span>اعتماد</span>
                              </button>
                            )}
                            <button
                              type="button"
                              data-testid={`duration-client-btn-${cli.id}`}
                              onClick={() => setDurationTarget(cli)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800 text-[11px] font-bold cursor-pointer"
                            >
                              <Calendar className="w-3.5 h-3.5" />
                              <span>المدة</span>
                            </button>
                            <button
                              type="button"
                              data-testid={`actions-menu-btn-${cli.id}`}
                              onClick={(e) => {
                                if (menuOpen) {
                                  setOpenMenuClientId(null);
                                  setOpenMenuPos(null);
                                  return;
                                }
                                const rect = e.currentTarget.getBoundingClientRect();
                                const menuWidth = 208;
                                const estimatedHeight = 360;
                                const spaceBelow = window.innerHeight - rect.bottom;
                                const openUp = spaceBelow < estimatedHeight && rect.top > spaceBelow;
                                const left = Math.max(
                                  8,
                                  Math.min(rect.left, window.innerWidth - menuWidth - 8)
                                );
                                const top = openUp
                                  ? Math.max(8, rect.top - 6)
                                  : Math.min(window.innerHeight - 16, rect.bottom + 6);
                                setOpenMenuPos({ top, left, openUp });
                                setOpenMenuClientId(cli.id);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 text-white text-[11px] font-bold cursor-pointer"
                              aria-label={`قائمة إجراءات ${cli.storeName}`}
                            >
                              <MoreVertical className="w-3.5 h-3.5" />
                              <span>إجراءات</span>
                            </button>
                            {onDeleteClientRecord && (
                              <button
                                type="button"
                                data-testid={`quick-delete-client-${cli.id}`}
                                title={`حذف العميل ${cli.storeName}`}
                                aria-label={`حذف العميل ${cli.storeName}`}
                                onClick={() => setDeleteClientTarget(cli)}
                                className="inline-flex items-center justify-center p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>

                          {menuOpen && openMenuPos && typeof document !== 'undefined' && createPortal(
                            <>
                              <div
                                className="fixed inset-0 z-[9990]"
                                onClick={() => {
                                  setOpenMenuClientId(null);
                                  setOpenMenuPos(null);
                                }}
                              />
                              <div
                                dir="rtl"
                                style={{
                                  top: openMenuPos.top,
                                  left: openMenuPos.left,
                                  transform: openMenuPos.openUp ? 'translateY(-100%)' : undefined,
                                }}
                                className="fixed z-[9995] w-52 max-h-[80vh] overflow-y-auto rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl py-1.5 text-right text-xs font-bold"
                              >
                              {onEnterClient && (
                                <button
                                  type="button"
                                  data-testid={`enter-client-btn-${cli.id}`}
                                  onClick={() => {
                                    setOpenMenuClientId(null);
                                    onEnterClient(cli, 'preview');
                                  }}
                                  className="w-full px-3.5 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 text-emerald-700 dark:text-emerald-400 cursor-pointer"
                                >
                                  <LogIn className="w-3.5 h-3.5" />
                                  <span>دخول (معاينة)</span>
                                </button>
                              )}
                              {lifecycleData && onUpdateLifecycleData && ownerVault && storeState && platformControl && onExecuteTenantReset && onRestoreTenantBackup && onAppendAudit && (
                                <button
                                  type="button"
                                  data-testid={`manage-client-btn-${cli.id}`}
                                  onClick={() => {
                                    setOpenMenuClientId(null);
                                    setClient360Target(cli);
                                  }}
                                  className="w-full px-3.5 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 text-indigo-700 dark:text-indigo-300 cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5 text-indigo-600" />
                                  <span>ملف العميل 360</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuClientId(null);
                                  setDurationTarget(cli);
                                }}
                                className="w-full px-3.5 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 text-slate-800 dark:text-slate-100 cursor-pointer"
                              >
                                <Calendar className="w-3.5 h-3.5 text-blue-600" />
                                <span>المدة والاشتراك</span>
                              </button>
                              <button
                                type="button"
                                data-testid={`credentials-client-btn-${cli.id}`}
                                onClick={() => {
                                  setOpenMenuClientId(null);
                                  setCredentialsTarget(cli);
                                }}
                                className="w-full px-3.5 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 text-slate-800 dark:text-slate-100 cursor-pointer"
                              >
                                <UserCog className="w-3.5 h-3.5 text-indigo-600" />
                                <span>بيانات الدخول</span>
                              </button>
                              <button
                                type="button"
                                data-testid={`generate-contract-btn-${cli.id}`}
                                onClick={() => {
                                  setOpenMenuClientId(null);
                                  setContractTarget(cli);
                                }}
                                className="w-full px-3.5 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 text-slate-800 dark:text-slate-100 cursor-pointer"
                              >
                                <FileSignature className="w-3.5 h-3.5 text-blue-600" />
                                <span>العقد</span>
                              </button>
                              <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                              {apprStatus !== 'approved' ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuClientId(null);
                                    setApprovalModal({ targets: [cli], action: 'approved' });
                                  }}
                                  className="w-full px-3.5 py-2 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 flex items-center gap-2 text-emerald-700 dark:text-emerald-300 cursor-pointer"
                                >
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  <span>{apprStatus === 'blocked' ? 'فك الحظر واعتماد' : 'اعتماد العميل'}</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuClientId(null);
                                    setApprovalModal({ targets: [cli], action: 'pending' });
                                  }}
                                  className="w-full px-3.5 py-2 hover:bg-amber-50 dark:hover:bg-amber-950/30 flex items-center gap-2 text-amber-700 dark:text-amber-300 cursor-pointer"
                                >
                                  <Undo2 className="w-3.5 h-3.5" />
                                  <span>إلغاء الاعتماد</span>
                                </button>
                              )}
                              {apprStatus !== 'blocked' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuClientId(null);
                                    setApprovalModal({ targets: [cli], action: 'blocked' });
                                  }}
                                  className="w-full px-3.5 py-2 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-2 text-rose-700 dark:text-rose-300 cursor-pointer"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>حظر العميل</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuClientId(null);
                                  void handleToggleArchiveClient(cli);
                                }}
                                className="w-full px-3.5 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 text-slate-600 dark:text-slate-300 cursor-pointer"
                              >
                                <Archive className="w-3.5 h-3.5" />
                                <span>{cli.archived ? 'استعادة من الأرشيف' : 'أرشفة'}</span>
                              </button>
                              {onDeleteClientRecord && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuClientId(null);
                                    setDeleteClientTarget(cli);
                                  }}
                                  className="w-full px-3.5 py-2 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-2 text-rose-600 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>حذف العميل</span>
                                </button>
                              )}
                              </div>
                            </>,
                            document.body
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {contractTarget && (
        <ClientContractModal
          client={contractTarget}
          contractDoc={resolvedContractDoc}
          plans={plans}
          siteConfig={resolvedSiteConfig}
          onClose={() => setContractTarget(null)}
          onNotify={onNotify}
        />
      )}

      {detailsTarget &&
        lifecycleData &&
        onUpdateLifecycleData &&
        ownerVault &&
        storeState &&
        platformControl &&
        onExecuteTenantReset &&
        onRestoreTenantBackup &&
        onAppendAudit && (
          <OwnerClientDetailsDrawer
            client={detailsTarget}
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
            onClose={() => setDetailsTarget(null)}
            initialTab={detailsInitialTab}
          />
        )}

      {profileTarget &&
        lifecycleData &&
        onUpdateLifecycleData &&
        ownerVault &&
        storeState &&
        platformControl &&
        onExecuteTenantReset &&
        onRestoreTenantBackup &&
        onAppendAudit && (
          <OwnerClientProfileModal
            client={profileTarget}
            allClients={clients}
            lifecycleData={lifecycleData}
            onUpdateLifecycleData={onUpdateLifecycleData}
            ownerVault={ownerVault}
            storeState={storeState}
            platformControl={platformControl}
            businessProfiles={businessProfiles}
            ownerAuditLogs={ownerAuditLogs}
            cloudUsers={cloudUsers}
            tenantSessions={tenantSessions}
            onEnterClient={
              onEnterClient
                ? (cli, mode, initialRole) => {
                    setProfileTarget(null);
                    onEnterClient(cli, mode, initialRole);
                  }
                : undefined
            }
            onExecuteTenantReset={onExecuteTenantReset}
            onRestoreTenantBackup={onRestoreTenantBackup}
            onAppendAudit={onAppendAudit}
            onRequestOwnerReauth={onRequestOwnerReauth}
            onNotify={onNotify}
            onOpenDuration={() => setDurationTarget(profileTarget)}
            onOpenCredentials={() => setCredentialsTarget(profileTarget)}
            onClose={() => setProfileTarget(null)}
          />
        )}

      {client360Target &&
        lifecycleData &&
        onUpdateLifecycleData &&
        ownerVault &&
        storeState &&
        platformControl &&
        onExecuteTenantReset &&
        onRestoreTenantBackup &&
        onAppendAudit && (
          <OwnerClient360View
            client={clients.find((c) => c.id === client360Target.id) || client360Target}
            allClients={clients}
            record={get360(client360Target)}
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
              handleSaveClient360Record(
                clients.find((c) => c.id === client360Target.id) || client360Target,
                next,
                action,
                details,
                notice
              )
            }
            onEnterClient={
              onEnterClient
                ? (cli, mode, initialRole) => {
                    setClient360Target(null);
                    onEnterClient(cli, mode, initialRole);
                  }
                : undefined
            }
            onOpenDuration={() => setDurationTarget(clients.find((c) => c.id === client360Target.id) || client360Target)}
            onOpenCredentials={() => setCredentialsTarget(clients.find((c) => c.id === client360Target.id) || client360Target)}
            onOpenApproval={(action) =>
              setApprovalModal({
                targets: [clients.find((c) => c.id === client360Target.id) || client360Target],
                action,
              })
            }
            onExecuteTenantReset={onExecuteTenantReset}
            onRestoreTenantBackup={onRestoreTenantBackup}
            onAppendAudit={onAppendAudit}
            onRequestOwnerReauth={onRequestOwnerReauth}
            onNotify={onNotify}
            onBack={() => setClient360Target(null)}
          />
        )}

      {durationTarget && (
        <OwnerSubscriptionDurationModal
          client={durationTarget}
          trustedNowMs={trustedNowMs}
          actorName={actorLabel}
          onSaveClient={saveClientWrapper}
          onNotify={onNotify}
          onClose={() => setDurationTarget(null)}
        />
      )}

      {credentialsTarget && lifecycleData && onUpdateLifecycleData && onAppendAudit && (
        <OwnerClientCredentialsModal
          client={credentialsTarget}
          allClients={clients}
          cloudUsers={cloudUsers}
          lifecycleData={lifecycleData}
          actorName={actorLabel}
          onUpdateLifecycleData={onUpdateLifecycleData}
          onSaveClient={saveClientWrapper}
          onAppendAudit={onAppendAudit}
          onRequestOwnerReauth={onRequestOwnerReauth}
          onNotify={onNotify}
          onClose={() => setCredentialsTarget(null)}
        />
      )}

      {approvalModal && (
        <OwnerApprovalModal
          targets={approvalModal.targets}
          action={approvalModal.action}
          brandName={platformControl?.branding.storeName || 'المخزن الشامل'}
          onConfirm={handleApprovalConfirm}
          onClose={() => setApprovalModal(null)}
        />
      )}

      {deleteClientTarget && onDeleteClientRecord && (
        <div
          dir="rtl"
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[108] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !deletingClientBusy && setDeleteClientTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 p-5 shadow-2xl space-y-4 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <h4 className="text-sm font-black text-rose-700 dark:text-rose-300">
              تأكيد حذف العميل نهائياً من Firebase
            </h4>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              هل أنت متأكد من حذف <strong>{deleteClientTarget.storeName}</strong> نهائياً؟ سيتم حذف سجل العميل وملفات المستخدمين ومساحة المتجر من Firebase، وحذف حساب الدخول
              {deleteClientTarget.email ? (
                <>
                  {' '}
                  (<span dir="ltr" className="font-mono font-bold">{deleteClientTarget.email}</span>){' '}
                </>
              ) : (
                ' '
              )}
              من Firebase Authentication لإتاحة إعادة الاشتراك بنفس البريد الإلكتروني مرة أخرى. لا يمكن التراجع عن هذا الإجراء.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={deletingClientBusy}
                onClick={async () => {
                  const target = deleteClientTarget;
                  setDeletingClientBusy(true);
                  try {
                    await onDeleteClientRecord(target);
                    setDeleteClientTarget(null);
                  } finally {
                    setDeletingClientBusy(false);
                  }
                }}
                className="flex-1 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-extrabold cursor-pointer"
              >
                {deletingClientBusy ? 'جاري الحذف...' : 'نعم، حذف العميل نهائياً'}
              </button>
              <button
                type="button"
                disabled={deletingClientBusy}
                onClick={() => setDeleteClientTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-bold cursor-pointer disabled:opacity-50"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Convert Request to Client Modal */}
      {convertTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="تحويل طلب إلى عميل"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleConfirmConvert}
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h4 className="font-extrabold text-base text-slate-900 dark:text-white">
                  تحويل الطلب إلى عميل جديد
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  {convertTarget.storeName} · {convertTarget.contactName} ({convertTarget.requestNumber})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConvertTarget(null)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3 text-xs space-y-1 text-slate-600 dark:text-slate-300">
              <div>
                <span className="font-bold">الباقة المطلوبة:</span> {convertTarget.planName}
              </div>
              <div>
                <span className="font-bold">الهاتف:</span>{' '}
                <span dir="ltr" className="font-mono">{convertTarget.phone}</span> ·{' '}
                <span className="font-bold">المحافظة:</span> {convertTarget.governorate}
              </div>
              <div>
                <span className="font-bold">النشاط:</span> {convertTarget.activity}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  فترة التجربة / المدة (يوم)
                </label>
                <input
                  type="number"
                  min={1}
                  max={3650}
                  value={trialDays}
                  onChange={(e) => setTrialDays(Math.max(1, Number(e.target.value) || 14))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  نوع الترخيص
                </label>
                <select
                  value={licensePlan}
                  onChange={(e) => setLicensePlan(e.target.value as LicensePlan)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                >
                  <option value="trial">تجريبي</option>
                  <option value="monthly">شهري</option>
                  <option value="yearly">سنوي</option>
                  <option value="lifetime">دائم</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  الحد الأقصى للمستخدمين
                </label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={maxUsers}
                  onChange={(e) => setMaxUsers(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  الحد الأقصى للفروع
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={maxBranches}
                  onChange={(e) => setMaxBranches(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  حالة العميل عند الإنشاء
                </label>
                <select
                  value={clientStatus}
                  onChange={(e) => setClientStatus(e.target.value as SaaSClientStatus)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                >
                  <option value="trial">تجربة مفعلة</option>
                  <option value="active">مشترك نشط</option>
                </select>
              </div>
              {businessProfiles.length > 0 && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    ملف النشاط (Business Profile)
                  </label>
                  <select
                    value={selectedProfileId}
                    onChange={(e) => setSelectedProfileId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                  >
                    {businessProfiles.map((bp) => (
                      <option key={bp.id} value={bp.id}>
                        {bp.shortName}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {convertTarget.email && (
              <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-emerald-900 dark:text-emerald-200 inline-flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5" />
                    إنشاء حساب الدخول تلقائياً في Firebase (اختياري)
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
                    placeholder="6 أحرف على الأقل — تُسجَّل مباشرة في Firebase Auth"
                    className="w-full rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-800 px-3 py-2 pl-9 text-sm font-mono text-right"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConvertPassword((p) => !p)}
                    aria-label={showConvertPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700 cursor-pointer"
                  >
                    {showConvertPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-emerald-800/85 dark:text-emerald-300/85">
                  سيتم إضافة <span dir="ltr" className="font-mono font-bold">{convertTarget.email}</span> وكلمة المرور تلقائياً في Firebase Authentication دون تسجيل خروجك.
                </p>
              </div>
            )}

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 cursor-pointer">
              <input
                type="checkbox"
                checked={startEmpty}
                onChange={(e) => setStartEmpty(e.target.checked)}
                className="mt-0.5 rounded border-amber-400 text-amber-600 focus:ring-amber-500"
              />
              <div>
                <div className="text-xs font-extrabold text-amber-900 dark:text-amber-200">
                  إنشاء نسخة فارغة من الأساس (بدون بيانات تجريبية)
                </div>
                <div className="text-[11px] text-amber-800/80 dark:text-amber-300/80">
                  تبدأ قاعدة البيانات خالية من الأصناف والفواتير مع تفعيل معالج الأرصدة الافتتاحية في أول دخول للعميل.
                </div>
              </div>
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConvertTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-600 text-sm font-semibold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={converting}
                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
              >
                {converting ? 'جاري التحويل...' : 'تأكيد التحويل إلى عميل'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="تأكيد حذف الطلب"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-6 shadow-2xl space-y-4">
            <h4 className="font-extrabold text-base text-slate-900 dark:text-white">
              تأكيد حذف طلب الاشتراك
            </h4>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-6">
              هل أنت متأكد من حذف طلب <strong>{deleteTarget.storeName}</strong> ({deleteTarget.requestNumber})؟ لا يمكن التراجع عن هذا الإجراء.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-600 text-sm font-semibold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onDeleteRequest(deleteTarget.id);
                  setDeleteTarget(null);
                  onNotify('تم حذف الطلب.', 'info');
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold cursor-pointer"
              >
                حذف نهائي
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Direct Add Client Modal (Phase 25) */}
      {showAddClientModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="إضافة عميل جديد"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleConfirmAddDirectClient}
            className="w-full max-w-xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h4 className="font-extrabold text-base text-slate-900 dark:text-white">
                  إضافة عميل جديد مباشرة
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  بعد الإنشاء ستُفتح لوحة إدارة العميل لتجهيز حساب الدخول والشاشات والأكواد.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddClientModal(false)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">اسم المحل / الشركة *</label>
                <input
                  required
                  type="text"
                  value={newStoreName}
                  onChange={(e) => setNewStoreName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">اسم المسؤول *</label>
                <input
                  required
                  type="text"
                  value={newContactName}
                  onChange={(e) => setNewContactName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">رقم الهاتف / واتساب</label>
                <input
                  type="text"
                  dir="ltr"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="010..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm font-mono text-right"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">البريد الإلكتروني للعميل</label>
                <input
                  type="email"
                  dir="ltr"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="client@example.com"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm font-mono text-right"
                />
              </div>
              <div className="sm:col-span-2 p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-extrabold text-emerald-900 dark:text-emerald-200 inline-flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5" />
                    كلمة مرور الدخول (تُضاف تلقائياً في Firebase Auth)
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setNewPassword(generateStrongTempPassword(10));
                      setShowNewPassword(true);
                    }}
                    className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
                  >
                    توليد كلمة مرور
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    dir="ltr"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="اختياري — 6 أحرف على الأقل لإنشاء حساب الدخول فوراً"
                    className="w-full rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-800 px-3 py-2 pl-9 text-sm font-mono text-right"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((p) => !p)}
                    aria-label={showNewPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700 cursor-pointer"
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-emerald-800/85 dark:text-emerald-300/85">
                  عند إدخال البريد الإلكتروني وكلمة المرور سيتم إنشاء حساب العميل تلقائياً في Firebase Authentication وتهيئة متجره دون تسجيل خروجك.
                </p>
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">المحافظة</label>
                <input
                  type="text"
                  value={newGovernorate}
                  onChange={(e) => setNewGovernorate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">النشاط التجاري</label>
                <input
                  type="text"
                  value={newActivity}
                  onChange={(e) => setNewActivity(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">نوع الترخيص</label>
                <select
                  value={newPlan}
                  onChange={(e) => setNewPlan(e.target.value as LicensePlan)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                >
                  <option value="trial">تجريبي</option>
                  <option value="monthly">شهري</option>
                  <option value="yearly">سنوي</option>
                  <option value="lifetime">دائم</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">المدة (يوم)</label>
                <input
                  type="number"
                  min={1}
                  max={3650}
                  value={newTrialDays}
                  onChange={(e) => setNewTrialDays(Math.max(1, Number(e.target.value) || 14))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">أقصى مستخدمين</label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={newMaxUsers}
                  onChange={(e) => setNewMaxUsers(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">أقصى فروع</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={newMaxBranches}
                  onChange={(e) => setNewMaxBranches(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">حالة الاشتراك</label>
                <select
                  value={newClientStatus}
                  onChange={(e) => setNewClientStatus(e.target.value as SaaSClientStatus)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                >
                  <option value="trial">تجربة مفعلة</option>
                  <option value="active">مشترك نشط</option>
                </select>
              </div>
              {businessProfiles.length > 0 && (
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">ملف النشاط</label>
                  <select
                    value={newProfileId}
                    onChange={(e) => setNewProfileId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                  >
                    {businessProfiles.map((bp) => (
                      <option key={bp.id} value={bp.id}>
                        {bp.shortName}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 cursor-pointer">
              <input
                type="checkbox"
                checked={newStartEmpty}
                onChange={(e) => setNewStartEmpty(e.target.checked)}
                className="mt-0.5 rounded border-amber-400 text-amber-600 focus:ring-amber-500"
              />
              <div>
                <div className="text-xs font-extrabold text-amber-900 dark:text-amber-200">
                  إنشاء نسخة فارغة من الأساس
                </div>
                <div className="text-[11px] text-amber-800/80 dark:text-amber-300/80">
                  تبدأ قاعدة البيانات خالية من البيانات التجريبية وتظهر شاشة الأرصدة الافتتاحية في أول دخول.
                </div>
              </div>
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddClientModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-600 text-sm font-semibold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={addingClient}
                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
              >
                {addingClient ? 'جاري الإنشاء...' : 'إنشاء العميل وفتح لوحة الإعداد'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
