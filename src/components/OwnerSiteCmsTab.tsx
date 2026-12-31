import React, { useEffect, useState } from 'react';
import {
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Globe,
  HelpCircle,
  Image as ImageIcon,
  MessageSquareQuote,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Tags,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  MarketingFaqItem,
  MarketingGalleryItem,
  MarketingPlanItem,
  MarketingSectionKey,
  MarketingSiteConfig,
  MarketingTestimonialItem,
} from '../types/marketing';
import { LicensePlan } from '../types/platform';
import { PrimaryAccentColor } from '../types/store';
import {
  DEFAULT_MARKETING_SITE_CONFIG,
  generateSafeDocId,
  MARKETING_ACCENT_STYLES,
} from '../utils/marketing';
import { PublicMarketingView } from './PublicMarketingView';

export interface OwnerSiteCmsTabProps {
  config: MarketingSiteConfig;
  darkMode: boolean;
  onSaveConfig: (next: MarketingSiteConfig) => Promise<MarketingSiteConfig>;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
  onOpenPublicSite?: () => void;
}

type CmsSubTab =
  | 'general'
  | 'sections'
  | 'plans'
  | 'gallery'
  | 'faq'
  | 'testimonials'
  | 'legal';

const SECTION_LABELS: Record<MarketingSectionKey, string> = {
  hero: 'القسم الرئيسي (الهيرو)',
  problems: 'المشكلة والحل (3 مشاكل)',
  features: 'المميزات (10 بطاقات)',
  activities: 'مناسب لمن؟ (الأنشطة)',
  gallery: 'لقطات من التطبيق',
  pricing: 'الباقات والأسعار',
  steps: 'كيف تبدأ؟ (3 خطوات)',
  faq: 'الأسئلة الشائعة (FAQ)',
  testimonials: 'آراء العملاء (اختياري)',
};

const ACCENT_KEYS: PrimaryAccentColor[] = [
  'blue',
  'emerald',
  'indigo',
  'teal',
  'amber',
  'rose',
];

