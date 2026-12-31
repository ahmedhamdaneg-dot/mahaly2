import React, { useEffect, useState } from 'react';
import { Calendar, Check, Globe, Hash, Lock, RotateCcw, Save, ShieldCheck, User } from 'lucide-react';
import type { UserRole } from '../types/store';
import { useI18n } from './I18nContext';
import {
  formatCurrencyByPrefs,
  formatDateByPrefs,
  formatNumberByPrefs,
  normalizeLanguagePreferences,
} from './engine';
import {
  LOCKABLE_LANGUAGE_ROLES,
  SUPPORTED_LANGUAGES,
  type AppLanguage,
  type CalendarType,
  type LanguagePreferences,
  type NumeralSystem,
  type ResolvedLanguageResult,
} from './types';

interface CompactLanguageSwitcherProps {
  variant?: 'compact' | 'light' | 'menu';
  className?: string;
}

/**
 * Compact AR / EN language switcher for Login Screen and Top Header user menu.
 */
export const CompactLanguageSwitcher: React.FC<CompactLanguageSwitcherProps> = ({
  variant = 'compact',
  className = '',
}) => {
  const { lang, allowedLanguages, isLoadingLocale, setLanguage, t, resolved } = useI18n();
  const canSwitch = (resolved ? resolved.canSwitchLanguage : allowedLanguages.length > 1) && allowedLanguages.length > 1;

  if (variant === 'menu') {
    return (
      <div className={`px-3 py-2 ${className}`}>
        <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <Globe className="h-3.5 w-3.5" />
            {t('header.switchLanguageLabel')}
          </span>
          {!canSwitch && (
            <span className="inline-flex items-center gap-1 text-[10px] text-amber-600 dark:text-amber-400">
              <Lock className="h-3 w-3" />
              {resolved?.lockedReasonKey ? t('common.locked') : t('language.allowedArOnly')}
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {SUPPORTED_LANGUAGES.map((opt) => {
            const isAllowed = allowedLanguages.includes(opt.id);
            const active = lang === opt.id;
            const disabled = !isAllowed || (!canSwitch && !active) || isLoadingLocale;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={disabled}
                onClick={() => void setLanguage(opt.id)}
                className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition ${
                  active
                    ? 'border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-400 dark:bg-blue-950/60 dark:text-blue-200'
                    : disabled
                      ? 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400 opacity-60 dark:border-slate-700 dark:bg-slate-800/50'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50/50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                <span>{opt.nativeLabel}</span>
                {active && <Check className="h-3 w-3" />}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // Compact pill toggle for Login portal / header bar
  const isLight = variant === 'light';
  return (
    <div
      className={`inline-flex items-center gap-0.5 rounded-lg border p-0.5 ${
        isLight
          ? 'border-white/25 bg-white/15 text-white backdrop-blur-sm'
          : 'border-slate-200 bg-white text-slate-700 shadow-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
      } ${className}`}
      role="group"
      aria-label={t('header.switchLanguageLabel')}
    >
      <Globe className={`ms-1.5 me-0.5 h-3.5 w-3.5 shrink-0 ${isLight ? 'text-white/80' : 'text-slate-400'}`} />
      {SUPPORTED_LANGUAGES.map((opt) => {
        const isAllowed = allowedLanguages.includes(opt.id);
        const active = lang === opt.id;
        const disabled = !isAllowed || isLoadingLocale;
        return (
          <button
            key={opt.id}
            type="button"
            disabled={disabled}
            onClick={() => void setLanguage(opt.id)}
            title={isAllowed ? opt.nativeLabel : t('language.arOnlyNotice')}
            className={`rounded-md px-2 py-1 text-[11px] font-bold transition ${
              active
                ? isLight
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'bg-blue-600 text-white shadow-xs'
                : disabled
                  ? 'cursor-not-allowed opacity-40'
                  : isLight
                    ? 'text-white/85 hover:bg-white/15'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700'
            }`}
          >
            {opt.shortLabel}
          </button>
        );
      })}
    </div>
  );
};

export interface LanguageSettingsPanelProps {
  resolved: ResolvedLanguageResult;
  disabledRoles: UserRole[];
  onSavePersonal: (prefs: LanguagePreferences) => void;
  onResetPersonal: () => void;
  onSaveStoreDefault: (prefs: LanguagePreferences, disabledRoles: UserRole[]) => void;
}

/**
 * Two-level Language & Regional Formats panel for Settings (mirrors Phase 45-A AppearancePanel).
 */
export const LanguageSettingsPanel: React.FC<LanguageSettingsPanelProps> = ({
  resolved,
  disabledRoles,
  onSavePersonal,
  onResetPersonal,
  onSaveStoreDefault,
}) => {
  const { t, lang: activeLang } = useI18n();
  const [activeTab, setActiveTab] = useState<'personal' | 'store'>(
    resolved.canEditStoreDefault && !resolved.canEditPersonalOverride ? 'store' : 'personal'
  );
  const [personalDraft, setPersonalDraft] = useState<LanguagePreferences>(resolved.effective);
  const [storeDraft, setStoreDraft] = useState<LanguagePreferences>(resolved.storeDefault);
  const [rolesDraft, setRolesDraft] = useState<UserRole[]>(disabledRoles);
  const [feedback, setFeedback] = useState<string | null>(null);

  const effectiveLangKey = `${resolved.effective.language}|${resolved.effective.numeralSystem}|${resolved.effective.calendarType}`;
  const storeDefaultLangKey = `${resolved.storeDefault.language}|${resolved.storeDefault.numeralSystem}|${resolved.storeDefault.calendarType}`;
  const disabledRolesKey = disabledRoles.join(',');

  useEffect(() => {
    setPersonalDraft((prev) =>
      prev.language === resolved.effective.language &&
      prev.numeralSystem === resolved.effective.numeralSystem &&
      prev.calendarType === resolved.effective.calendarType
        ? prev
        : resolved.effective
    );
  }, [effectiveLangKey]);

  useEffect(() => {
    setStoreDraft((prev) =>
      prev.language === resolved.storeDefault.language &&
      prev.numeralSystem === resolved.storeDefault.numeralSystem &&
      prev.calendarType === resolved.storeDefault.calendarType
        ? prev
        : resolved.storeDefault
    );
  }, [storeDefaultLangKey]);

  useEffect(() => {
    setRolesDraft((prev) => (prev.join(',') === disabledRolesKey ? prev : disabledRoles));
  }, [disabledRolesKey]);

  const showNotice = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback((prev) => (prev === msg ? null : prev)), 3200);
  };

  const isStoreTab = activeTab === 'store' && resolved.canEditStoreDefault;
  const currentDraft = isStoreTab ? storeDraft : personalDraft;
  const setDraft = (patch: Partial<LanguagePreferences>) => {
    const clean = (prev: LanguagePreferences) =>
      normalizeLanguagePreferences({ ...prev, ...patch }, prev);
    if (isStoreTab) setStoreDraft(clean);
    else setPersonalDraft(clean);
  };

  const isReadonly = isStoreTab
    ? !resolved.canEditStoreDefault
    : !resolved.canEditPersonalOverride;

  const sampleDate = new Date();
  const arOnly = resolved.allowedLanguages.length <= 1;

  const toggleRoleLock = (role: UserRole) => {
    setRolesDraft((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]
    );
  };

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-700 dark:bg-slate-900">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-300">
              <Globe className="h-4 w-4" />
            </span>
            {t('language.title')}
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {t('language.subtitle')}
          </p>
        </div>

        {/* Allowed languages badge */}
        <span
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
            arOnly
              ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/50 dark:bg-amber-950/40 dark:text-amber-300'
              : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/50 dark:bg-emerald-950/40 dark:text-emerald-300'
          }`}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          {arOnly ? t('language.allowedArOnly') : t('language.allowedArEn')}
        </span>
      </div>

      {/* Lock banner */}
      {resolved.lockedReasonKey && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs font-medium text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
          <Lock className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{t(resolved.lockedReasonKey)}</span>
        </div>
      )}

      {/* AR only info banner */}
      {arOnly && !resolved.lockedReasonKey && (
        <div className="flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-800 dark:border-blue-800/60 dark:bg-blue-950/40 dark:text-blue-200">
          <Globe className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{t('language.arOnlyNotice')}</span>
        </div>
      )}

      {/* Level Tabs (Personal / Store Default) */}
      {resolved.canEditStoreDefault && (
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab('personal')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              activeTab === 'personal'
                ? 'bg-white text-blue-700 shadow-xs dark:bg-slate-900 dark:text-blue-300'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
            }`}
          >
            <User className="h-3.5 w-3.5" />
            {t('language.personalTab')}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('store')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              activeTab === 'store'
                ? 'bg-white text-blue-700 shadow-xs dark:bg-slate-900 dark:text-blue-300'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            {t('language.storeTab')}
          </button>
        </div>
      )}

      {/* Controls Grid */}
      <div className="grid gap-4 md:grid-cols-3">
        {/* UI Language */}
        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-800/40">
          <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
            <Globe className="h-3.5 w-3.5 text-blue-600" />
            {t('language.interfaceLanguageLabel')}
          </label>
          <div className="space-y-1.5">
            {([
              { id: 'ar' as AppLanguage, label: t('language.arabicOption') },
              { id: 'en' as AppLanguage, label: t('language.englishOption') },
            ]).map((opt) => {
              const allowed = resolved.allowedLanguages.includes(opt.id);
              const selected = currentDraft.language === opt.id;
              const disabled = isReadonly || !allowed;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => setDraft({ language: opt.id })}
                  className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-xs font-bold transition ${
                    selected
                      ? 'border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-400 dark:bg-blue-950/60 dark:text-blue-200'
                      : disabled
                        ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 opacity-60 dark:border-slate-700 dark:bg-slate-800'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                  }`}
                >
                  <span>{opt.label}</span>
                  {selected && <Check className="h-3.5 w-3.5" />}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {t('language.directionLabel')}:{' '}
            <strong className="text-slate-700 dark:text-slate-200">
              {currentDraft.language === 'en' ? t('language.dirLtr') : t('language.dirRtl')}
            </strong>
          </p>
        </div>

        {/* Numeral System (Independent from language) */}
        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-800/40">
          <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
            <Hash className="h-3.5 w-3.5 text-blue-600" />
            {t('language.numeralSystemLabel')}
          </label>
          <div className="space-y-1.5">
            {([
              { id: 'latn' as NumeralSystem, label: t('language.numeralLatin') },
              { id: 'arab' as NumeralSystem, label: t('language.numeralArabic') },
            ]).map((opt) => {
              const selected = currentDraft.numeralSystem === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={isReadonly}
                  onClick={() => setDraft({ numeralSystem: opt.id })}
                  className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-xs font-bold transition ${
                    selected
                      ? 'border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-400 dark:bg-blue-950/60 dark:text-blue-200'
                      : isReadonly
                        ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 opacity-60 dark:border-slate-700 dark:bg-slate-800'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                  }`}
                >
                  <span>{opt.label}</span>
                  {selected && <Check className="h-3.5 w-3.5" />}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {t('language.numeralSystemDesc')}
          </p>
        </div>

        {/* Calendar Type */}
        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-800/40">
          <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
            <Calendar className="h-3.5 w-3.5 text-blue-600" />
            {t('language.calendarTypeLabel')}
          </label>
          <div className="space-y-1.5">
            {([
              { id: 'gregorian' as CalendarType, label: t('language.calendarGregorian') },
              { id: 'hijri' as CalendarType, label: t('language.calendarHijri') },
            ]).map((opt) => {
              const selected = currentDraft.calendarType === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={isReadonly}
                  onClick={() => setDraft({ calendarType: opt.id })}
                  className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-xs font-bold transition ${
                    selected
                      ? 'border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-400 dark:bg-blue-950/60 dark:text-blue-200'
                      : isReadonly
                        ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 opacity-60 dark:border-slate-700 dark:bg-slate-800'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                  }`}
                >
                  <span>{opt.label}</span>
                  {selected && <Check className="h-3.5 w-3.5" />}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {t('language.scopeNote')}
          </p>
        </div>
      </div>

      {/* Role Locks (Store Default tab only) */}
      {isStoreTab && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-800/40">
          <div className="mb-2">
            <h4 className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
              <Lock className="h-3.5 w-3.5 text-slate-500" />
              {t('language.roleLocksTitle')}
            </h4>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {t('language.roleLocksDesc')}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {LOCKABLE_LANGUAGE_ROLES.map(({ role, labelKey }) => {
              const locked = rolesDraft.includes(role);
              return (
                <button
                  key={role}
                  type="button"
                  onClick={() => toggleRoleLock(role)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                    locked
                      ? 'border-amber-400 bg-amber-50 text-amber-800 dark:border-amber-600 dark:bg-amber-950/50 dark:text-amber-200'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                  }`}
                >
                  <Lock className={`h-3 w-3 ${locked ? 'opacity-100' : 'opacity-40'}`} />
                  {t(labelKey)}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Live Preview */}
      <div
        dir={currentDraft.language === 'en' ? 'ltr' : 'rtl'}
        className="rounded-xl border border-dashed border-blue-200 bg-blue-50/40 p-3 dark:border-blue-800/60 dark:bg-blue-950/20"
      >
        <div className="mb-2 text-[11px] font-bold text-blue-700 dark:text-blue-300">
          {t('language.previewTitle')}
        </div>
        <div className="grid gap-2 text-xs sm:grid-cols-3">
          <div className="rounded-lg bg-white px-3 py-2 shadow-2xs dark:bg-slate-900">
            <span className="block text-[10px] text-slate-500">{t('language.previewAmount')}</span>
            <strong className="tabular-nums text-slate-900 dark:text-white">
              {formatCurrencyByPrefs(12450.75, activeLang === 'en' ? 'EGP' : 'ج.م', currentDraft)}
            </strong>
          </div>
          <div className="rounded-lg bg-white px-3 py-2 shadow-2xs dark:bg-slate-900">
            <span className="block text-[10px] text-slate-500">{t('language.previewCount')}</span>
            <strong className="tabular-nums text-slate-900 dark:text-white">
              {formatNumberByPrefs(348, currentDraft)}
            </strong>
          </div>
          <div className="rounded-lg bg-white px-3 py-2 shadow-2xs dark:bg-slate-900">
            <span className="block text-[10px] text-slate-500">{t('language.previewDate')}</span>
            <strong className="tabular-nums text-slate-900 dark:text-white">
              {formatDateByPrefs(sampleDate, currentDraft)}
            </strong>
          </div>
        </div>
        <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
          {t('language.previewNote')}
        </p>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div>
          {feedback && (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
              <Check className="h-3.5 w-3.5" />
              {feedback}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!isStoreTab && resolved.hasPersonalOverride && resolved.canEditPersonalOverride && (
            <button
              type="button"
              onClick={() => {
                onResetPersonal();
                showNotice(t('language.savedPersonal'));
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {t('language.resetPersonal')}
            </button>
          )}
          {isStoreTab ? (
            <button
              type="button"
              disabled={!resolved.canEditStoreDefault}
              onClick={() => {
                onSaveStoreDefault(storeDraft, rolesDraft);
                showNotice(t('language.savedStoreDefault'));
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {t('language.saveStoreDefault')}
            </button>
          ) : (
            <button
              type="button"
              disabled={!resolved.canEditPersonalOverride}
              onClick={() => {
                onSavePersonal(personalDraft);
                showNotice(t('language.savedPersonal'));
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {t('language.savePersonal')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
