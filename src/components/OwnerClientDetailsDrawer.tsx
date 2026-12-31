import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldAlert,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { BusinessProfile } from '../types/businessProfile';
import { SaaSClientRecord } from '../types/marketing';
import {
  BoundRenewalCodeRecord,
  DEFAULT_PRESERVE_OPTIONS,
  DeliveryChecklistState,
  ProvisionedClientAccount,
  ScreenPresetRecord,
  TenantLifecycleData,
  TenantPreserveOptions,
  TenantResetBackupRecord,
  TenantScreenConfig,
} from '../types/phase25';
import {
  LicensePlan,
  OwnerVaultState,
  PlatformControlState,
} from '../types/platform';
import { StoreState, UserRole } from '../types/store';
import { PLAN_LABELS_AR } from '../utils/platformControl';
import {
  applyScreenPreset,
  buildWhatsAppCredentialsMessage,
  computeResetItemCounts,
  createCustomScreenPreset,
  createProvisionedAccountRecord,
  evaluateDeliveryChecklist,
  generateStrongTempPassword,
  getEnabledScreensCount,
  getLatestActiveBackupForTenant,
  getOrCreateTenantScreenConfig,
  isStoreEmptyForOnboarding,
  issueBoundRenewalCode,
  resolveBoundCodeEffectiveStatus,
  SCREEN_SECTIONS,
  TENANT_SCREEN_CATALOG,
  toggleTenantScreenSection,
  toggleTenantScreenTab,
  validateResetConfirmation,
} from '../utils/tenantLifecycle';
import {
  deleteCustomScreenPreset,
  saveBoundRenewalCode,
  saveCustomScreenPreset,
  saveDeliveryChecklistState,
  saveProvisionedAccount,
  saveTenantScreenConfig,
} from '../services/tenantLifecycleSync';
import {
  loadTenantCustomizationFromCloud,
  saveTenantCustomization,
} from '../services/tenantCustomizationSync';
import { TenantCustomizationConfig } from '../types/tenantCustomization';
import { createDefaultTenantCustomization } from '../utils/tenantCustomization';
import {
  provisionEmailPasswordAccount,
  writeProvisionedUserProfile,
} from '../services/userPasswordService';

type DrawerTab = 'checklist' | 'screens' | 'account' | 'codes' | 'reset';

interface OwnerClientDetailsDrawerProps {
  client: SaaSClientRecord;
  lifecycleData: TenantLifecycleData;
  onUpdateLifecycleData: (next: TenantLifecycleData) => void;
  ownerVault: OwnerVaultState;
  storeState: StoreState;
  platformControl: PlatformControlState;
  businessProfiles: BusinessProfile[];
  onExecuteTenantReset: (params: {
    client: SaaSClientRecord;
    preserveOptions: TenantPreserveOptions;
  }) => Promise<void>;
  onRestoreTenantBackup: (
    client: SaaSClientRecord,
    backup: TenantResetBackupRecord
  ) => Promise<void>;
  onAppendAudit: (action: string, target: string, details: string) => Promise<void>;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
  onRequestOwnerReauth?: (
    actionTitle: string,
    actionDescription: string,
    onConfirmed: () => Promise<void> | void
  ) => void;
  onClose: () => void;
  initialTab?: DrawerTab;
}

const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'مدير العميل',
  accountant: 'محاسب',
  cashier: 'كاشير',
  warehouse: 'أمين مخزن',
};

