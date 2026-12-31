import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Save,
  UserCheck,
} from 'lucide-react';
import {
  evaluateOwnerPasswordChecks,
  OWNER_DEFAULT_USERNAME,
  OWNER_EMAIL,
  validateOwnerUsernameAlias,
} from '../config/ownerConfig';

interface OwnerCredentialsCardProps {
  ownerUsername: string;
  hasPasswordProvider?: boolean;
  onChangeOwnerPassword: (payload: {
    currentPassword: string;
    newUsername: string;
    newPassword: string;
    confirmPassword: string;
  }) => Promise<{ ok: boolean; errorMessage?: string }>;
  onChangeOwnerUsername: (
    newUsername: string
  ) => Promise<{ ok: boolean; errorMessage?: string }>;
}

export const OwnerCredentialsCard: React.FC<OwnerCredentialsCardProps> = ({
  ownerUsername,
  hasPasswordProvider = true,
  onChangeOwnerPassword,
  onChangeOwnerUsername,
}) => {
  const [usernameDraft, setUsernameDraft] = useState(
    ownerUsername || OWNER_DEFAULT_USERNAME
  );
  const [usernameBusy, setUsernameBusy] = useState(false);
  const [usernameFeedback, setUsernameFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [pwdBusy, setPwdBusy] = useState(false);
  const [pwdFeedback, setPwdFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    setUsernameDraft(ownerUsername || OWNER_DEFAULT_USERNAME);
  }, [ownerUsername]);

  const checks = useMemo(
    () => evaluateOwnerPasswordChecks(newPassword),
    [newPassword]
  );

  const handleUsernameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (usernameBusy) return;
    setUsernameFeedback(null);
    const check = validateOwnerUsernameAlias(usernameDraft);
    if (!check.ok) {
      setUsernameFeedback({
        type: 'error',
        message: check.error || 'اسم المستخدم غير صالح.',
      });
      return;
    }
    setUsernameBusy(true);
    try {
      const res = await onChangeOwnerUsername(check.normalized);
      if (res.ok) {
        setUsernameFeedback({
          type: 'success',
          message: `تم تحديث اسم المستخدم إلى (${check.normalized}) وتسجيل العملية في سجل المالك.`,
        });
      } else {
        setUsernameFeedback({
          type: 'error',
          message: res.errorMessage || 'تعذر تحديث اسم المستخدم.',
        });
      }
    } finally {
      setUsernameBusy(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwdBusy) return;
    setPwdFeedback(null);
    setPwdBusy(true);
    try {
      const res = await onChangeOwnerPassword({
        currentPassword,
        newUsername: ownerUsername || OWNER_DEFAULT_USERNAME,
        newPassword,
        confirmPassword,
      });
      if (res.ok) {
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setPwdFeedback({
          type: 'success',
          message:
            'تم تغيير كلمة المرور بنجاح، وإنهاء جميع الجلسات الأخرى، وتسجيل العملية في سجل المالك.',
        });
      } else {
        setPwdFeedback({
          type: 'error',
          message: res.errorMessage || 'تعذر تغيير كلمة المرور.',
        });
      }
    } finally {
      setPwdBusy(false);
    }
  };

  return (
    <div
      className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-5 lg:col-span-2"
      data-testid="owner-credentials-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-extrabold text-sm text-slate-900 dark:text-slate-100">
          <KeyRound className="w-4 h-4 text-emerald-600" />
          <span>حساب المالك: كلمة المرور واسم المستخدم</span>
        </div>
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-bold">
          <Lock className="w-3 h-3" />
          <span>صلاحية المالك محددة بالبريد الموثّق فقط</span>
        </span>
      </div>

      {/* Read-only locked email */}
      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
            البريد الإلكتروني للمالك (للقراءة فقط)
          </div>
          <div
            dir="ltr"
            data-testid="owner-readonly-email"
            className="text-sm font-mono font-extrabold text-slate-900 dark:text-white mt-0.5 text-right sm:text-left"
          >
            {OWNER_EMAIL}
          </div>
        </div>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-sm leading-relaxed">
          لا يمكن تغيير بريد المالك من الواجهة إطلاقاً؛ يتطلب تعديل ملف الإعدادات وقواعد Firestore يدوياً.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Change Password */}
        <form onSubmit={(e) => void handlePasswordSubmit(e)} className="space-y-3" noValidate>
          <div className="font-extrabold text-xs text-slate-800 dark:text-slate-100">
            {hasPasswordProvider
              ? 'تغيير كلمة المرور (مع إعادة تأكيد الهوية وإنهاء الجلسات الأخرى)'
              : 'إنشاء كلمة مرور لحساب المالك (للدخول بالبريد أو اسم المستخدم)'}
          </div>

          {hasPasswordProvider && (
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                كلمة المرور الحالية
              </label>
              <input
                type={showPwd ? 'text' : 'password'}
                dir="ltr"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                data-testid="owner-sec-current-password"
                className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-left"
                placeholder="••••••••"
              />
            </div>
          )}

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
              كلمة المرور الجديدة
            </label>
            <div className="relative">
              <input
                type={showPwd ? 'text' : 'password'}
                dir="ltr"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                data-testid="owner-sec-new-password"
                className="w-full px-3 py-2 pl-9 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-left"
                placeholder="••••••••"
              />
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                aria-label={showPwd ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 cursor-pointer"
              >
                {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            <div className="mt-1.5 space-y-1">
              <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div className={`h-full transition-all duration-300 ${checks.barWidthClass}`} />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                <span className={`font-bold ${checks.colorClass}`}>
                  القوة: {checks.label}
                </span>
                <div className="flex items-center gap-2 text-slate-500">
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
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
              تأكيد كلمة المرور الجديدة
            </label>
            <input
              type={showPwd ? 'text' : 'password'}
              dir="ltr"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              data-testid="owner-sec-confirm-password"
              className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-left"
              placeholder="••••••••"
            />
          </div>

          {pwdFeedback && (
            <div
              role="alert"
              className={`p-2.5 rounded-lg border text-[11px] font-bold ${
                pwdFeedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200'
                  : 'bg-rose-50 border-rose-200 text-rose-700 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-200'
              }`}
            >
              {pwdFeedback.message}
            </div>
          )}

          <button
            type="submit"
            disabled={pwdBusy}
            data-testid="owner-sec-save-password-btn"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold cursor-pointer"
          >
            {pwdBusy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>
              {hasPasswordProvider
                ? 'تحديث كلمة المرور وإنهاء الجلسات الأخرى'
                : 'حفظ كلمة المرور وتفعيل الدخول بها'}
            </span>
          </button>
        </form>

        {/* Change Username Alias */}
        <form onSubmit={(e) => void handleUsernameSubmit(e)} className="space-y-3" noValidate>
          <div className="font-extrabold text-xs text-slate-800 dark:text-slate-100">
            تغيير اسم المستخدم للدخول (اختصار دخول فقط)
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            يمكنك الدخول من شاشة الدخول العادية بالبريد أو باسم المستخدم. تغيير اسم المستخدم لا يغيّر البريد الموثّق ولا يؤثر على صلاحيات المالك في قواعد السيرفر.
          </p>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
              اسم المستخدم الحالي
            </label>
            <input
              type="text"
              dir="ltr"
              value={usernameDraft}
              onChange={(e) => setUsernameDraft(e.target.value)}
              data-testid="owner-sec-username-input"
              className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 font-mono text-left"
              placeholder={OWNER_DEFAULT_USERNAME}
            />
          </div>

          {usernameFeedback && (
            <div
              role="alert"
              className={`p-2.5 rounded-lg border text-[11px] font-bold ${
                usernameFeedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200'
                  : 'bg-rose-50 border-rose-200 text-rose-700 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-200'
              }`}
            >
              {usernameFeedback.message}
            </div>
          )}

          <button
            type="submit"
            disabled={usernameBusy}
            data-testid="owner-sec-save-username-btn"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold cursor-pointer"
          >
            {usernameBusy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <UserCheck className="w-4 h-4" />
            )}
            <span>حفظ اسم المستخدم</span>
          </button>
        </form>
      </div>
    </div>
  );
};
