import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  RefreshCw,
  ShieldAlert,
  UserPlus,
  X,
} from 'lucide-react';
import {
  createOwnerManagedUser,
  isCurrentFirebaseAuthUser,
  provisionEmailPasswordAccount,
  sendUserPasswordResetLink,
  setOwnFirebasePassword,
} from '../services/userPasswordService';
import { CloudUser, UserRole } from '../types/store';

interface OwnerUserPasswordModalProps {
  open: boolean;
  mode: 'create' | 'password';
  targetUser?: CloudUser | null;
  onClose: () => void;
  onSuccess?: (message: string) => void;
}

function generateStrongTempPassword(): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%';
  const all = upper + lower + digits + symbols;
  const arr = new Uint32Array(12);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < arr.length; i += 1) {
      arr[i] = Math.floor(Math.random() * 0xffffffff);
    }
  }
  const chars = [
    upper[arr[0] % upper.length],
    lower[arr[1] % lower.length],
    digits[arr[2] % digits.length],
    symbols[arr[3] % symbols.length],
  ];
  for (let i = 4; i < 12; i += 1) {
    chars.push(all[arr[i] % all.length]);
  }
  return chars.join('');
}

export const OwnerUserPasswordModal: React.FC<OwnerUserPasswordModalProps> = ({
  open,
  mode,
  targetUser,
  onClose,
  onSuccess,
}) => {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('admin');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
    showResetHint?: boolean;
  } | null>(null);
  const [createdSummary, setCreatedSummary] = useState<{
    email: string;
    password: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const isTargetSelf = Boolean(
    mode === 'password' &&
      targetUser &&
      isCurrentFirebaseAuthUser(targetUser.uid, targetUser.email)
  );

  useEffect(() => {
    if (!open) return;
    setFeedback(null);
    setCreatedSummary(null);
    setCopied(false);
    setShowPwd(false);
    if (mode === 'password' && targetUser) {
      setFullName(targetUser.fullName || '');
      setEmail(targetUser.email || '');
      setRole(targetUser.role === 'pending' ? 'admin' : targetUser.role);
      setPassword('');
    } else {
      setFullName('');
      setEmail('');
      setRole('admin');
      setPassword('');
    }
  }, [open, mode, targetUser]);

  if (!open) return null;

  const handleCopyCredentials = async () => {
    if (!createdSummary) return;
    const text = `بيانات الدخول للتطبيق:\nالبريد: ${createdSummary.email}\nكلمة المرور: ${createdSummary.password}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || resetBusy) return;
    setFeedback(null);
    setCreatedSummary(null);
    setBusy(true);
    try {
      if (mode === 'create') {
        const res = await createOwnerManagedUser({
          fullName,
          email,
          role,
          password,
        });
        if (res.ok) {
          const cleanEmail = email.trim().toLowerCase();
          setCreatedSummary({ email: cleanEmail, password });
          setFeedback({ type: 'success', text: res.message });
          onSuccess?.(res.message);
        } else {
          setFeedback({
            type: 'error',
            text: res.message,
            showResetHint: res.errorCode === 'auth/email-already-in-use',
          });
        }
      } else if (targetUser) {
        const res = isTargetSelf
          ? await setOwnFirebasePassword(targetUser.email, password)
          : await provisionEmailPasswordAccount(targetUser.email, password);
        if (res.ok) {
          setCreatedSummary({
            email: targetUser.email.trim().toLowerCase(),
            password,
          });
          setFeedback({ type: 'success', text: res.message });
          onSuccess?.(res.message);
        } else {
          setFeedback({
            type: 'error',
            text: res.message,
            showResetHint:
              res.errorCode === 'auth/email-already-in-use' ||
              res.errorCode === 'auth/credential-already-in-use',
          });
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSendResetEmail = async () => {
    const targetEmail = (mode === 'password' && targetUser ? targetUser.email : email)
      .trim()
      .toLowerCase();
    if (!targetEmail || busy || resetBusy) return;
    setFeedback(null);
    setResetBusy(true);
    try {
      const res = await sendUserPasswordResetLink(targetEmail);
      setFeedback({ type: res.ok ? 'success' : 'error', text: res.message });
      if (res.ok) onSuccess?.(res.message);
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
      dir="rtl"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-5 space-y-4 text-xs"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              {mode === 'create' ? (
                <UserPlus className="w-4 h-4" />
              ) : (
                <KeyRound className="w-4 h-4" />
              )}
            </div>
            <div>
              <h3 className="font-black text-sm text-slate-900 dark:text-white">
                {mode === 'create'
                  ? 'إضافة مستخدم جديد بكلمة مرور'
                  : isTargetSelf
                    ? 'تعيين / تحديث كلمة مرور المالك'
                    : 'إضافة كلمة مرور للحساب'}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {mode === 'create'
                  ? 'يُنشئ حساب دخول فعلي في Firebase Auth ويُفعّل صلاحيته مباشرةً.'
                  : 'تُحفظ كلمة المرور مشفّرة داخل Firebase Auth فقط ولا تُخزّن في قاعدة البيانات.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          {mode === 'create' ? (
            <>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  الاسم الكامل
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="مثال: أحمد محمد"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  البريد الإلكتروني
                </label>
                <input
                  type="email"
                  required
                  dir="ltr"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="user@example.com"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono text-left"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  الدور والصلاحية
                </label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold text-slate-900 dark:text-white"
                >
                  <option value="admin">مدير</option>
                  <option value="accountant">محاسب</option>
                  <option value="cashier">كاشير</option>
                  <option value="warehouse">أمين مخزن</option>
                </select>
              </div>
            </>
          ) : (
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-3">
              <div className="font-bold text-slate-900 dark:text-white">
                {targetUser?.fullName}
              </div>
              <div
                dir="ltr"
                className="font-mono text-[11px] text-slate-600 dark:text-slate-300 text-right mt-0.5"
              >
                {targetUser?.email}
              </div>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="font-bold text-slate-700 dark:text-slate-300">
                كلمة المرور (6 أحرف على الأقل)
              </label>
              <button
                type="button"
                onClick={() => {
                  setPassword(generateStrongTempPassword());
                  setShowPwd(true);
                }}
                className="text-[11px] font-bold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>توليد تلقائي</span>
              </button>
            </div>
            <div className="relative">
              <input
                type={showPwd ? 'text' : 'password'}
                required
                minLength={6}
                dir="ltr"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3 py-2 pl-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono text-left"
              />
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                aria-label={showPwd ? 'إخفاء' : 'إظهار'}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 cursor-pointer"
              >
                {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {feedback && (
            <div
              role="alert"
              className={`rounded-xl p-3 border text-[11px] font-bold leading-relaxed flex items-start gap-2 ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                  : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {createdSummary && (
            <div className="rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 p-3 space-y-2">
              <div className="text-[11px] font-bold text-blue-800 dark:text-blue-200">
                انسخ البيانات الآن (لن تظهر كلمة المرور مجدداً):
              </div>
              <div dir="ltr" className="font-mono text-[11px] bg-white dark:bg-slate-900 rounded-lg p-2 border border-blue-200/70 dark:border-blue-900 space-y-0.5">
                <div>Email: {createdSummary.email}</div>
                <div>Password: {createdSummary.password}</div>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyCredentials()}
                className="w-full py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copied ? 'تم النسخ!' : 'نسخ بيانات الدخول'}</span>
              </button>
            </div>
          )}

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="submit"
              disabled={busy || resetBusy}
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : mode === 'create' ? (
                <UserPlus className="w-4 h-4" />
              ) : (
                <KeyRound className="w-4 h-4" />
              )}
              <span>
                {mode === 'create'
                  ? 'إنشاء وتفعيل الحساب'
                  : isTargetSelf
                    ? 'حفظ كلمة مرور المالك'
                    : 'حفظ كلمة المرور للبريد'}
              </span>
            </button>

            {mode === 'password' && targetUser && !isTargetSelf && (
              <button
                type="button"
                disabled={busy || resetBusy}
                onClick={() => void handleSendResetEmail()}
                className="w-full py-2 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100 text-amber-800 dark:text-amber-200 font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {resetBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Mail className="w-3.5 h-3.5" />
                )}
                <span>إرسال رابط تعيين كلمة المرور للبريد (للحسابات المسجلة مسبقاً)</span>
              </button>
            )}

            {feedback?.showResetHint && mode === 'create' && (
              <button
                type="button"
                disabled={busy || resetBusy}
                onClick={() => void handleSendResetEmail()}
                className="w-full py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>إرسال رابط تعيين كلمة المرور لهذا البريد</span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
