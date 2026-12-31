import {
  Activity,
  Archive,
  ArrowDownLeft,
  ArrowLeftRight,
  Banknote,
  BarChart3,
  BookOpen,
  Briefcase,
  Building2,
  CalendarClock,
  CalendarRange,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Compass,
  CreditCard,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  Gauge,
  Globe,
  HelpCircle,
  History,
  LayoutDashboard,
  Package,
  PackagePlus,
  Paintbrush,
  Percent,
  Receipt,
  RotateCcw,
  Settings,
  Shield,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Store,
  Tags,
  Target,
  TrendingUp,
  Truck,
  Users,
  Vault,
  Wrench,
} from 'lucide-react';
import { CloudUser, NavTab, PagePermission, UserRole } from '../types/store';

export interface SidebarNavItem {
  id: NavTab;
  label: string;
  description: string;
  icon: typeof LayoutDashboard;
}

export interface SidebarNavGroup {
  groupTitle: string;
  items: SidebarNavItem[];
}

export type HomeSectionAccent =
  | 'blue'
  | 'amber'
  | 'emerald'
  | 'sky'
  | 'indigo'
  | 'violet'
  | 'slate';

export interface HomeCardAction {
  subTab?: 'customers' | 'suppliers';
  openNewProduct?: boolean;
  settingsSection?: 'general' | 'backup' | 'appearance';
}

export interface HomeCardConfig {
  key: string;
  tab: NavTab;
  label: string;
  description: string;
  icon: typeof LayoutDashboard;
  featured?: boolean;
  requiredAction?: keyof PagePermission;
  extraRequiredTab?: NavTab;
  action?: HomeCardAction;
}

export interface HomeSectionConfig {
  id: string;
  groupTitle: string;
  accent: HomeSectionAccent;
  items: HomeCardConfig[];
}

export const ROLE_DISPLAY_NAMES: Record<UserRole, string> = {
  admin: 'مدير عام',
  accountant: 'محاسب',
  cashier: 'كاشير',
  warehouse: 'أمين مخزن',
};

export const DEV_PREVIEW_USER: CloudUser = {
  uid: 'dev-preview-admin',
  email: 'admin@almakhzan.local',
  fullName: 'أحمد علي',
  role: 'admin',
  active: true,
  lastLoginAt: '2026-01-01T08:00:00.000Z',
};

