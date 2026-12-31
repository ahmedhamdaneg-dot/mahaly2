import React, { useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import { BusinessProfile } from '../types/businessProfile';
import { SaaSClientRecord } from '../types/marketing';
import {
  createQuickTrialClient,
  QuickTrialClientResult,
} from '../services/quickTrialClientService';

interface QuickTrialClientModalProps {
  open: boolean;
  businessProfiles: BusinessProfile[];
  onClose: () => void;
  onCreated: (client: SaaSClientRecord, shopUrl: string) => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const DEFAULT_ACTIVITY_OPTIONS = [
  'تجارة عامة',
  'مواد بناء وأدوات',
  'سوبر ماركت وبقالة',
  'ملابس وأحذية',
  'صيدلية ومستحضرات',
  'إلكترونيات وموبايلات',
  'قطع غيار سيارات',
  'مطعم أو كافيه',
];

export const QuickTrialClientModal: React.FC<QuickTrialClientModalProps> = ({
  open,
  businessProfiles,
  onClose,
  onCreated,
  onNotify,
}) => {
  const [storeName, setStoreName] = useState('');
  const [contactName, setContactName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [phone, setPhone] = useState('');
  const [activity, setActivity] = useState('مواد بناء وأدوات');
  const [businessProfileId, setBusinessProfileId] = useState(
    businessProfiles[0]?.id || 'building'
  );
  const [trialDays, setTrialDays] = useState(14);
  const [includeDemoData, setIncludeDemoData] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<QuickTrialClientResult | null>(null);

  if (!open) return null;

  const resetAndClose = () => {
    setStoreName('');
    setContactName('');
    setEmail('');
    setPassword('');
    setShowPassword(false);
    setPhone('');
    setError(null);
    setResult(null);
    setBusy(false);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      const res = await createQuickTrialClient({
        storeName,
        contactName: contactName.trim() || storeName.trim(),
        email,
        password,
        phone,
        activity,
        businessProfileId,
        trialDays,
        includeDemoData,
      });
      if (!res.ok || !res.client) {
        setError(res.error || 'تعذر إنشاء العميل التجريبي.');
        return;
      }
      setResult(res);
      onCreated(res.client, res.shopUrl || '');
      onNotify(`تم إنشاء العميل التجريبي "${res.client.storeName}" بنجاح.`, 'success');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'حدث خطأ غير متوقع أثناء الإنشاء.');
    } finally {
      setBusy(false);
    }
  };

  const copyText = (text: string, label: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(text).then(() => {
        onNotify(`تم نسخ ${label}.`, 'success');
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-[130] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
      dir="rtl"
      data-testid="quick-trial-client-modal"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                إنشاء عميل تجريبي سريع
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                ينشئ حساب مشترك عادي ببريد مختلف عن المالك لتجربة التطبيق فوراً.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {result?.ok && result.client ? (
          <div className="space-y-4" data-testid="quick-trial-success">
            <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-2">
              <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-200 font-extrabold text-sm">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <span>تم إنشاء العميل التجريبي بنجاح</span>
              </div>
              <p className="text-xs text-emerald-900/90 dark:text-emerald-200/90 leading-relaxed">
                يمكنك الآن تسجيل الخروج من لوحة المالك ثم الدخول بهذا البريد وكلمة المرور من شاشة الدخول العادية لتجربة التطبيق كعميل حقيقي بدون أي صلاحيات مالك.
              </p>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
                <div>
                  <div className="text-slate-500 dark:text-slate-400">البريد الإلكتروني</div>
                  <div className="font-mono font-bold text-slate-900 dark:text-white" dir="ltr">
                    {result.email}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => copyText(result.email || '', 'البريد الإلكتروني')}
                  className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>نسخ</span>
                </button>
              </div>

              {result.shopUrl && (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-slate-500 dark:text-slate-400">رابط المتجر الخاص</div>
                    <div
                      className="font-mono font-bold text-blue-700 dark:text-blue-400 truncate"
                      dir="ltr"
                    >
                      {result.shopUrl}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText(result.shopUrl || '', 'رابط المتجر')}
                    className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>نسخ</span>
                  </button>
                </div>
              )}

              <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-200 font-semibold">
                المتجر: {result.client.storeName} · ينتهي الاشتراك التجريبي في{' '}
                <span className="font-mono">{result.client.endDate}</span>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={resetAndClose}
                className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold cursor-pointer"
              >
                إغلاق والعودة للوحة المالك
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5 text-xs">
            {error && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 font-bold"
              >
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  اسم المتجر التجريبي *
                </label>
                <input
                  type="text"
                  required
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  placeholder="مثال: متجر النور التجريبي"
                  data-testid="quick-trial-store-name"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  اسم المسؤول
                </label>
                <input
                  type="text"
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="مدير المتجر"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  البريد الإلكتروني للعميل (مختلف عن المالك) *
                </label>
                <input
                  type="email"
                  dir="ltr"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="demo@example.com"
                  data-testid="quick-trial-email"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm font-mono text-left text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  كلمة المرور (8 أحرف على الأقل) *
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    dir="ltr"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    data-testid="quick-trial-password"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 pl-9 text-sm text-left text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  النشاط التجاري
                </label>
                <select
                  value={activity}
                  onChange={(e) => setActivity(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  {DEFAULT_ACTIVITY_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  مدة التجربة (أيام)
                </label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={trialDays}
                  onChange={(e) => setTrialDays(Math.max(1, Number(e.target.value) || 14))}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm tabular-nums text-slate-900 dark:text-slate-100"
                />
              </div>
              {businessProfiles.length > 0 && (
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    ملف النشاط
                  </label>
                  <select
                    value={businessProfileId}
                    onChange={(e) => setBusinessProfileId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  >
                    {businessProfiles.map((bp) => (
                      <option key={bp.id} value={bp.id}>
                        {bp.shortName}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  رقم الهاتف (اختياري)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="010..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm font-mono text-left text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 cursor-pointer">
              <input
                type="checkbox"
                checked={includeDemoData}
                onChange={(e) => setIncludeDemoData(e.target.checked)}
                data-testid="quick-trial-demo-data"
                className="mt-0.5 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
              />
              <div>
                <div className="font-extrabold text-emerald-900 dark:text-emerald-200">
                  تضمين بيانات تجريبية جاهزة
                </div>
                <div className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80">
                  يجهز أصنافاً وعملاء وفواتير تجريبية لتجربة نقطة البيع والتقارير فوراً (إزالة التحديد تبدأ متجراً فارغاً).
                </div>
              </div>
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={busy}
                onClick={resetAndClose}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={busy}
                data-testid="quick-trial-submit-btn"
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {busy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <UserPlus className="w-4 h-4" />
                )}
                <span>{busy ? 'جاري الإنشاء...' : 'إنشاء العميل التجريبي الآن'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
