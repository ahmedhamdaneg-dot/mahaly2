import { ar } from './locales/ar';
import {
  DEFAULT_LANGUAGE_PREFS,
  type AppDir,
  type AppLanguage,
  type CalendarType,
  type LanguagePreferences,
  type LocaleDictionary,
  type NumeralSystem,
  type ResolveLanguageParams,
  type ResolvedLanguageResult,
  type TranslationVars,
} from './types';

const VALID_LANGUAGES = new Set<AppLanguage>(['ar', 'en']);
const VALID_NUMERALS = new Set<NumeralSystem>(['arab', 'latn']);
const VALID_CALENDARS = new Set<CalendarType>(['gregorian', 'hijri']);

const loadedDictionaries: Partial<Record<AppLanguage, LocaleDictionary>> = {
  ar,
};

let activeRuntimePrefs: LanguagePreferences = { ...DEFAULT_LANGUAGE_PREFS };
const runtimeListeners = new Set<(prefs: LanguagePreferences) => void>();

export function getDirectionForLanguage(lang: AppLanguage): AppDir {
  return lang === 'en' ? 'ltr' : 'rtl';
}

export function normalizeLanguage(raw: unknown, fallback: AppLanguage = 'ar'): AppLanguage {
  return VALID_LANGUAGES.has(raw as AppLanguage) ? (raw as AppLanguage) : fallback;
}

export function normalizeNumeralSystem(raw: unknown, fallback: NumeralSystem = 'latn'): NumeralSystem {
  return VALID_NUMERALS.has(raw as NumeralSystem) ? (raw as NumeralSystem) : fallback;
}

export function normalizeCalendarType(raw: unknown, fallback: CalendarType = 'gregorian'): CalendarType {
  return VALID_CALENDARS.has(raw as CalendarType) ? (raw as CalendarType) : fallback;
}

export function normalizeAllowedLanguages(raw: unknown): AppLanguage[] {
  if (!Array.isArray(raw) || raw.length === 0) return ['ar', 'en'];
  const out: AppLanguage[] = [];
  for (const item of raw) {
    if (VALID_LANGUAGES.has(item as AppLanguage) && !out.includes(item as AppLanguage)) {
      out.push(item as AppLanguage);
    }
  }
  if (!out.includes('ar')) out.unshift('ar'); // Arabic is always available as source language
  return out;
}

export function isLanguageAllowedForTenant(lang: AppLanguage, allowed?: AppLanguage[] | null): boolean {
  if (lang === 'ar') return true;
  const normalized = normalizeAllowedLanguages(allowed);
  return normalized.includes(lang);
}

export function normalizeLanguagePreferences(
  raw: Partial<LanguagePreferences> | null | undefined,
  fallback: LanguagePreferences = DEFAULT_LANGUAGE_PREFS
): LanguagePreferences {
  if (!raw || typeof raw !== 'object') {
    return { ...fallback };
  }
  return {
    language: normalizeLanguage(raw.language, fallback.language),
    numeralSystem: normalizeNumeralSystem(raw.numeralSystem, fallback.numeralSystem),
    calendarType: normalizeCalendarType(raw.calendarType, fallback.calendarType),
    ...(typeof raw.updatedAt === 'string' && raw.updatedAt ? { updatedAt: raw.updatedAt } : {}),
  };
}

/**
 * Lazy-loads a language dictionary. Arabic is always bundled statically as instant fallback.
 */
export async function loadLocaleDictionary(lang: AppLanguage): Promise<LocaleDictionary> {
  const existing = loadedDictionaries[lang];
  if (existing) return existing;
  if (lang === 'en') {
    const mod = await import('./locales/en');
    loadedDictionaries.en = mod.en;
    return mod.en;
  }
  return ar;
}

export function registerLocaleDictionary(lang: AppLanguage, dict: LocaleDictionary): void {
  loadedDictionaries[lang] = dict;
}

export function getLoadedDictionary(lang: AppLanguage): LocaleDictionary {
  return loadedDictionaries[lang] || ar;
}

