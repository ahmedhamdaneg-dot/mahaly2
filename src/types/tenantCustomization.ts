import { CategoryId, NavTab, PrimaryAccentColor, UserRole } from './store';

export type TenantActionKey =
  | 'delete'
  | 'edit'
  | 'discount'
  | 'editPrice'
  | 'return'
  | 'exportExcel'
  | 'import'
  | 'print'
  | 'whatsapp'
  | 'changeDate';

export type TenantFormId =
  | 'salesInvoice'
  | 'purchaseInvoice'
  | 'product'
  | 'customer'
  | 'supplier'
  | 'expense'
  | 'partner';

export type FieldVisibilityMode = 'visible' | 'hidden' | 'readonly';

export type CustomFieldType = 'text' | 'number' | 'date' | 'select' | 'checkbox';

export interface FormFieldRule {
  fieldKey: string;
  label: string;
  defaultLabel: string;
  visibility: FieldVisibilityMode;
  required: boolean;
  defaultValue: string;
  order: number;
}

export interface CustomFieldDefinition {
  id: string;
  formId: TenantFormId;
  label: string;
  type: CustomFieldType;
  visibility: FieldVisibilityMode;
  required: boolean;
  defaultValue: string;
  options?: string[];
  order: number;
}

export interface FormCustomizationConfig {
  fields: FormFieldRule[];
  customFields: CustomFieldDefinition[];
}

export type TileIconKey =
  | 'default'
  | 'ShoppingCart'
  | 'Package'
  | 'Users'
  | 'Receipt'
  | 'Vault'
  | 'TrendingUp'
  | 'FileText'
  | 'Briefcase'
  | 'Settings'
  | 'Truck'
  | 'BarChart3'
  | 'ClipboardCheck'
  | 'Shield'
  | 'Tags'
  | 'Clock'
  | 'Star';

export type TileColorKey =
  | 'default'
  | 'blue'
  | 'emerald'
  | 'amber'
  | 'sky'
  | 'indigo'
  | 'violet'
  | 'rose'
  | 'slate';

export interface TileCustomizationOverride {
  tileKey: string;
  label?: string;
  icon?: TileIconKey;
  color?: TileColorKey;
  /** @deprecated Phase 39: Tile visibility derives solely from hiddenTabs. Kept only for reading pre-migration records. */
  hidden?: boolean;
  order?: number;
}

export type SensitiveInfoKey =
  | 'purchasePrice'
  | 'profits'
  | 'profitMargin'
  | 'treasuryBalance'
  | 'partnerShareData';

export type SensitiveVisibilityMatrix = Record<
  UserRole,
  Record<SensitiveInfoKey, boolean>
>;

export type DashboardKpiKey =
  | 'todaySales'
  | 'monthNetProfit'
  | 'treasuryBalance'
  | 'receivablesPayables'
  | 'sharePrice'
  | 'lowStock'
  | 'weeklyChart'
  | 'latestTransactions';

export interface TenantListRestrictions {
  posAllowedProductIds: string[];
  posHiddenCategories: CategoryId[];
  maxDiscountPercent: number; // 0..100
  preventSellBelowCost: boolean;
  invoiceEditWindowHours: number; // 0 = no limit
}

export type TenantLockableGroupKey =
  | 'branding'
  | 'appearance'
  | 'language'
  | 'screens'
  | 'fields'
  | 'actions'
  | 'sensitive'
  | 'restrictions'
  | 'invoiceTemplate'
  | 'defaults'
  | 'terminology'
  | 'notifications'
  | 'usageLimits';

export type TenantBrandingFieldKey =
  | 'storeName'
  | 'storeSubtitle'
  | 'logoUrl'
  | 'primaryAccent'
  | 'phoneAndAddress';

export interface TenantBrandingPermissionsConfig {
  allowStoreName: boolean;
  allowStoreSubtitle: boolean;
  allowLogoUrl: boolean;
  allowPrimaryAccent: boolean;
  allowPhoneAndAddress: boolean;
  requireOwnerApproval: boolean;
  showPoweredBy: boolean;
}

