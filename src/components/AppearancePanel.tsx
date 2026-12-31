import React, { useMemo, useState } from 'react';
import {
  Check,
  Lock,
  Minus,
  Moon,
  Palette,
  Plus,
  RotateCcw,
  Shield,
  Sun,
  Type,
  User,
  X,
  ZoomIn,
} from 'lucide-react';
import { UserRole } from '../types/store';
import {
  APP_FONT_OPTIONS,
  APP_SCALE_MAX,
  APP_SCALE_MIN,
  APP_SCALE_PRESETS,
  APP_SCALE_STEP,
  AppAppearancePreferences,
  AppDensity,
  AppFontFamily,
  DEFAULT_APPEARANCE,
  DENSITY_OPTIONS,
  FONT_SCALE_MAX,
  FONT_SCALE_MIN,
  FONT_SCALE_PRESETS,
  FONT_SCALE_STEP,
  formatScalePercent,
  getFontCssStack,
  LOCKABLE_APPEARANCE_ROLES,
  normalizeAppearancePreferences,
  stepAppScale,
} from '../utils/appearance';
import { useI18n } from '../i18n';

export interface AppearancePanelProps {
  /** Currently effective appearance applied to the user's screen */
  effectiveAppearance: AppAppearancePreferences;
  /** Store-level default appearance configured by the manager */
  storeDefaultAppearance: AppAppearancePreferences;
  /** Whether the user has personal overrides stored on users/{uid} */
  hasPersonalOverride: boolean;
  /** Dark mode state & handler */
  darkMode: boolean;
  onToggleDarkMode: () => void;
  /** Whether the user can edit store defaults (admin / owner & appearance group unlocked) */
  canEditStoreDefault: boolean;
  /** Whether the user can edit personal overrides (not locked by owner or manager role rule) */
  canEditPersonalOverride: boolean;
  /** Optional reason explaining why editing is locked */
  lockedReason?: string | null;
  /** Roles that manager has prevented from overriding store default */
  disabledOverrideRoles: UserRole[];
  /** Save personal preference for current user (users/{uid}.uiPreferences + scoped localStorage) */
  onChangePersonalAppearance: (next: AppAppearancePreferences) => void;
  /** Clear personal override so user follows store default again */
  onResetPersonalToStoreDefault: () => void;
  /** Save store default appearance & disabled roles (stores/{tenantId}.settings) */
  onSaveStoreDefaultAppearance?: (
    nextDefault: AppAppearancePreferences,
    disabledRoles: UserRole[]
  ) => void;
  /** Optional preview indicator */
  isPreviewMode?: boolean;
  /** Visual variant: inline inside SettingsView or compact modal */
  variant?: 'inline' | 'modal';
  onClose?: () => void;
}