export function getNestedString(dict: LocaleDictionary, key: string): string | undefined {
  const parts = key.split('.');
  let current: unknown = dict;
  for (const part of parts) {
    if (current && typeof current === 'object' && part in (current as Record<string, unknown>)) {
      current = (current as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return typeof current === 'string' ? current : undefined;
}

export function interpolate(template: string, vars?: TranslationVars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const val = vars[name];
    if (val === undefined || val === null) return match;
    return String(val);
  });
}

function getPluralSuffix(count: number, lang: AppLanguage): string {
  if (count === 0) return 'zero';
  try {
    const rules = new Intl.PluralRules(lang === 'ar' ? 'ar-EG' : 'en-US');
    return rules.select(count);
  } catch {
    if (count === 1) return 'one';
    if (count === 2 && lang === 'ar') return 'two';
    return 'other';
  }
}

/**
 * Pure translation lookup with strict fallback chain:
 * active language -> Arabic source -> key string.
 * Supports `{var}` interpolation and `count` pluralization (`_zero`, `_one`, `_two`, `_few`, `_many`, `_other`).
 */
export function translateKey(
  key: string,
  vars: TranslationVars | undefined,
  lang: AppLanguage,
  activeDict?: LocaleDictionary,
  fallbackDict: LocaleDictionary = ar
): string {
  if (!key) return '';
  const primary = activeDict || getLoadedDictionary(lang);
  const countVal = vars && typeof vars.count === 'number' ? vars.count : undefined;

  const lookupIn = (dict: LocaleDictionary, targetLang: AppLanguage): string | undefined => {
    if (countVal !== undefined) {
      const category = getPluralSuffix(countVal, targetLang);
      const exactPlural = getNestedString(dict, `${key}_${category}`);
      if (exactPlural !== undefined) return exactPlural;
      const otherPlural = getNestedString(dict, `${key}_other`);
      if (otherPlural !== undefined) return otherPlural;
    }
    return getNestedString(dict, key);
  };

  let raw = lookupIn(primary, lang);
  if (raw === undefined && primary !== fallbackDict) {
    raw = lookupIn(fallbackDict, 'ar');
  }
  if (raw === undefined) {
    return key;
  }
  return interpolate(raw, vars);
}

/**
 * Syncs the active runtime locale used by non-React utilities (e.g. src/utils/formatters.ts).
 */
export function setActiveRuntimeLocale(prefs: LanguagePreferences): void {
  activeRuntimePrefs = normalizeLanguagePreferences(prefs, DEFAULT_LANGUAGE_PREFS);
  runtimeListeners.forEach((fn) => {
    try {
      fn(activeRuntimePrefs);
    } catch {
      // ignore listener errors
    }
  });
}

export function getActiveRuntimeLocale(): LanguagePreferences {
  return activeRuntimePrefs;
}

export function subscribeRuntimeLocale(fn: (prefs: LanguagePreferences) => void): () => void {
  runtimeListeners.add(fn);
  return () => runtimeListeners.delete(fn);
}

export function tGlobal(key: string, vars?: TranslationVars): string {
  return translateKey(key, vars, activeRuntimePrefs.language);
}

/**
 * Builds a BCP 47 locale tag combining UI language, independent numeral system, and calendar type.
 */
export function buildIntlLocale(
  prefs: Partial<LanguagePreferences> = activeRuntimePrefs,
  includeCalendar = false
): string {
  const lang = normalizeLanguage(prefs.language, activeRuntimePrefs.language);
  const nu = normalizeNumeralSystem(prefs.numeralSystem, activeRuntimePrefs.numeralSystem);
  const ca = normalizeCalendarType(prefs.calendarType, activeRuntimePrefs.calendarType);
  const base = lang === 'en' ? 'en-US' : 'ar-EG';
  if (includeCalendar && ca === 'hijri') {
    return `${base}-u-ca-islamic-umalqura-nu-${nu}`;
  }
  return `${base}-u-nu-${nu}`;
}

export function formatNumberByPrefs(
  value: number,
  prefs: Partial<LanguagePreferences> = activeRuntimePrefs,
  options?: Intl.NumberFormatOptions
): string {
  const safeValue = Number.isFinite(value) ? value : 0;
  try {
    return new Intl.NumberFormat(buildIntlLocale(prefs, false), options).format(safeValue);
  } catch {
    return String(safeValue);
  }
}

export function resolveCurrencyLabel(
  currency: string | undefined,
  lang: AppLanguage
): string {
  const clean = (currency || '').trim();
  if (!clean || clean === 'ج.م' || clean === 'EGP' || clean === 'جنيه' || clean === 'جنيه مصري') {
    return lang === 'en' ? 'EGP' : 'ج.م';
  }
  return clean;
}

export function formatCurrencyByPrefs(
  amount: number,
  currency?: string,
  prefs: Partial<LanguagePreferences> = activeRuntimePrefs
): string {
  const lang = normalizeLanguage(prefs.language, activeRuntimePrefs.language);
  const formatted = formatNumberByPrefs(amount, prefs, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const label = resolveCurrencyLabel(currency, lang);
  return lang === 'en' ? `${label} ${formatted}` : `${formatted} ${label}`;
}

export function formatDateByPrefs(
  isoOrDate: string | Date,
  prefs: Partial<LanguagePreferences> = activeRuntimePrefs,
  options?: Intl.DateTimeFormatOptions
): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return '';
  const fmtOptions: Intl.DateTimeFormatOptions = options || {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  };
  try {
    return new Intl.DateTimeFormat(buildIntlLocale(prefs, true), fmtOptions).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

export function formatTimeByPrefs(
  isoOrDate: string | Date,
  prefs: Partial<LanguagePreferences> = activeRuntimePrefs
): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(buildIntlLocale(prefs, false), {
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  } catch {
    return d.toTimeString().slice(0, 5);
  }
}

export function formatDateTimeByPrefs(
  isoOrDate: string | Date,
  prefs: Partial<LanguagePreferences> = activeRuntimePrefs
): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(buildIntlLocale(prefs, true), {
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  } catch {
    return d.toLocaleString();
  }
}

/**
 * Resolves the two-level language hierarchy mirroring Phase 45-A appearance:
 * 1) Store default set by client manager (fallback: DEFAULT_LANGUAGE_PREFS)
 * 2) User personal override stored in users/{uid}.uiPreferences (if allowed)
 * Enforces Owner `lockedGroups.language`, tenant `allowedLanguages`, and manager role locks.
 */
export function resolveEffectiveLanguage(params: ResolveLanguageParams): ResolvedLanguageResult {
  const {
    storeDefault,
    userPersonal,
    allowedLanguages: rawAllowed,
    userRole,
    isOwnerSuperAdmin,
    canEditStoreSettings,
    personalOverrideDisabledRoles = [],
    languageGroupLocked,
  } = params;

  const allowedLanguages = isOwnerSuperAdmin
    ? (['ar', 'en'] as AppLanguage[])
    : normalizeAllowedLanguages(rawAllowed);

  const clampAllowed = (prefs: LanguagePreferences): LanguagePreferences => {
    if (!allowedLanguages.includes(prefs.language)) {
      return { ...prefs, language: 'ar' };
    }
    return prefs;
  };

  const resolvedStoreDefault = clampAllowed(
    normalizeLanguagePreferences(storeDefault, DEFAULT_LANGUAGE_PREFS)
  );

  const hasPersonal = Boolean(
    userPersonal &&
      (userPersonal.language || userPersonal.numeralSystem || userPersonal.calendarType)
  );

  if (isOwnerSuperAdmin) {
    const effective = hasPersonal
      ? normalizeLanguagePreferences(userPersonal, resolvedStoreDefault)
      : resolvedStoreDefault;
    return {
      storeDefault: resolvedStoreDefault,
      effective,
      allowedLanguages,
      hasPersonalOverride: hasPersonal,
      canEditStoreDefault: true,
      canEditPersonalOverride: true,
      canSwitchLanguage: true,
      lockedReasonKey: null,
      lockedReason: null,
    };
  }

  if (languageGroupLocked) {
    return {
      storeDefault: resolvedStoreDefault,
      effective: resolvedStoreDefault,
      allowedLanguages,
      hasPersonalOverride: false,
      canEditStoreDefault: false,
      canEditPersonalOverride: false,
      canSwitchLanguage: false,
      lockedReasonKey: 'language.lockedByOwner',
      lockedReason: 'تم قفل إعدادات اللغة لهذا المحل من إدارة المنصة.',
    };
  }

  const isRoleBlocked =
    userRole !== 'admin' && personalOverrideDisabledRoles.includes(userRole);

  if (isRoleBlocked) {
    return {
      storeDefault: resolvedStoreDefault,
      effective: resolvedStoreDefault,
      allowedLanguages,
      hasPersonalOverride: false,
      canEditStoreDefault: false,
      canEditPersonalOverride: false,
      canSwitchLanguage: false,
      lockedReasonKey: 'language.lockedByManager',
      lockedReason: 'تم توحيد اللغة لدورك بقرار مدير المحل.',
    };
  }

  const effective = hasPersonal
    ? clampAllowed(normalizeLanguagePreferences(userPersonal, resolvedStoreDefault))
    : resolvedStoreDefault;

  return {
    storeDefault: resolvedStoreDefault,
    effective,
    allowedLanguages,
    hasPersonalOverride: hasPersonal,
    canEditStoreDefault: canEditStoreSettings,
    canEditPersonalOverride: true,
    canSwitchLanguage: allowedLanguages.length > 1,
    lockedReasonKey: null,
    lockedReason: null,
  };
}

/**
 * Applies language direction, lang attribute, numeral & calendar markers directly to `<html>`.
 * Zero reload, instant layout flip.
 */
export function applyLanguageToDocument(
  prefs: Partial<LanguagePreferences> | null | undefined
): void {
  const clean = normalizeLanguagePreferences(prefs, DEFAULT_LANGUAGE_PREFS);
  setActiveRuntimeLocale(clean);
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const dir = getDirectionForLanguage(clean.language);
  root.setAttribute('lang', clean.language);
  root.setAttribute('dir', dir);
  root.setAttribute('data-lang', clean.language);
  root.setAttribute('data-numerals', clean.numeralSystem);
  root.setAttribute('data-calendar', clean.calendarType);
}

/**
 * Utility to verify key parity between Arabic and English locale dictionaries.
 */
export function collectDictionaryKeys(dict: LocaleDictionary, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(dict)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') {
      keys.push(full);
    } else if (v && typeof v === 'object') {
      keys.push(...collectDictionaryKeys(v, full));
    }
  }
  return keys;
}

export function findMissingTranslationKeys(
  sourceDict: LocaleDictionary,
  targetDict: LocaleDictionary
): string[] {
  const sourceKeys = collectDictionaryKeys(sourceDict);
  const missing: string[] = [];
  for (const key of sourceKeys) {
    // Arabic has extra plural forms (_two, _few, _many) that English does not need
    if (key.endsWith('_two') || key.endsWith('_few') || key.endsWith('_many')) continue;
    if (getNestedString(targetDict, key) === undefined) {
      missing.push(key);
    }
  }
  return missing;
}
