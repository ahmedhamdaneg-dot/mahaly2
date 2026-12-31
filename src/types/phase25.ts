import { BusinessProfileId } from './businessProfile';
import { TenantAdaptiveState } from './businessProfile';
import { LicensePlan, PlatformControlState, PlatformModuleId } from './platform';
import { NavTab, StoreState, UserRole } from './store';

export interface TenantPreserveOptions {
  invoiceDesign: boolean;
  logoIdentity: boolean;
  enabledModules: boolean;
  businessProfile: boolean;
  packageSettings: boolean;
  subscriptionData: boolean;
}

export const DEFAULT_PRESERVE_OPTIONS: TenantPreserveOptions = {
  invoiceDesign: true,
  logoIdentity: true,
  enabledModules: true,
  businessProfile: true,
  packageSettings: true,
  subscriptionData: true,
};

export interface TenantResetItemCounts {
  products: number;
  invoices: number;
  customers: number;
  suppliers: number;
  treasuryTransactions: number;
  cheques: number;
  partners: number;
  stocktakes: number;
  stockTransfers: number;
  employees: number;
  auditLogs: number;
  purchaseInvoices: number;
}

export interface TenantResetBackupRecord {
  id: string;
  tenantId: string;
  storeName: string;
  createdAt: string;
  expiresAt: string; // +30 days
  createdBy: string;
  preserveOptions: TenantPreserveOptions;
  itemCounts: TenantResetItemCounts;
  storeSnapshot: StoreState;
  adaptiveSnapshot?: TenantAdaptiveState;
  platformSnapshot?: PlatformControlState;
}

export type ScreenSectionId =
  | 'sales'
  | 'purchases'
  | 'inventory'
  | 'finance'
  | 'partners'
  | 'reports'
  | 'settings'
  | 'advanced';

export interface ScreenCatalogEntry {
  tab: NavTab;
  sectionId: ScreenSectionId;
  label: string;
  description: string;
  isCoreProtected?: boolean;
  moduleId?: PlatformModuleId;
}

export interface ScreenSectionMeta {
  id: ScreenSectionId;
  label: string;
  description: string;
}

export interface ScreenPresetRecord {
  id: string;
  name: string;
  description: string;
  isBuiltIn: boolean;
  hiddenTabs: NavTab[];
  createdAt: string;
}

export interface TenantScreenConfig {
  tenantId: string;
  hiddenTabs: NavTab[];
  appliedPresetId?: string;
  maxAllowedScreens?: number;
  updatedAt: string;
  updatedBy: string;
}

export interface ProvisionedClientAccount {
  id: string;
  tenantId: string;
  email: string;
  username: string;
  fullName: string;
  role: UserRole;
  tempPasswordSalt: string;
  tempPasswordHash: string;
  tempPasswordIterations: number;
  mustChangePassword: boolean;
  active: boolean;
  sessionVersion: number;
  createdAt: string;
  createdBy: string;
  lastLoginAt?: string;
  credentialsSentAt?: string;
  credentialsUpdatedBySupportAt?: string;
  failedLoginAttempts?: number;
  lockedUntil?: string;
  updatedAt?: string;
}

export type BoundCodeStatus = 'generated' | 'used' | 'cancelled' | 'expired';

export interface BoundRenewalCodeRecord {
  id: string; // SHA-256 hash of normalized code
  codePreview: string;
  tenantId: string;
  clientName: string;
  boundEmail: string;
  durationDays: number;
  plan: Exclude<LicensePlan, 'lifetime'>;
  createdAt: string;
  expiresAt?: string; // YYYY-MM-DD optional expiry for unused code
  status: BoundCodeStatus;
  usedAt?: string;
  usedByEmail?: string;
  cancelledAt?: string;
  note?: string;
}

export interface CodeRedemptionLockoutState {
  failedAttempts: number;
  lockedUntil?: string;
  lastAttemptAt?: string;
}

export interface DeliveryChecklistItem {
  id:
    | 'activity_selected'
    | 'screens_configured'
    | 'identity_logo'
    | 'account_created'
    | 'subscription_set'
    | 'empty_of_demo'
    | 'credentials_sent'
    | 'owner_approved';
  label: string;
  done: boolean;
  detail: string;
}

export interface DeliveryChecklistState {
  tenantId: string;
  credentialsSent: boolean;
  credentialsSentAt?: string;
  verifiedReadyAt?: string;
  updatedAt: string;
}

export interface TenantLifecycleData {
  backups: TenantResetBackupRecord[];
  screenConfigs: Record<string, TenantScreenConfig>;
  screenPresets: ScreenPresetRecord[];
  provisionedAccounts: ProvisionedClientAccount[];
  boundCodes: BoundRenewalCodeRecord[];
  codeLockouts: Record<string, CodeRedemptionLockoutState>;
  deliveryChecklists: Record<string, DeliveryChecklistState>;
}

export interface CreateTenantClientOptions {
  startEmpty: boolean;
  businessProfileId: BusinessProfileId;
  email: string;
  username: string;
  fullName: string;
  role: UserRole;
  tempPassword?: string;
}

export const SUPPORT_PHONE_DISPLAY = '01270502567';
export const SUPPORT_WHATSAPP_NUMBER = '201270502567';
export const BACKUP_RETENTION_DAYS = 30;
export const CODE_MAX_FAILED_ATTEMPTS = 5;
export const CODE_LOCKOUT_MINUTES = 15;
