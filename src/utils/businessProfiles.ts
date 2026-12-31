import type {
  AdaptiveDemoItem,
  BusinessProfile,
  BusinessProfileId,
  BusinessTerminologyMap,
  CustomFieldDef,
  ModulePlanGate,
  OperationalModuleFlag,
  TenantAdaptiveState,
} from '../types/businessProfile';
import type { LicensePlan } from '../types/platform';

export const PHARMACY_LEGAL_NOTICE =
  'التطبيق أداة مساعدة، والالتزام بقوانين وتسعيرة هيئة الدواء المصرية والأدوية المجدولة والروشتات مسؤولية الصيدلي.';

export const OPERATIONAL_MODULE_GATES: ModulePlanGate[] = [
  {
    module: 'batchesExpiry',
    label: 'التشغيلات وتواريخ الصلاحية (FEFO)',
    minPlan: 'monthly',
    description: 'تتبع رقم التشغيلة، الخصم بالأقدم صلاحية، تنبيهات الانتهاء، والإعدام.',
  },
  {
    module: 'variants',
    label: 'المتغيرات (مقاس / لون)',
    minPlan: 'monthly',
    description: 'مصفوفة مقاسات وألوان برصيد وباركود مستقل لكل متغير.',
  },
  {
    module: 'serials',
    label: 'الأرقام التسلسلية والضمان (IMEI)',
    minPlan: 'yearly',
    description: 'تتبع كل قطعة برقمها التسلسلي وفترة الضمان وتاريخ البيع.',
  },
  {
    module: 'weightedItems',
    label: 'الأصناف الموزونة والميزان الإلكتروني',
    minPlan: 'trial',
    description: 'بيع بالوزن مع دعم باركود الميزان EAN-13 والإدخال اليدوي.',
  },
  {
    module: 'pharmacyAlternatives',
    label: 'بدائل الأدوية (المادة الفعالة)',
    minPlan: 'monthly',
    description: 'إظهار البدائل المتاحة بنفس المادة الفعالة مع مقارنة الأسعار.',
  },
  {
    module: 'scheduledDrugs',
    label: 'سجل الأدوية المجدولة والروشتات',
    minPlan: 'yearly',
    description: 'سجل غير قابل للتعديل/الحذف إلا بصلاحية المدير مع سجل تدقيق.',
  },
  {
    module: 'promotions',
    label: 'العروض والخصومات (اشترِ X واحصل على Y)',
    minPlan: 'trial',
    description: 'خصومات بنسبة أو مبلغ أو عروض BOGO بتاريخ بداية ونهاية.',
  },
  {
    module: 'loyalty',
    label: 'برنامج ولاء العملاء (النقاط)',
    minPlan: 'monthly',
    description: 'كسب واستبدال نقاط العملاء تلقائياً عند الشراء.',
  },
];

const PLAN_RANK: Record<LicensePlan, number> = {
  trial: 0,
  monthly: 1,
  yearly: 2,
  lifetime: 3,
};

export function isModuleUnlockedByPlan(
  module: OperationalModuleFlag,
  plan: LicensePlan,
  customGates: ModulePlanGate[] = OPERATIONAL_MODULE_GATES
): boolean {
  const gate = customGates.find((g) => g.module === module);
  if (!gate) return true;
  return (PLAN_RANK[plan] ?? 0) >= (PLAN_RANK[gate.minPlan] ?? 0);
}

const DEFAULT_TERMINOLOGY: BusinessTerminologyMap = {
  item: 'صنف',
  items: 'الأصناف',
  category: 'قسم',
  categories: 'الأقسام',
  customer: 'عميل',
  customers: 'العملاء',
  supplier: 'مورد',
  saleInvoice: 'فاتورة بيع',
  purchaseInvoice: 'فاتورة شراء',
  stock: 'الرصيد',
  unit: 'الوحدة',
  pos: 'نقطة البيع',
};

const ALL_MODULES_OFF: Record<OperationalModuleFlag, boolean> = {
  batchesExpiry: false,
  variants: false,
  serials: false,
  weightedItems: false,
  pharmacyAlternatives: false,
  scheduledDrugs: false,
  promotions: true,
  loyalty: false,
};

const NOW_ISO = '2026-01-01T00:00:00.000Z';

