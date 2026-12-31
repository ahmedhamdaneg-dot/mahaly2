/**
 * Phase 45-A: Unified Appearance & Display Model
 *
 * Pure, dependency-free helpers governing:
 * - Font family (Cairo, Tajawal, Almarai, Noto Kufi Arabic, Amiri, system)
 * - Font scale (80%–140% + presets: small / medium / large / xlarge)
 * - Full app UI scale (80%–150%, 5% steps, quick + / - buttons)
 * - Display density (compact / normal / comfortable)
 * - Two-level hierarchy: store default (admin) -> personal override (per user uid)
 * - Role locks (manager forbids personal override for specific roles) & owner 'appearance' lock
 *
 * Strictly isolated per (tenantId + uid). Printable invoices keep their own Invoice Designer font/size.
 */

import type { UserRole } from '../types/store';

export type AppFontFamily =
  | 'Cairo'
  | 'Tajawal'
  | 'Almarai'
  | 'Noto Kufi Arabic'
  | 'Amiri'
  | 'system';

export type AppDensity = 'compact' | 'normal' | 'comfortable';

export interface AppAppearancePreferences {
  fontFamily: AppFontFamily;
  fontScale: number; // 0.8 .. 1.4
  appScale: number; // 0.8 .. 1.5
  density: AppDensity;
  updatedAt?: string;
}

export const DEFAULT_APPEARANCE: AppAppearancePreferences = {
  fontFamily: 'Cairo',
  fontScale: 1,
  appScale: 1,
  density: 'normal',
};

export const FONT_SCALE_MIN = 0.8;
export const FONT_SCALE_MAX = 1.4;
export const FONT_SCALE_STEP = 0.05;

export const APP_SCALE_MIN = 0.8;
export const APP_SCALE_MAX = 1.5;
export const APP_SCALE_STEP = 0.05;

export const APP_FONT_OPTIONS: {
  id: AppFontFamily;
  label: string;
  sample: string;
  cssFamily: string;
}[] = [
  {
    id: 'Cairo',
    label: 'Cairo (افتراضي)',
    sample: 'المخزن الشامل — ١٢٣٤.٥٠ ج.م',
    cssFamily: "'Cairo', 'Segoe UI', 'Tahoma', 'Arial', sans-serif",
  },
  {
    id: 'Tajawal',
    label: 'Tajawal',
    sample: 'المخزن الشامل — ١٢٣٤.٥٠ ج.م',
    cssFamily: "'Tajawal', 'Cairo', 'Segoe UI', sans-serif",
  },
  {
    id: 'Almarai',
    label: 'Almarai',
    sample: 'المخزن الشامل — ١٢٣٤.٥٠ ج.م',
    cssFamily: "'Almarai', 'Cairo', 'Segoe UI', sans-serif",
  },
  {
    id: 'Noto Kufi Arabic',
    label: 'Noto Kufi Arabic',
    sample: 'المخزن الشامل — ١٢٣٤.٥٠ ج.م',
    cssFamily: "'Noto Kufi Arabic', 'Cairo', 'Segoe UI', sans-serif",
  },
  {
    id: 'Amiri',
    label: 'Amiri',
    sample: 'المخزن الشامل — ١٢٣٤.٥٠ ج.م',
    cssFamily: "'Amiri', 'Cairo', Georgia, serif",
  },
  {
    id: 'system',
    label: 'خط النظام',
    sample: 'المخزن الشامل — ١٢٣٤.٥٠ ج.م',
    cssFamily: "system-ui, -apple-system, 'Segoe UI', 'Tahoma', 'Arial', sans-serif",
  },
];

export const FONT_SCALE_PRESETS: {
  id: 'small' | 'medium' | 'large' | 'xlarge';
  label: string;
  value: number;
}[] = [
  { id: 'small', label: 'صغير', value: 0.85 },
  { id: 'medium', label: 'متوسط', value: 1 },
  { id: 'large', label: 'كبير', value: 1.15 },
  { id: 'xlarge', label: 'كبير جداً', value: 1.3 },
];