export const NAV_GROUPS: SidebarNavGroup[] = [
  {
    groupTitle: 'المبيعات',
    items: [
      {
        id: 'dashboard',
        label: 'لوحة التحكم',
        description: 'ملخص الأداء والرسوم البيانية والتنبيهات',
        icon: LayoutDashboard,
      },
      {
        id: 'executiveDashboard',
        label: 'الداشبورد التنفيذي',
        description: 'شاشة المالك المختصرة للربح والسيولة والديون',
        icon: Compass,
      },
      {
        id: 'pos',
        label: 'نقطة البيع (POS)',
        description: 'إصدار الفواتير السريعة والباركود',
        icon: ShoppingCart,
      },
      {
        id: 'invoices',
        label: 'الفواتير والمصروفات',
        description: 'سجل فواتير البيع والتحصيل والمصروفات',
        icon: FileText,
      },
      {
        id: 'onlineOrders',
        label: 'الطلبات الواردة',
        description: 'طلبات الكتالوج الأونلاين وتحويلها لفواتير بيع',
        icon: Globe,
      },
      {
        id: 'deliveries',
        label: 'التوصيل والشحن',
        description: 'أوامر التوصيل ومتابعة السائقين وتوقيع الاستلام',
        icon: Truck,
      },
      {
        id: 'warranties',
        label: 'الضمان والصيانة',
        description: 'شهادات الضمان وطلبات الاستبدال من المورد',
        icon: Wrench,
      },
      {
        id: 'salesReturns',
        label: 'مرتجع البيع',
        description: 'استرجاع الأصناف وتعديل الأرباح والضرائب',
        icon: RotateCcw,
      },
      {
        id: 'quotations',
        label: 'عروض الأسعار',
        description: 'إعداد العروض وتحويلها لفواتير بيع بضغطة',
        icon: FileSpreadsheet,
      },
      {
        id: 'cashierShifts',
        label: 'وردية الكاشير',
        description: 'فتح وإغلاق الدرج ومطابقة النقدية (Z)',
        icon: Clock,
      },
      {
        id: 'dailyMovements',
        label: 'الحركات اليومية',
        description: 'تقرير مجمّع لحركة اليوم الكاملة',
        icon: FileSpreadsheet,
      },
    ],
  },
  {
    groupTitle: 'المشتريات',
    items: [
      {
        id: 'purchases',
        label: 'فواتير الشراء',
        description: 'إضافة بضاعة وتوريدات الموردين',
        icon: ShoppingBag,
      },
      {
        id: 'purchaseOrders',
        label: 'أوامر الشراء',
        description: 'توليد تلقائي للنواقص وتحويلها لفاتورة شراء',
        icon: ClipboardList,
      },
      {
        id: 'purchaseReturns',
        label: 'مرتجع الشراء',
        description: 'إرجاع البضاعة وتعديل حساب المورد',
        icon: RotateCcw,
      },
    ],
  },
  {
    groupTitle: 'المخزون',
    items: [
      {
        id: 'inventory',
        label: 'إدارة المخزون',
        description: 'الأصناف والوحدات المتعددة والتصنيفات الفرعية',
        icon: Package,
      },
      {
        id: 'priceLists',
        label: 'قوائم الأسعار',
        description: 'تحديث الأسعار الجماعي وأسعار العملاء الخاصة',
        icon: Tags,
      },
      {
        id: 'warehouses',
        label: 'التحويلات والمخازن',
        description: 'إدارة الفروع ونقل الكميات بين المخازن',
        icon: ArrowLeftRight,
      },
      {
        id: 'stocktake',
        label: 'الجرد',
        description: 'العدّ الفعلي ومقارنة الرصيد الدفتري',
        icon: ClipboardCheck,
      },
      {
        id: 'stockAdjustments',
        label: 'التسويات الجردية',
        description: 'اعتماد الفروقات وتعديل الأرصدة',
        icon: SlidersHorizontal,
      },
    ],
  },
  {
    groupTitle: 'المالية',
    items: [
      {
        id: 'treasury',
        label: 'الخزينة',
        description: 'الرصيد النقدي والإغلاق اليومي',
        icon: Vault,
      },
      {
        id: 'receipts',
        label: 'القبض (التحصيل)',
        description: 'تحصيل الآجل وتوزيعه على الأقدم',
        icon: Receipt,
      },
      {
        id: 'disbursements',
        label: 'الصرف (الرواتب والمستحقات)',
        description: 'صرف الرواتب والحضور والعمولات وسداد الموردين',
        icon: Banknote,
      },
      {
        id: 'chequesInstallments',
        label: 'الشيكات والأقساط',
        description: 'متابعة الشيكات الواردة/الصادرة وجداول الأقساط',
        icon: CreditCard,
      },
      {
        id: 'debtAging',
        label: 'أعمار الديون',
        description: 'تحليل الديون المستحقة (0-30 / 31-60 / 61-90 / +90)',
        icon: CalendarClock,
      },
      {
        id: 'customers',
        label: 'العملاء والموردين',
        description: 'الحسابات والمديونيات وكشوف الحساب',
        icon: Users,
      },
      {
        id: 'projects',
        label: 'مشاريع العملاء',
        description: 'مواقع المقاولين والمسحوب والمدفوع وكشف كل مشروع',
        icon: FolderKanban,
      },
      {
        id: 'taxes',
        label: 'الضرائب',
        description: 'ضريبة القيمة المضافة والتسويات الضريبية',
        icon: Percent,
      },
    ],
  },
  {
    groupTitle: 'الشركاء',
    items: [
      {
        id: 'partners',
        label: 'الشركاء وسعر السهم',
        description: 'تقييم الشركة والأسهم وتوزيع الأرباح',
        icon: Briefcase,
      },
      {
        id: 'partnerReport',
        label: 'التقرير الدوري للشركاء',
        description: 'كشف شهري للحصة وسعر السهم قابل للطباعة وواتساب',
        icon: FileSpreadsheet,
      },
      {
        id: 'partnerWithdrawals',
        label: 'مسحوبات الشركاء والمالك',
        description: 'سحب من الأرباح أو رأس المال وتأثيره على الأسهم',
        icon: ArrowDownLeft,
      },
    ],
  },
  {
    groupTitle: 'التقارير',
    items: [
      {
        id: 'profitLoss',
        label: 'الأرباح والخسائر',
        description: 'صافي الربح وتكلفة البضاعة والمصروفات',
        icon: TrendingUp,
      },
      {
        id: 'budgetPlanning',
        label: 'الميزانية والتخطيط',
        description: 'أهداف الأقسام وسقف المصروفات وتنبيه التجاوز',
        icon: Target,
      },
      {
        id: 'profitabilityDeep',
        label: 'تحليل الربحية العميق',
        description: 'ربحية العملاء والموردين والمشاريع ونقطة التعادل',
        icon: Gauge,
      },
      {
        id: 'cashFlowForecast',
        label: 'توقعات التدفق النقدي',
        description: 'توقع السيولة للـ 8 أسابيع القادمة وتنبيه الحد الأدنى',
        icon: CalendarRange,
      },
      {
        id: 'salesAnalytics',
        label: 'تحليل المبيعات',
        description: 'الأصناف والأقسام الأكثر ربحية ومبيعاً',
        icon: Activity,
      },
      {
        id: 'reports',
        label: 'المبيعات والتقارير',
        description: 'التقارير الإجمالية وحركة الفترات',
        icon: BarChart3,
      },
      {
        id: 'journalLedger',
        label: 'القيود وميزان المراجعة',
        description: 'القيود المزدوجة (مدين/دائن) وميزان المراجعة',
        icon: BookOpen,
      },
      {
        id: 'auditLog',
        label: 'سجل العمليات',
        description: 'مراقبة وتوثيق حركات المستخدمين',
        icon: History,
      },
    ],
  },
  {
    groupTitle: 'الإعدادات',
    items: [
      {
        id: 'adaptiveHub',
        label: 'مركز النشاط المتكيف',
        description: 'التشغيلات، المقاسات، السيريال، الميزان، الصيدلية، والعروض',
        icon: Briefcase,
      },
      {
        id: 'branches',
        label: 'الفروع المتعددة',
        description: 'إدارة الفروع وربطها بالمخازن والخزينة والمستخدمين',
        icon: Building2,
      },
      {
        id: 'dataIntegrity',
        label: 'فحص سلامة البيانات',
        description: 'مطابقة الأرصدة وميزان المراجعة واختبار الأداء',
        icon: ShieldCheck,
      },
      {
        id: 'invoiceDesigner',
        label: 'مصمم الفاتورة',
        description: 'تخصيص القوالب والخطوط ومقاس الطباعة',
        icon: Paintbrush,
      },
      {
        id: 'users',
        label: 'المستخدمون والصلاحيات',
        description: 'الحسابات والأدوار وصلاحيات الشاشات',
        icon: Shield,
      },
      {
        id: 'settings',
        label: 'الإعدادات',
        description: 'بيانات المتجر والوضع الداكن والنسخ الاحتياطي',
        icon: Settings,
      },
      {
        id: 'userGuide',
        label: 'دليل الاستخدام',
        description: 'شرح الشاشات وقائمة المراجعة البشرية',
        icon: HelpCircle,
      },
      {
        id: 'whatsNew',
        label: 'ما الجديد',
        description: 'سجل التحديثات والمراحل من 1 إلى 10',
        icon: Sparkles,
      },
    ],
  },
];

