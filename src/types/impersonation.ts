import { SaaSClientRecord } from './marketing';
import { UserRole } from './store';

export type OwnerImpersonationMode = 'preview' | 'setup';

export type OwnerPreviewViewport = 'desktop' | 'tablet' | 'mobile';

export interface OwnerImpersonationSession {
  client: SaaSClientRecord;
  tenantStoreId: string;
  mode: OwnerImpersonationMode;
  viewAsRole: UserRole;
  viewAsUserUid?: string;
  viewAsUserName?: string;
  viewport: OwnerPreviewViewport;
  startedAtIso: string;
  lastActivityMs: number;
  confirmedSetupWrite: boolean;
}

export interface TenantFieldRulesConfig {
  hideBarcode?: boolean;
  hideTaxField?: boolean;
  hideDiscountField?: boolean;
  hideWholesalePrice?: boolean;
  hideNotesField?: boolean;
  hideSalesperson?: boolean;
  requireCustomerPhone?: boolean;
}

export interface TenantTerminologyConfig {
  invoiceLabel?: string;
  customerLabel?: string;
  supplierLabel?: string;
  productLabel?: string;
  treasuryLabel?: string;
}

export interface TenantPrintDefaultsConfig {
  defaultPaperSize?: 'a4' | 'a5' | 'thermal80' | 'thermal58';
  showLogo?: boolean;
  showQrCode?: boolean;
  invoicePrefix?: string;
  footerNote?: string;
}

export interface TenantFormulaDefaultsConfig {
  currency?: string;
  vatEnabled?: boolean;
  vatRate?: number;
  defaultMinStock?: number;
  inventoryValuationMethod?: 'cost' | 'sell' | 'midpoint';
  maxDiscountPercent?: number;
}

export interface TenantNotificationPrefsConfig {
  lowStockAlerts?: boolean;
  debtOverdueAlerts?: boolean;
  dailyClosingReminder?: boolean;
  expiryAlerts?: boolean;
}

export interface TenantLimitsOverrideConfig {
  maxUsers?: number;
  maxBranches?: number;
  maxWarehouses?: number;
  maxProducts?: number;
  maxStorageMb?: number;
  maxRememberMeDays?: number;
  maxDevices?: number;
}

export interface OwnerTenantProfileExtras {
  tenantId: string;
  privateOwnerNotes: string;
  fieldRules: TenantFieldRulesConfig;
  terminology: TenantTerminologyConfig;
  printDefaults: TenantPrintDefaultsConfig;
  formulaDefaults: TenantFormulaDefaultsConfig;
  notificationPrefs: TenantNotificationPrefsConfig;
  limits: TenantLimitsOverrideConfig;
  updatedAt: string;
}
