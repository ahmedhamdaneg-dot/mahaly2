import React, { useState } from 'react';
import {
  EmailAuthProvider,
  GoogleAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
} from 'firebase/auth';
import { AlertTriangle, Loader2, Lock, ShieldCheck, X } from 'lucide-react';
import { auth } from '../firebase';

interface OwnerReauthModalProps {
  open: boolean;
  actionTitle: string;
  actionDescription?: string;
  onSuccess: () => void;
  onCancel: () => void;
}

export const OwnerReauthModal: React.FC<OwnerReauthModalProps> = ({
  open,
  actionTitle,
  actionDescription,
  onSuccess,
  onCancel,
}) => {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const currentUser = auth.currentUser;
  const providerIds = currentUser?.providerData.map((p) => p.providerId) || [];
  const hasPasswordProvider = providerIds.includes('password');
  const hasGoogleProvider = providerIds.includes('google.com');

  const handlePasswordReauth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !currentUser.email) {
      setError('الجلسة غير متاحة، يرجى إعادة تسجيل الدخول.');
      return;
    }
    if (!password.trim()) {
      setError('يرجى إدخال كلمة المرور للمتابعة.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const cred = EmailAuthProvider.credential(currentUser.email, password);
      await reauthenticateWithCredential(currentUser, cred);
      setPassword('');
      onSuccess();
    } catch {
      setError('كلمة المرور غير صحيحة أو انتهت صلاحية الجلسة.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleReauth = async () => {
    if (!currentUser) {
      setError('الجلسة غير متاحة، يرجى إعادة تسجيل الدخول.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const provider = new GoogleAuthProvider();
      if (currentUser.email) {
        provider.setCustomParameters({ login_hint: currentUser.email });
      }
      await reauthenticateWithPopup(currentUser, provider);
      onSuccess();
    } catch {
      setError('لم يكتمل التحقق عبر Google. حاول مرة أخرى.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[120] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200/70 dark:border-amber-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                تأكيد الهوية قبل التنفيذ
              </h2>
              <p className="text-[11px] text-amber-800 dark:text-amber-300">
                إجراء حساس يتطلب إعادة التحقق
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setPassword('');
              setError(null);
              onCancel();
            }}
            className="w-8 h-8 rounded-lg hover:bg-amber-100/80 dark:hover:bg-amber-900/50 flex items-center justify-center text-slate-500 cursor-pointer"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3.5 text-xs">
            <div className="font-extrabold text-slate-900 dark:text-slate-100 mb-1">
              {actionTitle}
            </div>
            {actionDescription && (
              <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                {actionDescription}
              </p>
            )}
          </div>

          {error && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {(hasPasswordProvider || (!hasGoogleProvider && !hasPasswordProvider)) && (
            <form onSubmit={handlePasswordReauth} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  أعد إدخال كلمة مرور حسابك
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="password"
                    autoFocus
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="كلمة المرور الحالية"
                    className="w-full pr-9 pl-3 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>تأكيد وتنفيذ الإجراء</span>
              </button>
            </form>
          )}

          {hasGoogleProvider && (
            <div className="space-y-2">
              {hasPasswordProvider && (
                <div className="text-center text-[11px] text-slate-400 font-bold">أو</div>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleReauth}
                className="w-full py-2.5 px-4 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-100 text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {busy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                )}
                <span>تأكيد الهوية عبر حساب Google</span>
              </button>
            </div>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setPassword('');
              setError(null);
              onCancel();
            }}
            className="w-full py-2 px-4 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            إلغاء
          </button>
        </div>
      </div>
    </div>
  );
};
