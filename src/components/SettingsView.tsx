import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  BookOpen,
  Building2,
  CheckCircle2,
  CloudUpload,
  Clock,
  Download,
  FlaskConical,
  Globe,
  GraduationCap,
  ImagePlus,
  KeyRound,
  Lock,
  Moon,
  Palette,
  RotateCcw,
  Save,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { MigrationReport } from '../services/localMigration';
import {
  EvaluatedLicenseStatus,
  LicenseConfig,
  LockedAdminControls,
} from '../types/platform';
import {
  InvoicePaperSize,
  NavTab,
  PrimaryAccentColor,
  StoreSettings,
  StoreState,
  WhatsAppTemplatesConfig,
} from '../types/store';
import {
  APP_VERSION,
  AppEnvironment,
  getStoreIdForEnvironment,
} from '../utils/appEnvironment';
import { BackupSnapshotRecord } from '../utils/backupHistory';
import { AppErrorLogEntry } from '../utils/errorLogger';
import { formatCurrency, formatDateTimeArabic, formatNumber } from '../utils/formatters';
import {
  resolveSubscriptionPlanDisplayLabel,
  SUBSCRIPTION_LOADING_LABEL_AR,
} from '../utils/platformControl';
import {
  DEFAULT_WHATSAPP_TEMPLATES_AR,
  DEFAULT_WHATSAPP_TEMPLATES_EN,
} from '../utils/whatsapp';
import { AppearancePanel, AppearancePanelProps } from './AppearancePanel';
import { LanguageSettingsPanel, LanguageSettingsPanelProps, useI18n } from '../i18n';
import { ConfirmModal } from './ConfirmModal';
import { PWAInstallButton } from './PWAInstallButton';
import { StoreLogo } from './StoreLogo';
import { useUnsavedChangesGuard } from '../utils/navigationGuard';
import { useTenantCustomization } from '../context/TenantCustomizationContext';
import { TenantBrandingAuditEntry } from '../types/tenantCustomization';
import {
  BRANDING_FIELD_META,
  filterAllowedBrandingUpdates,
  formatBrandingValueLabel,
  processLogoUploadFile,
} from '../utils/tenantBranding';

const ACCENT_OPTIONS: {
  id: PrimaryAccentColor;
  labelKey:
    | 'settings.accentBlue'
    | 'settings.accentEmerald'
    | 'settings.accentIndigo'
    | 'settings.accentTeal'
    | 'settings.accentAmber'
    | 'settings.accentRose';
  swatch: string;
}[] = [
  { id: 'blue', labelKey: 'settings.accentBlue', swatch: '#2563EB' },
  { id: 'emerald', labelKey: 'settings.accentEmerald', swatch: '#059669' },
  { id: 'indigo', labelKey: 'settings.accentIndigo', swatch: '#4F46E5' },
  { id: 'teal', labelKey: 'settings.accentTeal', swatch: '#0D9488' },
  { id: 'amber', labelKey: 'settings.accentAmber', swatch: '#D97706' },
  { id: 'rose', labelKey: 'settings.accentRose', swatch: '#E11D48' },
];

