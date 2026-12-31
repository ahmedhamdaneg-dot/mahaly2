import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { HOME_SECTIONS } from '../config/navigationConfig';
import { OwnerImpersonationMode } from '../types/impersonation';
import { SaaSClientRecord } from '../types/marketing';
import { PlatformControlState } from '../types/platform';
import { NavTab, PagePermission, StoreState, UserRole } from '../types/store';
import { TenantCustomizationConfig } from '../types/tenantCustomization';
import { SCREEN_ACCESS_SOURCE_LABELS, ScreenAccessSource } from '../utils/navigation';
import { isTabEnabledByPlatformModules } from '../utils/platformControl';
import {
  buildTileKeyToTabMap,
  inspectTenantPermissions,
  ROLE_LABELS_AR,
} from '../utils/tenantCustomization';
import { SCREEN_SECTIONS, TENANT_SCREEN_CATALOG } from '../utils/tenantLifecycle';

const ROLES: UserRole[] = ['admin', 'accountant', 'cashier', 'warehouse'];

const SOURCE_BADGE_CLS: Record<ScreenAccessSource, string> = {
  allowed:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
  platform_disabled:
    'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800',
  tenant_hidden:
    'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
  role_denied:
    'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
};

const TILE_KEY_TO_TAB = buildTileKeyToTabMap(HOME_SECTIONS);
const SECTION_LABEL_MAP = new Map<string, string>(
  SCREEN_SECTIONS.map((s) => [s.id, s.label])
);

export interface OwnerPermissionsInspectorProps {
  client: SaaSClientRecord;
  customization: TenantCustomizationConfig | null | undefined;
  legacyScreenHiddenTabs?: readonly NavTab[] | null;
  platformControl?: PlatformControlState | null;
  rolePermissionsMap?: Partial<Record<UserRole, Record<NavTab, PagePermission>>>;
  onEnterClient?: (
    client: SaaSClientRecord,
    mode: OwnerImpersonationMode,
    initialRole?: UserRole
  ) => void;
  storeState?: StoreState;
}

