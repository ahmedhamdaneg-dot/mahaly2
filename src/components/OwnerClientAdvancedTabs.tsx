import React, { useMemo, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Copy,
  History,
  Lock,
  Palette,
  Plus,
  Printer,
  RotateCcw,
  Settings2,
  ShieldCheck,
  Trash2,
  Type,
  Unlock,
  XCircle,
} from 'lucide-react';
import { SaaSClientRecord } from '../types/marketing';
import { Warehouse } from '../types/store';
import {
  HomeLayoutMode,
  TenantBrandingAuditEntry,
  TenantBrandingPendingChange,
  TenantBrandingPermissionsConfig,
  TenantCalendarType,
  TenantCustomTemplate,
  TenantCustomizationConfig,
  TenantInvoiceColumnsConfig,
  TenantLanguage,
  TenantLockableGroupKey,
  TenantPaymentMethodKey,
  TenantRoundingMode,
  TenantSettingsAuditEntry,
  TenantTemplateSectionKey,
} from '../types/tenantCustomization';
import { HOME_LAYOUT_MODES } from '../utils/adaptiveLayout';
import { formatDateTimeArabic } from '../utils/formatters';
import {
  buildDefaultInvoiceTemplate,
  buildDefaultLockedGroups,
  buildDefaultNotifications,
  buildDefaultTenantDefaults,
  buildDefaultTerminology,
  buildDefaultUsageLimits,
  evaluateTenantUsageLimits,
  formatDateByTenantCalendar,
  getTemplateSectionLabelAr,
  LOCKABLE_GROUPS_CATALOG,
  PAYMENT_METHOD_CATALOG,
  ROUNDING_MODE_OPTIONS,
  TEMPLATE_SECTION_CATALOG,
  TERMINOLOGY_DEFAULT_CATALOG,
  TenantUsageSnapshot,
  TIMEZONE_OPTIONS,
} from '../utils/tenantCustomization';

import {
  areAllBrandingFieldsLocked,
  BRANDING_FIELD_META,
  buildDefaultBrandingPermissions,
  formatBrandingValueLabel,
  normalizeBrandingPermissions,
} from '../utils/tenantBranding';

export type AdvancedSubTabId =
  | 'branding'
  | 'invoice'
  | 'defaults'
  | 'terminology'
  | 'notifications'
  | 'locks'
  | 'templates'
  | 'audit';

interface OwnerClientAdvancedTabsProps {
  subTab: AdvancedSubTabId;
  client: SaaSClientRecord;
  allClients: SaaSClientRecord[];
  warehouses: Warehouse[];
  usageSnapshot: TenantUsageSnapshot;
  draft: TenantCustomizationConfig;
  updateDraft: (updater: (prev: TenantCustomizationConfig) => TenantCustomizationConfig) => void;
  templates: TenantCustomTemplate[];
  auditEntries: TenantSettingsAuditEntry[];
  onCopyFromClient: (sourceClient: SaaSClientRecord, sections: TenantTemplateSectionKey[]) => Promise<void>;
  onSaveAsTemplate: (name: string, description: string, sections: TenantTemplateSectionKey[]) => Promise<void>;
  onApplyTemplate: (tpl: TenantCustomTemplate) => Promise<void>;
  onDeleteTemplate: (tplId: string) => Promise<void>;
  onRollbackAudit: (entry: TenantSettingsAuditEntry) => Promise<void>;
  platformBrandName?: string;
  onApproveBrandingChange?: (pending: TenantBrandingPendingChange, note?: string) => Promise<void>;
  onRejectBrandingChange?: (pending: TenantBrandingPendingChange, note?: string) => Promise<void>;
  onRollbackBrandingAudit?: (entry: TenantBrandingAuditEntry) => Promise<void>;
}

const INVOICE_COL_LABELS: { key: keyof TenantInvoiceColumnsConfig; label: string }[] = [
  { key: 'barcode', label: 'الباركود' },
  { key: 'unit', label: 'الوحدة' },
  { key: 'quantity', label: 'الكمية' },
  { key: 'price', label: 'السعر' },
  { key: 'discount', label: 'الخصم' },
  { key: 'tax', label: 'الضريبة' },
  { key: 'total', label: 'الإجمالي' },
];

const MONTHS_AR = [
  'يناير (1)',
  'فبراير (2)',
  'مارس (3)',
  'أبريل (4)',
  'مايو (5)',
  'يونيو (6)',
  'يوليو (7)',
  'أغسطس (8)',
  'سبتمبر (9)',
  'أكتوبر (10)',
  'نوفمبر (11)',
  'ديسمبر (12)',
];

