import { PrimaryAccentColor } from './store';
import type {
  BusinessActivityId,
  BusinessSectorIconId,
  BusinessSectorItem,
} from '../utils/loginAndSectors';

export type { BusinessActivityId, BusinessSectorIconId, BusinessSectorItem };

export type PlatformModuleId =
  | 'pos'
  | 'purchases'
  | 'inventory'
  | 'warehouses'
  | 'branches'
  | 'deliveries'
  | 'onlineOrders'
  | 'warranties'
  | 'projects'
  | 'chequesInstallments'
  | 'taxes'
  | 'partners'
  | 'reports'
  | 'budgetPlanning'
  | 'profitabilityDeep'
  | 'cashFlowForecast'
  | 'invoiceDesigner'
  | 'aiAssistant';

export interface LogoPlacementFlags {
  login: boolean;
  header: boolean;
  invoice: boolean;
  reports: boolean;
  pwaIcon: boolean;
  favicon: boolean;
}

export interface BrandingConfig {
  storeName: string;
  storeSubtitle: string;
  logoUrl: string;
  showLogoIn: LogoPlacementFlags;
  primaryAccent: PrimaryAccentColor;
  customPrimaryHex?: string;
  loginBackgroundUrl?: string;
  footerCopyright: string;
  supportPhone: string;
  supportWhatsapp: string;
  loginCardTitle?: string;
  loginCardSubtitle?: string;
  sectorsSectionTitle?: string;
  sectorsSectionVisible?: boolean;
  sectorsMoreText?: string;
  sectors?: BusinessSectorItem[];
  businessActivity?: BusinessActivityId;
}

export type LicensePlan = 'trial' | 'monthly' | 'yearly' | 'lifetime';

export interface LicenseRenewalRecord {
  id: string;
  date: string;
  actor: string;
  action:
    | 'extend'
    | 'manual_date'
    | 'activation_code'
    | 'suspend'
    | 'reactivate'
    | 'plan_change'
    | 'init';
  plan: LicensePlan;
  previousEndDate: string;
  newEndDate: string;
  durationDays?: number;
  note: string;
}

export type PostExpiryMode = 'full_lock' | 'read_only';

export interface LicenseConfig {
  customerName: string;
  licenseKey: string;
  plan: LicensePlan;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  graceDays: number;
  maxUsers: number;
  maxBranches: number;
  suspended: boolean;
  suspendReason: string;
  lastRedeemedCodeHash?: string;
  expiredActionMode?: PostExpiryMode;
  alertDays?: number[];
  urgentDays?: number;
  customWarningMessage?: string;
  renewalsHistory: LicenseRenewalRecord[];
}

export interface AuthorizedDeviceRecord {
  id: string;
  label: string;
  osBrowser: string;
  firstSeenAt: string;
  lastSeenAt: string;
  status: 'active' | 'suspended';
  isBoundPrimary?: boolean;
  addedBy: string;
}

export interface DeviceActivationCodeRecord {
  id: string; // SHA-256 hash of normalized code
  codePreview: string;
  label?: string;
  createdAt: string;
  used: boolean;
  usedAt?: string;
  usedByDeviceId?: string;
  usedByDeviceLabel?: string;
}

export interface DeviceProtectionConfig {
  restrictToAuthorizedDevices: boolean;
  bindCopyToDevice: boolean;
  boundDeviceId?: string;
  maxDevices: number;
  authorizedDevices: AuthorizedDeviceRecord[];
  deviceActivationCodes: DeviceActivationCodeRecord[];
}

export interface ActivationCodeRecord {
  id: string; // SHA-256 hash of normalized code
  codePreview: string;
  durationDays: number;
  plan: Exclude<LicensePlan, 'lifetime'>;
  createdAt: string;
  expiresAt?: string;
  used: boolean;
  usedAt?: string;
  usedBy?: string;
  usedByStore?: string;
}

export interface LockedAdminControls {
  lockBranding: boolean;
  lockSubscription: boolean;
  lockRolePermissions: boolean;
  lockUsersManagement: boolean;
  lockEnvironmentSwitch: boolean;
  lockBackupReset: boolean;
}

export interface UserGovernanceOverride {
  uid: string;
  disabledByOwner?: boolean;
  forcePasswordReset?: boolean;
  sessionRevokedBefore?: string;
}

export interface MaintenanceConfig {
  enabled: boolean;
  message: string;
}

export interface AnnouncementConfig {
  enabled: boolean;
  message: string;
  startDate: string;
  endDate: string;
  tone?: 'info' | 'warning' | 'urgent';
}

export interface SecurityPolicyConfig {
  idleTimeoutMinutes: number;
  maxFailedAttempts: number;
  lockoutMinutes: number;
  minPasswordLength: number;
  requireStrongPassword: boolean;
  forceLogoutEpoch: number;
  maxRememberMeDays?: number;
}