export interface TenantBrandingValuesSnapshot {
  storeName?: string;
  storeSubtitle?: string;
  logoUrl?: string;
  primaryAccent?: PrimaryAccentColor;
  phone?: string;
  address?: string;
}

export interface TenantBrandingPendingChange {
  id: string;
  tenantId: string;
  tenantName: string;
  requestedBy: string;
  requestedAt: string;
  oldValues: TenantBrandingValuesSnapshot;
  newValues: TenantBrandingValuesSnapshot;
  changedFields: TenantBrandingFieldKey[];
  status: 'pending' | 'approved' | 'rejected';
  reviewedAt?: string;
  reviewedBy?: string;
  reviewNote?: string;
}

export type TenantBrandingAuditStatus =
  | 'applied'
  | 'pending_approval'
  | 'approved'
  | 'rejected'
  | 'rolled_back';

export interface TenantBrandingAuditEntry {
  id: string;
  tenantId: string;
  tenantName: string;
  actor: string;
  changedFields: TenantBrandingFieldKey[];
  oldValues: TenantBrandingValuesSnapshot;
  newValues: TenantBrandingValuesSnapshot;
  summary: string;
  timestamp: string;
  status: TenantBrandingAuditStatus;
  rolledBackAt?: string;
  rolledBackBy?: string;
}

export type TenantRoundingMode = 'none' | '0.01' | '0.25' | '0.5' | '1';
export type TenantPaymentMethodKey = 'cash' | 'credit' | 'card' | 'transfer' | 'cheque';
export type TenantCalendarType = 'gregorian' | 'hijri';
export type TenantLanguage = 'ar' | 'en';
export type HomeLayoutMode = 'grid' | 'compact_list' | 'large_tiles';

export interface TenantInvoiceColumnsConfig {
  barcode: boolean;
  unit: boolean;
  quantity: boolean;
  price: boolean;
  discount: boolean;
  tax: boolean;
  total: boolean;
}

export interface TenantInvoiceTemplateConfig {
  enabled: boolean;
  logoUrl: string;
  showLogo: boolean;
  showQrCode: boolean;
  fontFamily: 'Cairo' | 'Tajawal' | 'Amiri' | 'Almarai';
  fontSize: number; // 9..18
  primaryColor: string;
  paperSize: 'a4' | 'a5' | '80mm' | '58mm';
  columns: TenantInvoiceColumnsConfig;
  headerText: string;
  footerText: string;
  invoicePrefix: string;
  startingInvoiceNumber: number; // 0 = leave tenant sequence unchanged
  showPoweredBy: boolean;
  locked: boolean;
}

export interface TenantDefaultsConfig {
  currency: string;
  roundingMode: TenantRoundingMode;
  vatEnabled: boolean;
  vatRate: number;
  allowedPaymentMethods: TenantPaymentMethodKey[];
  defaultWarehouseId: string;
  defaultUnit: string;
  language: TenantLanguage;
  allowedLanguages?: TenantLanguage[];
  numeralSystem?: 'arab' | 'latn';
  calendarType: TenantCalendarType;
  timezone: string;
  fiscalYearStartMonth: number; // 1..12
  homeLayoutMode?: HomeLayoutMode;
}

export interface TenantTerminologyAlertMessages {
  lowStock: string;
  debtOverdue: string;
  chequeDue: string;
  nearLimit: string;
}

export interface TenantTerminologyConfigV2 {
  terms: Record<string, string>;
  welcomeMessage: string;
  alertMessages: TenantTerminologyAlertMessages;
}

export interface TenantNotificationsConfigV2 {
  lowStockAlerts: boolean;
  debtOverdueAlerts: boolean;
  chequeDueAlerts: boolean;
  dailyClosingReminder: boolean;
  nearLimitAlerts: boolean;
}