export const AppearancePanel: React.FC<AppearancePanelProps> = ({
  effectiveAppearance,
  storeDefaultAppearance,
  hasPersonalOverride,
  darkMode,
  onToggleDarkMode,
  canEditStoreDefault,
  canEditPersonalOverride,
  lockedReason,
  disabledOverrideRoles,
  onChangePersonalAppearance,
  onResetPersonalToStoreDefault,
  onSaveStoreDefaultAppearance,
  isPreviewMode = false,
  variant = 'inline',
  onClose,
}) => {
  const { t, formatCurrency, formatNumber } = useI18n();
  const [scopeTab, setScopeTab] = useState<'personal' | 'store'>('personal');
  const [storeDraft, setStoreDraft] = useState<AppAppearancePreferences>(
    normalizeAppearancePreferences(storeDefaultAppearance, DEFAULT_APPEARANCE)
  );
  const [rolesDraft, setRolesDraft] = useState<UserRole[]>(disabledOverrideRoles);

  const storeDefaultAppearanceKey = JSON.stringify(
    normalizeAppearancePreferences(storeDefaultAppearance, DEFAULT_APPEARANCE)
  );
  const disabledOverrideRolesKey = disabledOverrideRoles.join(',');

  // Sync draft if store defaults change externally
  React.useEffect(() => {
    const normalized = normalizeAppearancePreferences(storeDefaultAppearance, DEFAULT_APPEARANCE);
    setStoreDraft((prev) =>
      JSON.stringify(prev) === JSON.stringify(normalized) ? prev : normalized
    );
  }, [storeDefaultAppearanceKey]);

  React.useEffect(() => {
    setRolesDraft((prev) =>
      prev.join(',') === disabledOverrideRolesKey ? prev : disabledOverrideRoles
    );
  }, [disabledOverrideRolesKey]);

  const activeMode: 'personal' | 'store' =
    canEditStoreDefault && scopeTab === 'store' ? 'store' : 'personal';

  const activePrefs = activeMode === 'store' ? storeDraft : effectiveAppearance;
  const isEditable =
    activeMode === 'store' ? canEditStoreDefault : canEditPersonalOverride;

  const updateActive = (patch: Partial<AppAppearancePreferences>) => {
    if (!isEditable) return;
    const next = normalizeAppearancePreferences(
      { ...activePrefs, ...patch, updatedAt: new Date().toISOString() },
      activeMode === 'store' ? DEFAULT_APPEARANCE : storeDefaultAppearance
    );
    if (activeMode === 'store') {
      setStoreDraft(next);
      onSaveStoreDefaultAppearance?.(next, rolesDraft);
    } else {
      onChangePersonalAppearance(next);
    }
  };

  const handleToggleRoleLock = (role: UserRole) => {
    if (!canEditStoreDefault) return;
    const nextRoles = rolesDraft.includes(role)
      ? rolesDraft.filter((r) => r !== role)
      : [...rolesDraft, role];
    setRolesDraft(nextRoles);
    onSaveStoreDefaultAppearance?.(storeDraft, nextRoles);
  };

  const handleRestoreDefaults = () => {
    if (!isEditable) return;
    if (activeMode === 'store') {
      const def = { ...DEFAULT_APPEARANCE, updatedAt: new Date().toISOString() };
      setStoreDraft(def);
      setRolesDraft([]);
      onSaveStoreDefaultAppearance?.(def, []);
    } else {
      onResetPersonalToStoreDefault();
    }
  };

  const previewFontCss = useMemo(
    () => getFontCssStack(activePrefs.fontFamily),
    [activePrefs.fontFamily]
  );

  return (
    <div
      id="settings-appearance-section"
      data-testid="appearance-panel"
      className={`bg-white dark:bg-slate-900 rounded-2xl border border-blue-100 dark:border-slate-700 ${
        variant === 'modal' ? 'p-4 sm:p-5 space-y-4' : 'p-5 space-y-5'
      } text-xs`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-300 flex items-center justify-center shrink-0">
            <Palette className="w-4 h-4" />
          </span>
          <div>
            <h2 className="text-sm font-black text-slate-900 dark:text-slate-100">
              {t('appearance.title')}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {t('appearance.subtitle')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isEditable && (
            <button
              type="button"
              onClick={handleRestoreDefaults}
              data-testid="appearance-reset-btn"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-[11px] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>
                {activeMode === 'store' ? t('common.reset') : t('appearance.resetPersonal')}
              </span>
            </button>
          )}
          {variant === 'modal' && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label={t('common.close')}
              className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Preview mode warning */}
      {isPreviewMode && (
        <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-indigo-800 dark:text-indigo-200 font-bold text-[11px]">
          {t('appearance.previewModeBanner')}
        </div>
      )}

      {/* Lock banner if owner locked appearance group or manager locked this role */}
      {lockedReason && (
        <div
          data-testid="appearance-locked-banner"
          className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 font-bold flex items-center gap-2 text-[11px]"
        >
          <Lock className="w-4 h-4 shrink-0" />
          <span>{lockedReason}</span>
        </div>
      )}

      {/* Two-level scope switcher (shown only to managers who can configure store default) */}
      {canEditStoreDefault && (
        <div className="flex flex-wrap items-center gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
          <button
            type="button"
            onClick={() => setScopeTab('personal')}
            data-testid="appearance-tab-personal"
            className={`flex-1 min-w-[140px] py-2 px-3 rounded-lg font-extrabold text-[11px] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              activeMode === 'personal'
                ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-300 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>{t('appearance.personalTab')}</span>
            {hasPersonalOverride && (
              <span className="px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 text-[9px]">
                {t('common.active')}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setScopeTab('store')}
            data-testid="appearance-tab-store"
            className={`flex-1 min-w-[140px] py-2 px-3 rounded-lg font-extrabold text-[11px] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              activeMode === 'store'
                ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>{t('appearance.storeTab')}</span>
          </button>
        </div>
      )}

      {/* 1. Font Family */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 font-extrabold text-slate-800 dark:text-slate-100">
          <Type className="w-3.5 h-3.5 text-blue-600" />
          <span>{t('appearance.fontFamilyLabel')}</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {APP_FONT_OPTIONS.map((opt) => {
            const selected = activePrefs.fontFamily === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={!isEditable}
                data-testid={`appearance-font-${opt.id.replace(/\s+/g, '-')}`}
                onClick={() => updateActive({ fontFamily: opt.id as AppFontFamily })}
                className={`p-3 rounded-xl border text-start transition-all ${
                  selected
                    ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/40 ring-1 ring-blue-500/30'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/60 hover:border-blue-300'
                } ${!isEditable ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-slate-900 dark:text-slate-100 text-[11px]">
                    {opt.label}
                  </span>
                  {selected && (
                    <span className="w-4 h-4 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
                      <Check className="w-2.5 h-2.5" />
                    </span>
                  )}
                </div>
                <div
                  className="text-xs text-slate-600 dark:text-slate-300 mt-1 truncate"
                  style={{ fontFamily: opt.cssFamily }}
                >
                  {opt.sample}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Font Scale + 3. Full App Scale */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Font Scale */}
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-extrabold text-slate-800 dark:text-slate-100">
              {t('appearance.fontScaleLabel')}
            </span>
            <span
              data-testid="appearance-font-scale-value"
              className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-extrabold text-blue-700 dark:text-blue-300 tabular-nums"
            >
              {formatScalePercent(activePrefs.fontScale)}
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {FONT_SCALE_PRESETS.map((preset) => {
              const active = Math.abs(activePrefs.fontScale - preset.value) < 0.02;
              return (
                <button
                  key={preset.id}
                  type="button"
                  disabled={!isEditable}
                  onClick={() => updateActive({ fontScale: preset.value })}
                  className={`py-1.5 px-1 rounded-lg border text-[10px] font-bold transition-colors ${
                    active
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-blue-300'
                  } ${!isEditable ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold text-slate-500 tabular-nums">80%</span>
            <input
              type="range"
              min={FONT_SCALE_MIN}
              max={FONT_SCALE_MAX}
              step={FONT_SCALE_STEP}
              disabled={!isEditable}
              value={activePrefs.fontScale}
              aria-label={t('appearance.fontScaleLabel')}
              data-testid="appearance-font-scale-slider"
              onChange={(e) => updateActive({ fontScale: Number(e.target.value) })}
              className="flex-1 accent-blue-600 cursor-pointer disabled:opacity-50"
            />
            <span className="text-[10px] font-bold text-slate-500 tabular-nums">140%</span>
          </div>
        </div>

        {/* Full App Scale (Zoom) */}
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-extrabold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5">
              <ZoomIn className="w-3.5 h-3.5 text-blue-600" />
              <span>{t('appearance.appScaleLabel')}</span>
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={!isEditable || activePrefs.appScale <= APP_SCALE_MIN}
                aria-label={t('appearance.scaleDownAppAria')}
                data-testid="appearance-zoom-out"
                onClick={() =>
                  updateActive({ appScale: stepAppScale(activePrefs.appScale, -APP_SCALE_STEP) })
                }
                className="w-7 h-7 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-blue-50 text-slate-700 dark:text-slate-200 flex items-center justify-center disabled:opacity-40 cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span
                data-testid="appearance-app-scale-value"
                className="min-w-[46px] text-center px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-extrabold text-blue-700 dark:text-blue-300 tabular-nums"
              >
                {formatScalePercent(activePrefs.appScale)}
              </span>
              <button
                type="button"
                disabled={!isEditable || activePrefs.appScale >= APP_SCALE_MAX}
                aria-label={t('appearance.scaleUpAppAria')}
                data-testid="appearance-zoom-in"
                onClick={() =>
                  updateActive({ appScale: stepAppScale(activePrefs.appScale, APP_SCALE_STEP) })
                }
                className="w-7 h-7 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-blue-50 text-slate-700 dark:text-slate-200 flex items-center justify-center disabled:opacity-40 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {APP_SCALE_PRESETS.map((val) => {
              const active = Math.abs(activePrefs.appScale - val) < 0.02;
              return (
                <button
                  key={val}
                  type="button"
                  disabled={!isEditable}
                  onClick={() => updateActive({ appScale: val })}
                  className={`flex-1 min-w-[44px] py-1 px-1 rounded-lg border text-[10px] font-bold tabular-nums transition-colors ${
                    active
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-blue-300'
                  } ${!isEditable ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                >
                  {formatScalePercent(val)}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold text-slate-500 tabular-nums">80%</span>
            <input
              type="range"
              min={APP_SCALE_MIN}
              max={APP_SCALE_MAX}
              step={APP_SCALE_STEP}
              disabled={!isEditable}
              value={activePrefs.appScale}
              aria-label={t('appearance.appScaleLabel')}
              data-testid="appearance-app-scale-slider"
              onChange={(e) => updateActive({ appScale: Number(e.target.value) })}
              className="flex-1 accent-blue-600 cursor-pointer disabled:opacity-50"
            />
            <span className="text-[10px] font-bold text-slate-500 tabular-nums">150%</span>
          </div>
        </div>
      </div>

      {/* 4. Density + Dark Mode */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="md:col-span-2 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
          <div className="font-extrabold text-slate-800 dark:text-slate-100">{t('appearance.densityLabel')}</div>
          <div className="grid grid-cols-3 gap-2">
            {DENSITY_OPTIONS.map((opt) => {
              const active = activePrefs.density === opt.id;
              const dLabel =
                opt.id === 'compact'
                  ? t('appearance.densityCompact')
                  : opt.id === 'comfortable'
                    ? t('appearance.densityComfortable')
                    : t('appearance.densityNormal');
              const dDesc =
                opt.id === 'compact'
                  ? t('appearance.densityCompactDesc')
                  : opt.id === 'comfortable'
                    ? t('appearance.densityComfortableDesc')
                    : t('appearance.densityNormalDesc');
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={!isEditable}
                  data-testid={`appearance-density-${opt.id}`}
                  onClick={() => updateActive({ density: opt.id as AppDensity })}
                  className={`p-2 rounded-xl border text-center transition-colors ${
                    active
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-blue-300'
                  } ${!isEditable ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                >
                  <div className="font-extrabold text-[11px]">{dLabel}</div>
                  <div
                    className={`text-[9px] mt-0.5 ${
                      active ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {dDesc}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-col justify-between gap-2">
          <div className="font-extrabold text-slate-800 dark:text-slate-100">{t('appearance.themeModeLabel')}</div>
          <button
            type="button"
            onClick={onToggleDarkMode}
            data-testid="appearance-dark-toggle"
            className={`w-full py-2.5 px-3 rounded-xl border font-extrabold text-[11px] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              darkMode
                ? 'bg-slate-900 border-slate-700 text-amber-300'
                : 'bg-white border-slate-200 text-slate-800 hover:bg-blue-50'
            }`}
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            <span>{darkMode ? t('appearance.darkMode') : t('appearance.lightMode')}</span>
          </button>
        </div>
      </div>

      {/* Store Manager Role Lock Controls (only in Store Default tab) */}
      {canEditStoreDefault && activeMode === 'store' && (
        <div className="p-3.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800 space-y-2">
          <div className="font-extrabold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5" />
            <span>{t('appearance.roleLocksTitle')}</span>
          </div>
          <p className="text-[10px] text-emerald-800/90 dark:text-emerald-300">
            {t('appearance.roleLocksDesc')}
          </p>
          <div className="flex flex-wrap gap-2">
            {LOCKABLE_APPEARANCE_ROLES.map(({ role }) => {
              const locked = rolesDraft.includes(role);
              return (
                <button
                  key={role}
                  type="button"
                  data-testid={`appearance-lock-role-${role}`}
                  onClick={() => handleToggleRoleLock(role)}
                  className={`px-3 py-1.5 rounded-xl border font-bold text-[11px] inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    locked
                      ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                      : 'bg-white dark:bg-slate-900 border-emerald-200 dark:border-emerald-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Lock className="w-3 h-3" />
                  <span>{t(`roles.${role}`)}</span>
                  <span className="text-[9px]">{locked ? `(${t('common.locked')})` : `(${t('common.unlocked')})`}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Live Inline Preview */}
      <div className="p-3.5 rounded-xl border border-dashed border-blue-200 dark:border-slate-600 bg-[#F4F8FF]/60 dark:bg-slate-800/40 space-y-2">
        <div className="flex items-center justify-between text-[10px] font-bold text-slate-500">
          <span>{t('appearance.previewTitle')}</span>
          <span className="tabular-nums">
            {activePrefs.fontFamily === 'system' ? t('appearance.systemFont') : activePrefs.fontFamily} ·{' '}
            {formatScalePercent(activePrefs.fontScale)} ·{' '}
            {formatScalePercent(activePrefs.appScale)}
          </span>
        </div>
        <div
          className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-3 flex flex-wrap items-center justify-between gap-3"
          style={{ fontFamily: previewFontCss }}
        >
          <div className="min-w-0">
            <div className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
              {t('appearance.previewSample')}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {formatNumber(45)} · {formatCurrency(120, t('common.currencyEgp'))}
            </div>
          </div>
          <span className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold whitespace-nowrap">
            {t('common.save')}
          </span>
        </div>
        <p className="text-[10px] text-slate-500 dark:text-slate-400">
          {t('language.previewNote')}
        </p>
      </div>
    </div>
  );
};