export interface PlatformControlState {
  storeId: string;
  branding: BrandingConfig;
  license: LicenseConfig;
  disabledModules: PlatformModuleId[];
  lockedAdminControls: LockedAdminControls;
  userOverrides: Record<string, UserGovernanceOverride>;
  maintenance: MaintenanceConfig;
  announcement: AnnouncementConfig;
  securityPolicy: SecurityPolicyConfig;
  deviceProtection?: DeviceProtectionConfig;
  serverTimeAnchorMs?: number;
  updatedAt: string;
}

export interface PublicBrandingProjection {
  storeId: string;
  storeName: string;
  storeSubtitle: string;
  logoUrl: string;
  showLogoLogin: boolean;
  primaryAccent: PrimaryAccentColor;
  customPrimaryHex?: string;
  loginBackgroundUrl?: string;
  footerCopyright: string;
  supportPhone: string;
  supportWhatsapp: string;
  maintenanceEnabled: boolean;
  maintenanceMessage: string;
  licenseEndDate?: string;
  licensePlan?: LicensePlan;
  licenseGraceDays?: number;
  licenseSuspended?: boolean;
  licenseSuspendReason?: string;
  licenseAlertDays?: number[];
  licenseUrgentDays?: number;
  licenseWarningTemplate?: string;
  loginCardTitle?: string;
  loginCardSubtitle?: string;
  sectorsSectionTitle?: string;
  sectorsSectionVisible?: boolean;
  sectorsMoreText?: string;
  sectors?: BusinessSectorItem[];
  businessActivity?: BusinessActivityId;
  maxLoginFailedAttempts?: number;
  loginLockoutMinutes?: number;
  updatedAt: string;
}

export interface OwnerLoginEntry {
  id: string;
  timestamp: string;
  deviceSummary: string;
  userAgent: string;
  outcome: 'success' | 'failed' | 'locked' | 'password_changed';
}

export interface OwnerAuditEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  target: string;
  details: string;
}

export interface OwnerVaultState {
  username: string;
  passwordSalt: string;
  passwordHash: string;
  iterations: number;
  mustChangePassword: boolean;
  failedAttempts: number;
  lockedUntil?: string;
  sessionVersion: number;
  passwordUpdatedAt?: string;
  loginHistory: OwnerLoginEntry[];
  activationCodes: ActivationCodeRecord[];
}

export interface ServerClockState {
  offsetMs: number;
  lastServerTimeMs: number | null;
  maxObservedServerTimeMs: number;
  tamperDetected: boolean;
  tamperReason?: string;
}

export type LicenseLifecycleStatus =
  | 'active'
  | 'grace'
  | 'expired_readonly'
  | 'suspended';

export type LicenseAlertLevel =
  | 'none'
  | 'day30'
  | 'day15'
  | 'day7'
  | 'day3'
  | 'daily'
  | 'grace'
  | 'expired'
  | 'suspended';

export interface EvaluatedLicenseStatus {
  status: LicenseLifecycleStatus;
  daysRemaining: number | null;
  graceDaysRemaining: number | null;
  alertLevel: LicenseAlertLevel;
  alertMessage: string | null;
  formattedBannerMessage: string | null;
  shouldShowWarningBanner: boolean;
  requiresUrgentDailyModal: boolean;
  postExpiryMode: PostExpiryMode;
  isFullLockExpired: boolean;
  isReadOnly: boolean;
  isBlockedBySuspension: boolean;
  trustedDateIso: string;
  trustedNowMs: number;
}

export interface PlatformExportBundle {
  bundleType: 'almakhzan_platform_config_v1';
  exportedAt: string;
  branding: BrandingConfig;
  disabledModules: PlatformModuleId[];
  lockedAdminControls: LockedAdminControls;
  securityPolicy: SecurityPolicyConfig;
  licenseTemplate: Pick<
    LicenseConfig,
    'plan' | 'graceDays' | 'maxUsers' | 'maxBranches'
  >;
}

export interface OwnerRegistryRecord {
  uid: string;
  email: string;
  role: 'platform_owner';
  tenantStoreId: string;
  bootstrappedAt: string;
  lastLoginAt: string;
  revokedBefore?: string;
  username?: string;
  mustChangePassword?: boolean;
  passwordChangedAt?: string;
}

export interface OwnerSessionRecord {
  id: string;
  uid: string;
  deviceId: string;
  deviceSummary: string;
  userAgent: string;
  startedAt: string;
  lastActiveAt: string;
  active: boolean;
  terminatedAt?: string;
}

export interface SecurityAlertRecord {
  id: string;
  timestamp: string;
  attemptedPath: string;
  actorUid: string;
  actorEmail: string;
  emailVerified: boolean;
  deviceSummary: string;
  userAgent: string;
  reason: string;
  acknowledged?: boolean;
}

