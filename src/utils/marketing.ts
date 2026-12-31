import {
  MarketingSiteConfig,
  SaaSClientRecord,
  SubscriptionRequestInput,
  SubscriptionRequestRecord,
  SubscriptionRequestStatus,
} from '../types/marketing';
import { LicensePlan } from '../types/platform';
import { PrimaryAccentColor } from '../types/store';

export const MARKETING_REQUEST_MAX_PER_WINDOW = 3;
export const MARKETING_REQUEST_WINDOW_MS = 60 * 60 * 1000; // 1 hour

export const EGYPT_GOVERNORATES: string[] = [
  'القاهرة',
  'الجيزة',
  'الإسكندرية',
  'الدقهلية',
  'الشرقية',
  'القليوبية',
  'الغربية',
  'المنوفية',
  'البحيرة',
  'كفر الشيخ',
  'دمياط',
  'بورسعيد',
  'الإسماعيلية',
  'السويس',
  'الفيوم',
  'بني سويف',
  'المنيا',
  'أسيوط',
  'سوهاج',
  'قنا',
  'الأقصر',
  'أسوان',
  'البحر الأحمر',
  'الوادي الجديد',
  'مطروح',
  'شمال سيناء',
  'جنوب سيناء',
];

export const STORE_ACTIVITIES: string[] = [
  'سباكة وأدوات صحية',
  'كهرباء وإضاءة',
  'دهانات ونقاشة',
  'نجارة وأخشاب',
  'حدادة ومشغولات معدنية',
  'مواد بناء وتشطيبات',
  'عدد وأدوات / محل شامل',
  'نشاط تجاري آخر',
];

export const REQUEST_STATUS_LABELS: Record<SubscriptionRequestStatus, string> = {
  new: 'جديد',
  contacted: 'تم التواصل',
  trial_active: 'تجربة مفعلة',
  subscribed: 'مشترك',
  rejected: 'مرفوض',
};

export const REQUEST_STATUS_CLASSES: Record<SubscriptionRequestStatus, string> = {
  new: 'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-200 dark:border-blue-800',
  contacted:
    'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800',
  trial_active:
    'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-200 dark:border-indigo-800',
  subscribed:
    'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800',
  rejected:
    'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800',
};

export interface MarketingAccentTokens {
  label: string;
  swatch: string;
  buttonBg: string;
  buttonHover: string;
  text: string;
  darkText: string;
  softBg: string;
  border: string;
  ring: string;
  gradientHero: string;
}

