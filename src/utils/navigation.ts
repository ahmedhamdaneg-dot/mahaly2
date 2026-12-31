import { NavTab, PagePermission, UserRole } from '../types/store';

export interface NavItemConfig {
  id: NavTab;
  label: string;
  description: string;
}

export interface NavGroupConfig<T extends NavItemConfig = NavItemConfig> {
  groupTitle: string;
  items: T[];
}

export type ScreenAccessSource =
  | 'platform_disabled'
  | 'tenant_hidden'
  | 'role_denied'
  | 'allowed';

export interface ScreenAccessDecision {
  allowed: boolean;
  reason: string;
  source: ScreenAccessSource;
}

export interface ResolveScreenAccessParams {
  tab: NavTab;
  action?: keyof PagePermission;
  role?: UserRole;
  permissions?: Record<NavTab, PagePermission>;
  isSuperAdmin?: boolean;
  isPlatformModuleEnabled?: (t: NavTab) => boolean;
  /** Single source of truth: customization.hiddenTabs */
  tenantHiddenTabs?: readonly NavTab[] | null;
  /** Core tabs that cannot be locked out by tenantHiddenTabs */
  protectedTabs?: readonly NavTab[];
  /** Explicit profit permission override */
  viewProfitsAllowed?: boolean;
  /** Legacy compatibility callback (prefer isPlatformModuleEnabled + tenantHiddenTabs) */
  isTabModuleEnabled?: (t: NavTab) => boolean;
}

const PROFIT_RESTRICTED_TABS: readonly NavTab[] = [
  'profitLoss',
  'profitabilityDeep',
  'salesAnalytics',
];

export const SCREEN_ACCESS_SOURCE_LABELS: Record<ScreenAccessSource, string> = {
  allowed: 'مسموح',
  platform_disabled: 'معطّل من المنصة',
  tenant_hidden: 'مخفي للعميل',
  role_denied: 'ممنوع للدور',
};

/**
 * Single unified screen access decision function (Phase 39).
 * Precedence: ownerPanel guard -> platform_disabled -> tenant_hidden -> role_denied -> allowed.
 */
export function resolveScreenAccess(
  params: ResolveScreenAccessParams
): ScreenAccessDecision {
  const {
    tab,
    action = 'view',
    role,
    permissions,
    isSuperAdmin = false,
    isPlatformModuleEnabled,
    tenantHiddenTabs,
    protectedTabs,
    viewProfitsAllowed,
    isTabModuleEnabled,
  } = params;

  if (tab === 'ownerPanel') {
    return isSuperAdmin
      ? { allowed: true, reason: 'متاحة لصاحب التطبيق', source: 'allowed' }
      : { allowed: false, reason: 'لوحة المالك متاحة لصاحب التطبيق فقط', source: 'role_denied' };
  }

  if (role === 'admin') {
    return {
      allowed: true,
      reason: 'متاحة تلقائياً لمدير النظام بكافة الصلاحيات',
      source: 'allowed',
    };
  }

  // 1) Platform-level module gate
  if (isPlatformModuleEnabled && !isPlatformModuleEnabled(tab)) {
    return {
      allowed: false,
      reason: 'الشاشة معطّلة على مستوى المنصة من إعدادات المالك',
      source: 'platform_disabled',
    };
  }

  // 2) Tenant-level single source of truth (customization.hiddenTabs)
  const isProtected = Boolean(protectedTabs && protectedTabs.includes(tab));
  if (
    !isSuperAdmin &&
    !isProtected &&
    Array.isArray(tenantHiddenTabs) &&
    tenantHiddenTabs.includes(tab)
  ) {
    return {
      allowed: false,
      reason: 'الشاشة مخفية لهذا العميل من تخصيص الشاشات',
      source: 'tenant_hidden',
    };
  }

  // 3) Legacy callback compatibility when callers pass isTabModuleEnabled without split sources
  if (!isPlatformModuleEnabled && isTabModuleEnabled && !isTabModuleEnabled(tab)) {
    return {
      allowed: false,
      reason: 'الشاشة معطّلة أو مخفية للعميل',
      source: 'tenant_hidden',
    };
  }

  // 4) Super admin preview / full control (after platform check)
  if (isSuperAdmin) {
    return {
      allowed: true,
      reason: 'متاحة لصلاحية صاحب التطبيق',
      source: 'allowed',
    };
  }

  // 5) Role & permission checks
  if (!role || !permissions) {
    return {
      allowed: false,
      reason: 'لا يوجد دور أو صلاحيات فعّالة للمستخدم',
      source: 'role_denied',
    };
  }

  if (viewProfitsAllowed === false && PROFIT_RESTRICTED_TABS.includes(tab)) {
    return {
      allowed: false,
      reason: 'لا يملك هذا الدور صلاحية عرض تقارير الأرباح',
      source: 'role_denied',
    };
  }

  if (role === 'admin' && (tab === 'users' || tab === 'settings' || tab === 'adaptiveHub')) {
    return {
      allowed: true,
      reason: 'متاحة تلقائياً لمدير المتجر',
      source: 'allowed',
    };
  }

  if (tab === 'adaptiveHub' && !(tab in permissions)) {
    const allowedAdaptive = role === 'accountant' || role === 'warehouse' || role === 'cashier';
    return allowedAdaptive
      ? { allowed: true, reason: 'متاحة لمركز العمليات التكيفي', source: 'allowed' }
      : { allowed: false, reason: 'غير متاحة لهذا الدور', source: 'role_denied' };
  }

  const permitted = Boolean(permissions[tab]?.[action]);
  return permitted
    ? { allowed: true, reason: 'مسموح حسب صلاحيات الدور', source: 'allowed' }
    : { allowed: false, reason: 'ممنوعة حسب صلاحيات الدور الحالي', source: 'role_denied' };
}