function compressImageToDataUrl(file: File, maxWidth = 960, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('تعذر قراءة الملف'));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error('صيغة الصورة غير صالحة'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('تعذر ضغط الصورة'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export const OwnerSiteCmsTab: React.FC<OwnerSiteCmsTabProps> = ({
  config,
  darkMode,
  onSaveConfig,
  onNotify,
  onOpenPublicSite,
}) => {
  const [subTab, setSubTab] = useState<CmsSubTab>('general');
  const [draft, setDraft] = useState<MarketingSiteConfig>(config);
  const [saving, setSaving] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!dirty) {
      setDraft(config);
    }
  }, [config, dirty]);

  const updateDraft = (updater: (prev: MarketingSiteConfig) => MarketingSiteConfig) => {
    setDirty(true);
    setDraft(updater);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const saved = await onSaveConfig(draft);
      setDraft(saved);
      setDirty(false);
      onNotify('تم حفظ ونشر تعديلات الموقع التسويقي بنجاح.', 'success');
    } catch {
      onNotify('تعذر حفظ تعديلات الموقع. تأكد من حجم الصور واتصال السحابة.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleImageUpload = async (
    file: File | undefined,
    onDone: (dataUrl: string) => void
  ) => {
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file);
      if (dataUrl.length > 180000) {
        const smaller = await compressImageToDataUrl(file, 720, 0.58);
        onDone(smaller);
      } else {
        onDone(dataUrl);
      }
      onNotify('تم تجهيز الصورة — اضغط حفظ لنشرها.', 'info');
    } catch {
      onNotify('تعذر رفع الصورة. استخدم رابط صورة أو ملف JPG/PNG صالح.', 'error');
    }
  };

  const subTabs: { id: CmsSubTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'general', label: 'النصوص والألوان', icon: Palette },
    { id: 'sections', label: 'نشر/إخفاء الأقسام', icon: Eye },
    { id: 'plans', label: 'الباقات والأسعار', icon: Tags },
    { id: 'gallery', label: 'معرض الصور', icon: ImageIcon },
    { id: 'faq', label: 'الأسئلة الشائعة', icon: HelpCircle },
    { id: 'testimonials', label: 'آراء العملاء', icon: MessageSquareQuote },
    { id: 'legal', label: 'القانونية', icon: FileText },
  ];

  const updatePlan = (planId: string, patch: Partial<MarketingPlanItem>) => {
    updateDraft((prev) => ({
      ...prev,
      plans: prev.plans.map((p) =>
        p.id === planId
          ? { ...p, ...patch }
          : patch.popular
          ? { ...p, popular: false }
          : p
      ),
    }));
  };

  const addPlan = () => {
    updateDraft((prev) => ({
      ...prev,
      plans: [
        ...prev.plans,
        {
          id: generateSafeDocId('plan'),
          name: 'باقة جديدة',
          subtitle: 'وصف مختصر للباقة',
          price: 500,
          currency: 'ج.م',
          durationLabel: 'شهرياً',
          durationDays: 30,
          licensePlan: 'monthly',
          maxUsers: 'حتى 5 مستخدمين',
          maxBranches: 'فرع واحد',
          features: ['نقطة البيع والمخزون', 'دعم فني'],
          popular: false,
          ctaLabel: 'اشترك الآن',
          active: true,
        },
      ],
    }));
  };

  const addGalleryItem = () => {
    updateDraft((prev) => ({
      ...prev,
      gallery: [
        ...prev.gallery,
        {
          id: generateSafeDocId('gal'),
          title: 'شاشة جديدة',
          caption: 'وصف توضيحي للشاشة (بيانات تجريبية)',
          imageUrl: '/src/assets/images/gallery_pos_counter_1797750829605.jpg',
          category: 'النظام',
        },
      ],
    }));
  };

  const updateGalleryItem = (id: string, patch: Partial<MarketingGalleryItem>) => {
    updateDraft((prev) => ({
      ...prev,
      gallery: prev.gallery.map((g) => (g.id === id ? { ...g, ...patch } : g)),
    }));
  };

  const addFaq = () => {
    updateDraft((prev) => ({
      ...prev,
      faqs: [
        ...prev.faqs,
        {
          id: generateSafeDocId('faq'),
          question: 'سؤال جديد؟',
          answer: 'اكتب الإجابة هنا.',
        },
      ],
    }));
  };

  const updateFaq = (id: string, patch: Partial<MarketingFaqItem>) => {
    updateDraft((prev) => ({
      ...prev,
      faqs: prev.faqs.map((f) => (f.id === id ? { ...f, ...patch } : f)),
    }));
  };

  const addTestimonial = () => {
    updateDraft((prev) => ({
      ...prev,
      testimonials: [
        ...prev.testimonials,
        {
          id: generateSafeDocId('test'),
          name: 'مثال: اسم العميل',
          role: 'صاحب محل (بيانات تجريبية)',
          storeName: 'اسم المحل',
          quote: 'تجربتنا مع النظام...',
          metric: 'نموذج تجريبي',
        },
      ],
    }));
  };

  const updateTestimonial = (id: string, patch: Partial<MarketingTestimonialItem>) => {
    updateDraft((prev) => ({
      ...prev,
      testimonials: prev.testimonials.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    }));
  };

  return (
    <div className="space-y-5" dir="rtl">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Globe className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <span>إدارة محتوى الموقع التسويقي</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            عدّل النصوص، الأسعار، الصور، الأسئلة الشائعة، الألوان، والصفحات القانونية مع معاينة حية.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            {showPreview ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            <span>{showPreview ? 'إخفاء المعاينة' : 'معاينة حية'}</span>
          </button>

          {onOpenPublicSite && (
            <button
              type="button"
              onClick={onOpenPublicSite}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              <ExternalLink className="w-4 h-4" />
              <span>فتح الصفحة العامة</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              updateDraft(() => DEFAULT_MARKETING_SITE_CONFIG);
              onNotify('تمت استعادة النصوص الافتراضية داخل المسودة — اضغط حفظ لتطبيقها.', 'info');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>افتراضي</span>
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-bold shadow-sm transition cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'جاري الحفظ...' : dirty ? 'حفظ ونشر التغييرات' : 'تم الحفظ'}</span>
          </button>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-700 pb-3">
        {subTabs.map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                active
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Live Preview Drawer */}
      {showPreview && (
        <div className="space-y-2">
          <p className="text-xs font-bold text-blue-700 dark:text-blue-400">
            معاينة حية للمسودة الحالية (لا تتأثر الصفحة العامة إلا بعد الضغط على &quot;حفظ ونشر التغييرات&quot;)
          </p>
          <div className="max-h-[540px] overflow-y-auto rounded-2xl border-2 border-blue-200 dark:border-blue-800">
            <PublicMarketingView
              config={draft}
              darkMode={darkMode}
              onToggleDarkMode={() => {}}
              onOpenLogin={() => {}}
              onOpenLegalPage={() => {}}
              onSubmitRequest={async () => ({ ok: false, errorMessage: 'وضع المعاينة فقط' })}
              isEmbeddedPreview
            />
          </div>
        </div>
      )}

      {/* 1. General Text, Colors, Contact */}
      {subTab === 'general' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold mb-1">اسم العلامة / المنتج</label>
            <input
              type="text"
              value={draft.brandName}
              onChange={(e) => updateDraft((p) => ({ ...p, brandName: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">الشعار اللفظي المختصر</label>
            <input
              type="text"
              value={draft.brandTagline}
              onChange={(e) => updateDraft((p) => ({ ...p, brandTagline: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-bold mb-1">عنوان الهيرو الرئيسي</label>
            <input
              type="text"
              value={draft.heroTitle}
              onChange={(e) => updateDraft((p) => ({ ...p, heroTitle: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-bold mb-1">الجملة الفرعية للهيرو</label>
            <textarea
              rows={3}
              value={draft.heroSubtitle}
              onChange={(e) => updateDraft((p) => ({ ...p, heroSubtitle: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">نص الزر الأساسي</label>
            <input
              type="text"
              value={draft.primaryCtaLabel}
              onChange={(e) => updateDraft((p) => ({ ...p, primaryCtaLabel: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">نص الزر الثانوي</label>
            <input
              type="text"
              value={draft.secondaryCtaLabel}
              onChange={(e) => updateDraft((p) => ({ ...p, secondaryCtaLabel: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-bold mb-1">صورة الهيرو الرئيسية (رابط أو رفع)</label>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                dir="ltr"
                value={draft.heroImageUrl}
                onChange={(e) => updateDraft((p) => ({ ...p, heroImageUrl: e.target.value }))}
                className="flex-1 min-w-[220px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-right"
              />
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>رفع صورة</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) =>
                    handleImageUpload(e.target.files?.[0], (dataUrl) =>
                      updateDraft((p) => ({ ...p, heroImageUrl: dataUrl }))
                    )
                  }
                />
              </label>
            </div>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-bold mb-2">اللون الرئيسي للصفحة</label>
            <div className="flex flex-wrap gap-2">
              {ACCENT_KEYS.map((key) => {
                const tok = MARKETING_ACCENT_STYLES[key];
                const selected = draft.accentColor === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => updateDraft((p) => ({ ...p, accentColor: key }))}
                    className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                      selected
                        ? 'border-slate-900 dark:border-white ring-2 ring-slate-900/20 dark:ring-white/20 bg-slate-50 dark:bg-slate-800'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-full"
                      style={{ backgroundColor: tok.swatch }}
                    />
                    <span>{tok.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">رقم الهاتف</label>
            <input
              type="text"
              dir="ltr"
              value={draft.contactPhone}
              onChange={(e) => updateDraft((p) => ({ ...p, contactPhone: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-right font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">رقم واتساب (مع كود الدولة مثل 2010...)</label>
            <input
              type="text"
              dir="ltr"
              value={draft.contactWhatsapp}
              onChange={(e) => updateDraft((p) => ({ ...p, contactWhatsapp: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-right font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">البريد الإلكتروني للتواصل</label>
            <input
              type="email"
              dir="ltr"
              value={draft.contactEmail}
              onChange={(e) => updateDraft((p) => ({ ...p, contactEmail: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-right"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">العنوان / نطاق الخدمة</label>
            <input
              type="text"
              value={draft.contactAddress}
              onChange={(e) => updateDraft((p) => ({ ...p, contactAddress: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-bold mb-1">نص حقوق النشر في الفوتر</label>
            <input
              type="text"
              value={draft.copyrightText}
              onChange={(e) => updateDraft((p) => ({ ...p, copyrightText: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
            />
          </div>
        </div>
      )}

      {/* 2. Section Visibility Toggles */}
      {subTab === 'sections' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {(Object.keys(SECTION_LABELS) as MarketingSectionKey[]).map((key) => {
            const enabled = draft.sections[key];
            return (
              <button
                key={key}
                type="button"
                onClick={() =>
                  updateDraft((prev) => ({
                    ...prev,
                    sections: { ...prev.sections, [key]: !prev.sections[key] },
                  }))
                }
                className={`flex items-center justify-between gap-3 p-4 rounded-xl border text-right transition cursor-pointer ${
                  enabled
                    ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/30'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 opacity-75'
                }`}
              >
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  {SECTION_LABELS[key]}
                </span>
                <span
                  className={`inline-flex items-center gap-1 text-xs font-bold ${
                    enabled
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {enabled ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  <span>{enabled ? 'منشور' : 'مخفي'}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* 3. Pricing Plans */}
      {subTab === 'plans' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={addPlan}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة باقة</span>
            </button>
          </div>

          {draft.plans.map((plan) => (
            <div
              key={plan.id}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-700 pb-2">
                <div className="flex items-center gap-3">
                  <span className="font-extrabold text-sm">{plan.name}</span>
                  <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={plan.popular}
                      onChange={(e) => updatePlan(plan.id, { popular: e.target.checked })}
                    />
                    <span>الأكثر طلباً</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={plan.active !== false}
                      onChange={(e) => updatePlan(plan.id, { active: e.target.checked })}
                    />
                    <span>مفعلة</span>
                  </label>
                </div>
                {draft.plans.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      updateDraft((p) => ({
                        ...p,
                        plans: p.plans.filter((item) => item.id !== plan.id),
                      }))
                    }
                    className="text-rose-600 hover:text-rose-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>حذف</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-bold mb-1">اسم الباقة</label>
                  <input
                    type="text"
                    value={plan.name}
                    onChange={(e) => updatePlan(plan.id, { name: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">السعر</label>
                  <input
                    type="number"
                    min={0}
                    value={plan.price}
                    onChange={(e) =>
                      updatePlan(plan.id, { price: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">العملة</label>
                  <input
                    type="text"
                    value={plan.currency}
                    onChange={(e) => updatePlan(plan.id, { currency: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">المدة (نص العرض)</label>
                  <input
                    type="text"
                    value={plan.durationLabel}
                    onChange={(e) => updatePlan(plan.id, { durationLabel: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">حد المستخدمين</label>
                  <input
                    type="text"
                    value={plan.maxUsers}
                    onChange={(e) => updatePlan(plan.id, { maxUsers: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">حد الفروع</label>
                  <input
                    type="text"
                    value={plan.maxBranches}
                    onChange={(e) => updatePlan(plan.id, { maxBranches: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">نوع الترخيص</label>
                  <select
                    value={plan.licensePlan}
                    onChange={(e) =>
                      updatePlan(plan.id, { licensePlan: e.target.value as LicensePlan })
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                  >
                    <option value="trial">تجريبي</option>
                    <option value="monthly">شهري</option>
                    <option value="yearly">سنوي</option>
                    <option value="lifetime">دائم</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">نص زر الاشتراك</label>
                  <input
                    type="text"
                    value={plan.ctaLabel}
                    onChange={(e) => updatePlan(plan.id, { ctaLabel: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold mb-1">وصف مختصر</label>
                <input
                  type="text"
                  value={plan.subtitle}
                  onChange={(e) => updatePlan(plan.id, { subtitle: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold mb-1">
                  المميزات (كل ميزة في سطر مستقل)
                </label>
                <textarea
                  rows={4}
                  value={plan.features.join('\n')}
                  onChange={(e) =>
                    updatePlan(plan.id, {
                      features: e.target.value
                        .split('\n')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 4. Gallery */}
      {subTab === 'gallery' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={addGalleryItem}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة لقطة</span>
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {draft.gallery.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs">{item.title}</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateDraft((p) => ({
                        ...p,
                        gallery: p.gallery.filter((g) => g.id !== item.id),
                      }))
                    }
                    className="text-rose-600 text-xs font-bold cursor-pointer"
                  >
                    حذف
                  </button>
                </div>
                <input
                  type="text"
                  value={item.title}
                  onChange={(e) => updateGalleryItem(item.id, { title: e.target.value })}
                  placeholder="عنوان الشاشة"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={item.category}
                  onChange={(e) => updateGalleryItem(item.id, { category: e.target.value })}
                  placeholder="التصنيف"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                />
                <textarea
                  rows={2}
                  value={item.caption}
                  onChange={(e) => updateGalleryItem(item.id, { caption: e.target.value })}
                  placeholder="وصف توضيحي"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    dir="ltr"
                    value={item.imageUrl}
                    onChange={(e) => updateGalleryItem(item.id, { imageUrl: e.target.value })}
                    placeholder="رابط الصورة"
                    className="flex-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-right"
                  />
                  <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-bold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>رفع</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) =>
                        handleImageUpload(e.target.files?.[0], (dataUrl) =>
                          updateGalleryItem(item.id, { imageUrl: dataUrl })
                        )
                      }
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. FAQs */}
      {subTab === 'faq' && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={addFaq}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة سؤال</span>
            </button>
          </div>
          {draft.faqs.map((faq) => (
            <div
              key={faq.id}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 p-4 space-y-2"
            >
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={faq.question}
                  onChange={(e) => updateFaq(faq.id, { question: e.target.value })}
                  className="flex-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm font-bold"
                />
                <button
                  type="button"
                  onClick={() =>
                    updateDraft((p) => ({
                      ...p,
                      faqs: p.faqs.filter((f) => f.id !== faq.id),
                    }))
                  }
                  className="text-rose-600 text-xs font-bold px-2 py-1 cursor-pointer"
                >
                  حذف
                </button>
              </div>
              <textarea
                rows={2}
                value={faq.answer}
                onChange={(e) => updateFaq(faq.id, { answer: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
              />
            </div>
          ))}
        </div>
      )}

      {/* 6. Testimonials */}
      {subTab === 'testimonials' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={draft.sections.testimonials}
                onChange={(e) =>
                  updateDraft((p) => ({
                    ...p,
                    sections: { ...p.sections, testimonials: e.target.checked },
                  }))
                }
              />
              <span>إظهار قسم آراء العملاء في الصفحة العامة</span>
            </label>
            <button
              type="button"
              onClick={addTestimonial}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة رأي</span>
            </button>
          </div>
          {draft.testimonials.map((t) => (
            <div
              key={t.id}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 p-4 space-y-2.5"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={t.name}
                  onChange={(e) => updateTestimonial(t.id, { name: e.target.value })}
                  placeholder="الاسم"
                  className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={t.role}
                  onChange={(e) => updateTestimonial(t.id, { role: e.target.value })}
                  placeholder="الصفة"
                  className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={t.storeName}
                  onChange={(e) => updateTestimonial(t.id, { storeName: e.target.value })}
                  placeholder="اسم المحل"
                  className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                />
              </div>
              <textarea
                rows={2}
                value={t.quote}
                onChange={(e) => updateTestimonial(t.id, { quote: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    updateDraft((p) => ({
                      ...p,
                      testimonials: p.testimonials.filter((item) => item.id !== t.id),
                    }))
                  }
                  className="text-rose-600 text-xs font-bold cursor-pointer"
                >
                  حذف
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 7. Legal Pages */}
      {subTab === 'legal' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-3 bg-slate-50/40 dark:bg-slate-800/40">
            <h4 className="font-bold text-sm">سياسة الخصوصية</h4>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={draft.privacyTitle}
                onChange={(e) => updateDraft((p) => ({ ...p, privacyTitle: e.target.value }))}
                className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
              />
              <input
                type="date"
                value={draft.privacyUpdatedAt}
                onChange={(e) => updateDraft((p) => ({ ...p, privacyUpdatedAt: e.target.value }))}
                className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
              />
            </div>
            <textarea
              rows={12}
              value={draft.privacyContent}
              onChange={(e) => updateDraft((p) => ({ ...p, privacyContent: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-xs leading-6"
            />
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-3 bg-slate-50/40 dark:bg-slate-800/40">
            <h4 className="font-bold text-sm">شروط الاستخدام</h4>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={draft.termsTitle}
                onChange={(e) => updateDraft((p) => ({ ...p, termsTitle: e.target.value }))}
                className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
              />
              <input
                type="date"
                value={draft.termsUpdatedAt}
                onChange={(e) => updateDraft((p) => ({ ...p, termsUpdatedAt: e.target.value }))}
                className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
              />
            </div>
            <textarea
              rows={12}
              value={draft.termsContent}
              onChange={(e) => updateDraft((p) => ({ ...p, termsContent: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-xs leading-6"
            />
          </div>
        </div>
      )}
    </div>
  );
};
