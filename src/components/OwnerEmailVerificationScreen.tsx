import React, { useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Loader2,
  LogOut,
  MailCheck,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import {
  reauthenticateWithPopup,
  reload,
  sendEmailVerification,
} from 'firebase/auth';
import { getFirebaseAuthActionCodeSettings } from '../config/appConfig';
import { auth, googleProvider } from '../firebase';
import { PublicBrandingProjection } from '../types/platform';
import { StoreSettings } from '../types/store';
import { UnifiedBluePortalLayout } from './UnifiedBluePortalLayout';
import { formatGoogleAuthError } from '../utils/errorMessages';

interface OwnerEmailVerificationScreenProps {
  settings: StoreSettings;
  publicBranding?: PublicBrandingProjection;
  email: string;
  darkMode?: boolean;
  onToggleDarkMode?: () => void;
  onVerified: () => void;
  onSignOut: () => void;
}

export const OwnerEmailVerificationScreen: React.FC<
  OwnerEmailVerificationScreenProps
> = ({
  settings,
  publicBranding,
  email,
  darkMode = false,
  onToggleDarkMode,
  onVerified,
  onSignOut,
}) => {
  const [busyAction, setBusyAction] = useState<
    'send' | 'refresh' | 'google' | null
  >(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);

  const handleSendVerification = async () => {
    const user = auth.currentUser;
    if (!user || busyAction) return;
    setBusyAction('send');
    setFeedback(null);
    try {
      await sendEmailVerification(
        user,
        getFirebaseAuthActionCodeSettings({ login: '1' })
      );
      setFeedback({
        type: 'success',
        message:
          'تم إرسال رابط التوثيق إلى بريدك الإلكتروني بنجاح. افتح الرسالة (وتفقد البريد غير المرغوب فيه Spam) ثم اضغط زر «لقد وثّقت البريد — تحديث الدخول».',
      });
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/too-many-requests') {
        setFeedback({
          type: 'error',
          message:
            'تم إرسال عدة طلبات توثيق خلال فترة قصيرة. انتظر دقائق قليلة أو تحقق من صندوق الوارد لديك.',
        });
      } else {
        setFeedback({
          type: 'error',
          message:
            'تعذر إرسال رابط التوثيق حالياً. تأكد من الاتصال بالإنترنت ثم حاول مرة أخرى.',
        });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleRefreshStatus = async () => {
    const user = auth.currentUser;
    if (!user || busyAction) return;
    setBusyAction('refresh');
    setFeedback(null);
    try {
      await reload(user);
      await user.getIdToken(true);
      if (auth.currentUser?.emailVerified) {
        setFeedback({
          type: 'success',
          message: 'تم توثيق بريدك بنجاح! جاري نقلك الآن...',
        });
        onVerified();
      } else {
        setFeedback({
          type: 'info',
          message:
            'البريد لم يُوثَّق بعد في Firebase Auth. اضغط الرابط المرسل إلى بريدك أولاً ثم أعد الضغط هنا.',
        });
      }
    } catch {
      setFeedback({
        type: 'error',
        message: 'تعذر تحديث حالة الحساب حالياً. يرجى المحاولة مرة أخرى.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleVerifyWithGoogle = async () => {
    const user = auth.currentUser;
    if (!user || busyAction) return;
    setBusyAction('google');
    setFeedback(null);
    try {
      await reauthenticateWithPopup(user, googleProvider);
      await reload(user);
      await user.getIdToken(true);
      if (auth.currentUser?.emailVerified) {
        setFeedback({
          type: 'success',
          message: 'تم تأكيد وتوثيق الحساب عبر Google بنجاح! جاري الدخول...',
        });
        onVerified();
      } else {
        setFeedback({
          type: 'info',
          message:
            'تم تسجيل الدخول عبر Google لكن حالة البريد في Firebase لا تزال غير موثّقة. اضغط «إرسال رابط التوثيق إلى بريدي» لتأكيدها نهائياً.',
        });
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      const isCancelled =
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request';
      setFeedback({
        type: isCancelled ? 'info' : 'error',
        message: formatGoogleAuthError(
          err,
          'تعذر التوثيق عبر Google حالياً. يمكنك استخدام زر إرسال رابط التوثيق إلى البريد.'
        ),
      });
    } finally {
      setBusyAction(null);
    }
  };

  const displayStoreName = publicBranding?.storeName || settings.storeName;
  const displaySubtitle =
    publicBranding?.storeSubtitle || settings.storeSubtitle;
  const displayLogo =
    publicBranding?.logoUrl !== undefined
      ? publicBranding.logoUrl
      : settings.logoUrl;

  return (
    <UnifiedBluePortalLayout
      storeName={displayStoreName}
      storeSubtitle={displaySubtitle}
      logoUrl={displayLogo}
      showLogo={publicBranding ? publicBranding.showLogoLogin !== false : true}
      publicBranding={publicBranding}
      topHintLabel="توثيق بريد المالك"
      darkMode={darkMode}
      onToggleDarkMode={onToggleDarkMode}
      roleAttr="dialog"
      ariaLabel="توثيق بريد المالك مطلوب"
    >
      <div className="space-y-4 text-xs" data-testid="owner-email-verification-screen">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 flex items-center justify-center shrink-0">
            <MailCheck className="w-5 h-5 text-amber-600 dark:text-amber-400" />
          </div>
          <div>
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              يلزم توثيق البريد الإلكتروني أولاً
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              حمايةً للوحة المالك وقاعدة البيانات، لا تسمح قواعد الأمان بفتح البيانات قبل تأكيد ملكية البريد الإلكتروني في Firebase Auth (حالته الحالية غير موثّق).
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 px-3 py-2.5 flex items-center justify-between gap-2">
          <div>
            <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
              الحساب المسجّل حالياً
            </div>
            <div
              dir="ltr"
              className="text-xs font-mono font-extrabold text-slate-900 dark:text-white mt-0.5 text-right"
            >
              {email}
            </div>
          </div>
          <span className="px-2 py-1 rounded-lg bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 text-[10px] font-extrabold shrink-0">
            غير موثّق
          </span>
        </div>

        {feedback && (
          <div
            role="alert"
            className={`rounded-xl border p-3 text-[11px] font-bold leading-relaxed flex items-start gap-2 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                : feedback.type === 'error'
                  ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200'
                  : 'bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-200'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}

        <div className="space-y-2 pt-1">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleSendVerification()}
            data-testid="owner-send-verification-btn"
            className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            {busyAction === 'send' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <MailCheck className="w-4 h-4" />
            )}
            <span>
              {busyAction === 'send'
                ? 'جاري إرسال رابط التوثيق...'
                : 'إرسال رابط التوثيق إلى بريدي'}
            </span>
          </button>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleRefreshStatus()}
            data-testid="owner-refresh-verification-btn"
            className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            {busyAction === 'refresh' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <RefreshCw className="w-4 h-4" />
            )}
            <span>لقد وثّقت البريد — تحديث الدخول</span>
          </button>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleVerifyWithGoogle()}
            data-testid="owner-verify-via-google-btn"
            className="w-full py-2 px-4 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-600 font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            {busyAction === 'google' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Cloud className="w-4 h-4 text-slate-500" />
            )}
            <span>إعادة التأكيد عبر Google</span>
          </button>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={onSignOut}
            className="w-full py-2 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>تسجيل الخروج</span>
          </button>
        </div>
      </div>
    </UnifiedBluePortalLayout>
  );
};
