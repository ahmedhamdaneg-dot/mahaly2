import React from 'react';
import { ProductArtwork } from '../types/store';

export const ProductArtworkIcon: React.FC<{
  artwork: ProductArtwork;
  className?: string;
}> = ({ artwork, className = 'w-12 h-12' }) => {
  switch (artwork) {
    case 'pvc_pipe':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <rect width="64" height="64" rx="12" fill="#F8FAFC" />
          <path d="M12 36L46 16L54 28L20 48L12 36Z" fill="#CBD5E1" stroke="#64748B" strokeWidth="1.6" />
          <ellipse cx="16" cy="42" rx="5.5" ry="7.5" transform="rotate(-31 16 42)" fill="#94A3B8" stroke="#475569" strokeWidth="1.6" />
          <ellipse cx="16" cy="42" rx="3" ry="4.5" transform="rotate(-31 16 42)" fill="#334155" />
          <path d="M19 35L45 20" stroke="#F1F5F9" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'wire_coil':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <rect width="64" height="64" rx="12" fill="#FEF2F2" />
          <ellipse cx="32" cy="34" rx="20" ry="13" fill="#DC2626" stroke="#991B1B" strokeWidth="1.6" />
          <ellipse cx="32" cy="31" rx="20" ry="13" fill="#EF4444" stroke="#991B1B" strokeWidth="1.6" />
          <ellipse cx="32" cy="28" rx="18" ry="11" fill="#F87171" stroke="#B91C1C" strokeWidth="1.4" />
          <ellipse cx="32" cy="28" rx="9" ry="5" fill="#FEF2F2" stroke="#991B1B" strokeWidth="1.5" />
          <path d="M50 32C54 34 55 40 50 43" stroke="#DC2626" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );

    case 'paint_bucket':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <rect width="64" height="64" rx="12" fill="#EFF6FF" />
          <path d="M18 22H46L43 50H21L18 22Z" fill="#E2E8F0" stroke="#334155" strokeWidth="1.6" />
          <rect x="16" y="18" width="32" height="5" rx="2" fill="#1D4ED8" stroke="#1E3A8A" strokeWidth="1.4" />
          <rect x="21" y="29" width="22" height="14" rx="2" fill="#2563EB" />
          <path d="M25 36H39" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M18 23C14 28 15 38 20 40" stroke="#475569" strokeWidth="1.6" strokeLinecap="round" fill="none" />
        </svg>
      );

    case 'faucet':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <rect width="64" height="64" rx="12" fill="#F1F5F9" />
          <rect x="27" y="42" width="12" height="8" rx="2" fill="#94A3B8" stroke="#334155" strokeWidth="1.5" />
          <path
            d="M33 42V26C33 19 25 16 19 20C15 22.5 14 27 14 30H20C20 27 22 24 25 24C27.5 24 29 26 29 28V42"
            fill="#CBD5E1"
            stroke="#334155"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <rect x="33" y="29" width="14" height="5" rx="2.5" fill="#E2E8F0" stroke="#334155" strokeWidth="1.5" />
          <circle cx="17" cy="34" r="1.5" fill="#38BDF8" />
          <circle cx="17" cy="39" r="1.5" fill="#38BDF8" />
        </svg>
      );

    case 'tape_measure':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <rect width="64" height="64" rx="12" fill="#ECFEFF" />
          <rect x="16" y="18" width="28" height="26" rx="8" fill="#0D9488" stroke="#134E4A" strokeWidth="1.6" />
          <circle cx="30" cy="31" r="7" fill="#1E293B" />
          <circle cx="30" cy="31" r="3" fill="#FACC15" />
          <path d="M40 39H53V45H30" fill="#FDE047" stroke="#854D0E" strokeWidth="1.4" />
          <path d="M44 39V42M48 39V42" stroke="#854D0E" strokeWidth="1.2" />
        </svg>
      );

    case 'door_hinge':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <rect width="64" height="64" rx="12" fill="#F8FAFC" />
          <rect x="16" y="14" width="14" height="36" rx="2" fill="#CBD5E1" stroke="#475569" strokeWidth="1.5" />
          <rect x="34" y="14" width="14" height="36" rx="2" fill="#E2E8F0" stroke="#475569" strokeWidth="1.5" />
          <rect x="29" y="12" width="6" height="40" rx="2" fill="#94A3B8" stroke="#334155" strokeWidth="1.5" />
          <circle cx="22" cy="21" r="2" fill="#475569" />
          <circle cx="22" cy="32" r="2" fill="#475569" />
          <circle cx="22" cy="43" r="2" fill="#475569" />
          <circle cx="42" cy="21" r="2" fill="#475569" />
          <circle cx="42" cy="32" r="2" fill="#475569" />
          <circle cx="42" cy="43" r="2" fill="#475569" />
        </svg>
      );

    case 'socket_switch':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <rect width="64" height="64" rx="12" fill="#F8FAFC" />
          <rect x="14" y="14" width="36" height="36" rx="5" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.8" />
          <circle cx="32" cy="32" r="10" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="1.5" />
          <circle cx="28" cy="32" r="2.2" fill="#1E293B" />
          <circle cx="36" cy="32" r="2.2" fill="#1E293B" />
        </svg>
      );

    case 'screw_box':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <rect width="64" height="64" rx="12" fill="#F1F5F9" />
          <path d="M16 24L22 24L22 44L19 49L16 44Z" fill="#94A3B8" stroke="#334155" strokeWidth="1.4" />
          <rect x="14" y="20" width="10" height="4" rx="1" fill="#64748B" stroke="#334155" strokeWidth="1.4" />
          <path d="M29 20L35 20L35 42L32 47L29 42Z" fill="#CBD5E1" stroke="#334155" strokeWidth="1.4" />
          <rect x="27" y="16" width="10" height="4" rx="1" fill="#64748B" stroke="#334155" strokeWidth="1.4" />
          <path d="M42 26L48 26L48 45L45 50L42 45Z" fill="#94A3B8" stroke="#334155" strokeWidth="1.4" />
          <rect x="40" y="22" width="10" height="4" rx="1" fill="#64748B" stroke="#334155" strokeWidth="1.4" />
        </svg>
      );

    case 'paint_roller':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <rect width="64" height="64" rx="12" fill="#EFF6FF" />
          <rect x="14" y="15" width="28" height="12" rx="4" fill="#FDE047" stroke="#CA8A04" strokeWidth="1.5" />
          <path d="M42 21H48V32H30V38" stroke="#64748B" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="26" y="38" width="8" height="14" rx="3" fill="#2563EB" stroke="#1E3A8A" strokeWidth="1.4" />
        </svg>
      );

    case 'wood_saw':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <rect width="64" height="64" rx="12" fill="#FFF7ED" />
          <path d="M12 42L44 16L49 24L17 48L14 45L12 42Z" fill="#CBD5E1" stroke="#475569" strokeWidth="1.5" />
          <rect x="40" y="13" width="12" height="9" rx="2" transform="rotate(42 40 13)" fill="#EA580C" stroke="#9A3412" strokeWidth="1.5" />
        </svg>
      );

    case 'power_drill':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <rect width="64" height="64" rx="12" fill="#EFF6FF" />
          <rect x="18" y="18" width="26" height="14" rx="4" fill="#2563EB" stroke="#1E3A8A" strokeWidth="1.5" />
          <path d="M44 23H54V27H44" fill="#94A3B8" stroke="#334155" strokeWidth="1.4" />
          <path d="M24 32L20 48H28L31 32" fill="#1E40AF" stroke="#1E3A8A" strokeWidth="1.5" />
          <rect x="17" y="46" width="15" height="5" rx="2" fill="#1E293B" />
        </svg>
      );

    case 'toolbox_wrench':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <rect width="64" height="64" rx="12" fill="#F0FDF4" />
          <rect x="14" y="24" width="36" height="24" rx="4" fill="#10B981" stroke="#065F46" strokeWidth="1.5" />
          <path d="M25 24V19C25 17.9 25.9 17 27 17H37C38.1 17 39 17.9 39 19V24" stroke="#065F46" strokeWidth="2" />
          <path d="M14 34H50" stroke="#065F46" strokeWidth="1.5" />
          <rect x="29" y="31" width="6" height="6" rx="1.5" fill="#FDE047" stroke="#065F46" strokeWidth="1.3" />
        </svg>
      );

    case 'pipe_valve':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <rect width="64" height="64" rx="12" fill="#FEFCE8" />
          <rect x="14" y="30" width="36" height="12" rx="3" fill="#F59E0B" stroke="#92400E" strokeWidth="1.5" />
          <rect x="27" y="23" width="10" height="8" fill="#D97706" stroke="#92400E" strokeWidth="1.4" />
          <path d="M20 20H46" stroke="#DC2626" strokeWidth="4.5" strokeLinecap="round" />
        </svg>
      );

    case 'led_bulb':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <rect width="64" height="64" rx="12" fill="#FEFCE8" />
          <path
            d="M32 13C24.8203 13 19 18.8203 19 26C19 30.4 21.2 34.3 24.5 36.6V41H39.5V36.6C42.8 34.3 45 30.4 45 26C45 18.8203 39.1797 13 32 13Z"
            fill="#FEF08A"
            stroke="#CA8A04"
            strokeWidth="1.6"
          />
          <rect x="26" y="41" width="12" height="8" rx="2" fill="#CBD5E1" stroke="#475569" strokeWidth="1.5" />
        </svg>
      );

    case 'wood_plank':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <rect width="64" height="64" rx="12" fill="#FFF7ED" />
          <rect x="12" y="20" width="40" height="12" rx="2" fill="#FDBA74" stroke="#9A3412" strokeWidth="1.5" />
          <rect x="12" y="34" width="40" height="12" rx="2" fill="#FB923C" stroke="#9A3412" strokeWidth="1.5" />
          <path d="M18 26H46M20 40H42" stroke="#9A3412" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );

    case 'hammer':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <rect width="64" height="64" rx="12" fill="#EFF6FF" />
          <path d="M22 48L40 24" stroke="#2563EB" strokeWidth="5" strokeLinecap="round" />
          <path d="M32 16L48 28L44 33L28 21Z" fill="#94A3B8" stroke="#334155" strokeWidth="1.5" />
        </svg>
      );

    case 'lock_padlock':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <rect width="64" height="64" rx="12" fill="#F1F5F9" />
          <path d="M22 28V22C22 16.4772 26.4772 12 32 12C37.5228 12 42 16.4772 42 22V28" stroke="#475569" strokeWidth="3.5" strokeLinecap="round" />
          <rect x="18" y="28" width="28" height="22" rx="4" fill="#F59E0B" stroke="#92400E" strokeWidth="1.6" />
          <circle cx="32" cy="38" r="3" fill="#78350F" />
        </svg>
      );
  }
};