export interface TenantUsageLimitsConfigV2 {
  maxMonthlyInvoices: number; // 0 = unlimited
  maxProducts: number; // 0 = unlimited
  maxUsers: number; // 0 = unlimited
  maxBranches: number; // 0 = unlimited
  maxDataMb: number; // 0 = unlimited
  alertThresholdPercent: number; // 50..100
  enforceHardStop: boolean;
}

export interface TenantCustomizationConfig {
  tenantId: string;
  // Section 1: Screens, Landing & Tiles (synced with tenantScreenConfigs.hiddenTabs)
  hiddenTabs: NavTab[];
  landingScreen: 'home' | NavTab;
  tileOrder: string[];
  tileOverrides: Record<string, TileCustomizationOverride>;
  appliedPresetId?: string;
  // Section 2: Fields & Forms
  forms: Record<TenantFormId, FormCustomizationConfig>;
  // Section 3: Buttons & Actions
  actions: Record<TenantActionKey, boolean>;
  disabledActions: TenantActionKey[];
  // Section 4: Sensitive Info per Role + Dashboard KPIs
  sensitiveVisibility: SensitiveVisibilityMatrix;
  dashboardKpis: Record<DashboardKpiKey, boolean>;
  // Section 5: List & Trade Restrictions
  restrictions: TenantListRestrictions;
  // Phase 28-C Section 1: Invoice & Print Template
  invoiceTemplate?: TenantInvoiceTemplateConfig;
  // Phase 28-C Section 2: Tenant Defaults
  defaults?: TenantDefaultsConfig;
  // Phase 28-C Section 3: Terminology & Texts
  terminology?: TenantTerminologyConfigV2;
  // Phase 28-C Section 4: Notifications & Usage Limits
  notifications?: TenantNotificationsConfigV2;
  usageLimits?: TenantUsageLimitsConfigV2;
  // Phase 28-C Section 6: Owner Locks per Settings Group
  lockedGroups?: Record<TenantLockableGroupKey, boolean>;
  // Phase 44: Per-Client Branding Permissions, Isolated Identity, Approval Queue & Audit
  brandingPermissions?: TenantBrandingPermissionsConfig;
  tenantBranding?: TenantBrandingValuesSnapshot;
  pendingBrandingChange?: TenantBrandingPendingChange | null;
  brandingAuditLog?: TenantBrandingAuditEntry[];
  // Flat mirror flags for fast Firestore rules enforcement (no nested iteration)
  requireCustomerPhone: boolean;
  requireProductBarcode: boolean;
  requireInvoiceNotes: boolean;
  // Phase 39: One-time migration flag & optimistic concurrency version
  migratedScreens?: boolean;
  version?: number;
  updatedAt: string;
  updatedBy: string;
}

export type TenantTemplateSectionKey =
  | 'branding'
  | 'screens'
  | 'fields'
  | 'actions'
  | 'sensitive'
  | 'restrictions'
  | 'invoiceTemplate'
  | 'defaults'
  | 'terminology'
  | 'notifications'
  | 'usageLimits'
  | 'lockedGroups';

export interface TenantCustomTemplate {
  id: string;
  name: string;
  description: string;
  includedSections: TenantTemplateSectionKey[];
  payload: Partial<TenantCustomizationConfig>;
  createdAt: string;
  createdBy: string;
  sourceTenantId?: string;
  sourceTenantName?: string;
}

export type TenantSettingsAuditAction =
  | 'update'
  | 'copy_from_client'
  | 'apply_template'
  | 'rollback'
  | 'lock_change';

export interface TenantSettingsAuditEntry {
  id: string;
  tenantId: string;
  tenantName: string;
  actor: string;
  action: TenantSettingsAuditAction;
  summary: string;
  changedSections: TenantTemplateSectionKey[];
  oldSnapshotJson: string;
  newSnapshotJson: string;
  timestamp: string;
  rolledBackAt?: string;
}

export interface TenantFormFieldMeta {
  fieldKey: string;
  defaultLabel: string;
  defaultRequired?: boolean;
}

export interface TenantFormCatalogEntry {
  id: TenantFormId;
  label: string;
  fields: TenantFormFieldMeta[];
}