export const BUILT_IN_BUSINESS_PROFILES: BusinessProfile[] = [
  {
    id: 'building',
    name: 'مواد البناء والسباكة والكهرباء والأدوات',
    shortName: 'مواد بناء وأدوات',
    description: 'الملف الافتراضي المتوافق 100% مع متاجر مواد البناء والسباكة والكهرباء والعدد والمقاولين.',
    sectorIcon: 'building',
    enabled: true,
    isBuiltIn: true,
    minPlanTier: 'trial',
    terminology: { ...DEFAULT_TERMINOLOGY },
    customFields: [
      { id: 'bf_brand', key: 'brand', label: 'الماركة / المصنع', type: 'text', showInSearch: true, showInReports: true },
      { id: 'bf_origin', key: 'origin', label: 'بلد المنشأ', type: 'select', options: ['مصر', 'إيطاليا', 'ألمانيا', 'تركيا', 'الصين', 'أخرى'], showInReports: true },
      { id: 'bf_spec', key: 'dimension', label: 'المقاس / القطر', type: 'text', showInSearch: true, showInInvoice: true },
    ],
    enabledModules: { ...ALL_MODULES_OFF, promotions: true, loyalty: false },
    defaultCategories: ['سباكة', 'كهرباء', 'دهانات', 'حدادة', 'نجارة', 'عدد وأدوات'],
    invoicePreset: {
      id: 'inv_building',
      name: 'فاتورة مواد بناء ومقاولات (A4)',
      paperSize: 'a4',
      headerText: 'فاتورة بيع ضريبية — مواد بناء وأدوات',
      footerText: 'البضاعة المباعة ترد وتستبدل خلال 14 يوماً بحالتها الأصلية.',
    },
    posLayoutMode: 'standard',
    updatedAt: NOW_ISO,
  },
  {
    id: 'supermarket',
    name: 'السوبر ماركت والبقالة',
    shortName: 'سوبر ماركت وبقالة',
    description: 'باركود سريع، أصناف موزونة بالميزان الإلكتروني، تواريخ صلاحية FEFO، وعروض BOGO.',
    sectorIcon: 'cart',
    enabled: true,
    isBuiltIn: true,
    minPlanTier: 'trial',
    terminology: {
      ...DEFAULT_TERMINOLOGY,
      item: 'منتج',
      items: 'المنتجات',
      customer: 'زبون',
      customers: 'الزبائن',
      saleInvoice: 'إيصال بيع',
      pos: 'الكاشير السريع',
    },
    customFields: [
      { id: 'sf_expiry', key: 'expiryDate', label: 'تاريخ الصلاحية', type: 'date', showInReports: true, showInInvoice: true },
      { id: 'sf_barcodes', key: 'extraBarcodes', label: 'باركود متعدد (مفصول بفاصلة)', type: 'text', showInSearch: true },
      { id: 'sf_weighed', key: 'isWeighed', label: 'صنف موزون (كيلو/جرام)', type: 'boolean', showInSearch: true },
      { id: 'sf_brand', key: 'brand', label: 'الماركة', type: 'text', showInSearch: true, showInReports: true },
      { id: 'sf_supplier', key: 'defaultSupplier', label: 'المورد الافتراضي', type: 'text', showInReports: true },
    ],
    enabledModules: {
      ...ALL_MODULES_OFF,
      batchesExpiry: true,
      weightedItems: true,
      promotions: true,
      loyalty: true,
    },
    defaultCategories: ['ألبان وأجبان', 'مواد غذائية جافة', 'مشروبات وعصائر', 'مجمدات ولحوم', 'منظفات', 'خضار وفواكه موزونة'],
    invoicePreset: {
      id: 'inv_supermarket',
      name: 'إيصال كاشير حراري (80mm)',
      paperSize: '80mm',
      headerText: 'شكراً لتسوقكم معنا',
      footerText: 'يُرجى الاحتفاظ بالإيصال للاستبدال خلال 48 ساعة (عدا المجمدات).',
      showBatchExpiry: true,
      showWeighedQty: true,
    },
    posLayoutMode: 'supermarket',
    updatedAt: NOW_ISO,
  },
  {
    id: 'clothing',
    name: 'الملابس والأحذية',
    shortName: 'ملابس وأحذية',
    description: 'مصفوفة متغيرات (مقاس × لون) بباركود ورصيد وسعر مستقل، الموسم والخامة والماركة.',
    sectorIcon: 'shirt',
    enabled: true,
    isBuiltIn: true,
    minPlanTier: 'monthly',
    terminology: {
      ...DEFAULT_TERMINOLOGY,
      item: 'موديل',
      items: 'الموديلات',
      category: 'تصنيف',
      categories: 'التصنيفات',
      customer: 'زبون',
      customers: 'الزبائن',
    },
    customFields: [
      { id: 'cf_size', key: 'size', label: 'المقاس الافتراضي', type: 'select', options: ['XS', 'S', 'M', 'L', 'XL', 'XXL', '38', '39', '40', '41', '42', '43', '44'], showInSearch: true, showInInvoice: true },
      { id: 'cf_color', key: 'color', label: 'اللون', type: 'text', showInSearch: true, showInInvoice: true },
      { id: 'cf_season', key: 'season', label: 'الموسم', type: 'select', options: ['صيفي', 'شتوي', 'ربيعي', 'خريفي', 'طوال العام'], showInReports: true },
      { id: 'cf_brand', key: 'brand', label: 'الماركة', type: 'text', showInSearch: true, showInReports: true },
      { id: 'cf_material', key: 'material', label: 'الخامة', type: 'text', showInReports: true },
    ],
    enabledModules: {
      ...ALL_MODULES_OFF,
      variants: true,
      promotions: true,
      loyalty: true,
    },
    defaultCategories: ['رجالي', 'حريمي', 'أطفال', 'أحذية رياضية', 'أحذية كلاسيك', 'إكسسوارات'],
    invoicePreset: {
      id: 'inv_clothing',
      name: 'فاتورة ملابس وأحذية (بالمقاس واللون)',
      paperSize: '80mm',
      headerText: 'معرض الأزياء والملابس الجاهزة',
      footerText: 'الاستبدال خلال 14 يوماً بشرط وجود التيكت الأصلي.',
      showVariantSizeColor: true,
    },
    posLayoutMode: 'clothing',
    updatedAt: NOW_ISO,
  },
  {
    id: 'pharmacy',
    name: 'الصيدليات والمستلزمات الطبية',
    shortName: 'صيدلية ومستلزمات طبية',
    description: 'اسم تجاري وعلمي، بدائل بنفس المادة الفعالة، تشغيلات FEFO، سعر الجمهور المسجل، وسجل الأدوية المجدولة.',
    sectorIcon: 'pill',
    enabled: true,
    isBuiltIn: true,
    minPlanTier: 'monthly',
    terminology: {
      ...DEFAULT_TERMINOLOGY,
      item: 'دواء',
      items: 'الأدوية والمستحضرات',
      category: 'مجموعة علاجية',
      categories: 'المجموعات العلاجية',
      customer: 'مريض',
      customers: 'المرضى والعملاء',
      saleInvoice: 'روشتة / فاتورة',
      purchaseInvoice: 'أمر توريد مخزن',
      pos: 'شاشة الصرف السريع',
    },
    customFields: [
      { id: 'pf_trade', key: 'tradeName', label: 'الاسم التجاري', type: 'text', showInSearch: true, showInInvoice: true },
      { id: 'pf_active', key: 'activeIngredient', label: 'الاسم العلمي (المادة الفعالة)', type: 'text', showInSearch: true, showInReports: true },
      { id: 'pf_form', key: 'dosageForm', label: 'الشكل الدوائي والتركيز', type: 'select', options: ['أقراص', 'كبسولات', 'شراب', 'أمبول/حقن', 'كريم/مرهم', 'نقط', 'بخاخ', 'مستلزم طبي'], showInSearch: true },
      { id: 'pf_batch', key: 'batchNumber', label: 'رقم التشغيلة', type: 'text', showInInvoice: true, showInReports: true },
      { id: 'pf_expiry', key: 'expiryDate', label: 'تاريخ الصلاحية', type: 'date', showInInvoice: true, showInReports: true },
      { id: 'pf_mfr', key: 'manufacturer', label: 'الشركة المصنعة', type: 'text', showInSearch: true, showInReports: true },
      { id: 'pf_cap', key: 'retailCapPrice', label: 'سعر الجمهور المسجل', type: 'number', showInReports: true, showInInvoice: true },
      { id: 'pf_sched', key: 'isScheduledDrug', label: 'صنف مجدول / يحتاج روشتة', type: 'boolean', showInSearch: true, showInReports: true },
      { id: 'pf_temp', key: 'storageTemp', label: 'شرائح الحرارة / التخزين', type: 'select', options: ['درجة حرارة الغرفة (أقل من 25°)', 'ثلاجة (2° إلى 8°)', 'مكان جاف وبارد', 'مجمد'], showInReports: true },
    ],
    enabledModules: {
      ...ALL_MODULES_OFF,
      batchesExpiry: true,
      pharmacyAlternatives: true,
      scheduledDrugs: true,
      promotions: true,
      loyalty: true,
    },
    defaultCategories: ['مسكنات وخافض حرارة', 'مضادات حيوية', 'فيتامينات ومكملات', 'أمراض مزمنة', 'عناية بالبشرة والشعر', 'مستلزمات طبية'],
    invoicePreset: {
      id: 'inv_pharmacy',
      name: 'إيصال / روشتة صيدلية (التشغيلة والصلاحية)',
      paperSize: '80mm',
      headerText: 'إيصال صرف دواء — صيدلية',
      footerText: 'الأدوية الحساسة والثلاجة لا تُرد بعد الخروج من الصيدلية.',
      showBatchExpiry: true,
      showActiveIngredient: true,
      showRetailPriceCap: true,
    },
    posLayoutMode: 'pharmacy',
    legalNotice: PHARMACY_LEGAL_NOTICE,
    updatedAt: NOW_ISO,
  },
  {
    id: 'electronics',
    name: 'الإلكترونيات والموبايلات',
    shortName: 'إلكترونيات وموبايلات',
    description: 'تتبع الأرقام التسلسلية (IMEI / Serial)، فترات الضمان، الموديل واللون والسعة.',
    sectorIcon: 'smartphone',
    enabled: true,
    isBuiltIn: true,
    minPlanTier: 'yearly',
    terminology: {
      ...DEFAULT_TERMINOLOGY,
      item: 'جهاز / منتج',
      items: 'الأجهزة والمنتجات',
      category: 'فئة',
      categories: 'الفئات',
    },
    customFields: [
      { id: 'ef_serial', key: 'serialNumber', label: 'الرقم التسلسلي (IMEI/Serial)', type: 'text', showInSearch: true, showInInvoice: true },
      { id: 'ef_warranty', key: 'warrantyMonths', label: 'مدة الضمان (بالشهور)', type: 'number', showInInvoice: true, showInReports: true },
      { id: 'ef_model', key: 'model', label: 'الموديل', type: 'text', showInSearch: true, showInInvoice: true },
      { id: 'ef_color', key: 'color', label: 'اللون', type: 'text', showInSearch: true },
      { id: 'ef_capacity', key: 'capacity', label: 'السعة / التخزين', type: 'select', options: ['64GB', '128GB', '256GB', '512GB', '1TB', 'غير منطبق'], showInSearch: true, showInInvoice: true },
    ],
    enabledModules: {
      ...ALL_MODULES_OFF,
      serials: true,
      promotions: true,
      loyalty: true,
    },
    defaultCategories: ['هواتف ذكية', 'أجهزة لوحية', 'لابتوب وكمبيوتر', 'شواحن وكابلات', 'سماعات', 'إكسسوارات وحماية'],
    invoicePreset: {
      id: 'inv_electronics',
      name: 'فاتورة إلكترونيات بالضمان والـ IMEI',
      paperSize: 'a4',
      headerText: 'فاتورة بيع وضمان — إلكترونيات وموبايلات',
      footerText: 'الضمان سارٍ بموجب الفاتورة والرقم التسلسلي المسجل ضد عيوب الصناعة.',
      showSerialNumbers: true,
    },
    posLayoutMode: 'standard',
    updatedAt: NOW_ISO,
  },
  {
    id: 'automotive',
    name: 'قطع غيار السيارات والإكسسوارات',
    shortName: 'قطع غيار سيارات',
    description: 'بحث برقم القطعة الأصلي (OEM)، توافق الماركة والموديل وسنة الصنع، أصلي أم تجاري.',
    sectorIcon: 'car',
    enabled: true,
    isBuiltIn: true,
    minPlanTier: 'monthly',
    terminology: {
      ...DEFAULT_TERMINOLOGY,
      item: 'قطعة غيار',
      items: 'قطع الغيار',
      category: 'مجموعة السيارة',
      categories: 'مجموعات السيارات',
    },
    customFields: [
      { id: 'af_carbrand', key: 'carBrand', label: 'ماركة السيارة', type: 'text', showInSearch: true, showInReports: true },
      { id: 'af_carmodel', key: 'carModel', label: 'الموديل المتوافق', type: 'text', showInSearch: true },
      { id: 'af_years', key: 'compatibleYears', label: 'سنوات الصنع المتوافقة', type: 'text', showInSearch: true },
      { id: 'af_oem', key: 'oemPartNumber', label: 'رقم القطعة الأصلي (OEM)', type: 'text', showInSearch: true, showInInvoice: true },
      { id: 'af_grade', key: 'partGrade', label: 'الحالة / الدرجة', type: 'select', options: ['أصلي (OEM)', 'استيراد', 'تجاري درجة أولى', 'تجاري اقتصادي'], showInReports: true, showInInvoice: true },
    ],
    enabledModules: { ...ALL_MODULES_OFF, serials: true, promotions: true },
    defaultCategories: ['فلاتر وزيوت', 'فرامل وتعليق', 'كهرباء وإضاءة', 'محرك وتبريد', 'بودي وإكسسوارات', 'إطارات وبطاريات'],
    invoicePreset: {
      id: 'inv_automotive',
      name: 'فاتورة قطع غيار برقم القطعة',
      paperSize: 'a4',
      headerText: 'فاتورة بيع قطع غيار سيارات',
      footerText: 'القطع الكهربائية لا تُستبدل بعد التركيب.',
    },
    posLayoutMode: 'standard',
    updatedAt: NOW_ISO,
  },
  {
    id: 'stationery',
    name: 'الأدوات المكتبية والمطبوعات',
    shortName: 'أدوات مكتبية',
    description: 'إدارة المكتبات والقرطاسية والمطبوعات بوحدات متعددة (كرتونة/باكيت/قطعة).',
    sectorIcon: 'book',
    enabled: true,
    isBuiltIn: true,
    minPlanTier: 'trial',
    terminology: { ...DEFAULT_TERMINOLOGY, item: 'صنف مكتبي', items: 'الأصناف المكتبية' },
    customFields: [
      { id: 'st_brand', key: 'brand', label: 'الماركة', type: 'text', showInSearch: true },
      { id: 'st_size', key: 'size', label: 'المقاس (A4/A5...)', type: 'text', showInSearch: true },
      { id: 'st_color', key: 'color', label: 'اللون', type: 'text', showInSearch: true },
      { id: 'st_material', key: 'material', label: 'الخامة / الوزن', type: 'text' },
    ],
    enabledModules: { ...ALL_MODULES_OFF, promotions: true, loyalty: true },
    defaultCategories: ['أوراق ودفاتر', 'أقلام وأحبار', 'أدوات مدرسية', 'مستلزمات مكاتب', 'أدوات رسم وهندسة', 'مطبوعات وخدمات'],
    invoicePreset: {
      id: 'inv_stationery',
      name: 'فاتورة أدوات مكتبية',
      paperSize: '80mm',
      headerText: 'مكتبة وأدوات مكتبية',
      footerText: 'نسعد بخدمتكم دائماً.',
    },
    posLayoutMode: 'standard',
    updatedAt: NOW_ISO,
  },
  {
    id: 'furniture',
    name: 'الأثاث والمفروشات',
    shortName: 'أثاث ومفروشات',
    description: 'معارض الأثاث والمفروشات مع المقاسات والألوان والخامات ومتابعة التسليم والضمان.',
    sectorIcon: 'sofa',
    enabled: true,
    isBuiltIn: true,
    minPlanTier: 'monthly',
    terminology: { ...DEFAULT_TERMINOLOGY, item: 'قطعة أثاث', items: 'المعروضات والأثاث' },
    customFields: [
      { id: 'ff_dim', key: 'dimensions', label: 'الأبعاد والمقاس', type: 'text', showInInvoice: true },
      { id: 'ff_color', key: 'color', label: 'اللون / التشطيب', type: 'text', showInSearch: true, showInInvoice: true },
      { id: 'ff_material', key: 'material', label: 'نوع الخشب / الخامة', type: 'text', showInReports: true },
      { id: 'ff_warranty', key: 'warrantyMonths', label: 'مدة الضمان (شهر)', type: 'number', showInInvoice: true },
    ],
    enabledModules: { ...ALL_MODULES_OFF, variants: true, promotions: true },
    defaultCategories: ['غرف نوم', 'أنتريهات وصالونات', 'سفرة وطعام', 'مطابخ', 'مفروشات وستائر', 'أثاث مكتبي'],
    invoicePreset: {
      id: 'inv_furniture',
      name: 'فاتورة معرض أثاث ومفروشات (A4)',
      paperSize: 'a4',
      headerText: 'عقد وفاتورة بيع أثاث ومفروشات',
      footerText: 'موعد التسليم والتركيب طبقاً للاتفاق المدون بالملاحظات.',
      showVariantSizeColor: true,
    },
    posLayoutMode: 'clothing',
    updatedAt: NOW_ISO,
  },
  {
    id: 'cosmetics',
    name: 'مستحضرات التجميل والعطور',
    shortName: 'تجميل وعطور',
    description: 'تواريخ صلاحية FEFO، الماركة، الدرجة/اللون، وبرامج الولاء والعروض.',
    sectorIcon: 'sparkles',
    enabled: true,
    isBuiltIn: true,
    minPlanTier: 'monthly',
    terminology: { ...DEFAULT_TERMINOLOGY, item: 'منتج تجميل', items: 'مستحضرات التجميل والعطور', category: 'ماركة / خط' },
    customFields: [
      { id: 'cs_expiry', key: 'expiryDate', label: 'تاريخ الصلاحية', type: 'date', showInReports: true, showInInvoice: true },
      { id: 'cs_brand', key: 'brand', label: 'الماركة', type: 'text', showInSearch: true, showInReports: true },
      { id: 'cs_shade', key: 'shadeColor', label: 'الدرجة / اللون / الرائحة', type: 'text', showInSearch: true, showInInvoice: true },
      { id: 'cs_size', key: 'volumeSize', label: 'الحجم (مل / جم)', type: 'text', showInInvoice: true },
    ],
    enabledModules: { ...ALL_MODULES_OFF, batchesExpiry: true, variants: true, promotions: true, loyalty: true },
    defaultCategories: ['عطور', 'عناية بالبشرة', 'مكياج', 'عناية بالشعر', 'عناية شخصية', 'أطقم هدايا'],
    invoicePreset: {
      id: 'inv_cosmetics',
      name: 'إيصال تجميل وعطور',
      paperSize: '80mm',
      headerText: 'بوتيك العطور ومستحضرات التجميل',
      footerText: 'المنتجات المفتوحة لا تُرد ولا تُستبدل لأسباب صحية.',
      showBatchExpiry: true,
      showVariantSizeColor: true,
    },
    posLayoutMode: 'supermarket',
    updatedAt: NOW_ISO,
  },
  {
    id: 'general',
    name: 'نشاط تجاري عام',
    shortName: 'نشاط عام',
    description: 'ملف مرن يناسب أي نشاط تجاري جملة أو تجزئة مع قابلية تخصيص المصطلحات والحقول.',
    sectorIcon: 'store',
    enabled: true,
    isBuiltIn: true,
    minPlanTier: 'trial',
    terminology: { ...DEFAULT_TERMINOLOGY },
    customFields: [
      { id: 'gf_brand', key: 'brand', label: 'الماركة', type: 'text', showInSearch: true },
      { id: 'gf_note', key: 'spec', label: 'مواصفات إضافية', type: 'text' },
    ],
    enabledModules: { ...ALL_MODULES_OFF, promotions: true, loyalty: true },
    defaultCategories: ['تصنيف عام 1', 'تصنيف عام 2', 'عروض خاصة'],
    invoicePreset: {
      id: 'inv_general',
      name: 'فاتورة بيع عامة (A4)',
      paperSize: 'a4',
      headerText: 'فاتورة بيع',
      footerText: 'شكراً لتعاملكم معنا.',
    },
    posLayoutMode: 'standard',
    updatedAt: NOW_ISO,
  },
];

