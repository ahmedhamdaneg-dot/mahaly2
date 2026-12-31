import { LicensePlan } from './platform';

export type ClientTier =
  | 'vip'
  | 'premium'
  | 'regular'
  | 'trial'
  | 'delinquent'
  | 'at_risk';

export type Client360TabId =
  | 'overview'
  | 'subscription'
  | 'billing'
  | 'users'
  | 'usage'
  | 'permissions'
  | 'perks'
  | 'devices'
  | 'audit'
  | 'notes_tasks';

export type PaymentMethod =
  | 'vodafone_cash'
  | 'instapay'
  | 'bank_transfer'
  | 'cash';

export interface ClientPaymentRecord {
  id: string;
  date: string; // YYYY-MM-DD
  amount: number;
  method: PaymentMethod;
  referenceNumber: string;
  note: string;
  receiptImageUrl?: string; // Resized compressed data URL (<= 80KB)
  createdAt: string;
  createdBy: string;
  updatedAt?: string;
}

export interface ClientRenewalEntry {
  id: string;
  date: string; // YYYY-MM-DD
  durationDays: number;
  amount: number;
  activationCodePreview?: string;
  note?: string;
  plan?: LicensePlan;
}

export interface ClientDiscountConfig {
  type: 'percent' | 'fixed';
  value: number;
  expiresAt?: string; // YYYY-MM-DD optional
  note?: string;
}

export interface ClientOverduePolicy {
  notifyAfterDays: number;
  autoLockEnabled: boolean;
  autoLockAfterDays: number;
}

export interface ClientBillingData {
  agreedPackagePrice: number;
  currency: string;
  billingCycle: 'monthly' | 'yearly' | 'custom';
  discount?: ClientDiscountConfig;
  nextDueDate: string; // YYYY-MM-DD
  payments: ClientPaymentRecord[];
  renewals: ClientRenewalEntry[];
  overduePolicy: ClientOverduePolicy;
}

export type PerkKey =
  | 'module_partners'
  | 'module_branches'
  | 'module_taxes'
  | 'module_delivery'
  | 'module_catalog'
  | 'module_ai_assistant'
  | 'module_batches_serials'
  | 'boost_users'
  | 'boost_branches'
  | 'boost_devices'
  | 'boost_invoices'
  | 'boost_storage'
  | 'priority_support'
  | 'vip_badge'
  | 'paid_feature_trial'
  | 'white_label_identity';

export interface ClientPerkState {
  key: PerkKey;
  enabled: boolean;
  startDate?: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  boostValue?: number; // Extra amount for limit boost perks
  notifyClient?: boolean;
  note?: string;
  updatedAt?: string;
}

export interface ClientPerkHistoryEntry {
  id: string;
  perkKey: PerkKey;
  perkLabel: string;
  timestamp: string;
  actor: string;
  previousEnabled: boolean;
  newEnabled: boolean;
  previousEndDate?: string;
  newEndDate?: string;
  undone?: boolean;
}

export interface ClientOwnerTask {
  id: string;
  title: string;
  dueDate?: string;
  done: boolean;
  createdAt: string;
}

export interface ClientUsageMetrics {
  productsCount: number;
  invoicesTotal: number;
  invoicesThisMonth: number;
  customersCount: number;
  suppliersCount: number;
  movementsCount: number;
  usersCount: number;
  branchesCount: number;
  warehousesCount: number;
  attachmentsCount: number;
  attachmentsMb: number;
  estimatedDbMb: number;
  monthlyReads: number;
  monthlyWrites: number;
  lastActivityAt: string; // ISO
  loginsLast14Days: number;
  dailyActivity30d: { date: string; invoices: number; logins: number }[];
  topScreens: { label: string; visits: number }[];
  peakHourLabel: string;
  updatedAt: string;
}

export interface FirebasePricingConfig {
  readPer100kUsd: number;
  writePer100kUsd: number;
  storagePerGbUsd: number;
  usdToEgp: number;
}

