import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWA';
import { useI18n } from '../i18n/I18nContext';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
}) => {
  const { t, dir } = useI18n();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3.5 py-2 text-xs'
        }`}
        title={t('pwa.installTitle')}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{t('pwa.installBtn')}</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className={`inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50/70 hover:bg-blue-100 text-blue-800 font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3.5 py-2 text-xs'
        }`}
        title={t('pwa.installPwaTitle')}
      >
        <Smartphone className="w-3.5 h-3.5 shrink-0" />
        <span>{compact ? t('pwa.compactLabel') : t('pwa.fullLabel')}</span>
      </button>

      {showGuide && (
        <div
          dir={dir}
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-blue-100 shadow-2xl w-full max-w-md p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 font-extrabold text-slate-900 text-sm">
                <Smartphone className="w-4 h-4 text-blue-600" />
                <span>{t('pwa.guideTitle')}</span>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label={t('common.close')}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2 text-slate-700 leading-relaxed list-decimal ps-4">
                <li>
                  {t('pwa.ios1Pre')} <strong>{t('pwa.ios1Strong')}</strong> {t('pwa.ios1Post')}
                </li>
                <li>
                  {t('pwa.ios2Pre')} <strong>{t('pwa.ios2Strong')}</strong>.
                </li>
                <li>{t('pwa.ios3')}</li>
              </ol>
            ) : (
              <ol className="space-y-2 text-slate-700 leading-relaxed list-decimal ps-4">
                <li>
                  {t('pwa.desk1Pre')} <strong>{t('pwa.desk1Strong')}</strong>.
                </li>
                <li>
                  {t('pwa.desk2Pre')} <strong>{t('pwa.desk2Strong')}</strong>.
                </li>
                <li>{t('pwa.desk3')}</li>
              </ol>
            )}

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl cursor-pointer"
              >
                {t('pwa.gotIt')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