export function getBusinessProfileById(
  profiles: BusinessProfile[],
  profileId?: string
): BusinessProfile {
  const found = profiles.find((p) => p.id === profileId);
  if (found) return found;
  return (
    profiles.find((p) => p.id === 'building') ||
    BUILT_IN_BUSINESS_PROFILES[0]
  );
}

export function getEffectiveTerminology(
  profile: BusinessProfile,
  overrides?: Partial<BusinessTerminologyMap>
): BusinessTerminologyMap {
  return {
    ...DEFAULT_TERMINOLOGY,
    ...profile.terminology,
    ...(overrides || {}),
  };
}

export function getProfileTerm(
  profile: BusinessProfile,
  key: keyof BusinessTerminologyMap,
  overrides?: Partial<BusinessTerminologyMap>
): string {
  const dict = getEffectiveTerminology(profile, overrides);
  return dict[key] || DEFAULT_TERMINOLOGY[key];
}

export function switchTenantProfileNonDestructive(
  state: TenantAdaptiveState,
  nextProfileId: BusinessProfileId,
  nowIso = new Date().toISOString()
): TenantAdaptiveState {
  // Strictly non-destructive: keeps ALL custom field values, batches, variants,
  // serials, promotions, loyalty accounts, scheduled drug logs, and demo items intact.
  return {
    ...state,
    activeProfileId: nextProfileId,
    updatedAt: nowIso,
  };
}

