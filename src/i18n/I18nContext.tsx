import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { ar } from './locales/ar';
import {
  applyLanguageToDocument,
  formatCurrencyByPrefs,
  formatDateByPrefs,
  formatDateTimeByPrefs,
  formatNumberByPrefs,
  formatTimeByPrefs,
  getDirectionForLanguage,
  getLoadedDictionary,
  loadLocaleDictionary,
  normalizeAllowedLanguages,
  normalizeLanguagePreferences,
  translateKey,
} from './engine';
import {
  DEFAULT_LANGUAGE_PREFS,
  type AppDir,
  type AppLanguage,
  type CalendarType,
  type LanguagePreferences,
  type LocaleDictionary,
  type NumeralSystem,
  type ResolvedLanguageResult,
  type TranslationVars,
} from './types';

export interface I18nContextValue {
  lang: AppLanguage;
  dir: AppDir;
  isRtl: boolean;
  numeralSystem: NumeralSystem;
  calendarType: CalendarType;
  prefs: LanguagePreferences;
  allowedLanguages: AppLanguage[];
  isLoadingLocale: boolean;
  loadError: string | null;
  resolved: ResolvedLanguageResult | null;
  t: (key: string, vars?: TranslationVars) => string;
  formatNumber: (value: number, options?: Intl.NumberFormatOptions) => string;
  formatCurrency: (amount: number, currency?: string) => string;
  formatDate: (isoOrDate: string | Date, options?: Intl.DateTimeFormatOptions) => string;
  formatTime: (isoOrDate: string | Date) => string;
  formatDateTime: (isoOrDate: string | Date) => string;
  setLanguage: (lang: AppLanguage) => Promise<void>;
  setNumeralSystem: (numerals: NumeralSystem) => void;
  setCalendarType: (calendar: CalendarType) => void;
  updateLanguagePrefs: (partial: Partial<LanguagePreferences>) => Promise<void>;
}

const defaultFallbackValue: I18nContextValue = {
  lang: 'ar',
  dir: 'rtl',
  isRtl: true,
  numeralSystem: 'latn',
  calendarType: 'gregorian',
  prefs: DEFAULT_LANGUAGE_PREFS,
  allowedLanguages: ['ar', 'en'],
  isLoadingLocale: false,
  loadError: null,
  resolved: null,
  t: (key, vars) => translateKey(key, vars, 'ar', ar, ar),
  formatNumber: (value, options) => formatNumberByPrefs(value, DEFAULT_LANGUAGE_PREFS, options),
  formatCurrency: (amount, currency) => formatCurrencyByPrefs(amount, currency, DEFAULT_LANGUAGE_PREFS),
  formatDate: (isoOrDate, options) => formatDateByPrefs(isoOrDate, DEFAULT_LANGUAGE_PREFS, options),
  formatTime: (isoOrDate) => formatTimeByPrefs(isoOrDate, DEFAULT_LANGUAGE_PREFS),
  formatDateTime: (isoOrDate) => formatDateTimeByPrefs(isoOrDate, DEFAULT_LANGUAGE_PREFS),
  setLanguage: async () => {},
  setNumeralSystem: () => {},
  setCalendarType: () => {},
  updateLanguagePrefs: async () => {},
};

const I18nContext = createContext<I18nContextValue>(defaultFallbackValue);

export interface I18nProviderProps {
  children: React.ReactNode;
  /** Effective language preferences computed by App (hierarchy + locks + tenant isolation). */
  effectivePrefs: LanguagePreferences;
  /** Allowed languages for the active tenant (defaults to ['ar', 'en']). */
  allowedLanguages?: readonly AppLanguage[];
  /** Full resolution metadata from resolveEffectiveLanguage() for Settings UI. */
  resolved?: ResolvedLanguageResult | null;
  /** Callback to persist user-initiated language/numeral/calendar changes. */
  onChangePrefs?: (next: LanguagePreferences) => void;
}

