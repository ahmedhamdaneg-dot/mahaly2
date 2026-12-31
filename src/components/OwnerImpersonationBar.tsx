import React, { useEffect, useState } from 'react';
import {
  Clock,
  Eye,
  LogOut,
  Monitor,
  ShieldCheck,
  Smartphone,
  Tablet,
  Wrench,
} from 'lucide-react';
import {
  OwnerImpersonationMode,
  OwnerImpersonationSession,
  OwnerPreviewViewport,
} from '../types/impersonation';
import { CloudUser, UserRole } from '../types/store';
import {
  getImpersonationRemainingMinutes,
  IMPERSONATION_ROLE_LABELS,
} from '../utils/impersonation';

interface OwnerImpersonationBarProps {
  session: OwnerImpersonationSession;
  tenantUsers: CloudUser[];
  onSwitchMode: (mode: OwnerImpersonationMode) => void;
  onChangeViewAs: (role: UserRole, user?: CloudUser) => void;
  onChangeViewport: (viewport: OwnerPreviewViewport) => void;
  onExit: () => void;
}

export const OwnerImpersonationBar: React.FC<OwnerImpersonationBarProps> = ({
  session,
  tenantUsers,
  onSwitchMode,
  onChangeViewAs,
  onChangeViewport,
  onExit,
}) => {
  const [remainingMin, setRemainingMin] = useState<number>(() =>
    getImpersonationRemainingMinutes(session)
  );

  useEffect(() => {
    setRemainingMin(getImpersonationRemainingMinutes(session));
    const t = window.setInterval(() => {
      setRemainingMin(getImpersonationRemainingMinutes(session));
    }, 30_000);
    return () => window.clearInterval(t);
  }, [session.lastActivityMs]);

  const activeEmployees = tenantUsers.filter((u) => !u.deleted && u.role !== 'pending');
  const isSetup = session.mode === 'setup';
  const selectValue = session.viewAsUserUid
    ? `user:${session.viewAsUserUid}`
    : `role:${session.viewAsRole}`;

  return (
    <div
      dir="rtl"
      data-testid="owner-impersonation-bar"
      className={`sticky top-0 z-[100] px-3 sm:px-4 py-2 text-white shadow-md border-b flex flex-wrap items-center justify-between gap-2 text-xs ${
        isSetup
          ? 'bg-gradient-to-l from-amber-600 via-orange-600 to-rose-600 border-rose-700'
          : 'bg-gradient-to-l from-indigo-700 via-blue-700 to-slate-800 border-indigo-900'
      }`}
    >
      {/* Left: Client Identity & Current Mode */}
      <div className="flex flex-wrap items-center gap-2 min-w-0">
        <span className="inline-flex items-center gap-1.5 font-extrabold whitespace-nowrap">
          {isSetup ? <Wrench className="w-4 h-4 shrink-0" /> : <Eye className="w-4 h-4 shrink-0" />}
          <span>أنت داخل عميل:</span>
          <span className="underline decoration-white/50 truncate max-w-[180px]">
            {session.client.storeName}
          </span>
        </span>
        <span
          className={`px-2 py-0.5 rounded-md text-[10px] font-black border whitespace-nowrap ${
            isSetup
              ? 'bg-white/20 border-white/40 text-white'
              : 'bg-emerald-400/20 border-emerald-200/40 text-emerald-50'
          }`}
        >
          {isSetup ? 'وضع التجهيز (تعديل حقيقي)' : 'وضع المعاينة (قراءة فقط)'}
        </span>
        <span
          className="hidden md:inline-flex items-center gap-1 text-[10px] font-bold text-white/85 tabular-nums whitespace-nowrap"
          title="تنتهي الجلسة تلقائياً بعد 30 دقيقة خمول"
        >
          <Clock className="w-3 h-3" />
          <span>{remainingMin} د</span>
        </span>
      </div>

      {/* Right: Controls */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Mode Switcher */}
        <div className="inline-flex items-center bg-black/20 rounded-lg p-0.5 border border-white/15">
          <button
            type="button"
            data-testid="impersonation-mode-preview"
            onClick={() => onSwitchMode('preview')}
            className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer flex items-center gap-1 ${
              !isSetup
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-white/85 hover:text-white'
            }`}
          >
            <Eye className="w-3 h-3" />
            <span>معاينة</span>
          </button>
          <button
            type="button"
            data-testid="impersonation-mode-setup"
            onClick={() => onSwitchMode('setup')}
            className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer flex items-center gap-1 ${
              isSetup
                ? 'bg-white text-rose-700 shadow-xs'
                : 'text-white/85 hover:text-white'
            }`}
          >
            <Wrench className="w-3 h-3" />
            <span>تجهيز</span>
          </button>
        </div>

        {/* View As Role / Specific Employee */}
        <label className="inline-flex items-center gap-1.5 bg-black/20 border border-white/15 rounded-lg px-2 py-1 text-[11px] font-bold">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline whitespace-nowrap">شاهد كـ:</span>
          <select
            aria-label="شاهد كـ"
            data-testid="impersonation-view-as-select"
            value={selectValue}
            onChange={(e) => {
              const val = e.target.value;
              if (val.startsWith('user:')) {
                const uid = val.slice(5);
                const emp = activeEmployees.find((u) => u.uid === uid);
                if (emp && emp.role !== 'pending') {
                  onChangeViewAs(emp.role, emp);
                }
              } else if (val.startsWith('role:')) {
                const r = val.slice(5) as UserRole;
                onChangeViewAs(r, undefined);
              }
            }}
            className="bg-transparent text-white font-bold outline-none cursor-pointer max-w-[140px]"
          >
            {(['admin', 'accountant', 'cashier', 'warehouse'] as UserRole[]).map((role) => (
              <option key={role} value={`role:${role}`} className="text-slate-900 bg-white">
                {IMPERSONATION_ROLE_LABELS[role]}
              </option>
            ))}
            {activeEmployees.length > 0 && (
              <optgroup label="موظف محدد" className="text-slate-900 bg-white">
                {activeEmployees.map((emp) => (
                  <option
                    key={emp.uid}
                    value={`user:${emp.uid}`}
                    className="text-slate-900 bg-white"
                  >
                    {emp.fullName} ({IMPERSONATION_ROLE_LABELS[emp.role as UserRole] || emp.role})
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>

        {/* Viewport Switcher */}
        <div className="hidden sm:inline-flex items-center bg-black/20 rounded-lg p-0.5 border border-white/15">
          {(
            [
              { id: 'desktop', icon: Monitor, label: 'ديسكتوب' },
              { id: 'tablet', icon: Tablet, label: 'تابلت' },
              { id: 'mobile', icon: Smartphone, label: 'موبايل' },
            ] as const
          ).map((vp) => {
            const Icon = vp.icon;
            const active = session.viewport === vp.id;
            return (
              <button
                key={vp.id}
                type="button"
                title={vp.label}
                aria-label={vp.label}
                data-testid={`impersonation-viewport-${vp.id}`}
                onClick={() => onChangeViewport(vp.id)}
                className={`p-1 rounded-md transition cursor-pointer ${
                  active ? 'bg-white text-slate-900' : 'text-white/80 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
              </button>
            );
          })}
        </div>

        {/* Exit back to Owner Console */}
        <button
          type="button"
          data-testid="impersonation-exit-btn"
          onClick={onExit}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white text-slate-900 hover:bg-slate-100 text-[11px] font-extrabold transition cursor-pointer whitespace-nowrap shadow-xs"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>خروج للوحة التحكم</span>
        </button>
      </div>
    </div>
  );
};