export function exportBusinessProfileJson(profile: BusinessProfile): string {
  return JSON.stringify(
    {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      profile,
    },
    null,
    2
  );
}

export function importBusinessProfileJson(rawJson: string): {
  ok: boolean;
  profile?: BusinessProfile;
  error?: string;
} {
  try {
    const parsed = JSON.parse(rawJson) as { profile?: Partial<BusinessProfile> } | Partial<BusinessProfile>;
    const candidate = ('profile' in parsed && parsed.profile ? parsed.profile : parsed) as Partial<BusinessProfile>;
    const name = String(candidate.name || '').trim();
    const id = String(candidate.id || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '_');
    if (!name || !id) {
      return { ok: false, error: 'الملف لا يحتوي على معرف واسم نشاط صالحين.' };
    }
    const profile: BusinessProfile = {
      id,
      name: name.slice(0, 120),
      shortName: String(candidate.shortName || name).trim().slice(0, 50),
      description: String(candidate.description || '').trim().slice(0, 300),
      sectorIcon: String(candidate.sectorIcon || 'store'),
      enabled: candidate.enabled !== false,
      isBuiltIn: false,
      minPlanTier:
        candidate.minPlanTier === 'trial' ||
        candidate.minPlanTier === 'monthly' ||
        candidate.minPlanTier === 'yearly' ||
        candidate.minPlanTier === 'lifetime'
          ? candidate.minPlanTier
          : 'trial',
      terminology: {
        ...DEFAULT_TERMINOLOGY,
        ...(candidate.terminology || {}),
      },
      customFields: Array.isArray(candidate.customFields)
        ? candidate.customFields.slice(0, 30).map((f, i) => ({
            id: String(f.id || `cf_${i + 1}`),
            key: String(f.key || `field_${i + 1}`).replace(/[^a-zA-Z0-9_]/g, '_'),
            label: String(f.label || `حقل ${i + 1}`),
            type:
              f.type === 'number' ||
              f.type === 'select' ||
              f.type === 'date' ||
              f.type === 'boolean'
                ? f.type
                : 'text',
            options: Array.isArray(f.options) ? f.options.map(String) : undefined,
            required: Boolean(f.required),
            showInSearch: Boolean(f.showInSearch),
            showInReports: Boolean(f.showInReports),
            showInInvoice: Boolean(f.showInInvoice),
          }))
        : [],
      enabledModules: {
        ...ALL_MODULES_OFF,
        ...(candidate.enabledModules || {}),
      },
      defaultCategories: Array.isArray(candidate.defaultCategories)
        ? candidate.defaultCategories.map(String).filter(Boolean).slice(0, 30)
        : ['تصنيف عام'],
      invoicePreset: {
        id: String(candidate.invoicePreset?.id || `inv_${id}`),
        name: String(candidate.invoicePreset?.name || `فاتورة ${name}`),
        paperSize:
          candidate.invoicePreset?.paperSize === '58mm' ||
          candidate.invoicePreset?.paperSize === '80mm' ||
          candidate.invoicePreset?.paperSize === 'a5'
            ? candidate.invoicePreset.paperSize
            : 'a4',
        headerText: String(candidate.invoicePreset?.headerText || name),
        footerText: String(candidate.invoicePreset?.footerText || 'شكراً لتعاملكم معنا.'),
        showBatchExpiry: Boolean(candidate.invoicePreset?.showBatchExpiry),
        showVariantSizeColor: Boolean(candidate.invoicePreset?.showVariantSizeColor),
        showSerialNumbers: Boolean(candidate.invoicePreset?.showSerialNumbers),
        showActiveIngredient: Boolean(candidate.invoicePreset?.showActiveIngredient),
        showRetailPriceCap: Boolean(candidate.invoicePreset?.showRetailPriceCap),
        showWeighedQty: Boolean(candidate.invoicePreset?.showWeighedQty),
      },
      posLayoutMode:
        candidate.posLayoutMode === 'supermarket' ||
        candidate.posLayoutMode === 'clothing' ||
        candidate.posLayoutMode === 'pharmacy'
          ? candidate.posLayoutMode
          : 'standard',
      legalNotice: candidate.legalNotice ? String(candidate.legalNotice).slice(0, 500) : undefined,
      updatedAt: new Date().toISOString(),
    };
    return { ok: true, profile };
  } catch {
    return { ok: false, error: 'تعذر قراءة ملف JSON — تأكد من صحة تنسيق الملف.' };
  }
}

