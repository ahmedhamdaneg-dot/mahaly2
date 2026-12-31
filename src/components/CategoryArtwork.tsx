import React from 'react';
import { CategoryId } from '../types/store';

export const CategoryArtwork: React.FC<{
  category: CategoryId;
  className?: string;
}> = ({ category, className = 'w-16 h-16' }) => {
  switch (category) {
    case 'plumbing':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="cat-plumb" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#3B82F6" />
              <stop offset="100%" stopColor="#1D4ED8" />
            </linearGradient>
          </defs>
          <rect width="64" height="64" rx="16" fill="url(#cat-plumb)" />
          <path
            d="M14 26H30C33.3137 26 36 28.6863 36 32V46H26V36H14V26Z"
            fill="#E2E8F0"
            stroke="#0F172A"
            strokeWidth="1.5"
          />
          <rect x="11" y="23" width="5" height="16" rx="2" fill="#F8FAFC" stroke="#0F172A" strokeWidth="1.5" />
          <rect x="23" y="44" width="16" height="5" rx="2" fill="#F8FAFC" stroke="#0F172A" strokeWidth="1.5" />
          <path
            d="M42 18C42 18 48 25 48 29C48 32.3137 45.3137 35 42 35C38.6863 35 36 32.3137 36 29C36 25 42 18 42 18Z"
            fill="#BAE6FD"
            stroke="#0284C7"
            strokeWidth="1.5"
          />
        </svg>
      );

    case 'electrical':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="cat-elec" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#34D399" />
              <stop offset="100%" stopColor="#059669" />
            </linearGradient>
          </defs>
          <rect width="64" height="64" rx="16" fill="url(#cat-elec)" />
          {/* Light bulb */}
          <path
            d="M40 16C34.4772 16 30 20.4772 30 26C30 29.5 31.8 32.6 34.5 34.4V38H45.5V34.4C48.2 32.6 50 29.5 50 26C50 20.4772 45.5228 16 40 16Z"
            fill="#FEF08A"
            stroke="#1E293B"
            strokeWidth="1.6"
          />
          <rect x="35.5" y="38" width="9" height="5" rx="1.5" fill="#CBD5E1" stroke="#1E293B" strokeWidth="1.4" />
          {/* Plug */}
          <rect x="13" y="25" width="12" height="12" rx="3" fill="#F8FAFC" stroke="#1E293B" strokeWidth="1.6" />
          <path d="M16 20V25M22 20V25" stroke="#1E293B" strokeWidth="2.2" strokeLinecap="round" />
          <path
            d="M19 37V44C19 46.2091 20.7909 48 23 48H35"
            stroke="#064E3B"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'painting':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="cat-paint" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#1D4ED8" />
            </linearGradient>
          </defs>
          <rect width="64" height="64" rx="16" fill="url(#cat-paint)" />
          {/* Roller */}
          <rect x="15" y="15" width="22" height="10" rx="3" fill="#FDE047" stroke="#1E293B" strokeWidth="1.5" />
          <path d="M37 20H42V29H26V36" stroke="#E2E8F0" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="23" y="36" width="6" height="13" rx="2" fill="#F59E0B" stroke="#1E293B" strokeWidth="1.4" />
          {/* Paint bucket */}
          <path d="M36 33H52L50 50H38L36 33Z" fill="#F8FAFC" stroke="#1E293B" strokeWidth="1.5" />
          <path d="M36 36C39 39 43 37 46 39C49 41 51 37 52 36" stroke="#38BDF8" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );

    case 'hardware':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="cat-hard" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#10B981" />
              <stop offset="100%" stopColor="#047857" />
            </linearGradient>
          </defs>
          <rect width="64" height="64" rx="16" fill="url(#cat-hard)" />
          {/* Anvil */}
          <path
            d="M14 34H48L44 40H39V46H44V50H20V46H25V40H19L14 34Z"
            fill="#CBD5E1"
            stroke="#0F172A"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          {/* Hammer */}
          <path d="M26 28L38 16" stroke="#FEF3C7" strokeWidth="3.5" strokeLinecap="round" />
          <rect
            x="33"
            y="12"
            width="13"
            height="7"
            rx="1.5"
            transform="rotate(42 33 12)"
            fill="#E2E8F0"
            stroke="#0F172A"
            strokeWidth="1.5"
          />
          {/* Bolt */}
          <circle cx="20" cy="21" r="4" fill="#F8FAFC" stroke="#0F172A" strokeWidth="1.5" />
        </svg>
      );

    case 'carpentry':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="cat-carp" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#3B82F6" />
              <stop offset="100%" stopColor="#1E40AF" />
            </linearGradient>
          </defs>
          <rect width="64" height="64" rx="16" fill="url(#cat-carp)" />
          {/* Wood plank */}
          <rect x="26" y="34" width="26" height="12" rx="2" fill="#FDBA74" stroke="#7C2D12" strokeWidth="1.5" />
          <path d="M30 39H48M33 43H44" stroke="#C2410C" strokeWidth="1.4" strokeLinecap="round" />
          {/* Hand Saw */}
          <path
            d="M14 36L38 14L44 20L20 42L17 39L14 36Z"
            fill="#E2E8F0"
            stroke="#0F172A"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <rect
            x="36"
            y="12"
            width="10"
            height="8"
            rx="2"
            transform="rotate(45 36 12)"
            fill="#F97316"
            stroke="#0F172A"
            strokeWidth="1.5"
          />
        </svg>
      );

    case 'tools':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="cat-tools" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#10B981" />
              <stop offset="100%" stopColor="#0F766E" />
            </linearGradient>
          </defs>
          <rect width="64" height="64" rx="16" fill="url(#cat-tools)" />
          {/* Wrench */}
          <path
            d="M21 15C18 15 16 17 16 20C16 22.5 17.6 24.4 19.5 25L18 46C18 47.6 19.4 49 21 49C22.6 49 24 47.6 24 46L22.5 25C24.4 24.4 26 22.5 26 20C26 17 24 15 21 15Z"
            fill="#E2E8F0"
            stroke="#0F172A"
            strokeWidth="1.5"
          />
          {/* Toolbox */}
          <rect x="28" y="29" width="23" height="17" rx="3" fill="#FB923C" stroke="#0F172A" strokeWidth="1.5" />
          <path d="M35 29V25C35 23.9 35.9 23 37 23H42C43.1 23 44 23.9 44 25V29" stroke="#0F172A" strokeWidth="1.8" />
          <path d="M28 36H51" stroke="#0F172A" strokeWidth="1.5" />
          <rect x="37.5" y="34" width="4" height="4" rx="1" fill="#FDE047" stroke="#0F172A" strokeWidth="1.2" />
        </svg>
      );
  }
};
