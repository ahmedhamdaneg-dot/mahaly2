import {
  CloudUser,
  CustomRoleDefinition,
  NavTab,
  PagePermission,
  SpecialPermissions,
  StoreState,
  UserRole,
  WorkHoursConfig,
} from '../types/store';
import { normalizeUsername } from './loginAndSectors';

export const EMPLOYEE_LOGIN_ERROR = 'اسم المستخدم أو كلمة المرور غير صحيحة';
export const DEFAULT_REMEMBER_ME_DAYS = 14;
export const DEFAULT_OWNER_MAX_REMEMBER_ME_DAYS = 30;
export const SHOP_CODE_STORAGE_KEY = 'almakhzan_shop_code_v1';
export const REMEMBER_ME_META_STORAGE_KEY = 'almakhzan_remember_meta_v1';
export const TENANT_SESSION_ID_STORAGE_KEY = 'almakhzan_tenant_session_id_v1';

export interface RememberMeMeta {
  enabled: boolean;
  shopCode: string;
  username: string;
  displayName?: string;
  role?: UserRole;
  uid?: string;
  savedAtMs: number;
  expiresAtMs: number | null;
}

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  colorClass: string;
  barWidthClass: string;
  ok: boolean;
  checks: {
    minLength: boolean;
    hasLower: boolean;
    hasUpper: boolean;
    hasDigit: boolean;
    hasSymbol: boolean;
  };
}

export const ROLE_PRIVILEGE_RANK: Record<UserRole, number> = {
  cashier: 1,
  warehouse: 2,
  accountant: 3,
  admin: 4,
};

export const REPORT_KEY_OPTIONS: { key: string; label: string; tab: NavTab }[] = [
  { key: 'profitLoss', label: 'الأرباح والخسائر', tab: 'profitLoss' },
  { key: 'salesAnalytics', label: 'تحليل المبيعات', tab: 'salesAnalytics' },
  { key: 'reports', label: 'المبيعات والتقارير العامة', tab: 'reports' },
  { key: 'dailyMovements', label: 'الحركات اليومية', tab: 'dailyMovements' },
  { key: 'profitabilityDeep', label: 'تحليل الربحية العميق', tab: 'profitabilityDeep' },
  { key: 'cashFlowForecast', label: 'توقعات التدفق النقدي', tab: 'cashFlowForecast' },
  { key: 'budgetPlanning', label: 'الميزانية والتخطيط', tab: 'budgetPlanning' },
  { key: 'partnerReport', label: 'تقرير الشركاء', tab: 'partnerReport' },
  { key: 'journalLedger', label: 'القيود وميزان المراجعة', tab: 'journalLedger' },
  { key: 'auditLog', label: 'سجل العمليات', tab: 'auditLog' },
  { key: 'employeeActivity', label: 'حركة كل موظف', tab: 'users' },
];

export const ALL_REPORT_KEYS = REPORT_KEY_OPTIONS.map((r) => r.key);

export function canAssignRole(actorRole: UserRole, targetRole: UserRole): boolean {
  return ROLE_PRIVILEGE_RANK[targetRole] <= ROLE_PRIVILEGE_RANK[actorRole];
}

export function normalizeShopCode(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 64);
}

export function isInternalEmployeeEmail(email?: string | null): boolean {
  if (!email) return false;
  return /^[a-z0-9._-]+@[a-z0-9_-]+\.internal$/i.test(email.trim());
}

export function buildInternalEmployeeEmail(username: string, tenantId: string): string {
  const cleanUser = normalizeUsername(username)
    .replace(/[^a-z0-9._-]/g, '')
    .replace(/\.{2,}/g, '.')
    .replace(/^\.+|\.+$/g, '');
  const cleanTenant = normalizeShopCode(tenantId) || 'main_store';
  // Firebase Auth rejects "_" and edge hyphens in an email domain, so encode them.
  const domain = cleanTenant
    .replace(/_/g, '0u0')
    .replace(/^-/, '0h0')
    .replace(/-$/, '0h0');
  return `${cleanUser}@${domain}.internal`;
}