const CODE_STATUS_META: Record<BoundRenewalCodeRecord['status'], { label: string; cls: string }> = {
  generated: { label: 'جاهز للاستخدام', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800' },
  used: { label: 'مستخدم', cls: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800' },
  cancelled: { label: 'ملغى', cls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800' },
  expired: { label: 'منتهي الصلاحية', cls: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800' },
};

const PRESERVE_LABELS: { key: keyof TenantPreserveOptions; label: string }[] = [
  { key: 'invoiceDesign', label: 'تصميم وقوالب الفاتورة' },
  { key: 'logoIdentity', label: 'الشعار وهوية المتجر' },
  { key: 'enabledModules', label: 'الوحدات والشاشات المفعلة' },
  { key: 'businessProfile', label: 'ملف النشاط (Business Profile)' },
  { key: 'packageSettings', label: 'إعدادات وحدود الباقة' },
  { key: 'subscriptionData', label: 'بيانات الاشتراك والترخيص' },
];

export const OwnerClientDetailsDrawer: React.FC<OwnerClientDetailsDrawerProps> = ({
  client,
  lifecycleData,
  onUpdateLifecycleData,
  ownerVault,
  storeState,
  platformControl,
  onExecuteTenantReset,
  onRestoreTenantBackup,
  onAppendAudit,
  onNotify,
  onRequestOwnerReauth,
  onClose,
  initialTab = 'checklist',
}) => {
  const [tab, setTab] = useState<DrawerTab>(initialTab);
  const [busy, setBusy] = useState(false);

  // Screens state — Phase 39: Single source of truth is tenantCustomization.hiddenTabs (cloud-first)
  const [canonicalCfg, setCanonicalCfg] = useState<TenantCustomizationConfig>(() =>
    createDefaultTenantCustomization(client.id)
  );
  const [loadingCanonical, setLoadingCanonical] = useState(true);
  const legacyMetaConfig = useMemo<TenantScreenConfig>(
    () =>
      getOrCreateTenantScreenConfig(
        lifecycleData.screenConfigs,
        client.id
      ),
    [lifecycleData.screenConfigs, client.id]
  );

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
  }, [client.id]);

  // Derived view object for existing UI rendering (hiddenTabs ALWAYS comes from customization!)
  const screenConfig = useMemo<TenantScreenConfig>(
    () => ({
      ...legacyMetaConfig,
      tenantId: client.id,
      hiddenTabs: canonicalCfg.hiddenTabs,
      appliedPresetId: canonicalCfg.appliedPresetId,
      updatedAt: canonicalCfg.updatedAt,
      updatedBy: canonicalCfg.updatedBy,
    }),
    [legacyMetaConfig, canonicalCfg, client.id]
  );
  const [maxAllowedScreensInput, setMaxAllowedScreensInput] = useState<string>(
    legacyMetaConfig.maxAllowedScreens ? String(legacyMetaConfig.maxAllowedScreens) : ''
  );
  const [newPresetName, setNewPresetName] = useState('');
  const [newPresetDesc, setNewPresetDesc] = useState('');
  const [showSavePreset, setShowSavePreset] = useState(false);

  // Account provisioning state
  const tenantAccounts = useMemo(
    () => lifecycleData.provisionedAccounts.filter((a) => a.tenantId === client.id),
    [lifecycleData.provisionedAccounts, client.id]
  );
  const [accEmail, setAccEmail] = useState(client.email || '');
  const [accUsername, setAccUsername] = useState(
    (client.email || client.storeName)
      .split('@')[0]
      .replace(/[^a-zA-Z0-9._-]/g, '')
      .toLowerCase()
      .slice(0, 20) || 'client_admin'
  );
  const [accFullName, setAccFullName] = useState(client.contactName || '');
  const [accRole, setAccRole] = useState<UserRole>('admin');
  const [accTempPwd, setAccTempPwd] = useState(() => generateStrongTempPassword(12));
  const [showTempPwd, setShowTempPwd] = useState(true);
  const [oneTimeReveal, setOneTimeReveal] = useState<{
    email: string;
    username: string;
    tempPassword: string;
    accountId: string;
  } | null>(null);
  const [editingEmailAccountId, setEditingEmailAccountId] = useState<string | null>(null);
  const [editingEmailValue, setEditingEmailValue] = useState('');

  // Bound codes state
  const tenantCodes = useMemo(
    () =>
      lifecycleData.boundCodes
        .filter((c) => c.tenantId === client.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [lifecycleData.boundCodes, client.id]
  );
  const [codeEmail, setCodeEmail] = useState(
    tenantAccounts[0]?.email || client.email || ''
  );
  const [codeDurationDays, setCodeDurationDays] = useState<number>(30);
  const [codePlan, setCodePlan] = useState<Exclude<LicensePlan, 'lifetime'>>('monthly');
  const [codeUnusedExpiryDays, setCodeUnusedExpiryDays] = useState<number>(14);
  const [codeNote, setCodeNote] = useState('');
  const [generatedPlainCode, setGeneratedPlainCode] = useState<string | null>(null);

  // Yellow Reset modal state
  const [showResetModal, setShowResetModal] = useState(false);
  const [preserveOptions, setPreserveOptions] = useState<TenantPreserveOptions>({
    ...DEFAULT_PRESERVE_OPTIONS,
  });
  const [confirmClientName, setConfirmClientName] = useState('');
  const [confirmWord, setConfirmWord] = useState('');
  const [ownerPasswordInput, setOwnerPasswordInput] = useState('');
  const [resetError, setResetError] = useState<string | null>(null);

  const wipeCounts = useMemo(() => computeResetItemCounts(storeState), [storeState]);
  const latestBackup = useMemo(
    () => getLatestActiveBackupForTenant(lifecycleData.backups, client.id),
    [lifecycleData.backups, client.id]
  );
  const storeIsEmpty = useMemo(() => isStoreEmptyForOnboarding(storeState), [storeState]);

  const checklistEval = useMemo(
    () =>
      evaluateDeliveryChecklist({
        client,
        screenConfig: lifecycleData.screenConfigs[client.id],
        brandingStoreName: platformControl.branding.storeName,
        brandingLogoUrl: platformControl.branding.logoUrl,
        provisionedAccounts: lifecycleData.provisionedAccounts,
        storeIsEmptyOfDemo: storeIsEmpty,
        checklistState: lifecycleData.deliveryChecklists[client.id],
      }),
    [client, lifecycleData, platformControl.branding, storeIsEmpty]
  );

  const appUrl =
    typeof window !== 'undefined' ? window.location.origin : 'https://app.almakhzan.local';
  const todayIso = new Date().toISOString().slice(0, 10);

  // --- Handlers: Screens (writes ONLY to customization.hiddenTabs + auto-syncs mirror) ---
  const handleApplyConfig = async (nextConfig: TenantScreenConfig, logMsg: string) => {
    if (loadingCanonical) {
      onNotify('يرجى انتظار تحميل أحدث نسخة من السحابة أولاً.', 'info');
      return;
    }
    setBusy(true);
    try {
      const res = await saveTenantCustomization(
        {
          ...canonicalCfg,
          tenantId: client.id,
          hiddenTabs: nextConfig.hiddenTabs,
          appliedPresetId: nextConfig.appliedPresetId,
          landingScreen:
            canonicalCfg.landingScreen !== 'home' &&
            nextConfig.hiddenTabs.includes(canonicalCfg.landingScreen)
              ? 'home'
              : canonicalCfg.landingScreen,
          migratedScreens: true,
          updatedBy: 'صاحب التطبيق',
        },
        {
          prev: canonicalCfg,
          tenantName: client.storeName,
          actor: 'صاحب التطبيق',
          action: 'update',
          customSummary: logMsg,
        },
        {
          expectedVersion: canonicalCfg.version,
          expectedUpdatedAt: canonicalCfg.updatedAt,
          maxAllowedScreens: nextConfig.maxAllowedScreens ?? legacyMetaConfig.maxAllowedScreens,
          clearLocalAfterCloudSave: true,
        }
      );

      if (res.conflict && res.cloudConfig) {
        setCanonicalCfg(res.cloudConfig);
        onNotify(
          'تم تعديل صلاحيات هذا العميل من متصفح آخر — تم تحديث العرض لأحدث نسخة سحابية لمنع الكتابة فوقها.',
          'error'
        );
        return;
      }

      setCanonicalCfg(res.saved);
      onUpdateLifecycleData({
        ...lifecycleData,
        screenConfigs: {
          ...lifecycleData.screenConfigs,
          [client.id]: {
            tenantId: client.id,
            hiddenTabs: res.saved.hiddenTabs,
            appliedPresetId: res.saved.appliedPresetId,
            maxAllowedScreens: nextConfig.maxAllowedScreens ?? legacyMetaConfig.maxAllowedScreens,
            updatedAt: res.saved.updatedAt,
            updatedBy: res.saved.updatedBy,
          },
        },
      });
      await onAppendAudit('tenant_screens_updated', client.storeName, logMsg);
      onNotify(logMsg, 'success');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleScreen = async (tabId: typeof TENANT_SCREEN_CATALOG[number]['tab']) => {
    const res = toggleTenantScreenTab(screenConfig, tabId);
    if (!res.ok) {
      onNotify(res.errorMessage || 'تعذر تعديل هذه الشاشة', 'error');
      return;
    }
    const label = TENANT_SCREEN_CATALOG.find((x) => x.tab === tabId)?.label || tabId;
    await handleApplyConfig(res.config, `تحديث ظهور شاشة "${label}" للعميل "${client.storeName}"`);
  };

  const handleToggleSection = async (sectionId: typeof SCREEN_SECTIONS[number]['id'], enable: boolean) => {
    const res = toggleTenantScreenSection(screenConfig, sectionId, enable);
    if (!res.ok) {
      onNotify(res.errorMessage || 'تعذر تعديل القسم', 'error');
      return;
    }
    const secLabel = SCREEN_SECTIONS.find((s) => s.id === sectionId)?.label || sectionId;
    await handleApplyConfig(
      res.config,
      `${enable ? 'تفعيل' : 'إخفاء'} قسم "${secLabel}" للعميل "${client.storeName}"`
    );
  };

  const handleApplyPreset = async (preset: ScreenPresetRecord) => {
    const res = applyScreenPreset(screenConfig, preset);
    if (!res.ok) {
      onNotify(res.errorMessage || 'تعذر تطبيق القالب', 'error');
      return;
    }
    await handleApplyConfig(res.config, `تطبيق قالب الشاشات "${preset.name}" للعميل "${client.storeName}"`);
  };

  const handleSaveCustomPreset = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = createCustomScreenPreset(newPresetName, newPresetDesc, screenConfig.hiddenTabs);
    if (!res.ok || !res.preset) {
      onNotify(res.errorMessage || 'تعذر حفظ القالب', 'error');
      return;
    }
    const updated = await saveCustomScreenPreset(res.preset);
    onUpdateLifecycleData(updated);
    setNewPresetName('');
    setNewPresetDesc('');
    setShowSavePreset(false);
    await onAppendAudit('screen_preset_saved', res.preset.name, `حفظ قالب شاشات مخصص (${res.preset.hiddenTabs.length} شاشة مخفية)`);
    onNotify(`تم حفظ القالب المخصص "${res.preset.name}" لإعادة استخدامه مع أي عميل.`, 'success');
  };

  const handleSaveScreenCap = async () => {
    const parsed = Number(maxAllowedScreensInput.trim());
    const cap = Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : undefined;
    setBusy(true);
    try {
      // maxAllowedScreens lives on screenConfigs while hiddenTabs remains strictly mirrored from canonicalCfg
      const updated = await saveTenantScreenConfig({
        ...legacyMetaConfig,
        tenantId: client.id,
        hiddenTabs: canonicalCfg.hiddenTabs,
        appliedPresetId: canonicalCfg.appliedPresetId,
        maxAllowedScreens: cap,
        updatedAt: new Date().toISOString(),
        updatedBy: 'صاحب التطبيق',
      });
      onUpdateLifecycleData(updated);
      const msg = cap
        ? `تعيين حد أقصى ${cap} شاشة لباقة "${client.storeName}"`
        : `إزالة الحد الأقصى للشاشات لـ "${client.storeName}"`;
      await onAppendAudit('tenant_screens_updated', client.storeName, msg);
      onNotify(msg, 'success');
    } finally {
      setBusy(false);
    }
  };

  // --- Handlers: Account Provisioning ---
  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await createProvisionedAccountRecord({
        tenantId: client.id,
        email: accEmail,
        username: accUsername,
        fullName: accFullName || client.contactName,
        role: accRole,
        plainTempPassword: accTempPwd,
        existingTenantAccountsCount: tenantAccounts.filter((a) => a.active).length,
        maxUsers: client.maxUsers,
        createdBy: `صاحب التطبيق (${ownerVault.username})`,
      });
      if (!res.ok || !res.account || !res.oneTimePlainPassword) {
        onNotify(res.errorMessage || 'تعذر إنشاء الحساب', 'error');
        return;
      }

      // Also provision Firebase Auth Email/Password via isolated secondary app (never signs out Owner!)
      // and write /users/{uid} marked provisionedByOwner so Firestore tenant rules allow immediate sign-in.
      const fbRes = await provisionEmailPasswordAccount(
        res.account.email,
        res.oneTimePlainPassword
      );
      if (fbRes.ok && fbRes.uid) {
        const profileRes = await writeProvisionedUserProfile(fbRes.uid, {
          email: res.account.email,
          fullName: res.account.fullName,
          tenantId: client.id,
          username: res.account.username,
          role: res.account.role,
          mustChangePassword: true,
        });
        if (!profileRes.ok) {
          onNotify(profileRes.message, 'info');
        }
      } else if (!fbRes.ok) {
        onNotify(
          `تم إنشاء السجل في قائمة السماح المشفرة، مع ملاحظة Firebase Auth: ${fbRes.message}`,
          'info'
        );
      }

      const updated = await saveProvisionedAccount(res.account);
      onUpdateLifecycleData(updated);
      setOneTimeReveal({
        email: res.account.email,
        username: res.account.username,
        tempPassword: res.oneTimePlainPassword,
        accountId: res.account.id,
      });
      setCodeEmail(res.account.email);
      setAccTempPwd(generateStrongTempPassword(12));
      await onAppendAudit(
        'client_account_created',
        client.storeName,
        `إنشاء حساب دخول (${res.account.email} / @${res.account.username} / ${ROLE_LABELS[res.account.role]}) — كلمة مرور مؤقتة مشفرة وإجبار تغييرها عند أول دخول`
      );
      onNotify('تم إنشاء حساب العميل وتشفير كلمة المرور المؤقتة. انسخها الآن لأنها تظهر مرة واحدة فقط.', 'success');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyCredentialsWhatsApp = async (
    email: string,
    username: string,
    tempPassword: string,
    accountId: string
  ) => {
    const msg = buildWhatsAppCredentialsMessage({
      storeName: client.storeName,
      appUrl,
      email,
      username,
      tempPassword,
    });
    try {
      await navigator.clipboard.writeText(msg);
      const nowIso = new Date().toISOString();
      const targetAcc = lifecycleData.provisionedAccounts.find((a) => a.id === accountId);
      let updatedData = lifecycleData;
      if (targetAcc) {
        updatedData = await saveProvisionedAccount({ ...targetAcc, credentialsSentAt: nowIso });
      }
      const nextChecklist: DeliveryChecklistState = {
        tenantId: client.id,
        credentialsSent: true,
        credentialsSentAt: nowIso,
        updatedAt: nowIso,
      };
      updatedData = await saveDeliveryChecklistState(nextChecklist);
      onUpdateLifecycleData(updatedData);
      onNotify('تم نسخ رسالة بيانات الدخول الجاهزة لواتساب وتم تأشير "تم إرسال بيانات الدخول".', 'success');
    } catch {
      onNotify('تعذر النسخ التلقائي — حدد النص وانسخه يدوياً.', 'error');
    }
  };

  const handleToggleAccountActive = async (acc: ProvisionedClientAccount) => {
    const nextAcc: ProvisionedClientAccount = {
      ...acc,
      active: !acc.active,
      sessionVersion: (acc.sessionVersion || 1) + 1,
      updatedAt: new Date().toISOString(),
    };
    const updated = await saveProvisionedAccount(nextAcc);
    onUpdateLifecycleData(updated);
    await onAppendAudit(
      nextAcc.active ? 'client_account_enabled' : 'client_account_disabled',
      acc.email,
      `${nextAcc.active ? 'تفعيل' : 'تعطيل'} حساب العميل "${client.storeName}"`
    );
    onNotify(nextAcc.active ? 'تم تفعيل الحساب.' : 'تم تعطيل الحساب وإنهاء جلساته النشطة.', 'info');
  };

  const handleResetAccountTempPassword = async (acc: ProvisionedClientAccount) => {
    const newTemp = generateStrongTempPassword(12);
    const res = await createProvisionedAccountRecord({
      tenantId: acc.tenantId,
      email: acc.email,
      username: acc.username,
      fullName: acc.fullName,
      role: acc.role,
      plainTempPassword: newTemp,
      existingTenantAccountsCount: 0,
      maxUsers: 999,
      createdBy: `صاحب التطبيق (${ownerVault.username})`,
    });
    if (!res.ok || !res.account) return;
    const updatedAcc: ProvisionedClientAccount = {
      ...acc,
      tempPasswordSalt: res.account.tempPasswordSalt,
      tempPasswordHash: res.account.tempPasswordHash,
      tempPasswordIterations: res.account.tempPasswordIterations,
      mustChangePassword: true,
      sessionVersion: (acc.sessionVersion || 1) + 1,
      updatedAt: new Date().toISOString(),
    };
    const updated = await saveProvisionedAccount(updatedAcc);
    onUpdateLifecycleData(updated);
    setOneTimeReveal({
      email: updatedAcc.email,
      username: updatedAcc.username,
      tempPassword: newTemp,
      accountId: updatedAcc.id,
    });
    await onAppendAudit(
      'client_password_reset',
      updatedAcc.email,
      'إعادة تعيين كلمة مرور مؤقتة جديدة وإجبار التغيير عند الدخول القادم'
    );
    onNotify('تم توليد كلمة مرور مؤقتة جديدة وتظهر الآن لمرة واحدة فقط.', 'success');
  };

  const handleRevokeAccountSessions = async (acc: ProvisionedClientAccount) => {
    const updatedAcc: ProvisionedClientAccount = {
      ...acc,
      sessionVersion: (acc.sessionVersion || 1) + 1,
      updatedAt: new Date().toISOString(),
    };
    const updated = await saveProvisionedAccount(updatedAcc);
    onUpdateLifecycleData(updated);
    await onAppendAudit('client_sessions_revoked', acc.email, `إنهاء جميع جلسات الحساب (الإصدار #${updatedAcc.sessionVersion})`);
    onNotify('تم إبطال جميع الجلسات النشطة لهذا الحساب.', 'success');
  };

  const handleSaveAccountEmailChange = async (acc: ProvisionedClientAccount) => {
    const nextEmail = editingEmailValue.trim().toLowerCase();
    if (!nextEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
      onNotify('صيغة البريد الإلكتروني غير صحيحة.', 'error');
      return;
    }
    const updatedAcc: ProvisionedClientAccount = {
      ...acc,
      email: nextEmail,
      sessionVersion: (acc.sessionVersion || 1) + 1,
      updatedAt: new Date().toISOString(),
    };
    const updated = await saveProvisionedAccount(updatedAcc);
    onUpdateLifecycleData(updated);
    setEditingEmailAccountId(null);
    await onAppendAudit('client_email_changed', client.storeName, `تغيير البريد من ${acc.email} إلى ${nextEmail}`);
    onNotify('تم تغيير بريد الحساب بنجاح.', 'success');
  };

  // --- Handlers: Bound Codes ---
  const executeIssueBoundCode = async () => {
    setBusy(true);
    try {
      const res = await issueBoundRenewalCode({
        tenantId: client.id,
        clientName: client.storeName,
        boundEmail: codeEmail,
        durationDays: codeDurationDays,
        plan: codePlan,
        unusedExpiryDays: codeUnusedExpiryDays > 0 ? codeUnusedExpiryDays : undefined,
        note: codeNote,
      });
      if (!res.ok || !res.record || !res.plainCode) {
        onNotify(res.errorMessage || 'تعذر توليد الكود', 'error');
        return;
      }
      const updated = await saveBoundRenewalCode(res.record);
      onUpdateLifecycleData(updated);
      setGeneratedPlainCode(res.plainCode);
      setCodeNote('');
      await onAppendAudit(
        'bound_code_issued',
        client.storeName,
        `توليد كود (${res.record.codePreview}) مرتبط بالبريد ${res.record.boundEmail} لمدة ${res.record.durationDays} يوم`
      );
      onNotify('تم توليد كود التجديد المرتبط ببريد العميل بنجاح.', 'success');
    } finally {
      setBusy(false);
    }
  };

  const handleIssueBoundCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (onRequestOwnerReauth) {
      onRequestOwnerReauth(
        'توليد كود تجديد مرتبط ببريد العميل',
        `سيتم إصدار كود لمدة ${codeDurationDays} يوم مرتبط بالبريد ${codeEmail}.`,
        executeIssueBoundCode
      );
      return;
    }
    await executeIssueBoundCode();
  };

  const handleCancelBoundCode = async (code: BoundRenewalCodeRecord) => {
    const updatedRec: BoundRenewalCodeRecord = {
      ...code,
      status: 'cancelled',
      cancelledAt: new Date().toISOString(),
    };
    const updated = await saveBoundRenewalCode(updatedRec);
    onUpdateLifecycleData(updated);
    await onAppendAudit('bound_code_cancelled', client.storeName, `إلغاء الكود ${code.codePreview}`);
    onNotify('تم إلغاء الكود ولن يُقبل استخدامه بعد الآن.', 'info');
  };

  // --- Handlers: Yellow Reset ---
  const handleConfirmResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError(null);
    const conf = validateResetConfirmation({
      expectedClientName: client.storeName,
      typedClientName: confirmClientName,
      typedConfirmWord: confirmWord,
    });
    if (!conf.ok) {
      setResetError(conf.errorMessage || 'تأكيد غير مكتمل.');
      return;
    }
    const runReset = async () => {
      setBusy(true);
      try {
        await onExecuteTenantReset({ client, preserveOptions });
        setShowResetModal(false);
        setConfirmClientName('');
        setConfirmWord('');
        setOwnerPasswordInput('');
      } finally {
        setBusy(false);
      }
    };
    if (onRequestOwnerReauth) {
      onRequestOwnerReauth(
        `بدء من جديد (تصفير) — ${client.storeName}`,
        'سيتم أخذ نسخة احتياطية كاملة قبل تصفير بيانات العميل المختارة. يرجى تأكيد الهوية أولاً.',
        runReset
      );
      return;
    }
    await runReset();
  };

  const handleVerifyDeliveryReady = async () => {
    if (!checklistEval.allReady) {
      onNotify(
        `النسخة غير جاهزة بعد — البنود الناقصة: ${checklistEval.missingLabels.join('، ')}`,
        'error'
      );
      return;
    }
    const nowIso = new Date().toISOString();
    const updated = await saveDeliveryChecklistState({
      tenantId: client.id,
      credentialsSent: true,
      credentialsSentAt: lifecycleData.deliveryChecklists[client.id]?.credentialsSentAt || nowIso,
      verifiedReadyAt: nowIso,
      updatedAt: nowIso,
    });
    onUpdateLifecycleData(updated);
    await onAppendAudit('client_delivery_ready', client.storeName, 'تم التحقق من اكتمال جميع بنود جاهزية التسليم (7/7)');
    onNotify('تم اعتماد النسخة كـ "جاهزة للتسليم" ✅ جميع البنود مكتملة!', 'success');
  };

  const tabs: { id: DrawerTab; label: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'checklist', label: `جاهزية التسليم (${checklistEval.completedCount}/${checklistEval.totalCount})`, icon: ClipboardCheck },
    { id: 'screens', label: 'الشاشات والصلاحيات', icon: Layers },
    { id: 'account', label: 'حساب الدخول', icon: Users },
    { id: 'codes', label: 'الأكواد المرتبطة بالإيميل', icon: KeyRound },
    { id: 'reset', label: 'بدء من جديد (تصفير)', icon: RotateCcw },
  ];

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label={`إدارة العميل ${client.storeName}`}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
    >
      <div className="w-full max-w-5xl max-h-[94vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50 dark:bg-slate-800/50 shrink-0">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white truncate">
              إدارة العميل: {client.storeName}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {client.contactName} · {client.planName} ({PLAN_LABELS_AR[client.licensePlan]}) · حد المستخدمين: {client.maxUsers} · البريد: {client.email || '—'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex gap-2 overflow-x-auto bg-white dark:bg-slate-900 shrink-0">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                data-testid={`client-drawer-tab-${t.id}`}
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 transition cursor-pointer ${
                  active
                    ? t.id === 'reset'
                      ? 'bg-amber-500 text-slate-950 shadow-sm'
                      : 'bg-blue-600 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* TAB 1: Delivery Checklist */}
          {tab === 'checklist' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl p-4 border border-slate-200 dark:border-slate-700">
                <div>
                  <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
                    قائمة فحص جاهزية التسليم
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    يتم تتبع جميع البنود تلقائياً للتأكد من نظافة النسخة وإعدادها قبل التسليم للعميل.
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="verify-delivery-ready-btn"
                  onClick={() => void handleVerifyDeliveryReady()}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-extrabold text-xs cursor-pointer transition ${
                    checklistEval.allReady
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm'
                      : 'bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>نسخة جاهزة للتسليم</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {checklistEval.items.map((item) => (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-3.5 flex items-start gap-3 ${
                      item.done
                        ? 'bg-emerald-50/70 border-emerald-200 dark:bg-emerald-950/30 dark:border-emerald-800'
                        : 'bg-white border-slate-200 dark:bg-slate-800/50 dark:border-slate-700'
                    }`}
                  >
                    <div
                      className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                        item.done
                          ? 'bg-emerald-600 text-white'
                          : 'border-2 border-slate-300 dark:border-slate-600'
                      }`}
                    >
                      {item.done && <Check className="w-4 h-4" />}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                        {item.label}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {item.detail}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {!checklistEval.allReady && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 p-3 text-xs text-amber-900 dark:text-amber-200">
                  <strong>البنود المتبقية قبل التسليم:</strong> {checklistEval.missingLabels.join(' · ')}
                </div>
              )}

              {lifecycleData.deliveryChecklists[client.id]?.verifiedReadyAt && (
                <div className="rounded-xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 p-3 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2 font-bold">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    تم اعتماد النسخة جاهزة للتسليم بتاريخ:{' '}
                    {lifecycleData.deliveryChecklists[client.id].verifiedReadyAt!.slice(0, 10)}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: Per-Tenant Screens & Permissions */}
          {tab === 'screens' && (
            <div className="space-y-5">
              {/* Presets Bar */}
              <div className="bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
                      القوالب الجاهزة والمخصصة (بضغطة واحدة)
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      {loadingCanonical ? (
                        <span>جاري تحميل أحدث نسخة من السحابة...</span>
                      ) : (
                        <>
                          المفعّل حالياً: <strong>{getEnabledScreensCount(screenConfig.hiddenTabs)}</strong> من {TENANT_SCREEN_CATALOG.length} شاشة (المصدر الموحّد: <code className="font-mono">customization.hiddenTabs</code> · إصدار #{canonicalCfg.version || 0}). إخفاء الشاشة لا يحذف بياناتها أبداً.
                        </>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      max={TENANT_SCREEN_CATALOG.length}
                      value={maxAllowedScreensInput}
                      onChange={(e) => setMaxAllowedScreensInput(e.target.value)}
                      placeholder="حد الباقة (اختياري)"
                      className="w-36 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSaveScreenCap()}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 dark:bg-slate-700 text-white text-xs font-bold cursor-pointer"
                    >
                      تثبيت الحد
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {lifecycleData.screenPresets.map((preset) => (
                    <div key={preset.id} className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleApplyPreset(preset)}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition ${
                          screenConfig.appliedPresetId === preset.id
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600 hover:border-blue-400'
                        }`}
                      >
                        {preset.name}
                      </button>
                      {!preset.isBuiltIn && (
                        <button
                          type="button"
                          onClick={async () => {
                            const updated = await deleteCustomScreenPreset(preset.id);
                            onUpdateLifecycleData(updated);
                            onNotify('تم حذف القالب المخصص.', 'info');
                          }}
                          title="حذف القالب المخصص"
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => setShowSavePreset((v) => !v)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>حفظ كقالب مخصص</span>
                  </button>
                </div>

                {showSavePreset && (
                  <form onSubmit={handleSaveCustomPreset} className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                    <input
                      type="text"
                      required
                      value={newPresetName}
                      onChange={(e) => setNewPresetName(e.target.value)}
                      placeholder="اسم القالب (مثال: بقالة سريعة)"
                      className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                    <input
                      type="text"
                      value={newPresetDesc}
                      onChange={(e) => setNewPresetDesc(e.target.value)}
                      placeholder="وصف مختصر (اختياري)"
                      className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-3 py-2 cursor-pointer"
                    >
                      تأكيد حفظ القالب
                    </button>
                  </form>
                )}
              </div>

              {/* Grouped Sections */}
              <div className="space-y-4">
                {SCREEN_SECTIONS.map((sec) => {
                  const entries = TENANT_SCREEN_CATALOG.filter((e) => e.sectionId === sec.id);
                  const visibleCount = entries.filter((e) => !screenConfig.hiddenTabs.includes(e.tab)).length;
                  const allEnabled = visibleCount === entries.length;
                  return (
                    <div
                      key={sec.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden"
                    >
                      <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/70 flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-700">
                        <div>
                          <span className="font-extrabold text-xs text-slate-900 dark:text-white">
                            {sec.label}
                          </span>
                          <span className="text-[11px] text-slate-500 mr-2">
                            ({visibleCount}/{entries.length})
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleToggleSection(sec.id, !allEnabled)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                              allEnabled
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                                : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                            }`}
                          >
                            {allEnabled ? 'إخفاء القسم بالكامل' : 'تفعيل القسم بالكامل'}
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 p-3 bg-white dark:bg-slate-900">
                        {entries.map((entry) => {
                          const enabled = !screenConfig.hiddenTabs.includes(entry.tab);
                          return (
                            <label
                              key={entry.tab}
                              className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-xs transition ${
                                entry.isCoreProtected
                                  ? 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 opacity-80'
                                  : enabled
                                    ? 'bg-blue-50/40 dark:bg-blue-950/20 border-blue-200 dark:border-blue-800 cursor-pointer'
                                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 opacity-65 cursor-pointer'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={enabled}
                                disabled={entry.isCoreProtected || busy}
                                onChange={() => void handleToggleScreen(entry.tab)}
                                className="mt-0.5 accent-blue-600"
                              />
                              <div className="min-w-0">
                                <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1">
                                  <span className="truncate">{entry.label}</span>
                                  {entry.isCoreProtected && <Lock className="w-3 h-3 text-slate-400 shrink-0" />}
                                </div>
                                <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                  {entry.description}
                                </div>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: Provisioned Client Accounts */}
          {tab === 'account' && (
            <div className="space-y-5">
              {oneTimeReveal && (
                <div className="rounded-xl border-2 border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="font-black text-sm text-emerald-900 dark:text-emerald-200">
                        بيانات الدخول الجاهزة (تظهر لمرة واحدة فقط — انسخها الآن)
                      </h4>
                      <p className="text-xs text-emerald-800 dark:text-emerald-300">
                        لا تُحفظ كلمة المرور المؤقتة كنص واضح أبداً في قاعدة البيانات، ويُجبر العميل على تغييرها عند أول دخول.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setOneTimeReveal(null)}
                      className="text-emerald-800 dark:text-emerald-200 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div dir="ltr" className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-mono text-xs bg-white dark:bg-slate-900 p-3 rounded-lg border border-emerald-200 dark:border-emerald-800">
                    <div>
                      <span className="text-slate-400 block text-[10px]">Email</span>
                      <strong>{oneTimeReveal.email}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">Username</span>
                      <strong>@{oneTimeReveal.username}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">Temp Password</span>
                      <strong className="text-emerald-700 dark:text-emerald-300">{oneTimeReveal.tempPassword}</strong>
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="copy-whatsapp-credentials-btn"
                    onClick={() =>
                      void handleCopyCredentialsWhatsApp(
                        oneTimeReveal.email,
                        oneTimeReveal.username,
                        oneTimeReveal.tempPassword,
                        oneTimeReveal.accountId
                      )
                    }
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
                  >
                    <Copy className="w-4 h-4" />
                    <span>نسخ بيانات الدخول (رسالة واتساب جاهزة)</span>
                  </button>
                </div>
              )}

              {/* Add Account Form */}
              <form
                onSubmit={handleCreateAccount}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                    <UserPlus className="w-4 h-4 text-blue-600" />
                    <span>إنشاء حساب دخول للعميل / إضافة مستخدم</span>
                  </h4>
                  <span className="text-[11px] font-bold text-slate-500">
                    {tenantAccounts.filter((a) => a.active).length} / {client.maxUsers} مستخدم
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      البريد الإلكتروني
                    </label>
                    <input
                      type="email"
                      required
                      dir="ltr"
                      value={accEmail}
                      onChange={(e) => setAccEmail(e.target.value)}
                      placeholder="client@example.com"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      اسم المستخدم المختصر
                    </label>
                    <input
                      type="text"
                      required
                      dir="ltr"
                      value={accUsername}
                      onChange={(e) => setAccUsername(e.target.value)}
                      placeholder="ahmed_shop"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      الاسم الكامل
                    </label>
                    <input
                      type="text"
                      required
                      value={accFullName}
                      onChange={(e) => setAccFullName(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      الدور الوظيفي
                    </label>
                    <select
                      value={accRole}
                      onChange={(e) => setAccRole(e.target.value as UserRole)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    >
                      <option value="admin">مدير العميل</option>
                      <option value="accountant">محاسب</option>
                      <option value="cashier">كاشير</option>
                      <option value="warehouse">أمين مخزن</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      كلمة المرور المؤقتة (تُحفظ مشفرة فقط وتظهر مرة واحدة)
                    </label>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <input
                          type={showTempPwd ? 'text' : 'password'}
                          dir="ltr"
                          required
                          value={accTempPwd}
                          onChange={(e) => setAccTempPwd(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs font-mono"
                        />
                        <button
                          type="button"
                          aria-label={showTempPwd ? 'إخفاء كلمة المرور المؤقتة' : 'إظهار كلمة المرور المؤقتة'}
                          onClick={() => setShowTempPwd((v) => !v)}
                          className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          {showTempPwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAccTempPwd(generateStrongTempPassword(12))}
                        className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:bg-slate-100 text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>توليد عشوائية قوية</span>
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={busy}
                    data-testid="create-provisioned-account-btn"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-extrabold cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>إنشاء الحساب وتفعيل قائمة السماح</span>
                  </button>
                </div>
              </form>

              {/* Existing Tenant Accounts */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/70 font-extrabold text-xs border-b border-slate-200 dark:border-slate-700">
                  الحسابات المرتبطة بهذا العميل ({tenantAccounts.length})
                </div>
                {tenantAccounts.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    لا توجد حسابات منشأة لهذا العميل بعد. أي بريد غير مضاف هنا يُرفض تلقائياً عند تسجيل الدخول.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {tenantAccounts.map((acc) => (
                      <div key={acc.id} className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-xs text-slate-900 dark:text-white">{acc.fullName}</span>
                            <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold">
                              {ROLE_LABELS[acc.role]}
                            </span>
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${acc.active ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                              {acc.active ? 'نشط' : 'معطّل'}
                            </span>
                            {acc.mustChangePassword && (
                              <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                                سيُجبر على تغيير كلمة المرور
                              </span>
                            )}
                          </div>
                          {editingEmailAccountId === acc.id ? (
                            <div className="flex items-center gap-1.5 pt-1">
                              <input
                                type="email"
                                dir="ltr"
                                value={editingEmailValue}
                                onChange={(e) => setEditingEmailValue(e.target.value)}
                                className="rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 py-1 text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => void handleSaveAccountEmailChange(acc)}
                                className="px-2 py-1 rounded bg-blue-600 text-white text-[10px] font-bold cursor-pointer"
                              >
                                حفظ
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingEmailAccountId(null)}
                                className="px-2 py-1 rounded border text-[10px] cursor-pointer"
                              >
                                إلغاء
                              </button>
                            </div>
                          ) : (
                            <div dir="ltr" className="text-[11px] font-mono text-slate-500 text-right">
                              {acc.email} · @{acc.username} · جلسة v{acc.sessionVersion}
                            </div>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleResetAccountTempPassword(acc)}
                            className="px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:border-blue-800 dark:text-blue-300 text-[11px] font-bold cursor-pointer"
                          >
                            إعادة تعيين كلمة المرور
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingEmailAccountId(acc.id);
                              setEditingEmailValue(acc.email);
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-bold cursor-pointer"
                          >
                            تغيير الإيميل
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleRevokeAccountSessions(acc)}
                            className="px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <LogOut className="w-3 h-3" />
                            <span>إنهاء الجلسات</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleAccountActive(acc)}
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                              acc.active
                                ? 'bg-rose-600 text-white hover:bg-rose-700'
                                : 'bg-emerald-600 text-white hover:bg-emerald-700'
                            }`}
                          >
                            {acc.active ? 'تعطيل الحساب' : 'تفعيل الحساب'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: Email-Bound Renewal Codes */}
          {tab === 'codes' && (
            <div className="space-y-5">
              <form
                onSubmit={handleIssueBoundCode}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 p-4 space-y-3"
              >
                <h4 className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4 text-blue-600" />
                  <span>توليد كود تفعيل / تجديد مرتبط ببريد هذا العميل فقط</span>
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      البريد الإلكتروني المربوط بالكود
                    </label>
                    <input
                      type="email"
                      required
                      dir="ltr"
                      value={codeEmail}
                      onChange={(e) => setCodeEmail(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      المدة
                    </label>
                    <select
                      value={codeDurationDays}
                      onChange={(e) => {
                        const d = Number(e.target.value);
                        setCodeDurationDays(d);
                        setCodePlan(d >= 360 ? 'yearly' : 'monthly');
                      }}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    >
                      <option value={30}>شهر (30 يوماً)</option>
                      <option value={90}>3 أشهر (90 يوماً)</option>
                      <option value={365}>سنة (365 يوماً)</option>
                      <option value={14}>تجريبي (14 يوماً)</option>
                      <option value={7}>أسبوع (7 أيام)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      انتهاء الكود غير المستخدم (أيام)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={365}
                      value={codeUnusedExpiryDays}
                      onChange={(e) => setCodeUnusedExpiryDays(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={codeNote}
                    onChange={(e) => setCodeNote(e.target.value)}
                    placeholder="ملاحظة داخلية (اختياري)"
                    className="flex-1 min-w-[200px] rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    data-testid="issue-bound-code-btn"
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold cursor-pointer"
                  >
                    توليد كود مرتبط بالإيميل
                  </button>
                </div>
              </form>

              {generatedPlainCode && (
                <div className="rounded-xl border-2 border-blue-500 bg-blue-50 dark:bg-blue-950/40 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-blue-900 dark:text-blue-200">
                      الكود الجديد (يظهر لمرة واحدة — يُرفض تلقائياً لأي بريد آخر):
                    </div>
                    <div dir="ltr" className="text-lg font-black font-mono text-blue-700 dark:text-blue-300 mt-1">
                      {generatedPlainCode}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(generatedPlainCode);
                      onNotify('تم نسخ الكود بنجاح.', 'success');
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold cursor-pointer"
                  >
                    <Copy className="w-4 h-4" />
                    <span>نسخ الكود</span>
                  </button>
                </div>
              )}

              <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/70 font-extrabold text-xs border-b border-slate-200 dark:border-slate-700">
                  سجل الأكواد المرتبطة بهذا العميل ({tenantCodes.length})
                </div>
                {tenantCodes.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    لم يتم توليد أكواد تجديد مرتبطة لهذا العميل بعد.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-right text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800/40 text-slate-500 border-b border-slate-200 dark:border-slate-700">
                        <tr>
                          <th className="py-2 px-3">الكود (مخفي)</th>
                          <th className="py-2 px-3">البريد المرتبط</th>
                          <th className="py-2 px-3">المدة</th>
                          <th className="py-2 px-3">الصلاحية</th>
                          <th className="py-2 px-3">الحالة</th>
                          <th className="py-2 px-3">إجراء</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {tenantCodes.map((c) => {
                          const eff = resolveBoundCodeEffectiveStatus(c, todayIso);
                          const meta = CODE_STATUS_META[eff];
                          return (
                            <tr key={c.id}>
                              <td dir="ltr" className="py-2 px-3 font-mono text-right">{c.codePreview}</td>
                              <td dir="ltr" className="py-2 px-3 font-mono text-right">{c.boundEmail}</td>
                              <td className="py-2 px-3">{c.durationDays} يوم</td>
                              <td className="py-2 px-3 font-mono">{c.expiresAt || 'مفتوح'}</td>
                              <td className="py-2 px-3">
                                <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${meta.cls}`}>
                                  {meta.label}
                                </span>
                              </td>
                              <td className="py-2 px-3">
                                {eff === 'generated' && (
                                  <button
                                    type="button"
                                    onClick={() => void handleCancelBoundCode(c)}
                                    className="text-rose-600 hover:underline font-bold cursor-pointer"
                                  >
                                    إلغاء الكود
                                  </button>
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
            </div>
          )}

          {/* TAB 5: Yellow Reset Button & 30-Day Restore */}
          {tab === 'reset' && (
            <div className="space-y-5">
              <div className="rounded-2xl border-2 border-amber-400 bg-amber-50 dark:bg-amber-950/30 p-5 space-y-4">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-7 h-7 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h4 className="font-black text-base text-amber-950 dark:text-amber-200">
                      تجهيز النسخة لعميل جديد (تصفير آمن مع نسخة احتياطية 30 يوماً)
                    </h4>
                    <p className="text-xs text-amber-900/90 dark:text-amber-200/80 leading-relaxed">
                      يمسح هذا الإجراء كافة البيانات التشغيلية والتجريبية الخاصة بهذا العميل فقط (مع عزل كامل عن باقي العملاء)، ويحفظ نسخة احتياطية كاملة في أرشيف المالك لمدة 30 يوماً قبل التنفيذ، ويُظهر شاشة الترحيب ومعالج الأرصدة الافتتاحية عند أول دخول بعد التصفير.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    data-testid="yellow-reset-client-btn"
                    onClick={() => {
                      setResetError(null);
                      setConfirmClientName('');
                      setConfirmWord('');
                      setOwnerPasswordInput('');
                      setShowResetModal(true);
                    }}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 font-black text-sm shadow-md cursor-pointer transition"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>بدء من جديد (تجهيز لعميل جديد)</span>
                  </button>

                  {latestBackup && (
                    <button
                      type="button"
                      data-testid="restore-last-backup-btn"
                      onClick={() => void onRestoreTenantBackup(client, latestBackup)}
                      className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow cursor-pointer transition"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>
                        استرجاع آخر نسخة قبل التصفير (متاحة حتى {latestBackup.expiresAt.slice(0, 10)})
                      </span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: 'الأصناف', val: wipeCounts.products },
                  { label: 'الفواتير', val: wipeCounts.invoices },
                  { label: 'العملاء والموردون', val: wipeCounts.customers + wipeCounts.suppliers },
                  { label: 'حركات الخزينة', val: wipeCounts.treasuryTransactions },
                  { label: 'الشيكات', val: wipeCounts.cheques },
                  { label: 'الشركاء', val: wipeCounts.partners },
                  { label: 'الجرد والتحويلات', val: wipeCounts.stocktakes + wipeCounts.stockTransfers },
                  { label: 'الموظفون والسجلات', val: wipeCounts.employees + wipeCounts.auditLogs },
                ].map((stat) => (
                  <div key={stat.label} className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 bg-white dark:bg-slate-800/40">
                    <div className="text-[11px] text-slate-500">{stat.label}</div>
                    <div className="text-xl font-black tabular-nums text-slate-900 dark:text-white mt-0.5">{stat.val}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Detailed Yellow Reset Safety Modal */}
      {showResetModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="تأكيد بدء من جديد"
          className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleConfirmResetSubmit}
            className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border-2 border-amber-400 p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h4 className="font-black text-base text-slate-900 dark:text-white flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-amber-500" />
                <span>تأكيد أمني: بدء من جديد ({client.storeName})</span>
              </h4>
              <button type="button" onClick={() => setShowResetModal(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/30 dark:border-rose-800 p-3 space-y-1">
                <div className="font-black text-rose-800 dark:text-rose-200">سيُمسح نهائياً من قاعدة البيانات النشطة:</div>
                <p className="text-rose-700 dark:text-rose-300 leading-relaxed">
                  الأصناف ({wipeCounts.products})، الفواتير ({wipeCounts.invoices})، العملاء ({wipeCounts.customers})، الموردون ({wipeCounts.suppliers})، الخزينة والحركات ({wipeCounts.treasuryTransactions})، الشيكات ({wipeCounts.cheques})، الشركاء ({wipeCounts.partners})، الجرد ({wipeCounts.stocktakes})، التحويلات ({wipeCounts.stockTransfers})، الموظفون ({wipeCounts.employees})، السجلات ({wipeCounts.auditLogs})، والبيانات التجريبية.
                </p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/30 dark:border-emerald-800 p-3 space-y-2">
                <div className="font-black text-emerald-800 dark:text-emerald-200">يبقى (حدد ما تريد الاحتفاظ به):</div>
                {PRESERVE_LABELS.map((opt) => (
                  <label key={opt.key} className="flex items-center gap-2 cursor-pointer text-emerald-900 dark:text-emerald-100">
                    <input
                      type="checkbox"
                      checked={preserveOptions[opt.key]}
                      onChange={() =>
                        setPreserveOptions((prev) => ({ ...prev, [opt.key]: !prev[opt.key] }))
                      }
                      className="accent-emerald-600"
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 p-3 text-xs text-blue-900 dark:text-blue-200">
              <strong>الخطوة (1):</strong> سيتم حفظ نسخة احتياطية كاملة تلقائياً في أرشيف المالك لمدة 30 يوماً قبل المسح.
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  الخطوة (2أ): اكتب اسم العميل مطابقاً: <strong>{client.storeName}</strong>
                </label>
                <input
                  type="text"
                  required
                  value={confirmClientName}
                  onChange={(e) => setConfirmClientName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  الخطوة (2ب): اكتب كلمة <strong>تأكيد</strong>
                </label>
                <input
                  type="text"
                  required
                  value={confirmWord}
                  onChange={(e) => setConfirmWord(e.target.value)}
                  placeholder="تأكيد"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 p-3 text-xs text-blue-800 dark:text-blue-200">
              الخطوة (3): عند الضغط على زر التنفيذ سيُطلب منك إعادة تأكيد هويتك بأمان قبل بدء التصفير.
            </div>

            {resetError && (
              <div className="rounded-lg bg-rose-50 border border-rose-200 text-rose-700 p-2.5 text-xs font-bold">
                {resetError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowResetModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={busy}
                data-testid="confirm-yellow-reset-btn"
                className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs cursor-pointer disabled:opacity-60"
              >
                {busy ? 'جاري النسخ والتصفير...' : 'تنفيذ التصفير والبدء من جديد'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
