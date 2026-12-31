import type { UserRole } from '../types/store';

export type AppLanguage = 'ar' | 'en';
export type AppDir = 'rtl' | 'ltr';
export type NumeralSystem = 'arab' | 'latn';
export type CalendarType = 'gregorian' | 'hijri';
export type AllowedLanguagesMode = 'ar_only' | 'ar_en';
export type InvoiceLanguage = 'ar' | 'en' | 'bilingual';

export type TranslationVars = Record<string, string | number | boolean | null | undefined>;

export interface LocaleDictionary {
  [namespace: string]: string | LocaleDictionary;
}

export interface LanguagePreferences {
  language: AppLanguage;
  numeralSystem: NumeralSystem;
  calendarType: CalendarType;
  updatedAt?: string;
}

export const DEFAULT_LANGUAGE_PREFS: LanguagePreferences = {
  language: 'ar',
  numeralSystem: 'latn',
  calendarType: 'gregorian',
};

export const SUPPORTED_LANGUAGES: readonly {
  id: AppLanguage;
  nativeLabel: string;
  englishLabel: string;
  shortLabel: string;
  dir: AppDir;
  currencyDefault: string;
}[] = [
  {
    id: 'ar',
    nativeLabel: 'العربية',
    englishLabel: 'Arabic',
    shortLabel: 'عربي',
    dir: 'rtl',
    currencyDefault: 'ج.م',
  },
  {
    id: 'en',
    nativeLabel: 'English',
    englishLabel: 'English',
    shortLabel: 'EN',
    dir: 'ltr',
    currencyDefault: 'EGP',
  },
] as const;

export const LOCKABLE_LANGUAGE_ROLES: {
  role: UserRole;
  labelKey: string;
  defaultLabel: string;
}[] = [
  { role: 'cashier', labelKey: 'roles.cashier', defaultLabel: 'الكاشير' },
  { role: 'accountant', labelKey: 'roles.accountant', defaultLabel: 'المحاسب' },
  { role: 'warehouse', labelKey: 'roles.warehouse', defaultLabel: 'أمين المخزن' },
];

export interface ResolveLanguageParams {
  storeDefault?: Partial<LanguagePreferences> | null;
  userPersonal?: Partial<LanguagePreferences> | null;
  allowedLanguages?: AppLanguage[] | null;
  userRole: UserRole;
  isOwnerSuperAdmin: boolean;
  canEditStoreSettings: boolean;
  personalOverrideDisabledRoles?: UserRole[];
  languageGroupLocked: boolean;
}

export interface ResolvedLanguageResult {
  storeDefault: LanguagePreferences;
  effective: LanguagePreferences;
  allowedLanguages: AppLanguage[];
  hasPersonalOverride: boolean;
  canEditStoreDefault: boolean;
  canEditPersonalOverride: boolean;
  canSwitchLanguage: boolean;
  lockedReasonKey: string | null;
  lockedReason: string | null;
}
