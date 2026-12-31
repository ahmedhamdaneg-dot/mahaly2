import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Database,
  Eye,
  EyeOff,
  HardDriveUpload,
  Loader2,
  Lock,
  LogOut,
  Mail,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
  Wrench,
} from 'lucide-react';
import { PublicBrandingProjection } from '../types/platform';
import { CloudUser, StoreSettings, UserInvite } from '../types/store';
import {
  clearKnownDeviceProfile,
  clearLoginLockoutState,
  DEFAULT_LOCKOUT_MINUTES,
  DEFAULT_LOGIN_CARD_SUBTITLE,
  DEFAULT_LOGIN_CARD_TITLE,
  DEFAULT_MAX_LOGIN_ATTEMPTS,
  formatCountdownMMSS,
  getLockoutRemainingSeconds,
  KnownDeviceProfile,
  loadKnownDeviceProfile,
  loadKnownDeviceProfiles,
  loadLoginLockoutState,
  LoginLockoutState,
  recordLoginFailure,
  saveKnownDeviceProfile,
  saveLoginLockoutState,
  UNIFORM_LOGIN_ERROR,
} from '../utils/loginAndSectors';
import {
  clearRememberMeMeta,
  DEFAULT_REMEMBER_ME_DAYS,
  EMPLOYEE_LOGIN_ERROR,
  getEffectiveRememberMeDays,
  isInternalEmployeeEmail,
  isRememberMeDisabledForUserOrRole,
  loadRememberMeMeta,
  loadSavedShopCode,
  normalizeShopCode,
  saveRememberMeMeta,
  saveShopCode,
  getShopCodeFromUrl,
} from '../utils/employeeSecurity';
import {
  resolveLoginIdentifier,
  resolvePasswordResetEmail,
} from '../utils/phase30Helpers';
import {
  OWNER_LOCKOUT_MINUTES,
  OWNER_MAX_FAILED_ATTEMPTS,
} from '../config/ownerConfig';
import { UnifiedBluePortalLayout } from './UnifiedBluePortalLayout';
import { useI18n } from '../i18n';
import { formatGoogleAuthError } from '../utils/errorMessages';

