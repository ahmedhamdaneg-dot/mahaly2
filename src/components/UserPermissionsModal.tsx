import React, { useMemo, useState } from 'react';
import {
  Copy,
  RotateCcw,
  Save,
  Search,
  Shield,
  Sparkles,
  X,
} from 'lucide-react';
import {
  CloudUser,
  CustomRoleDefinition,
  NavTab,
  PagePermission,
  RolePermissionsMap,
  SpecialPermissions,
  UserRole,
} from '../types/store';
import {
  buildMinimalPermissionOverrides,
  buildMinimalSpecialOverrides,
  getDefaultSpecialPermissions,
  REPORT_KEY_OPTIONS,
  resolveEffectivePagePermissions,
  resolveEffectiveSpecialPermissions,
} from '../utils/employeeSecurity';
import { formatNumber } from '../utils/formatters';
import { useI18n } from '../i18n';

export interface UserPermissionsPageMeta {
  id: NavTab;
  labelKey: string;
  groupKey: string;
}

interface UserPermissionsModalProps {
  user: CloudUser;
  allUsers: CloudUser[];
  pages: UserPermissionsPageMeta[];
  rolePermissions: RolePermissionsMap;
  roleSpecialPermissions?: Partial<Record<UserRole, SpecialPermissions>>;
  customRoles?: CustomRoleDefinition[];
  roleLabelKeys: Record<CloudUser['role'], string>;
  onClose: () => void;
  onSave: (
    uid: string,
    payload: {
      customRoleId: string;
      permissionOverrides: Partial<Record<NavTab, Partial<PagePermission>>>;
      specialPermissions: Partial<SpecialPermissions>;
    }
  ) => Promise<boolean>;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

const EMPTY_PAGE_PERM: PagePermission = {
  view: false,
  create: false,
  edit: false,
  delete: false,
};

function computeBasePageMatrix(
  role: UserRole,
  customRoleId: string,
  rolePermissions: RolePermissionsMap,
  customRoles: CustomRoleDefinition[]
): Record<NavTab, PagePermission> {
  const base = { ...(rolePermissions[role] || {}) } as Record<NavTab, PagePermission>;
  const custom = customRoleId
    ? customRoles.find((r) => r.id === customRoleId)
    : undefined;
  if (custom?.permissions) {
    for (const [k, v] of Object.entries(custom.permissions)) {
      if (v) {
        base[k as NavTab] = {
          view: Boolean(v.view),
          create: Boolean(v.create),
          edit: Boolean(v.edit),
          delete: Boolean(v.delete),
        };
      }
    }
  }
  return base;
}

function computeBaseSpecial(
  role: UserRole,
  customRoleId: string,
  roleSpecialPermissions: Partial<Record<UserRole, SpecialPermissions>>,
  customRoles: CustomRoleDefinition[]
): SpecialPermissions {
  const base = roleSpecialPermissions[role] || getDefaultSpecialPermissions(role);
  const custom = customRoleId
    ? customRoles.find((r) => r.id === customRoleId)
    : undefined;
  if (!custom?.specialPermissions) {
    return {
      ...base,
      allowedReportKeys: [...(base.allowedReportKeys || [])],
    };
  }
  return {
    ...base,
    ...custom.specialPermissions,
    maxDiscountPercent:
      custom.specialPermissions.maxDiscountPercent ?? base.maxDiscountPercent,
    allowedReportKeys:
      custom.specialPermissions.allowedReportKeys !== undefined
        ? [...custom.specialPermissions.allowedReportKeys]
        : [...(base.allowedReportKeys || [])],
  };
}

export const UserPermissionsModal: React.FC<UserPermissionsModalProps> = ({
  user,
  allUsers,
  pages,
  rolePermissions,
  roleSpecialPermissions = {},
  customRoles = [],
  roleLabelKeys,
  onClose,
  onSave,
  onNotify,
}) => {
  const { t, dir } = useI18n();
  const baseRole: UserRole =
    user.role === 'pending' ? 'cashier' : (user.role as UserRole);

  const [customRoleId, setCustomRoleId] = useState<string>(user.customRoleId || '');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'modified' | 'allowed'>('all');
  const [saving, setSaving] = useState(false);

  const [pageDraft, setPageDraft] = useState<Record<NavTab, PagePermission>>(() => {
    const effective = resolveEffectivePagePermissions(user, {
      rolePermissions,
      settings: { roleSpecialPermissions, customRoles } as never,
    });
    const out = {} as Record<NavTab, PagePermission>;
    for (const pg of pages) {
      const cur = effective?.[pg.id] || rolePermissions[baseRole]?.[pg.id] || EMPTY_PAGE_PERM;
      out[pg.id] = {
        view: Boolean(cur.view),
        create: Boolean(cur.create),
        edit: Boolean(cur.edit),
        delete: Boolean(cur.delete),
      };
    }
    return out;
  });

  const [specialDraft, setSpecialDraft] = useState<SpecialPermissions>(() => {
    const eff = resolveEffectiveSpecialPermissions(user, {
      settings: { roleSpecialPermissions, customRoles } as never,
    });
    return {
      ...eff,
      allowedReportKeys: [...(eff.allowedReportKeys || [])],
    };
  });

  const basePageMatrix = useMemo(
    () => computeBasePageMatrix(baseRole, customRoleId, rolePermissions, customRoles),
    [baseRole, customRoleId, rolePermissions, customRoles]
  );

  const baseSpecial = useMemo(
    () => computeBaseSpecial(baseRole, customRoleId, roleSpecialPermissions, customRoles),
    [baseRole, customRoleId, roleSpecialPermissions, customRoles]
  );

  const minimalPageOverrides = useMemo(
    () => buildMinimalPermissionOverrides(basePageMatrix, pageDraft),
    [basePageMatrix, pageDraft]
  );

  const minimalSpecialOverrides = useMemo(
    () => buildMinimalSpecialOverrides(baseSpecial, specialDraft),
    [baseSpecial, specialDraft]
  );

  const modifiedScreenCount = Object.keys(minimalPageOverrides).length;
  const modifiedSpecialCount = Object.keys(minimalSpecialOverrides).length;

  const copyCandidates = useMemo(
    () => allUsers.filter((u) => u.uid !== user.uid && !u.deleted && u.role !== 'pending'),
    [allUsers, user.uid]
  );

  const handleCopyFromEmployee = (sourceUid: string) => {
    if (!sourceUid) return;
    const src = copyCandidates.find((u) => u.uid === sourceUid);
    if (!src) return;
    const srcPages = resolveEffectivePagePermissions(src, {
      rolePermissions,
      settings: { roleSpecialPermissions, customRoles } as never,
    });
    const nextPages = {} as Record<NavTab, PagePermission>;
    for (const pg of pages) {
      const srcPerm = srcPages?.[pg.id] || EMPTY_PAGE_PERM;
      nextPages[pg.id] = {
        view: Boolean(srcPerm.view),
        create: Boolean(srcPerm.create),
        edit: Boolean(srcPerm.edit),
        delete: Boolean(srcPerm.delete),
      };
    }
    const srcSpecial = resolveEffectiveSpecialPermissions(src, {
      settings: { roleSpecialPermissions, customRoles } as never,
    });
    setPageDraft(nextPages);
    setSpecialDraft({
      ...srcSpecial,
      allowedReportKeys: [...(srcSpecial.allowedReportKeys || [])],
    });
    onNotify(t('usersRoles.userPermsModal.copySuccess', { name: src.fullName }), 'success');
  };

  const handleChangeCustomRole = (nextCustomId: string) => {
    setCustomRoleId(nextCustomId);
    const nextBasePages = computeBasePageMatrix(
      baseRole,
      nextCustomId,
      rolePermissions,
      customRoles
    );
    const nextBaseSpecial = computeBaseSpecial(
      baseRole,
      nextCustomId,
      roleSpecialPermissions,
      customRoles
    );
    // Keep any explicit overrides the user already configured, reset untouched screens to the new base
    const currentOverrides = minimalPageOverrides;
    const mergedPages = {} as Record<NavTab, PagePermission>;
    for (const pg of pages) {
      const b = nextBasePages[pg.id] || EMPTY_PAGE_PERM;
      const ov = currentOverrides[pg.id];
      mergedPages[pg.id] = {
        view: ov?.view ?? Boolean(b.view),
        create: ov?.create ?? Boolean(b.create),
        edit: ov?.edit ?? Boolean(b.edit),
        delete: ov?.delete ?? Boolean(b.delete),
      };
    }
    setPageDraft(mergedPages);
    setSpecialDraft({
      ...nextBaseSpecial,
      ...minimalSpecialOverrides,
      allowedReportKeys:
        minimalSpecialOverrides.allowedReportKeys !== undefined
          ? [...minimalSpecialOverrides.allowedReportKeys]
          : [...(nextBaseSpecial.allowedReportKeys || [])],
    });
  };

  const handleResetAllToRole = () => {
    const nextPages = {} as Record<NavTab, PagePermission>;
    for (const pg of pages) {
      const b = basePageMatrix[pg.id] || EMPTY_PAGE_PERM;
      nextPages[pg.id] = {
        view: Boolean(b.view),
        create: Boolean(b.create),
        edit: Boolean(b.edit),
        delete: Boolean(b.delete),
      };
    }
    setPageDraft(nextPages);
    setSpecialDraft({
      ...baseSpecial,
      allowedReportKeys: [...(baseSpecial.allowedReportKeys || [])],
    });
  };

  const handleResetRowToRole = (tab: NavTab) => {
    const b = basePageMatrix[tab] || EMPTY_PAGE_PERM;
    setPageDraft((prev) => ({
      ...prev,
      [tab]: {
        view: Boolean(b.view),
        create: Boolean(b.create),
        edit: Boolean(b.edit),
        delete: Boolean(b.delete),
      },
    }));
  };

  const toggleScreenPerm = (tab: NavTab, field: keyof PagePermission) => {
    setPageDraft((prev) => {
      const cur = prev[tab] || EMPTY_PAGE_PERM;
      const nextVal = !cur[field];
      const next: PagePermission = {
        ...cur,
        [field]: nextVal,
      };
      if (field !== 'view' && nextVal) {
        next.view = true;
      }
      if (field === 'view' && !nextVal) {
        next.create = false;
        next.edit = false;
        next.delete = false;
      }
      return { ...prev, [tab]: next };
    });
  };

  const filteredPages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return pages.filter((pg) => {
      const isModified = Boolean(minimalPageOverrides[pg.id]);
      const cur = pageDraft[pg.id] || EMPTY_PAGE_PERM;
      if (filterMode === 'modified' && !isModified) return false;
      if (filterMode === 'allowed' && !cur.view) return false;
      if (q) {
        const label = t(pg.labelKey).toLowerCase();
        const group = t(pg.groupKey).toLowerCase();
        if (!label.includes(q) && !group.includes(q) && !pg.id.toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [pages, searchQuery, filterMode, minimalPageOverrides, pageDraft, t]);

  const handleSubmit = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const ok = await onSave(user.uid, {
        customRoleId,
        permissionOverrides: minimalPageOverrides,
        specialPermissions: minimalSpecialOverrides,
      });
      if (ok) {
        onClose();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      dir={dir}
      className="fixed inset-0 z-[60] bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
    >
      <div className="bg-white rounded-2xl border border-blue-200 shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden text-xs">
        {/* Header */}
        <div className="px-5 py-3.5 bg-gradient-to-l from-indigo-50 via-[#F4F8FF] to-white border-b border-blue-100 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <Shield className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                {t('usersRoles.userPermsModal.title', { name: user.fullName })}
              </h3>
              <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                {t('usersRoles.userPermsModal.subtitle', {
                  role: t(roleLabelKeys[user.role]),
                })}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Summary & Controls */}
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            {modifiedScreenCount > 0 || modifiedSpecialCount > 0 ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-100 text-indigo-800 border border-indigo-200 font-bold text-[11px]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  {t('usersRoles.userPermsModal.summaryCustom', {
                    screens: formatNumber(modifiedScreenCount),
                    special: formatNumber(modifiedSpecialCount),
                  })}
                </span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-200/70 text-slate-700 font-semibold text-[11px]">
                {t('usersRoles.userPermsModal.summaryInherits')}
              </span>
            )}

            {customRoles.length > 0 && (
              <select
                value={customRoleId}
                onChange={(e) => handleChangeCustomRole(e.target.value)}
                aria-label={t('usersRoles.userPermsModal.customRoleLabel')}
                className="px-2.5 py-1.5 border border-slate-200 bg-white rounded-lg text-[11px] font-bold text-slate-700"
              >
                <option value="">{t('usersRoles.userPermsModal.noCustomRole')}</option>
                {customRoles.map((cr) => (
                  <option key={cr.id} value={cr.id}>
                    {cr.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {copyCandidates.length > 0 && (
              <div className="inline-flex items-center gap-1.5">
                <Copy className="w-3.5 h-3.5 text-slate-500" />
                <select
                  defaultValue=""
                  onChange={(e) => {
                    handleCopyFromEmployee(e.target.value);
                    e.target.value = '';
                  }}
                  className="px-2.5 py-1.5 border border-slate-200 bg-white rounded-lg text-[11px] font-bold text-slate-700"
                >
                  <option value="">
                    {t('usersRoles.userPermsModal.copyFromPlaceholder')}
                  </option>
                  {copyCandidates.map((cand) => (
                    <option key={cand.uid} value={cand.uid}>
                      {cand.fullName} — {t(roleLabelKeys[cand.role])}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="button"
              onClick={handleResetAllToRole}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-bold text-[11px] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t('usersRoles.userPermsModal.resetToRoleBtn')}</span>
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
          {/* Special Permissions & Reports */}
          <div className="rounded-xl border border-blue-100 bg-[#F8FAFF] p-3.5 space-y-3">
            <div className="font-extrabold text-slate-900">
              {t('usersRoles.userPermsModal.specialSectionTitle')}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2 text-[11px]">
              {(
                [
                  ['viewCostPrice', 'usersRoles.permViewCost', 'text-blue-600'],
                  ['viewProfits', 'usersRoles.permViewProfits', 'text-blue-600'],
                  ['editSellPrice', 'usersRoles.permEditSellPrice', 'text-blue-600'],
                  ['deleteInvoice', 'usersRoles.permDeleteInvoice', 'text-rose-600'],
                  ['sellBelowCost', 'usersRoles.permSellBelowCost', 'text-amber-600'],
                  ['openCashDrawer', 'usersRoles.permOpenCashDrawer', 'text-emerald-600'],
                ] as const
              ).map(([key, labelKey, accent]) => {
                const isDiff = Boolean(specialDraft[key]) !== Boolean(baseSpecial[key]);
                return (
                  <label
                    key={key}
                    className={`flex items-center gap-1.5 p-2 rounded-lg border cursor-pointer font-bold transition-colors ${
                      isDiff
                        ? 'bg-indigo-50 border-indigo-300 text-indigo-900'
                        : 'bg-white border-slate-200 text-slate-700'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(specialDraft[key])}
                      onChange={(e) =>
                        setSpecialDraft((prev) => ({
                          ...prev,
                          [key]: e.target.checked,
                        }))
                      }
                      className={`w-3.5 h-3.5 rounded ${accent}`}
                    />
                    <span>{t(labelKey)}</span>
                  </label>
                );
              })}

              <div
                className={`flex items-center justify-between gap-1.5 p-2 rounded-lg border font-bold ${
                  specialDraft.maxDiscountPercent !== baseSpecial.maxDiscountPercent
                    ? 'bg-indigo-50 border-indigo-300 text-indigo-900'
                    : 'bg-white border-slate-200 text-slate-700'
                }`}
              >
                <span>{t('usersRoles.permMaxDiscount')}</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={specialDraft.maxDiscountPercent}
                  onChange={(e) =>
                    setSpecialDraft((prev) => ({
                      ...prev,
                      maxDiscountPercent: Math.max(
                        0,
                        Math.min(100, Number(e.target.value) || 0)
                      ),
                    }))
                  }
                  className="w-12 px-1 py-0.5 border border-slate-300 bg-white rounded text-center tabular-nums"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-blue-100 flex flex-wrap items-center gap-1.5 text-[10px]">
              <span className="font-bold text-slate-600 me-1">
                {t('usersRoles.allowedReportsLabel')}
              </span>
              {REPORT_KEY_OPTIONS.map((rk) => {
                const list = specialDraft.allowedReportKeys || [];
                const checked = list.includes(rk.key);
                return (
                  <button
                    key={rk.key}
                    type="button"
                    onClick={() => {
                      const next = checked
                        ? list.filter((k) => k !== rk.key)
                        : [...list, rk.key];
                      setSpecialDraft((prev) => ({
                        ...prev,
                        allowedReportKeys: next,
                      }));
                    }}
                    className={`px-2 py-0.5 rounded border font-bold cursor-pointer transition-colors ${
                      checked
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {t(`usersRoles.reportKeys.${rk.key}`)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Search & Filter Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('usersRoles.userPermsModal.searchScreensPlaceholder')}
                className="w-full ps-9 pe-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="flex items-center gap-1.5 text-[11px]">
              {(
                [
                  ['all', 'usersRoles.userPermsModal.filterAll'],
                  ['modified', 'usersRoles.userPermsModal.filterModified'],
                  ['allowed', 'usersRoles.userPermsModal.filterAllowed'],
                ] as const
              ).map(([mode, lblKey]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setFilterMode(mode)}
                  className={`px-3 py-1.5 rounded-lg font-bold border cursor-pointer transition-colors ${
                    filterMode === mode
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {t(lblKey)}
                  {mode === 'modified' && modifiedScreenCount > 0
                    ? ` (${formatNumber(modifiedScreenCount)})`
                    : ''}
                </button>
              ))}
            </div>
          </div>

          {/* Per-Screen Matrix Table */}
          <div className="rounded-xl border border-blue-100 overflow-x-auto bg-white">
            <table className="w-full text-start border-collapse">
              <thead className="bg-[#F4F8FF] text-slate-700 font-bold border-b border-blue-100">
                <tr>
                  <th className="py-2.5 px-3 text-start">{t('usersRoles.colGroup')}</th>
                  <th className="py-2.5 px-3 text-start">{t('usersRoles.colPage')}</th>
                  <th className="py-2.5 px-2.5 text-center">{t('usersRoles.colView')}</th>
                  <th className="py-2.5 px-2.5 text-center">{t('usersRoles.colCreate')}</th>
                  <th className="py-2.5 px-2.5 text-center">{t('usersRoles.colEdit')}</th>
                  <th className="py-2.5 px-2.5 text-center">{t('usersRoles.colDelete')}</th>
                  <th className="py-2.5 px-2 text-center w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPages.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-8 text-center text-slate-400 font-semibold"
                    >
                      {t('usersRoles.userPermsModal.emptyFiltered')}
                    </td>
                  </tr>
                ) : (
                  filteredPages.map((pg) => {
                    const cur = pageDraft[pg.id] || EMPTY_PAGE_PERM;
                    const base = basePageMatrix[pg.id] || EMPTY_PAGE_PERM;
                    const diff = minimalPageOverrides[pg.id];
                    const isModified = Boolean(diff);
                    const grantedView = Boolean(cur.view) && !Boolean(base.view);
                    const removedView = !Boolean(cur.view) && Boolean(base.view);

                    return (
                      <tr
                        key={pg.id}
                        className={
                          isModified
                            ? 'bg-indigo-50/45 hover:bg-indigo-50/75'
                            : 'hover:bg-blue-50/35'
                        }
                      >
                        <td className="py-2 px-3 text-slate-500 font-semibold whitespace-nowrap">
                          {t(pg.groupKey)}
                        </td>
                        <td className="py-2 px-3 font-bold text-slate-900">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span>{t(pg.labelKey)}</span>
                            {grantedView && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                + {t('usersRoles.userPermsModal.badgeAdded')}
                              </span>
                            )}
                            {removedView && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold">
                                − {t('usersRoles.userPermsModal.badgeRemoved')}
                              </span>
                            )}
                            {isModified && !grantedView && !removedView && (
                              <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                                {t('usersRoles.customPermsBadge')}
                              </span>
                            )}
                          </div>
                        </td>
                        {(['view', 'create', 'edit', 'delete'] as const).map((field) => {
                          const cellDiff = Boolean(cur[field]) !== Boolean(base[field]);
                          return (
                            <td key={field} className="py-2 px-2.5 text-center">
                              <input
                                type="checkbox"
                                checked={cur[field]}
                                onChange={() => toggleScreenPerm(pg.id, field)}
                                className={`w-4 h-4 rounded cursor-pointer ${
                                  cellDiff
                                    ? 'accent-indigo-600 ring-2 ring-indigo-300'
                                    : 'border-slate-300 text-blue-600'
                                }`}
                              />
                            </td>
                          );
                        })}
                        <td className="py-2 px-2 text-center">
                          {isModified && (
                            <button
                              type="button"
                              onClick={() => handleResetRowToRole(pg.id)}
                              title={t('usersRoles.userPermsModal.resetRowTitle')}
                              className="p-1 rounded-md text-slate-500 hover:text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="px-4 py-2 rounded-xl font-bold text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 cursor-pointer"
          >
            {t('usersRoles.cancelBtn')}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSubmit()}
            data-testid="save-user-perms-btn"
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl font-extrabold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>
              {saving
                ? t('usersRoles.userPermsModal.savingBtn')
                : t('usersRoles.userPermsModal.saveBtn')}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
