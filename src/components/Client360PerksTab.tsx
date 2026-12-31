import React, { useState } from 'react';
import {
  Bell,
  Crown,
  Gift,
  History,
  Layers,
  Undo2,
  Zap,
} from 'lucide-react';
import {
  Client360Record,
  PERK_CATALOG,
  PerkKey,
} from '../types/client360';
import { SaaSClientRecord } from '../types/marketing';
import {
  isPerkActiveOnDate,
  togglePerkWithHistory,
  undoPerkHistoryEntry,
} from '../utils/client360Helpers';
import { formatDateTimeArabic } from '../utils/formatters';

interface Client360PerksTabProps {
  client: SaaSClientRecord;
  record: Client360Record;
  actorName: string;
  trustedNowMs: number;
  onUpdateRecord: (
    next: Client360Record,
    auditAction: string,
    auditDetails: string,
    featureActivatedNotice?: string
  ) => Promise<void>;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const Client360PerksTab: React.FC<Client360PerksTabProps> = ({
  client,
  record,
  actorName,
  trustedNowMs,
  onUpdateRecord,
  onNotify,
}) => {
  const todayIso = new Date(trustedNowMs).toISOString().slice(0, 10);
  const [notifyOnToggle, setNotifyOnToggle] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const handleToggle = async (
    key: PerkKey,
    patch: { enabled?: boolean; startDate?: string; endDate?: string; boostValue?: number }
  ) => {
    setBusyKey(key);
    try {
      const { updatedRecord, entry } = togglePerkWithHistory(
        record,
        key,
        patch,
        actorName,
        trustedNowMs
      );
      const notice =
        notifyOnToggle && patch.enabled === true
          ? `تم تفعيل ميزة جديدة لحسابك: ${entry.perkLabel}`
          : undefined;
      await onUpdateRecord(
        updatedRecord,
        patch.enabled === false ? 'client_perk_disabled' : 'client_perk_updated',
        `تعديل امتياز (${entry.perkLabel}) للعميل "${client.storeName}".`,
        notice
      );
      onNotify(
        patch.enabled === true
          ? `تم تفعيل "${entry.perkLabel}"${notice ? ' مع إشعار العميل' : ''}.`
          : `تم تحديث "${entry.perkLabel}".`,
        'success'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleUndo = async (entryId: string) => {
    const reverted = undoPerkHistoryEntry(record, entryId, trustedNowMs);
    if (!reverted) return;
    await onUpdateRecord(
      reverted,
      'client_perk_undo',
      `تراجع عن تغيير امتياز للعميل "${client.storeName}".`
    );
    onNotify('تم التراجع عن آخر تعديل للامتياز.', 'success');
  };

  const groups: {
    id: 'modules' | 'limits' | 'experience';
    title: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'modules', title: 'وحدات متقدمة إضافية', icon: Layers },
    { id: 'limits', title: 'رفع حدود الباقة', icon: Zap },
    { id: 'experience', title: 'امتيازات VIP والتجارب المؤقتة', icon: Crown },
  ];

  return (
    <div className="space-y-5 text-xs">
      <div className="p-3.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/30 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 font-bold text-indigo-900 dark:text-indigo-200">
          <Gift className="w-4 h-4" />
          <span>تحكم كامل في الميزات والامتيازات الممنوحة لهذا العميل فقط دون التأثير على غيره.</span>
        </div>
        <label className="inline-flex items-center gap-2 font-bold text-indigo-900 dark:text-indigo-200 cursor-pointer">
          <input
            type="checkbox"
            checked={notifyOnToggle}
            onChange={(e) => setNotifyOnToggle(e.target.checked)}
            className="accent-indigo-600"
          />
          <Bell className="w-3.5 h-3.5" />
          <span>إظهار رسالة «تم تفعيل ميزة جديدة لحسابك» للعميل</span>
        </label>
      </div>

      {groups.map((grp) => {
        const Icon = grp.icon;
        const items = PERK_CATALOG.filter((p) => p.group === grp.id);
        return (
          <div key={grp.id} className="space-y-2.5">
            <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
              <Icon className="w-4 h-4 text-indigo-600" />
              <span>{grp.title}</span>
            </h4>
            <div className="grid md:grid-cols-2 gap-3">
              {items.map((item) => {
                const state = record.perks[item.key] || { key: item.key, enabled: false };
                const activeNow = isPerkActiveOnDate(state, todayIso);
                const expired = Boolean(state.enabled && state.endDate && state.endDate < todayIso);
                return (
                  <div
                    key={item.key}
                    data-testid={`perk-card-${item.key}`}
                    className={`p-3.5 rounded-xl border space-y-2.5 transition ${
                      activeNow
                        ? 'border-emerald-300 bg-emerald-50/50 dark:border-emerald-800 dark:bg-emerald-950/20'
                        : expired
                          ? 'border-rose-200 bg-rose-50/40 dark:border-rose-900 dark:bg-rose-950/20'
                          : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <span>{item.label}</span>
                          {activeNow && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px]">
                              مفعّل
                            </span>
                          )}
                          {expired && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px]">
                              منتهي
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">{item.description}</p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer shrink-0">
                        <input
                          type="checkbox"
                          disabled={busyKey === item.key}
                          checked={Boolean(state.enabled)}
                          onChange={(e) =>
                            void handleToggle(item.key, { enabled: e.target.checked })
                          }
                          className="w-4 h-4 accent-emerald-600"
                        />
                      </label>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                      <label className="space-y-0.5">
                        <span className="text-[10px] font-bold text-slate-500">من تاريخ (اختياري)</span>
                        <input
                          type="date"
                          value={state.startDate || ''}
                          onChange={(e) =>
                            void handleToggle(item.key, { startDate: e.target.value || undefined })
                          }
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-[11px]"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span className="text-[10px] font-bold text-slate-500">حتى تاريخ (اختياري)</span>
                        <input
                          type="date"
                          value={state.endDate || ''}
                          onChange={(e) =>
                            void handleToggle(item.key, { endDate: e.target.value || undefined })
                          }
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-[11px]"
                        />
                      </label>
                      {item.hasBoostValue && (
                        <label className="space-y-0.5">
                          <span className="text-[10px] font-bold text-slate-500">{item.boostUnit}</span>
                          <input
                            type="number"
                            min={0}
                            value={state.boostValue ?? 0}
                            onChange={(e) =>
                              void handleToggle(item.key, {
                                boostValue: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-[11px] tabular-nums"
                          />
                        </label>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}

      {/* Change History with Undo */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-2.5 bg-white dark:bg-slate-900">
        <h4 className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
          <History className="w-4 h-4 text-slate-500" />
          <span>سجل تغييرات الامتيازات (مع التراجع)</span>
        </h4>
        {(record.perkHistory || []).length === 0 ? (
          <p className="text-slate-500">لا توجد تغييرات امتيازات مسجلة بعد.</p>
        ) : (
          <div className="space-y-1.5">
            {(record.perkHistory || []).slice(0, 20).map((h) => (
              <div
                key={h.id}
                className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <span className="font-bold">{h.perkLabel}:</span>{' '}
                  <span className={h.previousEnabled ? 'text-emerald-600' : 'text-slate-500'}>
                    {h.previousEnabled ? 'مفعّل' : 'موقوف'}
                  </span>{' '}
                  ←{' '}
                  <span className={h.newEnabled ? 'text-emerald-700 font-bold' : 'text-rose-600 font-bold'}>
                    {h.newEnabled ? 'مفعّل' : 'موقوف'}
                  </span>
                  {h.newEndDate && <span className="text-slate-500"> (حتى {h.newEndDate})</span>}
                  {h.undone && <span className="mr-2 text-[10px] text-amber-600 font-bold">[تم التراجع]</span>}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {formatDateTimeArabic(h.timestamp)}
                  </span>
                  {!h.undone && (
                    <button
                      type="button"
                      onClick={() => void handleUndo(h.id)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold cursor-pointer"
                    >
                      <Undo2 className="w-3 h-3" />
                      <span>تراجع</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