export const OwnerPermissionsInspector: React.FC<OwnerPermissionsInspectorProps> = ({
  client,
  customization,
  legacyScreenHiddenTabs,
  platformControl,
  rolePermissionsMap,
  onEnterClient,
  storeState,
}) => {
  const [selectedRole, setSelectedRole] = useState<UserRole>('cashier');
  const [filterMode, setFilterMode] = useState<'all' | 'allowed' | 'hidden' | 'conflicts'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const catalog = useMemo(
    () =>
      TENANT_SCREEN_CATALOG.map((item) => ({
        tab: item.tab,
        label: item.label,
        sectionLabel: SECTION_LABEL_MAP.get(item.sectionId) || item.sectionId,
        isCoreProtected: Boolean(item.isCoreProtected),
      })),
    []
  );

  const effectiveRolePermissions = useMemo(() => {
    const map = rolePermissionsMap || storeState?.rolePermissions;
    return map?.[selectedRole];
  }, [rolePermissionsMap, storeState?.rolePermissions, selectedRole]);

  const rows = useMemo(
    () =>
      inspectTenantPermissions({
        catalog,
        customization,
        legacyScreenHiddenTabs: customization?.migratedScreens ? undefined : legacyScreenHiddenTabs,
        tileKeyToTab: TILE_KEY_TO_TAB,
        role: selectedRole,
        rolePermissions: effectiveRolePermissions,
        isPlatformModuleEnabled: (tab) =>
          isTabEnabledByPlatformModules(tab, platformControl?.disabledModules || []),
      }),
    [catalog, customization, legacyScreenHiddenTabs, selectedRole, effectiveRolePermissions, platformControl?.disabledModules]
  );

  // Also check raw legacy divergence for red conflict badge even after migration so owner can audit mirror drift
  const mirrorDriftTabs = useMemo(() => {
    const set = new Set<NavTab>();
    if (!Array.isArray(legacyScreenHiddenTabs)) return set;
    const canon = new Set<NavTab>(customization?.hiddenTabs || []);
    const legacy = new Set<NavTab>(legacyScreenHiddenTabs);
    for (const item of catalog) {
      if (canon.has(item.tab) !== legacy.has(item.tab)) {
        set.add(item.tab);
      }
    }
    return set;
  }, [catalog, customization?.hiddenTabs, legacyScreenHiddenTabs]);

  const enrichedRows = useMemo(
    () =>
      rows.map((r) => {
        const extraConflicts = [...r.conflicts];
        if (customization?.migratedScreens && mirrorDriftTabs.has(r.tab)) {
          extraConflicts.push('اختلاف في النسخة المتوافقة screenConfigs.hiddenTabs (سيُحدَّث تلقائياً عند الحفظ)');
        }
        return {
          ...r,
          conflicts: Array.from(new Set(extraConflicts)),
        };
      }),
    [rows, customization?.migratedScreens, mirrorDriftTabs]
  );

  const stats = useMemo(() => {
    const total = enrichedRows.length;
    const allowed = enrichedRows.filter((r) => r.decision.allowed).length;
    const hidden = total - allowed;
    const conflicts = enrichedRows.filter((r) => r.conflicts.length > 0).length;
    return { total, allowed, hidden, conflicts };
  }, [enrichedRows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedRows.filter((r) => {
      if (filterMode === 'allowed' && !r.decision.allowed) return false;
      if (filterMode === 'hidden' && r.decision.allowed) return false;
      if (filterMode === 'conflicts' && r.conflicts.length === 0) return false;
      if (!q) return true;
      return (
        r.label.toLowerCase().includes(q) ||
        r.sectionLabel.toLowerCase().includes(q) ||
        r.tab.toLowerCase().includes(q) ||
        r.decision.reason.toLowerCase().includes(q)
      );
    });
  }, [enrichedRows, filterMode, searchQuery]);

  return (
    <div className="space-y-4 text-xs" dir="rtl" data-testid="permissions-inspector-panel">
      {/* Header & View As Controls */}
      <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/50 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-indigo-600" />
            <span>مفتش الصلاحيات الموحّد — {client.storeName}</span>
            {stats.conflicts > 0 && (
              <span
                data-testid="inspector-conflict-badge"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-black"
              >
                <AlertTriangle className="w-3 h-3" />
                {stats.conflicts} تعارض
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-300">
            المصدر الوحيد للحقيقة: <code className="font-mono font-bold">customization.hiddenTabs</code>
            {customization?.version !== undefined && (
              <span className="mr-2 font-mono text-[10px] text-slate-500">
                (إصدار #{customization.version}
                {customization.migratedScreens ? ' · مُرحَّل ✓' : ' · بانتظار الترحيل'})
              </span>
            )}
          </p>
        </div>

        {onEnterClient && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              data-testid={`inspector-view-as-${selectedRole}`}
              onClick={() => onEnterClient(client, 'preview', selectedRole)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-extrabold cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>شاهد كـ {ROLE_LABELS_AR[selectedRole]}</span>
            </button>
            {selectedRole !== 'cashier' && (
              <button
                type="button"
                onClick={() => onEnterClient(client, 'preview', 'cashier')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>كاشير</span>
              </button>
            )}
            {selectedRole !== 'warehouse' && (
              <button
                type="button"
                onClick={() => onEnterClient(client, 'preview', 'warehouse')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>أمين مخزن</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Role Switcher + Filter + Search */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-[11px] font-bold text-slate-500 ml-1">فحص الدور:</span>
          {ROLES.map((role) => (
            <button
              key={role}
              type="button"
              data-testid={`inspector-role-${role}`}
              onClick={() => setSelectedRole(role)}
              className={`px-2.5 py-1.5 rounded-lg border font-bold cursor-pointer transition ${
                selectedRole === role
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              {ROLE_LABELS_AR[role]}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث في الشاشات..."
              className="pr-8 pl-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs w-44"
            />
          </div>
          {(
            [
              ['all', `الكل (${stats.total})`],
              ['allowed', `ظاهرة (${stats.allowed})`],
              ['hidden', `مخفية (${stats.hidden})`],
              ['conflicts', `تعارضات (${stats.conflicts})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilterMode(id)}
              className={`px-2.5 py-1.5 rounded-lg border font-bold cursor-pointer ${
                filterMode === id
                  ? id === 'conflicts' && stats.conflicts > 0
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-slate-900 text-white border-slate-900 dark:bg-indigo-600 dark:border-indigo-600'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
        <table className="w-full text-right border-collapse">
          <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px]">
            <tr>
              <th className="p-2.5 font-black">الشاشة</th>
              <th className="p-2.5 font-black">القسم</th>
              <th className="p-2.5 font-black text-center">الحالة</th>
              <th className="p-2.5 font-black">المصدر</th>
              <th className="p-2.5 font-black">السبب والتفاصيل</th>
              <th className="p-2.5 font-black text-center">التعارضات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900">
            {filteredRows.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-6 text-center text-slate-500 font-bold">
                  لا توجد شاشات مطابقة للفلتر الحالي.
                </td>
              </tr>
            ) : (
              filteredRows.map((row) => (
                <tr
                  key={row.tab}
                  data-testid={`inspector-row-${row.tab}`}
                  className={
                    row.conflicts.length > 0
                      ? 'bg-rose-50/40 dark:bg-rose-950/20'
                      : ''
                  }
                >
                  <td className="p-2.5">
                    <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <span>{row.label}</span>
                      {row.isCoreProtected && (
                        <Lock className="w-3 h-3 text-slate-400 shrink-0" aria-label="شاشة أساسية محمية" />
                      )}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400">{row.tab}</div>
                  </td>
                  <td className="p-2.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {row.sectionLabel}
                  </td>
                  <td className="p-2.5 text-center whitespace-nowrap">
                    {row.decision.allowed ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800 font-bold text-[10px]">
                        <CheckCircle2 className="w-3 h-3" />
                        ظاهرة
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800 font-bold text-[10px]">
                        <EyeOff className="w-3 h-3" />
                        مخفية
                      </span>
                    )}
                  </td>
                  <td className="p-2.5 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-bold ${SOURCE_BADGE_CLS[row.decision.source]}`}
                    >
                      {SCREEN_ACCESS_SOURCE_LABELS[row.decision.source]}
                    </span>
                    <div className="text-[9px] font-mono text-slate-400 mt-0.5">
                      {row.decision.source}
                    </div>
                  </td>
                  <td className="p-2.5 text-[11px] text-slate-700 dark:text-slate-300">
                    {row.decision.reason}
                  </td>
                  <td className="p-2.5 text-center">
                    {row.conflicts.length > 0 ? (
                      <div className="inline-flex flex-col items-center gap-1">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-black">
                          <ShieldAlert className="w-3 h-3" />
                          تعارض ({row.conflicts.length})
                        </span>
                        <span className="text-[10px] text-rose-700 dark:text-rose-300 max-w-[200px] leading-snug">
                          {row.conflicts.join(' · ')}
                        </span>
                      </div>
                    ) : (
                      <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">
                        متطابق ✓
                      </span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
