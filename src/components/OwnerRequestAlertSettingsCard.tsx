import React, { useEffect, useState } from 'react';
import { Bell, BellRing, CheckCircle2, Play, Volume2, VolumeX, AlertCircle } from 'lucide-react';
import {
  BrowserNotificationPermissionState,
  getBrowserNotificationPermission,
  OwnerRequestAlertPrefs,
  requestOwnerBrowserNotificationPermission,
} from '../utils/ownerRequestAlerts';

export interface OwnerRequestAlertSettingsCardProps {
  prefs: OwnerRequestAlertPrefs;
  onChangePrefs: (next: OwnerRequestAlertPrefs) => void;
  onTestAlert: () => void;
  onNotify?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const OwnerRequestAlertSettingsCard: React.FC<
  OwnerRequestAlertSettingsCardProps
> = ({ prefs, onChangePrefs, onTestAlert, onNotify }) => {
  const [permission, setPermission] = useState<BrowserNotificationPermissionState>(
    () => getBrowserNotificationPermission()
  );
  const [requesting, setRequesting] = useState(false);

  useEffect(() => {
    setPermission(getBrowserNotificationPermission());
  }, []);

  const handleRequestPermission = async () => {
    setRequesting(true);
    try {
      const next = await requestOwnerBrowserNotificationPermission();
      setPermission(next);
      if (next === 'granted') {
        onChangePrefs({ ...prefs, browserNotificationsEnabled: true });
        onNotify?.('تم تفعيل إشعارات المتصفح لطلبات الاشتراك الجديدة.', 'success');
      } else if (next === 'denied') {
        onNotify?.(
          'المتصفح حظر الإشعارات. يمكنك السماح بها من إعدادات الموقع في شريط العنوان.',
          'error'
        );
      } else if (next === 'unsupported') {
        onNotify?.('هذا المتصفح لا يدعم إشعارات النظام.', 'info');
      }
    } finally {
      setRequesting(false);
    }
  };

  const volumePct = Math.round((prefs.volume ?? 0.6) * 100);

  return (
    <div
      data-testid="owner-request-alert-settings-card"
      className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 text-xs lg:col-span-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 font-extrabold text-sm text-slate-900 dark:text-slate-100">
          <BellRing className="w-4 h-4 text-rose-600" />
          <span>إعدادات تنبيهات طلبات الاشتراك الفورية (للمالك فقط)</span>
        </div>

        <button
          type="button"
          onClick={onTestAlert}
          data-testid="owner-test-request-alert-btn"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs cursor-pointer transition-colors"
        >
          <Play className="w-3.5 h-3.5" />
          <span>اختبار التنبيه</span>
        </button>
      </div>

      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
        تصدر التنبيهات تلقائياً عند وصول طلب اشتراك جديد من الصفحة العامة فقط، ولا تُشغَّل للطلبات القديمة أو لأي حساب آخر غير المالك الموثّق.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {/* Sound toggle */}
        <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 cursor-pointer">
          <div className="flex items-center gap-2 min-w-0">
            {prefs.soundEnabled ? (
              <Volume2 className="w-4 h-4 text-blue-600 shrink-0" />
            ) : (
              <VolumeX className="w-4 h-4 text-slate-400 shrink-0" />
            )}
            <div>
              <div className="font-extrabold text-slate-900 dark:text-slate-100">
                صوت التنبيه
              </div>
              <div className="text-[10px] text-slate-500">
                نغمة قصيرة لطيفة مرة واحدة لكل طلب
              </div>
            </div>
          </div>
          <input
            type="checkbox"
            checked={prefs.soundEnabled}
            onChange={(e) =>
              onChangePrefs({ ...prefs, soundEnabled: e.target.checked })
            }
            data-testid="owner-alert-sound-toggle"
            className="w-4 h-4 rounded text-blue-600 shrink-0"
          />
        </label>

        {/* Toast toggle */}
        <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 cursor-pointer">
          <div className="flex items-center gap-2 min-w-0">
            <BellRing className="w-4 h-4 text-rose-600 shrink-0" />
            <div>
              <div className="font-extrabold text-slate-900 dark:text-slate-100">
                الإشعار المنبثق (Toast)
              </div>
              <div className="text-[10px] text-slate-500">
                يظهر أعلى الشاشة بزر فتح الطلب وواتساب
              </div>
            </div>
          </div>
          <input
            type="checkbox"
            checked={prefs.toastEnabled}
            onChange={(e) =>
              onChangePrefs({ ...prefs, toastEnabled: e.target.checked })
            }
            data-testid="owner-alert-toast-toggle"
            className="w-4 h-4 rounded text-blue-600 shrink-0"
          />
        </label>

        {/* Browser Notifications toggle */}
        <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 cursor-pointer">
          <div className="flex items-center gap-2 min-w-0">
            <Bell className="w-4 h-4 text-emerald-600 shrink-0" />
            <div>
              <div className="font-extrabold text-slate-900 dark:text-slate-100">
                إشعارات المتصفح
              </div>
              <div className="text-[10px] text-slate-500">
                عند وجود التطبيق في تبويب خلفي
              </div>
            </div>
          </div>
          <input
            type="checkbox"
            checked={prefs.browserNotificationsEnabled}
            onChange={(e) =>
              onChangePrefs({
                ...prefs,
                browserNotificationsEnabled: e.target.checked,
              })
            }
            data-testid="owner-alert-browser-toggle"
            className="w-4 h-4 rounded text-blue-600 shrink-0"
          />
        </label>
      </div>

      {/* Volume + Browser permission action */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div className="flex-1 max-w-sm space-y-1.5">
          <div className="flex items-center justify-between font-bold text-slate-700 dark:text-slate-300">
            <label htmlFor="owner-alert-volume-slider">مستوى الصوت</label>
            <span className="tabular-nums text-blue-600 dark:text-blue-400">
              {volumePct}%
            </span>
          </div>
          <input
            id="owner-alert-volume-slider"
            data-testid="owner-alert-volume-slider"
            type="range"
            min={0}
            max={100}
            step={5}
            value={volumePct}
            disabled={!prefs.soundEnabled}
            onChange={(e) =>
              onChangePrefs({
                ...prefs,
                volume: Math.max(0, Math.min(1, Number(e.target.value) / 100)),
              })
            }
            className="w-full accent-blue-600 disabled:opacity-40 cursor-pointer"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {permission === 'granted' ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-bold">
              <CheckCircle2 className="w-4 h-4" />
              <span>إشعارات المتصفح مفعّلة</span>
            </span>
          ) : permission === 'denied' ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 font-bold">
              <AlertCircle className="w-4 h-4" />
              <span>الإشعارات محظورة من إعدادات المتصفح</span>
            </span>
          ) : permission === 'unsupported' ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold">
              المتصفح الحالي لا يدعم إشعارات النظام
            </span>
          ) : (
            <button
              type="button"
              disabled={requesting}
              onClick={() => void handleRequestPermission()}
              data-testid="owner-enable-browser-notifications-btn"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold cursor-pointer transition-colors"
            >
              <Bell className="w-4 h-4" />
              <span>{requesting ? 'جاري طلب الإذن...' : 'تفعيل إشعارات الطلبات'}</span>
            </button>
          )}
        </div>
      </div>

      <div className="rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 px-3 py-2 text-[11px] text-slate-600 dark:text-slate-300">
        <strong>التنبيه خارج التطبيق (عند الإغلاق):</strong> تم تجهيز دالة السحابة{' '}
        <span dir="ltr" className="font-mono font-bold">
          onSubscriptionRequestCreated
        </span>{' '}
        لإرسال بريد إلكتروني تلقائي عند وصول أي طلب جديد بحد أقصى{' '}
        <strong>5 إشعارات في الدقيقة</strong> (يتطلب تفعيل خطة Blaze ومفاتيح الإرسال في Secret Manager أو إضافة Trigger Email).
      </div>
    </div>
  );
};