export function canAccessNavTab(
  role: UserRole | undefined,
  permissions: Record<NavTab, PagePermission> | undefined,
  tab: NavTab,
  action: keyof PagePermission = 'view',
  options?: {
    isSuperAdmin?: boolean;
    isTabModuleEnabled?: (t: NavTab) => boolean;
    isPlatformModuleEnabled?: (t: NavTab) => boolean;
    tenantHiddenTabs?: readonly NavTab[] | null;
    protectedTabs?: readonly NavTab[];
    viewProfitsAllowed?: boolean;
  }
): boolean {
  return resolveScreenAccess({
    tab,
    action,
    role,
    permissions,
    isSuperAdmin: options?.isSuperAdmin,
    isTabModuleEnabled: options?.isTabModuleEnabled,
    isPlatformModuleEnabled: options?.isPlatformModuleEnabled,
    tenantHiddenTabs: options?.tenantHiddenTabs,
    protectedTabs: options?.protectedTabs,
    viewProfitsAllowed: options?.viewProfitsAllowed,
  }).allowed;
}

export function filterVisibleNavGroups<T extends NavItemConfig>(
  groups: NavGroupConfig<T>[],
  role: UserRole | undefined,
  permissions: Record<NavTab, PagePermission> | undefined,
  options?: {
    isSuperAdmin?: boolean;
    isTabModuleEnabled?: (t: NavTab) => boolean;
    isPlatformModuleEnabled?: (t: NavTab) => boolean;
    tenantHiddenTabs?: readonly NavTab[] | null;
    protectedTabs?: readonly NavTab[];
    viewProfitsAllowed?: boolean;
  }
): NavGroupConfig<T>[] {
  if (!role || !permissions) return [];
  return groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) =>
        canAccessNavTab(role, permissions, item.id, 'view', options)
      ),
    }))
    .filter((group) => group.items.length > 0);
}

export function resolveAllowedTab<T extends NavItemConfig>(
  requestedTab: NavTab,
  visibleGroups: NavGroupConfig<T>[],
  role: UserRole | undefined,
  permissions: Record<NavTab, PagePermission> | undefined,
  options?: {
    isSuperAdmin?: boolean;
    isTabModuleEnabled?: (t: NavTab) => boolean;
    isPlatformModuleEnabled?: (t: NavTab) => boolean;
    tenantHiddenTabs?: readonly NavTab[] | null;
    protectedTabs?: readonly NavTab[];
    viewProfitsAllowed?: boolean;
  }
): NavTab {
  if (canAccessNavTab(role, permissions, requestedTab, 'view', options)) {
    return requestedTab;
  }
  const firstPermitted = visibleGroups[0]?.items[0]?.id;
  return firstPermitted || 'dashboard';
}