const AUDIT_ACTION_BADGE: Record<TenantSettingsAuditEntry['action'], { label: string; cls: string }> = {
  update: { label: 'تحديث', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  copy_from_client: { label: 'نسخ من عميل', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  apply_template: { label: 'تطبيق قالب', cls: 'bg-violet-50 text-violet-700 border-violet-200' },
  rollback: { label: 'تراجع', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  lock_change: { label: 'قفل / فك', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
};

export const OwnerClientAdvancedTabs: React.FC<OwnerClientAdvancedTabsProps> = ({
  subTab,
  client,
  allClients,
  warehouses,
  usageSnapshot,
  draft,
  updateDraft,
  templates,
  auditEntries,
  onCopyFromClient,
  onSaveAsTemplate,
  onApplyTemplate,
  onDeleteTemplate,
  onRollbackAudit,
  platformBrandName = 'المخزن الشامل',
  onApproveBrandingChange,
  onRejectBrandingChange,
  onRollbackBrandingAudit,
}) => {
  const inv = draft.invoiceTemplate || buildDefaultInvoiceTemplate();
  const defs = draft.defaults || buildDefaultTenantDefaults();
  const term = draft.terminology || buildDefaultTerminology();
  const notif = draft.notifications || buildDefaultNotifications();
  const limits = draft.usageLimits || buildDefaultUsageLimits();
  const locks = draft.lockedGroups || buildDefaultLockedGroups();
  const brandingPerms = normalizeBrandingPermissions(draft.brandingPermissions, locks.branding !== false);
  const [brandingReviewNote, setBrandingReviewNote] = useState('');

  const [newTermKey, setNewTermKey] = useState('');
  const [newTermVal, setNewTermVal] = useState('');

  // Copy & Templates state
  const otherClients = useMemo(
    () => allClients.filter((c) => c.id !== client.id),
    [allClients, client.id]
  );
  const [copySourceId, setCopySourceId] = useState<string>(otherClients[0]?.id || '');
  const [selectedSections, setSelectedSections] = useState<TenantTemplateSectionKey[]>(
    TEMPLATE_SECTION_CATALOG.map((s) => s.key)
  );
  const [tplName, setTplName] = useState('');
  const [tplDesc, setTplDesc] = useState('');
  const [busyAction, setBusyAction] = useState(false);

  // Audit diff viewer
  const [expandedAuditId, setExpandedAuditId] = useState<string | null>(null);

  const usageRows = useMemo(
    () => evaluateTenantUsageLimits(limits, usageSnapshot),
    [limits, usageSnapshot]
  );

  const toggleSection = (key: TenantTemplateSectionKey) => {
    setSelectedSections((prev) =>
      prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]
    );
  };

  const setInv = (patch: Partial<typeof inv>) =>
    updateDraft((prev) => ({
      ...prev,
      invoiceTemplate: { ...(prev.invoiceTemplate || buildDefaultInvoiceTemplate()), ...patch },
    }));

  const setDef = (patch: Partial<typeof defs>) =>
    updateDraft((prev) => ({
      ...prev,
      defaults: { ...(prev.defaults || buildDefaultTenantDefaults()), ...patch },
    }));

  const setTerm = (patch: Partial<typeof term>) =>
    updateDraft((prev) => ({
      ...prev,
      terminology: { ...(prev.terminology || buildDefaultTerminology()), ...patch },
    }));

  const setNotif = (patch: Partial<typeof notif>) =>
    updateDraft((prev) => ({
      ...prev,
      notifications: { ...(prev.notifications || buildDefaultNotifications()), ...patch },
    }));

  const setLimits = (patch: Partial<typeof limits>) =>
    updateDraft((prev) => ({
      ...prev,
      usageLimits: { ...(prev.usageLimits || buildDefaultUsageLimits()), ...patch },
    }));

  const setBrandingPerms = (patch: Partial<TenantBrandingPermissionsConfig>) =>
    updateDraft((prev) => {
      const curLocks = prev.lockedGroups || buildDefaultLockedGroups();
      const curPerms = normalizeBrandingPermissions(
        prev.brandingPermissions,
        curLocks.branding !== false
      );
      const nextPerms: TenantBrandingPermissionsConfig = { ...curPerms, ...patch };
      return {
        ...prev,
        brandingPermissions: nextPerms,
        lockedGroups: {
          ...curLocks,
          branding: areAllBrandingFieldsLocked(nextPerms),
        },
      };
    });

  const toggleLock = (group: TenantLockableGroupKey) =>
    updateDraft((prev) => {
      const cur = prev.lockedGroups || buildDefaultLockedGroups();
      const nextVal = !cur[group];
      const curBranding = normalizeBrandingPermissions(
        prev.brandingPermissions,
        cur.branding !== false
      );
      return {
        ...prev,
        lockedGroups: { ...cur, [group]: nextVal },
        brandingPermissions:
          group === 'branding'
            ? {
                ...curBranding,
                allowStoreName: !nextVal,
                allowStoreSubtitle: !nextVal,
                allowLogoUrl: !nextVal,
                allowPrimaryAccent: !nextVal,
                allowPhoneAndAddress: !nextVal,
              }
            : prev.brandingPermissions,
        invoiceTemplate:
          group === 'invoiceTemplate'
            ? { ...(prev.invoiceTemplate || buildDefaultInvoiceTemplate()), locked: nextVal }
            : prev.invoiceTemplate,
      };
    });

  // ==================== 0. PER-CLIENT BRANDING PERMISSIONS (PHASE 44) ====================
  if (subTab === 'branding') {
    const unlockedCount = BRANDING_FIELD_META.filter(
      (f) => brandingPerms[f.permKey]
    ).length;
    const allLocked = unlockedCount === 0;
    const allUnlocked = unlockedCount === BRANDING_FIELD_META.length;
    const pendingBranding = draft.pendingBrandingChange;
    const brandingAudit = draft.brandingAuditLog || [];
    const currentTenantBrand = draft.tenantBranding || {};

    return (
      <div className="space-y-5" data-testid="owner-branding-tab">
        {/* Status Header & Bulk Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/50 dark:bg-indigo-950/20">
          <div className="flex items-start gap-2.5">
            <Palette className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-black text-slate-900 dark:text-white text-sm">
                  صلاحيات تعديل هوية المحل للعميل «{client.storeName}»
                </span>
                <span
                  data-testid="owner-branding-status-badge"
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                    allLocked
                      ? 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800'
                      : allUnlocked
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800'
                      : 'bg-blue-100 text-blue-800 border-blue-300 dark:bg-blue-950/50 dark:text-blue-200 dark:border-blue-800'
                  }`}
                >
                  {allLocked
                    ? 'مقفل بالكامل'
                    : allUnlocked
                    ? 'مفتوح بالكامل'
                    : `مفتوح جزئياً (${unlockedCount}/${BRANDING_FIELD_META.length})`}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                أي تعديل يقوم به هذا العميل يُحفظ داخل بياناته فقط ولا يؤثر على هوية المنصة أو أي عميل آخر. القفل العام يُستخدم كقيمة افتراضية للعملاء الجدد فقط.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="owner-branding-unlock-all-btn"
              onClick={() =>
                setBrandingPerms({
                  allowStoreName: true,
                  allowStoreSubtitle: true,
                  allowLogoUrl: true,
                  allowPrimaryAccent: true,
                  allowPhoneAndAddress: true,
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
            >
              <Unlock className="w-3.5 h-3.5" />
              <span>فتح الكل</span>
            </button>
            <button
              type="button"
              data-testid="owner-branding-lock-all-btn"
              onClick={() =>
                setBrandingPerms({
                  allowStoreName: false,
                  allowStoreSubtitle: false,
                  allowLogoUrl: false,
                  allowPrimaryAccent: false,
                  allowPhoneAndAddress: false,
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>قفل الكل</span>
            </button>
          </div>
        </div>

        {/* Pending Approval Queue */}
        {pendingBranding && pendingBranding.status === 'pending' && (
          <div
            data-testid="owner-branding-pending-card"
            className="p-4 rounded-xl border-2 border-amber-400 bg-amber-50/70 dark:bg-amber-950/30 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-black text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-amber-600" />
                <span>طلب تعديل هوية بانتظار موافقتك</span>
              </div>
              <span className="text-[11px] font-bold text-amber-800 dark:text-amber-300 tabular-nums">
                {pendingBranding.requestedBy} · {formatDateTimeArabic(pendingBranding.requestedAt)}
              </span>
            </div>

            <div className="grid sm:grid-cols-2 gap-2.5">
              {pendingBranding.changedFields.map((fieldKey) => {
                const oldVal =
                  fieldKey === 'phoneAndAddress'
                    ? `${pendingBranding.oldValues.phone || '—'} / ${pendingBranding.oldValues.address || '—'}`
                    : (pendingBranding.oldValues as Record<string, string | undefined>)[fieldKey];
                const newVal =
                  fieldKey === 'phoneAndAddress'
                    ? `${pendingBranding.newValues.phone || '—'} / ${pendingBranding.newValues.address || '—'}`
                    : (pendingBranding.newValues as Record<string, string | undefined>)[fieldKey];
                return (
                  <div
                    key={fieldKey}
                    className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 space-y-2"
                  >
                    <div className="font-extrabold text-slate-900 dark:text-white text-[11px]">
                      {BRANDING_FIELD_META.find((m) => m.key === fieldKey)?.label || fieldKey}
                    </div>
                    {fieldKey === 'logoUrl' ? (
                      <div className="flex items-center gap-4">
                        <div className="text-center space-y-1">
                          <div className="text-[10px] text-rose-600 font-bold">القديم</div>
                          {oldVal ? (
                            <img
                              src={oldVal}
                              alt="الشعار القديم"
                              className="w-12 h-12 rounded-lg object-cover border border-slate-200"
                            />
                          ) : (
                            <div className="w-12 h-12 rounded-lg bg-slate-100 border border-dashed border-slate-300 flex items-center justify-center text-[10px] text-slate-400">
                              افتراضي
                            </div>
                          )}
                        </div>
                        <span className="text-slate-400 font-bold">←</span>
                        <div className="text-center space-y-1">
                          <div className="text-[10px] text-emerald-700 font-bold">الجديد</div>
                          {newVal ? (
                            <img
                              src={newVal}
                              alt="الشعار الجديد"
                              className="w-12 h-12 rounded-lg object-cover border border-emerald-300"
                            />
                          ) : (
                            <div className="w-12 h-12 rounded-lg bg-slate-100 border border-dashed border-emerald-300 flex items-center justify-center text-[10px] text-emerald-700">
                              افتراضي
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <div className="p-2 rounded bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900">
                          <div className="text-[10px] font-bold text-rose-700">القديم</div>
                          <div className="font-bold truncate">{formatBrandingValueLabel(fieldKey, oldVal)}</div>
                        </div>
                        <div className="p-2 rounded bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900">
                          <div className="text-[10px] font-bold text-emerald-700">الجديد</div>
                          <div className="font-bold truncate">{formatBrandingValueLabel(fieldKey, newVal)}</div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                type="text"
                value={brandingReviewNote}
                onChange={(e) => setBrandingReviewNote(e.target.value)}
                placeholder="ملاحظة المراجعة للعميل (اختياري)..."
                className="flex-1 min-w-[200px] rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
              />
              {onApproveBrandingChange && (
                <button
                  type="button"
                  data-testid="owner-branding-approve-btn"
                  disabled={busyAction}
                  onClick={async () => {
                    setBusyAction(true);
                    try {
                      await onApproveBrandingChange(pendingBranding, brandingReviewNote);
                      setBrandingReviewNote('');
                    } finally {
                      setBusyAction(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>اعتماد وتطبيق الآن</span>
                </button>
              )}
              {onRejectBrandingChange && (
                <button
                  type="button"
                  data-testid="owner-branding-reject-btn"
                  disabled={busyAction}
                  onClick={async () => {
                    setBusyAction(true);
                    try {
                      await onRejectBrandingChange(pendingBranding, brandingReviewNote);
                      setBrandingReviewNote('');
                    } finally {
                      setBusyAction(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold text-xs cursor-pointer"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>رفض التعديل</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Current Identity Preview */}
        {(currentTenantBrand.storeName || currentTenantBrand.logoUrl || currentTenantBrand.primaryAccent) && (
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 flex flex-wrap items-center gap-3">
            {currentTenantBrand.logoUrl ? (
              <img
                src={currentTenantBrand.logoUrl}
                alt={currentTenantBrand.storeName || client.storeName}
                className="w-11 h-11 rounded-xl object-cover border border-slate-200 bg-white"
              />
            ) : (
              <div className="w-11 h-11 rounded-xl bg-slate-200 dark:bg-slate-700 flex items-center justify-center text-[10px] font-bold text-slate-500">
                بدون شعار
              </div>
            )}
            <div className="space-y-0.5 text-[11px]">
              <div className="font-black text-slate-900 dark:text-white">
                الهوية الحالية المحفوظة للعميل: {currentTenantBrand.storeName || client.storeName}
              </div>
              <div className="text-slate-500">
                {currentTenantBrand.storeSubtitle || 'بدون وصف مختصر'}
                {currentTenantBrand.primaryAccent ? ` · اللون: ${currentTenantBrand.primaryAccent}` : ''}
              </div>
            </div>
          </div>
        )}

        {/* 5 Per-Field Independent Permissions */}
        <div className="space-y-2">
          <h4 className="font-black text-slate-900 dark:text-white">
            الحقول المسموح لهذا العميل بتعديلها (تحكم مستقل لكل حقل)
          </h4>
          <div className="grid sm:grid-cols-2 gap-2.5">
            {BRANDING_FIELD_META.map((field) => {
              const allowed = Boolean(brandingPerms[field.permKey]);
              return (
                <label
                  key={field.key}
                  className={`p-3.5 rounded-xl border flex items-start justify-between gap-3 cursor-pointer transition ${
                    allowed
                      ? 'bg-emerald-50/50 border-emerald-300 dark:bg-emerald-950/20 dark:border-emerald-800'
                      : 'bg-white border-slate-200 dark:bg-slate-900 dark:border-slate-700'
                  }`}
                >
                  <div className="space-y-0.5">
                    <div className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                      {allowed ? (
                        <Unlock className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Lock className="w-3.5 h-3.5 text-amber-600" />
                      )}
                      <span>{field.label}</span>
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                          allowed
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200'
                        }`}
                      >
                        {allowed ? 'مسموح' : 'مقفل'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">{field.description}</p>
                  </div>
                  <input
                    type="checkbox"
                    data-testid={`branding-perm-${field.key}`}
                    checked={allowed}
                    onChange={(e) => setBrandingPerms({ [field.permKey]: e.target.checked })}
                    className="w-4 h-4 mt-1 accent-emerald-600 shrink-0"
                  />
                </label>
              );
            })}
          </div>
        </div>

        {/* Approval & Powered By Options */}
        <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-700">
          <label className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-start justify-between gap-3 cursor-pointer">
            <div className="space-y-0.5">
              <div className="font-black text-slate-900 dark:text-white">
                يتطلب موافقتي قبل النشر
              </div>
              <p className="text-[11px] text-slate-500">
                عند التفعيل، تُحفظ تعديلات العميل كطلب معلق وتظهر لك أعلاه للاعتماد أو الرفض قبل ظهورها في شاشة الدخول والواجهة.
              </p>
            </div>
            <input
              type="checkbox"
              data-testid="branding-perm-require-approval"
              checked={brandingPerms.requireOwnerApproval}
              onChange={(e) => setBrandingPerms({ requireOwnerApproval: e.target.checked })}
              className="w-4 h-4 mt-1 accent-indigo-600 shrink-0"
            />
          </label>

          <label className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-start justify-between gap-3 cursor-pointer">
            <div className="space-y-0.5">
              <div className="font-black text-slate-900 dark:text-white">
                إظهار «مدعوم من {platformBrandName}»
              </div>
              <p className="text-[11px] text-slate-500">
                يُظهر سطر التذييل التسويقي اللطيف أسفل تطبيق العميل وأسفل الفاتورة المطبوعة.
              </p>
            </div>
            <input
              type="checkbox"
              data-testid="branding-perm-show-powered-by"
              checked={brandingPerms.showPoweredBy}
              onChange={(e) => setBrandingPerms({ showPoweredBy: e.target.checked })}
              className="w-4 h-4 mt-1 accent-indigo-600 shrink-0"
            />
          </label>
        </div>

        {/* Branding Audit Log */}
        <div className="space-y-2.5 pt-3 border-t border-slate-200 dark:border-slate-700">
          <div className="flex items-center justify-between">
            <h4 className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
              <History className="w-4 h-4 text-indigo-600" />
              <span>سجل تغييرات هوية العميل ({brandingAudit.length})</span>
            </h4>
          </div>
          {brandingAudit.length === 0 ? (
            <div className="p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-[11px] text-slate-500">
              لا توجد تغييرات مسجلة على هوية هذا العميل بعد.
            </div>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {brandingAudit.map((entry) => {
                const statusMeta =
                  entry.status === 'pending_approval'
                    ? { label: 'بانتظار الموافقة', cls: 'bg-amber-100 text-amber-800 border-amber-300' }
                    : entry.status === 'approved'
                    ? { label: 'معتمد', cls: 'bg-emerald-100 text-emerald-800 border-emerald-300' }
                    : entry.status === 'rejected'
                    ? { label: 'مرفوض', cls: 'bg-rose-100 text-rose-800 border-rose-300' }
                    : entry.status === 'rolled_back'
                    ? { label: 'تم التراجع', cls: 'bg-slate-200 text-slate-700 border-slate-300' }
                    : { label: 'مُطبَّق', cls: 'bg-blue-100 text-blue-800 border-blue-300' };
                const canRollback =
                  onRollbackBrandingAudit &&
                  (entry.status === 'applied' || entry.status === 'approved') &&
                  !entry.rolledBackAt;
                return (
                  <div
                    key={entry.id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex flex-wrap items-start justify-between gap-2"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${statusMeta.cls}`}>
                          {statusMeta.label}
                        </span>
                        <span className="font-bold text-slate-900 dark:text-white text-[11px]">
                          {entry.summary}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-500 tabular-nums">
                        {entry.actor} · {formatDateTimeArabic(entry.timestamp)}
                      </div>
                      <div className="flex flex-wrap gap-2 text-[10px]">
                        {entry.changedFields.map((fk) => {
                          const ov =
                            fk === 'phoneAndAddress'
                              ? `${entry.oldValues.phone || '—'} / ${entry.oldValues.address || '—'}`
                              : (entry.oldValues as Record<string, string | undefined>)[fk];
                          const nv =
                            fk === 'phoneAndAddress'
                              ? `${entry.newValues.phone || '—'} / ${entry.newValues.address || '—'}`
                              : (entry.newValues as Record<string, string | undefined>)[fk];
                          return (
                            <span
                              key={fk}
                              className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                            >
                              {BRANDING_FIELD_META.find((m) => m.key === fk)?.label || fk}:{' '}
                              <span className="text-rose-600 line-through">
                                {formatBrandingValueLabel(fk, ov)}
                              </span>{' '}
                              ←{' '}
                              <span className="text-emerald-700 font-bold">
                                {formatBrandingValueLabel(fk, nv)}
                              </span>
                            </span>
                          );
                        })}
                      </div>
                    </div>
                    {canRollback && (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={async () => {
                          setBusyAction(true);
                          try {
                            await onRollbackBrandingAudit!(entry);
                          } finally {
                            setBusyAction(false);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-bold text-[11px] cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>تراجع</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==================== 1. INVOICE & PRINT TEMPLATE ====================
  if (subTab === 'invoice') {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/50 dark:bg-indigo-950/20">
          <div className="flex items-center gap-2">
            <Printer className="w-4 h-4 text-indigo-600" />
            <div>
              <div className="font-black text-slate-900 dark:text-white">
                تخصيص قالب الفاتورة والطباعة للعميل
              </div>
              <div className="text-[11px] text-slate-500">
                تُطبَّق تلقائياً عند معاينة وطباعة الفواتير دون حذف قوالب العميل أو تغيير أي معادلة.
              </div>
            </div>
          </div>
          <label className="inline-flex items-center gap-2 font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={inv.enabled}
              onChange={(e) => setInv({ enabled: e.target.checked })}
              className="w-4 h-4 accent-indigo-600"
            />
            <span>تفعيل قالب المالك</span>
          </label>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <label className="space-y-1">
            <span className="font-bold text-slate-700 dark:text-slate-300">بادئة رقم الفاتورة</span>
            <input
              type="text"
              dir="ltr"
              value={inv.invoicePrefix}
              onChange={(e) => setInv({ invoicePrefix: e.target.value })}
              placeholder="INV-"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono"
            />
          </label>
          <label className="space-y-1">
            <span className="font-bold text-slate-700 dark:text-slate-300">بداية الترقيم (0 = بدون تغيير)</span>
            <input
              type="number"
              min={0}
              value={inv.startingInvoiceNumber}
              onChange={(e) =>
                setInv({ startingInvoiceNumber: Math.max(0, Number(e.target.value) || 0) })
              }
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="font-bold text-slate-700 dark:text-slate-300">مقاس الورق</span>
            <select
              value={inv.paperSize}
              onChange={(e) => setInv({ paperSize: e.target.value as typeof inv.paperSize })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
            >
              <option value="a4">A4 قياسي</option>
              <option value="a5">A5 نصفي</option>
              <option value="80mm">حراري 80mm</option>
              <option value="58mm">حراري 58mm</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="font-bold text-slate-700 dark:text-slate-300">الخط</span>
            <select
              value={inv.fontFamily}
              onChange={(e) => setInv({ fontFamily: e.target.value as typeof inv.fontFamily })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
            >
              <option value="Cairo">Cairo</option>
              <option value="Tajawal">Tajawal</option>
              <option value="Amiri">Amiri</option>
              <option value="Almarai">Almarai</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="font-bold text-slate-700 dark:text-slate-300">حجم الخط (px)</span>
            <input
              type="number"
              min={9}
              max={18}
              value={inv.fontSize}
              onChange={(e) =>
                setInv({ fontSize: Math.max(9, Math.min(18, Number(e.target.value) || 12)) })
              }
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="font-bold text-slate-700 dark:text-slate-300">اللون الأساسي للفاتورة</span>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={inv.primaryColor}
                onChange={(e) => setInv({ primaryColor: e.target.value })}
                className="w-10 h-9 rounded border border-slate-300 cursor-pointer"
              />
              <input
                type="text"
                dir="ltr"
                value={inv.primaryColor}
                onChange={(e) => setInv({ primaryColor: e.target.value })}
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono"
              />
            </div>
          </label>
        </div>

        <label className="block space-y-1">
          <span className="font-bold text-slate-700 dark:text-slate-300">رابط شعار مخصص (اختياري)</span>
          <input
            type="url"
            dir="ltr"
            value={inv.logoUrl}
            onChange={(e) => setInv({ logoUrl: e.target.value })}
            placeholder="https://..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono"
          />
        </label>

        <div className="grid sm:grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="font-bold text-slate-700 dark:text-slate-300">نص رأس الفاتورة</span>
            <input
              type="text"
              value={inv.headerText}
              onChange={(e) => setInv({ headerText: e.target.value })}
              placeholder="مثال: فاتورة ضريبية مبسطة"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
            />
          </label>
          <label className="space-y-1">
            <span className="font-bold text-slate-700 dark:text-slate-300">تذييل الفاتورة (الفوتر)</span>
            <input
              type="text"
              value={inv.footerText}
              onChange={(e) => setInv({ footerText: e.target.value })}
              placeholder="شكراً لتعاملكم معنا..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
            />
          </label>
        </div>

        <div className="space-y-2">
          <div className="font-black text-slate-800 dark:text-slate-200">الأعمدة الظاهرة في جدول الفاتورة</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {INVOICE_COL_LABELS.map((col) => (
              <label
                key={col.key}
                className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                <span className="font-bold">{col.label}</span>
                <input
                  type="checkbox"
                  checked={inv.columns[col.key]}
                  onChange={(e) =>
                    setInv({ columns: { ...inv.columns, [col.key]: e.target.checked } })
                  }
                  className="w-4 h-4 accent-indigo-600"
                />
              </label>
            ))}
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
          <label className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer">
            <span className="font-bold">إظهار الشعار</span>
            <input
              type="checkbox"
              checked={inv.showLogo}
              onChange={(e) => setInv({ showLogo: e.target.checked })}
              className="w-4 h-4 accent-indigo-600"
            />
          </label>
          <label className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer">
            <span className="font-bold">إظهار رمز QR</span>
            <input
              type="checkbox"
              checked={inv.showQrCode}
              onChange={(e) => setInv({ showQrCode: e.target.checked })}
              className="w-4 h-4 accent-indigo-600"
            />
          </label>
          <label className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer">
            <span className="font-bold">إظهار «مدعوم من...»</span>
            <input
              type="checkbox"
              checked={inv.showPoweredBy}
              onChange={(e) => setInv({ showPoweredBy: e.target.checked })}
              className="w-4 h-4 accent-indigo-600"
            />
          </label>
          <label className="flex items-center justify-between p-2.5 rounded-xl border border-amber-300 bg-amber-50/70 dark:bg-amber-950/30 dark:border-amber-800 cursor-pointer">
            <span className="font-black text-amber-900 dark:text-amber-200">قفل القالب عن العميل</span>
            <input
              type="checkbox"
              checked={inv.locked || Boolean(locks.invoiceTemplate)}
              onChange={(e) => {
                const lockedVal = e.target.checked;
                updateDraft((prev) => ({
                  ...prev,
                  invoiceTemplate: {
                    ...(prev.invoiceTemplate || buildDefaultInvoiceTemplate()),
                    locked: lockedVal,
                  },
                  lockedGroups: {
                    ...(prev.lockedGroups || buildDefaultLockedGroups()),
                    invoiceTemplate: lockedVal,
                  },
                }));
              }}
              className="w-4 h-4 accent-amber-600"
            />
          </label>
        </div>

        {/* Live Mini Preview */}
        <div className="p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white text-slate-900 space-y-2">
          <div className="text-[10px] font-bold text-slate-400">معاينة مصغرة مباشرة ({inv.paperSize.toUpperCase()} · {inv.fontFamily} {inv.fontSize}px)</div>
          <div
            className="text-center pb-2 border-b border-dashed"
            style={{ borderColor: inv.primaryColor, fontFamily: `'${inv.fontFamily}', 'Cairo', sans-serif`, fontSize: `${Math.min(14, inv.fontSize)}px` }}
          >
            <div className="font-black" style={{ color: inv.primaryColor }}>{client.storeName}</div>
            {inv.headerText && <div className="text-[11px] font-bold">{inv.headerText}</div>}
            <div className="text-[10px] text-slate-500 font-mono">
              {inv.invoicePrefix || '#'}
              {inv.startingInvoiceNumber > 0 ? inv.startingInvoiceNumber : 1001}
            </div>
          </div>
          <div className="text-[10px] text-slate-600 flex flex-wrap gap-1.5 justify-center">
            {INVOICE_COL_LABELS.filter((c) => inv.columns[c.key]).map((c) => (
              <span key={c.key} className="px-1.5 py-0.5 rounded bg-slate-100 font-bold">{c.label}</span>
            ))}
          </div>
          <div className="text-center text-[10px] text-slate-500 pt-1 border-t border-dashed border-slate-200">
            <div>{inv.footerText || 'شكراً لتعاملكم معنا'}</div>
            {inv.showPoweredBy && <div className="mt-0.5 text-[9px] text-slate-400">مدعوم من منصة المخزن السحابية</div>}
          </div>
        </div>
      </div>
    );
  }

  // ==================== 2. DEFAULTS ====================
  if (subTab === 'defaults') {
    const togglePayMethod = (m: TenantPaymentMethodKey) => {
      const has = defs.allowedPaymentMethods.includes(m);
      if (has && defs.allowedPaymentMethods.length === 1) return; // keep at least one
      setDef({
        allowedPaymentMethods: has
          ? defs.allowedPaymentMethods.filter((x) => x !== m)
          : [...defs.allowedPaymentMethods, m],
      });
    };

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40">
          <div className="flex items-center gap-2">
            <Settings2 className="w-4 h-4 text-indigo-600" />
            <span className="font-black text-slate-900 dark:text-white">الإعدادات الافتراضية للعميل</span>
          </div>
          <button
            type="button"
            onClick={() => toggleLock('defaults')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
              locks.defaults
                ? 'bg-amber-100 text-amber-900 border-amber-300'
                : 'bg-white text-slate-600 border-slate-300'
            }`}
          >
            {locks.defaults ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
            <span>{locks.defaults ? 'مقفل من المالك' : 'غير مقفل'}</span>
          </button>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <label className="space-y-1">
            <span className="font-bold">العملة الافتراضية</span>
            <input
              type="text"
              value={defs.currency}
              onChange={(e) => setDef({ currency: e.target.value })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
            />
          </label>
          <label className="space-y-1">
            <span className="font-bold">قاعدة التقريب</span>
            <select
              value={defs.roundingMode}
              onChange={(e) => setDef({ roundingMode: e.target.value as TenantRoundingMode })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
            >
              {ROUNDING_MODE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="font-bold">نسبة الضريبة (%)</span>
            <input
              type="number"
              min={0}
              max={100}
              step="0.5"
              value={defs.vatRate}
              onChange={(e) => setDef({ vatRate: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="font-bold">الوحدة الافتراضية</span>
            <input
              type="text"
              value={defs.defaultUnit}
              onChange={(e) => setDef({ defaultUnit: e.target.value })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
            />
          </label>
          <label className="space-y-1">
            <span className="font-bold">المخزن الافتراضي</span>
            <select
              value={defs.defaultWarehouseId}
              onChange={(e) => setDef({ defaultWarehouseId: e.target.value })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
            >
              <option value="">المخزن الرئيسي (الافتراضي)</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="font-bold">اللغة الافتراضية</span>
            <select
              value={defs.language}
              onChange={(e) => setDef({ language: e.target.value as TenantLanguage })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
            >
              <option value="ar">العربية (RTL)</option>
              <option value="en">English (LTR)</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="font-bold">اللغات المتاحة للعميل</span>
            <select
              data-testid="owner-tenant-allowed-languages"
              value={
                defs.allowedLanguages && defs.allowedLanguages.length === 1 && defs.allowedLanguages[0] === 'ar'
                  ? 'ar_only'
                  : 'ar_en'
              }
              onChange={(e) => {
                const mode = e.target.value;
                if (mode === 'ar_only') {
                  setDef({ allowedLanguages: ['ar'], language: 'ar' });
                } else {
                  setDef({ allowedLanguages: ['ar', 'en'] });
                }
              }}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
            >
              <option value="ar_en">عربي + إنجليزي</option>
              <option value="ar_only">عربي فقط</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="font-bold">نظام الأرقام الافتراضي</span>
            <select
              data-testid="owner-tenant-numeral-system"
              value={defs.numeralSystem || 'latn'}
              onChange={(e) => setDef({ numeralSystem: e.target.value as 'arab' | 'latn' })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
            >
              <option value="latn">أرقام إنجليزية (0123)</option>
              <option value="arab">أرقام عربية هندية (٠١٢٣)</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="font-bold">نظام التاريخ</span>
            <select
              value={defs.calendarType}
              onChange={(e) => setDef({ calendarType: e.target.value as TenantCalendarType })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
            >
              <option value="gregorian">ميلادي (Gregorian)</option>
              <option value="hijri">هجري (أم القرى)</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="font-bold">المنطقة الزمنية</span>
            <select
              value={defs.timezone}
              onChange={(e) => setDef({ timezone: e.target.value })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
            >
              {TIMEZONE_OPTIONS.map((tz) => (
                <option key={tz.value} value={tz.value}>{tz.label}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="font-bold">بداية السنة المالية</span>
            <select
              value={defs.fiscalYearStartMonth}
              onChange={(e) => setDef({ fiscalYearStartMonth: Number(e.target.value) })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
            >
              {MONTHS_AR.map((m, idx) => (
                <option key={m} value={idx + 1}>{m}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1 sm:col-span-2 lg:col-span-3">
            <span className="font-bold">نمط عرض الشاشة الرئيسية</span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
              {HOME_LAYOUT_MODES.map((opt) => {
                const active = (defs.homeLayoutMode || 'grid') === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    data-testid={`owner-home-layout-${opt.value}`}
                    onClick={() => setDef({ homeLayoutMode: opt.value as HomeLayoutMode })}
                    className={`min-h-[44px] p-3 rounded-xl border text-right transition-all cursor-pointer ${
                      active
                        ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40 dark:border-indigo-500 ring-1 ring-indigo-500/30'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-600'
                    }`}
                  >
                    <div className="font-bold text-slate-900 dark:text-white text-xs">{opt.label}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                      {opt.description}
                    </div>
                  </button>
                );
              })}
            </div>
          </label>
        </div>

        <div className="text-[11px] text-slate-600 dark:text-slate-300 p-2.5 rounded-lg bg-blue-50/60 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900">
          مثال عرض التاريخ الحالي بهذا الإعداد:{' '}
          <strong>{formatDateByTenantCalendar(new Date(), defs)}</strong>
        </div>

        <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer">
          <span className="font-bold">تفعيل ضريبة القيمة المضافة افتراضياً للعميل</span>
          <input
            type="checkbox"
            checked={defs.vatEnabled}
            onChange={(e) => setDef({ vatEnabled: e.target.checked })}
            className="w-4 h-4 accent-indigo-600"
          />
        </label>

        <div className="space-y-2">
          <div className="font-black text-slate-800 dark:text-slate-200">طرق الدفع المتاحة</div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {PAYMENT_METHOD_CATALOG.map((pm) => (
              <label
                key={pm.key}
                className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                <span className="font-bold">{pm.label}</span>
                <input
                  type="checkbox"
                  checked={defs.allowedPaymentMethods.includes(pm.key)}
                  onChange={() => togglePayMethod(pm.key)}
                  className="w-4 h-4 accent-indigo-600"
                />
              </label>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ==================== 3. TERMINOLOGY & TEXTS ====================
  if (subTab === 'terminology') {
    const customTermKeys = Object.keys(term.terms).filter(
      (k) => !TERMINOLOGY_DEFAULT_CATALOG.some((d) => d.key === k)
    );
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40">
          <div className="flex items-center gap-2">
            <Type className="w-4 h-4 text-indigo-600" />
            <span className="font-black text-slate-900 dark:text-white">المصطلحات والنصوص المخصصة</span>
          </div>
          <button
            type="button"
            onClick={() => toggleLock('terminology')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
              locks.terminology
                ? 'bg-amber-100 text-amber-900 border-amber-300'
                : 'bg-white text-slate-600 border-slate-300'
            }`}
          >
            {locks.terminology ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
            <span>{locks.terminology ? 'مقفل من المالك' : 'غير مقفل'}</span>
          </button>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {TERMINOLOGY_DEFAULT_CATALOG.map((item) => (
            <label key={item.key} className="space-y-1">
              <span className="font-bold text-slate-700 dark:text-slate-300">
                {item.label} <span className="text-[10px] text-slate-400">({item.defaultValue})</span>
              </span>
              <input
                type="text"
                value={term.terms[item.key] ?? item.defaultValue}
                onChange={(e) =>
                  setTerm({ terms: { ...term.terms, [item.key]: e.target.value } })
                }
                placeholder={item.defaultValue}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
              />
            </label>
          ))}
        </div>

        {/* Add Custom Term */}
        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
          <div className="font-bold text-slate-800 dark:text-slate-200">إضافة مصطلح مخصص إضافي</div>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              dir="ltr"
              value={newTermKey}
              onChange={(e) => setNewTermKey(e.target.value)}
              placeholder="مفتاح (مثال: client_badge)"
              className="flex-1 min-w-[140px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 font-mono"
            />
            <input
              type="text"
              value={newTermVal}
              onChange={(e) => setNewTermVal(e.target.value)}
              placeholder="النص المخصص"
              className="flex-1 min-w-[160px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5"
            />
            <button
              type="button"
              onClick={() => {
                const k = newTermKey.trim();
                const v = newTermVal.trim();
                if (!k || !v) return;
                setTerm({ terms: { ...term.terms, [k]: v } });
                setNewTermKey('');
                setNewTermVal('');
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>إضافة</span>
            </button>
          </div>
          {customTermKeys.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {customTermKeys.map((k) => (
                <span
                  key={k}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-800 font-bold"
                >
                  <code className="font-mono text-[10px]">{k}</code>: {term.terms[k]}
                  <button
                    type="button"
                    onClick={() => {
                      const next = { ...term.terms };
                      delete next[k];
                      setTerm({ terms: next });
                    }}
                    className="text-rose-500 hover:text-rose-700 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <label className="block space-y-1">
          <span className="font-bold text-slate-700 dark:text-slate-300">رسالة الترحيب في الشاشة الرئيسية</span>
          <input
            type="text"
            value={term.welcomeMessage}
            onChange={(e) => setTerm({ welcomeMessage: e.target.value })}
            placeholder="مثال: أهلاً بكم في نظام شركة النور للتجارة"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
          />
        </label>

        <div className="grid sm:grid-cols-2 gap-3">
          {(
            [
              ['lowStock', 'نص تنبيه نقص المخزون'],
              ['debtOverdue', 'نص تنبيه الديون المتأخرة'],
              ['chequeDue', 'نص تنبيه استحقاق الشيكات'],
              ['nearLimit', 'نص تنبيه الاقتراب من حدود الاستخدام'],
            ] as const
          ).map(([k, label]) => (
            <label key={k} className="space-y-1">
              <span className="font-bold text-slate-700 dark:text-slate-300">{label}</span>
              <input
                type="text"
                value={term.alertMessages[k] || ''}
                onChange={(e) =>
                  setTerm({ alertMessages: { ...term.alertMessages, [k]: e.target.value } })
                }
                placeholder="اتركه فارغاً للنص الافتراضي"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
              />
            </label>
          ))}
        </div>
      </div>
    );
  }

  // ==================== 4. NOTIFICATIONS & USAGE LIMITS ====================
  if (subTab === 'notifications') {
    return (
      <div className="space-y-5">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
              <Bell className="w-4 h-4 text-indigo-600" />
              <span>التنبيهات التي تصل للعميل</span>
            </h4>
            <button
              type="button"
              onClick={() => toggleLock('notifications')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                locks.notifications
                  ? 'bg-amber-100 text-amber-900 border-amber-300'
                  : 'bg-white text-slate-600 border-slate-300'
              }`}
            >
              {locks.notifications ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
              <span>{locks.notifications ? 'مقفل من المالك' : 'غير مقفل'}</span>
            </button>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {(
              [
                ['lowStockAlerts', 'تنبيه نقص المخزون'],
                ['debtOverdueAlerts', 'تنبيه الديون المتأخرة'],
                ['chequeDueAlerts', 'تنبيه استحقاق الشيكات'],
                ['dailyClosingReminder', 'تذكير إغلاق اليومية'],
                ['nearLimitAlerts', 'تنبيه الاقتراب من حدود الباقة'],
              ] as const
            ).map(([k, label]) => (
              <label
                key={k}
                className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                <span className="font-bold">{label}</span>
                <input
                  type="checkbox"
                  checked={notif[k]}
                  onChange={(e) => setNotif({ [k]: e.target.checked })}
                  className="w-4 h-4 accent-indigo-600"
                />
              </label>
            ))}
          </div>
        </div>

        <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-700">
          <div className="flex items-center justify-between">
            <h4 className="font-black text-slate-900 dark:text-white">
              حدود الاستخدام (0 = بدون حد)
            </h4>
            <button
              type="button"
              onClick={() => toggleLock('usageLimits')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                locks.usageLimits
                  ? 'bg-amber-100 text-amber-900 border-amber-300'
                  : 'bg-white text-slate-600 border-slate-300'
              }`}
            >
              {locks.usageLimits ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
              <span>{locks.usageLimits ? 'مقفل من المالك' : 'غير مقفل'}</span>
            </button>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {(
              [
                ['maxMonthlyInvoices', 'أقصى فواتير شهرية'],
                ['maxProducts', 'أقصى عدد أصناف'],
                ['maxUsers', 'أقصى عدد مستخدمين'],
                ['maxBranches', 'أقصى عدد فروع'],
                ['maxDataMb', 'أقصى حجم بيانات (MB)'],
                ['alertThresholdPercent', 'نسبة التنبيه عند الاقتراب (%)'],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className="space-y-1">
                <span className="font-bold">{label}</span>
                <input
                  type="number"
                  min={k === 'alertThresholdPercent' ? 50 : 0}
                  max={k === 'alertThresholdPercent' ? 100 : undefined}
                  value={limits[k]}
                  onChange={(e) => setLimits({ [k]: Math.max(0, Number(e.target.value) || 0) })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 tabular-nums"
                />
              </label>
            ))}
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {usageRows.map((row) => {
              const barColor =
                row.status === 'exceeded'
                  ? 'bg-rose-600'
                  : row.status === 'warning'
                  ? 'bg-amber-500'
                  : 'bg-emerald-500';
              return (
                <div
                  key={row.key}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-1.5"
                >
                  <div className="flex justify-between font-bold">
                    <span>{row.label}</span>
                    <span className="tabular-nums">
                      {row.current} / {row.limit > 0 ? row.limit : '∞'}
                    </span>
                  </div>
                  {row.limit > 0 && (
                    <>
                      <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                        <div
                          className={`h-full ${barColor} transition-all`}
                          style={{ width: `${Math.min(100, row.percent)}%` }}
                        />
                      </div>
                      <div className="text-[10px] font-bold text-slate-500 tabular-nums">
                        {row.percent}% —{' '}
                        {row.status === 'exceeded'
                          ? 'تم الوصول للحد'
                          : row.status === 'warning'
                          ? 'اقتراب من الحد'
                          : 'طبيعي'}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // ==================== 5. OWNER LOCKS ====================
  if (subTab === 'locks') {
    return (
      <div className="space-y-3">
        <div className="p-3 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/60 dark:bg-amber-950/20 text-[11px] text-amber-900 dark:text-amber-200">
          عند قفل أي مجموعة، يراها مدير العميل للقراءة فقط مع رسالة «مقفل من المالك» ولا يستطيع تعديلها لا من الواجهة ولا من السيرفر (Firestore لقالب الفاتورة والإعدادات الافتراضية).
        </div>
        <div className="grid sm:grid-cols-2 gap-2.5">
          {LOCKABLE_GROUPS_CATALOG.map((g) => {
            const locked = Boolean(locks[g.key]);
            return (
              <div
                key={g.key}
                className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                  locked
                    ? 'bg-amber-50/60 border-amber-300 dark:bg-amber-950/30 dark:border-amber-800'
                    : 'bg-white border-slate-200 dark:bg-slate-900 dark:border-slate-700'
                }`}
              >
                <div>
                  <div className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                    {locked ? (
                      <Lock className="w-3.5 h-3.5 text-amber-600" />
                    ) : (
                      <Unlock className="w-3.5 h-3.5 text-slate-400" />
                    )}
                    <span>{g.label}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">{g.description}</p>
                </div>
                <button
                  type="button"
                  onClick={() => toggleLock(g.key)}
                  className={`px-3 py-1.5 rounded-lg font-bold shrink-0 cursor-pointer ${
                    locked
                      ? 'bg-amber-600 text-white hover:bg-amber-700'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  {locked ? 'فك القفل' : 'قفل'}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ==================== 6. COPY FROM CLIENT & REUSABLE TEMPLATES ====================
  if (subTab === 'templates') {
    const selectedSource = otherClients.find((c) => c.id === copySourceId);
    return (
      <div className="space-y-5">
        {/* Section Picker */}
        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 space-y-2">
          <div className="font-black text-slate-900 dark:text-white">
            الأقسام المشمولة بالنسخ أو الحفظ كقالب (بدون أي بيانات تشغيلية إطلاقاً)
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
            {TEMPLATE_SECTION_CATALOG.map((sec) => (
              <label
                key={sec.key}
                className="flex items-center gap-2 p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={selectedSections.includes(sec.key)}
                  onChange={() => toggleSection(sec.key)}
                  className="w-3.5 h-3.5 accent-indigo-600"
                />
                <span className="font-bold text-[11px]">{sec.label}</span>
              </label>
            ))}
          </div>
        </div>

        {/* Copy from another client */}
        <div className="p-4 rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/40 dark:bg-indigo-950/20 space-y-3">
          <div className="font-black text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
            <Copy className="w-4 h-4" />
            <span>نسخ إعدادات من عميل آخر</span>
          </div>
          {otherClients.length === 0 ? (
            <p className="text-[11px] text-slate-500">لا يوجد عملاء آخرون حالياً للنسخ منهم.</p>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={copySourceId}
                onChange={(e) => setCopySourceId(e.target.value)}
                className="flex-1 min-w-[200px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-bold"
              >
                {otherClients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.storeName} ({c.activity})
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={busyAction || !selectedSource || selectedSections.length === 0}
                onClick={async () => {
                  if (!selectedSource) return;
                  setBusyAction(true);
                  try {
                    await onCopyFromClient(selectedSource, selectedSections);
                  } finally {
                    setBusyAction(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>نسخ الإعدادات المحددة</span>
              </button>
            </div>
          )}
        </div>

        {/* Save current client config as reusable template */}
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3">
          <div className="font-black text-slate-900 dark:text-white">
            حفظ إعدادات «{client.storeName}» كقالب عملاء مخصص
          </div>
          <div className="grid sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={tplName}
              onChange={(e) => setTplName(e.target.value)}
              placeholder="اسم القالب (مثال: قالب تجارة سباكة وكهرباء)"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
            />
            <input
              type="text"
              value={tplDesc}
              onChange={(e) => setTplDesc(e.target.value)}
              placeholder="وصف مختصر (اختياري)"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
            />
          </div>
          <button
            type="button"
            disabled={busyAction || !tplName.trim() || selectedSections.length === 0}
            onClick={async () => {
              setBusyAction(true);
              try {
                await onSaveAsTemplate(tplName.trim(), tplDesc.trim(), selectedSections);
                setTplName('');
                setTplDesc('');
              } finally {
                setBusyAction(false);
              }
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>حفظ كقالب عملاء</span>
          </button>
        </div>

        {/* Saved Templates Library */}
        <div className="space-y-2">
          <div className="font-black text-slate-900 dark:text-white">
            قوالب العملاء المحفوظة ({templates.length})
          </div>
          {templates.length === 0 ? (
            <p className="text-[11px] text-slate-500 p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center">
              لا توجد قوالب مخصصة محفوظة بعد.
            </p>
          ) : (
            <div className="space-y-2">
              {templates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="space-y-0.5">
                    <div className="font-black text-slate-900 dark:text-white">{tpl.name}</div>
                    {tpl.description && <div className="text-[11px] text-slate-500">{tpl.description}</div>}
                    <div className="text-[10px] text-slate-400">
                      {tpl.includedSections.map(getTemplateSectionLabelAr).join(' · ')}
                      {tpl.sourceTenantName ? ` — من: ${tpl.sourceTenantName}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={async () => {
                        setBusyAction(true);
                        try {
                          await onApplyTemplate(tpl);
                        } finally {
                          setBusyAction(false);
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer"
                    >
                      تطبيق على العميل
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteTemplate(tpl.id)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                      title="حذف القالب"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==================== 7. SETTINGS CHANGE AUDIT LOG + ROLLBACK ====================
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 font-black text-slate-900 dark:text-white">
        <History className="w-4 h-4 text-indigo-600" />
        <span>سجل تغييرات إعدادات «{client.storeName}» ({auditEntries.length})</span>
      </div>
      {auditEntries.length === 0 ? (
        <div className="p-6 text-center text-slate-500 rounded-xl border border-dashed border-slate-300 dark:border-slate-700">
          لم يُسجل أي تغيير بعد. كل حفظ أو نسخ أو تطبيق قالب أو قفل سيظهر هنا مع إمكانية التراجع.
        </div>
      ) : (
        <div className="space-y-2">
          {auditEntries.map((entry) => {
            const badge = AUDIT_ACTION_BADGE[entry.action] || AUDIT_ACTION_BADGE.update;
            const expanded = expandedAuditId === entry.id;
            return (
              <div
                key={entry.id}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-black border ${badge.cls}`}>
                        {badge.label}
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white">{entry.summary}</span>
                      {entry.rolledBackAt && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                          تم التراجع
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-500 tabular-nums">
                      {entry.actor} · {formatDateTimeArabic(entry.timestamp)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setExpandedAuditId(expanded ? null : entry.id)}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-[11px] cursor-pointer"
                    >
                      {expanded ? 'إخفاء الفروق' : 'عرض القديم / الجديد'}
                    </button>
                    {!entry.rolledBackAt && (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={async () => {
                          setBusyAction(true);
                          try {
                            await onRollbackAudit(entry);
                          } finally {
                            setBusyAction(false);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-bold text-[11px] cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>تراجع</span>
                      </button>
                    )}
                  </div>
                </div>
                {expanded && (
                  <div className="grid sm:grid-cols-2 gap-2 text-[10px]" dir="ltr">
                    <div className="p-2 rounded-lg bg-rose-50/70 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900 overflow-x-auto">
                      <div className="font-bold text-rose-700 mb-1">القيمة القديمة</div>
                      <pre className="font-mono whitespace-pre-wrap break-all">
                        {(() => {
                          try {
                            return JSON.stringify(JSON.parse(entry.oldSnapshotJson), null, 2);
                          } catch {
                            return entry.oldSnapshotJson;
                          }
                        })()}
                      </pre>
                    </div>
                    <div className="p-2 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900 overflow-x-auto">
                      <div className="font-bold text-emerald-700 mb-1">القيمة الجديدة</div>
                      <pre className="font-mono whitespace-pre-wrap break-all">
                        {(() => {
                          try {
                            return JSON.stringify(JSON.parse(entry.newSnapshotJson), null, 2);
                          } catch {
                            return entry.newSnapshotJson;
                          }
                        })()}
                      </pre>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
