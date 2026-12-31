import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BellRing,
  Briefcase,
  CheckCircle2,
  Copy,
  Crown,
  Database,
  Download,
  FileJson,
  HardDriveDownload,
  History,
  Globe,
  Inbox,
  KeyRound,
  Languages,
  Laptop,
  Layers,
  LayoutDashboard,
  Lock,
  LogIn,
  LogOut,
  Megaphone,
  Moon,
  Palette,
  Power,
  RefreshCw,
  RotateCcw,
  Save,
  Scale,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  ArrowDown,
  ArrowUp,
  Plus,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  Wrench,
} from 'lucide-react';
import { isOwnerEmail } from '../config/ownerConfig';
import { INITIAL_STORE_STATE } from '../data/seedData';
import { SystemErrorLogEntry } from '../services/platformSync';
import { BusinessProfile, BusinessProfileId } from '../types/businessProfile';
import {
  LegalAcceptanceRecord,
  LegalDocumentRecord,
  LegalDocumentsMap,
} from '../types/legal';
import {
  MarketingPlanItem,
  MarketingSiteConfig,
  SaaSClientRecord,
  SaaSClientStatus,
  SubscriptionRequestRecord,
} from '../types/marketing';
import {
  TenantLifecycleData,
  TenantPreserveOptions,
  TenantResetBackupRecord,
} from '../types/phase25';
import {
  ActivationCodeRecord,
  AnnouncementConfig,
  BrandingConfig,
  DeviceProtectionConfig,
  EvaluatedLicenseStatus,
  LicensePlan,
  LockedAdminControls,
  OwnerAuditEntry,
  OwnerSessionRecord,
  OwnerVaultState,
  PlatformControlState,
  PlatformModuleId,
  PostExpiryMode,
  SecurityAlertRecord,
  SecurityPolicyConfig,
  ServerClockState,
} from '../types/platform';
import {
  CloudUser,
  PrimaryAccentColor,
  RolePermissionsMap,
  StoreState,
  UserRole,
} from '../types/store';
import { formatDateTimeArabic, formatNumber } from '../utils/formatters';
import { detectDeviceSummary, evaluatePasswordStrength } from '../utils/ownerSecurity';
import {
  addDaysIsoDate,
  buildPlatformExportBundle,
  DEFAULT_ALERT_DAYS,
  DEFAULT_BRANDING_CONFIG,
  DEFAULT_DEVICE_PROTECTION_CONFIG,
  DEFAULT_LICENSE_WARNING_MESSAGE,
  DEFAULT_URGENT_DAYS,
  extendLicenseByMonths,
  formatSubscriptionWarningMessage,
  getOrCreateCurrentDeviceId,
  issueDeviceActivationCodeInConfig,
  parsePlatformImportBundle,
  PLAN_LABELS_AR,
  PLATFORM_MODULE_CATALOG,
  registerOrTouchDeviceInConfig,
} from '../utils/platformControl';
import {
  BUSINESS_ACTIVITY_PRESETS,
  BUSINESS_SECTOR_ICON_OPTIONS,
  BusinessActivityId,
  BusinessSectorIconId,
  DEFAULT_BUSINESS_SECTORS,
  DEFAULT_LOGIN_CARD_SUBTITLE,
  DEFAULT_LOGIN_CARD_TITLE,
  DEFAULT_SECTORS_MORE_TEXT,
  DEFAULT_SECTORS_TITLE,
  getBusinessActivityPreset,
  normalizeBusinessSectors,
} from '../utils/loginAndSectors';
import { ConfirmModal } from './ConfirmModal';
import { deleteUserAndAuthAccount } from '../services/userPasswordService';
import {
  isPlatformBrandPollutedByClient,
  PLATFORM_DEFAULT_BRAND_NAME,
} from '../utils/phase33OwnerHelpers';
import { clearLoginLockoutState } from '../utils/loginAndSectors';
import { OwnerActivitiesTab } from './OwnerActivitiesTab';
import { OwnerLegalTab } from './OwnerLegalTab';
import { OwnerOrdersTab } from './OwnerOrdersTab';
import { OwnerCredentialsCard } from './OwnerCredentialsCard';
import { OwnerRequestAlertSettingsCard } from './OwnerRequestAlertSettingsCard';
import { QuickTrialClientModal } from './QuickTrialClientModal';
import { OwnerUserPasswordModal } from './OwnerUserPasswordModal';
import { OwnerSiteCmsTab } from './OwnerSiteCmsTab';
import { SectorIcon } from './SectorIcon';
import { StoreLogo } from './StoreLogo';
import {
  DEFAULT_OWNER_REQUEST_ALERT_PREFS,
  OwnerRequestAlertPrefs,
} from '../utils/ownerRequestAlerts';

import { useI18n } from '../i18n';

const OwnerReportsTab = React.lazy(() =>
  import('./OwnerReportsTab').then((m) => ({ default: m.OwnerReportsTab }))
);
const OwnerDashboardView = React.lazy(() =>
  import('./OwnerDashboardView').then((m) => ({ default: m.OwnerDashboardView }))
);
const OwnerUnifiedClientsTab = React.lazy(() =>
  import('./OwnerUnifiedClientsTab').then((m) => ({ default: m.OwnerUnifiedClientsTab }))
);
const OwnerI18nAuditTab = React.lazy(() =>
  import('./OwnerI18nAuditTab').then((m) => ({ default: m.OwnerI18nAuditTab }))
);

export type OwnerTabId =
  | 'clients'
  | 'dashboard'
  | 'overview'
  | 'reports'
  | 'orders'
  | 'converted_clients'
  | 'site'
  | 'legal'
  | 'activities'
  | 'branding'
  | 'subscription'
  | 'permissions'
  | 'devices'
  | 'users'
  | 'security'
  | 'announcements'
  | 'i18n'
  | 'audit';

interface OwnerPanelViewProps {
  isOwnerSuperAdmin: boolean;
  standaloneMode?: boolean;
  darkMode?: boolean;
  currentDeviceId?: string;
  onToggleDarkMode?: () => void;
  onEnterApp?: () => void;
  onLogout?: () => void;
  platformControl: PlatformControlState;
  ownerVault: OwnerVaultState;
  ownerAuditLogs: OwnerAuditEntry[];
  licenseStatus: EvaluatedLicenseStatus;
  clockState: ServerClockState;
  trustedNowMs: number;
  storeState: StoreState;
  cloudUsers: CloudUser[];
  errorLogs: SystemErrorLogEntry[];
  onSavePlatformControl: (
    next: PlatformControlState,
    auditAction: string,
    auditTarget: string,
    auditDetails: string
  ) => Promise<void>;
  ownerUsername?: string;
  ownerHasPasswordProvider?: boolean;
  onChangeOwnerUsername?: (newUsername: string) => Promise<{ ok: boolean; errorMessage?: string }>;
  onChangeOwnerPassword: (payload: {
    currentPassword: string;
    newUsername?: string;
    newPassword?: string;
    confirmPassword?: string;
  }) => Promise<{ ok: boolean; errorMessage?: string }>;
  onGenerateActivationCode: (payload: {
    durationDays: number;
    plan: Exclude<LicensePlan, 'lifetime'>;
    expiresAt?: string;
  }) => Promise<{ plainCode: string; record: ActivationCodeRecord }>;
  onUpdateRolePermissions: (next: RolePermissionsMap) => void;
  onUpdateUser: (
    uid: string,
    updates: {
      fullName: string;
      role: CloudUser['role'];
      active: boolean;
    }
  ) => void;
  onExportFullBackup: () => void;
  onImportFullBackup: (file: File) => void;
  onClearDemoData: () => void;
  onClearErrorLogs: () => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
  subscriptionRequests?: SubscriptionRequestRecord[];
  platformClients?: SaaSClientRecord[];
  onEnterClient?: (
    client: SaaSClientRecord,
    mode: 'preview' | 'setup',
    initialRole?: UserRole
  ) => void;
  marketingSiteConfig?: MarketingSiteConfig;
  onUpdateSubscriptionRequest?: (
    requestId: string,
    updates: Partial<Pick<SubscriptionRequestRecord, 'status' | 'ownerNotes' | 'convertedClientId'>>
  ) => Promise<void>;
  onDeleteSubscriptionRequest?: (requestId: string) => Promise<void>;
  onConvertRequestToClient?: (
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
  onSaveMarketingSiteConfig?: (next: MarketingSiteConfig) => Promise<MarketingSiteConfig>;
  onOpenPublicSite?: () => void;
  legalDocuments?: LegalDocumentsMap;
  legalAcceptances?: LegalAcceptanceRecord[];
  onSaveLegalDocument?: (next: LegalDocumentRecord) => Promise<void>;
  businessProfiles?: BusinessProfile[];
  activeTenantProfileId?: BusinessProfileId;
  onSaveBusinessProfiles?: (next: BusinessProfile[]) => Promise<void>;
  onSelectTenantProfile?: (profileId: BusinessProfileId) => void;
  onUpdateClientProfile?: (client: SaaSClientRecord, businessProfileId: string) => Promise<void>;
  lifecycleData?: TenantLifecycleData;
  onUpdateLifecycleData?: (next: TenantLifecycleData) => void;
  onExecuteTenantReset?: (params: {
    client: SaaSClientRecord;
    preserveOptions: TenantPreserveOptions;
  }) => Promise<void>;
  onRestoreTenantBackup?: (
    client: SaaSClientRecord,
    backup: TenantResetBackupRecord
  ) => Promise<void>;
  onAppendOwnerAudit?: (action: string, target: string, details: string) => Promise<void>;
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
  onQuickTrialClientCreated?: (client: SaaSClientRecord) => void;
  ownerSessions?: OwnerSessionRecord[];
  securityAlerts?: SecurityAlertRecord[];
  currentOwnerSessionId?: string;
  onTerminateOwnerSession?: (sessionId: string) => Promise<void>;
  onTerminateAllOwnerSessions?: () => Promise<void>;
  onAcknowledgeSecurityAlert?: (alertId: string) => Promise<void>;
  onRequestOwnerReauth?: (
    actionTitle: string,
    actionDescription: string,
    onConfirmed: () => Promise<void> | void
  ) => void;
  onSaveClientRecord?: (
    updatedClient: SaaSClientRecord,
    auditAction: string,
    auditDetails: string
  ) => Promise<void>;
  onDeleteClientRecord?: (client: SaaSClientRecord) => Promise<void>;
  requestAlertPrefs?: OwnerRequestAlertPrefs;
  onChangeRequestAlertPrefs?: (next: OwnerRequestAlertPrefs) => void;
  onTestRequestAlert?: () => void;
  requestNavCommand?: {
    tab: OwnerTabId;
    requestId?: string | null;
    nonce: number;
  } | null;
  onClearRequestNavCommand?: () => void;
}

const ACCENT_PRESETS: { id: PrimaryAccentColor; label: string; color: string }[] = [
  { id: 'blue', label: 'الأزرق الكلاسيكي', color: '#2563EB' },
  { id: 'emerald', label: 'الأخضر الزمردي', color: '#059669' },
  { id: 'indigo', label: 'النيلي الملكي', color: '#4F46E5' },
  { id: 'teal', label: 'التركوازي', color: '#0D9488' },
  { id: 'amber', label: 'الكهرماني الذهبي', color: '#D97706' },
  { id: 'rose', label: 'القرمزي الحديث', color: '#E11D48' },
];

const LOGO_PLACEMENTS: {
  key: keyof BrandingConfig['showLogoIn'];
  label: string;
  hint: string;
}[] = [
  { key: 'login', label: 'شاشة تسجيل الدخول', hint: 'يظهر في بطاقة الترحيب بالدخول' },
  { key: 'header', label: 'الشريط العلوي للتطبيق', hint: 'يظهر بجوار اسم المتجر في كل الشاشات' },
  { key: 'invoice', label: 'الفواتير المطبوعة', hint: 'يظهر في رأس الفواتير A4 والحرارية' },
  { key: 'reports', label: 'التقارير والكشوفات', hint: 'يظهر في رأس التقارير والتقارير الشهرية' },
  { key: 'pwaIcon', label: 'أيقونة التطبيق (PWA)', hint: 'يحدث أيقونة التثبيت على الهاتف والكمبيوتر' },
  { key: 'favicon', label: 'أيقونة المتصفح (Favicon)', hint: 'يحدث أيقونة تبويب المتصفح فوراً' },
];

async function resizeImageDataUrl(
  file: File,
  maxDimension: number,
  maxBytes = 140000
): Promise<string> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('تعذر قراءة الملف'));
    reader.readAsDataURL(file);
  });

  if (file.type === 'image/svg+xml' && rawUrl.length <= maxBytes) {
    return rawUrl;
  }

  return await new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDimension / Math.max(img.width, img.height, 1));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawUrl.slice(0, maxBytes));
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      const mime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
      let result = canvas.toDataURL(mime, 0.85);
      if (result.length > maxBytes) {
        result = canvas.toDataURL('image/jpeg', 0.72);
      }
      resolve(result);
    };
    img.onerror = () => resolve(rawUrl.slice(0, maxBytes));
    img.src = rawUrl;
  });
}

