import React, { createContext, useContext, useMemo } from 'react';
import {
  DashboardKpiKey,
  HomeLayoutMode,
  SensitiveInfoKey,
  TenantActionKey,
  TenantBrandingAuditEntry,
  TenantBrandingPendingChange,
  TenantBrandingValuesSnapshot,
  TenantCustomizationConfig,
  TenantDefaultsConfig,
  TenantFormId,
  TenantInvoiceTemplateConfig,
  TenantListRestrictions,
  TenantLockableGroupKey,
  TenantNotificationsConfigV2,
  TenantTerminologyConfigV2,
  TenantUsageLimitsConfigV2,
} from '../types/tenantCustomization';
import { Product, UserRole } from '../types/store';
import {
  buildDefaultNotifications,
  buildDefaultTenantDefaults,
  buildDefaultTerminology,
  buildDefaultUsageLimits,
  canEditInvoiceByWindow,
  filterProductsForPos,
  formatDateByTenantCalendar,
  getFieldDefaultValueForTenant,
  getFieldLabelForTenant,
  isActionEnabledForTenant,
  isDashboardKpiVisible,
  isFieldReadOnlyForTenant,
  isFieldRequiredForTenant,
  isFieldVisibleForTenant,
  isSensitiveInfoVisible,
  isSettingGroupLocked,
  resolveTenantTerm,
} from '../utils/tenantCustomization';
import {
  EffectiveBrandingLockState,
  resolveEffectiveBrandingLocks,
} from '../utils/tenantBranding';

export interface TenantCustomizationRuntimeValue {
  config: TenantCustomizationConfig | null;
  role: UserRole | undefined;
  isEffectiveOwner: boolean;
  restrictions: TenantListRestrictions;
  invoiceTemplate: TenantInvoiceTemplateConfig | null;
  defaults: TenantDefaultsConfig;
  terminology: TenantTerminologyConfigV2;
  notifications: TenantNotificationsConfigV2;
  usageLimits: TenantUsageLimitsConfigV2;
  homeLayoutMode: HomeLayoutMode;
  welcomeMessage: string;
  brandingLocks: EffectiveBrandingLockState;
  tenantBranding: TenantBrandingValuesSnapshot | null;
  pendingBrandingChange: TenantBrandingPendingChange | null;
  brandingAuditLog: TenantBrandingAuditEntry[];
  showPoweredBy: boolean;
  canAction: (action: TenantActionKey) => boolean;
  canViewSensitive: (key: SensitiveInfoKey) => boolean;
  canViewKpi: (kpi: DashboardKpiKey) => boolean;
  isFieldVisible: (formId: TenantFormId, fieldKey: string) => boolean;
  isFieldReadOnly: (formId: TenantFormId, fieldKey: string) => boolean;
  isFieldRequired: (formId: TenantFormId, fieldKey: string) => boolean;
  getFieldLabel: (formId: TenantFormId, fieldKey: string, fallback: string) => string;
  getFieldDefault: (formId: TenantFormId, fieldKey: string) => string;
  filterPosProducts: (products: Product[]) => Product[];
  checkInvoiceEditWindow: (createdAtIso: string) => {
    allowed: boolean;
    hoursElapsed: number;
    limitHours: number;
  };
  isGroupLocked: (group: TenantLockableGroupKey) => boolean;
  t: (key: string, fallback: string) => string;
  formatDate: (iso: string | Date) => string;
}

const DEFAULT_RESTRICTIONS: TenantListRestrictions = {
  posAllowedProductIds: [],
  posHiddenCategories: [],
  maxDiscountPercent: 100,
  preventSellBelowCost: false,
  invoiceEditWindowHours: 0,
};

const DEFAULT_DEFAULTS = buildDefaultTenantDefaults();
const DEFAULT_TERMINOLOGY = buildDefaultTerminology();
const DEFAULT_NOTIFICATIONS = buildDefaultNotifications();
const DEFAULT_USAGE_LIMITS = buildDefaultUsageLimits();
const DEFAULT_BRANDING_LOCKS = resolveEffectiveBrandingLocks(null, true, true);