export const MARKETING_ACCENT_STYLES: Record<PrimaryAccentColor, MarketingAccentTokens> = {
  blue: {
    label: 'أزرق احترافي',
    swatch: '#1D4ED8',
    buttonBg: 'bg-blue-600',
    buttonHover: 'hover:bg-blue-700',
    text: 'text-blue-700',
    darkText: 'dark:text-blue-400',
    softBg: 'bg-blue-50 dark:bg-blue-950/40',
    border: 'border-blue-200 dark:border-blue-800',
    ring: 'focus-visible:ring-blue-500',
    gradientHero: 'from-blue-600 to-indigo-700',
  },
  emerald: {
    label: 'أخضر زمردي',
    swatch: '#059669',
    buttonBg: 'bg-emerald-600',
    buttonHover: 'hover:bg-emerald-700',
    text: 'text-emerald-700',
    darkText: 'dark:text-emerald-400',
    softBg: 'bg-emerald-50 dark:bg-emerald-950/40',
    border: 'border-emerald-200 dark:border-emerald-800',
    ring: 'focus-visible:ring-emerald-500',
    gradientHero: 'from-emerald-600 to-teal-700',
  },
  indigo: {
    label: 'نيلي ملكي',
    swatch: '#4F46E5',
    buttonBg: 'bg-indigo-600',
    buttonHover: 'hover:bg-indigo-700',
    text: 'text-indigo-700',
    darkText: 'dark:text-indigo-400',
    softBg: 'bg-indigo-50 dark:bg-indigo-950/40',
    border: 'border-indigo-200 dark:border-indigo-800',
    ring: 'focus-visible:ring-indigo-500',
    gradientHero: 'from-indigo-600 to-blue-700',
  },
  teal: {
    label: 'تركوازي',
    swatch: '#0D9488',
    buttonBg: 'bg-teal-600',
    buttonHover: 'hover:bg-teal-700',
    text: 'text-teal-700',
    darkText: 'dark:text-teal-400',
    softBg: 'bg-teal-50 dark:bg-teal-950/40',
    border: 'border-teal-200 dark:border-teal-800',
    ring: 'focus-visible:ring-teal-500',
    gradientHero: 'from-teal-600 to-cyan-700',
  },
  amber: {
    label: 'كهرماني ذهبي',
    swatch: '#D97706',
    buttonBg: 'bg-amber-600',
    buttonHover: 'hover:bg-amber-700',
    text: 'text-amber-700',
    darkText: 'dark:text-amber-400',
    softBg: 'bg-amber-50 dark:bg-amber-950/40',
    border: 'border-amber-200 dark:border-amber-800',
    ring: 'focus-visible:ring-amber-500',
    gradientHero: 'from-amber-600 to-orange-700',
  },
  rose: {
    label: 'قرمزي حديث',
    swatch: '#E11D48',
    buttonBg: 'bg-rose-600',
    buttonHover: 'hover:bg-rose-700',
    text: 'text-rose-700',
    darkText: 'dark:text-rose-400',
    softBg: 'bg-rose-50 dark:bg-rose-950/40',
    border: 'border-rose-200 dark:border-rose-800',
    ring: 'focus-visible:ring-rose-500',
    gradientHero: 'from-rose-600 to-red-700',
  },
};

