import React, { useMemo, useState } from 'react';
import {
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import {
  EmailAuthProvider,
  linkWithCredential,
  reauthenticateWithCredential,
  updatePassword,
} from 'firebase/auth';
import { auth } from '../firebase';
import {
  evaluateOwnerPasswordChecks,
  OWNER_EMAIL,
  validateStrongOwnerPassword,
} from '../config/ownerConfig';

interface OwnerForcedPasswordChangeModalProps {
  ownerUsername: string;
  onSuccess: () => Promise<void>;
  onSignOut: () => void;
}

export const OwnerForcedPasswordChangeModal: React.FC<
  OwnerForcedPasswordChangeModalProps
> = ({ ownerUsername, onSuccess, onSignOut }) => {
  const user = auth.currentUser;
  const hasPasswordProvider = Boolean(
    user?.providerData.some((p) => p.providerId === 'password')
  );

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const checks = useMemo(
    () => evaluateOwnerPasswordChecks(newPassword),
    [newPassword]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);

    if (hasPasswordProvider && !currentPassword) {
      setError('يرجى إدخال كلمة المرور المبدئية الحالية للتحقق.');
      return;
    }

    const validation = validateStrongOwnerPassword(
      newPassword,
      confirmPassword,
      hasPasswordProvider ? currentPassword : undefined
    );
    if (!validation.ok) {
      setError(validation.error || 'كلمة المرور غير مستوفية لشروط الأمان.');
      return;
    }

    const fbUser = auth.currentUser;
    if (!fbUser || !fbUser.email) {
      setError('جلسة الدخول غير متاحة حالياً. أعد تسجيل الدخول ثم حاول مرة أخرى.');
      return;
    }

    setBusy(true);
    try {
      if (hasPasswordProvider) {
        const cred = EmailAuthProvider.credential(fbUser.email, currentPassword);
        await reauthenticateWithCredential(fbUser, cred);
        await updatePassword(fbUser, newPassword);
      } else {
        const cred = EmailAuthProvider.credential(OWNER_EMAIL, newPassword);
        await linkWithCredential(fbUser, cred);
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      await onSuccess();
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (
        code === 'auth/wrong-password' ||
        code === 'auth/invalid-credential'
      ) {
        setError('كلمة المرور المبدئية الحالية غير صحيحة.');
      } else if (code === 'auth/weak-password') {
        setError('كلمة المرور الجديدة ضعيفة حسب سياسة Firebase Auth.');
      } else if (code === 'auth/requires-recent-login') {
        setError('يرجى تسجيل الخروج وإعادة الدخول ثم تغيير كلمة المرور.');
      } else if (code === 'auth/credential-already-in-use') {
        setError('تعذر ربط كلمة المرور بهذا الحساب حالياً.');
      } else {
        setError('تعذر تحديث كلمة المرور حالياً. تأكد من الاتصال وحاول مرة أخرى.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="تغيير كلمة المرور المبدئية"
      data-testid="owner-forced-password-modal"
      className="fixed inset-0 z-[150] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-6 shadow-2xl space-y-4"
        noValidate
      >
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-amber-100 dark:bg-amber-950/60 flex items-center justify-center shrink-0">
            <KeyRound className="w-6 h-6 text-amber-600" />
          </div>
          <div>
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              تغيير كلمة المرور المبدئية
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              حمايةً لحساب المالك (<span className="font-mono font-bold">{ownerUsername}</span>)، يجب تعيين كلمة مرور قوية جديدة قبل الدخول إلى لوحة المالك.
            </p>
          </div>
        </div>

        <div className="space-y-3 text-xs">
          {hasPasswordProvider && (
            <div>
              <label
                htmlFor="owner-init-cur-pwd"
                className="block font-bold text-slate-700 dark:text-slate-300 mb-1"
              >
                كلمة المرور المبدئية (الحالية)
              </label>
              <input
                id="owner-init-cur-pwd"
                type={showPwd ? 'text' : 'password'}
                dir="ltr"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                data-testid="owner-initial-current-password"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-left text-slate-900 dark:text-slate-100"
                placeholder="••••••••"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="owner-init-new-pwd"
              className="block font-bold text-slate-700 dark:text-slate-300 mb-1"
            >
              كلمة المرور الجديدة
            </label>
            <div className="relative">
              <input
                id="owner-init-new-pwd"
                type={showPwd ? 'text' : 'password'}
                dir="ltr"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                data-testid="owner-initial-new-password"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2.5 pl-10 text-sm text-left text-slate-900 dark:text-slate-100"
                placeholder="••••••••"
              />
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                aria-label={showPwd ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 cursor-pointer"
              >
                {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {/* 5-Criterion Strength Meter */}
            <div className="mt-2 space-y-1.5">
              <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div className={`h-full transition-all duration-300 ${checks.barWidthClass}`} />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className={`font-bold ${checks.colorClass}`}>
                  القوة: {checks.label}
                </span>
                <div className="flex items-center gap-2 text-[10px] text-slate-500">
                  <span className={checks.minLength ? 'text-emerald-600 font-bold inline-flex items-center gap-0.5' : ''}>
                    {checks.minLength && <Check className="w-3 h-3" />}8+
                  </span>
                  <span className={checks.hasUpper ? 'text-emerald-600 font-bold inline-flex items-center gap-0.5' : ''}>
                    {checks.hasUpper && <Check className="w-3 h-3" />}A-Z
                  </span>
                  <span className={checks.hasLower ? 'text-emerald-600 font-bold inline-flex items-center gap-0.5' : ''}>
                    {checks.hasLower && <Check className="w-3 h-3" />}a-z
                  </span>
                  <span className={checks.hasDigit ? 'text-emerald-600 font-bold inline-flex items-center gap-0.5' : ''}>
                    {checks.hasDigit && <Check className="w-3 h-3" />}0-9
                  </span>
                  <span className={checks.hasSymbol ? 'text-emerald-600 font-bold inline-flex items-center gap-0.5' : ''}>
                    {checks.hasSymbol && <Check className="w-3 h-3" />}!@#
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="owner-init-confirm-pwd"
              className="block font-bold text-slate-700 dark:text-slate-300 mb-1"
            >
              تأكيد كلمة المرور الجديدة
            </label>
            <input
              id="owner-init-confirm-pwd"
              type={showPwd ? 'text' : 'password'}
              dir="ltr"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              data-testid="owner-initial-confirm-password"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-left text-slate-900 dark:text-slate-100"
              placeholder="••••••••"
            />
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 p-2.5 text-xs font-bold"
          >
            {error}
          </div>
        )}

        <div className="flex flex-col gap-2 pt-1">
          <button
            type="submit"
            disabled={busy}
            data-testid="owner-initial-password-submit"
            className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {busy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ShieldCheck className="w-4 h-4" />
            )}
            <span>{busy ? 'جاري التحديث...' : 'حفظ كلمة المرور والدخول للوحة المالك'}</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onSignOut}
            className="w-full py-2 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>تسجيل الخروج</span>
          </button>
        </div>
      </form>
    </div>
  );
};