export function generateExcelColumnsForProfile(
  profile: BusinessProfile,
  extraCustomFields: CustomFieldDef[] = []
): string[] {
  const t = getEffectiveTerminology(profile);
  const base = [
    'الباركود',
    `اسم ${t.item}`,
    t.category,
    t.unit,
    'سعر الشراء',
    'سعر البيع',
    t.stock,
    'حد إعادة الطلب',
  ];
  const allFields = [...profile.customFields, ...extraCustomFields];
  const seen = new Set<string>();
  for (const f of allFields) {
    if (!seen.has(f.label)) {
      seen.add(f.label);
      base.push(f.label);
    }
  }
  return base;
}

function addDays(baseIso: string, days: number): string {
  const dt = new Date(`${baseIso.slice(0, 10)}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

/**
 * Generates at least 30 realistic Arabic demo items tailored to each Business Profile.
 * Loaded ONLY via explicit user action inside Demo mode and can be cleared cleanly.
 */
export function generateDemoDatasetForProfile(
  profileId: BusinessProfileId,
  baseDateIso = '2026-12-20'
): AdaptiveDemoItem[] {
  const items: AdaptiveDemoItem[] = [];
  const profile = getBusinessProfileById(BUILT_IN_BUSINESS_PROFILES, profileId);

  if (profileId === 'pharmacy') {
    const meds = [
      { name: 'بنادول إكسترا 500 مجم', active: 'Paracetamol + Caffeine', price: 42, cost: 31, cat: 'مسكنات وخافض حرارة', sched: false, expDays: 20 },
      { name: 'بارامول أقراص 500 مجم', active: 'Paracetamol', price: 24, cost: 17, cat: 'مسكنات وخافض حرارة', sched: false, expDays: 45 },
      { name: 'أبيمول إكسترا 500 مجم', active: 'Paracetamol + Caffeine', price: 32, cost: 23, cat: 'مسكنات وخافض حرارة', sched: false, expDays: 180 },
      { name: 'أوجمنتين 1 جم أقراص', active: 'Amoxicillin + Clavulanic Acid', price: 118, cost: 89, cat: 'مضادات حيوية', sched: false, expDays: 75 },
      { name: 'كيورام 1 جم أقراص', active: 'Amoxicillin + Clavulanic Acid', price: 96, cost: 71, cat: 'مضادات حيوية', sched: false, expDays: 240 },
      { name: 'هايبيوتك 1 جم أقراص', active: 'Amoxicillin + Clavulanic Acid', price: 88, cost: 65, cat: 'مضادات حيوية', sched: false, expDays: 12 },
      { name: 'كاتافلام 50 مجم أقراص', active: 'Diclofenac Potassium', price: 64, cost: 48, cat: 'مسكنات وخافض حرارة', sched: false, expDays: 300 },
      { name: 'أنتينال كبسولات', active: 'Nifuroxazide', price: 48, cost: 35, cat: 'أمراض مزمنة', sched: false, expDays: 150 },
      { name: 'ليريكا بديل — بريجابالين 75 مجم', active: 'Pregabalin', price: 145, cost: 108, cat: 'أمراض مزمنة', sched: true, expDays: 120 },
      { name: 'ترامادول بديل طبي (روشتة)', active: 'Controlled Analgesic', price: 95, cost: 70, cat: 'مسكنات وخافض حرارة', sched: true, expDays: 210 },
    ];
    for (let i = 0; i < 30; i += 1) {
      const m = meds[i % meds.length];
      const suffix = i >= meds.length ? ` (عبوة ${Math.floor(i / meds.length) + 1})` : '';
      const expDays = i % 7 === 0 ? -5 : m.expDays + i * 3;
      items.push({
        id: `demo_ph_${i + 1}`,
        barcode: `62230010${String(i + 1).padStart(4, '0')}`,
        name: `${m.name}${suffix}`,
        categoryName: m.cat,
        unit: i % 3 === 0 ? 'علبة' : 'شريط',
        purchasePrice: m.cost,
        sellPrice: m.price,
        stock: 15 + (i % 25),
        minStock: 8,
        activeIngredient: m.active,
        retailCapPrice: m.price,
        isScheduledDrug: m.sched,
        batchNumber: `PH-B${2026}-${String(i + 1).padStart(2, '0')}`,
        expiryDate: addDays(baseDateIso, expDays),
        customFields: {
          tradeName: `${m.name}${suffix}`,
          activeIngredient: m.active,
          dosageForm: i % 4 === 0 ? 'شراب' : 'أقراص',
          batchNumber: `PH-B2026-${String(i + 1).padStart(2, '0')}`,
          expiryDate: addDays(baseDateIso, expDays),
          manufacturer: i % 2 === 0 ? 'إيفا فارما' : 'آمون للأدوية',
          retailCapPrice: m.price,
          isScheduledDrug: m.sched,
          storageTemp: i % 5 === 0 ? 'ثلاجة (2° إلى 8°)' : 'درجة حرارة الغرفة (أقل من 25°)',
        },
        profileId: 'pharmacy',
      });
    }
    return items;
  }

  if (profileId === 'clothing') {
    const models = ['قميص أكسفورد كلاسيك', 'تيشيرت بيكيه قطن', 'بنطلون جينز سليم', 'جاكيت جلد شتوي', 'حذاء رياضي جري', 'فستان كتان صيفي'];
    for (let i = 0; i < 30; i += 1) {
      const m = models[i % models.length];
      const cost = 180 + (i % 6) * 65;
      const sell = cost + 140 + (i % 4) * 35;
      items.push({
        id: `demo_cl_${i + 1}`,
        barcode: `62240020${String(i + 1).padStart(4, '0')}`,
        name: `${m} موديل ${101 + i}`,
        categoryName: profile.defaultCategories[i % profile.defaultCategories.length],
        unit: 'قطعة',
        purchasePrice: cost,
        sellPrice: sell,
        stock: 24,
        minStock: 6,
        variants: [
          { size: 'M', color: 'أسود', stock: 8, barcode: `62240020${String(i + 1).padStart(4, '0')}M1` },
          { size: 'L', color: 'كحلي', stock: 8, barcode: `62240020${String(i + 1).padStart(4, '0')}L2` },
          { size: 'XL', color: 'رمادي', stock: 8, barcode: `62240020${String(i + 1).padStart(4, '0')}X3` },
        ],
        customFields: {
          size: ['M', 'L', 'XL'][i % 3],
          color: ['أسود', 'كحلي', 'أبيض', 'رمادي'][i % 4],
          season: i % 2 === 0 ? 'صيفي' : 'شتوي',
          brand: ['LC', 'Town Team', 'DeFacto', 'مصري فاخر'][i % 4],
          material: i % 3 === 0 ? 'قطن 100%' : 'جبردين مخلوط',
        },
        profileId: 'clothing',
      });
    }
    return items;
  }

  if (profileId === 'supermarket') {
    const names = ['حليب كامل الدسم 1 لتر', 'أرز مصري فاخر 1 كجم', 'زيت ذرة نقي 1 لتر', 'سكر أبيض 1 كجم', 'جبن أبيض فيتا 500 جم', 'مكرونة قلم 400 جم', 'تفاح أحمر (موزون)', 'جبن رومي قديم (موزون)', 'شاي أسود ناعم 250 جم', 'عصير برتقال طبيعي 1 لتر'];
    for (let i = 0; i < 30; i += 1) {
      const n = names[i % names.length];
      const weighed = n.includes('موزون');
      const cost = 22 + (i % 8) * 14;
      const sell = Math.round(cost * 1.25);
      items.push({
        id: `demo_sm_${i + 1}`,
        barcode: weighed ? `20${String(100 + i).padStart(5, '0')}01000` : `62210010${String(i + 1).padStart(4, '0')}`,
        name: `${n}${i >= names.length ? ` #${i + 1}` : ''}`,
        categoryName: profile.defaultCategories[i % profile.defaultCategories.length],
        unit: weighed ? 'كجم' : 'عبوة',
        purchasePrice: cost,
        sellPrice: sell,
        stock: 30 + (i % 40),
        minStock: 10,
        isWeighed: weighed,
        batchNumber: `SM-B${String(i + 1).padStart(3, '0')}`,
        expiryDate: addDays(baseDateIso, 15 + i * 7),
        customFields: {
          expiryDate: addDays(baseDateIso, 15 + i * 7),
          extraBarcodes: `62299${String(i + 1).padStart(4, '0')}`,
          isWeighed: weighed,
          brand: ['جهينة', 'المراعي', 'الضحى', 'عافية', 'ليبتون'][i % 5],
          defaultSupplier: 'شركة التوزيع المتحدة',
        },
        profileId: 'supermarket',
      });
    }
    return items;
  }

  // Generic realistic 30-item generator for electronics, automotive, stationery, furniture, cosmetics, building, general
  const prefixes: Record<string, string[]> = {
    electronics: ['هاتف ذكي', 'سماعة بلوتوث', 'شاحن سريع 65W', 'شاشة حماية', 'باور بانك 20000', 'راوتر واي فاي'],
    automotive: ['فلتر زيت أصلي', 'تيل فرامل أمامي', 'شمعة إشعال', 'مساعدة خلفي', 'سير مجموعة', 'مصباح LED سيارة'],
    stationery: ['دفتر سلك A4', 'قلم حبر جاف', 'رزمة ورق 80 جم', 'حافظة ملفات', 'طقم ألوان مائية', 'آلة حاسبة علمية'],
    furniture: ['دولاب ملابس 3 ضلفة', 'سرير 160×200', 'طاولة سفرة 6 كراسي', 'كنبة سرير قماش', 'مكتب دراسة خشب', 'كومودينو مودرن'],
    cosmetics: ['عطر أو دو برفيوم 100 مل', 'سيروم فيتامين سي', 'كريم مرطب يومي', 'ماسكارا مقاومة للماء', 'شامبو خالي سلفات', 'ملمع شفاه'],
    building: ['ماسورة PVC 4 بوصة', 'لفة سلك 3 مم', 'جالون بلاستيك مط', 'شنيور كهربائي 800W', 'مفصلات باب استانلس', 'متر قياس 5 م'],
    general: ['صنف تجاري قياسي', 'عبوة اقتصادية', 'عرض خاص متميز', 'منتج موسمي', 'طقم كامل', 'قطعة أصلية'],
  };
  const list = prefixes[profileId] || prefixes.general;
  for (let i = 0; i < 30; i += 1) {
    const base = list[i % list.length];
    const cost = profileId === 'electronics' || profileId === 'furniture' ? 1200 + i * 180 : 40 + i * 12;
    const sell = Math.round(cost * 1.28);
    const cf: Record<string, string | number | boolean> = {};
    for (const f of profile.customFields) {
      if (f.type === 'number') cf[f.key] = 12;
      else if (f.type === 'boolean') cf[f.key] = i % 3 === 0;
      else if (f.type === 'date') cf[f.key] = addDays(baseDateIso, 90 + i * 10);
      else if (f.type === 'select' && f.options?.length) cf[f.key] = f.options[i % f.options.length];
      else cf[f.key] = profileId === 'electronics' && f.key === 'serialNumber'
        ? `35678901234${String(1000 + i)}`
        : `${f.label} ${i + 1}`;
    }
    items.push({
      id: `demo_${profileId}_${i + 1}`,
      barcode: `62250050${String(i + 1).padStart(4, '0')}`,
      name: `${base} - إصدار ${i + 1}`,
      categoryName: profile.defaultCategories[i % profile.defaultCategories.length],
      unit: profileId === 'furniture' ? 'طقم' : 'قطعة',
      purchasePrice: cost,
      sellPrice: sell,
      stock: 10 + (i % 20),
      minStock: 4,
      serialSample: profileId === 'electronics' ? `35678901234${String(1000 + i)}` : undefined,
      expiryDate: profileId === 'cosmetics' ? addDays(baseDateIso, 60 + i * 12) : undefined,
      batchNumber: profileId === 'cosmetics' ? `CS-B${String(i + 1).padStart(3, '0')}` : undefined,
      customFields: cf,
      profileId,
    });
  }
  return items;
}

export function createEmptyTenantAdaptiveState(
  storeId: string,
  profileId: BusinessProfileId = 'building'
): TenantAdaptiveState {
  return {
    storeId,
    activeProfileId: profileId,
    productCustomFieldValues: {},
    batches: [],
    disposals: [],
    variants: [],
    serials: [],
    promotions: [],
    loyaltyAccounts: [],
    loyaltyEnabled: false,
    loyaltyPointsPerCurrency: 0.1, // 1 point per 10 EGP
    loyaltyPointValue: 1, // 1 EGP per point
    scheduledDrugLogs: [],
    demoItems: [],
    updatedAt: new Date().toISOString(),
  };
}