export const HOME_SECTIONS: HomeSectionConfig[] = [
  {
    id: 'sales',
    groupTitle: 'المبيعات',
    accent: 'blue',
    items: [
      {
        key: 'pos',
        tab: 'pos',
        label: 'نقطة البيع',
        description: 'إصدار الفواتير السريعة، الباركود، والدفع المتعدد',
        icon: ShoppingCart,
        featured: true,
      },
      {
        key: 'salesReturns',
        tab: 'salesReturns',
        label: 'مرتجع بيع',
        description: 'استرجاع الأصناف وتعديل الأرباح والضرائب',
        icon: RotateCcw,
      },
      {
        key: 'quotations',
        tab: 'quotations',
        label: 'عروض الأسعار',
        description: 'إعداد العروض وتحويلها لفواتير بيع بضغطة',
        icon: FileSpreadsheet,
      },
      {
        key: 'onlineOrders',
        tab: 'onlineOrders',
        label: 'الطلبات الواردة',
        description: 'طلبات الكتالوج الأونلاين وتحويلها لفواتير',
        icon: Globe,
      },
      {
        key: 'deliveries',
        tab: 'deliveries',
        label: 'التوصيل',
        description: 'أوامر التوصيل ومتابعة السائقين والاستلام',
        icon: Truck,
      },
      {
        key: 'invoices',
        tab: 'invoices',
        label: 'الفواتير والمصروفات',
        description: 'سجل فواتير البيع والتحصيل والمصروفات',
        icon: FileText,
      },
      {
        key: 'cashierShifts',
        tab: 'cashierShifts',
        label: 'وردية الكاشير',
        description: 'فتح وإغلاق الدرج ومطابقة النقدية (Z)',
        icon: Clock,
      },
    ],
  },
  {
    id: 'purchases',
    groupTitle: 'المشتريات',
    accent: 'amber',
    items: [
      {
        key: 'purchases',
        tab: 'purchases',
        label: 'فاتورة شراء',
        description: 'إضافة بضاعة وتوريدات الموردين وتحديث التكلفة',
        icon: ShoppingBag,
      },
      {
        key: 'purchaseReturns',
        tab: 'purchaseReturns',
        label: 'مرتجع شراء',
        description: 'إرجاع البضاعة وتعديل حساب المورد',
        icon: RotateCcw,
      },
      {
        key: 'purchaseOrders',
        tab: 'purchaseOrders',
        label: 'أوامر الشراء',
        description: 'توليد تلقائي للنواقص وتحويلها لفاتورة شراء',
        icon: ClipboardList,
      },
      {
        key: 'suppliers',
        tab: 'customers',
        extraRequiredTab: 'purchases',
        label: 'الموردون',
        description: 'حسابات الموردين وأرصدة المشتريات وكشوفهم',
        icon: Store,
        action: { subTab: 'suppliers' },
      },
    ],
  },
  {
    id: 'inventory',
    groupTitle: 'المخزون',
    accent: 'emerald',
    items: [
      {
        key: 'inventory',
        tab: 'inventory',
        label: 'الأصناف',
        description: 'إدارة الأصناف والوحدات المتعددة والباركود',
        icon: Package,
      },
      {
        key: 'newProduct',
        tab: 'inventory',
        requiredAction: 'create',
        label: 'الأصناف الجديدة',
        description: 'تسجيل صنف جديد بوحداته وأسعاره فوراً',
        icon: PackagePlus,
        action: { openNewProduct: true },
      },
      {
        key: 'stocktake',
        tab: 'stocktake',
        label: 'الجرد',
        description: 'العدّ الفعلي ومقارنة الرصيد الدفتري',
        icon: ClipboardCheck,
      },
      {
        key: 'stockAdjustments',
        tab: 'stockAdjustments',
        label: 'التسويات الجردية',
        description: 'اعتماد الفروقات وتعديل الأرصدة',
        icon: SlidersHorizontal,
      },
      {
        key: 'warehouses',
        tab: 'warehouses',
        label: 'التحويلات بين المخازن',
        description: 'إدارة الفروع ونقل الكميات بين المخازن',
        icon: ArrowLeftRight,
      },
      {
        key: 'warranties',
        tab: 'warranties',
        label: 'الضمان',
        description: 'شهادات الضمان وطلبات الصيانة والاستبدال',
        icon: Wrench,
      },
      {
        key: 'priceLists',
        tab: 'priceLists',
        label: 'قوائم الأسعار',
        description: 'تحديث الأسعار الجماعي وأسعار العملاء الخاصة',
        icon: Tags,
      },
    ],
  },
  {
    id: 'customersFinance',
    groupTitle: 'العملاء والمالية',
    accent: 'sky',
    items: [
      {
        key: 'customers',
        tab: 'customers',
        label: 'العملاء',
        description: 'الحسابات والمديونيات وكشوف حساب العملاء',
        icon: Users,
        action: { subTab: 'customers' },
      },
      {
        key: 'receipts',
        tab: 'receipts',
        label: 'القبض',
        description: 'تحصيل الآجل وتوزيعه على الفواتير الأقدم',
        icon: Receipt,
      },
      {
        key: 'disbursements',
        tab: 'disbursements',
        label: 'الصرف والرواتب',
        description: 'صرف الرواتب والحضور والعمولات وسداد الموردين',
        icon: Banknote,
      },
      {
        key: 'treasury',
        tab: 'treasury',
        label: 'الخزينة',
        description: 'الرصيد النقدي والإغلاق اليومي والقيود النقدية',
        icon: Vault,
      },
      {
        key: 'chequesInstallments',
        tab: 'chequesInstallments',
        label: 'الشيكات والأقساط',
        description: 'متابعة الشيكات الواردة والصادرة وجداول الأقساط',
        icon: CreditCard,
      },
      {
        key: 'debtAging',
        tab: 'debtAging',
        label: 'أعمار الديون',
        description: 'تحليل الديون المستحقة وتواريخ السداد',
        icon: CalendarClock,
      },
      {
        key: 'projects',
        tab: 'projects',
        label: 'مشاريع العملاء',
        description: 'مواقع المقاولين والمسحوب والمدفوع وكشف كل مشروع',
        icon: FolderKanban,
      },
    ],
  },
  {
    id: 'partnersProfit',
    groupTitle: 'الشركاء والأرباح',
    accent: 'indigo',
    items: [
      {
        key: 'profitLoss',
        tab: 'profitLoss',
        label: 'الأرباح والخسائر',
        description: 'صافي الربح وتكلفة البضاعة والمصروفات',
        icon: TrendingUp,
      },
      {
        key: 'partners',
        tab: 'partners',
        label: 'الشركاء وسعر السهم',
        description: 'تقييم الشركة والأسهم وتوزيع الأرباح',
        icon: Briefcase,
      },
      {
        key: 'partnerWithdrawals',
        tab: 'partnerWithdrawals',
        label: 'مسحوبات الشركاء',
        description: 'سحب من الأرباح أو رأس المال وتأثيره على الأسهم',
        icon: ArrowDownLeft,
      },
      {
        key: 'partnerReport',
        tab: 'partnerReport',
        label: 'التقرير الدوري للشركاء',
        description: 'كشف شهري للحصة وسعر السهم قابل للطباعة وواتساب',
        icon: FileSpreadsheet,
      },
    ],
  },
  {
    id: 'reports',
    groupTitle: 'التقارير',
    accent: 'violet',
    items: [
      {
        key: 'salesAnalytics',
        tab: 'salesAnalytics',
        label: 'تحليل المبيعات',
        description: 'الأصناف والأقسام الأكثر ربحية ومبيعاً',
        icon: Activity,
      },
      {
        key: 'dailyMovements',
        tab: 'dailyMovements',
        label: 'الحركات اليومية',
        description: 'تقرير مجمّع لحركة اليوم الكاملة',
        icon: FileSpreadsheet,
      },
      {
        key: 'taxes',
        tab: 'taxes',
        label: 'الضرائب',
        description: 'ضريبة القيمة المضافة والتسويات الضريبية',
        icon: Percent,
      },
      {
        key: 'journalLedger',
        tab: 'journalLedger',
        label: 'التقارير المحاسبية',
        description: 'القيود المزدوجة (مدين/دائن) وميزان المراجعة',
        icon: BookOpen,
      },
      {
        key: 'executiveDashboard',
        tab: 'executiveDashboard',
        label: 'الداشبورد التنفيذي',
        description: 'شاشة المالك المختصرة للربح والسيولة والديون',
        icon: Compass,
      },
      {
        key: 'reports',
        tab: 'reports',
        label: 'التحليلات',
        description: 'التقارير الإجمالية وحركة الفترات التفصيلية',
        icon: BarChart3,
      },
      {
        key: 'dashboard',
        tab: 'dashboard',
        label: 'لوحة التحكم',
        description: 'ملخص الأداء والرسوم البيانية والتنبيهات',
        icon: LayoutDashboard,
      },
      {
        key: 'profitabilityDeep',
        tab: 'profitabilityDeep',
        label: 'تحليل الربحية العميق',
        description: 'ربحية العملاء والموردين والمشاريع ونقطة التعادل',
        icon: Gauge,
      },
      {
        key: 'budgetPlanning',
        tab: 'budgetPlanning',
        label: 'الميزانية والتخطيط',
        description: 'أهداف الأقسام وسقف المصروفات وتنبيه التجاوز',
        icon: Target,
      },
      {
        key: 'cashFlowForecast',
        tab: 'cashFlowForecast',
        label: 'توقعات التدفق النقدي',
        description: 'توقع السيولة للـ 8 أسابيع القادمة وتنبيه الحد الأدنى',
        icon: CalendarRange,
      },
    ],
  },
  {
    id: 'system',
    groupTitle: 'النظام',
    accent: 'slate',
    items: [
      {
        key: 'adaptiveHub',
        tab: 'adaptiveHub',
        label: 'مركز النشاط المتكيف',
        description: 'تكييف النظام للنشاط: تشغيلات، مقاسات، IMEI، ميزان، وعروض',
        icon: Briefcase,
      },
      {
        key: 'settings',
        tab: 'settings',
        label: 'الإعدادات',
        description: 'بيانات المتجر والوضع الداكن وتخصيص النظام',
        icon: Settings,
        action: { settingsSection: 'general' },
      },
      {
        key: 'invoiceDesigner',
        tab: 'invoiceDesigner',
        label: 'مصمم الفاتورة',
        description: 'تخصيص القوالب والخطوط ومقاس الطباعة',
        icon: Paintbrush,
      },
      {
        key: 'users',
        tab: 'users',
        label: 'المستخدمون والصلاحيات',
        description: 'الحسابات والأدوار وصلاحيات الشاشات',
        icon: Shield,
      },
      {
        key: 'backup',
        tab: 'settings',
        label: 'النسخ الاحتياطي',
        description: 'حفظ واستعادة النسخ الاحتياطية اليومية وملفات JSON',
        icon: Archive,
        action: { settingsSection: 'backup' },
      },
      {
        key: 'auditLog',
        tab: 'auditLog',
        label: 'سجل العمليات',
        description: 'مراقبة وتوثيق حركات المستخدمين',
        icon: History,
      },
      {
        key: 'userGuide',
        tab: 'userGuide',
        label: 'دليل الاستخدام',
        description: 'شرح الشاشات وقائمة المراجعة البشرية',
        icon: HelpCircle,
      },
      {
        key: 'branches',
        tab: 'branches',
        label: 'الفروع المتعددة',
        description: 'إدارة الفروع وربطها بالمخازن والخزينة',
        icon: Building2,
      },
      {
        key: 'dataIntegrity',
        tab: 'dataIntegrity',
        label: 'فحص سلامة البيانات',
        description: 'مطابقة الأرصدة وميزان المراجعة واختبار الأداء',
        icon: ShieldCheck,
      },
      {
        key: 'whatsNew',
        tab: 'whatsNew',
        label: 'ما الجديد',
        description: 'سجل التحديثات والمراحل وتطوير النظام',
        icon: Sparkles,
      },
    ],
  },
];

