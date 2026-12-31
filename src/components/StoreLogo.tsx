import React from 'react';
import { useI18n } from '../i18n/I18nContext';

interface StoreLogoProps {
  className?: string;
  logoUrl?: string;
}

export const StoreLogo: React.FC<StoreLogoProps> = ({
  className = 'w-10 h-10',
  logoUrl,
}) => {
  const { t } = useI18n();
  if (logoUrl) {
    return (
      <img
        src={logoUrl}
        alt={t('sharedUi.storeLogoAlt')}
        className={`${className} object-contain rounded-lg`}
      />
    );
  }

  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Roof in Royal Blue */}
      <path
        d="M6 22L24 7L42 22"
        stroke="#2563EB"
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* House body */}
      <path
        d="M11 21V38C11 39.6569 12.3431 41 14 41H34C35.6569 41 37 39.6569 37 38V21"
        fill="#EFF6FF"
        stroke="#1D4ED8"
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      {/* Emerald Green Tool Accent */}
      <rect x="15" y="23" width="18" height="14" rx="3" fill="#10B981" />
      {/* Crossed Wrench / Ruler */}
      <path
        d="M20 26L28 34M28 26L20 34"
        stroke="#FFFFFF"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="24" cy="30" r="2.2" fill="#FFFFFF" />
    </svg>
  );
};
