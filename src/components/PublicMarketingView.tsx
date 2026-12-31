import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Boxes,
  Building2,
  Calculator,
  Check,
  CheckCircle2,
  ChevronDown,
  Droplets,
  Hammer,
  Landmark,
  LogIn,
  Mail,
  MapPin,
  Menu,
  MessageCircle,
  Moon,
  Paintbrush,
  Phone,
  PieChart,
  ReceiptText,
  Send,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Sun,
  TrendingUp,
  Users,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  MarketingGalleryItem,
  MarketingPlanItem,
  MarketingSiteConfig,
  SubscriptionRequestInput,
  SubscriptionRequestRecord,
} from '../types/marketing';
import { SubmitRequestOutcome } from '../services/marketingSync';
import {
  buildPlanWhatsAppUrl,
  EGYPT_GOVERNORATES,
  MARKETING_ACCENT_STYLES,
  sanitizeExternalUrl,
  STORE_ACTIVITIES,
} from '../utils/marketing';

export interface PublicMarketingViewProps {
  config: MarketingSiteConfig;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onOpenLogin: () => void;
  onOpenLegalPage: (page: 'privacy' | 'terms') => void;
  onSubmitRequest: (input: SubscriptionRequestInput) => Promise<SubmitRequestOutcome>;
  isEmbeddedPreview?: boolean;
}

const FEATURE_ITEMS = [
  {
    icon: Boxes,
    title: 'المخزون والجرد',
    desc: 'أرصدة لحظية بوحدات متعددة، تنبيهات النواقص، وجلسات جرد فعلي وتسويات فروقات.',
  },
  {
    icon: ShoppingCart,
    title: 'نقطة البيع (POS)',
    desc: 'بيع سريع بالباركود، أسعار قطاعي وجملة ومقاول، وتعليق الفواتير وطباعة فورية.',
  },
  {
    icon: Users,
    title: 'الموردون والعملاء',
    desc: 'كشوف حساب دقيقة، توزيع تلقائي للدفعات على أقدم الفواتير، وأعمار الديون.',
  },
  {
    icon: Landmark,
    title: 'الخزينة والشيكات',
    desc: 'يومية خزينة، تحويلات بين الخزائن، وجدولة الشيكات والأقساط ومواعيد التحصيل.',
  },
  {
    icon: TrendingUp,
    title: 'الأرباح والخسائر',
    desc: 'حساب صافي الربح الحقيقي تلقائياً بعد تكلفة البضاعة والمصروفات والمرتجعات.',
  },
  {
    icon: PieChart,
    title: 'الشركاء وسعر السهم',
    desc: 'متابعة نسب الشركاء وتحديث سعر السهم والمسحوبات والتوزيعات بعدالة وشفافية.',
  },
  {
    icon: Calculator,
    title: 'الضرائب',
    desc: 'ضريبة القيمة المضافة وتقارير الضريبة للمشتريات والمبيعات جاهزة للمحاسب.',
  },
  {
    icon: BarChart3,
    title: 'التقارير',
    desc: 'تقارير مبيعات ومخزون وربحية أصناف وعملاء قابلة للفلترة والتصدير إلى Excel.',
  },
  {
    icon: ReceiptText,
    title: 'الفواتير القابلة للتصميم',
    desc: 'تخصيص شكل الفاتورة وشعار المحل وبيانات التواصل للطباعة الحرارية أو A4.',
  },
  {
    icon: Smartphone,
    title: 'العمل من أي جهاز',
    desc: 'تجربة متجاوبة وسريعة من الكمبيوتر أو التابلت أو الموبايل مع دعم التثبيت كتطبيق.',
  },
];

const SUITABLE_SECTORS = [
  { icon: Droplets, label: 'سباكة', desc: 'مواسير، محابس، أطقم صحية' },
  { icon: Zap, label: 'كهرباء', desc: 'أسلاك، مفاتيح، كشافات ولوحات' },
  { icon: Paintbrush, label: 'دهانات', desc: 'بويات، معجون، أدوات نقاشة' },
  { icon: Hammer, label: 'نجارة', desc: 'أخشاب، مفصلات، إكسسوارات' },
  { icon: Wrench, label: 'حدادة', desc: 'مسامير، زوايا، عدد يدوية' },
  { icon: Building2, label: 'مواد بناء', desc: 'أسمنت، رمل، تشطيبات ومستلزمات' },
  { icon: Boxes, label: 'أي محل أدوات', desc: 'متاجر الجملة والقطاعي متعددة الأصناف' },
];

const HOW_IT_WORKS_STEPS = [
  {
    num: '01',
    title: 'أرسل طلبك في دقيقة',
    desc: 'اختر الباقة المناسبة وسجّل بيانات محلك عبر النموذج بالأسفل أو مباشرة من واتساب.',
  },
  {
    num: '02',
    title: 'نجهز لك حسابك',
    desc: 'نتواصل معك خلال 24 ساعة لإعداد بيانات المتجر وصلاحيات الموظفين واستيراد أصنافك.',
  },
  {
    num: '03',
    title: 'ابدأ الشغل فوراً',
    desc: 'افتح نقطة البيع والمخزون من أي جهاز وتابع مبيعاتك وأرباحك لحظة بلحظة.',
  },
];

