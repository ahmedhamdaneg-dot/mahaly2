import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bell,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Filter,
  History,
  LayoutGrid,
  Loader2,
  Lock,
  MousePointerClick,
  Palette,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Trash2,
  Type,
  XCircle,
} from 'lucide-react';
import { HOME_SECTIONS } from '../config/navigationConfig';
import { CATEGORIES } from '../data/seedData';
import { OwnerImpersonationMode } from '../types/impersonation';
import { SaaSClientRecord } from '../types/marketing';
import { TenantLifecycleData } from '../types/phase25';
import { PlatformControlState } from '../types/platform';
import { CategoryId, NavTab, PagePermission, Product, UserRole, Warehouse } from '../types/store';
import {
  CustomFieldDefinition,
  CustomFieldType,
  DashboardKpiKey,
  FieldVisibilityMode,
  SensitiveInfoKey,
  TenantActionKey,
  TenantBrandingAuditEntry,
  TenantBrandingPendingChange,
  TenantCustomTemplate,
  TenantCustomizationConfig,
  TenantFormId,
  TenantSettingsAuditEntry,
  TenantTemplateSectionKey,
  TileColorKey,
  TileIconKey,
} from '../types/tenantCustomization';
import {
  approvePendingBrandingChange,
  deleteTenantTemplate,
  loadLocalTenantSettingsAudit,
  loadLocalTenantTemplates,
  loadTenantCustomizationForClient,
  loadTenantCustomizationFromCloud,
  loadTenantSettingsAudit,
  loadTenantTemplates,
  markTenantAuditRolledBack,
  rejectPendingBrandingChange,
  rollbackTenantBrandingAuditEntry,
  saveTenantCustomization,
  saveTenantTemplate,
} from '../services/tenantCustomizationSync';
import { buildPublicBrandingProjection } from '../utils/platformControl';
import {
  applyClientTemplateToConfig,
  buildClientTemplateFromConfig,
  computeRollbackConfig,
  copyTenantCustomizationFromSource,
  createDefaultTenantCustomization,
  DASHBOARD_KPI_CATALOG,
  normalizeTenantCustomization,
  ROLE_LABELS_AR,
  runCustomizationEnforcementSelfCheck,
  SENSITIVE_INFO_CATALOG,
  syncDerivedCustomizationFlags,
  TENANT_ACTION_CATALOG,
  TENANT_FORM_CATALOG,
  TenantUsageSnapshot,
  TILE_COLOR_OPTIONS,
  TILE_ICON_OPTIONS,
} from '../utils/tenantCustomization';
import {
  BUILT_IN_SCREEN_PRESETS,
  SCREEN_SECTIONS,
  TENANT_SCREEN_CATALOG,
} from '../utils/tenantLifecycle';
import {
  AdvancedSubTabId,
  OwnerClientAdvancedTabs,
} from './OwnerClientAdvancedTabs';
import { OwnerPermissionsInspector } from './OwnerPermissionsInspector';

type SubTabId =
  | 'screens'
  | 'inspector'
  | 'fields'
  | 'actions'
  | 'sensitive'
  | 'restrictions'
  | AdvancedSubTabId
  | 'verify';

const SUB_TABS: {
  id: SubTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'screens', label: 'الشاشات والبلاطات', icon: LayoutGrid },
  { id: 'branding', label: 'هوية المحل', icon: Palette },
  { id: 'inspector', label: 'مفتش الصلاحيات', icon: ShieldAlert },
  { id: 'fields', label: 'الحقول والنماذج', icon: Sliders },
  { id: 'actions', label: 'الأزرار والإجراءات', icon: MousePointerClick },
  { id: 'sensitive', label: 'المعلومات الحساسة', icon: EyeOff },
  { id: 'restrictions', label: 'تقييد القوائم والبحث', icon: Filter },
  { id: 'invoice', label: 'الفاتورة والطباعة', icon: Printer },
  { id: 'defaults', label: 'الإعدادات الافتراضية', icon: Settings2 },
  { id: 'terminology', label: 'المصطلحات والنصوص', icon: Type },
  { id: 'notifications', label: 'الإشعارات والحدود', icon: Bell },
  { id: 'locks', label: 'أقفال المالك', icon: Lock },
  { id: 'templates', label: 'نسخ وقوالب العملاء', icon: Copy },
  { id: 'audit', label: 'سجل التغييرات والتراجع', icon: History },
  { id: 'verify', label: 'الإنفاذ والاختبار', icon: ShieldCheck },
];

const ROLES: UserRole[] = ['admin', 'accountant', 'cashier', 'warehouse'];

interface OwnerClientCustomizationPanelProps {
  client: SaaSClientRecord;
  allClients?: SaaSClientRecord[];
  products: Product[];
  warehouses?: Warehouse[];
  usageSnapshot?: TenantUsageSnapshot;
  lifecycleData: TenantLifecycleData;
  onUpdateLifecycleData: (next: TenantLifecycleData) => void;
  onAppendAudit: (action: string, target: string, details: string) => Promise<void>;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
  onEnterClient?: (
    client: SaaSClientRecord,
    mode: OwnerImpersonationMode,
    initialRole?: UserRole
  ) => void;
  platformControl?: PlatformControlState | null;
  rolePermissionsMap?: Partial<Record<UserRole, Record<NavTab, PagePermission>>>;
  initialSubTab?: SubTabId;
}

