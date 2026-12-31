import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  RotateCcw,
  Save,
  Settings2,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { Client360Record, PERK_CATALOG, PerkKey } from '../types/client360';
import { SaaSClientRecord } from '../types/marketing';
import { NavTab, UserRole } from '../types/store';
import { TenantCustomizationConfig } from '../types/tenantCustomization';
import {
  loadTenantCustomizationFromCloud,
  saveTenantCustomization,
} from '../services/tenantCustomizationSync';
import {
  BUILT_IN_SCREEN_PRESETS,
  TENANT_SCREEN_CATALOG,
} from '../utils/tenantLifecycle';
import { createDefaultTenantCustomization } from '../utils/tenantCustomization';
import {
  computeQuickPermissionDiff,
  countVisibleScreens,
} from '../utils/unifiedClients';
import { formatNumber } from '../utils/formatters';

const SECTION_LABELS: Record<string, string> = {
  sales: 'المبيعات ونقطة البيع',
  purchases: 'المشتريات والموردون',
  inventory: 'المخزون والأصناف',
  finance: 'الخزينة والمالية',
  partners: 'الشركاء وتوزيع الأرباح',
  reports: 'التقارير والتحليلات',
  settings: 'الإعدادات والمستخدمون',
  advanced: 'الوحدات المتقدمة',
};

const QUICK_PERK_MODULE_KEYS: PerkKey[] = [
  'module_partners',
  'module_branches',
  'module_taxes',
  'module_delivery',
  'module_catalog',
  'module_batches_serials',
];

export interface OwnerQuickPermissionsDrawerProps {
  client: SaaSClientRecord;
  client360: Client360Record;
  actorName: string;
  trustedNowMs: number;
  onSaveClient360: (
    next: Client360Record,
    auditAction: string,
    auditDetails: string,
    notice?: string
  ) => Promise<void>;
  onAppendOwnerAudit?: (action: string, target: string, details: string) => Promise<void>;
  onOpenAdvanced360: () => void;
  onPreviewAsClient?: (client: SaaSClientRecord, role?: UserRole) => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
  onClose: () => void;
}