export const I18nProvider: React.FC<I18nProviderProps> = ({
  children,
  effectivePrefs,
  allowedLanguages: rawAllowed,
  resolved = null,
  onChangePrefs,
}) => {
  const allowedKey = normalizeAllowedLanguages(rawAllowed).join(',');
  const allowedLanguages = useMemo<AppLanguage[]>(
    () => allowedKey.split(',') as AppLanguage[],
    [allowedKey]
  );

  const clampedPrefs = useMemo<LanguagePreferences>(() => {
    const norm = normalizeLanguagePreferences(effectivePrefs, DEFAULT_LANGUAGE_PREFS);
    if (!allowedLanguages.includes(norm.language)) {
      return { ...norm, language: 'ar' };
    }
    return norm;
  }, [
    effectivePrefs.language,
    effectivePrefs.numeralSystem,
    effectivePrefs.calendarType,
    effectivePrefs.updatedAt,
    allowedLanguages,
  ]);

  const [activeDict, setActiveDict] = useState<LocaleDictionary>(() =>
    getLoadedDictionary(clampedPrefs.language)
  );
  const [renderedLang, setRenderedLang] = useState<AppLanguage>(clampedPrefs.language);
  const [isLoadingLocale, setIsLoadingLocale] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const requestIdRef = useRef(0);

  // Lazy-load target dictionary when language changes; apply DOM dir/lang instantly.
  useEffect(() => {
    const targetLang = clampedPrefs.language;
    const reqId = ++requestIdRef.current;

    if (targetLang === 'ar') {
      setActiveDict((prev) => (prev === ar ? prev : ar));
      setRenderedLang((prev) => (prev === 'ar' ? prev : 'ar'));
      setLoadError((prev) => (prev === null ? prev : null));
      setIsLoadingLocale((prev) => (prev === false ? prev : false));
      applyLanguageToDocument(clampedPrefs);
      return;
    }

    const cached = getLoadedDictionary(targetLang);
    if (cached !== ar) {
      setActiveDict((prev) => (prev === cached ? prev : cached));
      setRenderedLang((prev) => (prev === targetLang ? prev : targetLang));
      setLoadError((prev) => (prev === null ? prev : null));
      setIsLoadingLocale((prev) => (prev === false ? prev : false));
      applyLanguageToDocument(clampedPrefs);
      return;
    }

    // Apply direction/numerals/calendar immediately while chunk downloads
    setIsLoadingLocale(true);
    setLoadError(null);
    loadLocaleDictionary(targetLang)
      .then((dict) => {
        if (requestIdRef.current !== reqId) return;
        setActiveDict(dict);
        setRenderedLang(targetLang);
        applyLanguageToDocument(clampedPrefs);
      })
      .catch(() => {
        if (requestIdRef.current !== reqId) return;
        setActiveDict(ar);
        setRenderedLang('ar');
        setLoadError('errors.languageLoadFailed');
        applyLanguageToDocument({ ...clampedPrefs, language: 'ar' });
      })
      .finally(() => {
        if (requestIdRef.current === reqId) {
          setIsLoadingLocale(false);
        }
      });
  }, [clampedPrefs]);

  // Keep non-language formatting (numerals/calendar) synced even without lang change
  useEffect(() => {
    applyLanguageToDocument({
      ...clampedPrefs,
      language: renderedLang,
    });
  }, [clampedPrefs.numeralSystem, clampedPrefs.calendarType, renderedLang]);

  const updateLanguagePrefs = useCallback(
    async (partial: Partial<LanguagePreferences>) => {
      const merged = normalizeLanguagePreferences(
        {
          ...clampedPrefs,
          ...partial,
          updatedAt: new Date().toISOString(),
        },
        clampedPrefs
      );
      if (!allowedLanguages.includes(merged.language)) {
        merged.language = 'ar';
      }
      if (merged.language !== 'ar') {
        try {
          const dict = await loadLocaleDictionary(merged.language);
          setActiveDict(dict);
          setRenderedLang(merged.language);
        } catch {
          merged.language = 'ar';
          setLoadError('errors.languageLoadFailed');
        }
      }
      applyLanguageToDocument(merged);
      onChangePrefs?.(merged);
    },
    [clampedPrefs, allowedLanguages, onChangePrefs]
  );

  const setLanguage = useCallback(
    async (nextLang: AppLanguage) => {
      if (!allowedLanguages.includes(nextLang)) return;
      await updateLanguagePrefs({ language: nextLang });
    },
    [allowedLanguages, updateLanguagePrefs]
  );

  const setNumeralSystem = useCallback(
    (numeralSystem: NumeralSystem) => {
      void updateLanguagePrefs({ numeralSystem });
    },
    [updateLanguagePrefs]
  );

  const setCalendarType = useCallback(
    (calendarType: CalendarType) => {
      void updateLanguagePrefs({ calendarType });
    },
    [updateLanguagePrefs]
  );

  const t = useCallback(
    (key: string, vars?: TranslationVars) =>
      translateKey(key, vars, renderedLang, activeDict, ar),
    [renderedLang, activeDict]
  );

  const formatNumber = useCallback(
    (value: number, options?: Intl.NumberFormatOptions) =>
      formatNumberByPrefs(value, { ...clampedPrefs, language: renderedLang }, options),
    [clampedPrefs, renderedLang]
  );

  const formatCurrency = useCallback(
    (amount: number, currency?: string) =>
      formatCurrencyByPrefs(amount, currency, { ...clampedPrefs, language: renderedLang }),
    [clampedPrefs, renderedLang]
  );

  const formatDate = useCallback(
    (isoOrDate: string | Date, options?: Intl.DateTimeFormatOptions) =>
      formatDateByPrefs(isoOrDate, { ...clampedPrefs, language: renderedLang }, options),
    [clampedPrefs, renderedLang]
  );

  const formatTime = useCallback(
    (isoOrDate: string | Date) =>
      formatTimeByPrefs(isoOrDate, { ...clampedPrefs, language: renderedLang }),
    [clampedPrefs, renderedLang]
  );

  const formatDateTime = useCallback(
    (isoOrDate: string | Date) =>
      formatDateTimeByPrefs(isoOrDate, { ...clampedPrefs, language: renderedLang }),
    [clampedPrefs, renderedLang]
  );

  const value = useMemo<I18nContextValue>(() => {
    const dir = getDirectionForLanguage(renderedLang);
    return {
      lang: renderedLang,
      dir,
      isRtl: dir === 'rtl',
      numeralSystem: clampedPrefs.numeralSystem,
      calendarType: clampedPrefs.calendarType,
      prefs: { ...clampedPrefs, language: renderedLang },
      allowedLanguages,
      isLoadingLocale,
      loadError,
      resolved,
      t,
      formatNumber,
      formatCurrency,
      formatDate,
      formatTime,
      formatDateTime,
      setLanguage,
      setNumeralSystem,
      setCalendarType,
      updateLanguagePrefs,
    };
  }, [
    renderedLang,
    clampedPrefs,
    allowedLanguages,
    isLoadingLocale,
    loadError,
    resolved,
    t,
    formatNumber,
    formatCurrency,
    formatDate,
    formatTime,
    formatDateTime,
    setLanguage,
    setNumeralSystem,
    setCalendarType,
    updateLanguagePrefs,
  ]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