const SafeImage: React.FC<{
  src: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}> = ({ src, alt, className = '', fallbackLabel }) => {
  const [failed, setFailed] = useState(false);
  const cleanSrc = sanitizeExternalUrl(src);

  if (!cleanSrc || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 p-6 text-center ${className}`}
      >
        <Building2 className="w-10 h-10 mb-2 opacity-60" />
        <span className="text-xs font-medium">{fallbackLabel || alt || 'معاينة توضيحية'}</span>
      </div>
    );
  }

  return (
    <img
      src={cleanSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
      loading="lazy"
    />
  );
};

export const PublicMarketingView: React.FC<PublicMarketingViewProps> = ({
  config,
  darkMode,
  onToggleDarkMode,
  onOpenLogin,
  onOpenLegalPage,
  onSubmitRequest,
  isEmbeddedPreview = false,
}) => {
  const accent = MARKETING_ACCENT_STYLES[config.accentColor] || MARKETING_ACCENT_STYLES.blue;
  const activePlans = useMemo(
    () => config.plans.filter((p) => p.active !== false),
    [config.plans]
  );
  const defaultPlan = activePlans.find((p) => p.popular) || activePlans[0] || config.plans[0];

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaqId, setOpenFaqId] = useState<string>(config.faqs[0]?.id || '');
  const [lightboxItem, setLightboxItem] = useState<MarketingGalleryItem | null>(null);

  const [formState, setFormState] = useState<SubscriptionRequestInput>({
    storeName: '',
    contactName: '',
    phone: '',
    whatsapp: '',
    email: '',
    governorate: 'القاهرة',
    activity: STORE_ACTIVITIES[0],
    expectedUsers: 3,
    planId: defaultPlan?.id || '',
    planName: defaultPlan?.name || '',
    notes: '',
    consentAccepted: false,
    websiteTrap: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [submittedRecord, setSubmittedRecord] = useState<SubscriptionRequestRecord | null>(null);

  const scrollToSection = (id: string) => {
    setMobileMenuOpen(false);
    if (isEmbeddedPreview) return;
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSelectPlan = (plan: MarketingPlanItem) => {
    setSubmittedRecord(null);
    setFormState((prev) => ({
      ...prev,
      planId: plan.id,
      planName: plan.name,
    }));
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.planId;
      return next;
    });
    scrollToSection('request-form');
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isEmbeddedPreview) {
      setSubmitError('أنت الآن في وضع المعاينة — الإرسال الفعلي متاح للزوار على الصفحة العامة.');
      return;
    }
    setSubmitting(true);
    setFieldErrors({});
    setSubmitError('');

    const selectedPlan =
      activePlans.find((p) => p.id === formState.planId) || defaultPlan;

    try {
      const outcome = await onSubmitRequest({
        ...formState,
        planId: selectedPlan?.id || formState.planId,
        planName: selectedPlan?.name || formState.planName,
        expectedUsers: Number(formState.expectedUsers) || 1,
      });

      if (!outcome.ok) {
        if (outcome.fieldErrors) setFieldErrors(outcome.fieldErrors);
        setSubmitError(outcome.errorMessage || 'تعذر إرسال الطلب، يرجى مراجعة البيانات.');
      } else if (outcome.record) {
        setSubmittedRecord(outcome.record);
      }
    } catch {
      setSubmitError('حدث خطأ غير متوقع أثناء إرسال الطلب. يرجى المحاولة مرة أخرى.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setSubmittedRecord(null);
    setFieldErrors({});
    setSubmitError('');
    setFormState({
      storeName: '',
      contactName: '',
      phone: '',
      whatsapp: '',
      email: '',
      governorate: 'القاهرة',
      activity: STORE_ACTIVITIES[0],
      expectedUsers: 3,
      planId: defaultPlan?.id || '',
      planName: defaultPlan?.name || '',
      notes: '',
      consentAccepted: false,
      websiteTrap: '',
    });
  };

  const selectedPlanObj =
    activePlans.find((p) => p.id === formState.planId) || defaultPlan;

  const floatingWhatsAppUrl = buildPlanWhatsAppUrl(
    config.contactWhatsapp || config.contactPhone,
    undefined,
    config.brandName
  );

  return (
    <div
      dir="rtl"
      className={`${
        isEmbeddedPreview ? 'rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden' : 'min-h-screen overflow-x-clip'
      } bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 antialiased selection:bg-blue-100 selection:text-blue-900 dark:selection:bg-blue-900 dark:selection:text-blue-100`}
    >
      {/* Top Bar — 3 clean zones */}
      <header
        className={`${
          isEmbeddedPreview ? 'relative' : 'sticky top-0'
        } z-40 h-16 bg-white/95 dark:bg-slate-950/95 backdrop-blur border-b border-slate-200/80 dark:border-slate-800/80`}
      >
        <div className="max-w-7xl mx-auto h-full px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4">
          {/* Zone 1: Brand wordmark only */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              if (!isEmbeddedPreview) window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-2 text-slate-900 dark:text-white shrink-0 min-w-0"
          >
            <span
              className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg ${accent.buttonBg} text-white flex items-center justify-center shrink-0`}
            >
              <Boxes className="w-4 h-4 sm:w-5 sm:h-5" />
            </span>
            <span className="font-extrabold text-sm sm:text-lg whitespace-nowrap tracking-tight truncate">
              {config.brandName}
            </span>
          </a>

          {/* Zone 2: Minimal single-line nav links */}
          <nav
            aria-label="التنقل الرئيسي"
            className="hidden md:flex items-center gap-6 text-sm font-semibold text-slate-600 dark:text-slate-300"
          >
            {config.sections.features && (
              <button
                type="button"
                onClick={() => scrollToSection('features')}
                className="hover:text-slate-900 dark:hover:text-white transition whitespace-nowrap cursor-pointer"
              >
                المميزات
              </button>
            )}
            {config.sections.gallery && config.gallery.length > 0 && (
              <button
                type="button"
                onClick={() => scrollToSection('gallery')}
                className="hover:text-slate-900 dark:hover:text-white transition whitespace-nowrap cursor-pointer"
              >
                لقطات التطبيق
              </button>
            )}
            {config.sections.pricing && activePlans.length > 0 && (
              <button
                type="button"
                onClick={() => scrollToSection('pricing')}
                className="hover:text-slate-900 dark:hover:text-white transition whitespace-nowrap cursor-pointer"
              >
                الباقات
              </button>
            )}
            {config.sections.faq && config.faqs.length > 0 && (
              <button
                type="button"
                onClick={() => scrollToSection('faq')}
                className="hover:text-slate-900 dark:hover:text-white transition whitespace-nowrap cursor-pointer"
              >
                الأسئلة الشائعة
              </button>
            )}
            <button
              type="button"
              onClick={() => scrollToSection('request-form')}
              className="hover:text-slate-900 dark:hover:text-white transition whitespace-nowrap cursor-pointer"
            >
              اطلب تجربة
            </button>
          </nav>

          {/* Zone 3: Fixed Login button + dark toggle */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label={darkMode ? 'تفعيل الوضع الفاتح' : 'تفعيل الوضع الداكن'}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition cursor-pointer shrink-0"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onOpenLogin}
              className={`inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-4 py-2 rounded-lg ${accent.buttonBg} ${accent.buttonHover} text-white text-[11px] sm:text-sm font-bold shadow-sm transition cursor-pointer whitespace-nowrap shrink-0`}
            >
              <LogIn className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span>تسجيل الدخول</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="القائمة"
              className="md:hidden w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile menu drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-4 py-3 space-y-1 shadow-lg">
            {config.sections.features && (
              <button
                type="button"
                onClick={() => scrollToSection('features')}
                className="w-full text-right px-3 py-2.5 rounded-lg text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-900"
              >
                المميزات
              </button>
            )}
            {config.sections.gallery && config.gallery.length > 0 && (
              <button
                type="button"
                onClick={() => scrollToSection('gallery')}
                className="w-full text-right px-3 py-2.5 rounded-lg text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-900"
              >
                لقطات التطبيق
              </button>
            )}
            {config.sections.pricing && activePlans.length > 0 && (
              <button
                type="button"
                onClick={() => scrollToSection('pricing')}
                className="w-full text-right px-3 py-2.5 rounded-lg text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-900"
              >
                الباقات والأسعار
              </button>
            )}
            {config.sections.faq && config.faqs.length > 0 && (
              <button
                type="button"
                onClick={() => scrollToSection('faq')}
                className="w-full text-right px-3 py-2.5 rounded-lg text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-900"
              >
                الأسئلة الشائعة
              </button>
            )}
            <button
              type="button"
              onClick={() => scrollToSection('request-form')}
              className="w-full text-right px-3 py-2.5 rounded-lg text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-900"
            >
              اطلب تجربة مجانية
            </button>
          </div>
        )}
      </header>

      <main id="top">
        {/* 1. Hero Section */}
        {config.sections.hero && (
          <section className="relative overflow-hidden border-b border-slate-200/70 dark:border-slate-800/70 bg-gradient-to-b from-slate-50 to-white dark:from-slate-900/60 dark:to-slate-950">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-20">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
                <div className="lg:col-span-6 space-y-6">
                  <p
                    className={`text-xs sm:text-sm font-bold tracking-wide ${accent.text} ${accent.darkText}`}
                  >
                    {config.brandTagline || 'نظام إدارة محلات مستلزمات البناء ونقطة البيع'}
                  </p>

                  <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-slate-900 dark:text-white leading-[1.2] tracking-tight text-balance">
                    {config.heroTitle}
                  </h1>

                  <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-8 max-w-2xl">
                    {config.heroSubtitle}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => scrollToSection('request-form')}
                      className={`inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl ${accent.buttonBg} ${accent.buttonHover} text-white font-bold text-sm sm:text-base shadow-sm transition cursor-pointer`}
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>{config.primaryCtaLabel}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollToSection('features')}
                      className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 font-bold text-sm sm:text-base transition cursor-pointer"
                    >
                      <span>{config.secondaryCtaLabel}</span>
                    </button>
                  </div>

                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 pt-1">
                    يعمل بالعربية بالكامل · متجاوب على الموبايل والكمبيوتر · بدون عقود معقدة · دعم فني وتجهيز حسابك خلال 24 ساعة
                  </p>
                </div>

                <div className="lg:col-span-6">
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-xl shadow-slate-900/5 dark:shadow-black/40">
                    <div className="aspect-[16/10] w-full overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800">
                      <SafeImage
                        src={config.heroImageUrl}
                        alt={`معاينة تجريبية لواجهة ${config.brandName}`}
                        className="w-full h-full object-cover"
                        fallbackLabel="معاينة توضيحية للنظام (بيانات تجريبية)"
                      />
                    </div>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-2.5 text-center">
                    لقطة معاينة توضيحية من بيانات تجريبية — لا تعرض أي بيانات حقيقية لأي عميل.
                  </p>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 2. Problem & Solution */}
        {config.sections.problems && config.problemSolutions.length > 0 && (
          <section className="py-16 sm:py-20 bg-white dark:bg-slate-950">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="max-w-2xl mb-12">
                <p className={`text-xs sm:text-sm font-bold ${accent.text} ${accent.darkText} mb-2`}>
                  المشكلة والحل
                </p>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white leading-snug">
                  أكثر 3 مشاكل تضيّع أرباح المحلات — وكيف ينهيها النظام
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {config.problemSolutions.map((item, idx) => (
                  <article
                    key={item.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-6 flex flex-col justify-between gap-6"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-xs font-mono text-slate-400 dark:text-slate-500">
                        <span>المشكلة</span>
                        <span className="tabular-nums">0{idx + 1}</span>
                      </div>
                      <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                        {item.problemTitle}
                      </h3>
                      <p className="text-sm text-slate-600 dark:text-slate-400 leading-7">
                        {item.problemDesc}
                      </p>
                    </div>

                    <div className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 text-xs font-bold">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>الحل في {config.brandName}</span>
                      </div>
                      <h4 className="text-base font-bold text-slate-900 dark:text-white">
                        {item.solutionTitle}
                      </h4>
                      <p className="text-sm text-slate-600 dark:text-slate-300 leading-7">
                        {item.solutionDesc}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* 3. Features (10 cards) */}
        {config.sections.features && (
          <section
            id="features"
            className="scroll-mt-20 py-16 sm:py-20 bg-slate-50 dark:bg-slate-900/50 border-y border-slate-200/70 dark:border-slate-800/70"
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="max-w-2xl mb-12">
                <p className={`text-xs sm:text-sm font-bold ${accent.text} ${accent.darkText} mb-2`}>
                  مميزات شاملة
                </p>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                  كل أدوات إدارة المحل والمخزن والمحاسبة في مكان واحد
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 sm:gap-5">
                {FEATURE_ITEMS.map((feat) => {
                  const Icon = feat.icon;
                  return (
                    <article
                      key={feat.title}
                      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 transition hover:-translate-y-0.5 hover:shadow-md"
                    >
                      <div
                        className={`w-10 h-10 rounded-xl ${accent.softBg} ${accent.text} ${accent.darkText} flex items-center justify-center mb-4`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <h3 className="text-base font-extrabold text-slate-900 dark:text-white mb-2">
                        {feat.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-6">
                        {feat.desc}
                      </p>
                    </article>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* 4. Suitable For */}
        {config.sections.activities && (
          <section className="py-16 sm:py-20 bg-white dark:bg-slate-950">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
                <div>
                  <p className={`text-xs sm:text-sm font-bold ${accent.text} ${accent.darkText} mb-2`}>
                    مناسب لمن؟
                  </p>
                  <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                    مصمم خصيصاً لطبيعة محلات الأدوات ومواد البناء
                  </h2>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md">
                  يدعم الوحدات المتعددة (قطعة، كرتونة، متر، كيلو) وتسعير القطاعي والجملة والمقاول لكل صنف.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3 sm:gap-4">
                {SUITABLE_SECTORS.map((sec) => {
                  const Icon = sec.icon;
                  return (
                    <div
                      key={sec.label}
                      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-4 text-center flex flex-col items-center gap-2.5"
                    >
                      <span
                        className={`w-10 h-10 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 ${accent.text} ${accent.darkText} flex items-center justify-center`}
                      >
                        <Icon className="w-5 h-5" />
                      </span>
                      <span className="font-bold text-sm text-slate-900 dark:text-white">
                        {sec.label}
                      </span>
                      <span className="text-[11px] leading-5 text-slate-500 dark:text-slate-400">
                        {sec.desc}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* 5. App Screenshots Gallery */}
        {config.sections.gallery && config.gallery.length > 0 && (
          <section
            id="gallery"
            className="scroll-mt-20 py-16 sm:py-20 bg-slate-50 dark:bg-slate-900/50 border-y border-slate-200/70 dark:border-slate-800/70"
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
                <div>
                  <p className={`text-xs sm:text-sm font-bold ${accent.text} ${accent.darkText} mb-2`}>
                    لقطات من التطبيق
                  </p>
                  <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                    تعرّف على شاشات العمل اليومية قبل الاشتراك
                  </h2>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  جميع الصور من بيانات تجريبية — اضغط على أي صورة للتكبير
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
                {config.gallery.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setLightboxItem(item)}
                    className="group text-right rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden hover:shadow-lg transition cursor-pointer flex flex-col"
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                      <SafeImage
                        src={item.imageUrl}
                        alt={item.title}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition duration-300"
                        fallbackLabel={item.title}
                      />
                    </div>
                    <div className="p-4 space-y-1.5 flex-1">
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {item.category}
                      </p>
                      <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                        {item.title}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-6">
                        {item.caption}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* 6. Pricing Plans */}
        {config.sections.pricing && activePlans.length > 0 && (
          <section id="pricing" className="scroll-mt-20 py-16 sm:py-20 bg-white dark:bg-slate-950">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="text-center max-w-2xl mx-auto mb-12">
                <p className={`text-xs sm:text-sm font-bold ${accent.text} ${accent.darkText} mb-2`}>
                  الباقات والأسعار
                </p>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mb-3">
                  اختر الباقة المناسبة لحجم محلك
                </h2>
                <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400">
                  يمكنك البدء بتجربة مجانية والتعديل أو الترقية في أي وقت دون فقدان أي بيانات.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
                {activePlans.map((plan) => {
                  const planWaUrl = buildPlanWhatsAppUrl(
                    config.contactWhatsapp || config.contactPhone,
                    plan.name,
                    config.brandName
                  );
                  return (
                    <article
                      key={plan.id}
                      className={`rounded-2xl p-6 sm:p-7 flex flex-col justify-between transition ${
                        plan.popular
                          ? `border-2 ${accent.border} bg-slate-50/80 dark:bg-slate-900 shadow-lg relative`
                          : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">
                            {plan.name}
                          </h3>
                          {plan.popular && (
                            <span
                              className={`text-xs font-bold ${accent.text} ${accent.darkText}`}
                            >
                              الأكثر طلباً
                            </span>
                          )}
                        </div>
                        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mb-6 min-h-[2.5rem]">
                          {plan.subtitle}
                        </p>

                        <div className="pb-6 mb-6 border-b border-slate-200 dark:border-slate-800">
                          <div className="flex items-baseline gap-2">
                            <span className="text-4xl font-black text-slate-900 dark:text-white tabular-nums">
                              {Number(plan.price).toLocaleString('en-US')}
                            </span>
                            <span className="text-sm font-bold text-slate-600 dark:text-slate-400">
                              {plan.currency} / {plan.durationLabel}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
                            {plan.maxUsers} · {plan.maxBranches}
                          </p>
                        </div>

                        <ul className="space-y-3 mb-8">
                          {plan.features.map((feat, idx) => (
                            <li
                              key={`${plan.id}-f-${idx}`}
                              className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300"
                            >
                              <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                              <span>{feat}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="space-y-2.5">
                        <button
                          type="button"
                          onClick={() => handleSelectPlan(plan)}
                          className={`w-full py-3 rounded-xl font-bold text-sm transition cursor-pointer ${
                            plan.popular
                              ? `${accent.buttonBg} ${accent.buttonHover} text-white shadow-sm`
                              : 'bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900'
                          }`}
                        >
                          {plan.ctaLabel || 'اشترك'}
                        </button>
                        <a
                          href={planWaUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center gap-1.5 transition"
                        >
                          <MessageCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>استفسر عبر واتساب عن هذه الباقة</span>
                        </a>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* 7. How to Start */}
        {config.sections.steps && (
          <section className="py-16 sm:py-20 bg-slate-50 dark:bg-slate-900/50 border-y border-slate-200/70 dark:border-slate-800/70">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="max-w-2xl mb-12">
                <p className={`text-xs sm:text-sm font-bold ${accent.text} ${accent.darkText} mb-2`}>
                  كيف تبدأ؟
                </p>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                  ثلاث خطوات بسيطة وتعمل فوراً
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {HOW_IT_WORKS_STEPS.map((step) => (
                  <div
                    key={step.num}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3"
                  >
                    <span
                      className={`inline-block font-mono text-2xl font-black tabular-nums ${accent.text} ${accent.darkText}`}
                    >
                      {step.num}
                    </span>
                    <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                      {step.title}
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-400 leading-7">
                      {step.desc}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Subscription Request Form */}
        <section id="request-form" className="scroll-mt-20 py-16 sm:py-20 bg-white dark:bg-slate-950">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
              <div className="lg:col-span-5 space-y-6">
                <div>
                  <p className={`text-xs sm:text-sm font-bold ${accent.text} ${accent.darkText} mb-2`}>
                    طلب تجربة مجانية أو اشتراك
                  </p>
                  <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white leading-snug">
                    سجّل بيانات محلك وسنتواصل معك خلال 24 ساعة
                  </h2>
                  <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-7 mt-3">
                    بيانات الطلب محفوظة بسرية تامة ولا تظهر لأي زائر أو عميل آخر. لا يتطلب الأمر بطاقة بنكية لبدء التجربة.
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-5 space-y-4">
                  <div className="flex items-start gap-3">
                    <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        خصوصية كاملة لبياناتك
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-6">
                        نستخدم رقم الهاتف وواتساب فقط للتواصل بشأن تجهيز حسابك والباقة المطلوبة.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <MessageCircle className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        تفضل التواصل السريع عبر واتساب؟
                      </h3>
                      <a
                        href={buildPlanWhatsAppUrl(
                          config.contactWhatsapp || config.contactPhone,
                          selectedPlanObj?.name,
                          config.brandName
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 mt-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>ابدأ محادثة واتساب الآن</span>
                      </a>
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7">
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 p-6 sm:p-8 shadow-sm">
                  {submittedRecord ? (
                    <div className="text-center py-6 space-y-5">
                      <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                        <CheckCircle2 className="w-9 h-9" />
                      </div>
                      <div className="space-y-2">
                        <h3 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                          شكراً لك، تم استلام طلبك بنجاح!
                        </h3>
                        <p className="text-sm text-slate-600 dark:text-slate-300 leading-7 max-w-md mx-auto">
                          سيتواصل معك فريق {config.brandName} خلال 24 ساعة لتجهيز حسابك وتفعيل الباقة المطلوبة ({submittedRecord.planName}).
                        </p>
                      </div>

                      <div className="inline-block rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-6 py-4">
                        <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">
                          رقم الطلب المرجعي
                        </p>
                        <p
                          dir="ltr"
                          data-testid="request-number"
                          className="text-xl font-black font-mono tabular-nums text-slate-900 dark:text-white tracking-wide"
                        >
                          {submittedRecord.requestNumber}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                        <a
                          href={buildPlanWhatsAppUrl(
                            config.contactWhatsapp || config.contactPhone,
                            submittedRecord.planName,
                            config.brandName,
                            submittedRecord.requestNumber
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm transition"
                        >
                          <MessageCircle className="w-4 h-4" />
                          <span>إرسال الطلب عبر واتساب</span>
                        </a>
                        <button
                          type="button"
                          onClick={resetForm}
                          className="px-5 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-sm hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer"
                        >
                          إرسال طلب آخر
                        </button>
                      </div>
                    </div>
                  ) : (
                    <form onSubmit={handleFormSubmit} noValidate className="space-y-4">
                      {/* Honeypot anti-spam trap (hidden from real users) */}
                      <div aria-hidden="true" className="sr-only">
                        <label htmlFor="websiteTrap">Website</label>
                        <input
                          id="websiteTrap"
                          name="websiteTrap"
                          type="text"
                          tabIndex={-1}
                          autoComplete="off"
                          value={formState.websiteTrap || ''}
                          onChange={(e) =>
                            setFormState((prev) => ({ ...prev, websiteTrap: e.target.value }))
                          }
                        />
                      </div>

                      {submitError && (
                        <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200 px-4 py-3 text-sm flex items-start gap-2">
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>{submitError}</span>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label
                            htmlFor="req-storeName"
                            className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                          >
                            اسم المحل *
                          </label>
                          <input
                            id="req-storeName"
                            type="text"
                            value={formState.storeName}
                            onChange={(e) =>
                              setFormState((prev) => ({ ...prev, storeName: e.target.value }))
                            }
                            placeholder="مثال: معرض النور لمواد البناء"
                            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                          {fieldErrors.storeName && (
                            <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">
                              {fieldErrors.storeName}
                            </p>
                          )}
                        </div>

                        <div>
                          <label
                            htmlFor="req-contactName"
                            className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                          >
                            اسم المسؤول *
                          </label>
                          <input
                            id="req-contactName"
                            type="text"
                            value={formState.contactName}
                            onChange={(e) =>
                              setFormState((prev) => ({ ...prev, contactName: e.target.value }))
                            }
                            placeholder="الاسم الثنائي أو الثلاثي"
                            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                          {fieldErrors.contactName && (
                            <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">
                              {fieldErrors.contactName}
                            </p>
                          )}
                        </div>

                        <div>
                          <label
                            htmlFor="req-phone"
                            className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                          >
                            رقم الهاتف (مصري) *
                          </label>
                          <input
                            id="req-phone"
                            type="tel"
                            dir="ltr"
                            value={formState.phone}
                            onChange={(e) =>
                              setFormState((prev) => ({ ...prev, phone: e.target.value }))
                            }
                            placeholder="01012345678"
                            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-right font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                          {fieldErrors.phone && (
                            <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">
                              {fieldErrors.phone}
                            </p>
                          )}
                        </div>

                        <div>
                          <label
                            htmlFor="req-whatsapp"
                            className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                          >
                            رقم واتساب (اختياري إن كان نفس الهاتف)
                          </label>
                          <input
                            id="req-whatsapp"
                            type="tel"
                            dir="ltr"
                            value={formState.whatsapp}
                            onChange={(e) =>
                              setFormState((prev) => ({ ...prev, whatsapp: e.target.value }))
                            }
                            placeholder="01012345678"
                            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-right font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                          {fieldErrors.whatsapp && (
                            <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">
                              {fieldErrors.whatsapp}
                            </p>
                          )}
                        </div>

                        <div>
                          <label
                            htmlFor="req-email"
                            className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                          >
                            البريد الإلكتروني (اختياري)
                          </label>
                          <input
                            id="req-email"
                            type="email"
                            dir="ltr"
                            value={formState.email}
                            onChange={(e) =>
                              setFormState((prev) => ({ ...prev, email: e.target.value }))
                            }
                            placeholder="name@example.com"
                            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-right text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                          {fieldErrors.email && (
                            <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">
                              {fieldErrors.email}
                            </p>
                          )}
                        </div>

                        <div>
                          <label
                            htmlFor="req-governorate"
                            className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                          >
                            المحافظة *
                          </label>
                          <select
                            id="req-governorate"
                            value={formState.governorate}
                            onChange={(e) =>
                              setFormState((prev) => ({ ...prev, governorate: e.target.value }))
                            }
                            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                          >
                            {EGYPT_GOVERNORATES.map((gov) => (
                              <option key={gov} value={gov}>
                                {gov}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label
                            htmlFor="req-activity"
                            className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                          >
                            نشاط المحل *
                          </label>
                          <select
                            id="req-activity"
                            value={formState.activity}
                            onChange={(e) =>
                              setFormState((prev) => ({ ...prev, activity: e.target.value }))
                            }
                            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                          >
                            {STORE_ACTIVITIES.map((act) => (
                              <option key={act} value={act}>
                                {act}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label
                            htmlFor="req-users"
                            className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                          >
                            عدد المستخدمين المتوقع *
                          </label>
                          <input
                            id="req-users"
                            type="number"
                            min={1}
                            max={500}
                            value={formState.expectedUsers}
                            onChange={(e) =>
                              setFormState((prev) => ({
                                ...prev,
                                expectedUsers: Math.max(1, Number(e.target.value) || 1),
                              }))
                            }
                            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                          {fieldErrors.expectedUsers && (
                            <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">
                              {fieldErrors.expectedUsers}
                            </p>
                          )}
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="req-plan"
                          className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                        >
                          الباقة المطلوبة *
                        </label>
                        <select
                          id="req-plan"
                          value={formState.planId}
                          onChange={(e) => {
                            const chosen = activePlans.find((p) => p.id === e.target.value);
                            setFormState((prev) => ({
                              ...prev,
                              planId: e.target.value,
                              planName: chosen?.name || '',
                            }));
                          }}
                          className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                        >
                          {activePlans.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} — {Number(p.price).toLocaleString('en-US')} {p.currency} /{' '}
                              {p.durationLabel}
                            </option>
                          ))}
                        </select>
                        {fieldErrors.planId && (
                          <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">
                            {fieldErrors.planId}
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="req-notes"
                          className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                        >
                          ملاحظات إضافية (اختياري)
                        </label>
                        <textarea
                          id="req-notes"
                          rows={3}
                          value={formState.notes}
                          onChange={(e) =>
                            setFormState((prev) => ({ ...prev, notes: e.target.value }))
                          }
                          placeholder="عدد الفروع، هل لديك ملف Excel للأصناف، أو أفضل وقت للتواصل..."
                          className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>

                      <div>
                        <label className="flex items-start gap-2.5 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={formState.consentAccepted}
                            onChange={(e) =>
                              setFormState((prev) => ({
                                ...prev,
                                consentAccepted: e.target.checked,
                              }))
                            }
                            className="mt-1 w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                          />
                          <span className="text-xs text-slate-600 dark:text-slate-300 leading-6">
                            أوافق على{' '}
                            <button
                              type="button"
                              onClick={() => onOpenLegalPage('privacy')}
                              className={`font-bold underline ${accent.text} ${accent.darkText} cursor-pointer`}
                            >
                              سياسة الخصوصية
                            </button>{' '}
                            و{' '}
                            <button
                              type="button"
                              onClick={() => onOpenLegalPage('terms')}
                              className={`font-bold underline ${accent.text} ${accent.darkText} cursor-pointer`}
                            >
                              شروط الاستخدام
                            </button>{' '}
                            الخاصة بالمنصة.
                          </span>
                        </label>
                        {fieldErrors.consentAccepted && (
                          <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">
                            {fieldErrors.consentAccepted}
                          </p>
                        )}
                      </div>

                      <button
                        type="submit"
                        disabled={submitting}
                        className={`w-full py-3.5 rounded-xl ${accent.buttonBg} ${accent.buttonHover} disabled:opacity-60 text-white font-bold text-sm sm:text-base flex items-center justify-center gap-2 shadow-sm transition cursor-pointer`}
                      >
                        <Send className="w-4 h-4" />
                        <span>{submitting ? 'جاري إرسال الطلب...' : 'إرسال طلب الاشتراك'}</span>
                      </button>
                    </form>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 8. FAQ */}
        {config.sections.faq && config.faqs.length > 0 && (
          <section
            id="faq"
            className="scroll-mt-20 py-16 sm:py-20 bg-slate-50 dark:bg-slate-900/50 border-t border-slate-200/70 dark:border-slate-800/70"
          >
            <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="text-center mb-10">
                <p className={`text-xs sm:text-sm font-bold ${accent.text} ${accent.darkText} mb-2`}>
                  الأسئلة الشائعة
                </p>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                  إجابات واضحة على أكثر الأسئلة تكراراً
                </h2>
              </div>

              <div className="space-y-3">
                {config.faqs.map((faq) => {
                  const isOpen = openFaqId === faq.id;
                  return (
                    <div
                      key={faq.id}
                      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => setOpenFaqId(isOpen ? '' : faq.id)}
                        aria-expanded={isOpen}
                        className="w-full px-5 py-4 text-right flex items-center justify-between gap-4 font-bold text-sm sm:text-base text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800/50 transition cursor-pointer"
                      >
                        <span>{faq.question}</span>
                        <ChevronDown
                          className={`w-5 h-5 text-slate-400 shrink-0 transition-transform ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                      {isOpen && (
                        <div className="px-5 pb-5 text-sm text-slate-600 dark:text-slate-300 leading-7 border-t border-slate-100 dark:border-slate-800/80 pt-3">
                          {faq.answer}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* 9. Testimonials (Optional & clearly marked as demo examples) */}
        {config.sections.testimonials && config.testimonials.length > 0 && (
          <section className="py-16 sm:py-20 bg-white dark:bg-slate-950 border-t border-slate-200/70 dark:border-slate-800/70">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
                <div>
                  <p className={`text-xs sm:text-sm font-bold ${accent.text} ${accent.darkText} mb-2`}>
                    آراء وتجارب الاستخدام
                  </p>
                  <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                    كيف تستفيد المحلات اليوم من {config.brandName}
                  </h2>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  نماذج توضيحية قابلة للتعديل أو الإخفاء حسب نشاطك التجاري
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {config.testimonials.map((t) => (
                  <article
                    key={t.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-6 flex flex-col justify-between gap-5"
                  >
                    <p className="text-sm text-slate-700 dark:text-slate-300 leading-8">
                      &ldquo;{t.quote}&rdquo;
                    </p>
                    <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                      <p className="font-bold text-sm text-slate-900 dark:text-white">{t.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {t.role} · {t.storeName}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>

      {/* 10. Footer */}
      <footer className="bg-slate-900 dark:bg-black text-slate-300 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pb-8 border-b border-slate-800">
            <div className="space-y-3">
              <div className="flex items-center gap-2.5 text-white">
                <span
                  className={`w-9 h-9 rounded-lg ${accent.buttonBg} text-white flex items-center justify-center`}
                >
                  <Boxes className="w-5 h-5" />
                </span>
                <span className="font-extrabold text-lg">{config.brandName}</span>
              </div>
              <p className="text-sm text-slate-400 leading-7 max-w-sm">
                {config.brandTagline}
              </p>
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-bold text-white">بيانات التواصل</h3>
              <ul className="space-y-2.5 text-sm text-slate-400">
                {config.contactPhone && (
                  <li className="flex items-center gap-2">
                    <Phone className="w-4 h-4 shrink-0" />
                    <span dir="ltr" className="font-mono">
                      {config.contactPhone}
                    </span>
                  </li>
                )}
                {config.contactEmail && (
                  <li className="flex items-center gap-2">
                    <Mail className="w-4 h-4 shrink-0" />
                    <span dir="ltr">{config.contactEmail}</span>
                  </li>
                )}
                {config.contactAddress && (
                  <li className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 shrink-0" />
                    <span>{config.contactAddress}</span>
                  </li>
                )}
              </ul>
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-bold text-white">روابط سريعة وقانونية</h3>
              <div className="flex flex-col items-start gap-2.5 text-sm text-slate-400">
                <a
                  href={floatingWhatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-emerald-400 hover:text-emerald-300 font-semibold transition"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>تواصل عبر واتساب</span>
                </a>
                <button
                  type="button"
                  onClick={() => onOpenLegalPage('privacy')}
                  className="hover:text-white transition cursor-pointer"
                >
                  سياسة الخصوصية
                </button>
                <button
                  type="button"
                  onClick={() => onOpenLegalPage('terms')}
                  className="hover:text-white transition cursor-pointer"
                >
                  شروط الاستخدام
                </button>
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="hover:text-white transition cursor-pointer"
                >
                  تسجيل دخول العملاء
                </button>
              </div>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
            <span>{config.copyrightText}</span>
            <span>واجهة تسويقية معزولة تماماً عن بيانات العملاء</span>
          </div>
        </div>
      </footer>

      {/* Floating WhatsApp Button (hidden inside embedded CMS preview) */}
      {!isEmbeddedPreview && (
        <a
          href={floatingWhatsAppUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="تواصل عبر واتساب"
          className="fixed bottom-5 left-5 z-40 inline-flex items-center gap-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-3 shadow-lg shadow-emerald-950/30 font-bold text-sm transition hover:-translate-y-0.5"
        >
          <MessageCircle className="w-5 h-5" />
          <span className="hidden sm:inline">واتساب</span>
        </a>
      )}

      {/* Screenshot Lightbox Modal */}
      {lightboxItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightboxItem.title}
          onClick={() => setLightboxItem(null)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-4xl w-full rounded-2xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="font-bold text-base text-slate-900 dark:text-white">
                  {lightboxItem.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lightboxItem.category}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxItem(null)}
                aria-label="إغلاق"
                className="w-9 h-9 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="aspect-[16/10] w-full bg-slate-100 dark:bg-slate-800">
              <SafeImage
                src={lightboxItem.imageUrl}
                alt={lightboxItem.title}
                className="w-full h-full object-contain"
                fallbackLabel={lightboxItem.title}
              />
            </div>
            <div className="px-5 py-4 text-sm text-slate-600 dark:text-slate-300">
              {lightboxItem.caption}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