export const DEFAULT_MARKETING_SITE_CONFIG: MarketingSiteConfig = {
  id: 'default',
  brandName: 'المخزن الشامل',
  brandTagline: 'نظام إدارة محلات مستلزمات البناء ونقطة البيع',
  heroTitle: 'أدر محلك بالكامل من مكان واحد',
  heroSubtitle:
    'نظام عربي متكامل لمحلات السباكة والكهرباء والدهانات والنجارة والحدادة ومواد البناء: نقطة بيع سريعة، مخزون وجرد دقيق، حسابات عملاء وموردين، خزينة وشيكات، وتقارير أرباح لحظية من الكمبيوتر أو الموبايل.',
  heroImageUrl: '/src/assets/images/hero_store_showcase_1797750831986.jpg',
  primaryCtaLabel: 'اطلب تجربة مجانية',
  secondaryCtaLabel: 'شاهد المميزات',
  accentColor: 'blue',
  contactPhone: '01270502567',
  contactWhatsapp: '201270502567',
  contactEmail: 'sales@almakhzan-app.example',
  contactAddress: 'الدقهلية، مصر — دعم فني عن بُعد لجميع المحافظات',
  copyrightText: 'جميع الحقوق محفوظة © المخزن الشامل',
  privacyTitle: 'سياسة الخصوصية',
  privacyContent: `نلتزم في المخزن الشامل بحماية خصوصية بياناتك وبيانات محلك التجاري.\n\n1. البيانات التي نجمعها\nعند إرسال طلب تجربة أو اشتراك، نجمع البيانات اللازمة للتواصل وتجهيز حسابك فقط مثل اسم المحل، اسم المسؤول، رقم الهاتف أو واتساب، المحافظة، ونوع النشاط.\n\n2. عزل بيانات العملاء\nتُحفظ بيانات كل متجر في بيئة منفصلة ومحمية بصلاحيات وصول صارمة. لا تُعرض بيانات أي عميل على الصفحة العامة أو لمتاجر أخرى.\n\n3. عدم مشاركة البيانات\nلا نقوم ببيع أو مشاركة بياناتك مع أي أطراف خارجية لأغراض تسويقية.\n\n4. التعديل والحذف\nيمكنك في أي وقت التواصل معنا عبر واتساب أو الهاتف لطلب تحديث بيانات التواصل أو حذف طلب الاشتراك.`,
  privacyUpdatedAt: '2026-12-19',
  termsTitle: 'شروط الاستخدام',
  termsContent: `باستخدامك لمنصة المخزن الشامل أو إرسال طلب اشتراك، فإنك توافق على الشروط الأساسية التالية:\n\n1. طبيعة الخدمة\nيوفر المخزن الشامل نظاماً سحابياً لإدارة المبيعات والمخزون والحسابات لمحلات مستلزمات البناء والتجارة.\n\n2. الاشتراك والتجديد\nتخضع الحسابات لخطة الاشتراك المتفق عليها (تجربة، شهري، سنوي، أو باقة خاصة). عند انتهاء الاشتراك تبقى بياناتك محفوظة ويمكنك تصفحها وتصدير نسخة احتياطية منها حتى يتم التجديد.\n\n3. الاستخدام المسؤول\nالمستخدم مسؤول عن سرية حسابات الموظفين وتحديد صلاحيات كل دور داخل المتجر.\n\n4. الدعم الفني\nيتوفر الدعم الفني خلال ساعات العمل الرسمية عبر الهاتف وواتساب للمساعدة في الإعداد ونقل البيانات والتدريب.`,
  termsUpdatedAt: '2026-12-19',
  sections: {
    hero: true,
    problems: true,
    features: true,
    activities: true,
    gallery: true,
    pricing: true,
    steps: true,
    faq: true,
    testimonials: true,
  },
  problemSolutions: [
    {
      id: 'prob-1',
      problemTitle: 'جرد غير دقيق وفقدان أصناف',
      problemDesc:
        'الاعتماد على الدفاتر الورقية يجعل الكميات المسجلة مختلفة عن الموجود فعلياً على الرف، وتكتشف نقص البضاعة بعد ضياع الزبون.',
      solutionTitle: 'مخزون لحظي وجرد بالباركود',
      solutionDesc:
        'كل عملية بيع أو شراء أو مرتجع تعدّل الرصيد تلقائياً بوحدات متعددة (قطعة، كرتونة، متر)، مع تنبيهات النواقص وجلسات جرد وتسوية واضحة.',
    },
    {
      id: 'prob-2',
      problemTitle: 'ديون ضائعة ومقاولون بلا كشف واضح',
      problemDesc:
        'تداخل الدفعات الجزئية وفواتير الآجل يؤدي إلى خلافات مع العملاء والموردين وصعوبة تذكر المواعيد المتأخرة.',
      solutionTitle: 'حسابات دقيقة وإيصالات قبض وتذكير واتساب',
      solutionDesc:
        'كشف حساب فوري لكل عميل ومقاول ومشروع، توزيع تلقائي للدفعات على أقدم الفواتير، وأعمار الديون مع رسائل تذكير واتساب جاهزة.',
    },
    {
      id: 'prob-3',
      problemTitle: 'لا أعرف أنا كسبان ولا خسران',
      problemDesc:
        'امتلاء الدرج بالنقدية لا يعني بالضرورة تحقيق ربح؛ فالمصروفات والمسحوبات والمرتجعات وتغير أسعار الشراء تخفي الصورة الحقيقية.',
      solutionTitle: 'صافي الربح والخزينة لحظة بلحظة',
      solutionDesc:
        'قائمة أرباح وخسائر تلقائية بعد خصم تكلفة البضاعة والمصروفات والتسويات، ومطابقة الخزينة اليومية والشيكات وسعر السهم للشركاء.',
    },
  ],
  gallery: [
    {
      id: 'gal-1',
      title: 'لوحة القيادة التنفيذية',
      caption: 'ملخص المبيعات اليومية وصافي الربح ورصيد الخزينة والديون في شاشة واحدة (بيانات تجريبية).',
      imageUrl: '/src/assets/images/hero_store_showcase_1797750831986.jpg',
      category: 'التقارير',
    },
    {
      id: 'gal-2',
      title: 'نقطة بيع سريعة (POS)',
      caption: 'دعم قارئ الباركود، بيع قطاعي وجملة ومقاول، وتعليق الفواتير مع طباعة حرارية أو A4.',
      imageUrl: '/src/assets/images/gallery_pos_counter_1797750829605.jpg',
      category: 'المبيعات',
    },
    {
      id: 'gal-3',
      title: 'إدارة المخازن والجرد',
      caption: 'تعدد المخازن والتحويل بينها، تتبع أماكن الأصناف، وجرد فعلي مع تسويات فروقات معتمدة.',
      imageUrl: '/src/assets/images/gallery_warehouse_shelves_1797750831520.jpg',
      category: 'المخزون',
    },
    {
      id: 'gal-4',
      title: 'تحليلات الأرباح والعمل من أي جهاز',
      caption: 'تابع مبيعات الفروع ونسب الربح ومؤشرات الأداء من الكمبيوتر أو التابلت أو الموبايل.',
      imageUrl: '/src/assets/images/gallery_owner_analytics_1797750833167.jpg',
      category: 'التحليلات',
    },
  ],
  plans: [
    {
      id: 'plan-starter',
      name: 'باقة البداية',
      subtitle: 'مثالية للمحل الواحد وبداية التنظيم',
      price: 350,
      currency: 'ج.م',
      durationLabel: 'شهرياً',
      durationDays: 30,
      licensePlan: 'monthly',
      maxUsers: 'حتى 3 مستخدمين',
      maxBranches: 'فرع واحد',
      features: [
        'نقطة البيع السريعة والباركود',
        'المخزون والجرد الفعلي والتسويات',
        'حسابات العملاء والموردين وإيصالات القبض',
        'الخزينة والمصروفات اليومية',
        'الفواتير الحرارية و A4 ونسخ احتياطي',
      ],
      popular: false,
      ctaLabel: 'اشترك في البداية',
      active: true,
    },
    {
      id: 'plan-pro',
      name: 'الباقة الاحترافية',
      subtitle: 'الأنسب للمحلات النشطة ومتعددة الموظفين',
      price: 3500,
      currency: 'ج.م',
      durationLabel: 'سنوياً',
      durationDays: 365,
      licensePlan: 'yearly',
      maxUsers: 'حتى 10 مستخدمين',
      maxBranches: 'حتى 3 فروع ومخازن',
      features: [
        'كل مميزات باقة البداية',
        'الشيكات والأقساط وأعمار الديون',
        'مشاريع المقاولين والتسعير الخاص',
        'قائمة الأرباح والخسائر والضرائب',
        'مصمم الفواتير المخصص والتقارير المتقدمة',
        'دعم فني أولوية وتجهيز البيانات',
      ],
      popular: true,
      ctaLabel: 'اشترك في الاحترافية',
      active: true,
    },
    {
      id: 'plan-enterprise',
      name: 'باقة الشركات والشركاء',
      subtitle: 'للسلاسل التجارية والمشاركات الكبرى',
      price: 6500,
      currency: 'ج.م',
      durationLabel: 'سنوياً',
      durationDays: 365,
      licensePlan: 'yearly',
      maxUsers: 'مستخدمون غير محدودين',
      maxBranches: 'فروع ومخازن غير محدودة',
      features: [
        'كل مميزات الباقة الاحترافية',
        'إدارة الشركاء وحساب سعر السهم والتوزيعات',
        'دفتر اليومية وميزان المراجعة المزدوج',
        'توقعات التدفق النقدي والميزانية والتخطيط',
        'الكتالوج العام واستقبال الطلبات أونلاين',
        'جلسات تدريب وإعداد مخصص للفريق',
      ],
      popular: false,
      ctaLabel: 'اطلب باقة الشركات',
      active: true,
    },
  ],
  faqs: [
    {
      id: 'faq-1',
      question: 'هل بيانات محلي آمنة ومنفصلة عن باقي العملاء؟',
      answer:
        'نعم، يتم عزل بيانات كل متجر بشكل كامل وبصلاحيات دخول مخصصة لكل موظف (مدير، محاسب، كاشير، أمين مخزن)، كما نوفر نسخاً احتياطية قابلة للتصدير في أي وقت.',
    },
    {
      id: 'faq-2',
      question: 'ماذا يحدث عند انتهاء فترة الاشتراك؟',
      answer:
        'لا تُحذف بياناتك مطلقاً. يتحول النظام بعد فترة السماح إلى وضع القراءة فقط، مما يتيح لك تصفح فواتيرك وطباعة التقارير وتصدير نسخة احتياطية كاملة حتى تقوم بالتجديد.',
    },
    {
      id: 'faq-3',
      question: 'هل يعمل التطبيق إذا انقطع الإنترنت مؤقتاً؟',
      answer:
        'نعم، التطبيق يدعم التثبيت كتطبيق (PWA) ويعمل محلياً عند انقطاع الاتصال مع حفظ العمليات ومزامنتها تلقائياً فور عودة الإنترنت.',
    },
    {
      id: 'faq-4',
      question: 'هل أستطيع نقل أصنافي وبيانات العملاء من Excel؟',
      answer:
        'بالتأكيد، يمكنك استيراد الأصناف والأسعار والأرصدة والعملاء من ملفات Excel بسهولة باستخدام القوالب الجاهزة داخل التطبيق، ونساعدك مجاناً في الإعداد الأولي.',
    },
    {
      id: 'faq-5',
      question: 'كيف يتم تجديد الاشتراك أو الترقية لباقة أعلى؟',
      answer:
        'يمكنك التواصل معنا عبر واتساب أو الهاتف لتحويل قيمة التجديد واستلام كود تفعيل فوري، كما يمكنك إدخال كود التفعيل مباشرة من إعدادات النظام.',
    },
  ],
  testimonials: [
    {
      id: 'test-1',
      name: 'مثال: محمود عبد العزيز',
      role: 'صاحب معرض (بيانات تجريبية)',
      storeName: 'معرض النور للسباكة والكهرباء',
      quote:
        'قبل النظام كنا نضيّع ساعات كل أسبوع في مراجعة دفاتر المقاولين. اليوم كشف حساب أي عميل يخرج خلال ثوانٍ ونعرف صافي الربح كل مساء.',
      metric: 'نموذج تجريبي للاستخدام',
    },
    {
      id: 'test-2',
      name: 'مثال: طارق السيد',
      role: 'مدير تشغيل (بيانات تجريبية)',
      storeName: 'مخازن السالم لمواد البناء',
      quote:
        'أكثر ميزة ساعدتنا هي التحويل بين المخازن وتحديد سعر خاص لكل مقاول مع تنبيهات الشيكات قبل موعدها بأيام.',
      metric: 'نموذج تجريبي للاستخدام',
    },
    {
      id: 'test-3',
      name: 'مثال: كريم حسن',
      role: 'شريك إداري (بيانات تجريبية)',
      storeName: 'متجر الدلتا للدهانات والعدد',
      quote:
        'توزيع الأرباح بين الشركاء وحساب سعر السهم عند دخول أو خروج شريك أنهى تماماً أي خلافات حسابية بيننا.',
      metric: 'نموذج تجريبي للاستخدام',
    },
  ],
  updatedAt: '2026-12-19T00:00:00.000Z',
};