export const OwnerClientCustomizationPanel: React.FC<OwnerClientCustomizationPanelProps> = ({
  client,
  allClients = [],
  products,
  warehouses = [],
  usageSnapshot,
  lifecycleData,
  onUpdateLifecycleData,
  onAppendAudit,
  onNotify,
  onEnterClient,
  platformControl,
  rolePermissionsMap,
  initialSubTab = 'screens',
}) => {
  const [subTab, setSubTab] = useState<SubTabId>(initialSubTab);
  // Phase 39: NEVER seed draft from stale localStorage or legacy screenConfigs.hiddenTabs.
  // Wait for the latest cloud snapshot from loadTenantCustomizationFromCloud().
  const [draft, setDraft] = useState<TenantCustomizationConfig>(() =>
    createDefaultTenantCustomization(client.id)
  );
  const [lastSaved, setLastSaved] = useState<TenantCustomizationConfig>(() =>
    createDefaultTenantCustomization(client.id)
  );
  const [loadingCloud, setLoadingCloud] = useState(true);
  const [cloudSource, setCloudSource] = useState<'cloud' | 'local' | 'default'>('default');
  const [saveConflict, setSaveConflict] = useState<{
    cloudConfig: TenantCustomizationConfig;
    pendingOverride?: TenantCustomizationConfig;
    pendingAuditAction?: TenantSettingsAuditEntry['action'];
    pendingSummary?: string;
  } | null>(null);
  const [templates, setTemplates] = useState<TenantCustomTemplate[]>(() =>
    loadLocalTenantTemplates()
  );
  const [auditEntries, setAuditEntries] = useState<TenantSettingsAuditEntry[]>(() =>
    loadLocalTenantSettingsAudit(client.id)
  );
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [selectedForm, setSelectedForm] = useState<TenantFormId>('salesInvoice');
  const [productSearch, setProductSearch] = useState('');

  // Custom field builder inputs
  const [newCfLabel, setNewCfLabel] = useState('');
  const [newCfType, setNewCfType] = useState<CustomFieldType>('text');
  const [newCfRequired, setNewCfRequired] = useState(false);
  const [newCfOptions, setNewCfOptions] = useState('');

  const reloadFromCloud = async (showToast = false) => {
    setLoadingCloud(true);
    setSaveConflict(null);
    try {
      const [loadedRes, tpls, aud] = await Promise.all([
        loadTenantCustomizationFromCloud(client.id, {
          legacyScreenHiddenTabs: lifecycleData.screenConfigs[client.id]?.hiddenTabs,
        }),
        loadTenantTemplates(),
        loadTenantSettingsAudit(client.id),
      ]);
      setDraft(loadedRes.config);
      setLastSaved(loadedRes.config);
      setCloudSource(loadedRes.source);
      setTemplates(tpls);
      setAuditEntries(aud);
      setDirty(false);
      if (loadedRes.migrated) {
        onUpdateLifecycleData({
          ...lifecycleData,
          screenConfigs: {
            ...lifecycleData.screenConfigs,
            [client.id]: {
              tenantId: client.id,
              hiddenTabs: loadedRes.config.hiddenTabs,
              appliedPresetId: loadedRes.config.appliedPresetId,
              maxAllowedScreens:
                loadedRes.legacyMaxAllowedScreens ??
                lifecycleData.screenConfigs[client.id]?.maxAllowedScreens,
              updatedAt: loadedRes.config.updatedAt,
              updatedBy: loadedRes.config.updatedBy,
            },
          },
        });
        const totalMoved =
          loadedRes.migratedFromLegacyScreens.length + loadedRes.migratedFromHiddenTiles.length;
        if (totalMoved > 0) {
          onNotify(
            `تم ترحيل صلاحيات الشاشات لمرة واحدة إلى المصدر الموحّد (${totalMoved} عنصر).`,
            'info'
          );
        }
      } else if (showToast) {
        onNotify('تم تحميل أحدث نسخة من السحابة.', 'success');
      }
    } finally {
      setLoadingCloud(false);
    }
  };

  useEffect(() => {
    let active = true;
    setLoadingCloud(true);
    setSaveConflict(null);
    void Promise.all([
      loadTenantCustomizationFromCloud(client.id, {
        legacyScreenHiddenTabs: lifecycleData.screenConfigs[client.id]?.hiddenTabs,
      }),
      loadTenantTemplates(),
      loadTenantSettingsAudit(client.id),
    ]).then(([loadedRes, tpls, aud]) => {
      if (!active) return;
      setDraft(loadedRes.config);
      setLastSaved(loadedRes.config);
      setCloudSource(loadedRes.source);
      setTemplates(tpls);
      setAuditEntries(aud);
      setDirty(false);
      setLoadingCloud(false);
      if (loadedRes.migrated) {
        onUpdateLifecycleData({
          ...lifecycleData,
          screenConfigs: {
            ...lifecycleData.screenConfigs,
            [client.id]: {
              tenantId: client.id,
              hiddenTabs: loadedRes.config.hiddenTabs,
              appliedPresetId: loadedRes.config.appliedPresetId,
              maxAllowedScreens:
                loadedRes.legacyMaxAllowedScreens ??
                lifecycleData.screenConfigs[client.id]?.maxAllowedScreens,
              updatedAt: loadedRes.config.updatedAt,
              updatedBy: loadedRes.config.updatedBy,
            },
          },
        });
      }
    });
    return () => {
      active = false;
    };
  }, [client.id]);

  const updateDraft = (updater: (prev: TenantCustomizationConfig) => TenantCustomizationConfig) => {
    setDraft((prev) => syncDerivedCustomizationFlags(updater(prev)));
    setDirty(true);
  };

  // Build ordered flat list of all Home tiles for tile editor
  const allHomeTiles = useMemo(() => {
    const base = HOME_SECTIONS.flatMap((sec) =>
      sec.items.map((item) => ({
        key: item.key,
        tab: item.tab,
        defaultLabel: item.label,
        sectionTitle: sec.groupTitle,
      }))
    );
    const order = draft.tileOrder;
    if (order.length === 0) return base;
    const idxMap = new Map<string, number>();
    order.forEach((k, i) => idxMap.set(k, i));
    return [...base].sort((a, b) => {
      const ia = idxMap.get(a.key) ?? 9999;
      const ib = idxMap.get(b.key) ?? 9999;
      return ia - ib;
    });
  }, [draft.tileOrder]);

  const moveTile = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= allHomeTiles.length) return;
    const keys = allHomeTiles.map((t) => t.key);
    const tmp = keys[index];
    keys[index] = keys[target];
    keys[target] = tmp;
    updateDraft((prev) => ({
      ...prev,
      tileOrder: keys,
    }));
  };

  const handleApplyPreset = (presetId: string) => {
    const preset = BUILT_IN_SCREEN_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const protectedSet = new Set<NavTab>(
      TENANT_SCREEN_CATALOG.filter((s) => s.isCoreProtected).map((s) => s.tab)
    );
    const cleanHidden = preset.hiddenTabs.filter((t) => !protectedSet.has(t));
    updateDraft((prev) => ({
      ...prev,
      hiddenTabs: cleanHidden,
      appliedPresetId: preset.id,
      landingScreen:
        prev.landingScreen !== 'home' && cleanHidden.includes(prev.landingScreen)
          ? 'home'
          : prev.landingScreen,
    }));
    onNotify(`تم تطبيق قالب «${preset.name}» — يمكنك التعديل ثم الحفظ.`, 'info');
  };

  const handleToggleScreen = (tab: NavTab) => {
    const meta = TENANT_SCREEN_CATALOG.find((s) => s.tab === tab);
    if (meta?.isCoreProtected) {
      onNotify('هذه الشاشة الأساسية محمية ولا يمكن إخفاؤها.', 'info');
      return;
    }
    updateDraft((prev) => {
      const exists = prev.hiddenTabs.includes(tab);
      const nextHidden = exists
        ? prev.hiddenTabs.filter((t) => t !== tab)
        : [...prev.hiddenTabs, tab];
      return {
        ...prev,
        hiddenTabs: nextHidden,
        appliedPresetId: undefined,
        landingScreen:
          prev.landingScreen !== 'home' && nextHidden.includes(prev.landingScreen)
            ? 'home'
            : prev.landingScreen,
      };
    });
  };

  const handleToggleSection = (sectionId: string, enable: boolean) => {
    const sectionTabs = TENANT_SCREEN_CATALOG.filter(
      (s) => s.sectionId === sectionId && !s.isCoreProtected
    ).map((s) => s.tab);
    const set = new Set(sectionTabs);
    updateDraft((prev) => {
      const nextHidden = enable
        ? prev.hiddenTabs.filter((t) => !set.has(t))
        : Array.from(new Set([...prev.hiddenTabs, ...sectionTabs]));
      return {
        ...prev,
        hiddenTabs: nextHidden,
        appliedPresetId: undefined,
        landingScreen:
          prev.landingScreen !== 'home' && nextHidden.includes(prev.landingScreen)
            ? 'home'
            : prev.landingScreen,
      };
    });
  };

  const handleSave = async (
    overrideConfig?: TenantCustomizationConfig,
    auditAction?: TenantSettingsAuditEntry['action'],
    customSummary?: string,
    forceOverwrite = false
  ): Promise<TenantCustomizationConfig | null> => {
    if (loadingCloud) {
      onNotify('يرجى انتظار انتهاء تحميل أحدث نسخة من السحابة أولاً.', 'info');
      return null;
    }
    setSaving(true);
    try {
      const normalized = normalizeTenantCustomization(overrideConfig || draft, client.id);
      const res = await saveTenantCustomization(
        {
          ...normalized,
          migratedScreens: true,
          updatedBy: 'صاحب التطبيق',
        },
        {
          prev: lastSaved,
          tenantName: client.storeName,
          actor: 'صاحب التطبيق',
          action: auditAction,
          customSummary,
        },
        {
          expectedVersion: lastSaved.version,
          expectedUpdatedAt: lastSaved.updatedAt,
          forceOverwrite,
          maxAllowedScreens: lifecycleData.screenConfigs[client.id]?.maxAllowedScreens,
          clearLocalAfterCloudSave: true,
        }
      );

      if (res.conflict && res.cloudConfig) {
        setSaveConflict({
          cloudConfig: res.cloudConfig,
          pendingOverride: overrideConfig,
          pendingAuditAction: auditAction,
          pendingSummary: customSummary,
        });
        onNotify(
          'تحذير: تم تعديل إعدادات هذا العميل من متصفح/جلسة أخرى — لم نكتب فوق النسخة الأحدث.',
          'error'
        );
        return null;
      }

      setSaveConflict(null);
      setDraft(res.saved);
      setLastSaved(res.saved);
      setCloudSource(res.cloudSynced ? 'cloud' : 'local');
      setDirty(false);
      if (res.auditEntry) {
        setAuditEntries((prev) => [res.auditEntry!, ...prev]);
      }

      // Sync derived compatibility mirror in React state (read-only mirror; never authority)
      const nextScreenConfigs = {
        ...lifecycleData.screenConfigs,
        [client.id]: {
          tenantId: client.id,
          hiddenTabs: res.saved.hiddenTabs,
          appliedPresetId: res.saved.appliedPresetId,
          maxAllowedScreens: lifecycleData.screenConfigs[client.id]?.maxAllowedScreens,
          updatedAt: res.saved.updatedAt,
          updatedBy: res.saved.updatedBy,
        },
      };
      onUpdateLifecycleData({
        ...lifecycleData,
        screenConfigs: nextScreenConfigs,
      });

      await onAppendAudit(
        'tenant_customization_saved',
        client.storeName,
        customSummary ||
          `حفظ تخصيص العميل (إصدار #${res.saved.version}): ${res.saved.hiddenTabs.length} شاشة مخفية، ${res.saved.disabledActions.length} إجراء معطّل، حد الخصم ${res.saved.restrictions.maxDiscountPercent}%${res.cloudSynced ? ' (مزامنة سحابية ✓)' : ' (محلي فقط)'}`
      );
      onNotify(
        res.cloudSynced
          ? 'تم حفظ تخصيص العميل وتفعيله على الواجهة والسيرفر (Firestore) ومسح النسخة المحلية القديمة.'
          : 'تم حفظ تخصيص العميل محلياً بنجاح (سيتم مزامنته عند اتصال المالك).',
        'success'
      );
      return res.saved;
    } catch {
      onNotify('تعذّر حفظ تخصيص العميل، يرجى المحاولة مرة أخرى.', 'error');
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleCopyFromClient = async (
    sourceClient: SaaSClientRecord,
    sections: TenantTemplateSectionKey[]
  ) => {
    const sourceCfg = await loadTenantCustomizationForClient(sourceClient.id);
    const merged = copyTenantCustomizationFromSource(sourceCfg, draft, sections, 'صاحب التطبيق');
    await handleSave(
      merged,
      'copy_from_client',
      `نسخ إعدادات (${sections.length} قسم) من العميل «${sourceClient.storeName}» بدون بيانات تشغيلية`
    );
  };

  const handleSaveAsTemplate = async (
    name: string,
    description: string,
    sections: TenantTemplateSectionKey[]
  ) => {
    const tpl = buildClientTemplateFromConfig({
      name,
      description,
      source: draft,
      sourceTenantName: client.storeName,
      sections,
      createdBy: 'صاحب التطبيق',
    });
    const res = await saveTenantTemplate(tpl);
    setTemplates(res.list);
    await onAppendAudit(
      'tenant_template_saved',
      tpl.name,
      `حفظ قالب عملاء جديد «${tpl.name}» من العميل «${client.storeName}» (${sections.length} قسم)`
    );
    onNotify(`تم حفظ القالب «${tpl.name}» بنجاح.`, 'success');
  };

  const handleApplyTemplate = async (tpl: TenantCustomTemplate) => {
    const merged = applyClientTemplateToConfig(tpl, draft, 'صاحب التطبيق');
    await handleSave(
      merged,
      'apply_template',
      `تطبيق قالب العملاء «${tpl.name}» (${tpl.includedSections.length} قسم)`
    );
  };

  const handleDeleteTemplate = async (tplId: string) => {
    const res = await deleteTenantTemplate(tplId);
    setTemplates(res.list);
    onNotify('تم حذف القالب من المكتبة.', 'info');
  };

  const handleRollbackAudit = async (entry: TenantSettingsAuditEntry) => {
    const rolled = computeRollbackConfig(entry, draft, 'صاحب التطبيق');
    await handleSave(
      rolled,
      'rollback',
      `تراجع عن التغيير: ${entry.summary}`
    );
    const updatedAud = await markTenantAuditRolledBack(entry.id, client.id);
    setAuditEntries(updatedAud);
  };

  const handleAddCustomField = () => {
    const label = newCfLabel.trim();
    if (!label) {
      onNotify('يرجى كتابة اسم الحقل المخصص.', 'error');
      return;
    }
    const newField: CustomFieldDefinition = {
      id: `cf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      formId: selectedForm,
      label,
      type: newCfType,
      visibility: 'visible',
      required: newCfRequired,
      defaultValue: '',
      options:
        newCfType === 'select'
          ? newCfOptions
              .split(/[,،\n]/)
              .map((s) => s.trim())
              .filter(Boolean)
          : undefined,
      order: draft.forms[selectedForm].customFields.length,
    };
    updateDraft((prev) => ({
      ...prev,
      forms: {
        ...prev.forms,
        [selectedForm]: {
          ...prev.forms[selectedForm],
          customFields: [...prev.forms[selectedForm].customFields, newField],
        },
      },
    }));
    setNewCfLabel('');
    setNewCfOptions('');
    setNewCfRequired(false);
  };

  const moveFormField = (idx: number, delta: -1 | 1) => {
    const form = draft.forms[selectedForm];
    const target = idx + delta;
    if (target < 0 || target >= form.fields.length) return;
    const nextFields = [...form.fields];
    const tmp = nextFields[idx];
    nextFields[idx] = nextFields[target];
    nextFields[target] = tmp;
    const reordered = nextFields.map((f, i) => ({ ...f, order: i }));
    updateDraft((prev) => ({
      ...prev,
      forms: {
        ...prev.forms,
        [selectedForm]: {
          ...prev.forms[selectedForm],
          fields: reordered,
        },
      },
    }));
  };

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products.slice(0, 60);
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.barcode || '').toLowerCase().includes(q)
      )
      .slice(0, 60);
  }, [products, productSearch]);

  const selfChecks = useMemo(
    () => runCustomizationEnforcementSelfCheck(draft),
    [draft]
  );

  const visibleLandingOptions = useMemo(() => {
    const hidden = new Set(draft.hiddenTabs);
    return TENANT_SCREEN_CATALOG.filter((s) => !hidden.has(s.tab));
  }, [draft.hiddenTabs]);

  const activeFormCfg = draft.forms[selectedForm];

  return (
    <div className="space-y-4 text-xs" dir="rtl">
      {/* Header Save Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/70 dark:bg-indigo-950/30">
        <div>
          <div className="font-black text-indigo-950 dark:text-indigo-200 text-sm flex flex-wrap items-center gap-2">
            <span>تخصيص العميل الكامل — {client.storeName}</span>
            <span className="px-2 py-0.5 rounded-md bg-white/80 dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
              {loadingCloud
                ? 'جاري التحميل من السحابة...'
                : cloudSource === 'cloud'
                  ? `السحابة · إصدار #${lastSaved.version || 0}`
                  : cloudSource === 'local'
                    ? `محلي · إصدار #${lastSaved.version || 0}`
                    : 'افتراضي جديد'}
            </span>
          </div>
          <p className="text-[11px] text-indigo-800/80 dark:text-indigo-300/80">
            المصدر الوحيد لظهور الشاشات والبلاطات: <code className="font-mono font-bold">customization.hiddenTabs</code>. الإخفاء لا يحذف أي بيانات أبداً.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {dirty && (
            <span className="px-2 py-1 rounded-md bg-amber-100 text-amber-800 border border-amber-300 font-bold text-[10px]">
              تغييرات غير محفوظة
            </span>
          )}
          <button
            type="button"
            disabled={loadingCloud || saving}
            onClick={() => void reloadFromCloud(true)}
            title="إعادة تحميل أحدث نسخة من السحابة"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingCloud ? 'animate-spin' : ''}`} />
            <span>تحديث</span>
          </button>
          <button
            type="button"
            disabled={loadingCloud || saving}
            onClick={() => {
              const reset = createDefaultTenantCustomization(client.id, [], 'صاحب التطبيق');
              setDraft({
                ...reset,
                migratedScreens: true,
                version: lastSaved.version || 0,
              });
              setDirty(true);
              onNotify('تمت إعادة التخصيص للافتراضي — اضغط حفظ للتطبيق.', 'info');
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>إعادة للافتراضي</span>
          </button>
          <button
            type="button"
            data-testid="save-tenant-customization-btn"
            disabled={saving || loadingCloud}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-extrabold cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'جاري الحفظ...' : loadingCloud ? 'جاري التحميل...' : 'حفظ وتطبيق على العميل'}</span>
          </button>
        </div>
      </div>

      {/* Cloud Loading Indicator */}
      {loadingCloud && (
        <div
          data-testid="customization-loading-cloud"
          className="flex items-center gap-2 p-3 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 text-blue-800 dark:text-blue-200 font-bold"
        >
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          <span>جاري تحميل أحدث نسخة من إعدادات العميل من السحابة...</span>
        </div>
      )}

      {/* Optimistic Concurrency Conflict Banner */}
      {saveConflict && (
        <div
          data-testid="customization-conflict-banner"
          className="p-3.5 rounded-xl border-2 border-rose-400 bg-rose-50 dark:bg-rose-950/40 dark:border-rose-700 space-y-2"
        >
          <div className="flex items-start gap-2 text-rose-900 dark:text-rose-100">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="font-black text-sm">
                تعارض إصدارات — توجد نسخة أحدث على السحابة (إصدار #{saveConflict.cloudConfig.version || 0})
              </div>
              <p className="text-[11px]">
                تم تعديل هذا العميل من متصفح أو جلسة أخرى بعد فتح هذه الشاشة (إصدار مسودتك: #{lastSaved.version || 0}). تم إيقاف الحفظ حتى لا نكتب فوق التعديلات الأحدث بصمت.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              data-testid="conflict-reload-cloud-btn"
              onClick={() => {
                setDraft(saveConflict.cloudConfig);
                setLastSaved(saveConflict.cloudConfig);
                setSaveConflict(null);
                setDirty(false);
                onNotify('تم تحميل أحدث نسخة من السحابة بأمان.', 'info');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>تحميل أحدث نسخة من السحابة</span>
            </button>
            <button
              type="button"
              data-testid="conflict-force-overwrite-btn"
              disabled={saving}
              onClick={() =>
                void handleSave(
                  saveConflict.pendingOverride,
                  saveConflict.pendingAuditAction,
                  saveConflict.pendingSummary,
                  true
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              <span>الاحتفاظ بتعديلاتي والكتابة فوقها</span>
            </button>
          </div>
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
        {SUB_TABS.map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              data-testid={`customization-subtab-${t.id}`}
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                active
                  ? 'bg-slate-900 text-white dark:bg-indigo-600'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* ==================== 1. SCREENS & TILES ==================== */}
      {subTab === 'screens' && (
        <div className="space-y-5">
          {/* Presets & Landing Screen */}
          <div className="grid lg:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
              <div className="font-black text-slate-900 dark:text-white">قوالب جاهزة (تُطبَّق ثم تُعدَّل)</div>
              <div className="flex flex-wrap gap-1.5">
                {BUILT_IN_SCREEN_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`customization-preset-${preset.id}`}
                    onClick={() => handleApplyPreset(preset.id)}
                    className={`px-2.5 py-1.5 rounded-lg border font-bold cursor-pointer ${
                      draft.appliedPresetId === preset.id
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-400'
                    }`}
                  >
                    {preset.id === 'basic'
                      ? 'أساسي'
                      : preset.id === 'intermediate'
                      ? 'متوسط'
                      : preset.id === 'full'
                      ? 'كامل'
                      : 'بدون شركاء وضرائب'}
                  </button>
                ))}
              </div>
            </div>
            <label className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1.5 block">
              <span className="font-black text-slate-900 dark:text-white block">
                الشاشة الأولى التي تفتح بعد الدخول
              </span>
              <select
                data-testid="landing-screen-select"
                value={draft.landingScreen}
                onChange={(e) =>
                  updateDraft((prev) => ({
                    ...prev,
                    landingScreen: e.target.value as 'home' | NavTab,
                  }))
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-bold"
              >
                <option value="home">الشاشة الرئيسية (البلاطات)</option>
                {visibleLandingOptions.map((s) => (
                  <option key={s.tab} value={s.tab}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Sections & Screens */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-black text-slate-900 dark:text-white">
                تشغيل / إيقاف الأقسام والشاشات ({draft.hiddenTabs.length} شاشة مخفية)
              </h4>
              {draft.hiddenTabs.length > 0 && (
                <button
                  type="button"
                  data-testid="show-all-screens-btn"
                  onClick={() => {
                    updateDraft((prev) => ({
                      ...prev,
                      hiddenTabs: [],
                      appliedPresetId: 'full',
                    }));
                    onNotify('تم إظهار جميع الشاشات — اضغط حفظ لتثبيت التغيير.', 'info');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>إظهار جميع الشاشات</span>
                </button>
              )}
            </div>
            <div className="grid md:grid-cols-2 gap-3">
              {SCREEN_SECTIONS.map((sec) => {
                const secScreens = TENANT_SCREEN_CATALOG.filter((s) => s.sectionId === sec.id);
                const manageable = secScreens.filter((s) => !s.isCoreProtected);
                const enabledCount = manageable.filter(
                  (s) => !draft.hiddenTabs.includes(s.tab)
                ).length;
                const allEnabled = enabledCount === manageable.length;
                return (
                  <div
                    key={sec.id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-100 dark:border-slate-800">
                      <div>
                        <div className="font-black text-slate-900 dark:text-white">{sec.label}</div>
                        <div className="text-[10px] text-slate-500">
                          {enabledCount}/{manageable.length} مفعّل
                        </div>
                      </div>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => handleToggleSection(sec.id, true)}
                          className={`px-2 py-1 rounded text-[10px] font-bold cursor-pointer ${
                            allEnabled
                              ? 'bg-emerald-600 text-white'
                              : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                          }`}
                        >
                          تشغيل الكل
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleSection(sec.id, false)}
                          className="px-2 py-1 rounded text-[10px] font-bold bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 cursor-pointer"
                        >
                          إيقاف الكل
                        </button>
                      </div>
                    </div>
                    <div className="space-y-1">
                      {secScreens.map((screen) => {
                        const hidden = draft.hiddenTabs.includes(screen.tab);
                        return (
                          <label
                            key={screen.tab}
                            className={`flex items-center justify-between px-2 py-1.5 rounded-lg border cursor-pointer ${
                              hidden
                                ? 'bg-rose-50/40 border-rose-200 dark:bg-rose-950/20 dark:border-rose-900'
                                : 'bg-white dark:bg-slate-800/50 border-slate-200 dark:border-slate-700'
                            } ${screen.isCoreProtected ? 'opacity-65 cursor-not-allowed' : ''}`}
                          >
                            <span className="font-bold truncate">{screen.label}</span>
                            <input
                              type="checkbox"
                              data-testid={`screen-toggle-${screen.tab}`}
                              disabled={Boolean(screen.isCoreProtected)}
                              checked={!hidden}
                              onChange={() => handleToggleScreen(screen.tab)}
                              className="w-4 h-4 accent-indigo-600"
                            />
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Home Tiles Customizer (visibility strictly derived from screen hiddenTabs) */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-black text-slate-900 dark:text-white">
                ترتيب بلاطات الشاشة الرئيسية وتغيير الاسم / الأيقونة / اللون
              </h4>
              <span className="text-[10px] font-bold text-slate-500">
                ظهور البلاطة يتبع حالة شاشتها تلقائياً من <code className="font-mono">hiddenTabs</code>
              </span>
            </div>
            <div className="max-h-96 overflow-y-auto space-y-1.5 border border-slate-200 dark:border-slate-700 rounded-xl p-2">
              {allHomeTiles.map((tile, idx) => {
                const ov = draft.tileOverrides[tile.key] || {};
                const derivedHidden = draft.hiddenTabs.includes(tile.tab);
                const patchTile = (patch: Partial<typeof ov>) => {
                  updateDraft((prev) => ({
                    ...prev,
                    tileOverrides: {
                      ...prev.tileOverrides,
                      [tile.key]: {
                        ...prev.tileOverrides[tile.key],
                        tileKey: tile.key,
                        ...patch,
                      },
                    },
                  }));
                };
                return (
                  <div
                    key={tile.key}
                    className={`grid grid-cols-1 md:grid-cols-12 gap-2 items-center p-2 rounded-lg border ${
                      derivedHidden
                        ? 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 opacity-70'
                        : 'bg-white dark:bg-slate-800/50 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <div className="md:col-span-3 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => moveTile(idx, -1)}
                        disabled={idx === 0}
                        aria-label="تحريك لأعلى"
                        className="p-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveTile(idx, 1)}
                        disabled={idx === allHomeTiles.length - 1}
                        aria-label="تحريك لأسفل"
                        className="p-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <span className="text-[10px] text-slate-500 truncate">{tile.sectionTitle}</span>
                    </div>
                    <input
                      type="text"
                      value={ov.label ?? tile.defaultLabel}
                      onChange={(e) => patchTile({ label: e.target.value })}
                      placeholder={tile.defaultLabel}
                      className="md:col-span-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 font-bold"
                    />
                    <select
                      value={ov.icon || 'default'}
                      onChange={(e) => patchTile({ icon: e.target.value as TileIconKey })}
                      className="md:col-span-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1"
                    >
                      {TILE_ICON_OPTIONS.map((ic) => (
                        <option key={ic.value} value={ic.value}>
                          {ic.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={ov.color || 'default'}
                      onChange={(e) => patchTile({ color: e.target.value as TileColorKey })}
                      className="md:col-span-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1"
                    >
                      {TILE_COLOR_OPTIONS.map((co) => (
                        <option key={co.value} value={co.value}>
                          {co.label}
                        </option>
                      ))}
                    </select>
                    <div
                      title="يتم التحكم في ظهور البلاطة من خلال إظهار/إخفاء شاشتها أعلاه فقط"
                      className={`md:col-span-2 inline-flex items-center justify-center gap-1 px-2 py-1 rounded font-bold text-[10px] ${
                        derivedHidden
                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                          : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                      }`}
                    >
                      {derivedHidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                      <span>{derivedHidden ? 'مخفية مع الشاشة' : 'ظاهرة'}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ==================== 1B. PERMISSIONS INSPECTOR ==================== */}
      {subTab === 'inspector' && (
        <OwnerPermissionsInspector
          client={client}
          customization={draft}
          legacyScreenHiddenTabs={lifecycleData.screenConfigs[client.id]?.hiddenTabs}
          platformControl={platformControl}
          rolePermissionsMap={rolePermissionsMap}
          onEnterClient={onEnterClient}
        />
      )}

      {/* ==================== 2. FIELDS & FORMS ==================== */}
      {subTab === 'fields' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {TENANT_FORM_CATALOG.map((f) => (
              <button
                key={f.id}
                type="button"
                data-testid={`form-select-${f.id}`}
                onClick={() => setSelectedForm(f.id)}
                className={`px-3 py-1.5 rounded-lg font-bold border cursor-pointer ${
                  selectedForm === f.id
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="space-y-2 border border-slate-200 dark:border-slate-700 rounded-xl p-3">
            <div className="font-black text-slate-900 dark:text-white mb-2">
              حقول النموذج (ظهور / إجباري / قراءة فقط / تسمية / قيمة افتراضية / ترتيب)
            </div>
            {activeFormCfg.fields.map((field, idx) => {
              const patchField = (patch: Partial<typeof field>) => {
                updateDraft((prev) => ({
                  ...prev,
                  forms: {
                    ...prev.forms,
                    [selectedForm]: {
                      ...prev.forms[selectedForm],
                      fields: prev.forms[selectedForm].fields.map((item) =>
                        item.fieldKey === field.fieldKey ? { ...item, ...patch } : item
                      ),
                    },
                  },
                }));
              };
              return (
                <div
                  key={field.fieldKey}
                  className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700"
                >
                  <div className="md:col-span-2 flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveFormField(idx, -1)}
                      disabled={idx === 0}
                      className="p-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveFormField(idx, 1)}
                      disabled={idx === activeFormCfg.fields.length - 1}
                      className="p-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    <span className="font-mono text-[10px] text-slate-500 truncate">
                      {field.fieldKey}
                    </span>
                  </div>
                  <input
                    type="text"
                    value={field.label}
                    onChange={(e) => patchField({ label: e.target.value })}
                    placeholder={field.defaultLabel}
                    className="md:col-span-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 font-bold"
                  />
                  <select
                    value={field.visibility}
                    onChange={(e) =>
                      patchField({ visibility: e.target.value as FieldVisibilityMode })
                    }
                    className="md:col-span-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 font-bold"
                  >
                    <option value="visible">ظاهر</option>
                    <option value="readonly">للقراءة فقط</option>
                    <option value="hidden">مخفي</option>
                  </select>
                  <input
                    type="text"
                    value={field.defaultValue}
                    onChange={(e) => patchField({ defaultValue: e.target.value })}
                    placeholder="قيمة افتراضية"
                    className="md:col-span-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1"
                  />
                  <label className="md:col-span-2 flex items-center justify-center gap-1.5 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      data-testid={`field-required-${selectedForm}-${field.fieldKey}`}
                      checked={field.required}
                      onChange={(e) => patchField({ required: e.target.checked })}
                      className="w-4 h-4 accent-indigo-600"
                    />
                    <span>إجباري</span>
                  </label>
                </div>
              );
            })}
          </div>

          {/* Custom fields builder */}
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3">
            <div className="font-black text-slate-900 dark:text-white">
              الحقول المخصصة لهذا النموذج ({activeFormCfg.customFields.length})
            </div>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
              <input
                type="text"
                value={newCfLabel}
                onChange={(e) => setNewCfLabel(e.target.value)}
                placeholder="اسم الحقل المخصص (مثال: رقم اللوحة / كود الموقع)"
                className="md:col-span-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5"
              />
              <select
                value={newCfType}
                onChange={(e) => setNewCfType(e.target.value as CustomFieldType)}
                className="md:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 font-bold"
              >
                <option value="text">نص</option>
                <option value="number">رقم</option>
                <option value="date">تاريخ</option>
                <option value="select">قائمة اختيار</option>
                <option value="checkbox">نعم / لا</option>
              </select>
              {newCfType === 'select' ? (
                <input
                  type="text"
                  value={newCfOptions}
                  onChange={(e) => setNewCfOptions(e.target.value)}
                  placeholder="خيارات مفصولة بفاصلة"
                  className="md:col-span-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
                />
              ) : (
                <label className="md:col-span-3 flex items-center gap-1.5 font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newCfRequired}
                    onChange={(e) => setNewCfRequired(e.target.checked)}
                    className="w-4 h-4 accent-indigo-600"
                  />
                  <span>حقل إجباري</span>
                </label>
              )}
              <button
                type="button"
                onClick={handleAddCustomField}
                className="md:col-span-3 inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة حقل</span>
              </button>
            </div>
            {activeFormCfg.customFields.length > 0 && (
              <div className="space-y-1.5">
                {activeFormCfg.customFields.map((cf) => (
                  <div
                    key={cf.id}
                    className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  >
                    <div>
                      <span className="font-bold text-slate-900 dark:text-white">{cf.label}</span>
                      <span className="text-slate-500 mr-2">
                        ({cf.type}
                        {cf.required ? ' · إجباري' : ''}
                        {cf.options?.length ? ` · ${cf.options.join(' / ')}` : ''})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        updateDraft((prev) => ({
                          ...prev,
                          forms: {
                            ...prev.forms,
                            [selectedForm]: {
                              ...prev.forms[selectedForm],
                              customFields: prev.forms[selectedForm].customFields.filter(
                                (item) => item.id !== cf.id
                              ),
                            },
                          },
                        }))
                      }
                      className="p-1 rounded text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== 3. BUTTONS & ACTIONS ==================== */}
      {subTab === 'actions' && (
        <div className="grid sm:grid-cols-2 gap-2.5">
          {TENANT_ACTION_CATALOG.map((action) => {
            const enabled = draft.actions[action.key] !== false;
            return (
              <label
                key={action.key}
                className={`p-3.5 rounded-xl border flex items-start justify-between gap-3 cursor-pointer ${
                  enabled
                    ? 'bg-white dark:bg-slate-800/50 border-slate-200 dark:border-slate-700'
                    : 'bg-rose-50/50 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-black text-slate-900 dark:text-white">{action.label}</span>
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                        action.serverEnforced
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900'
                          : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {action.serverEnforced ? 'سيرفر + واجهة' : 'واجهة'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">{action.description}</p>
                </div>
                <input
                  type="checkbox"
                  data-testid={`action-toggle-${action.key}`}
                  checked={enabled}
                  onChange={(e) =>
                    updateDraft((prev) => ({
                      ...prev,
                      actions: {
                        ...prev.actions,
                        [action.key]: e.target.checked,
                      } as Record<TenantActionKey, boolean>,
                    }))
                  }
                  className="w-4 h-4 mt-1 accent-indigo-600 shrink-0"
                />
              </label>
            );
          })}
        </div>
      )}

      {/* ==================== 4. SENSITIVE INFO & KPIs ==================== */}
      {subTab === 'sensitive' && (
        <div className="space-y-5">
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-xl">
            <table className="w-full text-right">
              <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                <tr>
                  <th className="p-2.5 font-black">المعلومة الحساسة</th>
                  {ROLES.map((r) => (
                    <th key={r} className="p-2.5 font-black text-center">
                      {ROLE_LABELS_AR[r]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {SENSITIVE_INFO_CATALOG.map((info) => (
                  <tr
                    key={info.key}
                    className="border-t border-slate-200 dark:border-slate-700"
                  >
                    <td className="p-2.5">
                      <div className="font-bold text-slate-900 dark:text-white">{info.label}</div>
                      <div className="text-[10px] text-slate-500">{info.description}</div>
                    </td>
                    {ROLES.map((role) => {
                      const checked = draft.sensitiveVisibility[role]?.[info.key] !== false;
                      return (
                        <td key={role} className="p-2.5 text-center">
                          <input
                            type="checkbox"
                            data-testid={`sensitive-${role}-${info.key}`}
                            checked={checked}
                            onChange={(e) =>
                              updateDraft((prev) => ({
                                ...prev,
                                sensitiveVisibility: {
                                  ...prev.sensitiveVisibility,
                                  [role]: {
                                    ...prev.sensitiveVisibility[role],
                                    [info.key]: e.target.checked,
                                  } as Record<SensitiveInfoKey, boolean>,
                                },
                              }))
                            }
                            className="w-4 h-4 accent-indigo-600 cursor-pointer"
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-2.5">
            <h4 className="font-black text-slate-900 dark:text-white">
              إظهار / إخفاء أرقام الداشبورد بشكل منفرد
            </h4>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {DASHBOARD_KPI_CATALOG.map((kpi) => {
                const enabled = draft.dashboardKpis[kpi.key] !== false;
                return (
                  <label
                    key={kpi.key}
                    className={`flex items-center justify-between p-2.5 rounded-lg border cursor-pointer ${
                      enabled
                        ? 'bg-white dark:bg-slate-800/50 border-slate-200 dark:border-slate-700'
                        : 'bg-rose-50/40 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900'
                    }`}
                  >
                    <span className="font-bold">{kpi.label}</span>
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          dashboardKpis: {
                            ...prev.dashboardKpis,
                            [kpi.key]: e.target.checked,
                          } as Record<DashboardKpiKey, boolean>,
                        }))
                      }
                      className="w-4 h-4 accent-indigo-600"
                    />
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ==================== 5. LIST & TRADE RESTRICTIONS ==================== */}
      {subTab === 'restrictions' && (
        <div className="space-y-5">
          <div className="grid sm:grid-cols-3 gap-3">
            <label className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1.5 block">
              <span className="font-bold block">الحد الأقصى للخصم (%)</span>
              <input
                type="number"
                min={0}
                max={100}
                data-testid="restriction-max-discount"
                value={draft.restrictions.maxDiscountPercent}
                onChange={(e) =>
                  updateDraft((prev) => ({
                    ...prev,
                    restrictions: {
                      ...prev.restrictions,
                      maxDiscountPercent: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                    },
                  }))
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-bold tabular-nums"
              />
            </label>
            <label className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1.5 block">
              <span className="font-bold block">منع تعديل الفاتورة بعد (ساعة — 0 = مفتوح)</span>
              <input
                type="number"
                min={0}
                max={8760}
                data-testid="restriction-edit-window"
                value={draft.restrictions.invoiceEditWindowHours}
                onChange={(e) =>
                  updateDraft((prev) => ({
                    ...prev,
                    restrictions: {
                      ...prev.restrictions,
                      invoiceEditWindowHours: Math.max(0, Math.round(Number(e.target.value) || 0)),
                    },
                  }))
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-bold tabular-nums"
              />
            </label>
            <label className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 cursor-pointer">
              <div>
                <div className="font-bold">منع البيع بأقل من التكلفة</div>
                <div className="text-[10px] text-slate-500">يمنع إتمام فاتورة بها صنف تحت سعر الشراء</div>
              </div>
              <input
                type="checkbox"
                data-testid="restriction-below-cost"
                checked={draft.restrictions.preventSellBelowCost}
                onChange={(e) =>
                  updateDraft((prev) => ({
                    ...prev,
                    restrictions: {
                      ...prev.restrictions,
                      preventSellBelowCost: e.target.checked,
                    },
                  }))
                }
                className="w-4 h-4 accent-indigo-600"
              />
            </label>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2.5">
            <div className="font-black text-slate-900 dark:text-white">
              الأقسام المخفية من نقطة البيع والبحث
            </div>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((cat) => {
                const hidden = draft.restrictions.posHiddenCategories.includes(cat.id as CategoryId);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() =>
                      updateDraft((prev) => {
                        const list = prev.restrictions.posHiddenCategories;
                        const next = hidden
                          ? list.filter((c) => c !== cat.id)
                          : [...list, cat.id as CategoryId];
                        return {
                          ...prev,
                          restrictions: {
                            ...prev.restrictions,
                            posHiddenCategories: next,
                          },
                        };
                      })
                    }
                    className={`px-3 py-1.5 rounded-lg border font-bold cursor-pointer ${
                      hidden
                        ? 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800'
                        : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {hidden ? 'مخفي: ' : ''}
                    {cat.shortLabel || cat.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-black text-slate-900 dark:text-white">
                  تقييد الأصناف الظاهرة في نقطة البيع
                </div>
                <div className="text-[10px] text-slate-500">
                  {draft.restrictions.posAllowedProductIds.length === 0
                    ? 'حالياً: جميع الأصناف ظاهرة (اختر أصنافاً لتقييد الكاشير بها فقط).'
                    : `مقيّد بـ ${draft.restrictions.posAllowedProductIds.length} صنف فقط.`}
                </div>
              </div>
              {draft.restrictions.posAllowedProductIds.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    updateDraft((prev) => ({
                      ...prev,
                      restrictions: { ...prev.restrictions, posAllowedProductIds: [] },
                    }))
                  }
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
                >
                  إظهار الكل
                </button>
              )}
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5" />
              <input
                type="text"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="ابحث بالاسم أو الباركود..."
                className="w-full pr-8 pl-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
            <div className="max-h-56 overflow-y-auto grid sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
              {filteredProducts.map((p) => {
                const selected = draft.restrictions.posAllowedProductIds.includes(p.id);
                return (
                  <label
                    key={p.id}
                    className={`flex items-center gap-2 p-2 rounded-lg border cursor-pointer ${
                      selected
                        ? 'bg-indigo-50 border-indigo-300 dark:bg-indigo-950/40 dark:border-indigo-700'
                        : 'bg-white dark:bg-slate-800/50 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={(e) =>
                        updateDraft((prev) => {
                          const list = prev.restrictions.posAllowedProductIds;
                          const next = e.target.checked
                            ? Array.from(new Set([...list, p.id]))
                            : list.filter((id) => id !== p.id);
                          return {
                            ...prev,
                            restrictions: { ...prev.restrictions, posAllowedProductIds: next },
                          };
                        })
                      }
                      className="w-3.5 h-3.5 accent-indigo-600"
                    />
                    <span className="truncate font-bold">{p.name}</span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ==================== PHASE 28-C & 44 ADVANCED TABS ==================== */}
      {(subTab === 'branding' ||
        subTab === 'invoice' ||
        subTab === 'defaults' ||
        subTab === 'terminology' ||
        subTab === 'notifications' ||
        subTab === 'locks' ||
        subTab === 'templates' ||
        subTab === 'audit') && (
        <OwnerClientAdvancedTabs
          subTab={subTab}
          client={client}
          allClients={allClients}
          warehouses={warehouses}
          usageSnapshot={
            usageSnapshot || {
              monthlyInvoices: 0,
              products: products.length,
              users: client.maxUsers || 1,
              branches: client.maxBranches || 1,
              dataMb: 0,
            }
          }
          draft={draft}
          updateDraft={updateDraft}
          templates={templates}
          auditEntries={auditEntries}
          onCopyFromClient={handleCopyFromClient}
          onSaveAsTemplate={handleSaveAsTemplate}
          onApplyTemplate={handleApplyTemplate}
          onDeleteTemplate={handleDeleteTemplate}
          onRollbackAudit={handleRollbackAudit}
          platformBrandName={platformControl?.branding?.storeName || 'المخزن الشامل'}
          onApproveBrandingChange={async (pending: TenantBrandingPendingChange, note?: string) => {
            const fallback = platformControl
              ? buildPublicBrandingProjection(platformControl)
              : undefined;
            const res = await approvePendingBrandingChange({
              config: draft,
              pending,
              reviewer: 'مالك النظام',
              reviewNote: note,
              platformFallback: fallback,
            });
            setDraft(res.config);
            setLastSaved(res.config);
            setDirty(false);
            await onAppendAudit(
              'اعتماد تعديل هوية عميل',
              client.storeName,
              `اعتماد حقول: ${pending.changedFields.join('، ')}${note ? ` — ${note}` : ''}`
            );
            onNotify(
              res.cloudSynced
                ? 'تم اعتماد وتطبيق تعديل الهوية ونشره للعميل.'
                : 'تم اعتماد التعديل محلياً (تعذرت المزامنة السحابية حالياً).',
              res.cloudSynced ? 'success' : 'info'
            );
          }}
          onRejectBrandingChange={async (pending: TenantBrandingPendingChange, note?: string) => {
            const res = await rejectPendingBrandingChange({
              config: draft,
              pending,
              reviewer: 'مالك النظام',
              reviewNote: note,
            });
            setDraft(res.config);
            setLastSaved(res.config);
            setDirty(false);
            await onAppendAudit(
              'رفض تعديل هوية عميل',
              client.storeName,
              `رفض حقول: ${pending.changedFields.join('، ')}${note ? ` — ${note}` : ''}`
            );
            onNotify('تم رفض طلب تعديل الهوية.', 'info');
          }}
          onRollbackBrandingAudit={async (entry: TenantBrandingAuditEntry) => {
            const fallback = platformControl
              ? buildPublicBrandingProjection(platformControl)
              : undefined;
            const res = await rollbackTenantBrandingAuditEntry({
              config: draft,
              entry,
              actor: 'مالك النظام',
              platformFallback: fallback,
            });
            setDraft(res.config);
            setLastSaved(res.config);
            setDirty(false);
            await onAppendAudit(
              'تراجع عن تعديل هوية عميل',
              client.storeName,
              `استعادة القيم السابقة للحقول: ${entry.changedFields.join('، ')}`
            );
            onNotify('تم التراجع واستعادة الهوية السابقة بنجاح.', 'success');
          }}
        />
      )}

      {/* ==================== 6. ENFORCEMENT & VERIFICATION ==================== */}
      {subTab === 'verify' && (
        <div className="space-y-4">
          <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/20 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="font-black text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                <span>فحص الإنفاذ (واجهة + قواعد Firestore)</span>
              </div>
              <p className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80">
                تأكد من الحفظ أولاً، ثم استخدم زر «شاهد كـ كاشير» لاختبار التغييرات عملياً.
              </p>
            </div>
            {onEnterClient && (
              <button
                type="button"
                data-testid="verify-view-as-cashier-btn"
                onClick={async () => {
                  if (dirty) {
                    await handleSave();
                  }
                  onEnterClient(client, 'preview', 'cashier');
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-extrabold cursor-pointer"
              >
                <Eye className="w-4 h-4" />
                <span>شاهد كـ كاشير</span>
              </button>
            )}
          </div>

          <div className="space-y-2">
            {selfChecks.map((check) => (
              <div
                key={check.id}
                className={`p-3 rounded-xl border flex items-start gap-2.5 ${
                  check.passed
                    ? 'bg-emerald-50/50 border-emerald-200 dark:bg-emerald-950/20 dark:border-emerald-900'
                    : 'bg-amber-50/50 border-amber-200 dark:bg-amber-950/20 dark:border-amber-900'
                }`}
              >
                {check.passed ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                )}
                <div className="space-y-0.5">
                  <div className="font-black text-slate-900 dark:text-white">{check.label}</div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">
                    {check.detail}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 text-[11px] text-slate-600 dark:text-slate-300 flex items-start gap-2">
            <XCircle className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <span>
              تذكير أمني: تُحفظ قيود العميل في <code className="font-mono">tenantCustomization/&#123;tenantId&#125;</code> ولا يملك أي مستخدم داخل العميل صلاحية تعديلها. عند محاولة فتح شاشة مخفية عبر الرابط <code className="font-mono">?screen=...</code> أو تنفيذ إجراء معطّل مباشرة من السيرفر، يُرفض الطلب فوراً.
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