interface LoginScreenProps {
  settings: StoreSettings;
  publicBranding?: PublicBrandingProjection;
  mode: 'login' | 'loading' | 'pending' | 'setup' | 'error';
  cloudUser?: CloudUser | null;
  firebaseEmail?: string | null;
  cloudUsers?: CloudUser[];
  userInvites?: UserInvite[];
  hasLocalBackup?: boolean;
  connectionErrorMessage?: string | null;
  darkMode?: boolean;
  onToggleDarkMode?: () => void;
  onRetryAuth?: () => void;
  onEmailLogin?: (
    email: string,
    password: string,
    options?: {
      rememberMe?: boolean;
      shopCode?: string;
      username?: string;
    }
  ) => Promise<{
    ok: boolean;
    errorCode?: string;
    customError?: string;
    userProfile?: {
      uid?: string;
      email: string;
      displayName?: string;
      username?: string;
      photoUrl?: string;
    };
  }>;
  maxRememberMeDays?: number;
  maxFailedAttempts?: number;
  lockoutMinutes?: number;
  onResetPassword?: (email: string) => Promise<{ ok: boolean; errorCode?: string }>;
  onGoogleLogin: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onInitializeSeed?: () => Promise<void>;
  onInitializeEmpty?: () => Promise<void>;
  onMigrateLocal?: () => Promise<void>;
  onOpenLegalPage?: (page: 'privacy' | 'terms') => void;
  onOwnerLoginSecurityEvent?: (event: {
    lockedOut: boolean;
    failedAttempts: number;
  }) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  settings,
  publicBranding,
  mode,
  cloudUser,
  firebaseEmail,
  cloudUsers = [],
  userInvites = [],
  hasLocalBackup = false,
  connectionErrorMessage,
  darkMode = false,
  onToggleDarkMode,
  onRetryAuth,
  onEmailLogin,
  maxRememberMeDays,
  maxFailedAttempts,
  lockoutMinutes,
  onResetPassword,
  onGoogleLogin,
  onSignOut,
  onInitializeSeed,
  onInitializeEmpty,
  onMigrateLocal,
  onOpenLegalPage,
  onOwnerLoginSecurityEvent,
}) => {
  const { t } = useI18n();
  // Known device profile & shop code (NEVER stores passwords)
  const [knownProfiles, setKnownProfiles] = useState<KnownDeviceProfile[]>(() =>
    loadKnownDeviceProfiles()
  );
  const [knownProfile, setKnownProfile] = useState<KnownDeviceProfile | null>(() =>
    loadKnownDeviceProfile() || loadKnownDeviceProfiles()[0] || null
  );
  const [savedRememberMeta, setSavedRememberMeta] = useState(() => loadRememberMeMeta());
  const [detectedShopCode] = useState<string>(() => loadSavedShopCode());
  const [forceEmailMode, setForceEmailMode] = useState(false);

  const isUsernameMode = Boolean(knownProfile && !forceEmailMode);
  const [rememberMe, setRememberMe] = useState<boolean>(() => {
    const meta = loadRememberMeMeta();
    return meta ? meta.enabled : true;
  });

  const rememberMeDisabledByRole = useMemo(() => {
    const knownRole = savedRememberMeta?.role;
    if (!knownRole) return false;
    return isRememberMeDisabledForUserOrRole(
      { role: knownRole },
      settings
    );
  }, [savedRememberMeta?.role, settings]);

  const effectiveRememberDays = useMemo(
    () => getEffectiveRememberMeDays(settings.rememberMeDays || DEFAULT_REMEMBER_ME_DAYS, maxRememberMeDays),
    [settings.rememberMeDays, maxRememberMeDays]
  );

  // Primary username/email + password form state
  const [emailInput, setEmailInput] = useState(
    () => (knownProfile?.email || savedRememberMeta?.username || '')
  );
  const [usernameInput, setUsernameInput] = useState(
    () =>
      knownProfile?.displayName ||
      knownProfile?.username ||
      savedRememberMeta?.displayName ||
      savedRememberMeta?.username ||
      ''
  );
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [primaryBusy, setPrimaryBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorHint, setErrorHint] = useState<string | null>(null);

  // Password reset inline panel
  const [resetOpen, setResetOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetFeedback, setResetFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Failed-attempts lockout state (5 attempts -> countdown timer)
  const [lockoutState, setLockoutState] = useState<LoginLockoutState>(() =>
    loadLoginLockoutState()
  );
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [passwordPromptHint, setPasswordPromptHint] = useState(false);

  const firstInputRef = useRef<HTMLInputElement | null>(null);
  const passwordInputRef = useRef<HTMLInputElement | null>(null);

  const lockoutRemainingSec = useMemo(
    () => getLockoutRemainingSeconds(lockoutState, nowMs),
    [lockoutState, nowMs]
  );
  const isLockedOut = lockoutRemainingSec > 0;

  useEffect(() => {
    if (!lockoutState.lockedUntilMs) return;
    const tick = () => {
      const current = Date.now();
      setNowMs(current);
      if (lockoutState.lockedUntilMs && current >= lockoutState.lockedUntilMs) {
        const cleared = clearLoginLockoutState();
        setLockoutState(cleared);
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [lockoutState.lockedUntilMs]);

  useEffect(() => {
    if (mode !== 'login') return;
    if (isUsernameMode && passwordInputRef.current) {
      passwordInputRef.current.focus();
    } else if (firstInputRef.current) {
      firstInputRef.current.focus();
    }
  }, [mode, isUsernameMode, forceEmailMode]);

  // Autofill username & password securely from the browser's encrypted Password Manager
  // when "Remember me" is enabled (NEVER reads plaintext passwords from localStorage).
  useEffect(() => {
    if (mode !== 'login' || !rememberMe || rememberMeDisabledByRole) return;
    if (typeof window === 'undefined') return;
    const nav = navigator as Navigator & {
      credentials?: {
        get?: (opts: unknown) => Promise<{ id?: string; password?: string } | null>;
      };
    };
    if (!nav.credentials?.get || !('PasswordCredential' in window)) return;
    let cancelled = false;
    void nav.credentials
      .get({ password: true, mediation: 'optional' })
      .then((cred) => {
        if (cancelled || !cred?.id || !cred?.password) return;
        setUsernameInput((curr) => curr || cred.id || '');
        setEmailInput((curr) => curr || cred.id || '');
        setPasswordInput((curr) => curr || cred.password || '');
      })
      .catch(() => {
        // Ignore browser credential prompt cancellations or iframe restrictions
      });
    return () => {
      cancelled = true;
    };
  }, [mode, rememberMe, rememberMeDisabledByRole]);

  const displayStoreName = publicBranding?.storeName || settings.storeName;
  const displaySubtitle = publicBranding?.storeSubtitle || settings.storeSubtitle;
  const displayLogo =
    publicBranding?.logoUrl !== undefined ? publicBranding.logoUrl : settings.logoUrl;
  const showLoginLogo = publicBranding ? publicBranding.showLogoLogin !== false : true;
  const loginCardTitle =
    publicBranding?.loginCardTitle?.trim() || DEFAULT_LOGIN_CARD_TITLE;
  const loginCardSubtitle =
    publicBranding?.loginCardSubtitle?.trim() || DEFAULT_LOGIN_CARD_SUBTITLE;

  const handleCapsLockEvent = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (typeof e.getModifierState === 'function') {
      setCapsLockOn(e.getModifierState('CapsLock'));
    }
  };

  const resolveConfiguredMaxAttempts = (isOwnerAttempt: boolean): number => {
    const raw = maxFailedAttempts ?? publicBranding?.maxLoginFailedAttempts;
    if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 1) {
      return Math.max(1, Math.min(20, Math.round(raw)));
    }
    return isOwnerAttempt ? OWNER_MAX_FAILED_ATTEMPTS : DEFAULT_MAX_LOGIN_ATTEMPTS;
  };

  const resolveConfiguredLockoutMinutes = (isOwnerAttempt: boolean): number => {
    const raw = lockoutMinutes ?? publicBranding?.loginLockoutMinutes;
    if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) {
      return Math.max(0, Math.min(120, Math.round(raw)));
    }
    return isOwnerAttempt ? OWNER_LOCKOUT_MINUTES : DEFAULT_LOCKOUT_MINUTES;
  };

  const configuredMaxAttemptsDisplay = resolveConfiguredMaxAttempts(true);

  const registerFailure = (isOwnerAttempt = false) => {
    const maxAttempts = resolveConfiguredMaxAttempts(isOwnerAttempt);
    const lockoutMins = resolveConfiguredLockoutMinutes(isOwnerAttempt);
    const next = recordLoginFailure(
      lockoutState,
      Date.now(),
      maxAttempts,
      lockoutMins
    );
    saveLoginLockoutState(next);
    setLockoutState(next);
    setNowMs(Date.now());
    if (isOwnerAttempt && onOwnerLoginSecurityEvent) {
      onOwnerLoginSecurityEvent({
        lockedOut: Boolean(next.lockedUntilMs && next.lockedUntilMs > Date.now()),
        failedAttempts: next.failedAttempts,
      });
    }
  };

  const handlePrimarySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLockedOut || primaryBusy || !onEmailLogin) return;
    setError(null);
    setErrorHint(null);
    setResetFeedback(null);

    const password = passwordInput;
    const rawIdentifier = isUsernameMode
      ? usernameInput.trim()
      : emailInput.trim();
    const urlShopCode = getShopCodeFromUrl();
    const savedDeviceShopCode = normalizeShopCode(
      detectedShopCode || savedRememberMeta?.shopCode || ''
    );

    const resolution = resolveLoginIdentifier({
      rawIdentifier,
      urlShopCode,
      savedDeviceShopCode,
      knownProfile,
      knownProfiles,
      cloudUsers,
      userInvites,
    });

    const isEmployeeUsernameLogin = resolution.isEmployeeUsernameLogin;
    const resolvedEmail = resolution.resolvedEmail;
    const cleanShopCode = resolution.resolvedTenantId;

    const uniformErrorText = isEmployeeUsernameLogin
      ? EMPLOYEE_LOGIN_ERROR
      : UNIFORM_LOGIN_ERROR;

    if (!resolution.ok && resolution.error) {
      setError(resolution.error);
      return;
    }

    const isOwnerAttempt = Boolean(resolution.isOwnerAlias);

    if (!password || !resolvedEmail || !resolvedEmail.includes('@')) {
      registerFailure(isOwnerAttempt);
      setError(uniformErrorText);
      return;
    }

    const allowRemember = rememberMe && !rememberMeDisabledByRole;
    if (cleanShopCode) {
      saveShopCode(cleanShopCode);
    }

    setPrimaryBusy(true);
    try {
      const result = await onEmailLogin(resolvedEmail, password, {
        rememberMe: allowRemember,
        shopCode: cleanShopCode || undefined,
        username: isEmployeeUsernameLogin ? rawIdentifier.toLowerCase() : undefined,
      });
      if (!result.ok) {
        if (result.errorCode === 'auth/too-many-requests') {
          const maxAtt = resolveConfiguredMaxAttempts(isOwnerAttempt);
          const lockMin = resolveConfiguredLockoutMinutes(isOwnerAttempt);
          if (lockMin > 0) {
            let locked = lockoutState;
            while (locked.failedAttempts < maxAtt) {
              locked = recordLoginFailure(locked, Date.now(), maxAtt, lockMin);
            }
            saveLoginLockoutState(locked);
            setLockoutState(locked);
            setNowMs(Date.now());
            if (isOwnerAttempt && onOwnerLoginSecurityEvent) {
              onOwnerLoginSecurityEvent({
                lockedOut: true,
                failedAttempts: locked.failedAttempts,
              });
            }
          }
        } else if (result.errorCode === 'auth/operation-not-allowed') {
          setError(t('auth.errEmailPassDisabled'));
          return;
        } else if (result.errorCode === 'auth/user-disabled') {
          setError(t('auth.errUserDisabled'));
          return;
        } else if (result.errorCode === 'auth/network-request-failed') {
          setError(t('auth.errAuthNetwork'));
          return;
        } else if (result.errorCode === 'auth/invalid-email') {
          setError(t('auth.errInvalidEmail'));
          return;
        } else if (
          result.errorCode === 'auth/unauthorized-domain' ||
          result.errorCode === 'auth/configuration-not-found'
        ) {
          setError(
            formatGoogleAuthError(
              { code: result.errorCode },
              t('auth.errAuthConfig')
            )
          );
          return;
        } else if (result.errorCode === 'auth/invalid-api-key') {
          setError(t('auth.errInvalidApiKey'));
          return;
        } else if (!result.customError) {
          registerFailure(isOwnerAttempt);
        }
        // Uniform error message — never reveal whether username or password was wrong
        setError(result.customError || uniformErrorText);
        if (!result.customError && result.errorCode !== 'auth/too-many-requests') {
          setErrorHint(t('auth.errInvalidLoginHint'));
        }
        return;
      }

      // Clear lockout & password from memory; save ONLY non-sensitive device profile
      const cleared = clearLoginLockoutState();
      setLockoutState(cleared);
      setPasswordInput('');

      const prof = result.userProfile;
      const isAsciiLoginToken = /^[a-z0-9._-]+$/.test(rawIdentifier.trim().toLowerCase());
      if (allowRemember) {
        const saved = saveKnownDeviceProfile({
          email: prof?.email || resolvedEmail,
          displayName: prof?.displayName || knownProfile?.displayName,
          username:
            prof?.username ||
            (isEmployeeUsernameLogin && isAsciiLoginToken
              ? rawIdentifier
              : knownProfile?.username),
          uid: prof?.uid || knownProfile?.uid,
          photoUrl: prof?.photoUrl || knownProfile?.photoUrl,
          deviceId: knownProfile?.deviceId || 'known-device',
          savedAt: new Date().toISOString(),
        });
        if (saved) {
          setKnownProfile(saved);
          setKnownProfiles(loadKnownDeviceProfiles());
          setUsernameInput(saved.displayName || saved.username);
          setForceEmailMode(false);
        }
        const meta = saveRememberMeMeta(
          {
            enabled: true,
            shopCode: cleanShopCode || 'main_store',
            username:
              prof?.username ||
              (isEmployeeUsernameLogin && isAsciiLoginToken
                ? rawIdentifier
                : knownProfile?.username || ''),
            displayName: prof?.displayName || knownProfile?.displayName,
            uid: prof?.uid || knownProfile?.uid,
          },
          effectiveRememberDays
        );
        setSavedRememberMeta(meta);

        // Save username & password securely inside the browser's OS-encrypted Password Manager
        // (NEVER stores plaintext passwords in localStorage or cookies).
        try {
          const win = window as unknown as {
            PasswordCredential?: new (data: {
              id: string;
              password: string;
              name?: string;
            }) => Credential;
          };
          if (win.PasswordCredential && navigator.credentials?.store) {
            const cred = new win.PasswordCredential({
              id: rawIdentifier || resolvedEmail,
              password,
              name: prof?.displayName || rawIdentifier || resolvedEmail,
            });
            await navigator.credentials.store(cred);
          }
        } catch {
          // Ignore browsers or iframe contexts that block PasswordCredential storage
        }
      } else {
        clearRememberMeMeta();
        clearKnownDeviceProfile();
        setKnownProfile(null);
        setKnownProfiles([]);
        setSavedRememberMeta(null);
        try {
          await navigator.credentials?.preventSilentAccess?.();
        } catch {
          // Ignore unsupported environments
        }
      }
    } catch {
      registerFailure(isOwnerAttempt);
      setError(uniformErrorText);
    } finally {
      setPrimaryBusy(false);
    }
  };

  const handlePasswordResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onResetPassword || resetBusy) return;
    const rawTarget =
      resetEmail.trim() ||
      (isUsernameMode ? knownProfile?.email || '' : emailInput.trim());
    const targetEmail = resolvePasswordResetEmail(rawTarget);
    if (!targetEmail || !targetEmail.includes('@')) {
      setResetFeedback({
        type: 'error',
        message: t('auth.errResetInvalidEmail'),
      });
      return;
    }
    setResetBusy(true);
    setResetFeedback(null);
    try {
      const res = await onResetPassword(targetEmail);
      if (res.ok) {
        const cleared = clearLoginLockoutState();
        setLockoutState(cleared);
        setResetFeedback({
          type: 'success',
          message: t('auth.resetLinkSentTo', { email: targetEmail }),
        });
      } else {
        setResetFeedback({
          type: 'error',
          message:
            res.errorCode === 'auth/network-request-failed'
              ? t('auth.errResetNetwork')
              : t('auth.errResetFailed'),
        });
      }
    } catch {
      setResetFeedback({
        type: 'error',
        message: t('auth.errResetGeneric'),
      });
    } finally {
      setResetBusy(false);
    }
  };

  const handleSwitchToEmailMode = () => {
    setForceEmailMode(true);
    setError(null);
    setErrorHint(null);
    setResetOpen(false);
    setResetFeedback(null);
    setPasswordInput('');
    setEmailInput('');
  };

  const handleForgetDeviceProfile = () => {
    clearKnownDeviceProfile(knownProfile?.email);
    const remaining = loadKnownDeviceProfiles();
    setKnownProfiles(remaining);
    if (remaining.length > 0) {
      setKnownProfile(remaining[0]);
      setUsernameInput(remaining[0].displayName || remaining[0].username);
      setForceEmailMode(false);
    } else {
      clearRememberMeMeta();
      setKnownProfile(null);
      setSavedRememberMeta(null);
      setUsernameInput('');
      setForceEmailMode(true);
    }
    setPasswordInput('');
    setError(null);
    setErrorHint(null);
  };

  const handleGoogle = async () => {
    setGoogleBusy(true);
    setError(null);
    setErrorHint(null);
    try {
      await onGoogleLogin();
      const cleared = clearLoginLockoutState();
      setLockoutState(cleared);
    } catch (err: unknown) {
      setError(
        formatGoogleAuthError(
          err,
          t('auth.errGoogleSignIn')
        )
      );
    } finally {
      setGoogleBusy(false);
    }
  };

  const runSetupAction = async (fn?: () => Promise<void>) => {
    if (!fn) return;
    setGoogleBusy(true);
    setError(null);
    try {
      await fn();
    } catch {
      setError(t('auth.errSetupFailed'));
    } finally {
      setGoogleBusy(false);
    }
  };

  const modeHeader =
    mode === 'loading'
      ? {
          title: t('loading.checkingSession'),
          subtitle: t('loading.subtitle'),
          hint: t('loading.syncing'),
        }
      : mode === 'pending' && cloudUser
        ? {
            title: t('auth.pendingTitle'),
            subtitle: t('auth.pendingMessage'),
            hint: t('auth.pendingTitle'),
          }
        : mode === 'error' || mode === 'pending'
          ? {
              title: t('auth.cloudStatusTitle'),
              subtitle: t('errors.networkError'),
              hint: t('auth.cloudStatusHint'),
            }
          : mode === 'setup'
            ? {
                title: t('auth.firstTimeSetupTitle'),
                subtitle: t('auth.firstTimeSetupSubtitle'),
                hint: t('auth.firstTimeSetupTitle'),
              }
            : {
                title: loginCardTitle,
                subtitle: loginCardSubtitle,
                hint: t('auth.ownerPortalBadge'),
              };

  const anyBusy = primaryBusy || googleBusy;

  return (
    <UnifiedBluePortalLayout
      storeName={displayStoreName}
      storeSubtitle={displaySubtitle}
      logoUrl={displayLogo}
      showLogo={showLoginLogo}
      publicBranding={publicBranding}
      topHintLabel={modeHeader.hint}
      darkMode={darkMode}
      onToggleDarkMode={onToggleDarkMode}
    >
      <div className="px-6 pt-5 pb-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-100 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100 truncate">
            {modeHeader.title}
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
            {modeHeader.subtitle}
          </p>
        </div>
      </div>

      <div className="p-5 sm:p-6 space-y-4 text-xs">
        {publicBranding?.maintenanceEnabled && (
          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200">
            <Wrench className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-extrabold">{t('auth.maintenanceTitle')}</div>
              <div className="text-[11px] mt-0.5 leading-relaxed">
                {publicBranding.maintenanceMessage || t('auth.maintenanceDefault')}
              </div>
            </div>
          </div>
        )}

        {mode === 'loading' && (
          <div className="py-10 flex flex-col items-center justify-center gap-3 text-slate-600 dark:text-slate-300">
            <Loader2 className="w-8 h-8 text-blue-600 dark:text-blue-400 animate-spin" />
            <p className="font-bold text-sm">{t('loading.title')}</p>
            <p className="text-[11px] text-slate-400">{t('loading.subtitle')}</p>
          </div>
        )}

        {mode === 'login' && (
          <>
            {/* Lockout Banner with Live Countdown */}
            {isLockedOut && (
              <div
                data-testid="login-lockout-banner"
                className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200"
              >
                <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="font-extrabold">
                    {t('auth.lockoutTitle', { count: configuredMaxAttemptsDisplay })}
                  </div>
                  <div className="text-[11px] tabular-nums font-bold">
                    {t('auth.lockoutRetryIn')}{' '}
                    <span dir="ltr" data-testid="login-lockout-countdown">
                      {formatCountdownMMSS(lockoutRemainingSec)}
                    </span>
                  </div>
                  <div className="text-[11px] text-rose-700/90 dark:text-rose-200/90">
                    {t('auth.lockoutHint')}
                  </div>
                </div>
              </div>
            )}

            {/* Uniform Error Message */}
            {error && !isLockedOut && (
              <div
                data-testid="login-error-message"
                role="alert"
                className="bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 px-3.5 py-2.5 rounded-xl font-bold leading-relaxed space-y-1"
              >
                <div>{error}</div>
                {errorHint && (
                  <div className="text-[11px] font-semibold text-rose-700/90 dark:text-rose-200/90 leading-relaxed">
                    {errorHint}
                  </div>
                )}
              </div>
            )}

            {/* Primary Login Form (Email+Password first time, Username+Password returning) */}
            <form
              method="post"
              action="#"
              autoComplete="on"
              onSubmit={(e) => void handlePrimarySubmit(e)}
              className="space-y-3"
              noValidate
            >
              {isUsernameMode ? (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label
                      htmlFor="login-username"
                      className="block font-bold text-slate-700 dark:text-slate-200"
                    >
                      {t('auth.nameOrEmailLabel')}
                    </label>
                  </div>
                  <div className="relative">
                    <input
                      id="login-username"
                      name="username"
                      ref={firstInputRef}
                      type="text"
                      dir="auto"
                      autoComplete="username"
                      required
                      disabled={isLockedOut || anyBusy}
                      value={usernameInput}
                      onChange={(e) => setUsernameInput(e.target.value)}
                      data-testid="login-username-input"
                      placeholder={t('auth.nameOrEmailPlaceholder')}
                      className="w-full px-3.5 py-2.5 pe-10 border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm text-start focus:outline-none focus:border-emerald-500 disabled:opacity-60"
                    />
                    <UserIcon className="w-4 h-4 text-slate-400 absolute end-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              ) : (
                <div>
                  <label
                    htmlFor="login-email"
                    className="block font-bold text-slate-700 dark:text-slate-200 mb-1"
                  >
                    {t('auth.emailLabel')}
                  </label>
                  <div className="relative">
                    <input
                      id="login-email"
                      name="username"
                      ref={firstInputRef}
                      type="text"
                      dir="auto"
                      autoComplete="username"
                      required
                      disabled={isLockedOut || anyBusy}
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      data-testid="login-email-input"
                      placeholder="name@example.com"
                      className="w-full px-3.5 py-2.5 pe-10 border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm text-start focus:outline-none focus:border-emerald-500 disabled:opacity-60"
                    />
                    <Mail className="w-4 h-4 text-slate-400 absolute end-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                  {!knownProfile && (
                    <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      {t('auth.firstTimeEmailHint')}
                    </p>
                  )}
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="login-password"
                    className="block font-bold text-slate-700 dark:text-slate-200"
                  >
                    {t('auth.passwordLabel')}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setResetOpen((prev) => {
                        const next = !prev;
                        if (next) {
                          const candidate = isUsernameMode
                            ? usernameInput.trim().includes('@')
                              ? usernameInput.trim()
                              : knownProfile?.email || ''
                            : emailInput.trim();
                          setResetEmail(candidate);
                        }
                        return next;
                      });
                      setResetFeedback(null);
                    }}
                    data-testid="forgot-password-link"
                    className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    {t('auth.forgotPassword')}
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="login-password"
                    name="password"
                    ref={passwordInputRef}
                    type={showPassword ? 'text' : 'password'}
                    dir="ltr"
                    autoComplete="current-password"
                    required
                    disabled={isLockedOut || anyBusy}
                    value={passwordInput}
                    onChange={(e) => {
                      setPasswordInput(e.target.value);
                      if (passwordPromptHint) setPasswordPromptHint(false);
                    }}
                    onKeyUp={handleCapsLockEvent}
                    onKeyDown={handleCapsLockEvent}
                    onBlur={() => setCapsLockOn(false)}
                    data-testid="login-password-input"
                    placeholder={passwordPromptHint ? t('auth.passwordPlaceholder') : ''}
                    className={`w-full px-3.5 py-2.5 ps-10 border rounded-xl bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm text-left focus:outline-none disabled:opacity-60 transition-colors ${
                      passwordPromptHint && !isLockedOut
                        ? 'border-blue-500 ring-2 ring-blue-500/20'
                        : 'border-slate-200 dark:border-slate-700 focus:border-emerald-500'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                    data-testid="toggle-password-visibility"
                    className="absolute start-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
                {capsLockOn && (
                  <div
                    data-testid="caps-lock-warning"
                    className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-amber-300"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>{t('auth.capsLockWarning')}</span>
                  </div>
                )}
              </div>

              {/* Remember me on this device */}
              <div className="flex items-start justify-between gap-2 pt-0.5">
                <label
                  className={`inline-flex items-center gap-2 text-[11px] font-bold select-none ${
                    rememberMeDisabledByRole
                      ? 'text-slate-400 cursor-not-allowed'
                      : 'text-slate-700 dark:text-slate-300 cursor-pointer'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={rememberMe && !rememberMeDisabledByRole}
                    disabled={rememberMeDisabledByRole || isLockedOut || anyBusy}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    data-testid="remember-me-checkbox"
                    className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>
                    {t('auth.rememberMe')} ({effectiveRememberDays})
                  </span>
                </label>
                {rememberMeDisabledByRole && (
                  <span className="text-[10px] text-amber-600 font-semibold">
                    {t('common.disabled')}
                  </span>
                )}
              </div>

              <button
                type="submit"
                disabled={isLockedOut || anyBusy || !onEmailLogin}
                data-testid="primary-login-submit"
                className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-extrabold text-sm rounded-xl shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                {primaryBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ShieldCheck className="w-4 h-4" />
                )}
                <span>
                  {primaryBusy
                    ? t('auth.signingInBtn')
                    : isLockedOut
                      ? `${t('auth.lockoutTitle')} (${formatCountdownMMSS(lockoutRemainingSec)})`
                      : t('auth.signInBtn')}
                </span>
              </button>
            </form>

            {/* Secondary switch/forget link */}
            {isUsernameMode ? (
              <div className="flex items-center justify-between text-[11px]">
                <button
                  type="button"
                  onClick={handleSwitchToEmailMode}
                  className="font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  {t('auth.notYouSwitchEmail')}
                </button>
                <button
                  type="button"
                  onClick={handleForgetDeviceProfile}
                  className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                >
                  {t('auth.removeFromDevice')}
                </button>
              </div>
            ) : (
              knownProfile && (
                <button
                  type="button"
                  onClick={() => {
                    setForceEmailMode(false);
                    setError(null);
                  }}
                  className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  {t('auth.backToUsernameLogin', {
                    username: knownProfile.displayName || knownProfile.username,
                  })}
                </button>
              )
            )}

            {/* Inline Password Reset Form */}
            {resetOpen && (
              <form
                onSubmit={(e) => void handlePasswordResetSubmit(e)}
                data-testid="password-reset-form"
                className="p-3.5 rounded-xl bg-blue-50/70 dark:bg-slate-800/80 border border-blue-200 dark:border-slate-700 space-y-2.5"
              >
                <div className="font-extrabold text-slate-900 dark:text-slate-100">
                  {t('auth.resetPasswordTitle')}
                </div>
                <input
                  type="email"
                  dir="ltr"
                  autoComplete="off"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="name@example.com"
                  data-testid="reset-email-input"
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-left text-xs focus:outline-none focus:border-blue-500"
                />
                {resetFeedback && (
                  <div
                    className={`flex items-start gap-1.5 text-[11px] font-bold ${
                      resetFeedback.type === 'success'
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {resetFeedback.type === 'success' && (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    )}
                    <span>{resetFeedback.message}</span>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={resetBusy}
                    className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold cursor-pointer"
                  >
                    {resetBusy ? t('common.saving') : t('auth.sendResetLink')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setResetOpen(false)}
                    className="px-3 py-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 font-semibold cursor-pointer"
                  >
                    {t('common.cancel')}
                  </button>
                </div>
              </form>
            )}

            {/* Divider */}
            <div className="relative flex items-center py-0.5">
              <div className="flex-grow border-t border-slate-200 dark:border-slate-700" />
              <span className="shrink-0 mx-3 text-[11px] font-bold text-slate-400">
                {t('auth.orLabel')}
              </span>
              <div className="flex-grow border-t border-slate-200 dark:border-slate-700" />
            </div>

            {/* Secondary Fallback Login Buttons */}
            <div className="space-y-2">
              <button
                type="button"
                disabled={anyBusy}
                onClick={() => void handleGoogle()}
                data-testid="google-login-btn"
                className="w-full py-2.5 px-4 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 disabled:opacity-60 text-slate-800 dark:text-slate-100 font-bold rounded-xl border border-slate-300 dark:border-slate-600 transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                {googleBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin text-slate-600 dark:text-slate-300" />
                ) : (
                  <Cloud className="w-4 h-4 text-slate-500 dark:text-slate-300" />
                )}
                <span>
                  {googleBusy ? t('auth.signingInBtn') : t('auth.signInWithGoogle')}
                </span>
              </button>
            </div>

            {/* Footer Info */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <span>{t('auth.restrictedNotice')}</span>
            </div>
          </>
        )}

        {(mode === 'error' || (mode === 'pending' && !cloudUser)) && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800">
              <ShieldAlert className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-extrabold text-slate-900 dark:text-slate-100 text-sm">
                  {t('auth.cloudErrorTitle')}
                </div>
                <div className="text-[11px] text-amber-800 dark:text-amber-200 mt-1 leading-relaxed">
                  {connectionErrorMessage || t('auth.cloudErrorFallback')}
                </div>
              </div>
            </div>

            {(firebaseEmail || cloudUser?.email) && (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t('auth.signedInAccount')}
                </div>
                <div
                  className="text-[11px] text-slate-800 dark:text-slate-100 font-bold font-mono"
                  dir="ltr"
                >
                  {firebaseEmail || cloudUser?.email}
                </div>
              </div>
            )}

            {error && (
              <div className="bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 px-3.5 py-2.5 rounded-xl font-bold leading-relaxed">
                {error}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              {onRetryAuth && (
                <button
                  type="button"
                  onClick={onRetryAuth}
                  className="flex-1 py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Cloud className="w-4 h-4" />
                  <span>{t('auth.retryNow')}</span>
                </button>
              )}
              <button
                type="button"
                disabled={anyBusy}
                onClick={() => void handleGoogle()}
                className="flex-1 py-2.5 px-4 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 hover:bg-slate-50 disabled:opacity-60 text-slate-800 dark:text-slate-100 font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer"
              >
                <Cloud className="w-4 h-4" />
                <span>{t('auth.switchGoogle')}</span>
              </button>
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="flex-1 py-2.5 px-4 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>{t('auth.signOut')}</span>
              </button>
            </div>
          </div>
        )}

        {mode === 'pending' && cloudUser && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800">
              <ShieldAlert className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <div className="font-extrabold text-slate-900 dark:text-slate-100 text-sm">
                  {cloudUser.role === 'pending'
                    ? t('auth.accountPendingTitle')
                    : t('auth.accountDisabledTitle')}
                </div>
                <div className="text-[11px] text-amber-800 dark:text-amber-200 leading-relaxed">
                  {t('auth.accountPendingDesc')}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <a
                    href="tel:01270502567"
                    dir="ltr"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 text-xs font-extrabold font-mono text-slate-900 dark:text-white hover:bg-amber-100/60"
                  >
                    01270502567
                  </a>
                  <a
                    href="https://wa.me/201270502567"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold"
                  >
                    {t('auth.whatsappSupport')}
                  </a>
                </div>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1">
              <div className="font-bold text-slate-800 dark:text-slate-100">
                {cloudUser.fullName}
              </div>
              <div
                className="text-[11px] text-slate-500 dark:text-slate-400 font-mono"
                dir="ltr"
              >
                {cloudUser.username
                  ? `@${cloudUser.username}`
                  : !isInternalEmployeeEmail(cloudUser.email)
                    ? cloudUser.email
                    : t('auth.employeeAccount')}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              {onRetryAuth && (
                <button
                  type="button"
                  onClick={onRetryAuth}
                  className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Cloud className="w-4 h-4" />
                  <span>{t('auth.recheckActivation')}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="w-full py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>{t('auth.signOutSwitch')}</span>
              </button>
            </div>
          </div>
        )}

        {mode === 'setup' && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-slate-800 dark:text-slate-100 font-bold text-sm">
              <Database className="w-4 h-4 text-blue-600" />
              <span>{t('auth.setupTitle')}</span>
            </div>

            {error && (
              <div className="bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 px-3.5 py-2.5 rounded-xl font-bold">
                {error}
              </div>
            )}

            {cloudUser?.role === 'admin' ? (
              <>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  {t('auth.setupWelcome', { name: cloudUser.fullName })}
                </p>

                <div className="space-y-2.5">
                  {hasLocalBackup && onMigrateLocal && (
                    <button
                      type="button"
                      disabled={anyBusy}
                      onClick={() => void runSetupAction(onMigrateLocal)}
                      className="w-full p-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-start flex items-center gap-3 cursor-pointer shadow-sm"
                    >
                      <HardDriveUpload className="w-5 h-5 shrink-0" />
                      <div>
                        <div className="text-sm font-extrabold">
                          {t('auth.migrateLocalTitle')}
                        </div>
                        <div className="text-[11px] text-emerald-100">
                          {t('auth.migrateLocalDesc')}
                        </div>
                      </div>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={anyBusy}
                    onClick={() => void runSetupAction(onInitializeSeed)}
                    className="w-full p-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold text-start flex items-center gap-3 cursor-pointer shadow-sm"
                  >
                    <Sparkles className="w-5 h-5 shrink-0" />
                    <div>
                      <div className="text-sm font-extrabold">
                        {t('auth.initSeedTitle')}
                      </div>
                      <div className="text-[11px] text-blue-100">
                        {t('auth.initSeedDesc')}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={anyBusy}
                    onClick={() => void runSetupAction(onInitializeEmpty)}
                    className="w-full p-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-60 text-slate-800 dark:text-slate-100 font-bold text-start flex items-center gap-3 cursor-pointer"
                  >
                    <Database className="w-5 h-5 text-slate-600 dark:text-slate-300 shrink-0" />
                    <div>
                      <div className="text-sm font-extrabold">{t('auth.initEmptyTitle')}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {t('auth.initEmptyDesc')}
                      </div>
                    </div>
                  </button>
                </div>
              </>
            ) : (
              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 font-semibold">
                {t('auth.setupAdminRequired')}
              </div>
            )}

            <button
              type="button"
              disabled={anyBusy}
              onClick={() => void onSignOut()}
              className="w-full py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 text-slate-700 dark:text-slate-200 font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>{t('auth.signOut')}</span>
            </button>
          </div>
        )}

        {onOpenLegalPage && (
          <div className="pt-3 mt-1 border-t border-slate-100 dark:border-slate-800 flex items-center justify-center gap-3 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <button
              type="button"
              onClick={() => onOpenLegalPage('privacy')}
              data-testid="login-privacy-link"
              className="hover:text-blue-600 dark:hover:text-blue-400 transition cursor-pointer underline-offset-4 hover:underline"
            >
              {t('auth.privacyPolicy')}
            </button>
            <span className="text-slate-300 dark:text-slate-600">|</span>
            <button
              type="button"
              onClick={() => onOpenLegalPage('terms')}
              data-testid="login-terms-link"
              className="hover:text-blue-600 dark:hover:text-blue-400 transition cursor-pointer underline-offset-4 hover:underline"
            >
              {t('auth.termsOfService')}
            </button>
          </div>
        )}
      </div>
    </UnifiedBluePortalLayout>
  );
};