export function cleanPhoneDigits(raw: string): string {
  return String(raw || '').replace(/[\s\-()+]/g, '');
}

export function validateEgyptianPhone(raw: string): boolean {
  const digits = cleanPhoneDigits(raw);
  if (!digits) return false;
  return /^(?:20|0020|0)?1[0125]\d{8}$/.test(digits);
}

export function normalizeEgyptianPhoneForWhatsApp(raw: string): string {
  const digits = cleanPhoneDigits(raw).replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('0020')) return digits.slice(2);
  if (digits.startsWith('20') && digits.length === 12) return digits;
  if (digits.startsWith('0') && digits.length === 11) return `2${digits}`;
  if (digits.length === 10 && digits.startsWith('1')) return `20${digits}`;
  return digits;
}

export function isValidOptionalEmail(raw: string): boolean {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

export interface RequestValidationResult {
  valid: boolean;
  isBotTrap: boolean;
  errors: Record<string, string>;
}

export function validateSubscriptionRequestForm(
  input: SubscriptionRequestInput
): RequestValidationResult {
  if (input.websiteTrap && input.websiteTrap.trim().length > 0) {
    return { valid: false, isBotTrap: true, errors: {} };
  }

  const errors: Record<string, string> = {};

  if (!input.storeName.trim() || input.storeName.trim().length < 2) {
    errors.storeName = 'يرجى إدخال اسم المحل (حرفان على الأقل).';
  }
  if (!input.contactName.trim() || input.contactName.trim().length < 2) {
    errors.contactName = 'يرجى إدخال اسم المسؤول.';
  }
  if (!validateEgyptianPhone(input.phone)) {
    errors.phone = 'يرجى إدخال رقم هاتف مصري صحيح (مثال: 01012345678).';
  }
  if (input.whatsapp.trim() && !validateEgyptianPhone(input.whatsapp)) {
    errors.whatsapp = 'يرجى إدخال رقم واتساب مصري صحيح أو تركه مطابقاً للهاتف.';
  }
  if (!isValidOptionalEmail(input.email)) {
    errors.email = 'صيغة البريد الإلكتروني غير صحيحة.';
  }
  if (!input.governorate.trim()) {
    errors.governorate = 'يرجى اختيار المحافظة.';
  }
  if (!input.activity.trim()) {
    errors.activity = 'يرجى اختيار نشاط المحل.';
  }
  if (!Number.isFinite(input.expectedUsers) || input.expectedUsers < 1 || input.expectedUsers > 500) {
    errors.expectedUsers = 'يرجى تحديد عدد مستخدمين صالح (من 1 إلى 500).';
  }
  if (!input.planId.trim() || !input.planName.trim()) {
    errors.planId = 'يرجى اختيار الباقة المطلوبة.';
  }
  if (!input.consentAccepted) {
    errors.consentAccepted = 'يجب الموافقة على سياسة الخصوصية وشروط الاستخدام لإرسال الطلب.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    isBotTrap: false,
    errors,
  };
}

export function checkDeviceRateLimit(
  nowMs: number,
  timestamps: number[],
  maxPerWindow = MARKETING_REQUEST_MAX_PER_WINDOW,
  windowMs = MARKETING_REQUEST_WINDOW_MS
): { allowed: boolean; remaining: number; retryAfterMinutes: number } {
  const recent = timestamps
    .filter((t) => Number.isFinite(t) && nowMs - t < windowMs && t <= nowMs + 60000)
    .sort((a, b) => a - b);

  if (recent.length >= maxPerWindow) {
    const oldestInWindow = recent[0];
    const retryAfterMs = Math.max(0, windowMs - (nowMs - oldestInWindow));
    return {
      allowed: false,
      remaining: 0,
      retryAfterMinutes: Math.max(1, Math.ceil(retryAfterMs / 60000)),
    };
  }

  return {
    allowed: true,
    remaining: Math.max(0, maxPerWindow - recent.length),
    retryAfterMinutes: 0,
  };
}

export function appendDeviceSubmissionTimestamp(
  nowMs: number,
  timestamps: number[],
  windowMs = MARKETING_REQUEST_WINDOW_MS
): number[] {
  return [...timestamps.filter((t) => Number.isFinite(t) && nowMs - t < windowMs), nowMs].slice(-20);
}

export function generateRequestNumber(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  const yy = String(d.getUTCFullYear()).slice(-2);
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const suffix = String(nowMs % 10000).padStart(4, '0');
  return `REQ-${yy}${mm}${dd}-${suffix}`;
}

export function generateSafeDocId(prefix: string, nowMs = Date.now()): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${nowMs}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

export function buildPlanWhatsAppUrl(
  rawWhatsapp: string,
  planName?: string,
  brandName = 'المخزن الشامل',
  requestNumber?: string
): string {
  const phone = normalizeEgyptianPhoneForWhatsApp(rawWhatsapp);
  const lines = [
    `مرحباً فريق ${brandName}،`,
    planName
      ? `أرغب في الاستفسار والاشتراك في: ${planName}.`
      : 'أرغب في طلب تجربة مجانية ومعرفة تفاصيل الباقات.',
  ];
  if (requestNumber) {
    lines.push(`رقم الطلب: ${requestNumber}`);
  }
  const encoded = encodeURIComponent(lines.join('\n'));
  return phone ? `https://wa.me/${phone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function sanitizeExternalUrl(url: string): string {
  const trimmed = String(url || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) return trimmed;
  if (trimmed.startsWith('data:image/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

export interface RequestFilterCriteria {
  status: 'all' | SubscriptionRequestStatus;
  dateFrom: string; // YYYY-MM-DD or ''
  dateTo: string; // YYYY-MM-DD or ''
  search: string;
}

export function filterSubscriptionRequests(
  requests: SubscriptionRequestRecord[],
  criteria: RequestFilterCriteria
): SubscriptionRequestRecord[] {
  const q = criteria.search.trim().toLowerCase();
  return requests
    .filter((req) => {
      if (criteria.status !== 'all' && req.status !== criteria.status) return false;
      const dateIso = req.createdAt.slice(0, 10);
      if (criteria.dateFrom && dateIso < criteria.dateFrom) return false;
      if (criteria.dateTo && dateIso > criteria.dateTo) return false;
      if (q) {
        const hay = `${req.requestNumber} ${req.storeName} ${req.contactName} ${req.phone} ${req.governorate} ${req.planName} ${req.activity}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function addDaysToIso(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.slice(0, 10).split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + Math.max(1, Math.round(days)));
  return dt.toISOString().slice(0, 10);
}

export function convertRequestToClientRecord(
  req: SubscriptionRequestRecord,
  options: {
    trialDays: number;
    licensePlan: LicensePlan;
    maxUsers?: number;
    maxBranches?: number;
    startDate?: string;
    nowIso?: string;
    status?: SaaSClientRecord['status'];
    businessProfileId?: string;
  }
): SaaSClientRecord {
  const nowIso = options.nowIso || new Date().toISOString();
  const startDate = (options.startDate || nowIso.slice(0, 10)).slice(0, 10);
  const trialDays = Math.max(1, Math.min(3650, Math.round(options.trialDays)));
  const endDate = addDaysToIso(startDate, trialDays);
  return {
    id: generateSafeDocId('cli'),
    requestId: req.id,
    requestNumber: req.requestNumber,
    storeName: req.storeName.trim(),
    contactName: req.contactName.trim(),
    phone: req.phone.trim(),
    whatsapp: (req.whatsapp || req.phone).trim(),
    email: req.email.trim(),
    governorate: req.governorate.trim(),
    activity: req.activity.trim(),
    businessProfileId: options.businessProfileId || 'general',
    planId: req.planId,
    planName: req.planName,
    licensePlan: options.licensePlan,
    maxUsers: Math.max(1, Math.round(options.maxUsers || req.expectedUsers || 3)),
    maxBranches: Math.max(1, Math.round(options.maxBranches || 1)),
    trialDays,
    startDate,
    endDate,
    graceDays: 7,
    status: options.status || 'trial',
    approvalStatus: 'pending',
    notes: req.notes || req.ownerNotes || '',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}
