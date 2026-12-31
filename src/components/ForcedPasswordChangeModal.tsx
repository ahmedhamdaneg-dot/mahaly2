import React, { useMemo, useState } from 'react';
import { Check, Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react';
import { ProvisionedClientAccount } from '../types/phase25';
import { applyForcedPasswordChange } from '../utils/tenantLifecycle';
import { setOwnFirebasePassword } from '../services/userPasswordService';
import { evaluatePasswordStrength } from '../utils/employeeSecurity';
import { completeOwnForcedPasswordChange } from '../services/employeeAuthService';
import { useI18n } from '../i18n/I18nContext';

interface ForcedPasswordChangeModalProps {
  account?: ProvisionedClientAccount;
  employee?: {
    uid: string;
    fullName: string;
    username?: string;
  };
  onComplete?: (updatedAccount: ProvisionedClientAccount) => Promise<void>;
  onEmployeeComplete?: () => Promise<void>;
  onSignOut: () => void;
}

export const ForcedPasswordChangeModal: React.FC<ForcedPasswordChangeModalProps> = ({
  account,
  employee,
  onComplete,
  onEmployeeComplete,
  onSignOut,
}) => {
  const { t, dir } = useI18n();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const strength = useMemo(() => evaluatePasswordStrength(newPassword, 8), [newPassword]);
  const displayName = account?.fullName || employee?.fullName || t('forcedPassword.defaultName');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!strength.ok) {
      setError(t('forcedPassword.errMinLength'));
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(t('forcedPassword.errMismatch'));
      return;
    }

    setBusy(true);
    try {
      if (account && onComplete) {
        const res = await applyForcedPasswordChange(account, newPassword, confirmPassword);
        if (!res.ok || !res.updatedAccount) {
          setError(res.errorMessage || t('forcedPassword.errChangeFailed'));
          return;
        }
        await setOwnFirebasePassword(account.email, newPassword).catch(() => undefined);
        await onComplete(res.updatedAccount);
        return;
      }

      if (employee && onEmployeeComplete) {
        const res = await completeOwnForcedPasswordChange(newPassword);
        if (!res.ok) {
          setError(res.error || t('forcedPassword.errUpdateFailed'));
          return;
        }
        await onEmployeeComplete();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      dir={dir}
      role="dialog"
      aria-modal="true"
      aria-label={t('forcedPassword.ariaLabel')}
      className="fixed inset-0 z-[120] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-6 shadow-2xl space-y-4"
      >
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-amber-100 dark:bg-amber-950/60 flex items-center justify-center shrink-0">
            <KeyRound className="w-6 h-6 text-amber-600" />
          </div>
          <div>
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              {t('forcedPassword.title')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {t('forcedPassword.subtitlePrefix')} <strong>{displayName}</strong>,{' '}
              {t('forcedPassword.subtitleSuffix')}
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1 text-start">
              {t('forcedPassword.newPasswordLabel')}
            </label>
            <div className="relative">
              <input
                type={showPwd ? 'text' : 'password'}
                dir="ltr"
                required
                autoComplete="new-password"
                placeholder="••••••••"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                data-testid="forced-new-password-input"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2.5 pe-10 text-sm text-left"
              />
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                aria-label={showPwd ? t('forcedPassword.hidePassword') : t('forcedPassword.showPassword')}
                className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-400 cursor-pointer"
              >
                {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {/* Password Strength Meter */}
            <div className="mt-2 space-y-1.5">
              <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div className={`h-full transition-all duration-300 ${strength.barWidthClass}`} />
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className={`font-bold ${strength.colorClass}`}>
                  {t('forcedPassword.strengthLabel')} {strength.label}
                </span>
                <div className="flex items-center gap-2 text-[10px] text-slate-500">
                  <span className={strength.checks.minLength ? 'text-emerald-600 font-bold inline-flex items-center gap-0.5' : ''}>
                    {strength.checks.minLength && <Check className="w-3 h-3" />}8+
                  </span>
                  <span className={strength.checks.hasUpper ? 'text-emerald-600 font-bold inline-flex items-center gap-0.5' : ''}>
                    {strength.checks.hasUpper && <Check className="w-3 h-3" />}A-Z
                  </span>
                  <span className={strength.checks.hasDigit ? 'text-emerald-600 font-bold inline-flex items-center gap-0.5' : ''}>
                    {strength.checks.hasDigit && <Check className="w-3 h-3" />}0-9
                  </span>
                  <span className={strength.checks.hasSymbol ? 'text-emerald-600 font-bold inline-flex items-center gap-0.5' : ''}>
                    {strength.checks.hasSymbol && <Check className="w-3 h-3" />}!@#
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1 text-start">
              {t('forcedPassword.confirmPasswordLabel')}
            </label>
            <input
              type={showPwd ? 'text' : 'password'}
              dir="ltr"
              required
              autoComplete="new-password"
              placeholder="••••••••"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              data-testid="forced-confirm-password-input"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-left"
            />
          </div>
        </div>

        {error && (
          <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 p-2.5 text-xs font-bold text-start">
            {error}
          </div>
        )}

        <div className="flex flex-col gap-2 pt-2">
          <button
            type="submit"
            disabled={busy}
            data-testid="save-forced-password-btn"
            className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{busy ? t('forcedPassword.updating') : t('forcedPassword.saveAndEnter')}</span>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="w-full py-2 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            {t('forcedPassword.signOut')}
          </button>
        </div>
      </form>
    </div>
  );
};