interface SettingsViewProps {
  settings: StoreSettings;
  nextInvoiceNumber: number;
  fullState: StoreState;
  hasLocalBackup?: boolean;
  activeEnv?: AppEnvironment;
  trainingMode?: boolean;
  backupHistory?: BackupSnapshotRecord[];
  errorLogs?: AppErrorLogEntry[];
  isOwnerSuperAdmin?: boolean;
  licenseConfig?: LicenseConfig;
  licenseStatus?: EvaluatedLicenseStatus;
  licenseStatusLoading?: boolean;
  licensePlanLabel?: string;
  hasVerifiedLicense?: boolean;
  lockedControls?: LockedAdminControls;
  supportPhone?: string;
  supportWhatsapp?: string;
  onRedeemActivationCode?: (
    code: string
  ) => Promise<{ ok: boolean; errorMessage?: string; addedDays?: number }>;
  onSwitchEnvironment?: (env: AppEnvironment) => void;
  onCreateManualBackup?: (note?: string) => void;
  onRestoreBackupSnapshot?: (record: BackupSnapshotRecord) => void;
  onDeleteBackupSnapshot?: (id: string) => void;
  onClearErrorLogs?: () => void;
  onToggleTrainingMode?: (enable: boolean) => void;
  onUpdateSettings: (next: StoreSettings, nextInvoiceNumber?: number) => void;
  onImportState: (imported: StoreState) => void;
  onResetDefaults: () => void;
  onClearAllData?: () => void;
  onMigrateLocalToCloud?: () => Promise<MigrationReport | null>;
  onOpenTab?: (tab: NavTab) => void;
  onReplayOnboarding?: () => void;
  onRollbackBranding?: (entry: TenantBrandingAuditEntry) => void;
  onNotify: (message: string, type?: 'success' | 'error') => void;
  appearancePanelProps?: Omit<AppearancePanelProps, 'variant' | 'onClose'>;
  languagePanelProps?: LanguageSettingsPanelProps;
  focusSection?: 'general' | 'backup' | 'appearance';
  focusNonce?: number;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  nextInvoiceNumber,
  fullState,
  hasLocalBackup = false,
  activeEnv = 'live',
  trainingMode = false,
  backupHistory = [],
  errorLogs = [],
  isOwnerSuperAdmin = false,
  licenseConfig,
  licenseStatus,
  licenseStatusLoading = false,
  licensePlanLabel,
  hasVerifiedLicense = true,
  lockedControls,
  supportPhone,
  supportWhatsapp,
  onRedeemActivationCode,
  onSwitchEnvironment,
  onCreateManualBackup,
  onRestoreBackupSnapshot,
  onDeleteBackupSnapshot,
  onClearErrorLogs,
  onToggleTrainingMode,
  onUpdateSettings,
  onImportState,
  onResetDefaults,
  onClearAllData,
  onMigrateLocalToCloud,
  onOpenTab,
  onReplayOnboarding,
  onRollbackBranding,
  onNotify,
  appearancePanelProps,
  languagePanelProps,
  focusSection = 'general',
  focusNonce = 0,
}) => {
  const { t, lang } = useI18n();
  const {
    isGroupLocked,
    brandingLocks,
    pendingBrandingChange,
    brandingAuditLog,
  } = useTenantCustomization();
  const invoiceTplLockedByOwner = false;
  const defaultsLockedByOwner = false;

  const [form, setForm] = useState<StoreSettings>(settings);
  const [invoiceNumInput, setInvoiceNumInput] = useState<number>(nextInvoiceNumber);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [confirmZeroOpen, setConfirmZeroOpen] = useState(false);
  const [pendingRestoreRecord, setPendingRestoreRecord] =
    useState<BackupSnapshotRecord | null>(null);
  const [manualBackupNote, setManualBackupNote] = useState('');
  const [errorSearch, setErrorSearch] = useState('');
  const [migrating, setMigrating] = useState(false);
  const [migrationReport, setMigrationReport] = useState<MigrationReport | null>(null);
  const [activationCodeInput, setActivationCodeInput] = useState('');
  const [waTemplateLang, setWaTemplateLang] = useState<'ar' | 'en'>(lang === 'en' ? 'en' : 'ar');
  const [redeemingCode, setRedeemingCode] = useState(false);
  const [pendingLogoPreview, setPendingLogoPreview] = useState<{
    dataUrl: string;
    originalSizeKb: number;
    compressedSizeKb: number;
    width: number;
    height: number;
    wasSanitizedSvg: boolean;
  } | null>(null);
  const [logoProcessing, setLogoProcessing] = useState(false);
  const backupInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const readOnlyMode = false;
  const lockStoreName = false;
  const lockStoreSubtitle = false;
  const lockLogoUrl = false;
  const lockPrimaryAccent = false;
  const lockPhoneAndAddress = false;
  const allBrandingLocked = false;
  const partiallyUnlockedBranding = false;
  const envSwitchLocked = false;
  const resetLocked = false;

  const handleRedeemCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onRedeemActivationCode) return;
    if (!activationCodeInput.trim()) {
      onNotify(t('settings.errEnterCodeFirst'), 'error');
      return;
    }
    setRedeemingCode(true);
    try {
      const res = await onRedeemActivationCode(activationCodeInput);
      if (res.ok) {
        setActivationCodeInput('');
        onNotify(
          t('settings.codeActivatedMsg', { days: formatNumber(res.addedDays || 0) })
        );
      } else {
        onNotify(res.errorMessage || t('settings.errCodeActivateFailed'), 'error');
      }
    } finally {
      setRedeemingCode(false);
    }
  };

  const todayAutoBackup = useMemo(() => {
    const todayKey = new Date().toISOString().slice(0, 10);
    return backupHistory.find(
      (b) => b.kind === 'auto_daily' && b.dateKey === todayKey
    );
  }, [backupHistory]);

  const filteredErrorLogs = useMemo(() => {
    const q = errorSearch.trim().toLowerCase();
    if (!q) return errorLogs;
    return errorLogs.filter(
      (e) =>
        e.message.toLowerCase().includes(q) ||
        e.page.toLowerCase().includes(q) ||
        e.userName.toLowerCase().includes(q) ||
        (e.rawDetails || '').toLowerCase().includes(q)
    );
  }, [errorLogs, errorSearch]);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  useEffect(() => {
    setInvoiceNumInput(nextInvoiceNumber);
  }, [nextInvoiceNumber]);

  const isSettingsDirty = useMemo(() => {
    return (
      JSON.stringify(form) !== JSON.stringify(settings) ||
      Number(invoiceNumInput) !== Number(nextInvoiceNumber)
    );
  }, [form, settings, invoiceNumInput, nextInvoiceNumber]);

  useUnsavedChangesGuard(isSettingsDirty);

  useEffect(() => {
    if (focusNonce <= 0) return;
    if (focusSection === 'backup') {
      window.setTimeout(() => {
        document
          .getElementById('settings-backup-section')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } else if (focusSection === 'appearance') {
      window.setTimeout(() => {
        document
          .getElementById('settings-appearance-section')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  }, [focusSection, focusNonce]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.storeName.trim()) {
      onNotify(t('settings.errEnterStoreName'), 'error');
      return;
    }
    const cleanNum = Math.max(1, Math.floor(Number(invoiceNumInput) || 1));
    const safeFormBase: StoreSettings = {
      ...form,
      ...(invoiceTplLockedByOwner
        ? {
            invoicePrefix: settings.invoicePrefix,
            invoiceFooter: settings.invoiceFooter,
            printerPaperDefault: settings.printerPaperDefault,
            ...(lockLogoUrl ? { logoUrl: settings.logoUrl } : {}),
          }
        : {}),
      ...(defaultsLockedByOwner
        ? {
            currency: settings.currency,
            vatEnabled: settings.vatEnabled,
            vatRate: settings.vatRate,
          }
        : {}),
    };
    const safeForm = isOwnerSuperAdmin
      ? safeFormBase
      : filterAllowedBrandingUpdates(settings, safeFormBase, brandingLocks);
    onUpdateSettings(safeForm, cleanNum);
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (lockLogoUrl || readOnlyMode) {
      onNotify(t('settings.errLogoLocked'), 'error');
      return;
    }
    setLogoProcessing(true);
    try {
      const res = await processLogoUploadFile(file);
      if (!res.ok || !res.dataUrl) {
        onNotify(res.error || t('settings.errLogoProcessFailed'), 'error');
        return;
      }
      setPendingLogoPreview({
        dataUrl: res.dataUrl,
        originalSizeKb: Math.max(1, Math.round(res.originalBytes / 1024)),
        compressedSizeKb: Math.max(
          1,
          Math.round((res.finalBytes ?? res.originalBytes) / 1024)
        ),
        width: 256,
        height: 256,
        wasSanitizedSvg: res.dataUrl.startsWith('data:image/svg+xml'),
      });
    } finally {
      setLogoProcessing(false);
    }
  };

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(fullState, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `almakhzan-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    onNotify(t('settings.backupExportedMsg'));
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as StoreState;
        if (parsed && Array.isArray(parsed.products) && parsed.settings) {
          onImportState(parsed);
          setForm({ ...settings, ...parsed.settings });
          setInvoiceNumInput(parsed.nextInvoiceNumber || nextInvoiceNumber);
        } else {
          onNotify(t('settings.errBackupInvalid'), 'error');
        }
      } catch {
        onNotify(t('settings.errBackupReadFailed'), 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="max-w-5xl space-y-5 pb-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{t('settings.title')}</h1>
          <p className="text-xs text-slate-500">
            {t('settings.subtitle')}
          </p>
        </div>

        {/* Quick Dark Mode Toggle */}
        <button
          type="button"
          onClick={() => {
            const next = { ...form, darkMode: !form.darkMode };
            setForm(next);
            onUpdateSettings(next, invoiceNumInput);
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
            form.darkMode
              ? 'bg-slate-800 border-slate-700 text-amber-300'
              : 'bg-white border-blue-200 text-slate-700 hover:bg-blue-50'
          }`}
        >
          {form.darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          <span>{form.darkMode ? t('settings.lightMode') : t('settings.darkMode')}</span>
        </button>
      </div>

      {/* Phase 45-A: Prominent Appearance & Display Section */}
      {appearancePanelProps && (
        <AppearancePanel {...appearancePanelProps} variant="inline" />
      )}

      {/* Phase 45-B1: Language, Numerals & Calendar Section */}
      {languagePanelProps && (
        <LanguageSettingsPanel {...languagePanelProps} />
      )}

      {/* Subscription Plan & Remaining Days + Activation Code (Hidden - Admin owns full system) */}
      {false && licenseConfig && licenseStatus && (
        <div className="bg-white rounded-xl border border-blue-100 p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-blue-600" />
                <span>{t('settings.subscriptionTitle')}</span>
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {t('settings.subscriptionSubtitle')}
              </p>
            </div>
            {(supportPhone || supportWhatsapp) && (
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                {supportPhone && (
                  <a
                    href={`tel:${supportPhone}`}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-800 font-bold"
                  >
                    {t('settings.supportLabel')}: <span dir="ltr">{supportPhone}</span>
                  </a>
                )}
                {supportWhatsapp && (
                  <a
                    href={`https://wa.me/${supportWhatsapp.replace(/[^0-9]/g, '')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold"
                  >
                    {t('settings.renewalWhatsapp')}
                  </a>
                )}
              </div>
            )}
          </div>

          {(() => {
            const isVerifying =
              !isOwnerSuperAdmin && (licenseStatusLoading || !hasVerifiedLicense);
            const resolvedPlanLabel = isVerifying
              ? SUBSCRIPTION_LOADING_LABEL_AR
              : licensePlanLabel ||
                resolveSubscriptionPlanDisplayLabel(licenseConfig.plan, null, false);
            const isLifetimePlan = !isVerifying && licenseConfig.plan === 'lifetime';
            const statusLabel = isVerifying
              ? (lang === 'en' ? 'Verifying…' : SUBSCRIPTION_LOADING_LABEL_AR)
              : licenseStatus.status === 'suspended'
                ? t('settings.statusSuspended')
                : licenseStatus.isReadOnly
                  ? t('settings.statusExpired')
                  : licenseStatus.status === 'grace'
                    ? t('settings.statusGrace')
                    : licenseConfig.plan === 'trial'
                      ? t('settings.statusTrial')
                      : t('settings.statusActive');
            const statusBadgeClass = isVerifying
              ? 'bg-slate-100 text-slate-600 border-slate-200'
              : licenseStatus.status === 'suspended' || licenseStatus.isReadOnly
                ? 'bg-rose-50 text-rose-700 border-rose-200'
                : licenseStatus.status === 'grace'
                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200';
            const remainingLabel = isVerifying
              ? (lang === 'en' ? 'Verifying…' : SUBSCRIPTION_LOADING_LABEL_AR)
              : isLifetimePlan
                ? t('settings.lifetimeUnlimited')
                : licenseStatus.isReadOnly
                  ? t('settings.statusExpired')
                  : licenseStatus.status === 'grace'
                    ? `${t('settings.statusGrace')} (${formatNumber(licenseStatus.graceDaysRemaining ?? 0)} ${t('settings.daysSuffix')})`
                    : typeof licenseStatus.daysRemaining === 'number'
                      ? `${formatNumber(licenseStatus.daysRemaining)} ${t('settings.daysSuffix')}`
                      : (lang === 'en' ? 'Verifying…' : SUBSCRIPTION_LOADING_LABEL_AR);
            const startDateLabel = isVerifying
              ? (lang === 'en' ? 'Verifying…' : SUBSCRIPTION_LOADING_LABEL_AR)
              : licenseConfig.startDate || '—';
            const endDateLabel = isVerifying
              ? (lang === 'en' ? 'Verifying…' : SUBSCRIPTION_LOADING_LABEL_AR)
              : isLifetimePlan
                ? t('settings.unlimited')
                : licenseConfig.endDate || '—';
            const graceDaysLabel = isVerifying
              ? (lang === 'en' ? 'Verifying…' : SUBSCRIPTION_LOADING_LABEL_AR)
              : isLifetimePlan
                ? '—'
                : `${formatNumber(Math.max(0, Math.round(licenseConfig.graceDays ?? 0)))} ${t('settings.daysSuffix')}`;

            return (
              <div
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
                data-testid="settings-subscription-card"
              >
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] text-slate-500">{t('settings.currentPlan')}</div>
                  <div
                    className="text-base font-extrabold text-slate-900 mt-0.5"
                    data-testid="settings-subscription-plan"
                  >
                    {resolvedPlanLabel}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] text-slate-500">{t('settings.daysRemaining')}</div>
                  <div
                    data-testid="settings-subscription-remaining"
                    className={`text-base font-extrabold mt-0.5 tabular-nums ${
                      isVerifying
                        ? 'text-slate-600'
                        : licenseStatus.isReadOnly
                          ? 'text-rose-700'
                          : licenseStatus.status === 'grace'
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                    }`}
                  >
                    {remainingLabel}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] text-slate-500">{t('settings.status')}</div>
                  <div className="mt-1">
                    <span
                      data-testid="settings-subscription-status"
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-lg border text-xs font-extrabold ${statusBadgeClass}`}
                    >
                      {statusLabel}
                    </span>
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] text-slate-500">{t('settings.startDate')}</div>
                  <div
                    className="text-sm font-extrabold text-slate-900 mt-0.5 tabular-nums"
                    dir="ltr"
                    data-testid="settings-subscription-start"
                  >
                    {startDateLabel}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] text-slate-500">{t('settings.endDate')}</div>
                  <div
                    className="text-sm font-extrabold text-slate-900 mt-0.5 tabular-nums"
                    dir="ltr"
                    data-testid="settings-subscription-end"
                  >
                    {endDateLabel}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] text-slate-500">{t('settings.graceDays')}</div>
                  <div
                    className="text-sm font-extrabold text-slate-900 mt-0.5 tabular-nums"
                    data-testid="settings-subscription-grace"
                  >
                    {graceDaysLabel}
                  </div>
                </div>
              </div>
            );
          })()}

          {onRedeemActivationCode && (
            <form
              onSubmit={(e) => void handleRedeemCodeSubmit(e)}
              className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-blue-50/60 border border-blue-100"
            >
              <input
                type="text"
                dir="ltr"
                value={activationCodeInput}
                onChange={(e) => setActivationCodeInput(e.target.value.toUpperCase())}
                placeholder="ALM-XXXX-XXXX-XXXX"
                data-testid="activation-code-input"
                className="flex-1 min-w-[200px] px-3 py-2 border border-blue-200 rounded-lg bg-white font-mono text-left text-xs uppercase"
              />
              <button
                type="submit"
                disabled={redeemingCode}
                data-testid="redeem-activation-code-btn"
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold cursor-pointer whitespace-nowrap"
              >
                {redeemingCode ? t('settings.activatingCode') : t('settings.activateWithCode')}
              </button>
            </form>
          )}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-xl border border-blue-100 p-5 space-y-5 text-xs"
      >
        {allBrandingLocked && (
          <div
            data-testid="settings-branding-locked-banner"
            className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 font-bold flex items-center gap-2"
          >
            <Lock className="w-4 h-4 text-amber-700 shrink-0" />
            <span>{t('settings.brandingLockedBanner')}</span>
          </div>
        )}

        {partiallyUnlockedBranding && (
          <div
            data-testid="settings-branding-partial-banner"
            className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 font-bold flex items-center gap-2"
          >
            <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
            <span>
              {t('settings.brandingPartialBanner')}
            </span>
          </div>
        )}

        {!isOwnerSuperAdmin && pendingBrandingChange?.status === 'pending' && (
          <div
            data-testid="settings-branding-pending-banner"
            className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 font-bold flex items-center gap-2"
          >
            <Clock className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              {t('settings.brandingPendingBanner', { count: pendingBrandingChange.changedFields.length })}
            </span>
          </div>
        )}

        {/* Logo & Visual Identity */}
        <div className="space-y-3 pb-4 border-b border-slate-100">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-[#F4F8FF] border border-blue-100 flex items-center justify-center p-2 shrink-0 overflow-hidden">
                <StoreLogo className="w-12 h-12" logoUrl={form.logoUrl} />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex flex-wrap items-center gap-1.5">
                  <span>{t('settings.logoSectionTitle')}</span>
                  {lockLogoUrl && (
                    <span className="text-[10px] font-bold text-amber-700">{t('settings.lockedByOwnerBadge')}</span>
                  )}
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {t('settings.logoSectionDesc')}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="settings-logo-upload-btn"
                disabled={lockLogoUrl || readOnlyMode || logoProcessing}
                onClick={() => logoInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 disabled:opacity-50 border border-blue-200 rounded-lg cursor-pointer"
              >
                <ImagePlus className="w-4 h-4" />
                <span>{logoProcessing ? t('settings.logoCompressing') : t('settings.logoUploadBtn')}</span>
              </button>
              <input
                ref={logoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/svg+xml"
                onChange={(e) => void handleLogoUpload(e)}
                className="hidden"
              />
              {form.logoUrl && (
                <button
                  type="button"
                  data-testid="settings-logo-reset-btn"
                  disabled={lockLogoUrl || readOnlyMode}
                  onClick={() => {
                    setPendingLogoPreview(null);
                    setForm((prev) => ({ ...prev, logoUrl: '' }));
                  }}
                  className="inline-flex items-center gap-1 px-3 py-2 font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t('settings.logoResetBtn')}</span>
                </button>
              )}
            </div>
          </div>

          {/* Preview Before Applying */}
          {pendingLogoPreview && (
            <div
              data-testid="settings-logo-preview-card"
              className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3">
                <div className="w-16 h-16 rounded-2xl bg-white border border-blue-300 flex items-center justify-center p-1.5 overflow-hidden shrink-0">
                  <img
                    src={pendingLogoPreview.dataUrl}
                    alt={t('settings.logoPreviewAlt')}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="space-y-0.5 text-[11px]">
                  <div className="font-black text-slate-900">{t('settings.logoPreviewTitle')}</div>
                  <div className="text-slate-600 tabular-nums">
                    {t('settings.logoOriginalSize')}: {pendingLogoPreview.originalSizeKb} KB ← {t('settings.logoAfterCompress')}:{' '}
                    <span className="font-bold text-emerald-700">
                      {pendingLogoPreview.compressedSizeKb} KB
                    </span>
                    {!pendingLogoPreview.wasSanitizedSvg
                      ? ` · ${pendingLogoPreview.width}×${pendingLogoPreview.height}`
                      : ` · ${t('settings.logoSvgSanitized')}`}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="settings-logo-apply-preview-btn"
                  onClick={() => {
                    setForm((prev) => ({ ...prev, logoUrl: pendingLogoPreview.dataUrl }));
                    setPendingLogoPreview(null);
                    onNotify(t('settings.logoAppliedNotice'));
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{t('settings.logoApplyBtn')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPendingLogoPreview(null)}
                  className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 font-bold cursor-pointer"
                >
                  {t('common.cancel')}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Store Details Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              {t('settings.storeNameLabel')}{' '}
              {lockStoreName && (
                <span className="text-[10px] font-bold text-amber-700">{t('settings.lockedByOwnerBadge')}</span>
              )}
            </label>
            <input
              type="text"
              data-testid="settings-store-name-input"
              required
              disabled={lockStoreName || readOnlyMode}
              value={form.storeName}
              onChange={(e) => setForm({ ...form, storeName: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500 disabled:bg-slate-100 disabled:text-slate-500"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              {t('settings.storeSubtitleLabel')}{' '}
              {lockStoreSubtitle && (
                <span className="text-[10px] font-bold text-amber-700">{t('settings.lockedByOwnerBadge')}</span>
              )}
            </label>
            <input
              type="text"
              data-testid="settings-store-subtitle-input"
              disabled={lockStoreSubtitle || readOnlyMode}
              value={form.storeSubtitle}
              onChange={(e) => setForm({ ...form, storeSubtitle: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500 disabled:bg-slate-100 disabled:text-slate-500"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              {t('settings.storePhoneLabel')}{' '}
              {lockPhoneAndAddress && (
                <span className="text-[10px] font-bold text-amber-700">{t('settings.lockedByOwnerBadge')}</span>
              )}
            </label>
            <input
              type="text"
              data-testid="settings-phone-input"
              disabled={lockPhoneAndAddress || readOnlyMode}
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums focus:outline-none focus:border-blue-500 disabled:bg-slate-100 disabled:text-slate-500"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block font-semibold text-slate-700 mb-1">
              {t('settings.storeAddressLabel')}{' '}
              {lockPhoneAndAddress && (
                <span className="text-[10px] font-bold text-amber-700">{t('settings.lockedByOwnerBadge')}</span>
              )}
            </label>
            <input
              type="text"
              data-testid="settings-address-input"
              disabled={lockPhoneAndAddress || readOnlyMode}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500 disabled:bg-slate-100 disabled:text-slate-500"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              {t('settings.taxNumberLabel')}
            </label>
            <input
              type="text"
              value={form.taxNumber || ''}
              onChange={(e) => setForm({ ...form, taxNumber: e.target.value })}
              placeholder={t('settings.taxNumberPlaceholder')}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              {t('settings.invoicePrefixLabel')}{' '}
              {invoiceTplLockedByOwner && (
                <span className="text-[10px] font-bold text-amber-700">{t('settings.lockedByOwnerBadge')}</span>
              )}
            </label>
            <input
              type="text"
              disabled={invoiceTplLockedByOwner}
              value={form.invoicePrefix || ''}
              onChange={(e) => setForm({ ...form, invoicePrefix: e.target.value })}
              placeholder="INV-"
              dir="ltr"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-blue-500 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              {t('settings.nextInvoiceSerialLabel')}
            </label>
            <input
              type="number"
              min="1"
              value={invoiceNumInput}
              onChange={(e) => setInvoiceNumInput(Math.max(1, Number(e.target.value) || 1))}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              {t('settings.currencyShortLabel')}{' '}
              {defaultsLockedByOwner && (
                <span className="text-[10px] font-bold text-amber-700">{t('settings.lockedByOwnerBadge')}</span>
              )}
            </label>
            <input
              type="text"
              disabled={defaultsLockedByOwner}
              value={form.currency}
              onChange={(e) => setForm({ ...form, currency: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">{t('settings.defaultShiftLabel')}</label>
            <input
              type="text"
              value={form.shiftName}
              onChange={(e) => setForm({ ...form, shiftName: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              {t('settings.defaultMinStockLabel')}
            </label>
            <input
              type="number"
              min="1"
              value={form.defaultMinStock}
              onChange={(e) =>
                setForm({ ...form, defaultMinStock: Number(e.target.value) || 5 })
              }
              className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              {t('settings.vatRateShortLabel')}{' '}
              {defaultsLockedByOwner && (
                <span className="text-[10px] font-bold text-amber-700">{t('settings.lockedByOwnerBadge')}</span>
              )}
            </label>
            <input
              type="number"
              disabled={defaultsLockedByOwner}
              min="0"
              max="50"
              step="0.5"
              value={form.vatRate}
              onChange={(e) =>
                setForm({ ...form, vatRate: Math.max(0, Number(e.target.value) || 0) })
              }
              className="w-full px-3 py-2 border border-slate-200 rounded-lg tabular-nums focus:outline-none focus:border-blue-500 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-3 space-y-4 pt-1">
            <div className="flex flex-wrap items-center gap-6">
              <label className={`inline-flex items-center gap-2 font-bold text-slate-800 ${defaultsLockedByOwner ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}>
                <input
                  type="checkbox"
                  disabled={defaultsLockedByOwner}
                  checked={form.vatEnabled}
                  onChange={(e) => setForm({ ...form, vatEnabled: e.target.checked })}
                  className="w-4 h-4 rounded border-slate-300 text-blue-600"
                />
                <span>{t('settings.autoVatCheckbox')}</span>
              </label>

              <label className="inline-flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.darkMode}
                  onChange={(e) => {
                    const next = { ...form, darkMode: e.target.checked };
                    setForm(next);
                    onUpdateSettings(next, invoiceNumInput);
                  }}
                  className="w-4 h-4 rounded border-slate-300 text-blue-600"
                />
                <span>{t('settings.darkModeCheckbox')}</span>
              </label>

              <label className="inline-flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.posTouchMode !== false}
                  onChange={(e) => {
                    const next = { ...form, posTouchMode: e.target.checked };
                    setForm(next);
                    onUpdateSettings(next, invoiceNumInput);
                  }}
                  className="w-4 h-4 rounded border-slate-300 text-blue-600"
                />
                <span>{t('settings.posTouchModeCheckbox')}</span>
              </label>
            </div>

            {/* Primary Accent Color Picker */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Palette className="w-4 h-4 text-blue-600" />
                <div>
                  <div className="font-bold text-slate-800">
                    {t('settings.primaryAccentTitle')}{' '}
                    {lockPrimaryAccent && (
                      <span className="text-[10px] font-bold text-amber-700">{t('settings.lockedByOwnerBadge')}</span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {t('settings.primaryAccentDesc')}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {ACCENT_OPTIONS.map((opt) => {
                  const selected = (form.primaryAccent || 'blue') === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={lockPrimaryAccent || readOnlyMode}
                      onClick={() => {
                        const next = { ...form, primaryAccent: opt.id };
                        setForm(next);
                        onUpdateSettings(next, invoiceNumInput);
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition-all cursor-pointer disabled:opacity-50 ${
                        selected
                          ? 'bg-white border-slate-900 text-slate-900 shadow-sm ring-2 ring-blue-200'
                          : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                        style={{ backgroundColor: opt.swatch }}
                      />
                      <span>{t(opt.labelKey)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <label className="block font-semibold text-slate-700 mb-1">
              {t('settings.invoiceFooterLabel')}{' '}
              {invoiceTplLockedByOwner && (
                <span className="text-[10px] font-bold text-amber-700">{t('settings.lockedByOwnerBadge')}</span>
              )}
            </label>
            <input
              type="text"
              disabled={invoiceTplLockedByOwner}
              value={form.invoiceFooter}
              onChange={(e) => setForm({ ...form, invoiceFooter: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
            />
          </div>

          {/* Phase 9: Egyptian E-Invoice & Printing & Catalog */}
          <div className="sm:col-span-2 lg:col-span-3 p-4 rounded-xl bg-blue-50/50 border border-blue-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {t('settings.eInvoiceSectionTitle')}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {t('settings.eInvoiceSectionDesc')}
                </p>
              </div>
              <label className="inline-flex items-center gap-2 font-bold text-blue-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.eInvoiceEnabled !== false}
                  onChange={(e) =>
                    setForm({ ...form, eInvoiceEnabled: e.target.checked })
                  }
                  className="w-4 h-4 rounded border-blue-300 text-blue-600"
                />
                <span>{t('settings.showQrCheckbox')}</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t('settings.taxActivityCodeLabel')}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={form.taxActivityCode || ''}
                  onChange={(e) =>
                    setForm({ ...form, taxActivityCode: e.target.value })
                  }
                  placeholder={t('settings.taxActivityPlaceholder')}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t('settings.branchTaxCodeLabel')}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={form.branchTaxCode || ''}
                  onChange={(e) =>
                    setForm({ ...form, branchTaxCode: e.target.value })
                  }
                  placeholder="0"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t('settings.defaultPaperLabel')}
                </label>
                <select
                  value={form.printerPaperDefault || 'a4'}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      printerPaperDefault: e.target.value as InvoicePaperSize,
                    })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-bold"
                >
                  <option value="a4">{t('settings.paperA4')}</option>
                  <option value="a5">{t('settings.paperA5')}</option>
                  <option value="80mm">{t('settings.paper80mm')}</option>
                  <option value="58mm">{t('settings.paper58mm')}</option>
                </select>
              </div>
            </div>

            <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
              {t('settings.eInvoiceLegalNotice')}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-blue-100">
              <div className="flex items-center">
                <label className="inline-flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.catalogEnabled !== false}
                    onChange={(e) =>
                      setForm({ ...form, catalogEnabled: e.target.checked })
                    }
                    className="w-4 h-4 rounded border-slate-300 text-blue-600"
                  />
                  <span>{t('settings.enableCatalogCheckbox')}</span>
                </label>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">
                  {t('settings.catalogWelcomeLabel')}
                </label>
                <input
                  type="text"
                  value={form.catalogWelcomeNote || ''}
                  onChange={(e) =>
                    setForm({ ...form, catalogWelcomeNote: e.target.value })
                  }
                  placeholder={t('settings.catalogWelcomePlaceholder')}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                />
              </div>
            </div>
          </div>

          {/* Customizable WhatsApp Templates (separate AR & EN templates) */}
          <div className="sm:col-span-2 lg:col-span-3 p-4 rounded-xl bg-emerald-50/40 border border-emerald-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {t('settings.whatsappTemplatesTitle')}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {t('settings.whatsappVarsLabel')} {'{name}'} {'{store}'} {'{number}'} {'{total}'} {'{paid}'} {'{remaining}'} {'{balance}'} {'{amount}'} {'{validUntil}'} {'{oldestDays}'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg border border-emerald-200 bg-white p-0.5 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setWaTemplateLang('ar')}
                    className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                      waTemplateLang === 'ar'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 hover:bg-emerald-50'
                    }`}
                  >
                    {t('whatsapp.langTabAr')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setWaTemplateLang('en')}
                    className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                      waTemplateLang === 'en'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 hover:bg-emerald-50'
                    }`}
                  >
                    {t('whatsapp.langTabEn')}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setForm(
                      waTemplateLang === 'en'
                        ? { ...form, whatsappTemplatesEn: { ...DEFAULT_WHATSAPP_TEMPLATES_EN } }
                        : { ...form, whatsappTemplates: { ...DEFAULT_WHATSAPP_TEMPLATES_AR } }
                    )
                  }
                  className="px-3 py-1.5 rounded-lg bg-white border border-emerald-200 text-emerald-700 font-bold text-[11px] hover:bg-emerald-50 cursor-pointer"
                >
                  {t('settings.resetWhatsappTemplates')}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" dir={waTemplateLang === 'en' ? 'ltr' : 'rtl'}>
              {(
                [
                  { key: 'invoice', label: t('settings.waTplInvoice') },
                  { key: 'quotation', label: t('settings.waTplQuotation') },
                  { key: 'receipt', label: t('settings.waTplReceipt') },
                  { key: 'debtReminder', label: t('settings.waTplDebtReminder') },
                  { key: 'bulkDebtReminder', label: t('settings.waTplBulkDebtReminder') },
                ] as { key: keyof WhatsAppTemplatesConfig; label: string }[]
              ).map((item) => {
                const defaults =
                  waTemplateLang === 'en'
                    ? DEFAULT_WHATSAPP_TEMPLATES_EN
                    : DEFAULT_WHATSAPP_TEMPLATES_AR;
                const activeMap =
                  waTemplateLang === 'en' ? form.whatsappTemplatesEn : form.whatsappTemplates;
                return (
                  <div
                    key={`${waTemplateLang}-${item.key}`}
                    className={item.key === 'bulkDebtReminder' ? 'sm:col-span-2' : ''}
                  >
                    <label className="block font-semibold text-slate-700 mb-1">
                      {item.label}
                    </label>
                    <textarea
                      rows={2}
                      value={activeMap?.[item.key] ?? defaults[item.key]}
                      onChange={(e) => {
                        const updated = {
                          ...defaults,
                          ...(activeMap || {}),
                          [item.key]: e.target.value,
                        };
                        setForm(
                          waTemplateLang === 'en'
                            ? { ...form, whatsappTemplatesEn: updated }
                            : { ...form, whatsappTemplates: updated }
                        );
                      }}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white text-xs"
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={readOnlyMode}
            className="inline-flex items-center gap-2 px-5 py-2.5 font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{t('settings.saveSettings')}</span>
          </button>
        </div>

        {/* Phase 44: Client Branding Audit Log */}
        {brandingAuditLog.length > 0 && (
          <div
            data-testid="settings-branding-audit-card"
            className="pt-4 border-t border-slate-100 space-y-2.5"
          >
            <div className="font-bold text-slate-900 flex items-center gap-1.5">
              <RotateCcw className="w-4 h-4 text-blue-600" />
              <span>{t('settings.brandingAuditTitle', { count: brandingAuditLog.length })}</span>
            </div>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {brandingAuditLog.slice(0, 10).map((entry) => {
                const statusMeta =
                  entry.status === 'pending_approval'
                    ? { label: t('settings.auditPendingApproval'), cls: 'bg-amber-100 text-amber-800 border-amber-300' }
                    : entry.status === 'approved'
                    ? { label: t('settings.auditApproved'), cls: 'bg-emerald-100 text-emerald-800 border-emerald-300' }
                    : entry.status === 'rejected'
                    ? { label: t('settings.auditRejected'), cls: 'bg-rose-100 text-rose-800 border-rose-300' }
                    : entry.status === 'rolled_back'
                    ? { label: t('settings.auditRolledBack'), cls: 'bg-slate-200 text-slate-700 border-slate-300' }
                    : { label: t('settings.auditApplied'), cls: 'bg-blue-100 text-blue-800 border-blue-300' };
                const canRollback =
                  Boolean(onRollbackBranding) &&
                  (entry.status === 'applied' || entry.status === 'approved') &&
                  !entry.rolledBackAt &&
                  (isOwnerSuperAdmin || brandingLocks.anyFieldUnlocked);
                return (
                  <div
                    key={entry.id}
                    className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/70 flex flex-wrap items-start justify-between gap-2 text-[11px]"
                  >
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${statusMeta.cls}`}>
                          {statusMeta.label}
                        </span>
                        <span className="font-bold text-slate-800">{entry.summary}</span>
                      </div>
                      <div className="text-[10px] text-slate-500 tabular-nums">
                        {entry.actor} · {formatDateTimeArabic(entry.timestamp)}
                      </div>
                      <div className="flex flex-wrap gap-1.5 text-[10px]">
                        {entry.changedFields.map((fk) => {
                          const ov =
                            fk === 'phoneAndAddress'
                              ? `${entry.oldValues.phone || '—'} / ${entry.oldValues.address || '—'}`
                              : (entry.oldValues as Record<string, string | undefined>)[fk];
                          const nv =
                            fk === 'phoneAndAddress'
                              ? `${entry.newValues.phone || '—'} / ${entry.newValues.address || '—'}`
                              : (entry.newValues as Record<string, string | undefined>)[fk];
                          return (
                            <span
                              key={fk}
                              className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-700"
                            >
                              {BRANDING_FIELD_META.find((m) => m.key === fk)?.label || fk}:{' '}
                              <span className="text-rose-600 line-through">
                                {formatBrandingValueLabel(fk, ov)}
                              </span>{' '}
                              ←{' '}
                              <span className="text-emerald-700 font-bold">
                                {formatBrandingValueLabel(fk, nv)}
                              </span>
                            </span>
                          );
                        })}
                      </div>
                    </div>
                    {canRollback && (
                      <button
                        type="button"
                        onClick={() => onRollbackBranding?.(entry)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-bold text-[10px] cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>{t('settings.rollbackBtn')}</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </form>

      {/* Backup & Cloud Migration */}
      <div
        id="settings-backup-section"
        className="bg-white rounded-xl border border-blue-100 p-5 space-y-4 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Archive className="w-4 h-4 text-blue-600" />
              <span>{t('settings.backupSectionTitle')}</span>
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {t('settings.backupSectionDesc')}
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold ${
              todayAutoBackup
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-amber-50 text-amber-800 border border-amber-200'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>
              {todayAutoBackup
                ? t('settings.todayBackupSaved', { date: formatDateTimeArabic(todayAutoBackup.createdAt) })
                : t('settings.autoBackupHint')}
            </span>
          </span>
        </div>

        {/* Manual Snapshot Controls */}
        {onCreateManualBackup && (
          <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
            <input
              type="text"
              value={manualBackupNote}
              onChange={(e) => setManualBackupNote(e.target.value)}
              placeholder={t('settings.manualBackupNotePlaceholder')}
              className="flex-1 min-w-[200px] px-3 py-2 border border-slate-200 rounded-lg bg-white text-xs"
            />
            <button
              type="button"
              onClick={() => {
                onCreateManualBackup(manualBackupNote.trim() || undefined);
                setManualBackupNote('');
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{t('settings.saveManualBackupBtn')}</span>
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={handleExportBackup}
            className="inline-flex items-center gap-2 px-4 py-2 font-bold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{t('settings.exportJsonBtn')}</span>
          </button>

          <button
            type="button"
            disabled={readOnlyMode}
            onClick={() => backupInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>{t('settings.importJsonBtn')}</span>
          </button>
          <input
            ref={backupInputRef}
            type="file"
            accept=".json"
            onChange={handleImportFile}
            className="hidden"
          />

          {onMigrateLocalToCloud && (
            <button
              type="button"
              disabled={migrating || readOnlyMode}
              onClick={async () => {
                setMigrating(true);
                try {
                  const report = await onMigrateLocalToCloud();
                  if (report) setMigrationReport(report);
                } finally {
                  setMigrating(false);
                }
              }}
              className="inline-flex items-center gap-2 px-4 py-2 font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CloudUpload className="w-4 h-4" />
              <span>
                {migrating
                  ? t('settings.migratingToCloud')
                  : hasLocalBackup
                  ? t('settings.migrateLocalToCloud')
                  : t('settings.syncRepairCloud')}
              </span>
            </button>
          )}

          <button
            type="button"
            disabled={resetLocked || readOnlyMode}
            onClick={() => setConfirmResetOpen(true)}
            title={
              resetLocked
                ? t('settings.resetLockedTitle')
                : undefined
            }
            className="inline-flex items-center gap-2 px-4 py-2 font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 disabled:opacity-50 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>
              {resetLocked ? t('settings.resetLockedBtn') : t('settings.resetDefaultsBtn')}
            </span>
          </button>

          {onClearAllData && (
            <button
              type="button"
              disabled={readOnlyMode}
              onClick={() => setConfirmZeroOpen(true)}
              data-testid="admin-zero-app-btn"
              className="inline-flex items-center gap-2 px-4 py-2 font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 rounded-lg whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
            >
              <AlertTriangle className="w-4 h-4" />
              <span>تصفير التطبيق بالكامل</span>
            </button>
          )}
        </div>

        {/* Saved Snapshots Log */}
        <div className="space-y-2 pt-2">
          <div className="font-bold text-slate-800">
            {t('settings.backupHistoryTitle', { count: formatNumber(backupHistory.length) })}
          </div>
          {backupHistory.length === 0 ? (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-center text-slate-500">
              {t('settings.backupHistoryEmpty')}
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-start border-collapse">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 text-[11px]">
                  <tr>
                    <th className="py-2.5 px-3 font-bold">{t('settings.colDateTime')}</th>
                    <th className="py-2.5 px-3 font-bold">{t('settings.colType')}</th>
                    <th className="py-2.5 px-3 font-bold">{t('settings.colProductsStock')}</th>
                    <th className="py-2.5 px-3 font-bold">{t('settings.colInvoicesSales')}</th>
                    <th className="py-2.5 px-3 font-bold">{t('settings.colTreasuryBalance')}</th>
                    <th className="py-2.5 px-3 font-bold">{t('settings.colActions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {backupHistory.map((rec) => {
                    const kindLabel =
                      rec.kind === 'auto_daily'
                        ? t('settings.kindAutoDaily')
                        : rec.kind === 'pre_restore'
                        ? t('settings.kindPreRestore')
                        : t('settings.kindManual');
                    const kindCls =
                      rec.kind === 'auto_daily'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : rec.kind === 'pre_restore'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-blue-50 text-blue-800 border-blue-200';
                    return (
                      <tr key={rec.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 tabular-nums">
                          <div className="font-bold text-slate-900">
                            {formatDateTimeArabic(rec.createdAt)}
                          </div>
                          {rec.note && (
                            <div className="text-[11px] text-slate-500">{rec.note}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-bold ${kindCls}`}>
                            {kindLabel}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 tabular-nums">
                          {formatNumber(rec.summary.productsCount)} {t('settings.itemsWord')} ({formatNumber(rec.summary.totalStockUnits)} {t('settings.unitLabel')})
                        </td>
                        <td className="py-2.5 px-3 tabular-nums">
                          {formatNumber(rec.summary.invoicesCount)} {t('settings.invoicesWord')} ({formatCurrency(rec.summary.totalSalesAmount, settings.currency)})
                        </td>
                        <td className="py-2.5 px-3 font-bold text-emerald-700 tabular-nums">
                          {formatCurrency(rec.summary.treasuryBalance, settings.currency)}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-1.5">
                            {onRestoreBackupSnapshot && (
                              <button
                                type="button"
                                onClick={() => setPendingRestoreRecord(rec)}
                                className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-[11px] cursor-pointer"
                              >
                                {t('settings.restoreBtn')}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                const blob = new Blob([rec.payloadJson], {
                                  type: 'application/json',
                                });
                                const url = URL.createObjectURL(blob);
                                const link = document.createElement('a');
                                link.href = url;
                                link.download = `almakhzan-${rec.env}-${rec.dateKey}.json`;
                                link.click();
                                URL.revokeObjectURL(url);
                                onNotify(t('settings.backupDownloadedMsg'));
                              }}
                              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] cursor-pointer"
                            >
                              {t('common.download')}
                            </button>
                            {onDeleteBackupSnapshot && (
                              <button
                                type="button"
                                onClick={() => onDeleteBackupSnapshot(rec.id)}
                                title={t('settings.deleteSnapshotTitle')}
                                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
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

        {migrationReport && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex flex-wrap items-center gap-4 tabular-nums">
            <span className="font-extrabold">{t('settings.migrationSuccessTitle')}</span>
            <span>{formatNumber(migrationReport.productsCount)} {t('settings.itemsWord')}</span>
            <span>{formatNumber(migrationReport.invoicesCount)} {t('settings.invoicesWord')}</span>
            <span>{formatNumber(migrationReport.customersCount)} {t('settings.partiesWord')}</span>
            <span>{formatNumber(migrationReport.journalEntriesCount)} {t('settings.journalWord')}</span>
            <span>{formatNumber(migrationReport.branchesCount)} {t('settings.branchesWord')}</span>
          </div>
        )}
      </div>

      {/* Environment Separation, Publishing & Security Audit */}
      <div className="bg-white rounded-xl border border-blue-100 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Globe className="w-4 h-4 text-blue-600" />
              <span>{t('settings.envSectionTitle')}</span>
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {t('settings.envSectionDesc')}
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-bold tabular-nums">
            {t('settings.versionLabel')} v{APP_VERSION}
          </span>
        </div>

        {onSwitchEnvironment && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <button
              type="button"
              disabled={envSwitchLocked}
              onClick={() => onSwitchEnvironment('live')}
              className={`p-3.5 rounded-xl border text-start transition-all cursor-pointer disabled:opacity-50 ${
                activeEnv === 'live'
                  ? 'bg-emerald-50/70 border-emerald-400 ring-2 ring-emerald-200'
                  : 'bg-slate-50 border-slate-200 hover:bg-white'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold text-slate-900 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>{t('settings.liveEnvTitle')}</span>
                </span>
                {activeEnv === 'live' && (
                  <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold">
                    {t('settings.activeNowBadge')}
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-600 mt-1">
                {t('settings.cloudPathLabel')} <code dir="ltr">stores/{getStoreIdForEnvironment('live')}</code> · {t('settings.liveEnvDesc')}
              </div>
            </button>

            <button
              type="button"
              disabled={envSwitchLocked}
              onClick={() => onSwitchEnvironment('staging')}
              className={`p-3.5 rounded-xl border text-start transition-all cursor-pointer disabled:opacity-50 ${
                activeEnv === 'staging'
                  ? 'bg-amber-50/80 border-amber-400 ring-2 ring-amber-200'
                  : 'bg-slate-50 border-slate-200 hover:bg-white'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold text-slate-900 flex items-center gap-1.5">
                  <FlaskConical className="w-4 h-4 text-amber-600" />
                  <span>{t('settings.stagingEnvTitle')}</span>
                </span>
                {activeEnv === 'staging' && (
                  <span className="px-2 py-0.5 rounded bg-amber-600 text-white text-[10px] font-bold">
                    {t('settings.activeNowBadge')}
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-600 mt-1">
                {t('settings.cloudPathLabel')} <code dir="ltr">stores/{getStoreIdForEnvironment('staging')}</code> · {t('settings.stagingEnvDesc')}
              </div>
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {/* Security Audit Checklist */}
          <div className="p-3.5 rounded-xl bg-emerald-50/50 border border-emerald-200 space-y-2">
            <div className="font-extrabold text-emerald-950 flex items-center gap-1.5">
              <KeyRound className="w-4 h-4 text-emerald-700" />
              <span>{t('settings.securityChecklistTitle')}</span>
            </div>
            <ul className="space-y-1.5 text-[11px] text-emerald-900">
              <li className="flex items-start gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                <span>{t('settings.secCheck1')}</span>
              </li>
              <li className="flex items-start gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                <span>{t('settings.secCheck2')}</span>
              </li>
              <li className="flex items-start gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                <span>{t('settings.secCheck3')}</span>
              </li>
            </ul>
          </div>

          {/* AI Studio Publishing & Custom Domain */}
          <div className="p-3.5 rounded-xl bg-blue-50/50 border border-blue-200 space-y-2">
            <div className="font-extrabold text-blue-950 flex items-center gap-1.5">
              <Lock className="w-4 h-4 text-blue-700" />
              <span>{t('settings.publishStepsTitle')}</span>
            </div>
            <ol className="list-decimal ps-4 space-y-1 text-[11px] text-blue-950 leading-relaxed">
              <li>{t('settings.pubStep1')}</li>
              <li>{t('settings.pubStep2')}</li>
              <li>{t('settings.pubStep3')}</li>
              <li>{t('settings.pubStep4')}</li>
            </ol>
          </div>
        </div>
      </div>

      {/* Internal Error Log (Admin Only) */}
      <div className="bg-white rounded-xl border border-blue-100 p-5 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span>{t('settings.errorLogTitle', { count: formatNumber(errorLogs.length) })}</span>
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {t('settings.errorLogDesc')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={errorSearch}
              onChange={(e) => setErrorSearch(e.target.value)}
              placeholder={t('settings.errorLogSearchPlaceholder')}
              className="px-3 py-1.5 border border-slate-200 rounded-lg text-xs"
            />
            {errorLogs.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const blob = new Blob([JSON.stringify(errorLogs, null, 2)], {
                    type: 'application/json',
                  });
                  const url = URL.createObjectURL(blob);
                  const link = document.createElement('a');
                  link.href = url;
                  link.download = `almakhzan-error-logs-${new Date().toISOString().slice(0, 10)}.json`;
                  link.click();
                  URL.revokeObjectURL(url);
                  onNotify(t('settings.errorLogExportedMsg'));
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 font-bold hover:bg-blue-100 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{t('common.export')}</span>
              </button>
            )}
            {onClearErrorLogs && errorLogs.length > 0 && (
              <button
                type="button"
                onClick={onClearErrorLogs}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 font-bold hover:bg-rose-100 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{t('settings.clearLogBtn')}</span>
              </button>
            )}
          </div>
        </div>

        {filteredErrorLogs.length === 0 ? (
          <div className="p-4 rounded-xl bg-emerald-50/50 border border-emerald-200 text-center text-emerald-800 font-semibold">
            {t('settings.errorLogEmpty')}
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-xl max-h-72 overflow-y-auto desktop-scroll">
            <table className="w-full text-start border-collapse">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 text-[11px] sticky top-0">
                <tr>
                  <th className="py-2 px-3 font-bold">{t('settings.colTime')}</th>
                  <th className="py-2 px-3 font-bold">{t('settings.colPage')}</th>
                  <th className="py-2 px-3 font-bold">{t('settings.colUser')}</th>
                  <th className="py-2 px-3 font-bold">{t('settings.colErrorText')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredErrorLogs.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/70 align-top">
                    <td className="py-2 px-3 whitespace-nowrap tabular-nums text-slate-600">
                      {formatDateTimeArabic(entry.timestamp)}
                    </td>
                    <td className="py-2 px-3 font-bold text-slate-800 whitespace-nowrap">
                      {entry.page}
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap text-slate-700">
                      {entry.userName}
                    </td>
                    <td className="py-2 px-3">
                      <div className="font-bold text-rose-700">{entry.message}</div>
                      {entry.rawDetails && (
                        <details className="mt-1">
                          <summary className="text-[10px] text-slate-500 cursor-pointer">
                            {t('errors.technicalDetails')}
                          </summary>
                          <pre className="mt-1 p-2 rounded bg-slate-100 text-[10px] font-mono overflow-x-auto" dir="ltr">
                            {entry.rawDetails}
                          </pre>
                        </details>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* PWA & Production Tools */}
      <div className="bg-white rounded-xl border border-blue-100 p-5 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-blue-600" />
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {t('settings.pwaSectionTitle')}
              </h2>
              <p className="text-slate-500">
                {t('settings.pwaSectionDesc')}
              </p>
            </div>
          </div>
          <PWAInstallButton />
        </div>

        {onOpenTab && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => onOpenTab('dataIntegrity')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 font-bold cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{t('settings.btnIntegrityCheck')}</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenTab('journalLedger')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 font-bold cursor-pointer"
            >
              <BookOpen className="w-4 h-4" />
              <span>{t('settings.btnJournalLedger')}</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenTab('branches')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 font-bold cursor-pointer"
            >
              <Building2 className="w-4 h-4" />
              <span>{t('settings.btnBranches')}</span>
            </button>
            {onToggleTrainingMode && (
              <button
                type="button"
                onClick={() => onToggleTrainingMode(!trainingMode)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 font-bold cursor-pointer"
              >
                <GraduationCap className="w-4 h-4" />
                <span>{trainingMode ? t('settings.btnExitTraining') : t('settings.btnStartTraining')}</span>
              </button>
            )}
            {onReplayOnboarding && (
              <button
                type="button"
                onClick={onReplayOnboarding}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 font-bold cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>{t('settings.btnReplayOnboarding')}</span>
              </button>
            )}
          </div>
        )}
      </div>

      <ConfirmModal
        open={confirmResetOpen}
        title={t('settings.confirmResetTitle')}
        message={t('settings.confirmResetMsg')}
        confirmLabel={t('settings.confirmResetBtn')}
        onConfirm={() => {
          onResetDefaults();
          setConfirmResetOpen(false);
        }}
        onCancel={() => setConfirmResetOpen(false)}
      />

      <ConfirmModal
        open={confirmZeroOpen}
        title="تصفير التطبيق بالكامل"
        message="هل أنت متأكد من تصفير التطبيق بالكامل؟ سيتم مسح جميع الأصناف والفواتير والعملاء والموردين والحسابات والبدء ببيانات فارغة تماماً."
        confirmLabel="نعم، تصفير التطبيق"
        onConfirm={() => {
          onClearAllData?.();
          setConfirmZeroOpen(false);
        }}
        onCancel={() => setConfirmZeroOpen(false)}
      />

      <ConfirmModal
        open={Boolean(pendingRestoreRecord)}
        title={t('settings.confirmRestoreTitle')}
        message={
          pendingRestoreRecord
            ? t('settings.confirmRestoreMsg', {
                date: formatDateTimeArabic(pendingRestoreRecord.createdAt),
                products: formatNumber(pendingRestoreRecord.summary.productsCount),
                invoices: formatNumber(pendingRestoreRecord.summary.invoicesCount),
              })
            : ''
        }
        confirmLabel={t('settings.confirmRestoreBtn')}
        onConfirm={() => {
          if (pendingRestoreRecord && onRestoreBackupSnapshot) {
            onRestoreBackupSnapshot(pendingRestoreRecord);
          }
          setPendingRestoreRecord(null);
        }}
        onCancel={() => setPendingRestoreRecord(null)}
      />
    </div>
  );
};
