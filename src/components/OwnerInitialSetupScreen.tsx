import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Cloud,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogOut,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import {
  EmailAuthProvider,
  linkWithCredential,
  reauthenticateWithCredential,
  signInWithPopup,
  signOut,
  updatePassword,
} from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
import {
  evaluateOwnerPasswordChecks,
  isOwnerEmail,
  isVerifiedOwnerIdentity,
  OWNER_DEFAULT_USERNAME,
  OWNER_EMAIL,
  validateOwnerUsernameAlias,
  validateStrongOwnerPassword,
} from '../config/ownerConfig';
import { PublicBrandingProjection } from '../types/platform';
import { StoreSettings } from '../types/store';
import { UnifiedBluePortalLayout } from './UnifiedBluePortalLayout';
import { formatGoogleAuthError } from '../utils/errorMessages';

interface OwnerInitialSetupScreenProps {
  settings: StoreSettings;
  publicBranding?: PublicBrandingProjection;
  darkMode?: boolean;
  onToggleDarkMode?: () => void;
  /**
   * 'verify-owner': User clicked first-run setup from LoginScreen before signing in.
   *                 Verifies ownership via Google sign-in strictly against the verified owner email.
   * 'set-password': Verified owner is signed in and chooses their own password (and username alias).
   */
  step: 'verify-owner' | 'set-password';
  /** True when the owner must finish password setup/change before entering the Owner Panel. */
  mandatory?: boolean;
  ownerUsername: string;
  onVerifiedOwner?: () => void;
  onSecurityRejected?: (payload: {
    actorEmail: string;
    actorUid: string;
    emailVerified: boolean;
    reason: string;
  }) => void;
  onComplete: (payload: {
    username: string;
    linkedNewPassword: boolean;
  }) => Promise<void>;
  onCancel?: () => void;
  onSignOut?: () => void;
}