export function extractTenantIdFromInternalEmail(email?: string | null): string | null {
  if (!isInternalEmployeeEmail(email)) return null;
  const parts = String(email).trim().toLowerCase().split('@');
  if (parts.length !== 2) return null;
  const domain = parts[1].replace(/\.internal$/, '');
  return domain.replace(/0u0/g, '_').replace(/0h0/g, '-') || null;
}

export function formatUserIdentityLabel(user: {
  username?: string;
  email?: string;
}): string {
  if (user.username && user.username.trim()) {
    return `@${user.username.trim()}`;
  }
  if (user.email && !isInternalEmployeeEmail(user.email)) {
    return user.email;
  }
  return 'حساب موظف';
}

export function evaluatePasswordStrength(
  password: string,
  minLength = 8
): PasswordStrengthResult {
  const checks = {
    minLength: password.length >= minLength,
    hasLower: /[a-z]/.test(password),
    hasUpper: /[A-Z]/.test(password),
    hasDigit: /[0-9]/.test(password),
    hasSymbol: /[^a-zA-Z0-9]/.test(password),
  };

  let rawScore = 0;
  if (checks.minLength) rawScore += 1;
  if (checks.hasLower && checks.hasUpper) rawScore += 1;
  else if (checks.hasLower || checks.hasUpper) rawScore += 0.5;
  if (checks.hasDigit) rawScore += 1;
  if (checks.hasSymbol) rawScore += 1;
  if (password.length >= 12) rawScore += 0.5;

  const score = Math.min(4, Math.max(0, Math.floor(rawScore))) as 0 | 1 | 2 | 3 | 4;

  if (!password) {
    return {
      score: 0,
      label: 'أدخل كلمة مرور',
      colorClass: 'text-slate-400',
      barWidthClass: 'w-0 bg-slate-200',
      ok: false,
      checks,
    };
  }
  if (score <= 1) {
    return {
      score,
      label: 'ضعيفة',
      colorClass: 'text-rose-600',
      barWidthClass: 'w-1/4 bg-rose-500',
      ok: checks.minLength,
      checks,
    };
  }
  if (score === 2) {
    return {
      score,
      label: 'متوسطة',
      colorClass: 'text-amber-600',
      barWidthClass: 'w-2/4 bg-amber-500',
      ok: checks.minLength,
      checks,
    };
  }
  if (score === 3) {
    return {
      score,
      label: 'جيدة',
      colorClass: 'text-sky-600',
      barWidthClass: 'w-3/4 bg-sky-500',
      ok: checks.minLength,
      checks,
    };
  }
  return {
    score: 4,
    label: 'قوية جداً',
    colorClass: 'text-emerald-600',
    barWidthClass: 'w-full bg-emerald-500',
    ok: checks.minLength,
    checks,
  };
}

export function generateStrongPassword(length = 12): string {
  const safeLen = Math.max(10, Math.min(24, length));
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%^&*-_';
  const all = upper + lower + digits + symbols;

  const getRandomInt = (max: number): number => {
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const buf = new Uint32Array(1);
      crypto.getRandomValues(buf);
      return buf[0] % max;
    }
    return Math.floor(Math.random() * max);
  };

  const chars: string[] = [
    upper[getRandomInt(upper.length)],
    lower[getRandomInt(lower.length)],
    digits[getRandomInt(digits.length)],
    symbols[getRandomInt(symbols.length)],
  ];
  while (chars.length < safeLen) {
    chars.push(all[getRandomInt(all.length)]);
  }
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = getRandomInt(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join('');
}

export function buildEmployeeWhatsAppMessage(params: {
  storeName: string;
  appUrl: string;
  shopCode: string;
  fullName: string;
  username: string;
  tempPassword: string;
  isPasswordReset?: boolean;
}): string {
  const baseUrl = params.appUrl.split('?')[0];
  const shopUrl = `${baseUrl}?shop=${encodeURIComponent(params.shopCode)}`;
  const header = params.isPasswordReset
    ? `تم إعادة تعيين كلمة المرور لحسابك في ${params.storeName}`
    : `مرحباً ${params.fullName}، تم إنشاء حسابك في ${params.storeName}`;

  return [
    header,
    '',
    `رابط الدخول: ${shopUrl}`,
    `كود المحل: ${params.shopCode}`,
    `اسم المستخدم: ${params.username}`,
    `كلمة المرور المؤقتة: ${params.tempPassword}`,
    '',
    'ملاحظة: سيُطلب منك تغيير كلمة المرور المؤقتة عند أول تسجيل دخول.',
  ].join('\n');
}