export const OwnerQuickPermissionsDrawer: React.FC<OwnerQuickPermissionsDrawerProps> = ({
  client,
  client360,
  actorName,
  trustedNowMs,
  onSaveClient360,
  onAppendOwnerAudit,
  onOpenAdvanced360,
  onPreviewAsClient,
  onNotify,
  onClose,
}) => {
  const initialCfg = useMemo(
    () => createDefaultTenantCustomization(client.id),
    [client.id]
  );

  const [draftCfg, setDraftCfg] = useState<TenantCustomizationConfig>(initialCfg);
  const [savedSnapshot, setSavedSnapshot] = useState<TenantCustomizationConfig>(initialCfg);
  const [previousSavedCfg, setPreviousSavedCfg] = useState<TenantCustomizationConfig | null>(null);
  const [loadingCloud, setLoadingCloud] = useState(true);

  const [perkDraft, setPerkDraft] = useState(() => ({ ...client360.perks }));
  const [expandedSection, setExpandedSection] = useState<string>('sales');
  const [saving, setSaving] = useState(false);

  const perksKey = JSON.stringify(client360.perks || {});

  useEffect(() => {
    let active = true;
    setLoadingCloud(true);
    void loadTenantCustomizationFromCloud(client.id).then((res) => {
      if (!active) return;
      setDraftCfg(res.config);
      setSavedSnapshot(res.config);
      setPreviousSavedCfg(null);
      setPerkDraft({ ...client360.perks });
      setLoadingCloud(false);
    });
    return () => {
      active = false;
    };
  }, [client.id, perksKey]);

  const sectionsGrouped = useMemo(() => {
    const map = new Map<string, typeof TENANT_SCREEN_CATALOG>();
    for (const item of TENANT_SCREEN_CATALOG) {
      const list = map.get(item.sectionId) || [];
      list.push(item);
      map.set(item.sectionId, list);
    }
    return Array.from(map.entries()).map(([id, items]) => ({
      id,
      label: SECTION_LABELS[id] || id,
      items,
    }));
  }, []);

  const hiddenSet = useMemo(() => new Set<NavTab>(draftCfg.hiddenTabs || []), [draftCfg.hiddenTabs]);
  const counts = useMemo(
    () => countVisibleScreens(draftCfg.hiddenTabs || [], TENANT_SCREEN_CATALOG),
    [draftCfg.hiddenTabs]
  );

  const hasChanges = useMemo(() => {
    const cfgChanged =
      JSON.stringify(draftCfg.hiddenTabs || []) !== JSON.stringify(savedSnapshot.hiddenTabs || []) ||
      draftCfg.appliedPresetId !== savedSnapshot.appliedPresetId;
    const perksChanged =
      JSON.stringify(perkDraft) !== JSON.stringify(client360.perks || {});
    return cfgChanged || perksChanged;
  }, [draftCfg, savedSnapshot, perkDraft, client360.perks]);

  const toggleScreen = (tab: NavTab) => {
    const meta = TENANT_SCREEN_CATALOG.find((s) => s.tab === tab);
    if (meta?.isCoreProtected) return;
    setDraftCfg((prev) => {
      const next = new Set<NavTab>(prev.hiddenTabs || []);
      if (next.has(tab)) next.delete(tab);
      else next.add(tab);
      return {
        ...prev,
        appliedPresetId: undefined,
        hiddenTabs: Array.from(next),
      };
    });
  };

  const toggleSection = (sectionId: string, enable: boolean) => {
    const secItems = TENANT_SCREEN_CATALOG.filter(
      (s) => s.sectionId === sectionId && !s.isCoreProtected
    );
    setDraftCfg((prev) => {
      const next = new Set<NavTab>(prev.hiddenTabs || []);
      for (const item of secItems) {
        if (enable) next.delete(item.tab);
        else next.add(item.tab);
      }
      return {
        ...prev,
        appliedPresetId: undefined,
        hiddenTabs: Array.from(next),
      };
    });
  };

  const applyPreset = (presetId: string) => {
    const preset = BUILT_IN_SCREEN_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setDraftCfg((prev) => ({
      ...prev,
      appliedPresetId: preset.id,
      hiddenTabs: [...preset.hiddenTabs],
    }));
  };

  const toggleQuickPerk = (key: PerkKey) => {
    setPerkDraft((prev) => {
      const cur = prev[key] || { key, enabled: false };
      return {
        ...prev,
        [key]: {
          ...cur,
          key,
          enabled: !cur.enabled,
          updatedAt: new Date(trustedNowMs).toISOString(),
        },
      };
    });
  };

  const setBoostValue = (key: PerkKey, val: number) => {
    const safeVal = Math.max(0, Math.min(500, Math.round(val) || 0));
    setPerkDraft((prev) => {
      const cur = prev[key] || { key, enabled: false };
      return {
        ...prev,
        [key]: {
          ...cur,
          key,
          enabled: safeVal > 0,
          boostValue: safeVal,
          updatedAt: new Date(trustedNowMs).toISOString(),
        },
      };
    });
  };

  const handleSave = async () => {
    if (loadingCloud) {
      onNotify('يرجى انتظار تحميل أحدث نسخة من السحابة أولاً.', 'info');
      return;
    }
    setSaving(true);
    try {
      const diffSummary = computeQuickPermissionDiff(savedSnapshot, draftCfg);
      const nextCfg: TenantCustomizationConfig = {
        ...draftCfg,
        tenantId: client.id,
        migratedScreens: true,
        updatedAt: new Date(trustedNowMs).toISOString(),
        updatedBy: actorName,
      };
      const saveRes = await saveTenantCustomization(
        nextCfg,
        {
          tenantName: client.storeName,
          actor: actorName,
          action: 'update',
          customSummary: `تعديل سريع للصلاحيات: ${diffSummary}`,
          prev: savedSnapshot,
        },
        {
          expectedVersion: savedSnapshot.version,
          expectedUpdatedAt: savedSnapshot.updatedAt,
          clearLocalAfterCloudSave: true,
        }
      );

      if (saveRes.conflict && saveRes.cloudConfig) {
        setDraftCfg(saveRes.cloudConfig);
        setSavedSnapshot(saveRes.cloudConfig);
        onNotify(
          'تم تعديل صلاحيات هذا العميل من متصفح آخر — تم تحميل أحدث نسخة سحابية دون الكتابة فوقها.',
          'error'
        );
        return;
      }

      const perksChanged =
        JSON.stringify(perkDraft) !== JSON.stringify(client360.perks || {});
      if (perksChanged) {
        const next360: Client360Record = {
          ...client360,
          perks: perkDraft,
          timeline: [
            {
              id: `tl-${Date.now()}`,
              date: new Date(trustedNowMs).toISOString(),
              type: 'perk' as const,
              title: 'تحديث سريع للصلاحيات والامتيازات',
              detail: diffSummary,
            },
            ...(client360.timeline || []),
          ].slice(0, 80),
        };
        await onSaveClient360(
          next360,
          'تحديث صلاحيات وامتيازات العميل',
          `${client.storeName}: ${diffSummary}`,
          'تم تحديث الصلاحيات والامتيازات من لوحة المالك'
        );
      } else if (onAppendOwnerAudit) {
        await onAppendOwnerAudit(
          'تحديث صلاحيات عميل (سريع)',
          client.storeName,
          diffSummary
        );
      }

      setPreviousSavedCfg(savedSnapshot);
      setSavedSnapshot(saveRes.saved);
      setDraftCfg(saveRes.saved);
      onNotify(`تم حفظ صلاحيات "${client.storeName}" وسريانها فوراً.`, 'success');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'تعذر حفظ تعديلات الصلاحيات.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleUndo = async () => {
    if (previousSavedCfg) {
      setSaving(true);
      try {
        await saveTenantCustomization(previousSavedCfg, {
          tenantName: client.storeName,
          actor: actorName,
          action: 'rollback',
          customSummary: 'تراجع فوري عن آخر تعديل سريع للصلاحيات',
          prev: savedSnapshot,
        });
        setDraftCfg(previousSavedCfg);
        setSavedSnapshot(previousSavedCfg);
        setPreviousSavedCfg(null);
        if (onAppendOwnerAudit) {
          await onAppendOwnerAudit(
            'تراجع عن تعديل صلاحيات',
            client.storeName,
            'تمت استعادة الإعداد السابق للصلاحيات.'
          );
        }
        onNotify('تم التراجع واستعادة الصلاحيات السابقة.', 'info');
      } finally {
        setSaving(false);
      }
      return;
    }
    setDraftCfg(savedSnapshot);
    setPerkDraft({ ...client360.perks });
    onNotify('تم التراجع عن التغييرات غير المحفوظة.', 'info');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex justify-end"
      dir="rtl"
      onClick={onClose}
    >
      <div
        data-testid="owner-quick-permissions-drawer"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/80 dark:bg-slate-900/80">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-blue-600 shrink-0" />
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white truncate">
                صلاحيات: {client.storeName}
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              تعديل فوري للأقسام والشاشات والامتيازات دون فقد أي بيانات
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Counter Strip */}
        <div className="px-5 py-2.5 bg-blue-50/70 dark:bg-blue-950/30 border-b border-blue-100 dark:border-blue-900/50 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="font-bold text-blue-900 dark:text-blue-200 tabular-nums">
            {loadingCloud
              ? 'جاري تحميل أحدث نسخة من السحابة...'
              : `الشاشات الظاهرة: ${formatNumber(counts.visible)} من ${formatNumber(counts.total)}`}
          </div>
          <div className="flex items-center gap-2">
            {onPreviewAsClient && (
              <button
                type="button"
                onClick={() => onPreviewAsClient(client, 'admin')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-lg bg-white dark:bg-slate-800 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 font-bold hover:bg-blue-100/70 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>شاهد كـ</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenAdvanced360}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-lg bg-slate-900 dark:bg-slate-700 text-white font-bold hover:bg-slate-800 cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>إعدادات متقدمة</span>
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto desktop-scroll p-5 space-y-5 text-xs">
          {/* Presets */}
          <div className="space-y-2">
            <div className="font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>قوالب الصلاحيات الجاهزة</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {BUILT_IN_SCREEN_PRESETS.map((preset) => {
                const active = draftCfg.appliedPresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`quick-preset-${preset.id}`}
                    onClick={() => applyPreset(preset.id)}
                    className={`p-3 rounded-xl border text-right transition-all cursor-pointer min-h-[44px] ${
                      active
                        ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/40 ring-1 ring-blue-500/30'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 hover:border-blue-300'
                    }`}
                  >
                    <div className="font-extrabold text-slate-900 dark:text-white">{preset.name}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                      {preset.description}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sections & Screens */}
          <div className="space-y-2">
            <div className="font-extrabold text-slate-900 dark:text-white">
              الأقسام والشاشات الرئيسية
            </div>
            <div className="space-y-2">
              {sectionsGrouped.map((sec) => {
                const toggleable = sec.items.filter((i) => !i.isCoreProtected);
                const enabledCount = sec.items.filter(
                  (i) => i.isCoreProtected || !hiddenSet.has(i.tab)
                ).length;
                const allEnabled = toggleable.length === 0 || toggleable.every((i) => !hiddenSet.has(i.tab));
                const isExpanded = expandedSection === sec.id;

                return (
                  <div
                    key={sec.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/40 overflow-hidden"
                  >
                    <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setExpandedSection(isExpanded ? '' : sec.id)}
                        className="flex-1 flex items-center justify-between gap-2 text-right font-bold text-slate-900 dark:text-white cursor-pointer min-h-[36px]"
                      >
                        <span>
                          {sec.label}{' '}
                          <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                            ({formatNumber(enabledCount)}/{formatNumber(sec.items.length)})
                          </span>
                        </span>
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4 text-slate-400" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-400" />
                        )}
                      </button>
                      {toggleable.length > 0 && (
                        <button
                          type="button"
                          onClick={() => toggleSection(sec.id, !allEnabled)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer shrink-0 ${
                            allEnabled
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                              : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
                          }`}
                        >
                          {allEnabled ? 'مفعّل' : 'متوقف'}
                        </button>
                      )}
                    </div>
                    {isExpanded && (
                      <div className="px-3.5 pb-3 pt-1 border-t border-slate-100 dark:border-slate-700/70 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {sec.items.map((item) => {
                          const enabled = item.isCoreProtected || !hiddenSet.has(item.tab);
                          return (
                            <label
                              key={item.tab}
                              className={`flex items-center gap-2 p-2 rounded-lg border text-[11px] font-bold ${
                                item.isCoreProtected
                                  ? 'border-slate-100 dark:border-slate-800 text-slate-400 cursor-not-allowed'
                                  : enabled
                                    ? 'border-blue-200 dark:border-blue-900 bg-blue-50/40 dark:bg-blue-950/20 text-slate-900 dark:text-slate-100 cursor-pointer'
                                    : 'border-slate-200 dark:border-slate-700 text-slate-500 cursor-pointer'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={enabled}
                                disabled={item.isCoreProtected}
                                onChange={() => toggleScreen(item.tab)}
                                className="w-4 h-4 accent-blue-600 rounded"
                              />
                              <span className="truncate">{item.label}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Quick Perks & Limit Boosts */}
          <div className="space-y-2.5">
            <div className="font-extrabold text-slate-900 dark:text-white">
              الامتيازات والحدود الإضافية
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {QUICK_PERK_MODULE_KEYS.map((key) => {
                const meta = PERK_CATALOG.find((p) => p.key === key);
                if (!meta) return null;
                const enabled = Boolean(perkDraft[key]?.enabled);
                return (
                  <label
                    key={key}
                    className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border cursor-pointer ${
                      enabled
                        ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/25'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <span className="font-bold text-slate-800 dark:text-slate-100 text-[11px] leading-snug">
                      {meta.label}
                    </span>
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={() => toggleQuickPerk(key)}
                      className="w-4 h-4 accent-emerald-600 shrink-0"
                    />
                  </label>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <label className="space-y-1 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                <span className="font-bold text-[11px] text-slate-700 dark:text-slate-300">
                  مستخدمون إضافيون فوق الباقة
                </span>
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={perkDraft.boost_users?.boostValue || 0}
                  onChange={(e) => setBoostValue('boost_users', Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 font-bold tabular-nums"
                />
              </label>
              <label className="space-y-1 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                <span className="font-bold text-[11px] text-slate-700 dark:text-slate-300">
                  فروع إضافية فوق الباقة
                </span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={perkDraft.boost_branches?.boostValue || 0}
                  onChange={(e) => setBoostValue('boost_branches', Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 font-bold tabular-nums"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/90 flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={saving || (!hasChanges && !previousSavedCfg)}
            onClick={handleUndo}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-100 disabled:opacity-45 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>تراجع</span>
          </button>

          <button
            type="button"
            disabled={saving || loadingCloud || !hasChanges}
            onClick={handleSave}
            data-testid="quick-permissions-save-btn"
            className="inline-flex items-center gap-1.5 px-5 py-2.5 min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-45 text-white text-xs font-extrabold cursor-pointer shadow-sm"
          >
            {saving ? (
              <span>جارٍ الحفظ...</span>
            ) : hasChanges ? (
              <>
                <Save className="w-4 h-4" />
                <span>حفظ الصلاحيات</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>محفوظ</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
