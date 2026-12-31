import React, { useState } from 'react';
import { Eye, EyeOff, Lock, LogOut, ShieldCheck, UserCheck } from 'lucide-react';
import { ROLE_DISPLAY_NAMES } from '../config/navigationConfig';
import { PublicBrandingProjection } from '../types/platform';
import { UserRole } from '../types/store';
import { isInternalEmployeeEmail } from '../utils/employeeSecurity';
import { UnifiedBluePortalLayout } from './UnifiedBluePortalLayout';
import { useI18n } from '../i18n/I18nContext';

interface SessionLockModalProps {
  open: boolean;
  storeName: string;
  storeSubtitle?: string;
  logoUrl?: string;
  publicBranding?: PublicBrandingProjection;
  userFullName: string;
  userUsername?: string;
  userEmail?: string;
  userRole: UserRole;
  isDevPreview: boolean;
  hasPasswordAuth?: boolean;
  onReauthenticate: () => Promise<void>;
  onReauthenticateWithPassword?: (password: string) => Promise<{ ok: boolean; error?: string }>;
  onSignOut: () => Promise<void>;
}

export function SessionLockModal({
  open,
  storeName,
  storeSubtitle,
  logoUrl,
  publicBranding,
  userFullName,
  userUsername,
  userEmail,
  userRole,
  isDevPreview,
  hasPasswordAuth = false,
  onReauthenticate,
  onReauthenticateWithPassword,
  onSignOut,
}: SessionLockModalProps) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const usePasswordOnly =
    !isDevPreview && hasPasswordAuth && Boolean(onReauthenticateWithPassword);

  const visibleIdentity = userUsername
    ? `@${userUsername}`
    : userEmail && !isInternalEmployeeEmail(userEmail)
      ? userEmail
      : '';

  const roleKey = `roles.${userRole}`;
  const translatedRole = t(roleKey);
  const roleLabel = translatedRole === roleKey ? ROLE_DISPLAY_NAMES[userRole] : translatedRole;

  const handleUnlock = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    try {
      if (usePasswordOnly && onReauthenticateWithPassword) {
        const res = await onReauthenticateWithPassword(password);
        if (!res.ok) {
          setErrorMsg(res.error || t('sessionLock.wrongPassword'));
          return;
        }
        setPassword('');
        return;
      }
      await onReauthenticate();
    } catch (err) {
      setErrorMsg(
        err instanceof Error && err.message
          ? err.message
          : t('sessionLock.reauthError')
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <UnifiedBluePortalLayout
      fixedOverlay
      roleAttr="dialog"
      ariaLabel={t('sessionLock.ariaLabel')}
      storeName={publicBranding?.storeName || storeName}
      storeSubtitle={
        publicBranding?.storeSubtitle ||
        storeSubtitle ||
        t('sessionLock.defaultSubtitle')
      }
      logoUrl={
        publicBranding?.logoUrl !== undefined ? publicBranding.logoUrl : logoUrl
      }
      showLogo={publicBranding ? publicBranding.showLogoLogin !== false : true}
      publicBranding={publicBranding}
      topHintLabel={t('sessionLock.topHint')}
    >
      <form onSubmit={(e) => void handleUnlock(e)} className="p-6 sm:p-7 space-y-5 text-xs">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 mx-auto flex items-center justify-center">
            <Lock className="w-5 h-5" />
          </div>
          <h2 className="text-lg font-black text-slate-900">
            {t('sessionLock.title')}
          </h2>
          <p className="text-[11px] text-slate-500 leading-relaxed">
            {usePasswordOnly
              ? t('sessionLock.descPasswordOnly')
              : t('sessionLock.descReauth')}
          </p>
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="font-extrabold text-sm text-slate-900 truncate">
              {userFullName}
            </div>
            <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>{roleLabel}</span>
              {visibleIdentity && (
                <span dir="ltr" className="font-mono truncate">
                  · {visibleIdentity}
                </span>
              )}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
            <UserCheck className="w-5 h-5" />
          </div>
        </div>

        {usePasswordOnly && (
          <div>
            <label
              htmlFor="session-lock-pwd"
              className="block font-bold text-slate-700 mb-1 text-start"
            >
              {t('sessionLock.passwordLabel')}
            </label>
            <div className="relative">
              <input
                id="session-lock-pwd"
                type={showPwd ? 'text' : 'password'}
                dir="ltr"
                autoFocus
                required
                disabled={busy}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                data-testid="session-lock-password-input"
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 pe-10 border border-slate-300 rounded-xl bg-white text-slate-900 text-sm text-left focus:outline-none focus:border-emerald-500"
              />
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                aria-label={showPwd ? t('sessionLock.hidePassword') : t('sessionLock.showPassword')}
                className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-bold text-rose-700 text-start">
            {errorMsg}
          </div>
        )}

        <div className="space-y-2.5 pt-1">
          <button
            type="submit"
            disabled={busy || (usePasswordOnly && !password)}
            data-testid="session-lock-unlock-btn"
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-extrabold shadow-sm transition-colors cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>
              {busy
                ? t('sessionLock.verifying')
                : isDevPreview
                  ? t('sessionLock.continueLocal')
                  : usePasswordOnly
                    ? t('sessionLock.unlockPassword')
                    : t('sessionLock.continueGoogle')}
            </span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void onSignOut()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-700 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>{t('sessionLock.signOut')}</span>
          </button>
        </div>
      </form>
    </UnifiedBluePortalLayout>
  );
}