export const OwnerInitialSetupScreen: React.FC<OwnerInitialSetupScreenProps> = ({
  settings,
  publicBranding,
  darkMode = false,
  onToggleDarkMode,
  step,
  mandatory = false,
  ownerUsername,
  onVerifiedOwner,
  onSecurityRejected,
  onComplete,
  onCancel,
  onSignOut,
}) => {
  const fbUser = auth.currentUser;
  const hasPasswordProvider = Boolean(
    fbUser?.providerData.some((p) => p.providerId === 'password')
  );

  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const [usernameDraft, setUsernameDraft] = useState(
    ownerUsername || OWNER_DEFAULT_USERNAME
  );
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setUsernameDraft(ownerUsername || OWNER_DEFAULT_USERNAME);
  }, [ownerUsername]);

  const checks = useMemo(
    () => evaluateOwnerPasswordChecks(newPassword),
    [newPassword]
  );

  const handleVerifyWithGoogle = async () => {
    if (verifyBusy) return;
    setVerifyError(null);
    setVerifyBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const email = cred.user.email || '';
      const verified = Boolean(cred.user.emailVerified);

      if (!isVerifiedOwnerIdentity(email, verified)) {
        const isUnverifiedOwner = isOwnerEmail(email) && !verified;
        const reason = isUnverifiedOwner
          ? 'محاولة إعداد حساب المالك ببريد غير موثّق'
          : 'محاولة إعداد حساب المالك من حساب غير مصرح به';
        onSecurityRejected?.({
          actorEmail: email,
          actorUid: cred.user.uid,
          emailVerified: verified,
          reason,
        });
        if (!isUnverifiedOwner) {
          await signOut(auth);
          setVerifyError(
            'هذا الحساب غير مخوّل لإعداد صلاحية المالك. يرجى اختيار حساب المالك الموثّق في Google.'
          );
        }
        return;
      }

      onVerifiedOwner?.();
    } catch (err: unknown) {
      setVerifyError(
        formatGoogleAuthError(
          err,
          'تعذر تأكيد الهوية عبر Google حالياً. يرجى المحاولة مرة أخرى.'
        )
      );
    } finally {
      setVerifyBusy(false);
    }
  };

  const handlePasswordSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);

    const userCheck = validateOwnerUsernameAlias(usernameDraft);
    if (!userCheck.ok) {
      setError(userCheck.error || 'اسم المستخدم غير صالح.');
      return;
    }

    if (hasPasswordProvider && !currentPassword) {
      setError('يرجى إدخال كلمة المرور الحالية لتأكيد الهوية.');
      return;
    }

    const pwdCheck = validateStrongOwnerPassword(
      newPassword,
      confirmPassword,
      hasPasswordProvider ? currentPassword : undefined
    );
    if (!pwdCheck.ok) {
      setError(pwdCheck.error || 'كلمة المرور غير مستوفية لشروط الأمان.');
      return;
    }

    const activeUser = auth.currentUser;
    if (!activeUser || !isVerifiedOwnerIdentity(activeUser.email, activeUser.emailVerified)) {
      setError('جلسة المالك الموثّقة غير نشطة. يرجى إعادة تأكيد الهوية عبر Google.');
      return;
    }

    setBusy(true);
    try {
      const alreadyHasPassword = activeUser.providerData.some(
        (p) => p.providerId === 'password'
      );
      if (alreadyHasPassword) {
        const cred = EmailAuthProvider.credential(
          activeUser.email || OWNER_EMAIL,
          currentPassword
        );
        await reauthenticateWithCredential(activeUser, cred);
        await updatePassword(activeUser, newPassword);
      } else {
        const cred = EmailAuthProvider.credential(OWNER_EMAIL, newPassword);
        await linkWithCredential(activeUser, cred);
      }

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');

      await onComplete({
        username: userCheck.normalized,
        linkedNewPassword: !alreadyHasPassword,
      });
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setError(
          'طريقة الدخول بالبريد وكلمة المرور غير مفعّلة في Firebase بعد. افتح Firebase Console ← Authentication ← Sign-in method وفعّل Email/Password ثم أعد المحاولة.'
        );
      } else if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
        setError('كلمة المرور الحالية غير صحيحة.');
      } else if (code === 'auth/weak-password') {
        setError('كلمة المرور الجديدة ضعيفة حسب سياسة Firebase Auth.');
      } else if (code === 'auth/requires-recent-login') {
        setError('انتهت صلاحية التحقق الحديث. سجّل الخروج ثم ادخل عبر Google وأعد المحاولة.');
      } else if (code === 'auth/credential-already-in-use') {
        setError('هذا البريد مرتبط بالفعل بطريقة دخول بكلمة مرور.');
      } else {
        setError('تعذر حفظ كلمة المرور حالياً. تأكد من الاتصال بالإنترنت وحاول مرة أخرى.');
      }
    } finally {
      setBusy(false);
    }
  };

  const displayStoreName = publicBranding?.storeName || settings.storeName;
  const displaySubtitle = publicBranding?.storeSubtitle || settings.storeSubtitle;
  const displayLogo =
    publicBranding?.logoUrl !== undefined ? publicBranding.logoUrl : settings.logoUrl;

  return (
    <UnifiedBluePortalLayout
      storeName={displayStoreName}
      storeSubtitle={displaySubtitle}
      logoUrl={displayLogo}
      showLogo={publicBranding ? publicBranding.showLogoLogin !== false : true}
      publicBranding={publicBranding}
      topHintLabel="إعداد حساب المالك لأول مرة"
      darkMode={darkMode}
      onToggleDarkMode={onToggleDarkMode}
      roleAttr="dialog"
      ariaLabel="إعداد كلمة مرور المالك لأول مرة"
    >
      <div className="space-y-4 text-xs" data-testid="owner-initial-setup-screen">
        {/* Stepper Header */}
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div>
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              {step === 'verify-owner'
                ? 'إعداد أولي لحساب المالك'
                : mandatory
                  ? 'تغيير كلمة المرور المبدئية'
                  : 'تعيين كلمة مرور المالك'}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              {step === 'verify-owner'
                ? 'لا توجد أي كلمة مرور محفوظة داخل الكود. أثبت ملكية حسابك أولاً عبر Google ثم اختر كلمة المرور الخاصة بك بنفسك.'
                : 'اختر اسم المستخدم وكلمة مرور قوية خاصة بك؛ تُحفظ مشفّرة بالكامل عبر Firebase Auth فقط ولا تظهر أو تُسجّل في أي ملف.'}
            </p>
          </div>
        </div>

        {/* 2-Step Indicator */}
        <div className="grid grid-cols-2 gap-2">
          <div
            className={`px-3 py-2 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 ${
              step === 'set-password'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                : 'bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300'
            }`}
          >
            {step === 'set-password' ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <span className="w-4 h-4 rounded-full bg-blue-600 text-white text-[10px] inline-flex items-center justify-center shrink-0">
                1
              </span>
            )}
            <span>تأكيد الهوية</span>
          </div>
          <div
            className={`px-3 py-2 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 ${
              step === 'set-password'
                ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300'
                : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-400'
            }`}
          >
            <span
              className={`w-4 h-4 rounded-full text-[10px] inline-flex items-center justify-center shrink-0 ${
                step === 'set-password'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-300 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              2
            </span>
            <span>كلمة المرور</span>
          </div>
        </div>

        {/* STEP 1: Verify Owner Identity via Google */}
        {step === 'verify-owner' && (
          <div className="space-y-3 pt-1">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                يُمنع أي زائر غير مخوّل من حجز حساب المالك. بمجرد التحقق من بريد المالك الموثّق عبر Google ستظهر لك خطوة إدخال كلمة المرور مباشرة.
              </span>
            </div>

            {verifyError && (
              <div
                role="alert"
                className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 p-3 text-[11px] font-bold flex items-start gap-2"
              >
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{verifyError}</span>
              </div>
            )}

            <button
              type="button"
              disabled={verifyBusy}
              onClick={() => void handleVerifyWithGoogle()}
              data-testid="owner-setup-google-verify-btn"
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              {verifyBusy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Cloud className="w-4 h-4" />
              )}
              <span>
                {verifyBusy ? 'جاري التحقق عبر Google...' : 'تأكيد هوية المالك عبر Google'}
              </span>
            </button>

            {onCancel && (
              <button
                type="button"
                disabled={verifyBusy}
                onClick={onCancel}
                data-testid="owner-setup-back-btn"
                className="w-full py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                <span>العودة إلى شاشة الدخول</span>
              </button>
            )}
          </div>
        )}

        {/* STEP 2: Set Owner Password & Username */}
        {step === 'set-password' && (
          <form
            onSubmit={(e) => void handlePasswordSetupSubmit(e)}
            className="space-y-3"
            noValidate
          >
            <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 px-3 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <UserCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                    تم تأكيد البريد الموثّق
                  </div>
                  <div
                    dir="ltr"
                    className="text-xs font-mono font-extrabold text-slate-900 dark:text-white truncate text-right"
                  >
                    {OWNER_EMAIL}
                  </div>
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="owner-setup-username"
                className="block font-bold text-slate-700 dark:text-slate-300 mb-1"
              >
                اسم المستخدم للدخول (اختصار دخول فقط)
              </label>
              <input
                id="owner-setup-username"
                type="text"
                dir="ltr"
                value={usernameDraft}
                onChange={(e) => setUsernameDraft(e.target.value)}
                data-testid="owner-setup-username-input"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm font-mono text-left text-slate-900 dark:text-slate-100"
                placeholder={OWNER_DEFAULT_USERNAME}
              />
            </div>

            {hasPasswordProvider && (
              <div>
                <label
                  htmlFor="owner-setup-cur-pwd"
                  className="block font-bold text-slate-700 dark:text-slate-300 mb-1"
                >
                  كلمة المرور المبدئية (الحالية)
                </label>
                <input
                  id="owner-setup-cur-pwd"
                  type={showPwd ? 'text' : 'password'}
                  dir="ltr"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  data-testid="owner-setup-current-password"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-left text-slate-900 dark:text-slate-100"
                  placeholder="••••••••"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="owner-setup-new-pwd"
                className="block font-bold text-slate-700 dark:text-slate-300 mb-1"
              >
                {hasPasswordProvider ? 'كلمة المرور الجديدة' : 'أدخل كلمة مرور المالك'}
              </label>
              <div className="relative">
                <input
                  id="owner-setup-new-pwd"
                  type={showPwd ? 'text' : 'password'}
                  dir="ltr"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  data-testid="owner-setup-new-password"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 pl-10 text-sm text-left text-slate-900 dark:text-slate-100"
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

              <div className="mt-1.5 space-y-1">
                <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div className={`h-full transition-all duration-300 ${checks.barWidthClass}`} />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className={`font-bold ${checks.colorClass}`}>
                    القوة: {checks.label}
                  </span>
                  <div className="flex items-center gap-2 text-[10px] text-slate-500">
                    <span
                      className={
                        checks.minLength
                          ? 'text-emerald-600 font-bold inline-flex items-center gap-0.5'
                          : ''
                      }
                    >
                      {checks.minLength && <Check className="w-3 h-3" />}8+
                    </span>
                    <span
                      className={
                        checks.hasUpper
                          ? 'text-emerald-600 font-bold inline-flex items-center gap-0.5'
                          : ''
                      }
                    >
                      {checks.hasUpper && <Check className="w-3 h-3" />}A-Z
                    </span>
                    <span
                      className={
                        checks.hasLower
                          ? 'text-emerald-600 font-bold inline-flex items-center gap-0.5'
                          : ''
                      }
                    >
                      {checks.hasLower && <Check className="w-3 h-3" />}a-z
                    </span>
                    <span
                      className={
                        checks.hasDigit
                          ? 'text-emerald-600 font-bold inline-flex items-center gap-0.5'
                          : ''
                      }
                    >
                      {checks.hasDigit && <Check className="w-3 h-3" />}0-9
                    </span>
                    <span
                      className={
                        checks.hasSymbol
                          ? 'text-emerald-600 font-bold inline-flex items-center gap-0.5'
                          : ''
                      }
                    >
                      {checks.hasSymbol && <Check className="w-3 h-3" />}!@#
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="owner-setup-confirm-pwd"
                className="block font-bold text-slate-700 dark:text-slate-300 mb-1"
              >
                تأكيد كلمة المرور
              </label>
              <input
                id="owner-setup-confirm-pwd"
                type={showPwd ? 'text' : 'password'}
                dir="ltr"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                data-testid="owner-setup-confirm-password"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-left text-slate-900 dark:text-slate-100"
                placeholder="••••••••"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 p-2.5 text-[11px] font-bold leading-relaxed"
              >
                {error}
              </div>
            )}

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="submit"
                disabled={busy}
                data-testid="owner-setup-submit-btn"
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                {busy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ShieldCheck className="w-4 h-4" />
                )}
                <span>
                  {busy
                    ? 'جاري الحفظ والتشفير عبر Firebase Auth...'
                    : 'حفظ كلمة المرور وتفعيل حساب المالك'}
                </span>
              </button>

              {!mandatory && onCancel && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onCancel}
                  data-testid="owner-setup-skip-btn"
                  className="w-full py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  تخطي الآن والمتابعة بحساب Google
                </button>
              )}

              {onSignOut && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onSignOut}
                  className="w-full py-2 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>تسجيل الخروج</span>
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </UnifiedBluePortalLayout>
  );
};
