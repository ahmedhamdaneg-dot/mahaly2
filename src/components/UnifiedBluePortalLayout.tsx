import React from 'react';
import {
  Moon,
  Phone,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { PublicBrandingProjection } from '../types/platform';
import {
  migrateLegacyStoreSubtitle,
} from '../utils/loginAndSectors';
import { StoreLogo } from './StoreLogo';
import { CompactLanguageSwitcher, useI18n } from '../i18n';

interface UnifiedBluePortalLayoutProps {
  storeName: string;
  storeSubtitle: string;
  logoUrl?: string;
  showLogo?: boolean;
  publicBranding?: PublicBrandingProjection;
  topHintLabel?: string;
  darkMode?: boolean;
  onToggleDarkMode?: () => void;
  children: React.ReactNode;
  fixedOverlay?: boolean;
  roleAttr?: 'dialog';
  ariaLabel?: string;
}

export const UnifiedBluePortalLayout: React.FC<UnifiedBluePortalLayoutProps> = ({
  storeName,
  storeSubtitle,
  logoUrl,
  showLogo = true,
  publicBranding,
  topHintLabel,
  darkMode = false,
  onToggleDarkMode,
  children,
  fixedOverlay = false,
  roleAttr,
  ariaLabel,
}) => {
  const { dir, t } = useI18n();
  const customHex = publicBranding?.customPrimaryHex?.trim();
  const loginBgUrl = publicBranding?.loginBackgroundUrl?.trim();
  const footerCopyright = publicBranding?.footerCopyright;
  const supportPhone = publicBranding?.supportPhone;
  const supportWhatsapp = publicBranding?.supportWhatsapp;

  const effectiveSubtitle = migrateLegacyStoreSubtitle(storeSubtitle);

  const backgroundStyle: React.CSSProperties = loginBgUrl
    ? {
        backgroundImage: darkMode
          ? `linear-gradient(135deg, rgba(2, 6, 23, 0.92), rgba(15, 23, 42, 0.9)), url(${loginBgUrl})`
          : `linear-gradient(135deg, rgba(15, 41, 109, 0.88), rgba(29, 78, 216, 0.84)), url(${loginBgUrl})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }
    : darkMode
      ? {
          background:
            'linear-gradient(135deg, #020617 0%, #0F172A 55%, #0C1E4D 100%)',
        }
      : customHex
        ? {
            background: `linear-gradient(135deg, ${customHex} 0%, #1D4ED8 55%, #0F2359 100%)`,
          }
        : {
            background:
              'linear-gradient(135deg, #1E3A8A 0%, #1D4ED8 50%, #0F2666 100%)',
          };

  return (
    <div
      dir={dir}
      role={roleAttr}
      aria-modal={roleAttr === 'dialog' ? true : undefined}
      aria-label={ariaLabel}
      style={backgroundStyle}
      className={`${
        fixedOverlay ? 'fixed inset-0 z-[100]' : 'min-h-screen w-full'
      } ${darkMode ? 'dark' : ''} overflow-y-auto overflow-x-hidden text-white relative flex flex-col justify-between`}
    >
      {/* Subtle Blueprint Grid Overlay */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-30"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.08) 1px, transparent 1px)',
          backgroundSize: '36px 36px',
        }}
      />

      {/* Quiet Top Bar */}
      <header className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 pt-4 pb-2 flex items-center justify-between gap-3 text-xs text-blue-100/90">
        <div className="flex items-center gap-2 font-bold min-w-0">
          <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" />
          <span className="truncate">{storeName}</span>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          {topHintLabel && (
            <div className="hidden sm:block text-[11px] font-bold text-blue-100/85 truncate">
              {topHintLabel}
            </div>
          )}
          <CompactLanguageSwitcher variant="light" />
          {onToggleDarkMode && (
            <button
              type="button"
              onClick={onToggleDarkMode}
              data-testid="login-dark-mode-toggle"
              aria-label={darkMode ? t('header.lightMode') : t('header.darkMode')}
              title={darkMode ? t('header.lightMode') : t('header.darkMode')}
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-white transition-colors cursor-pointer"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 py-5 sm:py-6 flex-1 flex items-center justify-center">
        <section className="flex flex-col items-center gap-4 w-full">
          {/* Compact logo/brand header */}
          <div className="flex items-center justify-center gap-3 w-full max-w-md px-1">
            {showLogo && (
              <div className="w-12 h-12 rounded-xl bg-white p-1.5 shadow-lg flex items-center justify-center shrink-0">
                <StoreLogo className="w-9 h-9" logoUrl={logoUrl} />
              </div>
            )}
            <div className="min-w-0">
              <h1 className="text-xl font-black text-white leading-tight truncate">
                {storeName}
              </h1>
              <p className="text-xs text-blue-100/85 font-medium truncate">
                {effectiveSubtitle}
              </p>
            </div>
          </div>

          <div className="w-full max-w-md bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-2xl border border-white/25 dark:border-slate-700/80 shadow-2xl overflow-hidden">
            {children}
          </div>
        </section>
      </main>

      {/* Subtle Footer */}
      <footer className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 py-4 flex flex-wrap items-center justify-between gap-3 text-[11px] text-blue-100/80 border-t border-white/10">
        <div>{footerCopyright || `${storeName} © ${new Date().getFullYear()}`}</div>
        {(supportPhone || supportWhatsapp) && (
          <div className="flex flex-wrap items-center gap-3">
            {supportPhone && (
              <a
                href={`tel:${supportPhone}`}
                className="inline-flex items-center gap-1 font-bold text-white hover:text-blue-200 transition-colors"
              >
                <Phone className="w-3.5 h-3.5" />
                <span dir="ltr">{supportPhone}</span>
              </a>
            )}
            {supportPhone && supportWhatsapp && (
              <span aria-hidden="true" className="text-white/40">
                ·
              </span>
            )}
            {supportWhatsapp && (
              <a
                href={`https://wa.me/${supportWhatsapp.replace(/[^0-9]/g, '')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-emerald-300 hover:text-emerald-200 transition-colors"
              >
                {t('auth.supportWhatsapp')}
              </a>
            )}
          </div>
        )}
      </footer>
    </div>
  );
};