export function filterVisibleHomeSections(
  sections: HomeSectionConfig[],
  canAccess: (tab: NavTab, action?: keyof PagePermission) => boolean
): HomeSectionConfig[] {
  return sections
    .map((sec) => ({
      ...sec,
      items: sec.items.filter((item) => {
        const primaryOk = canAccess(item.tab, item.requiredAction || 'view');
        const extraOk = item.extraRequiredTab
          ? canAccess(item.extraRequiredTab, 'view')
          : true;
        return primaryOk && extraOk;
      }),
    }))
    .filter((sec) => sec.items.length > 0);
}

export function getHomeCardMeta(tab: NavTab): {
  sectionTitle: string;
  pageTitle: string;
} {
  for (const sec of HOME_SECTIONS) {
    const match = sec.items.find((item) => item.tab === tab && !item.action?.subTab && !item.action?.openNewProduct && item.action?.settingsSection !== 'backup')
      || sec.items.find((item) => item.tab === tab);
    if (match) {
      return { sectionTitle: sec.groupTitle, pageTitle: match.label };
    }
  }
  for (const grp of NAV_GROUPS) {
    const match = grp.items.find((item) => item.id === tab);
    if (match) {
      return { sectionTitle: grp.groupTitle, pageTitle: match.label };
    }
  }
  return { sectionTitle: '', pageTitle: tab };
}