export const APP_SCALE_PRESETS: number[] = [0.8, 0.9, 1, 1.1, 1.25, 1.5];

export const DENSITY_OPTIONS: {
  id: AppDensity;
  label: string;
  description: string;
}[] = [
  { id: 'compact', label: 'مضغوط', description: 'مساحة أكبر للجداول والصفوف' },
  { id: 'normal', label: 'عادي', description: 'توازن مثالي لكل الشاشات' },
  { id: 'comfortable', label: 'مريح', description: 'مسافات أوسع للمس والقراءة' },
];

export const LOCKABLE_APPEARANCE_ROLES: {
  role: UserRole;
  label: string;
}[] = [
  { role: 'cashier', label: 'الكاشير' },
  { role: 'accountant', label: 'المحاسب' },
  { role: 'warehouse', label: 'أمين المخزن' },
];

const VALID_FONTS = new Set<AppFontFamily>(APP_FONT_OPTIONS.map((f) => f.id));
const VALID_DENSITIES = new Set<AppDensity>(['compact', 'normal', 'comfortable']);

export function clampScale(
  raw: unknown,
  min: number,
  max: number,
  fallback: number
): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return fallback;
  const clamped = Math.max(min, Math.min(max, num));
  return Math.round(clamped * 100) / 100;
}

export function stepAppScale(current: number, delta: number): number {
  return clampScale(
    Math.round((current + delta) * 20) / 20,
    APP_SCALE_MIN,
    APP_SCALE_MAX,
    1
  );
}

export function normalizeAppearancePreferences(
  raw: Partial<AppAppearancePreferences> | null | undefined,
  fallback: AppAppearancePreferences = DEFAULT_APPEARANCE
): AppAppearancePreferences {
  if (!raw || typeof raw !== 'object') {
    return { ...fallback };
  }
  const fontFamily = VALID_FONTS.has(raw.fontFamily as AppFontFamily)
    ? (raw.fontFamily as AppFontFamily)
    : fallback.fontFamily;
  const fontScale = clampScale(
    raw.fontScale,
    FONT_SCALE_MIN,
    FONT_SCALE_MAX,
    fallback.fontScale
  );
  const appScale = clampScale(
    raw.appScale,
    APP_SCALE_MIN,
    APP_SCALE_MAX,
    fallback.appScale
  );
  const density = VALID_DENSITIES.has(raw.density as AppDensity)
    ? (raw.density as AppDensity)
    : fallback.density;

  return {
    fontFamily,
    fontScale,
    appScale,
    density,
    ...(typeof raw.updatedAt === 'string' && raw.updatedAt
      ? { updatedAt: raw.updatedAt }
      : {}),
  };
}

export function getFontCssStack(fontFamily: AppFontFamily): string {
  const found = APP_FONT_OPTIONS.find((f) => f.id === fontFamily);
  return found ? found.cssFamily : APP_FONT_OPTIONS[0].cssFamily;
}

export function formatScalePercent(scale: number): string {
  return `${Math.round(scale * 100)}%`;
}

export interface ResolveAppearanceParams {
  storeDefault?: Partial<AppAppearancePreferences> | null;
  userPersonal?: Partial<AppAppearancePreferences> | null;
  userRole: UserRole;
  isOwnerSuperAdmin: boolean;
  canEditStoreSettings: boolean;
  personalOverrideDisabledRoles?: UserRole[];
  appearanceGroupLocked: boolean;
}

export interface ResolvedAppearanceResult {
  storeDefault: AppAppearancePreferences;
  effective: AppAppearancePreferences;
  hasPersonalOverride: boolean;
  canEditStoreDefault: boolean;
  canEditPersonalOverride: boolean;
  lockedReason: string | null;
}