const DEFAULT_VALUE: TenantCustomizationRuntimeValue = {
  config: null,
  role: undefined,
  isEffectiveOwner: true,
  restrictions: DEFAULT_RESTRICTIONS,
  invoiceTemplate: null,
  defaults: DEFAULT_DEFAULTS,
  terminology: DEFAULT_TERMINOLOGY,
  notifications: DEFAULT_NOTIFICATIONS,
  usageLimits: DEFAULT_USAGE_LIMITS,
  homeLayoutMode: 'grid',
  welcomeMessage: '',
  brandingLocks: DEFAULT_BRANDING_LOCKS,
  tenantBranding: null,
  pendingBrandingChange: null,
  brandingAuditLog: [],
  showPoweredBy: true,
  canAction: () => true,
  canViewSensitive: () => true,
  canViewKpi: () => true,
  isFieldVisible: () => true,
  isFieldReadOnly: () => false,
  isFieldRequired: () => false,
  getFieldLabel: (_f, _k, fallback) => fallback,
  getFieldDefault: () => '',
  filterPosProducts: (products) => products,
  checkInvoiceEditWindow: () => ({ allowed: true, hoursElapsed: 0, limitHours: 0 }),
  isGroupLocked: () => false,
  t: (_key, fallback) => fallback,
  formatDate: (iso) => formatDateByTenantCalendar(iso, DEFAULT_DEFAULTS),
};

const TenantCustomizationContext = createContext<TenantCustomizationRuntimeValue>(DEFAULT_VALUE);

export const TenantCustomizationProvider: React.FC<{
  config: TenantCustomizationConfig | null;
  role: UserRole | undefined;
  isEffectiveOwner: boolean;
  globalLockBranding?: boolean;
  children: React.ReactNode;
}> = ({ config, role, isEffectiveOwner, globalLockBranding = true, children }) => {
  const value = useMemo<TenantCustomizationRuntimeValue>(() => {
    const restrictions =
      isEffectiveOwner || !config?.restrictions
        ? DEFAULT_RESTRICTIONS
        : config.restrictions;
    const defaults = config?.defaults || DEFAULT_DEFAULTS;
    const terminology = config?.terminology || DEFAULT_TERMINOLOGY;
    const notifications = config?.notifications || DEFAULT_NOTIFICATIONS;
    const usageLimits = config?.usageLimits || DEFAULT_USAGE_LIMITS;
    const invoiceTemplate = config?.invoiceTemplate?.enabled ? config.invoiceTemplate : null;
    const brandingLocks = resolveEffectiveBrandingLocks(
      config,
      globalLockBranding,
      isEffectiveOwner
    );

    return {
      config,
      role,
      isEffectiveOwner,
      restrictions,
      invoiceTemplate,
      defaults,
      terminology,
      notifications,
      usageLimits,
      homeLayoutMode:
        defaults.homeLayoutMode === 'compact_list' || defaults.homeLayoutMode === 'large_tiles'
          ? defaults.homeLayoutMode
          : 'grid',
      welcomeMessage: terminology.welcomeMessage || '',
      brandingLocks,
      tenantBranding: config?.tenantBranding || null,
      pendingBrandingChange: config?.pendingBrandingChange || null,
      brandingAuditLog: Array.isArray(config?.brandingAuditLog) ? config.brandingAuditLog : [],
      showPoweredBy: brandingLocks.showPoweredBy,
      canAction: (action) => isActionEnabledForTenant(config, action, isEffectiveOwner),
      canViewSensitive: (key) => isSensitiveInfoVisible(config, role, key, isEffectiveOwner),
      canViewKpi: (kpi) => isDashboardKpiVisible(config, kpi, isEffectiveOwner),
      isFieldVisible: (formId, fieldKey) =>
        isFieldVisibleForTenant(config, formId, fieldKey, isEffectiveOwner),
      isFieldReadOnly: (formId, fieldKey) =>
        isFieldReadOnlyForTenant(config, formId, fieldKey, isEffectiveOwner),
      isFieldRequired: (formId, fieldKey) =>
        isEffectiveOwner ? false : isFieldRequiredForTenant(config, formId, fieldKey),
      getFieldLabel: (formId, fieldKey, fallback) =>
        getFieldLabelForTenant(config, formId, fieldKey, fallback),
      getFieldDefault: (formId, fieldKey) =>
        getFieldDefaultValueForTenant(config, formId, fieldKey),
      filterPosProducts: (products) => filterProductsForPos(products, config, isEffectiveOwner),
      checkInvoiceEditWindow: (createdAtIso) =>
        canEditInvoiceByWindow(createdAtIso, config, Date.now(), isEffectiveOwner),
      isGroupLocked: (group) => isSettingGroupLocked(config, group, isEffectiveOwner),
      t: (key, fallback) => resolveTenantTerm(config, key, fallback),
      formatDate: (iso) => formatDateByTenantCalendar(iso, defaults),
    };
  }, [config, role, isEffectiveOwner, globalLockBranding]);

  return (
    <TenantCustomizationContext.Provider value={value}>
      {children}
    </TenantCustomizationContext.Provider>
  );
};

export function useTenantCustomization(): TenantCustomizationRuntimeValue {
  return useContext(TenantCustomizationContext);
}