export interface ClientTimelineEvent {
  id: string;
  date: string; // ISO
  type:
    | 'signup'
    | 'approval'
    | 'payment'
    | 'extension'
    | 'upgrade'
    | 'credential'
    | 'perk'
    | 'suspension'
    | 'note';
  title: string;
  detail: string;
}

/**
 * STRICTLY OWNER-ONLY Firestore document (`ownerClient360/{clientId}`).
 * Must NEVER be readable or writable by non-owner users.
 */
export interface Client360Record {
  clientId: string;
  tier: ClientTier;
  tierAutoSuggested?: boolean;
  firstSubscribedAt: string; // YYYY-MM-DD
  billing: ClientBillingData;
  perks: Record<PerkKey, ClientPerkState>;
  perkHistory: ClientPerkHistoryEntry[];
  overrideMaxUsers?: number; // Optional override outside package
  overrideMaxBranches?: number;
  overrideMaxDevices?: number;
  overrideMaxMonthlyInvoices?: number;
  overrideMaxStorageMb?: number;
  privateNotes: string;
  tasks: ClientOwnerTask[];
  usage?: ClientUsageMetrics;
  timeline: ClientTimelineEvent[];
  updatedAt: string;
}

/**
 * SAFE TENANT-FACING PROJECTION (`tenantPerks/{tenantId}`).
 * Exposes ONLY active non-sensitive perks, VIP badge, and the client's own paid receipts.
 * NEVER includes: tier, privateNotes, internal overdue balance, or owner Firebase cost!
 */
export interface TenantPerksProjection {
  tenantId: string;
  activePerkKeys: PerkKey[];
  perkEndDates: Partial<Record<PerkKey, string>>;
  showVipBadge: boolean;
  featureActivatedNotice?: string;
  featureActivatedAt?: string;
  planName: string;
  endDate: string;
  paidPayments: {
    id: string;
    date: string;
    amount: number;
    method: PaymentMethod;
    referenceNumber: string;
  }[];
  updatedAt: string;
}

export const DEFAULT_FIREBASE_PRICING: FirebasePricingConfig = {
  readPer100kUsd: 0.06,
  writePer100kUsd: 0.18,
  storagePerGbUsd: 0.18,
  usdToEgp: 50,
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  vodafone_cash: 'فودافون كاش',
  instapay: 'إنستاباي',
  bank_transfer: 'تحويل بنكي',
  cash: 'نقدي',
};

export const CLIENT_TIER_META: Record<
  ClientTier,
  { label: string; badgeCls: string; dotCls: string; rank: number }
> = {
  vip: {
    label: 'VIP',
    badgeCls:
      'bg-amber-100 text-amber-900 border-amber-400 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-600',
    dotCls: 'bg-amber-500',
    rank: 6,
  },
  premium: {
    label: 'مميز',
    badgeCls:
      'bg-indigo-50 text-indigo-800 border-indigo-300 dark:bg-indigo-950/50 dark:text-indigo-200 dark:border-indigo-700',
    dotCls: 'bg-indigo-600',
    rank: 5,
  },
  regular: {
    label: 'عادي',
    badgeCls:
      'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600',
    dotCls: 'bg-slate-500',
    rank: 3,
  },
  trial: {
    label: 'تجريبي',
    badgeCls:
      'bg-sky-50 text-sky-800 border-sky-300 dark:bg-sky-950/50 dark:text-sky-200 dark:border-sky-700',
    dotCls: 'bg-sky-500',
    rank: 2,
  },
  delinquent: {
    label: 'متعثر',
    badgeCls:
      'bg-rose-50 text-rose-800 border-rose-300 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-700',
    dotCls: 'bg-rose-600',
    rank: 1,
  },
  at_risk: {
    label: 'مهدد بالإلغاء',
    badgeCls:
      'bg-orange-50 text-orange-800 border-orange-300 dark:bg-orange-950/50 dark:text-orange-200 dark:border-orange-700',
    dotCls: 'bg-orange-500',
    rank: 0,
  },
};

export interface PerkCatalogItem {
  key: PerkKey;
  label: string;
  description: string;
  group: 'modules' | 'limits' | 'experience';
  hasBoostValue?: boolean;
  boostUnit?: string;
}