/**
 * Resolves the two-level appearance hierarchy:
 * 1) Store default set by client manager (fallback: DEFAULT_APPEARANCE)
 * 2) User personal override saved under users/{uid}.uiPreferences (if allowed)
 */
export function resolveEffectiveAppearance(
  params: ResolveAppearanceParams
): ResolvedAppearanceResult {
  const {
    storeDefault,
    userPersonal,
    userRole,
    isOwnerSuperAdmin,
    canEditStoreSettings,
    personalOverrideDisabledRoles = [],
    appearanceGroupLocked,
  } = params;

  const resolvedStoreDefault = normalizeAppearancePreferences(
    storeDefault,
    DEFAULT_APPEARANCE
  );

  // Owner always keeps full control (even if a tenant has appearance locked).
  if (isOwnerSuperAdmin) {
    const hasPersonal = Boolean(
      userPersonal &&
        (userPersonal.fontFamily ||
          typeof userPersonal.fontScale === 'number' ||
          typeof userPersonal.appScale === 'number' ||
          userPersonal.density)
    );
    const effective = hasPersonal
      ? normalizeAppearancePreferences(userPersonal, resolvedStoreDefault)
      : resolvedStoreDefault;
    return {
      storeDefault: resolvedStoreDefault,
      effective,
      hasPersonalOverride: hasPersonal,
      canEditStoreDefault: true,
      canEditPersonalOverride: true,
      lockedReason: null,
    };
  }

  if (appearanceGroupLocked) {
    return {
      storeDefault: resolvedStoreDefault,
      effective: resolvedStoreDefault,
      hasPersonalOverride: false,
      canEditStoreDefault: false,
      canEditPersonalOverride: false,
      lockedReason: 'تم قفل إعدادات المظهر والعرض لهذا العميل من إدارة المنصة.',
    };
  }

  const isRoleBlockedByManager =
    userRole !== 'admin' && personalOverrideDisabledRoles.includes(userRole);

  if (isRoleBlockedByManager) {
    return {
      storeDefault: resolvedStoreDefault,
      effective: resolvedStoreDefault,
      hasPersonalOverride: false,
      canEditStoreDefault: false,
      canEditPersonalOverride: false,
      lockedReason: 'تم تفعيل مظهر المحل الافتراضي وإيقاف التخصيص الشخصي لدورك من مدير المحل.',
    };
  }

  const hasPersonal = Boolean(
    userPersonal &&
      (userPersonal.fontFamily ||
        typeof userPersonal.fontScale === 'number' ||
        typeof userPersonal.appScale === 'number' ||
        userPersonal.density)
  );
  const effective = hasPersonal
    ? normalizeAppearancePreferences(userPersonal, resolvedStoreDefault)
    : resolvedStoreDefault;

  return {
    storeDefault: resolvedStoreDefault,
    effective,
    hasPersonalOverride: hasPersonal,
    canEditStoreDefault: canEditStoreSettings,
    canEditPersonalOverride: true,
    lockedReason: null,
  };
}

/**
 * Applies appearance CSS custom properties directly on `:root` (`document.documentElement`)
 * for instant, zero-reload updates across all screens without touching printable invoices.
 */
export function applyAppearanceToDocument(
  prefs: Partial<AppAppearancePreferences> | null | undefined
): void {
  if (typeof document === 'undefined') return;
  const clean = normalizeAppearancePreferences(prefs, DEFAULT_APPEARANCE);
  const root = document.documentElement;
  root.style.setProperty('--app-font-family', getFontCssStack(clean.fontFamily));
  root.style.setProperty('--app-font-scale', String(clean.fontScale));
  root.style.setProperty('--app-scale', String(clean.appScale));
  root.setAttribute('data-font', clean.fontFamily);
  root.setAttribute('data-font-scale', String(Math.round(clean.fontScale * 100)));
  root.setAttribute('data-scale', String(Math.round(clean.appScale * 100)));
  root.setAttribute('data-density', clean.density);
}