export const OwnerPanelView: React.FC<OwnerPanelViewProps> = ({
  isOwnerSuperAdmin,
  standaloneMode = true,
  darkMode = false,
  currentDeviceId: currentDeviceIdProp,
  onToggleDarkMode,
  onEnterApp,
  onLogout,
  platformControl,
  ownerVault,
  ownerAuditLogs,
  licenseStatus,
  clockState,
  trustedNowMs,
  storeState,
  cloudUsers,
  errorLogs,
  onSavePlatformControl,
  onChangeOwnerPassword,
  ownerUsername,
  ownerHasPasswordProvider = true,
  onChangeOwnerUsername,
  onGenerateActivationCode,
  onUpdateRolePermissions,
  onUpdateUser,
  onExportFullBackup,
  onImportFullBackup,
  onClearDemoData,
  onClearErrorLogs,
  onNotify,
  subscriptionRequests = [],
  platformClients = [],
  onEnterClient,
  marketingSiteConfig,
  onUpdateSubscriptionRequest,
  onDeleteSubscriptionRequest,
  onConvertRequestToClient,
  onSaveMarketingSiteConfig,
  onOpenPublicSite,
  legalDocuments,
  legalAcceptances = [],
  onSaveLegalDocument,
  businessProfiles = [],
  activeTenantProfileId = 'building',
  onSaveBusinessProfiles,
  onSelectTenantProfile,
  onUpdateClientProfile,
  lifecycleData,
  onUpdateLifecycleData,
  onExecuteTenantReset,
  onRestoreTenantBackup,
  onAppendOwnerAudit,
  onAddDirectClient,
  onQuickTrialClientCreated,
  ownerSessions = [],
  securityAlerts = [],
  currentOwnerSessionId,
  onTerminateOwnerSession,
  onTerminateAllOwnerSessions,
  onAcknowledgeSecurityAlert,
  onRequestOwnerReauth,
  onSaveClientRecord,
  onDeleteClientRecord,
  requestAlertPrefs,
  onChangeRequestAlertPrefs,
  onTestRequestAlert,
  requestNavCommand,
  onClearRequestNavCommand,
}) => {
  const { t: tUi, dir } = useI18n();
  const [activeTab, setActiveTab] = useState<OwnerTabId>('dashboard');
  const contentScrollRef = useRef<HTMLDivElement>(null);
  const [deleteUserTarget, setDeleteUserTarget] = useState<CloudUser | null>(null);
  const [deletingUserBusy, setDeletingUserBusy] = useState(false);
  const [focusedRequestId, setFocusedRequestId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [quickTrialOpen, setQuickTrialOpen] = useState(false);

  useEffect(() => {
    if (!requestNavCommand) return;
    setActiveTab(requestNavCommand.tab);
    if (requestNavCommand.requestId) {
      setFocusedRequestId(requestNavCommand.requestId);
    }
  }, [requestNavCommand]);
  const [userPasswordModal, setUserPasswordModal] = useState<{
    open: boolean;
    mode: 'create' | 'password';
    targetUser: CloudUser | null;
  }>({ open: false, mode: 'create', targetUser: null });

  // Branding state
  const [brandingDraft, setBrandingDraft] = useState<BrandingConfig>(
    platformControl.branding
  );

  // License state
  const [licenseDraft, setLicenseDraft] = useState(platformControl.license);
  const [alertDaysText, setAlertDaysText] = useState(
    (platformControl.license.alertDays || DEFAULT_ALERT_DAYS).join(', ')
  );
  const [codeDurationDays, setCodeDurationDays] = useState(30);
  const [codePlan, setCodePlan] = useState<Exclude<LicensePlan, 'lifetime'>>('monthly');
  const [codeExpiryDate, setCodeExpiryDate] = useState('');
  const [generatedPlainCode, setGeneratedPlainCode] = useState<string | null>(null);
  const [suspendReasonInput, setSuspendReasonInput] = useState(
    platformControl.license.suspendReason || ''
  );

  // Device Protection & Copy Control state
  const currentDeviceId = useMemo(
    () => currentDeviceIdProp || getOrCreateCurrentDeviceId(),
    [currentDeviceIdProp]
  );
  const currentDeviceSummary = useMemo(() => detectDeviceSummary(), []);
  const [deviceDraft, setDeviceDraft] = useState<DeviceProtectionConfig>(
    platformControl.deviceProtection || DEFAULT_DEVICE_PROTECTION_CONFIG
  );
  const [newDeviceLabel, setNewDeviceLabel] = useState('');
  const [deviceCodeLabel, setDeviceCodeLabel] = useState('');
  const [generatedDevicePlainCode, setGeneratedDevicePlainCode] = useState<string | null>(
    null
  );

  // Security Policy & Maintenance & Announcement state
  const [policyDraft, setPolicyDraft] = useState<SecurityPolicyConfig>(
    platformControl.securityPolicy
  );
  const [maintenanceDraft, setMaintenanceDraft] = useState(platformControl.maintenance);
  const [announcementDraft, setAnnouncementDraft] = useState<AnnouncementConfig>(
    platformControl.announcement
  );
  const [lockedDraft, setLockedDraft] = useState<LockedAdminControls>(
    platformControl.lockedAdminControls
  );
  const [selectedRolePerm, setSelectedRolePerm] = useState<UserRole>('admin');
  const [rolePermsDraft, setRolePermsDraft] = useState<RolePermissionsMap>(
    storeState.rolePermissions
  );

  // Owner credentials change form
  const [newOwnerUsername, setNewOwnerUsername] = useState(ownerVault.username);
  const [curPwd, setCurPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confPwd, setConfPwd] = useState('');
  const [credFeedback, setCredFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    setNewOwnerUsername(ownerVault.username);
  }, [ownerVault.username]);

  // Confirmation dialogs
  const [confirmClearDemo, setConfirmClearDemo] = useState(false);
  const [confirmForceLogoutAll, setConfirmForceLogoutAll] = useState(false);
  const [confirmRestoreBranding, setConfirmRestoreBranding] = useState(false);

  const logoInputRef = useRef<HTMLInputElement>(null);
  const bgInputRef = useRef<HTMLInputElement>(null);
  const bundleInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);

  const stats = useMemo(() => {
    const serialized = JSON.stringify(storeState);
    const sizeKb = Math.round((new Blob([serialized]).size / 1024) * 10) / 10;
    const totalDocs =
      storeState.products.length +
      storeState.invoices.length +
      storeState.customers.length +
      storeState.purchaseInvoices.length +
      storeState.treasuryTransactions.length +
      storeState.journalEntries.length;
    const activeUsersCount = cloudUsers.filter(
      (u) => u.active && u.role !== 'pending'
    ).length;
    return {
      sizeKb,
      totalDocs,
      activeUsersCount,
      branchesCount: storeState.branches.length,
    };
  }, [storeState, cloudUsers]);

  const pwdStrength = useMemo(
    () =>
      evaluatePasswordStrength(
        newPwd,
        policyDraft.minPasswordLength,
        policyDraft.requireStrongPassword
      ),
    [newPwd, policyDraft.minPasswordLength, policyDraft.requireStrongPassword]
  );

  // Hard security guard — normal admins or staff can never render Owner Panel
  if (!isOwnerSuperAdmin) {
    return (
      <div className="p-8 bg-rose-50 border border-rose-200 rounded-2xl text-center space-y-2">
        <ShieldAlert className="w-10 h-10 text-rose-600 mx-auto" />
        <h2 className="text-base font-extrabold text-rose-900">
          وصول محظور — هذه الشاشة مخصصة لصاحب التطبيق فقط
        </h2>
      </div>
    );
  }

  const runSave = async (
    nextControl: PlatformControlState,
    action: string,
    target: string,
    details: string
  ) => {
    setBusy(true);
    try {
      await onSavePlatformControl(nextControl, action, target, details);
    } finally {
      setBusy(false);
    }
  };

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await resizeImageDataUrl(file, 360, 140000);
      setBrandingDraft((prev) => ({ ...prev, logoUrl: dataUrl }));
      onNotify('تم تحميل الشعار في المعاينة الحية — اضغط حفظ لتثبيته في التطبيق');
    } catch {
      onNotify('تعذر قراءة ملف الشعار', 'error');
    }
  };

  const handleUploadLoginBg = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await resizeImageDataUrl(file, 1280, 190000);
      setBrandingDraft((prev) => ({ ...prev, loginBackgroundUrl: dataUrl }));
      onNotify('تم تجهيز صورة الخلفية — اضغط حفظ لتطبيقها على شاشة الدخول');
    } catch {
      onNotify('تعذر قراءة صورة الخلفية', 'error');
    }
  };

  const handleSaveBranding = async () => {
    await runSave(
      {
        ...platformControl,
        branding: brandingDraft,
      },
      'branding_updated',
      'الهوية والشعار',
      `تحديث هوية التطبيق (${brandingDraft.storeName}) وأماكن ظهور الشعار`
    );
  };

  const handleRestoreDefaultBranding = async () => {
    const restored: BrandingConfig = {
      ...DEFAULT_BRANDING_CONFIG,
      showLogoIn: { ...DEFAULT_BRANDING_CONFIG.showLogoIn },
      sectors: DEFAULT_BUSINESS_SECTORS.map((s) => ({ ...s })),
    };
    setBrandingDraft(restored);
    setConfirmRestoreBranding(false);
    await runSave(
      {
        ...platformControl,
        branding: restored,
      },
      'branding_restored',
      'الهوية والشعار',
      'استعادة الهوية والشعار الافتراضي للتطبيق'
    );
  };

  const handleQuickExtendMonths = async (months: number) => {
    const extended = extendLicenseByMonths(
      licenseDraft,
      months,
      'صاحب التطبيق (owner)',
      trustedNowMs,
      `تمديد سريع من لوحة المالك (${months} شهر)`
    );
    setLicenseDraft(extended);
    await runSave(
      {
        ...platformControl,
        license: extended,
      },
      'license_extended',
      'الاشتراك والترخيص',
      `تمديد الاشتراك لمدة ${months} شهر حتى ${extended.endDate}`
    );
  };

  const handleSaveManualLicense = async () => {
    const previousEnd = platformControl.license.endDate;
    const parsedAlertDays = alertDaysText
      .split(/[,،\s]+/)
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0)
      .sort((a, b) => b - a);
    const normalizedLicense = {
      ...licenseDraft,
      alertDays:
        parsedAlertDays.length > 0 ? parsedAlertDays : [...DEFAULT_ALERT_DAYS],
      urgentDays: Math.max(1, Number(licenseDraft.urgentDays || DEFAULT_URGENT_DAYS)),
      customWarningMessage:
        (licenseDraft.customWarningMessage || '').trim() ||
        DEFAULT_LICENSE_WARNING_MESSAGE,
      expiredActionMode: (licenseDraft.expiredActionMode === 'read_only'
        ? 'read_only'
        : 'full_lock') as PostExpiryMode,
    };
    const nextLicense = {
      ...normalizedLicense,
      renewalsHistory:
        normalizedLicense.endDate !== previousEnd ||
        normalizedLicense.plan !== platformControl.license.plan
          ? [
              {
                id: `ren-${trustedNowMs}`,
                date: new Date(trustedNowMs).toISOString(),
                actor: 'صاحب التطبيق (owner)',
                action: 'manual_date' as const,
                plan: normalizedLicense.plan,
                previousEndDate: previousEnd,
                newEndDate: normalizedLicense.endDate,
                note: 'تحديث بيانات الترخيص وتاريخ الانتهاء يدوياً',
              },
              ...normalizedLicense.renewalsHistory,
            ].slice(0, 100)
          : normalizedLicense.renewalsHistory,
    };
    setLicenseDraft(nextLicense);
    await runSave(
      {
        ...platformControl,
        license: nextLicense,
      },
      'license_updated',
      'الاشتراك والترخيص',
      `تحديث الترخيص (${PLAN_LABELS_AR[nextLicense.plan]}) — الانتهاء: ${nextLicense.endDate}`
    );
  };

  // Device Protection Handlers
  const handleSaveDevicePolicy = async () => {
    await runSave(
      {
        ...platformControl,
        deviceProtection: deviceDraft,
      },
      'device_protection_updated',
      'الأجهزة وحماية النسخ',
      `حصر الأجهزة: ${deviceDraft.restrictToAuthorizedDevices ? 'نعم' : 'لا'} · ربط النسخة: ${deviceDraft.bindCopyToDevice ? 'نعم' : 'لا'} · الحد الأقصى: ${deviceDraft.maxDevices}`
    );
  };

  const handleAuthorizeCurrentDevice = async (bindPrimary = false) => {
    const nowIso = new Date(trustedNowMs).toISOString();
    const updated = registerOrTouchDeviceInConfig(deviceDraft, {
      deviceId: currentDeviceId,
      label: newDeviceLabel.trim() || `جهاز (${currentDeviceSummary})`,
      osBrowser: currentDeviceSummary,
      addedBy: 'صاحب التطبيق (owner)',
      nowIso,
      bindAsPrimary: bindPrimary,
    });
    const nextDevConfig: DeviceProtectionConfig = bindPrimary
      ? { ...updated, bindCopyToDevice: true, boundDeviceId: currentDeviceId }
      : updated;
    setDeviceDraft(nextDevConfig);
    setNewDeviceLabel('');
    await runSave(
      {
        ...platformControl,
        deviceProtection: nextDevConfig,
      },
      bindPrimary ? 'device_bound_primary' : 'device_authorized',
      'الأجهزة وحماية النسخ',
      bindPrimary
        ? `ربط النسخة بالجهاز الحالي (${currentDeviceId})`
        : `تصريح للجهاز الحالي (${currentDeviceId})`
    );
  };

  const handleToggleDeviceStatus = async (deviceId: string) => {
    const nextDevices = deviceDraft.authorizedDevices.map((d) =>
      d.id === deviceId
        ? {
            ...d,
            status: (d.status === 'active' ? 'suspended' : 'active') as
              | 'active'
              | 'suspended',
          }
        : d
    );
    const nextConfig: DeviceProtectionConfig = {
      ...deviceDraft,
      authorizedDevices: nextDevices,
    };
    setDeviceDraft(nextConfig);
    await runSave(
      {
        ...platformControl,
        deviceProtection: nextConfig,
      },
      'device_status_changed',
      'الأجهزة وحماية النسخ',
      `تبديل حالة الجهاز (${deviceId})`
    );
  };

  const handleRemoveDevice = async (deviceId: string) => {
    const nextConfig: DeviceProtectionConfig = {
      ...deviceDraft,
      boundDeviceId:
        deviceDraft.boundDeviceId === deviceId ? '' : deviceDraft.boundDeviceId,
      authorizedDevices: deviceDraft.authorizedDevices.filter((d) => d.id !== deviceId),
    };
    setDeviceDraft(nextConfig);
    await runSave(
      {
        ...platformControl,
        deviceProtection: nextConfig,
      },
      'device_removed',
      'الأجهزة وحماية النسخ',
      `إزالة الجهاز المصرح به (${deviceId})`
    );
  };

  const handleIssueDeviceCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await issueDeviceActivationCodeInConfig(deviceDraft, {
      label: deviceCodeLabel.trim() || 'جهاز جديد',
      nowIso: new Date(trustedNowMs).toISOString(),
    });
    setDeviceDraft(res.nextConfig);
    setGeneratedDevicePlainCode(res.plainCode);
    setDeviceCodeLabel('');
    await runSave(
      {
        ...platformControl,
        deviceProtection: res.nextConfig,
      },
      'device_code_issued',
      'أكواد تفعيل الأجهزة',
      `إصدار كود تفعيل جهاز (${res.record.codePreview})`
    );
  };

  const handleToggleSuspend = async (suspend: boolean) => {
    const run = async () => {
      const reason =
        suspendReasonInput.trim() ||
        'تم إيقاف الترخيص مؤقتاً — يرجى التواصل للتجديد.';
      const record = {
        id: `ren-${trustedNowMs}`,
        date: new Date(trustedNowMs).toISOString(),
        actor: 'إدارة المنصة',
        action: suspend ? ('suspend' as const) : ('reactivate' as const),
        plan: licenseDraft.plan,
        previousEndDate: licenseDraft.endDate,
        newEndDate: licenseDraft.endDate,
        note: suspend ? `إيقاف فوري: ${reason}` : 'إعادة تفعيل الترخيص',
      };
      const nextLicense = {
        ...licenseDraft,
        suspended: suspend,
        suspendReason: suspend ? reason : '',
        renewalsHistory: [record, ...licenseDraft.renewalsHistory].slice(0, 100),
      };
      setLicenseDraft(nextLicense);
      await runSave(
        {
          ...platformControl,
          license: nextLicense,
        },
        suspend ? 'license_suspended' : 'license_reactivated',
        'الاشتراك والترخيص',
        suspend ? `إيقاف فوري للترخيص: ${reason}` : 'إعادة تفعيل الترخيص للعميل'
      );
    };
    if (suspend && onRequestOwnerReauth) {
      onRequestOwnerReauth(
        'إيقاف الترخيص فوراً',
        'سيتم إيقاف صلاحية الدخول فوراً. يرجى تأكيد هويتك للمتابعة.',
        run
      );
      return;
    }
    await run();
  };

  const handleIssueCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const run = async () => {
      setBusy(true);
      try {
        const res = await onGenerateActivationCode({
          durationDays: codeDurationDays,
          plan: codePlan,
          expiresAt: codeExpiryDate || undefined,
        });
        setGeneratedPlainCode(res.plainCode);
      } finally {
        setBusy(false);
      }
    };
    if (onRequestOwnerReauth) {
      onRequestOwnerReauth(
        'توليد كود تفعيل / تجديد',
        `إصدار كود لمدة ${codeDurationDays} يوم (${PLAN_LABELS_AR[codePlan]}).`,
        run
      );
      return;
    }
    await run();
  };

  const handleToggleModule = async (moduleId: PlatformModuleId) => {
    const current = platformControl.disabledModules;
    const isDisabled = current.includes(moduleId);
    const nextDisabled = isDisabled
      ? current.filter((m) => m !== moduleId)
      : [...current, moduleId];
    const modMeta = PLATFORM_MODULE_CATALOG.find((m) => m.id === moduleId);
    await runSave(
      {
        ...platformControl,
        disabledModules: nextDisabled,
      },
      isDisabled ? 'module_enabled' : 'module_disabled',
      modMeta?.label || moduleId,
      isDisabled ? 'تشغيل الوحدة في المتجر' : 'إيقاف الوحدة وإخفاء صفحاتها'
    );
  };

  const handleSaveLocks = async () => {
    await runSave(
      {
        ...platformControl,
        lockedAdminControls: lockedDraft,
      },
      'admin_locks_updated',
      'أقفال المدير العادي',
      'تحديث صلاحيات التعديل المقفولة عن المدير العادي'
    );
  };

  const handleToggleMaintenance = async () => {
    const nextMaint = {
      ...maintenanceDraft,
      enabled: !maintenanceDraft.enabled,
    };
    setMaintenanceDraft(nextMaint);
    await runSave(
      {
        ...platformControl,
        maintenance: nextMaint,
      },
      nextMaint.enabled ? 'maintenance_enabled' : 'maintenance_disabled',
      'وضع الصيانة',
      nextMaint.enabled
        ? `تفعيل وضع الصيانة: ${nextMaint.message}`
        : 'إنهاء وضع الصيانة وإتاحة التطبيق للجميع'
    );
  };

  const handleToggleUserDisable = async (u: CloudUser) => {
    if (isOwnerEmail(u.email)) {
      onNotify?.('لا يمكن تعطيل حساب المالك الرئيسي للنظام.', 'info');
      return;
    }
    const currentlyDisabled =
      Boolean(platformControl.userOverrides[u.uid]?.disabledByOwner) || !u.active;
    const nextDisabled = !currentlyDisabled;
    const nextActive = !nextDisabled;
    const nextRole: CloudUser['role'] =
      nextActive && u.role === 'pending' ? 'admin' : u.role;
    const nextOverrides = {
      ...platformControl.userOverrides,
      [u.uid]: {
        ...(platformControl.userOverrides[u.uid] || { uid: u.uid }),
        uid: u.uid,
        disabledByOwner: nextDisabled,
      },
    };
    onUpdateUser(u.uid, {
      fullName: u.fullName,
      role: nextRole,
      active: nextActive,
    });
    await runSave(
      {
        ...platformControl,
        userOverrides: nextOverrides,
      },
      nextDisabled ? 'user_disabled_by_owner' : 'user_enabled_by_owner',
      u.fullName,
      `${nextDisabled ? 'تعطيل' : 'تفعيل'} حساب (${u.email}) من لوحة المالك`
    );
  };

  const handleForceUserPasswordReset = async (u: CloudUser) => {
    const nextOverrides = {
      ...platformControl.userOverrides,
      [u.uid]: {
        ...(platformControl.userOverrides[u.uid] || { uid: u.uid }),
        uid: u.uid,
        forcePasswordReset: true,
        sessionRevokedBefore: new Date(trustedNowMs).toISOString(),
      },
    };
    await runSave(
      {
        ...platformControl,
        userOverrides: nextOverrides,
      },
      'user_password_reset_triggered',
      u.fullName,
      `طلب إعادة تعيين كلمة المرور / إعادة توثيق الجلسة للحساب (${u.email})`
    );
  };

  const handleRevokeUserSession = async (u: CloudUser) => {
    const nextOverrides = {
      ...platformControl.userOverrides,
      [u.uid]: {
        ...(platformControl.userOverrides[u.uid] || { uid: u.uid }),
        uid: u.uid,
        sessionRevokedBefore: new Date(trustedNowMs).toISOString(),
      },
    };
    await runSave(
      {
        ...platformControl,
        userOverrides: nextOverrides,
      },
      'user_session_revoked',
      u.fullName,
      `إنهاء جلسة المستخدم (${u.email}) فوراً`
    );
  };

  const handleConfirmDeleteUser = async () => {
    const target = deleteUserTarget;
    if (!target) return;
    setDeletingUserBusy(true);
    try {
      const res = await deleteUserAndAuthAccount({ uid: target.uid, email: target.email });
      setDeleteUserTarget(null);
      if (!res.ok) {
        onNotify(res.message, 'error');
        return;
      }
      if (platformControl.userOverrides[target.uid]) {
        const nextOverrides = { ...platformControl.userOverrides };
        delete nextOverrides[target.uid];
        await runSave(
          {
            ...platformControl,
            userOverrides: nextOverrides,
          },
          'user_deleted_by_owner',
          target.fullName || target.email,
          res.authDeleted
            ? `حذف المستخدم (${target.email}) نهائياً من Firestore وFirebase Authentication`
            : `حذف المستخدم (${target.email}) من Firestore (بانتظار حذف Auth أو نشر دالة deleteCloudUserAndAuth)`
        );
      } else {
        await onAppendOwnerAudit?.(
          'user_deleted_by_owner',
          target.fullName || target.email,
          res.authDeleted
            ? `حذف المستخدم (${target.email}) نهائياً من Firestore وFirebase Authentication`
            : `حذف المستخدم (${target.email}) من Firestore (بانتظار حذف Auth أو نشر دالة deleteCloudUserAndAuth)`
        );
      }
      onNotify(res.message, res.authDeleted ? 'success' : 'info');
    } finally {
      setDeletingUserBusy(false);
    }
  };

  const handleForceLogoutAllUsers = async () => {
    setConfirmForceLogoutAll(false);
    const nextPolicy: SecurityPolicyConfig = {
      ...policyDraft,
      forceLogoutEpoch: (policyDraft.forceLogoutEpoch || 1) + 1,
    };
    setPolicyDraft(nextPolicy);
    await runSave(
      {
        ...platformControl,
        securityPolicy: nextPolicy,
      },
      'force_logout_all',
      'جلسات المستخدمين',
      `إجبار تسجيل خروج جميع المستخدمين (الدورة #${nextPolicy.forceLogoutEpoch})`
    );
  };

  const handleExportSetupBundle = () => {
    const bundle = buildPlatformExportBundle(platformControl);
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `almakhzan-platform-setup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('تم تصدير حزمة إعدادات الهوية والوحدات والترخيص بنجاح');
  };

  const handleImportSetupBundle = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const parsed = parsePlatformImportBundle(text);
    if (!parsed) {
      onNotify('ملف الحزمة غير صالح أو لا يطابق صيغة منصة المخزن الشامل', 'error');
      return;
    }
    setBrandingDraft(parsed.branding);
    setLockedDraft(parsed.lockedAdminControls);
    setPolicyDraft(parsed.securityPolicy);
    await runSave(
      {
        ...platformControl,
        branding: parsed.branding,
        disabledModules: parsed.disabledModules,
        lockedAdminControls: parsed.lockedAdminControls,
        securityPolicy: parsed.securityPolicy,
        license: {
          ...platformControl.license,
          plan: parsed.licenseTemplate.plan,
          graceDays: parsed.licenseTemplate.graceDays,
          maxUsers: parsed.licenseTemplate.maxUsers,
          maxBranches: parsed.licenseTemplate.maxBranches,
        },
      },
      'platform_bundle_imported',
      'نقل الإعدادات',
      'استيراد حزمة الهوية والوحدات وسياسات الأمان بنقرة واحدة'
    );
  };

  const handleSaveSecurityPolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    await runSave(
      {
        ...platformControl,
        securityPolicy: policyDraft,
      },
      'security_policy_updated',
      'سياسة الأمان العامة',
      `تحديث مهلة الخمول (${policyDraft.idleTimeoutMinutes} د) وحد المحاولات (${policyDraft.maxFailedAttempts})`
    );
  };

  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    await runSave(
      {
        ...platformControl,
        announcement: announcementDraft,
      },
      'announcement_updated',
      'رسالة الإعلان العامة',
      announcementDraft.enabled
        ? `نشر إعلان للمستخدمين من ${announcementDraft.startDate} إلى ${announcementDraft.endDate}`
        : 'إيقاف رسالة الإعلان العامة'
    );
  };

  const handlePasswordChangeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCredFeedback(null);
    setBusy(true);
    try {
      const res = await onChangeOwnerPassword({
        currentPassword: curPwd,
        newUsername: newOwnerUsername.trim(),
        newPassword: newPwd,
        confirmPassword: confPwd,
      });
      if (res.ok) {
        setCurPwd('');
        setNewPwd('');
        setConfPwd('');
        setCredFeedback({
          type: 'success',
          message: 'تم حفظ بيانات دخول المالك الجديدة وإنهاء كافة الجلسات الأخرى بنجاح.',
        });
      } else {
        setCredFeedback({
          type: 'error',
          message: res.errorMessage || 'تعذر تحديث بيانات دخول المالك.',
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const newRequestsCount = useMemo(
    () => subscriptionRequests.filter((r) => r.status === 'new').length,
    [subscriptionRequests]
  );

  const tabs: { id: OwnerTabId; label: string; icon: React.FC<{ className?: string }>; badge?: number }[] = [
    { id: 'clients', label: 'العملاء', icon: Users, badge: newRequestsCount },
    { id: 'dashboard', label: 'لوحة المؤشرات', icon: LayoutDashboard },
    { id: 'overview', label: 'صحة النظام', icon: Activity },
    { id: 'reports', label: 'التقارير', icon: BarChart3 },
    { id: 'orders', label: 'الطلبات والاشتراكات', icon: Inbox, badge: newRequestsCount },
    { id: 'converted_clients', label: 'العملاء المحوّلون', icon: UserCheck, badge: platformClients.length || undefined },
    { id: 'site', label: 'الموقع', icon: Globe },
    { id: 'legal', label: 'الوثائق القانونية', icon: Scale },
    { id: 'activities', label: 'الأنشطة', icon: Briefcase },
    { id: 'branding', label: 'الموقع والهوية', icon: Palette },
    { id: 'subscription', label: 'الاشتراك والمدة', icon: KeyRound },
    { id: 'permissions', label: 'الصلاحيات والوحدات', icon: Layers },
    { id: 'devices', label: 'الأجهزة وحماية النسخ', icon: Laptop },
    { id: 'users', label: 'المستخدمون', icon: Users },
    { id: 'security', label: 'الأمان والجلسات', icon: Shield, badge: securityAlerts.filter((a) => !a.acknowledged).length },
    { id: 'announcements', label: 'الإعلانات', icon: Megaphone },
    { id: 'i18n', label: tUi('owner.i18nTab'), icon: Languages },
    { id: 'audit', label: 'سجل المالك', icon: History },
  ];

  const statusMeta = (() => {
    if (licenseStatus.status === 'suspended') {
      return {
        label: 'موقوف',
        daysText: 'موقوف',
        tone: 'text-rose-700 bg-rose-50 border-rose-200 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800',
        badgeDot: 'bg-rose-600',
      };
    }
    if (licenseStatus.status === 'expired_readonly') {
      return {
        label: 'منتهي',
        daysText: '0 يوم',
        tone: 'text-rose-700 bg-rose-50 border-rose-200 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800',
        badgeDot: 'bg-rose-600',
      };
    }
    if (
      licenseStatus.status === 'grace' ||
      (typeof licenseStatus.daysRemaining === 'number' &&
        licenseStatus.daysRemaining <= 30)
    ) {
      const rem =
        licenseStatus.status === 'grace'
          ? licenseStatus.graceDaysRemaining ?? 0
          : licenseStatus.daysRemaining ?? 0;
      return {
        label: licenseStatus.status === 'grace' ? 'فترة سماح' : 'قارب على الانتهاء',
        daysText: `${formatNumber(rem)} يوم`,
        tone: 'text-amber-800 bg-amber-50 border-amber-300 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-700',
        badgeDot: 'bg-amber-500',
      };
    }
    return {
      label: 'نشط',
      daysText:
        licenseStatus.daysRemaining === null
          ? 'دائم'
          : `${formatNumber(licenseStatus.daysRemaining)} يوم`,
      tone: 'text-emerald-800 bg-emerald-50 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800',
      badgeDot: 'bg-emerald-600',
    };
  })();

  const activeTabMeta = tabs.find((t) => t.id === activeTab) || tabs[0];

  return (
    <div
      dir={dir}
      data-testid="owner-standalone-console"
      className={`${
        standaloneMode
          ? 'h-full w-full overflow-hidden bg-[#F8FAFC] dark:bg-slate-950 text-slate-900 dark:text-slate-100'
          : 'h-full overflow-hidden'
      } flex flex-col`}
    >
      {/* Standalone Top Header Bar */}
      <header className="sticky top-0 z-30 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shadow-xs shrink-0">
        <div className="w-full px-3 sm:px-5 lg:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          {/* App Logo & Name */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-1.5 flex items-center justify-center shrink-0">
              <StoreLogo
                className="w-8 h-8"
                logoUrl={platformControl.branding.logoUrl || undefined}
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-black text-slate-900 dark:text-white truncate">
                  {isPlatformBrandPollutedByClient(platformControl.branding.storeName, platformClients)
                    ? PLATFORM_DEFAULT_BRAND_NAME
                    : platformControl.branding.storeName || PLATFORM_DEFAULT_BRAND_NAME}
                </h1>
                <span className="hidden sm:inline-block px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-slate-900 text-amber-300 dark:bg-amber-500/20 dark:text-amber-300">
                  لوحة المالك المستقلة
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                إدارة المشتركين والنظام · {platformClients.length} عميل مسجل
              </p>
            </div>
          </div>

          {/* Subscription Status + Large Days Remaining + Actions */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            <div
              data-testid="owner-console-license-status"
              className={`px-2.5 py-1 rounded-lg border flex items-center gap-2 shrink-0 ${statusMeta.tone}`}
            >
              <div className="text-right leading-tight">
                <div className="text-[9px] font-bold opacity-75">حالة الاشتراك</div>
                <div className="text-[11px] font-extrabold flex items-center gap-1">
                  <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.badgeDot}`} />
                  <span>{statusMeta.label}</span>
                </div>
              </div>
              <div className="h-5 w-px bg-current opacity-20" />
              <div className="text-center leading-tight">
                <div className="text-[9px] font-bold opacity-75">المتبقي</div>
                <div
                  data-testid="owner-console-days-remaining"
                  className="text-xs sm:text-sm font-black leading-tight tabular-nums"
                >
                  {statusMeta.daysText}
                </div>
              </div>
            </div>

            {onToggleDarkMode && (
              <button
                type="button"
                onClick={onToggleDarkMode}
                title={darkMode ? 'الوضع النهاري' : 'الوضع الداكن'}
                className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            )}

            {isOwnerSuperAdmin && (
              <button
                type="button"
                onClick={() => setActiveTab('security')}
                title="إعدادات تنبيهات طلبات الاشتراك"
                aria-label="إعدادات تنبيهات طلبات الاشتراك"
                data-testid="owner-header-alerts-btn"
                className="relative p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <BellRing className={`w-4 h-4 ${newRequestsCount > 0 ? 'text-rose-600' : ''}`} />
                {newRequestsCount > 0 && (
                  <span className="absolute -top-1 -left-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center tabular-nums">
                    {formatNumber(newRequestsCount)}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => setQuickTrialOpen(true)}
              data-testid="owner-quick-trial-btn"
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-sm inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>إنشاء عميل تجريبي سريع</span>
            </button>

            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="px-3.5 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-700 dark:text-rose-300 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden sm:inline">خروج</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Console Area: Desktop Sidebar + Mobile Horizontal Tabs + Content */}
      <div className="flex-1 w-full px-3 sm:px-5 lg:px-6 py-4 flex flex-col lg:flex-row gap-4 min-h-0 overflow-hidden">
        {/* Sidebar on Desktop / Horizontal Tabs on Mobile */}
        <aside className="lg:w-56 shrink-0 min-h-0 lg:h-full lg:overflow-y-auto desktop-scroll relative z-10">
          <nav
            aria-label="أقسام شاشة المالك"
            className="flex lg:flex-col gap-1.5 overflow-x-auto lg:overflow-visible pb-2 lg:pb-0 lg:bg-white lg:dark:bg-slate-900 lg:p-2.5 lg:rounded-2xl lg:border lg:border-slate-200 lg:dark:border-slate-800 lg:shadow-xs"
          >
            {tabs.map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => {
                    setActiveTab(t.id);
                    contentScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  data-testid={`owner-tab-${t.id}`}
                  className={`group relative inline-flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 transition-all duration-150 ease-out active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 cursor-pointer text-right ${
                    active
                      ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/20 lg:translate-x-0'
                      : 'text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 lg:bg-transparent border border-slate-200 dark:border-slate-800 lg:border-transparent hover:bg-blue-50/80 hover:text-blue-700 lg:hover:border-blue-100 lg:hover:-translate-x-0.5 dark:hover:bg-slate-800/90 dark:hover:text-blue-300 dark:lg:hover:border-slate-700'
                  }`}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="hidden lg:block absolute right-1 top-1/2 -translate-y-1/2 w-1 h-5 rounded-full bg-white/80"
                    />
                  )}
                  <Icon
                    className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
                      active ? 'scale-105' : 'group-hover:scale-110'
                    }`}
                  />
                  <span className="flex-1">{t.label}</span>
                  {typeof t.badge === 'number' && t.badge > 0 && (
                    <span
                      data-testid={
                        t.id === 'orders'
                          ? 'owner-orders-badge'
                          : `owner-tab-badge-${t.id}`
                      }
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-black tabular-nums transition-transform duration-150 group-hover:scale-105 ${
                        active
                          ? 'bg-white text-blue-700'
                          : 'bg-rose-600 text-white'
                      }`}
                    >
                      {formatNumber(t.badge)}
                    </span>
                  )}
                </button>
              );
            })}
            {isOwnerSuperAdmin && onEnterApp && (
              <div className="shrink-0 lg:mt-2 lg:pt-2 lg:border-t lg:border-slate-200 lg:dark:border-slate-800">
                <button
                  type="button"
                  onClick={onEnterApp}
                  data-testid="owner-enter-app-btn"
                  title="الدخول إلى التطبيق مع فتح جميع الصلاحيات"
                  className="group w-full inline-flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-extrabold whitespace-nowrap transition-all duration-150 ease-out active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 bg-gradient-to-l from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white shadow-sm shadow-indigo-600/20 cursor-pointer text-right"
                >
                  <LogIn className="w-4 h-4 shrink-0 transition-transform duration-150 group-hover:-translate-x-0.5" />
                  <span className="flex flex-col items-start leading-tight min-w-0">
                    <span className="truncate">الدخول إلى التطبيق</span>
                    <span className="hidden lg:inline text-[10px] font-bold text-white/85 truncate">
                      كل الصلاحيات مفتوحة
                    </span>
                  </span>
                </button>
              </div>
            )}
          </nav>
        </aside>

        {/* Main Tab Content */}
        <div
          ref={contentScrollRef}
          className="flex-1 min-w-0 min-h-0 h-full overflow-y-scroll desktop-scroll space-y-5 pb-10 pl-1"
        >
          {/* Sub-page Green Back Bar */}
          {activeTab !== 'dashboard' && activeTab !== 'reports' && activeTab !== 'clients' && (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 font-extrabold text-sm text-slate-900 dark:text-white">
                <activeTabMeta.icon className="w-4 h-4 text-blue-600" />
                <span>{activeTabMeta.label}</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('dashboard')}
                data-testid="owner-subtab-back-btn"
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-xs cursor-pointer"
              >
                <ArrowRight className="w-4 h-4" />
                <span>رجوع</span>
              </button>
            </div>
          )}

        {/* TAB -1: Unified Clients CRM (Phase 38, strictly lazy-loaded first menu item) */}
        {activeTab === 'clients' && isOwnerSuperAdmin && (
          <React.Suspense
            fallback={
              <div className="w-full space-y-3">
                <div className="h-20 rounded-2xl bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="h-20 rounded-2xl bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
                  ))}
                </div>
                <div className="h-64 rounded-2xl bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
              </div>
            }
          >
            <OwnerUnifiedClientsTab
              requests={subscriptionRequests}
              clients={platformClients}
              plans={(marketingSiteConfig?.plans || []) as MarketingPlanItem[]}
              businessProfiles={businessProfiles}
              lifecycleData={lifecycleData}
              onUpdateLifecycleData={onUpdateLifecycleData}
              ownerVault={ownerVault}
              storeState={storeState}
              platformControl={platformControl}
              ownerAuditLogs={ownerAuditLogs}
              cloudUsers={cloudUsers}
              trustedNowMs={trustedNowMs}
              onBack={() => setActiveTab('dashboard')}
              onNotify={onNotify}
              onUpdateRequest={onUpdateSubscriptionRequest || (async () => {})}
              onDeleteRequest={async (reqId) => {
                const del = onDeleteSubscriptionRequest || (async () => {});
                if (onRequestOwnerReauth) {
                  onRequestOwnerReauth(
                    'حذف طلب اشتراك',
                    'سيتم حذف طلب الاشتراك نهائياً. يرجى تأكيد هويتك أولاً.',
                    () => del(reqId)
                  );
                  return;
                }
                await del(reqId);
              }}
              onConvertToClient={onConvertRequestToClient || (async () => {})}
              onSaveClientRecord={onSaveClientRecord}
              onDeleteClientRecord={onDeleteClientRecord}
              onAddDirectClient={onAddDirectClient}
              onOpenQuickTrial={() => setQuickTrialOpen(true)}
              onEnterClient={onEnterClient}
              onExecuteTenantReset={onExecuteTenantReset}
              onRestoreTenantBackup={onRestoreTenantBackup}
              onAppendAudit={onAppendOwnerAudit}
              onRequestOwnerReauth={onRequestOwnerReauth}
            />
          </React.Suspense>
        )}

        {/* TAB 0: Owner Executive Dashboard (Phase 36, strictly lazy-loaded first screen) */}
        {activeTab === 'dashboard' && isOwnerSuperAdmin && (
          <React.Suspense
            fallback={
              <div className="w-full grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-28 rounded-2xl bg-slate-200/70 dark:bg-slate-800 animate-pulse"
                  />
                ))}
              </div>
            }
          >
            <OwnerDashboardView
              clients={platformClients}
              subscriptionRequests={subscriptionRequests}
              ownerAuditLogs={ownerAuditLogs}
              trustedNowMs={trustedNowMs}
              brandName={platformControl.branding.storeName || PLATFORM_DEFAULT_BRAND_NAME}
              defaultSupportPhone={platformControl.branding.supportPhone}
              onNotify={onNotify}
              onOpenReports={() => setActiveTab('reports')}
              onOpenOrders={() => setActiveTab('orders')}
              onAppendOwnerAudit={onAppendOwnerAudit}
              onSaveClientRecord={onSaveClientRecord}
            />
          </React.Suspense>
        )}

        {/* TAB 1: System Health, Backups/Clone & Error Logs */}
        {activeTab === 'overview' && (
          <div className="space-y-5">
            {/* System Health KPIs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                <div className="text-xs text-slate-500">حجم بيانات المتجر</div>
                <div className="text-2xl font-extrabold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                  {formatNumber(stats.sizeKb)} KB
                </div>
                <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
                  {formatNumber(stats.totalDocs)} سجل رئيسي
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                <div className="text-xs text-slate-500">المستخدمون النشطون</div>
                <div className="text-2xl font-extrabold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                  {formatNumber(stats.activeUsersCount)} / {formatNumber(platformControl.license.maxUsers)}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">الحد الأقصى بالباقة الحالية</div>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                <div className="text-xs text-slate-500">الفروع المسجلة</div>
                <div className="text-2xl font-extrabold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                  {formatNumber(stats.branchesCount)} / {formatNumber(platformControl.license.maxBranches)}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">آخر حفظ: {storeState.lastSavedAt ? formatDateTimeArabic(storeState.lastSavedAt) : '—'}</div>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                <div className="text-xs text-slate-500">تكامل توقيت الخادم</div>
                <div className={`text-sm font-extrabold mt-1 ${clockState.tamperDetected ? 'text-rose-600' : 'text-emerald-600'}`}>
                  {clockState.tamperDetected ? 'تنبيه: تلاعب بالساعة' : 'متطابق وموثق'}
                </div>
                <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
                  {clockState.lastServerTimeMs
                    ? `آخر مزامنة: ${formatDateTimeArabic(new Date(clockState.lastServerTimeMs).toISOString())}`
                    : 'المرجع المحلي المحمي نشط'}
                </div>
              </div>
            </div>

            {/* Quick Navigation Cards to Sub-Tabs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              {(
                [
                  ['branding', 'الهوية والشعار', 'تخصيص الاسم والشعار والألوان'],
                  ['subscription', 'الاشتراك والمدة', 'التجديد والأكواد والتنبيهات'],
                  ['devices', 'الأجهزة وحماية النسخ', 'تصريح الأجهزة وربط النسخة'],
                  ['security', 'الأمان والجلسات', 'الجلسات النشطة وتنبيهات الوصول غير المصرح'],
                ] as [OwnerTabId, string, string][]
              ).map(([tid, title, sub]) => (
                <button
                  key={tid}
                  type="button"
                  onClick={() => setActiveTab(tid)}
                  className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500 text-right space-y-1 transition-colors cursor-pointer"
                >
                  <div className="font-extrabold text-slate-900 dark:text-white">{title}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{sub}</div>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-5">

              {/* Backups, Bundle Clone & Clean Demo Data */}
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 text-xs">
                <div className="flex items-center gap-2 font-extrabold text-sm text-slate-900 dark:text-slate-100">
                  <Database className="w-4 h-4 text-emerald-600" />
                  <span>النسخ الاحتياطي وتصدير إعدادات المنصة وتنظيف البيانات</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={onExportFullBackup}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-blue-50 dark:hover:bg-slate-800 font-bold flex items-center gap-2 cursor-pointer"
                  >
                    <HardDriveDownload className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>تصدير نسخة احتياطية كاملة (JSON)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => backupInputRef.current?.click()}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-blue-50 dark:hover:bg-slate-800 font-bold flex items-center gap-2 cursor-pointer"
                  >
                    <Upload className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>استيراد واسترجاع نسخة احتياطية</span>
                  </button>
                  <input
                    ref={backupInputRef}
                    type="file"
                    accept=".json"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) onImportFullBackup(f);
                    }}
                    className="hidden"
                  />

                  <button
                    type="button"
                    onClick={handleExportSetupBundle}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-indigo-50 dark:hover:bg-slate-800 font-bold flex items-center gap-2 cursor-pointer"
                  >
                    <FileJson className="w-4 h-4 text-indigo-600 shrink-0" />
                    <span>تصدير حزمة الهوية والوحدات لعميل جديد</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => bundleInputRef.current?.click()}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-indigo-50 dark:hover:bg-slate-800 font-bold flex items-center gap-2 cursor-pointer"
                  >
                    <Download className="w-4 h-4 text-indigo-600 shrink-0" />
                    <span>استيراد حزمة إعدادات بنقرة واحدة</span>
                  </button>
                  <input
                    ref={bundleInputRef}
                    type="file"
                    accept=".json"
                    onChange={(e) => void handleImportSetupBundle(e)}
                    className="hidden"
                  />
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-rose-700">تنظيف البيانات التجريبية للعميل</div>
                    <div className="text-[11px] text-slate-500">
                      يصفر الأصناف والفواتير والعملاء ويترك القوالب وإعدادات المالك جاهزة للتشغيل الفعلي.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmClearDemo(true)}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>تنظيف الديمو</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Error Logs */}
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="font-extrabold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  <span>سجل أخطاء النظام والتنبيهات التقنية ({formatNumber(errorLogs.length)})</span>
                </div>
                {errorLogs.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearErrorLogs}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                  >
                    مسح السجل
                  </button>
                )}
              </div>
              {errorLogs.length === 0 ? (
                <div className="py-4 text-center text-emerald-700 font-bold">
                  النظام يعمل باستقرار تام — لا توجد أخطاء مسجلة.
                </div>
              ) : (
                <div className="max-h-56 overflow-auto border border-slate-100 rounded-xl divide-y divide-slate-100">
                  {errorLogs.map((err) => (
                    <div key={err.id} className="px-3 py-2 flex items-start justify-between gap-3">
                      <div>
                        <span className="font-bold text-slate-800">{err.source}: </span>
                        <span className="text-rose-700">{err.message}</span>
                      </div>
                      <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                        {formatDateTimeArabic(err.timestamp)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: Branding & Identity */}
        {activeTab === 'branding' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 text-xs">
            <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                  إعدادات العلامة التجارية والألوان والنصوص
                </h2>
                <button
                  type="button"
                  data-testid="owner-restore-platform-brand-btn"
                  onClick={() => setConfirmRestoreBranding(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>استعادة هوية المنصة الأصلية</span>
                </button>
              </div>
              {isPlatformBrandPollutedByClient(brandingDraft.storeName, platformClients) && (
                <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-[11px] flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold">
                    تنبيه: اسم المنصة يطابق اسم أحد العملاء حالياً. يجب أن تكون هوية المنصة مستقلة عن جميع العملاء.
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setBrandingDraft((b) => ({
                        ...b,
                        storeName: PLATFORM_DEFAULT_BRAND_NAME,
                      }))
                    }
                    className="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-bold cursor-pointer"
                  >
                    إعادة الاسم إلى «{PLATFORM_DEFAULT_BRAND_NAME}»
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    اسم التطبيق / المتجر
                  </label>
                  <input
                    type="text"
                    value={brandingDraft.storeName}
                    onChange={(e) =>
                      setBrandingDraft((b) => ({ ...b, storeName: e.target.value }))
                    }
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    الجملة التعريفية (Subtitle)
                  </label>
                  <input
                    type="text"
                    value={brandingDraft.storeSubtitle}
                    onChange={(e) =>
                      setBrandingDraft((b) => ({ ...b, storeSubtitle: e.target.value }))
                    }
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    نص حقوق الملكية السفلي
                  </label>
                  <input
                    type="text"
                    value={brandingDraft.footerCopyright}
                    onChange={(e) =>
                      setBrandingDraft((b) => ({
                        ...b,
                        footerCopyright: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      هاتف الدعم الفني
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={brandingDraft.supportPhone}
                      onChange={(e) =>
                        setBrandingDraft((b) => ({ ...b, supportPhone: e.target.value }))
                      }
                      className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-left"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      واتساب الدعم (دولي)
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={brandingDraft.supportWhatsapp}
                      onChange={(e) =>
                        setBrandingDraft((b) => ({
                          ...b,
                          supportWhatsapp: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-left"
                    />
                  </div>
                </div>
              </div>

              {/* Logo upload & placements */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-slate-800 dark:text-slate-200">
                    الشعار وأماكن ظهوره في التطبيق
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>رفع شعار جديد</span>
                    </button>
                    {brandingDraft.logoUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setBrandingDraft((b) => ({ ...b, logoUrl: '' }))
                        }
                        className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 font-bold cursor-pointer"
                      >
                        حذف الشعار
                      </button>
                    )}
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleUploadLogo(e)}
                      className="hidden"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {LOGO_PLACEMENTS.map((pl) => (
                    <label
                      key={pl.key}
                      className="flex items-start gap-2.5 p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={brandingDraft.showLogoIn[pl.key]}
                        onChange={(e) =>
                          setBrandingDraft((b) => ({
                            ...b,
                            showLogoIn: {
                              ...b.showLogoIn,
                              [pl.key]: e.target.checked,
                            },
                          }))
                        }
                        className="w-4 h-4 rounded text-blue-600 mt-0.5"
                      />
                      <div>
                        <div className="font-bold text-slate-800 dark:text-slate-100">
                          {pl.label}
                        </div>
                        <div className="text-[11px] text-slate-500">{pl.hint}</div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              {/* Colors & Login Wallpaper */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="block font-bold text-slate-700 dark:text-slate-300">
                    اللون الأساسي للنظام
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {ACCENT_PRESETS.map((ac) => (
                      <button
                        key={ac.id}
                        type="button"
                        onClick={() =>
                          setBrandingDraft((b) => ({
                            ...b,
                            primaryAccent: ac.id,
                            customPrimaryHex: '',
                          }))
                        }
                        className={`px-2.5 py-1.5 rounded-lg border font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                          !brandingDraft.customPrimaryHex &&
                          brandingDraft.primaryAccent === ac.id
                            ? 'border-slate-900 bg-slate-100'
                            : 'border-slate-200'
                        }`}
                      >
                        <span
                          className="w-3 h-3 rounded-full"
                          style={{ backgroundColor: ac.color }}
                        />
                        <span>{ac.label}</span>
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <label className="text-slate-600 font-bold">لون مخصص (HEX):</label>
                    <input
                      type="color"
                      value={brandingDraft.customPrimaryHex || '#2563EB'}
                      onChange={(e) =>
                        setBrandingDraft((b) => ({
                          ...b,
                          customPrimaryHex: e.target.value,
                        }))
                      }
                      className="w-9 h-8 rounded border border-slate-200 cursor-pointer"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      placeholder="#2563EB"
                      value={brandingDraft.customPrimaryHex || ''}
                      onChange={(e) =>
                        setBrandingDraft((b) => ({
                          ...b,
                          customPrimaryHex: e.target.value,
                        }))
                      }
                      className="w-28 px-2 py-1.5 border border-slate-200 rounded-lg font-mono text-left"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block font-bold text-slate-700 dark:text-slate-300">
                    صورة خلفية شاشة تسجيل الدخول
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => bgInputRef.current?.click()}
                      className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>رفع صورة خلفية</span>
                    </button>
                    {brandingDraft.loginBackgroundUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setBrandingDraft((b) => ({ ...b, loginBackgroundUrl: '' }))
                        }
                        className="px-3 py-2 rounded-lg bg-rose-50 text-rose-700 font-bold cursor-pointer"
                      >
                        إزالة الخلفية
                      </button>
                    )}
                    <input
                      ref={bgInputRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleUploadLoginBg(e)}
                      className="hidden"
                    />
                  </div>
                  <input
                    type="text"
                    dir="ltr"
                    placeholder="أو رابط صورة مباشر..."
                    value={brandingDraft.loginBackgroundUrl || ''}
                    onChange={(e) =>
                      setBrandingDraft((b) => ({
                        ...b,
                        loginBackgroundUrl: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono text-left"
                  />
                </div>
              </div>

              {/* Phase 23: Login Copy, Business Activity Preset & Sectors Manager */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-extrabold text-sm text-slate-900 dark:text-slate-100">
                      شاشة تسجيل الدخول والأنشطة التجارية
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      أي تعديل هنا ينعكس فوراً على شاشة الدخول بعد الضغط على حفظ.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 font-bold text-slate-800 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      data-testid="owner-sectors-visible-toggle"
                      checked={brandingDraft.sectorsSectionVisible !== false}
                      onChange={(e) =>
                        setBrandingDraft((b) => ({
                          ...b,
                          sectorsSectionVisible: e.target.checked,
                        }))
                      }
                      className="w-4 h-4 rounded text-blue-600"
                    />
                    <span>إظهار قسم الأنشطة</span>
                  </label>
                </div>

                {/* Business Activity Preset */}
                <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="font-bold text-slate-800 dark:text-slate-200">
                      نشاط العميل (قالب جاهز للمصطلحات وترتيب القطاعات)
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const preset = getBusinessActivityPreset(
                          brandingDraft.businessActivity
                        );
                        setBrandingDraft((b) => ({
                          ...b,
                          storeSubtitle: preset.subtitle,
                        }));
                        onNotify(`تم تطبيق جملة النشاط (${preset.label}) — اضغط حفظ للتفعيل`);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 font-bold text-[11px] cursor-pointer"
                    >
                      تطبيق الجملة التعريفية للنشاط
                    </button>
                  </div>
                  <select
                    data-testid="owner-business-activity-select"
                    value={brandingDraft.businessActivity || 'general'}
                    onChange={(e) =>
                      setBrandingDraft((b) => ({
                        ...b,
                        businessActivity: e.target.value as BusinessActivityId,
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {BUSINESS_ACTIVITY_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                  {(() => {
                    const activePreset = getBusinessActivityPreset(
                      brandingDraft.businessActivity
                    );
                    return (
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
                        <div>{activePreset.terminologyNote}</div>
                        <div className="text-[10px] text-slate-500">
                          حقول مقترحة بدون تغيير أي معادلات محاسبية:{' '}
                          {activePreset.recommendedFields.join(' · ')}
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* Login Card Title & Subtitle + Sectors Section Title */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      عنوان بطاقة الدخول
                    </label>
                    <input
                      type="text"
                      data-testid="owner-login-title-input"
                      value={brandingDraft.loginCardTitle ?? DEFAULT_LOGIN_CARD_TITLE}
                      onChange={(e) =>
                        setBrandingDraft((b) => ({
                          ...b,
                          loginCardTitle: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      العنوان الفرعي لبطاقة الدخول
                    </label>
                    <input
                      type="text"
                      value={brandingDraft.loginCardSubtitle ?? DEFAULT_LOGIN_CARD_SUBTITLE}
                      onChange={(e) =>
                        setBrandingDraft((b) => ({
                          ...b,
                          loginCardSubtitle: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      عنوان قسم الأنشطة
                    </label>
                    <input
                      type="text"
                      data-testid="owner-sectors-title-input"
                      value={brandingDraft.sectorsSectionTitle ?? DEFAULT_SECTORS_TITLE}
                      onChange={(e) =>
                        setBrandingDraft((b) => ({
                          ...b,
                          sectorsSectionTitle: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      سطر الأنشطة الإضافية أسفل البطاقات
                    </label>
                    <input
                      type="text"
                      value={brandingDraft.sectorsMoreText ?? DEFAULT_SECTORS_MORE_TEXT}
                      onChange={(e) =>
                        setBrandingDraft((b) => ({
                          ...b,
                          sectorsMoreText: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                </div>

                {/* Sectors List Editor */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold text-slate-800 dark:text-slate-200">
                      قائمة الأنشطة التجارية (
                      {normalizeBusinessSectors(brandingDraft.sectors).length})
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        data-testid="owner-add-sector-btn"
                        onClick={() =>
                          setBrandingDraft((b) => {
                            const current = normalizeBusinessSectors(b.sectors);
                            return {
                              ...b,
                              sectors: [
                                ...current,
                                {
                                  id: `sector_${Date.now()}`,
                                  label: 'نشاط تجاري جديد',
                                  icon: 'store',
                                  enabled: true,
                                },
                              ],
                            };
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>إضافة نشاط</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setBrandingDraft((b) => ({
                            ...b,
                            sectors: DEFAULT_BUSINESS_SECTORS.map((s) => ({ ...s })),
                            sectorsSectionTitle: DEFAULT_SECTORS_TITLE,
                            sectorsMoreText: DEFAULT_SECTORS_MORE_TEXT,
                            sectorsSectionVisible: true,
                          }))
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-[11px] cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>الأنشطة الافتراضية (12)</span>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                    {normalizeBusinessSectors(brandingDraft.sectors).map(
                      (sector, idx, list) => (
                        <div
                          key={sector.id}
                          className="flex flex-wrap sm:flex-nowrap items-center gap-2 p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                        >
                          <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-slate-800 text-blue-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                            <SectorIcon icon={sector.icon} className="w-4 h-4" />
                          </div>
                          <input
                            type="text"
                            value={sector.label}
                            data-testid={`owner-sector-label-${idx}`}
                            onChange={(e) =>
                              setBrandingDraft((b) => {
                                const next = normalizeBusinessSectors(b.sectors);
                                next[idx] = { ...next[idx], label: e.target.value };
                                return { ...b, sectors: next };
                              })
                            }
                            className="flex-1 min-w-[140px] px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
                          />
                          <select
                            value={sector.icon}
                            onChange={(e) =>
                              setBrandingDraft((b) => {
                                const next = normalizeBusinessSectors(b.sectors);
                                next[idx] = {
                                  ...next[idx],
                                  icon: e.target.value as BusinessSectorIconId,
                                };
                                return { ...b, sectors: next };
                              })
                            }
                            className="px-2 py-1.5 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px]"
                          >
                            {BUSINESS_SECTOR_ICON_OPTIONS.map((opt) => (
                              <option key={opt.id} value={opt.id}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() =>
                                setBrandingDraft((b) => {
                                  const next = normalizeBusinessSectors(b.sectors);
                                  if (idx === 0) return b;
                                  const tmp = next[idx - 1];
                                  next[idx - 1] = next[idx];
                                  next[idx] = tmp;
                                  return { ...b, sectors: next };
                                })
                              }
                              aria-label="نقل لأعلى"
                              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === list.length - 1}
                              onClick={() =>
                                setBrandingDraft((b) => {
                                  const next = normalizeBusinessSectors(b.sectors);
                                  if (idx >= next.length - 1) return b;
                                  const tmp = next[idx + 1];
                                  next[idx + 1] = next[idx];
                                  next[idx] = tmp;
                                  return { ...b, sectors: next };
                                })
                              }
                              aria-label="نقل لأسفل"
                              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setBrandingDraft((b) => {
                                  const next = normalizeBusinessSectors(b.sectors).filter(
                                    (_, i) => i !== idx
                                  );
                                  return { ...b, sectors: next };
                                })
                              }
                              aria-label="حذف النشاط"
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )
                    )}
                  </div>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  disabled={busy}
                  data-testid="owner-save-branding-btn"
                  onClick={() => void handleSaveBranding()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-extrabold rounded-xl cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>حفظ وتطبيق الهوية الحية الآن</span>
                </button>
              </div>
            </div>

            {/* Live Preview Card */}
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
              <div className="font-extrabold text-sm text-slate-900 dark:text-slate-100">
                معاينة حية للهوية والشعار
              </div>
              <div
                className="rounded-2xl overflow-hidden border border-slate-200 shadow-sm bg-slate-100 p-4"
                style={
                  brandingDraft.loginBackgroundUrl
                    ? {
                        backgroundImage: `linear-gradient(rgba(15,23,42,0.45), rgba(15,23,42,0.45)), url(${brandingDraft.loginBackgroundUrl})`,
                        backgroundSize: 'cover',
                        backgroundPosition: 'center',
                      }
                    : undefined
                }
              >
                <div className="bg-white rounded-xl overflow-hidden shadow-md">
                  <div
                    className="px-4 py-5 text-white text-center space-y-2"
                    style={{
                      backgroundColor:
                        brandingDraft.customPrimaryHex ||
                        ACCENT_PRESETS.find((a) => a.id === brandingDraft.primaryAccent)
                          ?.color ||
                        '#2563EB',
                    }}
                  >
                    <div className="w-12 h-12 mx-auto rounded-xl bg-white p-1.5 flex items-center justify-center">
                      <StoreLogo
                        className="w-full h-full"
                        logoUrl={
                          brandingDraft.showLogoIn.login
                            ? brandingDraft.logoUrl
                            : undefined
                        }
                      />
                    </div>
                    <div className="font-extrabold text-sm">{brandingDraft.storeName || 'المخزن الشامل'}</div>
                    <div className="text-[11px] opacity-90">{brandingDraft.storeSubtitle}</div>
                  </div>
                  <div className="p-3 text-center text-[10px] text-slate-500 space-y-1">
                    <div>{brandingDraft.footerCopyright}</div>
                    <div>دعم: {brandingDraft.supportPhone} · واتساب: {brandingDraft.supportWhatsapp}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: Subscription, Licensing & Activation Codes */}
        {activeTab === 'subscription' && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {/* License details & quick extend */}
              <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                    إدارة الاشتراك والترخيص
                  </h2>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleQuickExtendMonths(1)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold cursor-pointer"
                    >
                      + 1 شهر
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleQuickExtendMonths(3)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold cursor-pointer"
                    >
                      + 3 أشهر
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleQuickExtendMonths(12)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                    >
                      + 1 سنة
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      اسم العميل / المحل المرخص له
                    </label>
                    <input
                      type="text"
                      value={licenseDraft.customerName}
                      onChange={(e) =>
                        setLicenseDraft((l) => ({ ...l, customerName: e.target.value }))
                      }
                      className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      رقم الترخيص
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={licenseDraft.licenseKey}
                      onChange={(e) =>
                        setLicenseDraft((l) => ({ ...l, licenseKey: e.target.value }))
                      }
                      className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-left"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      الباقة
                    </label>
                    <select
                      value={licenseDraft.plan}
                      onChange={(e) =>
                        setLicenseDraft((l) => ({
                          ...l,
                          plan: e.target.value as LicensePlan,
                        }))
                      }
                      className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg font-bold"
                    >
                      <option value="trial">تجريبي (Trial)</option>
                      <option value="monthly">شهري (Monthly)</option>
                      <option value="yearly">سنوي (Yearly)</option>
                      <option value="lifetime">دائم (Lifetime)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      تاريخ البداية
                    </label>
                    <input
                      type="date"
                      value={licenseDraft.startDate}
                      onChange={(e) =>
                        setLicenseDraft((l) => ({ ...l, startDate: e.target.value }))
                      }
                      className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      تاريخ الانتهاء اليدوي
                    </label>
                    <input
                      type="date"
                      value={licenseDraft.endDate}
                      onChange={(e) =>
                        setLicenseDraft((l) => ({ ...l, endDate: e.target.value }))
                      }
                      className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      فترة السماح بعد الانتهاء (أيام)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={licenseDraft.graceDays}
                      onChange={(e) =>
                        setLicenseDraft((l) => ({
                          ...l,
                          graceDays: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      أقصى عدد مستخدمين
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={licenseDraft.maxUsers}
                      onChange={(e) =>
                        setLicenseDraft((l) => ({
                          ...l,
                          maxUsers: Math.max(1, Number(e.target.value) || 1),
                        }))
                      }
                      className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      أقصى عدد فروع
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={licenseDraft.maxBranches}
                      onChange={(e) =>
                        setLicenseDraft((l) => ({
                          ...l,
                          maxBranches: Math.max(1, Number(e.target.value) || 1),
                        }))
                      }
                      className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg tabular-nums"
                    />
                  </div>
                </div>

                {/* Phase 19 Alert & Post-Expiry Behavior Settings */}
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
                  <div className="flex items-center gap-2 font-extrabold text-slate-800 dark:text-slate-100">
                    <BellRing className="w-4 h-4 text-amber-600" />
                    <span>إعدادات رسائل قرب الانتهاء وسلوك ما بعد انتهاء الاشتراك</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                        أيام التنبيه بالشريط العلوي
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={alertDaysText}
                        onChange={(e) => setAlertDaysText(e.target.value)}
                        placeholder="30, 15, 7"
                        className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-left bg-white dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                        نافذة يومية قبل الانتهاء (أيام)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={30}
                        value={licenseDraft.urgentDays ?? DEFAULT_URGENT_DAYS}
                        onChange={(e) =>
                          setLicenseDraft((l) => ({
                            ...l,
                            urgentDays: Math.max(1, Number(e.target.value) || 3),
                          }))
                        }
                        className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg tabular-nums bg-white dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                        بعد انتهاء الاشتراك وفترة السماح
                      </label>
                      <select
                        value={licenseDraft.expiredActionMode || 'full_lock'}
                        onChange={(e) =>
                          setLicenseDraft((l) => ({
                            ...l,
                            expiredActionMode: e.target.value as PostExpiryMode,
                          }))
                        }
                        className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg font-bold bg-white dark:bg-slate-900"
                      >
                        <option value="full_lock">قفل كامل + شاشة انتهاء الاشتراك والتجديد</option>
                        <option value="read_only">وضع القراءة فقط (عرض وطباعة وتصدير)</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      نص رسالة التنبيه (استخدم {'{days}'} للأيام المتبقية و {'{endDate}'} للتاريخ)
                    </label>
                    <input
                      type="text"
                      value={
                        licenseDraft.customWarningMessage ?? DEFAULT_LICENSE_WARNING_MESSAGE
                      }
                      onChange={(e) =>
                        setLicenseDraft((l) => ({
                          ...l,
                          customWarningMessage: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900"
                    />
                    <div className="text-[11px] text-amber-700 dark:text-amber-300 mt-1 font-bold">
                      معاينة (عند 5 أيام):{' '}
                      {formatSubscriptionWarningMessage(
                        licenseDraft.customWarningMessage,
                        5,
                        licenseDraft.endDate
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSaveManualLicense()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-extrabold rounded-xl cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>حفظ بيانات الاشتراك</span>
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      placeholder="رسالة سبب الإيقاف..."
                      value={suspendReasonInput}
                      onChange={(e) => setSuspendReasonInput(e.target.value)}
                      className="px-3 py-2 border border-slate-200 rounded-lg w-56"
                    />
                    {licenseDraft.suspended ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleToggleSuspend(false)}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>إعادة تفعيل الترخيص</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleToggleSuspend(true)}
                        className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Power className="w-4 h-4" />
                        <span>إيقاف فوري للترخيص</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Activation Code Generator */}
              <form
                onSubmit={(e) => void handleIssueCode(e)}
                className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3"
              >
                <div className="font-extrabold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-blue-600" />
                  <span>توليد كود تفعيل (استخدام مرة واحدة)</span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">المدة (أيام)</label>
                    <input
                      type="number"
                      min={1}
                      max={3650}
                      value={codeDurationDays}
                      onChange={(e) =>
                        setCodeDurationDays(Math.max(1, Number(e.target.value) || 30))
                      }
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">الباقة</label>
                    <select
                      value={codePlan}
                      onChange={(e) =>
                        setCodePlan(
                          e.target.value as Exclude<LicensePlan, 'lifetime'>
                        )
                      }
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg font-bold"
                    >
                      <option value="trial">تجريبي</option>
                      <option value="monthly">شهري</option>
                      <option value="yearly">سنوي</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    تاريخ انتهاء صلاحية الكود (اختياري)
                  </label>
                  <input
                    type="date"
                    min={addDaysIsoDate(licenseStatus.trustedDateIso, 1)}
                    value={codeExpiryDate}
                    onChange={(e) => setCodeExpiryDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-extrabold rounded-xl cursor-pointer"
                >
                  توليد كود تفعيل جديد
                </button>

                {generatedPlainCode && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
                    <div className="text-[11px] font-bold text-emerald-800">
                      انسخ الكود الآن وسلمه للعميل (يُحفظ مشفراً فقط):
                    </div>
                    <div className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-lg border border-emerald-200">
                      <span dir="ltr" className="font-mono font-extrabold text-sm text-slate-900">
                        {generatedPlainCode}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(generatedPlainCode);
                          onNotify('تم نسخ كود التفعيل بنجاح');
                        }}
                        className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded cursor-pointer"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </form>
            </div>

            {/* Renewals & Activation Codes History */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                <div className="font-extrabold text-sm flex items-center gap-2">
                  <History className="w-4 h-4 text-blue-600" />
                  <span>سجل التجديدات وتعديلات الاشتراك</span>
                </div>
                <div className="max-h-64 overflow-auto divide-y divide-slate-100">
                  {licenseDraft.renewalsHistory.map((item) => (
                    <div key={item.id} className="py-2.5 flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900">{item.note}</div>
                        <div className="text-[11px] text-slate-500">
                          {item.actor} · {PLAN_LABELS_AR[item.plan]} ({item.previousEndDate} → {item.newEndDate})
                        </div>
                      </div>
                      <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                        {formatDateTimeArabic(item.date)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                <div className="font-extrabold text-sm flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-emerald-600" />
                  <span>أكواد التفعيل المصدرة ({formatNumber(ownerVault.activationCodes.length)})</span>
                </div>
                <div className="max-h-64 overflow-auto divide-y divide-slate-100">
                  {ownerVault.activationCodes.length === 0 ? (
                    <div className="py-6 text-center text-slate-400">لم يتم توليد أي أكواد بعد</div>
                  ) : (
                    ownerVault.activationCodes.map((c) => (
                      <div key={c.id} className="py-2.5 flex items-center justify-between gap-2">
                        <div>
                          <div dir="ltr" className="font-mono font-bold text-slate-900 text-right">
                            {c.codePreview}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {formatNumber(c.durationDays)} يوم · {PLAN_LABELS_AR[c.plan]}
                            {c.used && c.usedBy ? ` · استخدمه ${c.usedBy}` : ''}
                          </div>
                        </div>
                        <span
                          className={`text-[11px] font-bold ${
                            c.used ? 'text-slate-400' : 'text-emerald-700'
                          }`}
                        >
                          {c.used ? 'مستخدم' : 'جاهز للتفعيل'}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: Permissions, Modules, Locks & Maintenance */}
        {activeTab === 'permissions' && (
          <div className="space-y-5 text-xs">
            {/* Maintenance Mode */}
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1 flex-1 min-w-[260px]">
                <div className="font-extrabold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-amber-600" />
                  <span>وضع الصيانة الشامل</span>
                </div>
                <p className="text-slate-500">
                  يغلق التطبيق فوراً لجميع المدراء والموظفين برسالة مخصصة مع إبقاء الوصول مفتوحاً لصاحب التطبيق فقط.
                </p>
                <input
                  type="text"
                  value={maintenanceDraft.message}
                  onChange={(e) =>
                    setMaintenanceDraft((m) => ({ ...m, message: e.target.value }))
                  }
                  placeholder="رسالة وضع الصيانة..."
                  className="w-full max-w-xl px-3 py-2 border border-slate-200 rounded-lg mt-1"
                />
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleToggleMaintenance()}
                className={`px-5 py-2.5 rounded-xl font-extrabold inline-flex items-center gap-2 cursor-pointer ${
                  maintenanceDraft.enabled
                    ? 'bg-rose-600 hover:bg-rose-700 text-white'
                    : 'bg-slate-900 hover:bg-slate-800 text-white'
                }`}
              >
                <Power className="w-4 h-4" />
                <span>
                  {maintenanceDraft.enabled
                    ? 'إنهاء وضع الصيانة الآن'
                    : 'تفعيل وضع الصيانة'}
                </span>
              </button>
            </div>

            {/* Modules Catalog */}
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <div className="font-extrabold text-sm text-slate-900 dark:text-slate-100">
                تشغيل وإيقاف وحدات التطبيق (تختفي بلاطاتها وصفحاتها فوراً)
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {PLATFORM_MODULE_CATALOG.map((mod) => {
                  const enabled = !platformControl.disabledModules.includes(mod.id);
                  return (
                    <div
                      key={mod.id}
                      className={`p-3 rounded-xl border flex items-start justify-between gap-3 ${
                        enabled
                          ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                          : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 opacity-75'
                      }`}
                    >
                      <div>
                        <div className="font-bold text-slate-900 dark:text-slate-100">
                          {mod.label}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {mod.category} · {mod.description}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleToggleModule(mod.id)}
                        className={`px-3 py-1.5 rounded-lg font-bold shrink-0 cursor-pointer ${
                          enabled
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}
                      >
                        {enabled ? 'مفعّل' : 'موقوف'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Locked Admin Controls & Default Role Matrix */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
                <div className="font-extrabold text-sm flex items-center gap-2">
                  <Lock className="w-4 h-4 text-rose-600" />
                  <span>ما هو مقفل على المدير العادي</span>
                </div>
                {(
                  [
                    ['lockBranding', 'قفل الهوية الافتراضي للعملاء الجدد (يُخصص لكل عميل منفصلاً من ملفه ← هوية المحل)'],
                    ['lockSubscription', 'منع المدير العادي من تعديل إعدادات الترخيص'],
                    ['lockRolePermissions', 'منع المدير العادي من تعديل مصفوفة صلاحيات الأدوار'],
                    ['lockUsersManagement', 'منع المدير العادي من إضافة أو حذف أو تعديل المستخدمين'],
                    ['lockEnvironmentSwitch', 'منع المدير العادي من التبديل بين بيئة التشغيل والتجربة'],
                    ['lockBackupReset', 'منع المدير العادي من إعادة ضبط المصنع أو تصفير البيانات'],
                  ] as [keyof LockedAdminControls, string][]
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center gap-2.5 p-2.5 rounded-lg border border-slate-100 cursor-pointer hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={lockedDraft[key]}
                      onChange={(e) =>
                        setLockedDraft((l) => ({ ...l, [key]: e.target.checked }))
                      }
                      className="w-4 h-4 rounded text-blue-600"
                    />
                    <span className="font-bold text-slate-800">{label}</span>
                  </label>
                ))}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSaveLocks()}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>حفظ الأقفال</span>
                </button>
              </div>

              {/* Default Role Permissions Quick Control */}
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-extrabold text-sm">ضبط الصلاحيات الافتراضية للأدوار</div>
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateRolePermissions(rolePermsDraft);
                      onNotify('تم حفظ الصلاحيات الافتراضية للأدوار');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
                  >
                    تطبيق الصلاحيات
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(['admin', 'accountant', 'cashier', 'warehouse'] as UserRole[]).map(
                    (role) => (
                      <button
                        key={role}
                        type="button"
                        onClick={() => setSelectedRolePerm(role)}
                        className={`px-3 py-1.5 rounded-lg font-bold border cursor-pointer ${
                          selectedRolePerm === role
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        {role === 'admin'
                          ? 'مدير'
                          : role === 'accountant'
                            ? 'محاسب'
                            : role === 'cashier'
                              ? 'كاشير'
                              : 'أمين مخزن'}
                      </button>
                    )
                  )}
                </div>
                <div className="max-h-56 overflow-auto border border-slate-100 rounded-xl divide-y divide-slate-100">
                  {Object.keys(INITIAL_STORE_STATE.rolePermissions[selectedRolePerm])
                    .filter((tab) => tab !== 'ownerPanel')
                    .map((tab) => {
                      const perm =
                        rolePermsDraft[selectedRolePerm]?.[
                          tab as keyof RolePermissionsMap[UserRole]
                        ] || { view: false, create: false, edit: false, delete: false };
                      return (
                        <div
                          key={tab}
                          className="px-3 py-2 flex items-center justify-between gap-2"
                        >
                          <span className="font-mono text-slate-700">{tab}</span>
                          <div className="flex items-center gap-3">
                            {(['view', 'create', 'edit', 'delete'] as const).map((act) => (
                              <label key={act} className="inline-flex items-center gap-1 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={perm[act]}
                                  onChange={() =>
                                    setRolePermsDraft((prev) => ({
                                      ...prev,
                                      [selectedRolePerm]: {
                                        ...prev[selectedRolePerm],
                                        [tab]: {
                                          ...perm,
                                          [act]: !perm[act],
                                        },
                                      },
                                    }))
                                  }
                                />
                                <span>
                                  {act === 'view'
                                    ? 'عرض'
                                    : act === 'create'
                                      ? 'إضافة'
                                      : act === 'edit'
                                        ? 'تعديل'
                                        : 'حذف'}
                                </span>
                              </label>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            </div>

          </div>
        )}

        {/* TAB 5: Devices & Anti-Copy Protection */}
        {activeTab === 'devices' && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {/* Protection Policy & Current Device Card */}
              <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-extrabold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <Laptop className="w-4 h-4 text-blue-600" />
                    <span>إعدادات الأجهزة وحماية النسخة من النسخ غير المصرح</span>
                  </div>
                </div>

                {/* Current Device Info Box */}
                <div className="p-4 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-bold text-blue-800 dark:text-blue-200">
                        معرف هذا الجهاز الحالي (Device ID)
                      </div>
                      <div
                        dir="ltr"
                        className="font-mono text-sm font-black text-slate-900 dark:text-white mt-0.5"
                      >
                        {currentDeviceId}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        النظام والمتصفح: {currentDeviceSummary}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(currentDeviceId);
                        onNotify('تم نسخ معرف الجهاز الحالي');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-blue-200 dark:border-blue-700 font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>نسخ المعرف</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      placeholder="اسم اختياري لهذا الجهاز (مثلاً: كاشير الفرع الرئيسي)"
                      value={newDeviceLabel}
                      onChange={(e) => setNewDeviceLabel(e.target.value)}
                      className="flex-1 min-w-[200px] px-3 py-2 border border-blue-200 dark:border-blue-700 rounded-lg bg-white dark:bg-slate-900"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleAuthorizeCurrentDevice(false)}
                      className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
                    >
                      تصريح لهذا الجهاز
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleAuthorizeCurrentDevice(true)}
                      className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
                    >
                      ربط النسخة بهذا الجهاز
                    </button>
                  </div>
                </div>

                {/* Protection Switches */}
                <div className="space-y-2.5">
                  <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <input
                      type="checkbox"
                      checked={deviceDraft.restrictToAuthorizedDevices}
                      onChange={(e) =>
                        setDeviceDraft((d) => ({
                          ...d,
                          restrictToAuthorizedDevices: e.target.checked,
                        }))
                      }
                      className="w-4 h-4 rounded text-blue-600 mt-0.5"
                    />
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        حصر تشغيل التطبيق على الأجهزة المصرح لها فقط
                      </div>
                      <div className="text-[11px] text-slate-500">
                        يمنع تشغيل التطبيق على أي جهاز غير مسجل حتى يدخل كود تفعيل الجهاز أو يضيفه صاحب التطبيق (لا يمنع المالك).
                      </div>
                    </div>
                  </label>

                  <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <input
                      type="checkbox"
                      checked={deviceDraft.bindCopyToDevice}
                      onChange={(e) =>
                        setDeviceDraft((d) => ({
                          ...d,
                          bindCopyToDevice: e.target.checked,
                        }))
                      }
                      className="w-4 h-4 rounded text-blue-600 mt-0.5"
                    />
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        ربط النسخة بجهاز أساسي محدد (حماية ضد النسخ)
                      </div>
                      <div className="text-[11px] text-slate-500">
                        المعرف المربوط حالياً:{' '}
                        <span dir="ltr" className="font-mono font-bold text-slate-700 dark:text-slate-300">
                          {deviceDraft.boundDeviceId || 'غير محدد بعد'}
                        </span>
                      </div>
                    </div>
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                        الحد الأقصى للأجهزة المصرح بها
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={deviceDraft.maxDevices}
                        onChange={(e) =>
                          setDeviceDraft((d) => ({
                            ...d,
                            maxDevices: Math.max(1, Number(e.target.value) || 1),
                          }))
                        }
                        className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                        معرف الجهاز الأساسي المربوط
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={deviceDraft.boundDeviceId || ''}
                        onChange={(e) =>
                          setDeviceDraft((d) => ({
                            ...d,
                            boundDeviceId: e.target.value.trim(),
                          }))
                        }
                        placeholder="DEV-XXXX-XXXX-XXXX"
                        className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-left"
                      />
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSaveDevicePolicy()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-extrabold rounded-xl cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>حفظ سياسة حماية الأجهزة</span>
                </button>
              </div>

              {/* Issue Single-Use Device Activation Code */}
              <form
                onSubmit={(e) => void handleIssueDeviceCode(e)}
                className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3"
              >
                <div className="font-extrabold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-emerald-600" />
                  <span>توليد كود تصريح جهاز جديد</span>
                </div>
                <p className="text-[11px] text-slate-500">
                  يُستخدم الكود مرة واحدة لإضافة جهاز عميل جديد ضمن قائمة الأجهزة المصرح لها.
                </p>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    وصف الجهاز المستهدف
                  </label>
                  <input
                    type="text"
                    value={deviceCodeLabel}
                    onChange={(e) => setDeviceCodeLabel(e.target.value)}
                    placeholder="مثال: جهاز الكاشير #2"
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-xl cursor-pointer"
                >
                  توليد كود جهاز لمرة واحدة
                </button>
                {generatedDevicePlainCode && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
                    <div className="text-[11px] font-bold text-emerald-800">
                      كود تفعيل الجهاز (للمرة الواحدة):
                    </div>
                    <div className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-lg border border-emerald-200">
                      <span dir="ltr" className="font-mono font-extrabold text-sm text-slate-900">
                        {generatedDevicePlainCode}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(generatedDevicePlainCode);
                          onNotify('تم نسخ كود تفعيل الجهاز');
                        }}
                        className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded cursor-pointer"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <div className="font-bold text-slate-700 dark:text-slate-300">
                    سجل أكواد الأجهزة ({formatNumber(deviceDraft.deviceActivationCodes.length)})
                  </div>
                  <div className="max-h-44 overflow-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {deviceDraft.deviceActivationCodes.length === 0 ? (
                      <div className="py-4 text-center text-slate-400">لا توجد أكواد أجهزة بعد</div>
                    ) : (
                      deviceDraft.deviceActivationCodes.map((c) => (
                        <div key={c.id} className="py-2 flex items-center justify-between gap-2">
                          <div>
                            <div dir="ltr" className="font-mono font-bold text-slate-900 dark:text-slate-100 text-right">
                              {c.codePreview}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {c.label}
                              {c.used && c.usedByDeviceLabel ? ` · فُعل على: ${c.usedByDeviceLabel}` : ''}
                            </div>
                          </div>
                          <span className={`text-[11px] font-bold ${c.used ? 'text-slate-400' : 'text-emerald-700'}`}>
                            {c.used ? 'مستخدم' : 'متاح'}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </form>
            </div>

            {/* Authorized Devices Table */}
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <div className="font-extrabold text-sm text-slate-900 dark:text-white">
                الأجهزة المسجلة والمصرح لها ({formatNumber(deviceDraft.authorizedDevices.length)})
              </div>
              <div className="overflow-auto border border-slate-100 dark:border-slate-800 rounded-xl">
                <table className="w-full text-right border-collapse">
                  <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th className="py-2.5 px-3">الجهاز</th>
                      <th className="py-2.5 px-3">المعرف (Device ID)</th>
                      <th className="py-2.5 px-3">البيئة</th>
                      <th className="py-2.5 px-3">الحالة</th>
                      <th className="py-2.5 px-3 text-center">إدارة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {deviceDraft.authorizedDevices.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-slate-400">
                          لا توجد أجهزة مسجلة في القائمة حتى الآن
                        </td>
                      </tr>
                    ) : (
                      deviceDraft.authorizedDevices.map((dev) => (
                        <tr key={dev.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">
                            {dev.label}
                            {dev.id === currentDeviceId && (
                              <span className="mr-2 text-[10px] font-extrabold text-blue-600">
                                (الجهاز الحالي)
                              </span>
                            )}
                            {dev.id === deviceDraft.boundDeviceId && (
                              <span className="mr-2 text-[10px] font-extrabold text-emerald-600">
                                (أساسي مربوط)
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-300" dir="ltr">
                            {dev.id}
                          </td>
                          <td className="py-2.5 px-3 text-slate-500">{dev.osBrowser}</td>
                          <td className="py-2.5 px-3 font-bold">
                            {dev.status === 'active' ? (
                              <span className="text-emerald-700">نشط</span>
                            ) : (
                              <span className="text-rose-600">موقوف</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleToggleDeviceStatus(dev.id)}
                                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 font-bold cursor-pointer"
                              >
                                {dev.status === 'active' ? 'إيقاف' : 'تفعيل'}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleRemoveDevice(dev.id)}
                                className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold cursor-pointer"
                              >
                                حذف
                              </button>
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

        {/* TAB 6: Users Governance */}
        {activeTab === 'users' && (
          <div className="space-y-5 text-xs">
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="font-extrabold text-sm flex items-center gap-2">
                  <Users className="w-4 h-4 text-blue-600" />
                  <span>إدارة كافة المستخدمين والمدراء ({formatNumber(cloudUsers.length)})</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setUserPasswordModal({
                        open: true,
                        mode: 'create',
                        targetUser: null,
                      })
                    }
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>إضافة مستخدم بكلمة مرور</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmForceLogoutAll(true)}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>إجبار تسجيل خروج الجميع</span>
                  </button>
                </div>
              </div>

              <div className="overflow-auto border border-slate-100 dark:border-slate-800 rounded-xl">
                <table className="w-full text-right border-collapse">
                  <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th className="py-2.5 px-3">الاسم</th>
                      <th className="py-2.5 px-3">البريد</th>
                      <th className="py-2.5 px-3">الدور</th>
                      <th className="py-2.5 px-3">الحالة</th>
                      <th className="py-2.5 px-3 text-center">إجراءات المالك</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {cloudUsers.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-slate-400">
                          لا يوجد مستخدمون مسجلون في السحابة حالياً
                        </td>
                      </tr>
                    ) : (
                      [...cloudUsers]
                        .sort((a, b) => Number(isOwnerEmail(b.email)) - Number(isOwnerEmail(a.email)))
                        .map((u) => {
                          const ov = platformControl.userOverrides[u.uid];
                          const isPrimaryOwner = isOwnerEmail(u.email);
                          const isOwnerDisabled =
                            !isPrimaryOwner && (Boolean(ov?.disabledByOwner) || !u.active);
                          return (
                            <tr key={u.uid} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                              <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">
                                {isPrimaryOwner && u.fullName === 'مستخدم' ? 'المالك الرئيسي' : u.fullName}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-300" dir="ltr">
                                {u.email}
                              </td>
                              <td className="py-2.5 px-3">
                                {isPrimaryOwner ? (
                                  <span
                                    title="صلاحية المالك الأساسية محمية بالبريد الموثّق"
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 font-extrabold border border-amber-300 dark:border-amber-700"
                                  >
                                    <Crown className="w-3.5 h-3.5" />
                                    <span>المالك</span>
                                  </span>
                                ) : (
                                  <select
                                    value={u.role}
                                    onChange={(e) =>
                                      onUpdateUser(u.uid, {
                                        fullName: u.fullName,
                                        role: e.target.value as CloudUser['role'],
                                        active: u.active,
                                      })
                                    }
                                    className="px-2 py-1 border border-slate-200 dark:border-slate-700 rounded-lg font-bold bg-white dark:bg-slate-900"
                                  >
                                    <option value="admin">مدير</option>
                                    <option value="accountant">محاسب</option>
                                    <option value="cashier">كاشير</option>
                                    <option value="warehouse">أمين مخزن</option>
                                    <option value="pending">بانتظار الاعتماد</option>
                                  </select>
                                )}
                              </td>
                              <td className="py-2.5 px-3 font-bold">
                                {isOwnerDisabled ? (
                                  <span className="text-rose-600">معطل</span>
                                ) : (
                                  <span className="text-emerald-700 dark:text-emerald-400">نشط</span>
                                )}
                                {ov?.forcePasswordReset && (
                                  <span className="mr-2 text-amber-700">· إعادة توثيق</span>
                                )}
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="flex items-center justify-center gap-1.5 flex-wrap">
                                  {isPrimaryOwner ? (
                                    <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-bold border border-emerald-200 dark:border-emerald-800 inline-flex items-center gap-1">
                                      <ShieldCheck className="w-3 h-3" />
                                      <span>محمي</span>
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => void handleToggleUserDisable(u)}
                                      className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer inline-flex items-center gap-1 ${
                                        isOwnerDisabled
                                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                          : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100'
                                      }`}
                                    >
                                      <Power className="w-3 h-3" />
                                      <span>{isOwnerDisabled ? 'تفعيل' : 'تعطيل'}</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setUserPasswordModal({
                                        open: true,
                                        mode: 'password',
                                        targetUser: u,
                                      })
                                    }
                                    className="px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 text-blue-700 dark:text-blue-300 font-bold cursor-pointer inline-flex items-center gap-1"
                                  >
                                    <KeyRound className="w-3 h-3" />
                                    <span>كلمة المرور</span>
                                  </button>
                                  {!isPrimaryOwner && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => void handleForceUserPasswordReset(u)}
                                        className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold cursor-pointer"
                                      >
                                        إعادة توثيق
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => void handleRevokeUserSession(u)}
                                        className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold cursor-pointer"
                                      >
                                        إنهاء الجلسة
                                      </button>
                                      <button
                                        type="button"
                                        data-testid={`owner-delete-user-${u.uid}`}
                                        onClick={() => setDeleteUserTarget(u)}
                                        className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer inline-flex items-center gap-1"
                                        title={`مسح المستخدم ${u.fullName || u.email}`}
                                      >
                                        <Trash2 className="w-3 h-3" />
                                        <span>مسح</span>
                                      </button>
                                    </>
                                  )}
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
        )}

        {/* TAB 7: Security Policy & Owner Password Change */}
        {activeTab === 'security' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
            {isOwnerSuperAdmin && (
              <OwnerRequestAlertSettingsCard
                prefs={requestAlertPrefs || DEFAULT_OWNER_REQUEST_ALERT_PREFS}
                onChangePrefs={onChangeRequestAlertPrefs || (() => {})}
                onTestAlert={onTestRequestAlert || (() => {})}
                onNotify={onNotify}
              />
            )}
            {onChangeOwnerUsername && (
              <OwnerCredentialsCard
                ownerUsername={ownerUsername || ownerVault.username}
                hasPasswordProvider={ownerHasPasswordProvider}
                onChangeOwnerPassword={onChangeOwnerPassword}
                onChangeOwnerUsername={onChangeOwnerUsername}
              />
            )}
            {/* Global Security Policy */}
            <form
              onSubmit={(e) => void handleSaveSecurityPolicy(e)}
              className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-4"
            >
              <div className="flex items-center gap-2 font-extrabold text-sm text-slate-900 dark:text-slate-100">
                <Shield className="w-4 h-4 text-blue-600" />
                <span>سياسة الأمان العامة للتطبيق</span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    القفل التلقائي عند الخمول (دقيقة)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={240}
                    value={policyDraft.idleTimeoutMinutes}
                    onChange={(e) =>
                      setPolicyDraft((p) => ({
                        ...p,
                        idleTimeoutMinutes: Math.max(1, Number(e.target.value) || 15),
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    الحد الأقصى لمحاولات الدخول الفاشلة
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={policyDraft.maxFailedAttempts}
                    onChange={(e) =>
                      setPolicyDraft((p) => ({
                        ...p,
                        maxFailedAttempts: Math.max(1, Math.min(20, Number(e.target.value) || 5)),
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    مدة الانتظار بعد الخطأ (دقيقة)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={policyDraft.lockoutMinutes}
                    onChange={(e) => {
                      const raw = e.target.value === '' ? 0 : Number(e.target.value);
                      setPolicyDraft((p) => ({
                        ...p,
                        lockoutMinutes: Math.max(0, Math.min(120, Number.isFinite(raw) ? raw : 0)),
                      }));
                    }}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg tabular-nums"
                  />
                  <div className="text-[10px] text-slate-500 mt-1">
                    ضع <strong>0</strong> لتعطيل مؤقت الانتظار المحلي تماماً.
                  </div>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    الحد الأدنى لطول كلمة المرور
                  </label>
                  <input
                    type="number"
                    min={6}
                    max={32}
                    value={policyDraft.minPasswordLength}
                    onChange={(e) =>
                      setPolicyDraft((p) => ({
                        ...p,
                        minPasswordLength: Math.max(6, Number(e.target.value) || 8),
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg tabular-nums"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={policyDraft.requireStrongPassword}
                  onChange={(e) =>
                    setPolicyDraft((p) => ({
                      ...p,
                      requireStrongPassword: e.target.checked,
                    }))
                  }
                  className="w-4 h-4 rounded text-blue-600"
                />
                <span>إلزام بكلمة مرور قوية (أحرف كبيرة وصغيرة + رقم + رمز خاص)</span>
              </label>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>حفظ سياسة الأمان</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearLoginLockoutState();
                    onNotify?.('تم رفع القفل المؤقت عن هذا الجهاز بنجاح.', 'success');
                  }}
                  className="inline-flex items-center gap-2 px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold rounded-xl cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>رفع القفل المؤقت عن هذا الجهاز</span>
                </button>
              </div>
            </form>

            {/* Active Owner Sessions & Security Alerts */}
            <div className="space-y-5">
              {/* Read-only Single-Owner Protection Notice */}
              <div className="bg-emerald-50 dark:bg-emerald-950/30 rounded-xl border border-emerald-200 dark:border-emerald-800 p-4 space-y-1.5">
                <div className="font-extrabold text-sm text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>حماية المالك الواحد مفعّلة على مستوى الخادم</span>
                </div>
                <p className="text-[11px] text-emerald-800 dark:text-emerald-300 leading-relaxed">
                  الوصول لهذه اللوحة محصور في حساب واحد موثّق فقط ولا يمكن تغييره أو إضافة مالك ثانٍ من داخل الواجهة. أي تعديل يتطلب تحديث ملف الإعدادات وقواعد Firestore يدوياً. كما يتم قفل الجلسة تلقائياً بعد 15 دقيقة من عدم النشاط.
                </p>
              </div>

              {/* Active Owner Sessions */}
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-extrabold text-sm flex items-center gap-2">
                    <Laptop className="w-4 h-4 text-blue-600" />
                    <span>الجلسات النشطة ({formatNumber(ownerSessions.filter((s) => s.active).length)})</span>
                  </div>
                  {onTerminateAllOwnerSessions && ownerSessions.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const run = () => void onTerminateAllOwnerSessions();
                        if (onRequestOwnerReauth) {
                          onRequestOwnerReauth(
                            'إنهاء جميع الجلسات الأخرى',
                            'سيتم إخراج جميع الأجهزة الأخرى وإلزامها بإعادة تسجيل الدخول.',
                            run
                          );
                        } else {
                          run();
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] cursor-pointer"
                    >
                      إنهاء جميع الجلسات
                    </button>
                  )}
                </div>

                {ownerSessions.length === 0 ? (
                  <p className="text-slate-400 text-[11px] py-3">لا توجد جلسات مسجلة حالياً.</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto">
                    {ownerSessions.map((sess) => {
                      const isCurrent = sess.id === currentOwnerSessionId;
                      return (
                        <div key={sess.id} className="py-2.5 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                              <span className="truncate">{sess.deviceSummary || 'متصفح ويب'}</span>
                              {isCurrent && (
                                <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                                  هذه الجلسة
                                </span>
                              )}
                              {!sess.active && (
                                <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold">
                                  منتهية
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-500 mt-0.5 tabular-nums">
                              بدأ: {formatDateTimeArabic(sess.startedAt)} · آخر نشاط: {formatDateTimeArabic(sess.lastActiveAt)}
                            </div>
                          </div>
                          {sess.active && !isCurrent && onTerminateOwnerSession && (
                            <button
                              type="button"
                              onClick={() => void onTerminateOwnerSession(sess.id)}
                              className="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 font-bold text-[10px] cursor-pointer shrink-0"
                            >
                              إنهاء
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Unauthorized Access Alerts */}
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
                <div className="font-extrabold text-sm flex items-center gap-2 text-amber-800 dark:text-amber-300">
                  <ShieldAlert className="w-4 h-4 text-amber-600" />
                  <span>تنبيهات محاولات الوصول غير المصرح ({formatNumber(securityAlerts.filter((a) => !a.acknowledged).length)})</span>
                </div>
                {securityAlerts.length === 0 ? (
                  <p className="text-slate-400 text-[11px] py-3">لم تُرصد أي محاولات وصول غير مصرح بها.</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto">
                    {securityAlerts.map((alert) => (
                      <div key={alert.id} className="py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                            <span>{alert.reason || 'محاولة وصول غير مصرح بها'}</span>
                            {!alert.acknowledged && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                                جديد
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-500 mt-0.5 tabular-nums">
                            {alert.actorEmail ? `الحساب: ${alert.actorEmail} · ` : ''}
                            {alert.attemptedPath ? `المسار: ${alert.attemptedPath} · ` : ''}
                            {formatDateTimeArabic(alert.timestamp)}
                          </div>
                        </div>
                        {!alert.acknowledged && onAcknowledgeSecurityAlert && (
                          <button
                            type="button"
                            onClick={() => void onAcknowledgeSecurityAlert(alert.id)}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-[10px] cursor-pointer shrink-0"
                          >
                            تم الاطلاع
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 8: Global Announcements */}
        {activeTab === 'announcements' && (
          <div className="max-w-2xl text-xs">
            <form
              onSubmit={(e) => void handleSaveAnnouncement(e)}
              className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3"
            >
              <div className="font-extrabold text-sm flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-blue-600" />
                <span>رسالة إعلان عامة لكل المستخدمين</span>
              </div>
              <label className="flex items-center gap-2 font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={announcementDraft.enabled}
                  onChange={(e) =>
                    setAnnouncementDraft((a) => ({ ...a, enabled: e.target.checked }))
                  }
                  className="w-4 h-4 rounded text-blue-600"
                />
                <span>تفعيل عرض الإعلان خلال الفترة المحددة</span>
              </label>
              <textarea
                rows={3}
                value={announcementDraft.message}
                onChange={(e) =>
                  setAnnouncementDraft((a) => ({ ...a, message: e.target.value }))
                }
                placeholder="مثال: يتوفر تحديث جديد أو يرجى مراجعة موعد تجديد الاشتراك..."
                className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="block font-bold mb-1">من تاريخ</label>
                  <input
                    type="date"
                    value={announcementDraft.startDate}
                    onChange={(e) =>
                      setAnnouncementDraft((a) => ({ ...a, startDate: e.target.value }))
                    }
                    className="w-full px-2 py-1.5 border border-slate-200 dark:border-slate-700 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">إلى تاريخ</label>
                  <input
                    type="date"
                    value={announcementDraft.endDate}
                    onChange={(e) =>
                      setAnnouncementDraft((a) => ({ ...a, endDate: e.target.value }))
                    }
                    className="w-full px-2 py-1.5 border border-slate-200 dark:border-slate-700 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">الأهمية</label>
                  <select
                    value={announcementDraft.tone || 'info'}
                    onChange={(e) =>
                      setAnnouncementDraft((a) => ({
                        ...a,
                        tone: e.target.value as AnnouncementConfig['tone'],
                      }))
                    }
                    className="w-full px-2 py-1.5 border border-slate-200 dark:border-slate-700 rounded-lg font-bold"
                  >
                    <option value="info">إعلان معلوماتي</option>
                    <option value="warning">تنبيه</option>
                    <option value="urgent">عاجل</option>
                  </select>
                </div>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>حفظ الإعلان</span>
              </button>
            </form>
          </div>
        )}

        {/* TAB 9: Owner Login History & Private Audit Log */}
        {activeTab === 'audit' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
              <div className="font-extrabold text-sm">
                سجل دخول حساب المالك ({formatNumber(ownerVault.loginHistory.length)})
              </div>
              <div className="max-h-96 overflow-auto divide-y divide-slate-100 dark:divide-slate-800">
                {ownerVault.loginHistory.map((h) => (
                  <div key={h.id} className="py-2 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">{h.deviceSummary}</div>
                      <div className="text-[11px] text-slate-500">
                        {h.outcome === 'success'
                          ? 'دخول ناجح'
                          : h.outcome === 'password_changed'
                            ? 'تغيير كلمة المرور'
                            : h.outcome === 'locked'
                              ? 'محظور (قفل مؤقت)'
                              : 'محاولة فاشلة'}
                      </div>
                    </div>
                    <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                      {formatDateTimeArabic(h.timestamp)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
              <div className="font-extrabold text-sm">
                سجل التدقيق الخاص بالمالك ({formatNumber(ownerAuditLogs.length)})
              </div>
              <div className="max-h-96 overflow-auto divide-y divide-slate-100 dark:divide-slate-800">
                {ownerAuditLogs.map((a) => (
                  <div key={a.id} className="py-2 flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        {a.target} · {a.details}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {a.actor} ({a.action})
                      </div>
                    </div>
                    <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                      {formatDateTimeArabic(a.timestamp)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB: Orders & Converted Clients (Separated standalone pages) */}
        {(activeTab === 'orders' || activeTab === 'converted_clients') && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
            <OwnerOrdersTab
              requests={subscriptionRequests}
              clients={platformClients}
              plans={(marketingSiteConfig?.plans || []) as MarketingPlanItem[]}
              onUpdateRequest={
                onUpdateSubscriptionRequest || (async () => {})
              }
              onDeleteRequest={async (reqId) => {
                const del = onDeleteSubscriptionRequest || (async () => {});
                if (onRequestOwnerReauth) {
                  onRequestOwnerReauth(
                    'حذف طلب اشتراك',
                    'سيتم حذف طلب الاشتراك نهائياً. يرجى تأكيد هويتك أولاً.',
                    () => del(reqId)
                  );
                  return;
                }
                await del(reqId);
              }}
              onConvertToClient={
                onConvertRequestToClient || (async () => {})
              }
              onNotify={onNotify}
              legalContractDoc={legalDocuments?.saas_contract}
              legalAcceptances={legalAcceptances}
              siteConfig={marketingSiteConfig}
              businessProfiles={businessProfiles}
              onUpdateClientProfile={onUpdateClientProfile}
              lifecycleData={lifecycleData}
              onUpdateLifecycleData={onUpdateLifecycleData}
              ownerVault={ownerVault}
              storeState={storeState}
              platformControl={platformControl}
              onExecuteTenantReset={onExecuteTenantReset}
              onRestoreTenantBackup={onRestoreTenantBackup}
              onAppendAudit={onAppendOwnerAudit}
              onAddDirectClient={onAddDirectClient}
              onOpenQuickTrial={() => setQuickTrialOpen(true)}
              onRequestOwnerReauth={onRequestOwnerReauth}
              onEnterClient={onEnterClient}
              ownerAuditLogs={ownerAuditLogs}
              cloudUsers={cloudUsers}
              trustedNowMs={trustedNowMs}
              onSaveClientRecord={onSaveClientRecord}
              onDeleteClientRecord={onDeleteClientRecord}
              focusedRequestId={focusedRequestId}
              onClearFocusedRequest={() => {
                setFocusedRequestId(null);
                onClearRequestNavCommand?.();
              }}
              lockedSubView={activeTab === 'converted_clients' ? 'clients' : 'requests'}
              onOpenConvertedClientsPage={() => setActiveTab('converted_clients')}
            />
          </div>
        )}

        {/* TAB: Site CMS (Phase 21) */}
        {activeTab === 'site' && marketingSiteConfig && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
            <OwnerSiteCmsTab
              config={marketingSiteConfig}
              darkMode={darkMode}
              onSaveConfig={
                onSaveMarketingSiteConfig || (async (next) => next)
              }
              onNotify={onNotify}
              onOpenPublicSite={onOpenPublicSite}
            />
          </div>
        )}

        {/* TAB: Legal Documents & Versions (Phase 22) */}
        {activeTab === 'legal' && legalDocuments && (
          <OwnerLegalTab
            legalDocuments={legalDocuments}
            legalAcceptances={legalAcceptances}
            ownerUsername={ownerVault.username}
            onSaveLegalDocument={onSaveLegalDocument || (async () => {})}
            onNotify={onNotify}
          />
        )}

        {/* TAB: Adaptive Business Profiles (Phase 24) */}
        {activeTab === 'activities' && (
          <OwnerActivitiesTab
            profiles={businessProfiles}
            activeTenantProfileId={activeTenantProfileId}
            onSaveProfiles={onSaveBusinessProfiles || (async () => {})}
            onSelectTenantProfile={onSelectTenantProfile}
            onNotify={onNotify}
          />
        )}

        {/* TAB: Phase 45-B1 i18n Coverage & Key Parity Audit */}
        {activeTab === 'i18n' && (
          <React.Suspense
            fallback={
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center text-xs font-bold text-slate-500">
                {tUi('loading.title')}
              </div>
            }
          >
            <OwnerI18nAuditTab />
          </React.Suspense>
        )}

        {/* TAB: Owner Reports, Archive, Scheduler & Instant Alerts (Phase 35, strictly lazy-loaded) */}
        {activeTab === 'reports' && isOwnerSuperAdmin && (
          <React.Suspense
            fallback={
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center text-xs font-bold text-slate-500">
                جارٍ تحميل تقارير المالك...
              </div>
            }
          >
            <OwnerReportsTab
              clients={platformClients}
              trustedNowMs={trustedNowMs}
              defaultSupportPhone={platformControl.branding.supportPhone}
              onBack={() => setActiveTab('dashboard')}
              onNotify={onNotify}
              onAppendOwnerAudit={onAppendOwnerAudit}
            />
          </React.Suspense>
        )}
        </div>
      </div>

      <ConfirmModal
        open={confirmRestoreBranding}
        title="استعادة الهوية الافتراضية"
        message="هل تريد استعادة اسم التطبيق والألوان والشعار الافتراضي وإلغاء التخصيصات الحالية؟"
        confirmLabel="استعادة الافتراضي"
        onConfirm={() => void handleRestoreDefaultBranding()}
        onCancel={() => setConfirmRestoreBranding(false)}
      />

      <ConfirmModal
        open={confirmForceLogoutAll}
        title="إجبار تسجيل خروج الجميع"
        message="سيتم إنهاء جلسات كافة المدراء والموظفين على جميع الأجهزة فوراً ومطالبتهم بإعادة الدخول."
        confirmLabel="إجبار الخروج للجميع"
        onConfirm={() => void handleForceLogoutAllUsers()}
        onCancel={() => setConfirmForceLogoutAll(false)}
      />

      <ConfirmModal
        open={confirmClearDemo}
        title="تنظيف البيانات التجريبية"
        message="سيتم تصفير الأصناف والفواتير والعملاء والحسابات لتسليم النظام نظيفاً للعميل مع بقاء الإعدادات والهوية."
        confirmLabel="تنظيف البيانات الآن"
        onConfirm={() => {
          setConfirmClearDemo(false);
          onClearDemoData();
        }}
        onCancel={() => setConfirmClearDemo(false)}
      />

      <QuickTrialClientModal
        open={quickTrialOpen}
        businessProfiles={businessProfiles}
        onClose={() => setQuickTrialOpen(false)}
        onCreated={(client) => {
          onQuickTrialClientCreated?.(client);
          setActiveTab('orders');
        }}
        onNotify={onNotify}
      />

      <OwnerUserPasswordModal
        open={userPasswordModal.open}
        mode={userPasswordModal.mode}
        targetUser={userPasswordModal.targetUser}
        onClose={() =>
          setUserPasswordModal((prev) => ({ ...prev, open: false, targetUser: null }))
        }
        onSuccess={(msg) => onNotify?.(msg, 'success')}
      />

      <ConfirmModal
        open={Boolean(deleteUserTarget)}
        title="تأكيد مسح المستخدم نهائياً"
        message={`هل أنت متأكد من مسح المستخدم "${deleteUserTarget?.fullName || ''}" (${deleteUserTarget?.email || ''}) نهائياً؟ سيتم حذفه من قاعدة البيانات ومحاولة حذفه من Firebase Authentication لإتاحة إعادة استخدام البريد الإلكتروني مرة أخرى. لا يمكن التراجع عن هذا الإجراء.`}
        confirmLabel={deletingUserBusy ? 'جاري المسح...' : 'نعم، مسح المستخدم'}
        danger
        onConfirm={() => {
          if (!deletingUserBusy) void handleConfirmDeleteUser();
        }}
        onCancel={() => {
          if (!deletingUserBusy) setDeleteUserTarget(null);
        }}
      />
    </div>
  );
};