export const PERK_CATALOG: PerkCatalogItem[] = [
  {
    key: 'module_partners',
    label: 'وحدة الشركاء وتوزيع الأرباح',
    description: 'تفعيل حسابات الشركاء وجاري الشركاء وتوزيع الأرباح.',
    group: 'modules',
  },
  {
    key: 'module_branches',
    label: 'وحدة الفروع المتعددة',
    description: 'إدارة أكثر من فرع والتحويل بين الفروع والمخازن.',
    group: 'modules',
  },
  {
    key: 'module_taxes',
    label: 'وحدة الضرائب والقيمة المضافة',
    description: 'احتساب الضريبة وتقارير ضريبة القيمة المضافة.',
    group: 'modules',
  },
  {
    key: 'module_delivery',
    label: 'وحدة التوصيل والشحن',
    description: 'تتبع طلبات الدليفري ومناديب التوصيل.',
    group: 'modules',
  },
  {
    key: 'module_catalog',
    label: 'الكتالوج الإلكتروني والطلبات أونلاين',
    description: 'واجهة عرض أصناف عامة واستقبال طلبات العملاء.',
    group: 'modules',
  },
  {
    key: 'module_ai_assistant',
    label: 'المساعد الذكي والتحليلات',
    description: 'ميزات التحليل الذكي والاقتراحات داخل تطبيق العميل.',
    group: 'modules',
  },
  {
    key: 'module_batches_serials',
    label: 'الدفعات والأرقام التسلسلية (Serial/Batch)',
    description: 'تتبع تواريخ الصلاحية وأرقام التشغيلات والسيريال.',
    group: 'modules',
  },
  {
    key: 'boost_users',
    label: 'رفع حد المستخدمين',
    description: 'إضافة عدد مستخدمين إضافي فوق حد الباقة.',
    group: 'limits',
    hasBoostValue: true,
    boostUnit: 'مستخدم إضافي',
  },
  {
    key: 'boost_branches',
    label: 'رفع حد الفروع',
    description: 'إضافة فروع إضافية فوق حد الباقة.',
    group: 'limits',
    hasBoostValue: true,
    boostUnit: 'فرع إضافي',
  },
  {
    key: 'boost_devices',
    label: 'رفع حد الأجهزة المتزامنة',
    description: 'السماح بعدد أكبر من الأجهزة النشطة في نفس الوقت.',
    group: 'limits',
    hasBoostValue: true,
    boostUnit: 'جهاز إضافي',
  },
  {
    key: 'boost_invoices',
    label: 'رفع حد الفواتير الشهرية',
    description: 'زيادة سقف الفواتير المسموح بها شهرياً.',
    group: 'limits',
    hasBoostValue: true,
    boostUnit: 'فاتورة إضافية',
  },
  {
    key: 'boost_storage',
    label: 'رفع حد التخزين والمرفقات',
    description: 'زيادة مساحة تخزين الصور والإيصالات.',
    group: 'limits',
    hasBoostValue: true,
    boostUnit: 'MB إضافية',
  },
  {
    key: 'priority_support',
    label: 'دعم فني بأولوية قصوى',
    description: 'إبراز العميل كعميل أولوية في الدعم والاستجابة.',
    group: 'experience',
  },
  {
    key: 'vip_badge',
    label: 'شارة VIP داخل تطبيق العميل',
    description: 'عرض شارة VIP أنيقة في شريط تطبيق العميل.',
    group: 'experience',
  },
  {
    key: 'paid_feature_trial',
    label: 'تجربة مجانية لميزة مدفوعة',
    description: 'إتاحة ميزات مدفوعة مؤقتاً حتى تاريخ انتهاء محدد.',
    group: 'experience',
  },
  {
    key: 'white_label_identity',
    label: 'تخصيص هوية كاملة (شعار وألوان)',
    description: 'تمكين العميل من شعار وألوان مخصصة بالكامل داخل تطبيقه.',
    group: 'experience',
  },
];