export function getShopCodeFromUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    const params = new URLSearchParams(window.location.search);
    return normalizeShopCode(params.get('shop') || '');
  } catch {
    return '';
  }
}

export function loadSavedShopCode(): string {
  const fromUrl = getShopCodeFromUrl();
  if (fromUrl) {
    saveShopCode(fromUrl);
    return fromUrl;
  }
  if (typeof localStorage === 'undefined') return '';
  try {
    return normalizeShopCode(localStorage.getItem(SHOP_CODE_STORAGE_KEY) || '');
  } catch {
    return '';
  }
}

export function saveShopCode(code: string): string {
  const clean = normalizeShopCode(code);
  if (typeof localStorage !== 'undefined') {
    try {
      if (clean) {
        localStorage.setItem(SHOP_CODE_STORAGE_KEY, clean);
      } else {
        localStorage.removeItem(SHOP_CODE_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }
  return clean;
}

export function clearSavedShopCode(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(SHOP_CODE_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function getEffectiveRememberMeDays(
  storeDays?: number,
  ownerMaxDays?: number
): number {
  const maxAllowed =
    typeof ownerMaxDays === 'number' && Number.isFinite(ownerMaxDays) && ownerMaxDays >= 1
      ? Math.min(90, Math.floor(ownerMaxDays))
      : DEFAULT_OWNER_MAX_REMEMBER_ME_DAYS;
  const requested =
    typeof storeDays === 'number' && Number.isFinite(storeDays) && storeDays >= 1
      ? Math.floor(storeDays)
      : DEFAULT_REMEMBER_ME_DAYS;
  return Math.max(1, Math.min(requested, maxAllowed));
}

export function saveRememberMeMeta(meta: Omit<RememberMeMeta, 'savedAtMs' | 'expiresAtMs'>, days: number): RememberMeMeta {
  const now = Date.now();
  const payload: RememberMeMeta = {
    enabled: meta.enabled,
    shopCode: normalizeShopCode(meta.shopCode),
    username: normalizeUsername(meta.username),
    displayName: meta.displayName,
    role: meta.role,
    uid: meta.uid,
    savedAtMs: now,
    expiresAtMs: meta.enabled ? now + Math.max(1, days) * 24 * 60 * 60 * 1000 : null,
  };
  if (typeof localStorage !== 'undefined') {
    try {
      // Strictly never store any password
      localStorage.setItem(REMEMBER_ME_META_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }
  return payload;
}

export function loadRememberMeMeta(): RememberMeMeta | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(REMEMBER_ME_META_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RememberMeMeta>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      enabled: Boolean(parsed.enabled),
      shopCode: normalizeShopCode(parsed.shopCode || ''),
      username: normalizeUsername(parsed.username || ''),
      displayName: typeof parsed.displayName === 'string' ? parsed.displayName : undefined,
      role: parsed.role as UserRole | undefined,
      uid: typeof parsed.uid === 'string' ? parsed.uid : undefined,
      savedAtMs: typeof parsed.savedAtMs === 'number' ? parsed.savedAtMs : Date.now(),
      expiresAtMs: typeof parsed.expiresAtMs === 'number' ? parsed.expiresAtMs : null,
    };
  } catch {
    return null;
  }
}

export function clearRememberMeMeta(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(REMEMBER_ME_META_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function isRememberMeExpired(meta: RememberMeMeta | null, nowMs = Date.now()): boolean {
  if (!meta) return false;
  if (!meta.enabled) return false;
  if (typeof meta.expiresAtMs !== 'number') return false;
  return nowMs >= meta.expiresAtMs;
}

export function getOrCreateTenantSessionId(): string {
  if (typeof sessionStorage === 'undefined') {
    return `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }
  try {
    const existing = sessionStorage.getItem(TENANT_SESSION_ID_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) return existing;
    const fresh = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    sessionStorage.setItem(TENANT_SESSION_ID_STORAGE_KEY, fresh);
    return fresh;
  } catch {
    return `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }
}

export function clearTenantSessionId(): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.removeItem(TENANT_SESSION_ID_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function isWithinWorkHours(
  config?: WorkHoursConfig | null,
  now: Date = new Date()
): { allowed: boolean; reason?: string } {
  if (!config || !config.enabled) return { allowed: true };

  const days = Array.isArray(config.days) && config.days.length > 0
    ? config.days
    : [0, 1, 2, 3, 4, 5, 6];
  const currentDay = now.getDay();
  if (!days.includes(currentDay)) {
    return {
      allowed: false,
      reason: 'لا يُسمح بتسجيل الدخول في هذا اليوم حسب جدول مواعيد عملك.',
    };
  }

  const parseMinutes = (hhmm: string): number | null => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
    if (!m) return null;
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (h < 0 || h > 23 || min < 0 || min > 59) return null;
    return h * 60 + min;
  };

  const start = parseMinutes(config.startTime);
  const end = parseMinutes(config.endTime);
  if (start === null || end === null) return { allowed: true };

  const currentMins = now.getHours() * 60 + now.getMinutes();
  const inWindow =
    start <= end
      ? currentMins >= start && currentMins <= end
      : currentMins >= start || currentMins <= end; // overnight shift

  if (!inWindow) {
    return {
      allowed: false,
      reason: `الدخول مسموح فقط خلال ساعات العمل (${config.startTime} - ${config.endTime}).`,
    };
  }
  return { allowed: true };
}

export function isDeviceAllowedForUser(
  allowedDeviceIds: string[] | undefined,
  currentDeviceId: string
): boolean {
  if (!Array.isArray(allowedDeviceIds) || allowedDeviceIds.length === 0) {
    return true;
  }
  return allowedDeviceIds.includes(currentDeviceId);
}

export function getDefaultSpecialPermissions(role: UserRole): SpecialPermissions {
  switch (role) {
    case 'admin':
      return {
        viewCostPrice: true,
        viewProfits: true,
        maxDiscountPercent: 100,
        editSellPrice: true,
        deleteInvoice: true,
        sellBelowCost: true,
        openCashDrawer: true,
        allowedReportKeys: [...ALL_REPORT_KEYS],
      };
    case 'accountant':
      return {
        viewCostPrice: true,
        viewProfits: true,
        maxDiscountPercent: 25,
        editSellPrice: true,
        deleteInvoice: false,
        sellBelowCost: false,
        openCashDrawer: true,
        allowedReportKeys: [
          'profitLoss',
          'salesAnalytics',
          'reports',
          'dailyMovements',
          'journalLedger',
          'auditLog',
          'budgetPlanning',
          'cashFlowForecast',
        ],
      };
    case 'warehouse':
      return {
        viewCostPrice: true,
        viewProfits: false,
        maxDiscountPercent: 0,
        editSellPrice: false,
        deleteInvoice: false,
        sellBelowCost: false,
        openCashDrawer: false,
        allowedReportKeys: ['dailyMovements'],
      };
    case 'cashier':
    default:
      return {
        viewCostPrice: false,
        viewProfits: false,
        maxDiscountPercent: 10,
        editSellPrice: false,
        deleteInvoice: false,
        sellBelowCost: false,
        openCashDrawer: true,
        allowedReportKeys: [],
      };
  }
}

export function resolveCustomRole(
  user: CloudUser | null | undefined,
  customRoles?: CustomRoleDefinition[]
): CustomRoleDefinition | undefined {
  if (!user?.customRoleId || !Array.isArray(customRoles)) return undefined;
  return customRoles.find((r) => r.id === user.customRoleId);
}

export function resolveEffectiveSpecialPermissions(
  user: CloudUser | null | undefined,
  store: Pick<StoreState, 'settings'>
): SpecialPermissions {
  const role: UserRole =
    user && user.role !== 'pending' ? (user.role as UserRole) : 'cashier';
  const base =
    store.settings.roleSpecialPermissions?.[role] || getDefaultSpecialPermissions(role);
  const customRole = resolveCustomRole(user, store.settings.customRoles);
  const withCustom: SpecialPermissions = customRole
    ? {
        ...base,
        ...customRole.specialPermissions,
        maxDiscountPercent: clampPercent(
          customRole.specialPermissions?.maxDiscountPercent ?? base.maxDiscountPercent
        ),
      }
    : { ...base, maxDiscountPercent: clampPercent(base.maxDiscountPercent) };

  const overrides = user?.specialPermissions;
  if (!overrides) return withCustom;

  return {
    viewCostPrice: overrides.viewCostPrice ?? withCustom.viewCostPrice,
    viewProfits: overrides.viewProfits ?? withCustom.viewProfits,
    maxDiscountPercent: clampPercent(
      overrides.maxDiscountPercent ?? withCustom.maxDiscountPercent
    ),
    editSellPrice: overrides.editSellPrice ?? withCustom.editSellPrice,
    deleteInvoice: overrides.deleteInvoice ?? withCustom.deleteInvoice,
    sellBelowCost: overrides.sellBelowCost ?? withCustom.sellBelowCost,
    openCashDrawer: overrides.openCashDrawer ?? withCustom.openCashDrawer,
    allowedReportKeys:
      overrides.allowedReportKeys !== undefined
        ? overrides.allowedReportKeys
        : withCustom.allowedReportKeys,
  };
}

export function resolveEffectivePagePermissions(
  user: CloudUser | null | undefined,
  store: Pick<StoreState, 'rolePermissions' | 'settings'>
): Record<NavTab, PagePermission> | undefined {
  if (!user || user.role === 'pending') return undefined;
  const role = user.role as UserRole;
  const baseMap = store.rolePermissions[role];
  if (!baseMap) return undefined;

  const customRole = resolveCustomRole(user, store.settings.customRoles);
  const overrides = user.permissionOverrides;
  if (!customRole && !overrides) return baseMap;

  const merged = { ...baseMap } as Record<NavTab, PagePermission>;
  if (customRole?.permissions) {
    for (const [k, v] of Object.entries(customRole.permissions)) {
      if (v) {
        merged[k as NavTab] = {
          view: Boolean(v.view),
          create: Boolean(v.create),
          edit: Boolean(v.edit),
          delete: Boolean(v.delete),
        };
      }
    }
  }
  if (overrides) {
    for (const [k, v] of Object.entries(overrides)) {
      if (!v) continue;
      const cur = merged[k as NavTab] || {
        view: false,
        create: false,
        edit: false,
        delete: false,
      };
      merged[k as NavTab] = {
        view: v.view ?? cur.view,
        create: v.create ?? cur.create,
        edit: v.edit ?? cur.edit,
        delete: v.delete ?? cur.delete,
      };
    }
  }
  return merged;
}

export function hasCustomUserPermissions(
  user: Pick<CloudUser, 'permissionOverrides' | 'specialPermissions' | 'customRoleId'> | null | undefined
): boolean {
  if (!user) return false;
  if (user.customRoleId) return true;
  if (user.permissionOverrides && Object.keys(user.permissionOverrides).length > 0) {
    return true;
  }
  if (user.specialPermissions && Object.keys(user.specialPermissions).length > 0) {
    return true;
  }
  return false;
}

export function countCustomUserPermissionOverrides(
  user: Pick<CloudUser, 'permissionOverrides' | 'specialPermissions'> | null | undefined
): { screens: number; special: number } {
  const screens = user?.permissionOverrides
    ? Object.values(user.permissionOverrides).filter(
        (v) => v && (v.view !== undefined || v.create !== undefined || v.edit !== undefined || v.delete !== undefined)
      ).length
    : 0;
  const special = user?.specialPermissions
    ? Object.keys(user.specialPermissions).filter(
        (k) => (user.specialPermissions as Record<string, unknown>)[k] !== undefined
      ).length
    : 0;
  return { screens, special };
}

/**
 * Computes only the page permission fields that actually differ from the employee's
 * base/custom role matrix so untouched screens continue inheriting role updates.
 */
export function buildMinimalPermissionOverrides(
  baseMatrix: Partial<Record<NavTab, PagePermission>>,
  draftMatrix: Partial<Record<NavTab, PagePermission>>
): Partial<Record<NavTab, Partial<PagePermission>>> {
  const overrides: Partial<Record<NavTab, Partial<PagePermission>>> = {};
  const keys = new Set<string>([
    ...Object.keys(baseMatrix || {}),
    ...Object.keys(draftMatrix || {}),
  ]);
  for (const rawKey of keys) {
    const tab = rawKey as NavTab;
    const base = baseMatrix[tab] || { view: false, create: false, edit: false, delete: false };
    const draft = draftMatrix[tab] || { view: false, create: false, edit: false, delete: false };
    const diff: Partial<PagePermission> = {};
    if (Boolean(draft.view) !== Boolean(base.view)) diff.view = Boolean(draft.view);
    if (Boolean(draft.create) !== Boolean(base.create)) diff.create = Boolean(draft.create);
    if (Boolean(draft.edit) !== Boolean(base.edit)) diff.edit = Boolean(draft.edit);
    if (Boolean(draft.delete) !== Boolean(base.delete)) diff.delete = Boolean(draft.delete);
    if (Object.keys(diff).length > 0) {
      overrides[tab] = diff;
    }
  }
  return overrides;
}

/**
 * Computes only the special permission fields that differ from the base/custom role defaults.
 */
export function buildMinimalSpecialOverrides(
  baseSpecial: SpecialPermissions,
  draftSpecial: SpecialPermissions
): Partial<SpecialPermissions> {
  const overrides: Partial<SpecialPermissions> = {};
  const boolKeys: (keyof Pick<
    SpecialPermissions,
    | 'viewCostPrice'
    | 'viewProfits'
    | 'editSellPrice'
    | 'deleteInvoice'
    | 'sellBelowCost'
    | 'openCashDrawer'
  >)[] = [
    'viewCostPrice',
    'viewProfits',
    'editSellPrice',
    'deleteInvoice',
    'sellBelowCost',
    'openCashDrawer',
  ];
  for (const k of boolKeys) {
    if (Boolean(draftSpecial[k]) !== Boolean(baseSpecial[k])) {
      overrides[k] = Boolean(draftSpecial[k]);
    }
  }
  const baseDisc = clampPercent(baseSpecial.maxDiscountPercent);
  const draftDisc = clampPercent(draftSpecial.maxDiscountPercent);
  if (draftDisc !== baseDisc) {
    overrides.maxDiscountPercent = draftDisc;
  }
  const baseReports = [...(baseSpecial.allowedReportKeys || [])].sort().join('|');
  const draftReports = [...(draftSpecial.allowedReportKeys || [])].sort().join('|');
  if (draftReports !== baseReports) {
    overrides.allowedReportKeys = [...(draftSpecial.allowedReportKeys || [])];
  }
  return overrides;
}

export function isRememberMeDisabledForUserOrRole(
  user: Pick<CloudUser, 'role' | 'rememberMeDisabled' | 'customRoleId'> | null | undefined,
  settings: Pick<StoreState['settings'], 'rememberMeDisabledRoles' | 'customRoles'>
): boolean {
  if (!user || user.role === 'pending') return false;
  if (user.rememberMeDisabled) return true;
  if (settings.rememberMeDisabledRoles?.includes(user.role as UserRole)) {
    return true;
  }
  if (user.customRoleId) {
    const cr = settings.customRoles?.find((r) => r.id === user.customRoleId);
    if (cr?.rememberMeDisabled) return true;
  }
  return false;
}

function clampPercent(val: unknown): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

export const WEEKDAYS_AR: { day: number; label: string }[] = [
  { day: 6, label: 'السبت' },
  { day: 0, label: 'الأحد' },
  { day: 1, label: 'الاثنين' },
  { day: 2, label: 'الثلاثاء' },
  { day: 3, label: 'الأربعاء' },
  { day: 4, label: 'الخميس' },
  { day: 5, label: 'الجمعة' },
];
