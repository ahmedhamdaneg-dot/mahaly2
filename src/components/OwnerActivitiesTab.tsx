import React, { useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  Check,
  CheckCircle2,
  Download,
  Eye,
  FileJson,
  Layers,
  Lock,
  Plus,
  Printer,
  RotateCcw,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  BusinessProfile,
  BusinessProfileId,
  BusinessTerminologyMap,
  CustomFieldDef,
  CustomFieldType,
  OperationalModuleFlag,
  PosLayoutMode,
} from '../types/businessProfile';
import type { LicensePlan } from '../types/platform';
import type { InvoicePaperSize } from '../types/store';
import {
  BUILT_IN_BUSINESS_PROFILES,
  exportBusinessProfileJson,
  importBusinessProfileJson,
  isModuleUnlockedByPlan,
  OPERATIONAL_MODULE_GATES,
  PHARMACY_LEGAL_NOTICE,
} from '../utils/businessProfiles';
import { PLAN_LABELS_AR } from '../utils/platformControl';

export interface OwnerActivitiesTabProps {
  profiles: BusinessProfile[];
  activeTenantProfileId?: BusinessProfileId;
  onSaveProfiles: (next: BusinessProfile[]) => Promise<void>;
  onSelectTenantProfile?: (profileId: BusinessProfileId) => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const TERMINOLOGY_LABELS: { key: keyof BusinessTerminologyMap; label: string }[] = [
  { key: 'item', label: 'مفرد الصنف' },
  { key: 'items', label: 'جمع الأصناف' },
  { key: 'category', label: 'مفرد القسم' },
  { key: 'categories', label: 'جمع الأقسام' },
  { key: 'customer', label: 'مفرد العميل' },
  { key: 'customers', label: 'جمع العملاء' },
  { key: 'supplier', label: 'المورد' },
  { key: 'saleInvoice', label: 'فاتورة البيع' },
  { key: 'purchaseInvoice', label: 'فاتورة الشراء' },
  { key: 'stock', label: 'المخزون' },
  { key: 'unit', label: 'الوحدة' },
  { key: 'pos', label: 'نقطة البيع' },
];

const FIELD_TYPE_LABELS: Record<CustomFieldType, string> = {
  text: 'نص',
  number: 'رقم',
  select: 'قائمة اختيار',
  date: 'تاريخ',
  boolean: 'نعم / لا',
};

const POS_LAYOUT_LABELS: Record<PosLayoutMode, string> = {
  standard: 'قياسي (مواد بناء / عام)',
  supermarket: 'سريع (باركود / تعليق / ميزان)',
  clothing: 'شبكة مقاس × لون (ملابس)',
  pharmacy: 'بحث المادة الفعالة والبدائل (صيدلية)',
};

const PAPER_SIZE_LABELS: Record<InvoicePaperSize, string> = {
  a4: 'A4 (كامل)',
  a5: 'A5 (نصف صفحة)',
  '80mm': 'حراري 80مم',
  '58mm': 'حراري 58مم',
};

const PLAN_OPTIONS: LicensePlan[] = ['trial', 'monthly', 'yearly', 'lifetime'];

export const OwnerActivitiesTab: React.FC<OwnerActivitiesTabProps> = ({
  profiles,
  activeTenantProfileId = 'building',
  onSaveProfiles,
  onSelectTenantProfile,
  onNotify,
}) => {
  const [selectedId, setSelectedId] = useState<string>(
    profiles[0]?.id || 'building'
  );
  const [draft, setDraft] = useState<BusinessProfile>(() =>
    JSON.parse(JSON.stringify(profiles[0] || BUILT_IN_BUSINESS_PROFILES[0]))
  );
  const [editorSection, setEditorSection] = useState<
    'general' | 'terminology' | 'fields' | 'modules' | 'invoice'
  >('general');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newShortName, setNewShortName] = useState('');
  const [newIdSlug, setNewIdSlug] = useState('');
  const [newDesc, setNewDesc] = useState('');

  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldKey, setNewFieldKey] = useState('');
  const [newFieldType, setNewFieldType] = useState<CustomFieldType>('text');
  const [newFieldOptions, setNewFieldOptions] = useState('');
  const [newFieldSearch, setNewFieldSearch] = useState(true);
  const [newFieldReport, setNewFieldReport] = useState(false);
  const [newFieldInvoice, setNewFieldInvoice] = useState(false);

  const [newCategoryInput, setNewCategoryInput] = useState('');
  const [saving, setSaving] = useState(false);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const selectedProfile = useMemo(
    () => profiles.find((p) => p.id === selectedId) || profiles[0],
    [profiles, selectedId]
  );

  const selectProfile = (p: BusinessProfile) => {
    setSelectedId(p.id);
    setDraft(JSON.parse(JSON.stringify(p)));
  };

  const handleToggleEnabled = async (profileId: string) => {
    const next = profiles.map((p) =>
      p.id === profileId
        ? { ...p, enabled: !p.enabled, updatedAt: new Date().toISOString() }
        : p
    );
    await onSaveProfiles(next);
    if (draft.id === profileId) {
      setDraft((prev) => ({ ...prev, enabled: !prev.enabled }));
    }
    onNotify('تم تحديث حالة تفعيل النشاط.', 'success');
  };

  const handleSaveCurrentDraft = async () => {
    if (!draft.name.trim()) {
      onNotify('يرجى إدخال اسم ملف النشاط.', 'error');
      return;
    }
    setSaving(true);
    try {
      const updatedDraft: BusinessProfile = {
        ...draft,
        name: draft.name.trim(),
        shortName: draft.shortName.trim() || draft.name.trim(),
        updatedAt: new Date().toISOString(),
      };
      const exists = profiles.some((p) => p.id === updatedDraft.id);
      const next = exists
        ? profiles.map((p) => (p.id === updatedDraft.id ? updatedDraft : p))
        : [...profiles, updatedDraft];
      await onSaveProfiles(next);
      setDraft(updatedDraft);
      onNotify(`تم حفظ تعديلات نشاط "${updatedDraft.name}" بنجاح.`, 'success');
    } finally {
      setSaving(false);
    }
  };

  const handleResetToBuiltIn = async () => {
    const builtIn = BUILT_IN_BUSINESS_PROFILES.find((b) => b.id === draft.id);
    if (!builtIn) return;
    const restored = JSON.parse(JSON.stringify(builtIn)) as BusinessProfile;
    restored.updatedAt = new Date().toISOString();
    setDraft(restored);
    const next = profiles.map((p) => (p.id === restored.id ? restored : p));
    await onSaveProfiles(next);
    onNotify(`تمت استعادة الإعدادات الافتراضية لنشاط "${restored.name}".`, 'info');
  };

  const handleCreateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newName.trim();
    const slug = newIdSlug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '_')
      .slice(0, 32);
    if (!cleanName || !slug) {
      onNotify('يرجى إدخال اسم النشاط والمعرّف الإنجليزي.', 'error');
      return;
    }
    if (profiles.some((p) => p.id === slug)) {
      onNotify('يوجد نشاط بنفس المعرّف بالفعل.', 'error');
      return;
    }
    const baseTemplate = BUILT_IN_BUSINESS_PROFILES.find((p) => p.id === 'general')!;
    const created: BusinessProfile = {
      ...JSON.parse(JSON.stringify(baseTemplate)),
      id: slug,
      name: cleanName,
      shortName: newShortName.trim() || cleanName,
      description: newDesc.trim() || `ملف نشاط مخصص: ${cleanName}`,
      isBuiltIn: false,
      enabled: true,
      updatedAt: new Date().toISOString(),
    };
    const next = [...profiles, created];
    await onSaveProfiles(next);
    selectProfile(created);
    setShowCreateModal(false);
    setNewName('');
    setNewShortName('');
    setNewIdSlug('');
    setNewDesc('');
    onNotify(`تم إنشاء ملف نشاط جديد "${cleanName}".`, 'success');
  };

  const handleDeleteCustomProfile = async (id: string) => {
    const target = profiles.find((p) => p.id === id);
    if (!target || target.isBuiltIn) return;
    const next = profiles.filter((p) => p.id !== id);
    await onSaveProfiles(next);
    if (next[0]) selectProfile(next[0]);
    onNotify(`تم حذف النشاط المخصص "${target.name}".`, 'info');
  };

  const handleExportJson = () => {
    const json = exportBusinessProfileJson(draft);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `business-profile-${draft.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(`تم تصدير ملف النشاط (${draft.id}.json).`, 'success');
  };

  const handleImportJsonFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const res = importBusinessProfileJson(text);
    if (!res.ok || !res.profile) {
      onNotify(res.error || 'ملف JSON غير صالح.', 'error');
      return;
    }
    const imported = res.profile;
    const exists = profiles.some((p) => p.id === imported.id);
    const next = exists
      ? profiles.map((p) => (p.id === imported.id ? imported : p))
      : [...profiles, imported];
    await onSaveProfiles(next);
    selectProfile(imported);
    onNotify(`تم استيراد ملف النشاط "${imported.name}" بنجاح.`, 'success');
  };

  const handleAddCustomField = () => {
    const label = newFieldLabel.trim();
    const rawKey =
      newFieldKey.trim() ||
      `field_${Date.now().toString(36).slice(-4)}`;
    const key = rawKey.replace(/[^a-zA-Z0-9_]/g, '_');
    if (!label) {
      onNotify('يرجى إدخال اسم الحقل الإضافي.', 'error');
      return;
    }
    if (draft.customFields.some((f) => f.key === key)) {
      onNotify('مفتاح الحقل موجود بالفعل في هذا النشاط.', 'error');
      return;
    }
    const def: CustomFieldDef = {
      id: `cf_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      key,
      label,
      type: newFieldType,
      options:
        newFieldType === 'select'
          ? newFieldOptions
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : undefined,
      showInSearch: newFieldSearch,
      showInReports: newFieldReport,
      showInInvoice: newFieldInvoice,
    };
    setDraft((prev) => ({
      ...prev,
      customFields: [...prev.customFields, def],
    }));
    setNewFieldLabel('');
    setNewFieldKey('');
    setNewFieldOptions('');
  };

  const handleAddCategory = () => {
    const cat = newCategoryInput.trim();
    if (!cat || draft.defaultCategories.includes(cat)) return;
    setDraft((prev) => ({
      ...prev,
      defaultCategories: [...prev.defaultCategories, cat],
    }));
    setNewCategoryInput('');
  };

  return (
    <div className="space-y-5" dir="rtl" data-testid="owner-activities-tab">
      {/* Header Bar */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <Briefcase className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
              محرك الأنشطة المتكيفة (Business Profiles)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              تحكم في المصطلحات، الحقول الإضافية، الوحدات التشغيلية، وقوالب الفواتير لكل نشاط بدون تعديل كود أو التأثير على المعادلات المالية.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={importInputRef}
            type="file"
            accept="application/json"
            onChange={handleImportJsonFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>استيراد JSON</span>
          </button>
          <button
            type="button"
            data-testid="export-profile-json-btn"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>تصدير JSON</span>
          </button>
          <button
            type="button"
            data-testid="create-activity-profile-btn"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>نشاط جديد</span>
          </button>
        </div>
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Profiles List (Left/Right in RTL) */}
        <div className="xl:col-span-4 space-y-2.5">
          <div className="text-xs font-bold text-slate-500 dark:text-slate-400 px-1 flex items-center justify-between">
            <span>ملفات الأنشطة ({profiles.length})</span>
            <span>{profiles.filter((p) => p.enabled).length} مفعّل</span>
          </div>
          <div className="space-y-2 max-h-[760px] overflow-y-auto pl-1">
            {profiles.map((p) => {
              const isSelected = p.id === draft.id;
              const isCurrentTenant = p.id === activeTenantProfileId;
              return (
                <div
                  key={p.id}
                  data-testid={`activity-profile-card-${p.id}`}
                  className={`rounded-xl border p-3.5 transition cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-500 shadow-sm'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                  onClick={() => selectProfile(p)}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-extrabold text-sm text-slate-900 dark:text-white">
                          {p.shortName || p.name}
                        </span>
                        {isCurrentTenant && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                            نشط حالياً
                          </span>
                        )}
                        {!p.isBuiltIn && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300">
                            مخصص
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                        {p.description}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-[10px] text-slate-500 font-mono">
                        <span className="whitespace-nowrap">{p.customFields.length} حقول</span>
                        <span className="whitespace-nowrap">{Object.values(p.enabledModules).filter(Boolean).length} وحدات</span>
                        <span className="whitespace-nowrap">الباقة: {PLAN_LABELS_AR[p.minPlanTier]}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleEnabled(p.id);
                      }}
                      title={p.enabled ? 'تعطيل النشاط' : 'تفعيل النشاط'}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold border shrink-0 cursor-pointer ${
                        p.enabled
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-500'
                      }`}
                    >
                      {p.enabled ? 'مفعّل' : 'معطّل'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Editor + Live Preview */}
        <div className="xl:col-span-8 space-y-4">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            {/* Editor Sub-nav */}
            <div className="border-b border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-800/40">
              <div>
                <h4 className="font-extrabold text-base text-slate-900 dark:text-white flex items-center gap-2">
                  <span>{draft.name}</span>
                  <span className="font-mono text-xs text-slate-400">({draft.id})</span>
                </h4>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {onSelectTenantProfile && (
                  <button
                    type="button"
                    onClick={() => onSelectTenantProfile(draft.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-xs font-bold cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>تطبيق على المتجر الحالي (بدون حذف)</span>
                  </button>
                )}
                {draft.isBuiltIn && (
                  <button
                    type="button"
                    onClick={handleResetToBuiltIn}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>استعادة الافتراضي</span>
                  </button>
                )}
                {!draft.isBuiltIn && (
                  <button
                    type="button"
                    onClick={() => handleDeleteCustomProfile(draft.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-xs font-bold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>حذف</span>
                  </button>
                )}
                <button
                  type="button"
                  data-testid="save-activity-profile-btn"
                  disabled={saving}
                  onClick={handleSaveCurrentDraft}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? 'جاري الحفظ...' : 'حفظ التغييرات'}</span>
                </button>
              </div>
            </div>

            {/* Section Tabs */}
            <div className="flex flex-nowrap overflow-x-auto gap-1 border-b border-slate-200 dark:border-slate-800 px-4 pt-3 bg-white dark:bg-slate-900">
              {(
                [
                  ['general', 'عام والتصنيفات'],
                  ['terminology', 'المصطلحات المتكيفة'],
                  ['fields', `الحقول الإضافية (${draft.customFields.length})`],
                  ['modules', 'الوحدات والباقات'],
                  ['invoice', 'قالب الفاتورة'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setEditorSection(id)}
                  className={`px-3.5 py-2 text-xs font-bold border-b-2 transition cursor-pointer whitespace-nowrap shrink-0 ${
                    editorSection === id
                      ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400'
                      : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="p-5 space-y-4">
              {editorSection === 'general' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        اسم النشاط الكامل
                      </label>
                      <input
                        type="text"
                        value={draft.name}
                        onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        الاسم المختصر
                      </label>
                      <input
                        type="text"
                        value={draft.shortName}
                        onChange={(e) => setDraft({ ...draft, shortName: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        الباقة الدنيا المطلوبة
                      </label>
                      <select
                        value={draft.minPlanTier}
                        onChange={(e) =>
                          setDraft({ ...draft, minPlanTier: e.target.value as LicensePlan })
                        }
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                      >
                        {PLAN_OPTIONS.map((plan) => (
                          <option key={plan} value={plan}>
                            {PLAN_LABELS_AR[plan]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        وضع نقطة البيع (POS)
                      </label>
                      <select
                        value={draft.posLayoutMode}
                        onChange={(e) =>
                          setDraft({ ...draft, posLayoutMode: e.target.value as PosLayoutMode })
                        }
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                      >
                        {Object.entries(POS_LAYOUT_LABELS).map(([k, lbl]) => (
                          <option key={k} value={k}>
                            {lbl}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      الوصف
                    </label>
                    <textarea
                      rows={2}
                      value={draft.description}
                      onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      تنبيه قانوني / تشغيلي يظهر داخل التطبيق (اختياري)
                    </label>
                    <div className="flex gap-2">
                      <textarea
                        rows={2}
                        value={draft.legalNotice || ''}
                        onChange={(e) => setDraft({ ...draft, legalNotice: e.target.value })}
                        placeholder="مثال: تنبيه هيئة الدواء المصرية للصيدليات..."
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs"
                      />
                      {draft.id === 'pharmacy' && !draft.legalNotice && (
                        <button
                          type="button"
                          onClick={() =>
                            setDraft({ ...draft, legalNotice: PHARMACY_LEGAL_NOTICE })
                          }
                          className="px-3 py-2 rounded-xl bg-amber-100 text-amber-800 text-xs font-bold shrink-0 cursor-pointer"
                        >
                          إدراج نص الصيدلية
                        </button>
                      )}
                    </div>
                  </div>
                  {/* Default Categories */}
                  <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                      التصنيفات الافتراضية للنشاط
                    </label>
                    <div className="flex flex-wrap gap-2 mb-3">
                      {draft.defaultCategories.map((cat) => (
                        <span
                          key={cat}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                        >
                          <span>{cat}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setDraft({
                                ...draft,
                                defaultCategories: draft.defaultCategories.filter(
                                  (c) => c !== cat
                                ),
                              })
                            }
                            className="text-slate-400 hover:text-rose-500 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                    <div className="flex gap-2 max-w-md">
                      <input
                        type="text"
                        value={newCategoryInput}
                        onChange={(e) => setNewCategoryInput(e.target.value)}
                        placeholder="أضف تصنيفاً افتراضياً..."
                        className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={handleAddCategory}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 dark:bg-slate-700 text-white text-xs font-bold cursor-pointer"
                      >
                        إضافة
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {editorSection === 'terminology' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {TERMINOLOGY_LABELS.map(({ key, label }) => (
                    <div key={key}>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        {label}
                      </label>
                      <input
                        type="text"
                        data-testid={`term-input-${key}`}
                        value={draft.terminology[key]}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            terminology: {
                              ...draft.terminology,
                              [key]: e.target.value,
                            },
                          })
                        }
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-sm font-semibold"
                      />
                    </div>
                  ))}
                </div>
              )}

              {editorSection === 'fields' && (
                <div className="space-y-4">
                  {draft.customFields.length === 0 ? (
                    <p className="text-xs text-slate-500 bg-slate-50 dark:bg-slate-800/40 rounded-xl p-4 border border-dashed border-slate-300 dark:border-slate-700">
                      لا توجد حقول إضافية مخصصة لهذا النشاط حالياً (يستخدم الحقول الأساسية فقط).
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {draft.customFields.map((cf) => (
                        <div
                          key={cf.id}
                          className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 flex flex-wrap items-center justify-between gap-2 bg-slate-50/50 dark:bg-slate-800/30"
                        >
                          <div>
                            <div className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                              <span>{cf.label}</span>
                              <span className="text-[10px] font-mono text-slate-500">
                                ({cf.key})
                              </span>
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                                {FIELD_TYPE_LABELS[cf.type]}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 mt-1 flex flex-wrap gap-3">
                              {cf.showInSearch && <span>• بحث/فلتر</span>}
                              {cf.showInReports && <span>• تقارير</span>}
                              {cf.showInInvoice && <span>• فاتورة</span>}
                              {cf.options && cf.options.length > 0 && (
                                <span>• خيارات: {cf.options.join(' / ')}</span>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setDraft({
                                ...draft,
                                customFields: draft.customFields.filter(
                                  (item) => item.id !== cf.id
                                ),
                              })
                            }
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Add Field Builder */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-3 bg-white dark:bg-slate-900">
                    <div className="text-xs font-extrabold text-slate-800 dark:text-white">
                      إضافة حقل مخصص جديد
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input
                        type="text"
                        value={newFieldLabel}
                        onChange={(e) => setNewFieldLabel(e.target.value)}
                        placeholder="اسم الحقل (مثل: بلد المنشأ)"
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        dir="ltr"
                        value={newFieldKey}
                        onChange={(e) => setNewFieldKey(e.target.value)}
                        placeholder="fieldKey (اختياري)"
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-mono text-left"
                      />
                      <select
                        value={newFieldType}
                        onChange={(e) => setNewFieldType(e.target.value as CustomFieldType)}
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs"
                      >
                        {Object.entries(FIELD_TYPE_LABELS).map(([k, lbl]) => (
                          <option key={k} value={k}>
                            {lbl}
                          </option>
                        ))}
                      </select>
                    </div>
                    {newFieldType === 'select' && (
                      <input
                        type="text"
                        value={newFieldOptions}
                        onChange={(e) => setNewFieldOptions(e.target.value)}
                        placeholder="الخيارات مفصولة بفاصلة: مصري, ألماني, صيني"
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs"
                      />
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700 dark:text-slate-300">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={newFieldSearch}
                            onChange={(e) => setNewFieldSearch(e.target.checked)}
                          />
                          <span>في البحث والفلاتر</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={newFieldReport}
                            onChange={(e) => setNewFieldReport(e.target.checked)}
                          />
                          <span>في التقارير</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={newFieldInvoice}
                            onChange={(e) => setNewFieldInvoice(e.target.checked)}
                          />
                          <span>في الفاتورة</span>
                        </label>
                      </div>
                      <button
                        type="button"
                        onClick={handleAddCustomField}
                        className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>إضافة الحقل</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {editorSection === 'modules' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {OPERATIONAL_MODULE_GATES.map((gate) => {
                      const active = Boolean(draft.enabledModules[gate.module]);
                      return (
                        <label
                          key={gate.module}
                          className={`rounded-xl border p-3.5 flex items-start justify-between gap-3 cursor-pointer transition ${
                            active
                              ? 'border-emerald-400 bg-emerald-50/40 dark:bg-emerald-950/20'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                          }`}
                        >
                          <div>
                            <div className="font-bold text-xs text-slate-900 dark:text-white flex items-center gap-2">
                              <span>{gate.label}</span>
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                من باقة: {PLAN_LABELS_AR[gate.minPlan]}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 mt-1">{gate.description}</p>
                          </div>
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                enabledModules: {
                                  ...draft.enabledModules,
                                  [gate.module]: e.target.checked,
                                } as Record<OperationalModuleFlag, boolean>,
                              })
                            }
                            className="mt-1 w-4 h-4 accent-emerald-600"
                          />
                        </label>
                      );
                    })}
                  </div>

                  {/* Package Gating Matrix */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-x-auto">
                    <table className="w-full text-right text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        <tr>
                          <th className="py-2 px-3 font-bold">الوحدة التشغيلية</th>
                          {PLAN_OPTIONS.map((plan) => (
                            <th key={plan} className="py-2 px-3 font-bold text-center">
                              {PLAN_LABELS_AR[plan]}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {OPERATIONAL_MODULE_GATES.map((gate) => (
                          <tr key={gate.module}>
                            <td className="py-2 px-3 font-semibold text-slate-800 dark:text-slate-200">
                              {gate.label}
                            </td>
                            {PLAN_OPTIONS.map((plan) => {
                              const unlocked = isModuleUnlockedByPlan(gate.module, plan);
                              return (
                                <td key={plan} className="py-2 px-3 text-center">
                                  {unlocked ? (
                                    <Check className="w-4 h-4 text-emerald-600 mx-auto" />
                                  ) : (
                                    <Lock className="w-3.5 h-3.5 text-slate-400 mx-auto" />
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {editorSection === 'invoice' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        اسم قالب الفاتورة
                      </label>
                      <input
                        type="text"
                        value={draft.invoicePreset.name}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            invoicePreset: {
                              ...draft.invoicePreset,
                              name: e.target.value,
                            },
                          })
                        }
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        مقاس الطباعة الافتراضي
                      </label>
                      <select
                        value={draft.invoicePreset.paperSize}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            invoicePreset: {
                              ...draft.invoicePreset,
                              paperSize: e.target.value as InvoicePaperSize,
                            },
                          })
                        }
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                      >
                        {Object.entries(PAPER_SIZE_LABELS).map(([k, lbl]) => (
                          <option key={k} value={k}>
                            {lbl}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        ترويسة الفاتورة
                      </label>
                      <input
                        type="text"
                        value={draft.invoicePreset.headerText}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            invoicePreset: {
                              ...draft.invoicePreset,
                              headerText: e.target.value,
                            },
                          })
                        }
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        تذييل الفاتورة
                      </label>
                      <input
                        type="text"
                        value={draft.invoicePreset.footerText}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            invoicePreset: {
                              ...draft.invoicePreset,
                              footerText: e.target.value,
                            },
                          })
                        }
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                    {(
                      [
                        ['showBatchExpiry', 'إظهار التشغيلة والصلاحية'],
                        ['showVariantSizeColor', 'إظهار المقاس واللون'],
                        ['showSerialNumbers', 'إظهار السيريال / IMEI'],
                        ['showActiveIngredient', 'إظهار المادة الفعالة'],
                        ['showRetailPriceCap', 'إظهار سعر الجمهور المسجل'],
                        ['showWeighedQty', 'إظهار الوزن (كجم/جرام)'],
                      ] as const
                    ).map(([key, label]) => (
                      <label
                        key={key}
                        className="inline-flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(draft.invoicePreset[key])}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              invoicePreset: {
                                ...draft.invoicePreset,
                                [key]: e.target.checked,
                              },
                            })
                          }
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Live Adaptive Preview */}
          <div
            data-testid="owner-activity-live-preview"
            className="rounded-2xl bg-slate-900 text-white p-5 space-y-4 border border-slate-800"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-extrabold">
                <Eye className="w-4 h-4 text-emerald-400" />
                <span>معاينة حية لتكيّف التطبيق ({draft.shortName})</span>
              </div>
              <span className="text-[11px] font-mono text-slate-400">
                POS: {POS_LAYOUT_LABELS[draft.posLayoutMode]}
              </span>
            </div>

            {draft.legalNotice && (
              <div className="rounded-xl bg-amber-500/15 border border-amber-400/40 px-3.5 py-2.5 text-xs text-amber-200 flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{draft.legalNotice}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl bg-slate-800/80 border border-slate-700 p-3.5 space-y-1.5">
                <div className="text-slate-400 text-[11px] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                  <span>مسميات الشاشات</span>
                </div>
                <div className="font-bold text-white">{draft.terminology.pos}</div>
                <div className="text-slate-300">
                  إضافة {draft.terminology.item} • {draft.terminology.categories} •{' '}
                  {draft.terminology.customers}
                </div>
                <div className="text-emerald-300">
                  إصدار {draft.terminology.saleInvoice}
                </div>
              </div>

              <div className="rounded-xl bg-slate-800/80 border border-slate-700 p-3.5 space-y-1.5">
                <div className="text-slate-400 text-[11px] flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-blue-400" />
                  <span>نموذج {draft.terminology.item}</span>
                </div>
                <div className="text-slate-200">
                  الاسم / الباركود / {draft.terminology.category} / {draft.terminology.unit}
                </div>
                <div className="flex flex-wrap gap-1 pt-1">
                  {draft.customFields.slice(0, 4).map((f) => (
                    <span
                      key={f.id}
                      className="text-[10px] px-2 py-0.5 rounded bg-slate-700 text-slate-200"
                    >
                      + {f.label}
                    </span>
                  ))}
                  {draft.customFields.length === 0 && (
                    <span className="text-[10px] text-slate-500">حقول قياسية فقط</span>
                  )}
                </div>
              </div>

              <div className="rounded-xl bg-slate-800/80 border border-slate-700 p-3.5 space-y-1.5">
                <div className="text-slate-400 text-[11px] flex items-center gap-1.5">
                  <Printer className="w-3.5 h-3.5 text-amber-400" />
                  <span>قالب {draft.terminology.saleInvoice}</span>
                </div>
                <div className="font-bold text-white">{draft.invoicePreset.headerText}</div>
                <div className="text-slate-300">
                  المقاس: {PAPER_SIZE_LABELS[draft.invoicePreset.paperSize]}
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  {draft.invoicePreset.footerText}
                </div>
              </div>
            </div>

            {selectedProfile && (
              <div className="flex items-center gap-2 text-[11px] text-slate-400 pt-1 border-t border-slate-800">
                <FileJson className="w-3.5 h-3.5" />
                <span>
                  آخر تحديث: {new Date(selectedProfile.updatedAt).toLocaleString('ar-EG')} • تغيير نشاط العميل لا يحذف أي بيانات مسجلة.
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Create New Profile Modal */}
      {showCreateModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleCreateProfile}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h4 className="font-extrabold text-base text-slate-900 dark:text-white">
                إنشاء ملف نشاط جديد
              </h4>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold mb-1">اسم النشاط</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="مثال: محل عطارة وتوابل"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">اسم مختصر</label>
                  <input
                    type="text"
                    value={newShortName}
                    onChange={(e) => setNewShortName(e.target.value)}
                    placeholder="عطارة"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">معرّف إنجليزي (slug)</label>
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={newIdSlug}
                    onChange={(e) => setNewIdSlug(e.target.value)}
                    placeholder="spices"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm font-mono text-left"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">وصف قصير</label>
                <textarea
                  rows={2}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="وصف مميزات هذا النشاط..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                إنشاء النشاط
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
