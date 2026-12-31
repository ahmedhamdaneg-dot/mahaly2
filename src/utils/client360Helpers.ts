import {
  Client360Record,
  ClientBillingData,
  ClientPerkHistoryEntry,
  ClientPerkState,
  ClientTier,
  ClientTimelineEvent,
  ClientUsageMetrics,
  DEFAULT_FIREBASE_PRICING,
  FirebasePricingConfig,
  PERK_CATALOG,
  PerkKey,
  TenantPerksProjection,
} from '../types/client360';
import { SaaSClientRecord } from '../types/marketing';
import { StoreState } from '../types/store';
import { diffDaysIso } from './platformControl';
import { normalizeEgyptPhone } from './whatsapp';

export const DEFAULT_PLAN_PRICES_EGP: Record<string, number> = {
  trial: 0,
  monthly: 350,
  yearly: 3500,
  lifetime: 12000,
};

export function createEmptyPerksMap(): Record<PerkKey, ClientPerkState> {
  const map = {} as Record<PerkKey, ClientPerkState>;
  for (const item of PERK_CATALOG) {
    map[item.key] = {
      key: item.key,
      enabled: false,
    };
  }
  return map;
}

export function createDefaultClient360(
  client: SaaSClientRecord,
  nowMs = Date.now()
): Client360Record {
  const nowIso = new Date(nowMs).toISOString();
  const basePrice = DEFAULT_PLAN_PRICES_EGP[client.licensePlan] ?? 350;
  const billing: ClientBillingData = {
    agreedPackagePrice: basePrice,
    currency: 'ج.م',
    billingCycle:
      client.licensePlan === 'yearly'
        ? 'yearly'
        : client.licensePlan === 'lifetime'
          ? 'custom'
          : 'monthly',
    nextDueDate: client.endDate || nowIso.slice(0, 10),
    payments: [],
    renewals: [],
    overduePolicy: {
      notifyAfterDays: 3,
      autoLockEnabled: false,
      autoLockAfterDays: 14,
    },
  };

  const initialTimeline: ClientTimelineEvent[] = [
    {
      id: `tl-signup-${client.id}`,
      date: client.createdAt || nowIso,
      type: 'signup',
      title: 'تسجيل العميل في المنصة',
      detail: `إنشاء حساب "${client.storeName}" (${client.planName}).`,
    },
  ];
  if (client.approvedAt) {
    initialTimeline.push({
      id: `tl-approved-${client.id}`,
      date: client.approvedAt,
      type: 'approval',
      title: 'اعتماد الحساب',
      detail: `تم اعتماد العميل بواسطة ${client.approvedBy || 'المالك'}.`,
    });
  }

  return {
    clientId: client.id,
    tier: client.licensePlan === 'trial' ? 'trial' : 'regular',
    firstSubscribedAt: (client.startDate || client.createdAt || nowIso).slice(0, 10),
    billing,
    perks: createEmptyPerksMap(),
    perkHistory: [],
    privateNotes: client.notes || '',
    tasks: [],
    timeline: initialTimeline,
    updatedAt: nowIso,
  };
}

export function computeTenureMonths(
  firstSubscribedAt: string,
  trustedNowMs = Date.now()
): number {
  if (!firstSubscribedAt || !/^\d{4}-\d{2}-\d{2}/.test(firstSubscribedAt)) return 0;
  const todayIso = new Date(trustedNowMs).toISOString().slice(0, 10);
  const days = Math.max(0, diffDaysIso(firstSubscribedAt.slice(0, 10), todayIso));
  return Math.floor(days / 30);
}

export interface ClientBillingSummary {
  grossPackagePrice: number;
  discountAmount: number;
  netSubscriptionTotal: number;
  totalPaid: number;
  remainingDue: number;
  overdueDays: number;
  isOverdue: boolean;
  shouldNotifyOverdue: boolean;
  shouldAutoLockOverdue: boolean;
  lastPaymentDate: string | null;
  lastPaymentAmount: number;
  lifetimePaid: number;
}

export function computeClientBillingSummary(
  record: Client360Record,
  trustedNowMs = Date.now()
): ClientBillingSummary {
  const todayIso = new Date(trustedNowMs).toISOString().slice(0, 10);
  const b = record.billing;
  const grossPackagePrice = Math.max(0, Number(b.agreedPackagePrice) || 0);

  let discountAmount = 0;
  if (b.discount && b.discount.value > 0) {
    const expired = b.discount.expiresAt && b.discount.expiresAt < todayIso;
    if (!expired) {
      discountAmount =
        b.discount.type === 'percent'
          ? Math.min(grossPackagePrice, (grossPackagePrice * b.discount.value) / 100)
          : Math.min(grossPackagePrice, b.discount.value);
    }
  }
  discountAmount = Math.round(discountAmount * 100) / 100;

  const renewalsSum = (b.renewals || []).reduce(
    (sum, r) => sum + Math.max(0, Number(r.amount) || 0),
    0
  );
  const currentCycleNet = Math.max(0, grossPackagePrice - discountAmount);
  const netSubscriptionTotal = Math.round((currentCycleNet + renewalsSum) * 100) / 100;

  const sortedPayments = [...(b.payments || [])].sort((a, c) =>
    c.date.localeCompare(a.date)
  );
  const totalPaid =
    Math.round(
      sortedPayments.reduce((sum, p) => sum + Math.max(0, Number(p.amount) || 0), 0) *
        100
    ) / 100;

  const remainingDue = Math.max(0, Math.round((netSubscriptionTotal - totalPaid) * 100) / 100);
  const rawOverdue =
    remainingDue > 0 && b.nextDueDate && /^\d{4}-\d{2}-\d{2}/.test(b.nextDueDate)
      ? diffDaysIso(b.nextDueDate.slice(0, 10), todayIso)
      : 0;
  const overdueDays = Math.max(0, rawOverdue);
  const isOverdue = remainingDue > 0 && overdueDays > 0;
  const policy = b.overduePolicy || {
    notifyAfterDays: 3,
    autoLockEnabled: false,
    autoLockAfterDays: 14,
  };

  return {
    grossPackagePrice,
    discountAmount,
    netSubscriptionTotal,
    totalPaid,
    remainingDue,
    overdueDays,
    isOverdue,
    shouldNotifyOverdue: isOverdue && overdueDays >= policy.notifyAfterDays,
    shouldAutoLockOverdue:
      isOverdue && policy.autoLockEnabled && overdueDays >= policy.autoLockAfterDays,
    lastPaymentDate: sortedPayments[0]?.date || null,
    lastPaymentAmount: sortedPayments[0]?.amount || 0,
    lifetimePaid: totalPaid,
  };
}

export interface ClientHealthResult {
  score: number; // 0..100
  label: string;
  colorCls: string;
  isAtRiskInactive14d: boolean;
  daysSinceLastActivity: number | null;
  factors: {
    activityScore: number; // /35
    usageScore: number; // /30
    paymentScore: number; // /35
  };
}

export function computeClientHealthScore(
  client: SaaSClientRecord,
  record: Client360Record,
  trustedNowMs = Date.now()
): ClientHealthResult {
  const billingSummary = computeClientBillingSummary(record, trustedNowMs);
  const lastActivityIso = record.usage?.lastActivityAt || client.updatedAt || client.createdAt;
  const daysSince = lastActivityIso
    ? Math.max(0, Math.floor((trustedNowMs - new Date(lastActivityIso).getTime()) / 86400000))
    : null;
  const isAtRiskInactive14d = daysSince !== null && daysSince >= 14;

  // 1) Activity score (max 35)
  let activityScore = 20;
  if (daysSince === null) activityScore = 15;
  else if (daysSince <= 1) activityScore = 35;
  else if (daysSince <= 3) activityScore = 30;
  else if (daysSince <= 7) activityScore = 24;
  else if (daysSince <= 13) activityScore = 14;
  else if (daysSince <= 30) activityScore = 6;
  else activityScore = 2;

  // 2) Usage score (max 30)
  const monthlyInvoices = record.usage?.invoicesThisMonth || 0;
  const products = record.usage?.productsCount || 0;
  const usageScore = Math.min(
    30,
    Math.round(Math.min(18, monthlyInvoices * 0.3) + Math.min(12, products * 0.2))
  );

  // 3) Payment score (max 35)
  let paymentScore = 35;
  if (client.status === 'suspended' || client.approvalStatus === 'blocked') {
    paymentScore = 5;
  } else if (billingSummary.overdueDays >= 14) {
    paymentScore = 5;
  } else if (billingSummary.overdueDays >= 7) {
    paymentScore = 14;
  } else if (billingSummary.overdueDays > 0) {
    paymentScore = 24;
  } else if (billingSummary.remainingDue > 0) {
    paymentScore = 28;
  }

  const score = Math.max(0, Math.min(100, activityScore + usageScore + paymentScore));
  let label = 'ممتاز';
  let colorCls = 'text-emerald-700 bg-emerald-50 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300';
  if (score < 40) {
    label = 'حرج';
    colorCls = 'text-rose-700 bg-rose-50 border-rose-300 dark:bg-rose-950/40 dark:text-rose-300';
  } else if (score < 65) {
    label = 'متوسط';
    colorCls = 'text-amber-800 bg-amber-50 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300';
  } else if (score < 85) {
    label = 'جيد';
    colorCls = 'text-blue-700 bg-blue-50 border-blue-300 dark:bg-blue-950/40 dark:text-blue-300';
  }

  return {
    score,
    label,
    colorCls,
    isAtRiskInactive14d,
    daysSinceLastActivity: daysSince,
    factors: { activityScore, usageScore, paymentScore },
  };
}

export function suggestClientTier(
  client: SaaSClientRecord,
  record: Client360Record,
  trustedNowMs = Date.now()
): ClientTier {
  const billing = computeClientBillingSummary(record, trustedNowMs);
  const health = computeClientHealthScore(client, record, trustedNowMs);
  const tenureMonths = computeTenureMonths(record.firstSubscribedAt, trustedNowMs);
  const renewalsCount = (record.billing.renewals || []).length;

  if (billing.overdueDays >= 10) return 'delinquent';
  if (client.licensePlan === 'trial' && renewalsCount === 0 && billing.totalPaid === 0) {
    return 'trial';
  }
  if (health.isAtRiskInactive14d || health.score < 40) return 'at_risk';
  if (
    (tenureMonths >= 6 || renewalsCount >= 3 || billing.totalPaid >= 3000) &&
    billing.overdueDays === 0 &&
    health.score >= 75
  ) {
    return 'vip';
  }
  if (
    (tenureMonths >= 3 || renewalsCount >= 1 || billing.totalPaid >= 1000) &&
    billing.overdueDays === 0 &&
    health.score >= 60
  ) {
    return 'premium';
  }
  return 'regular';
}

export function isPerkActiveOnDate(
  perk: ClientPerkState | undefined,
  todayIso: string
): boolean {
  if (!perk || !perk.enabled) return false;
  if (perk.startDate && perk.startDate > todayIso) return false;
  if (perk.endDate && perk.endDate < todayIso) return false;
  return true;
}

export interface EffectiveTenantLimits {
  maxUsers: number;
  maxBranches: number;
  maxDevices: number;
  maxMonthlyInvoices: number;
  maxStorageMb: number;
}

export function resolveEffectiveLimits(
  client: SaaSClientRecord,
  record: Client360Record | undefined,
  trustedNowMs = Date.now()
): EffectiveTenantLimits {
  const todayIso = new Date(trustedNowMs).toISOString().slice(0, 10);
  const perks = record?.perks;
  const boost = (key: PerkKey) => {
    const p = perks?.[key];
    return isPerkActiveOnDate(p, todayIso) ? Math.max(0, Number(p?.boostValue) || 0) : 0;
  };
  return {
    maxUsers: (record?.overrideMaxUsers ?? client.maxUsers ?? 3) + boost('boost_users'),
    maxBranches: (record?.overrideMaxBranches ?? client.maxBranches ?? 1) + boost('boost_branches'),
    maxDevices: (record?.overrideMaxDevices ?? 3) + boost('boost_devices'),
    maxMonthlyInvoices: (record?.overrideMaxMonthlyInvoices ?? 1500) + boost('boost_invoices'),
    maxStorageMb: (record?.overrideMaxStorageMb ?? 100) + boost('boost_storage'),
  };
}

/**
 * Computes strictly NON-FINANCIAL usage metrics (counts and estimated storage size ONLY).
 * ZERO sales, profits, or customer balances are ever extracted or returned.
 */
export function computeClientUsageFromStore(
  store: StoreState,
  usersCount: number,
  trustedNowMs = Date.now()
): ClientUsageMetrics {
  const nowDate = new Date(trustedNowMs);
  const currentMonthPrefix = nowDate.toISOString().slice(0, 7);

  const productsCount = store.products?.length || 0;
  const invoicesTotal = store.invoices?.length || 0;
  const invoicesThisMonth = (store.invoices || []).filter((inv) =>
    (inv.createdAt || '').startsWith(currentMonthPrefix)
  ).length;
  const customersCount = (store.customers || []).filter((c) => c.type !== 'supplier').length;
  const suppliersCount = (store.customers || []).filter((c) => c.type === 'supplier').length;
  const movementsCount =
    (store.treasuryTransactions?.length || 0) +
    (store.stockTransfers?.length || 0) +
    (store.purchaseInvoices?.length || 0);
  const branchesCount = Math.max(1, store.branches?.length || 1);
  const warehousesCount = Math.max(1, store.warehouses?.length || 1);
  const attachmentsCount = (store.products || []).filter((p) => Boolean(p.imageUrl)).length;
  const attachmentsMb = Math.round(attachmentsCount * 0.12 * 100) / 100;

  // Estimated Firestore DB size (doc counts * average doc size in KB)
  const totalKb =
    productsCount * 1.4 +
    invoicesTotal * 2.2 +
    customersCount * 0.9 +
    suppliersCount * 0.9 +
    movementsCount * 1.1 +
    usersCount * 1.2 +
    attachmentsCount * 120;
  const estimatedDbMb = Math.round((totalKb / 1024) * 100) / 100;

  // Estimated monthly Firestore reads/writes (counts only)
  const monthlyWrites = Math.max(
    10,
    invoicesThisMonth * 6 + productsCount * 2 + movementsCount * 1
  );
  const monthlyReads = Math.max(
    50,
    monthlyWrites * 12 + usersCount * 450
  );

  // Build 30-day activity series (invoices count + estimated login activity)
  const dailyMap = new Map<string, number>();
  for (const inv of store.invoices || []) {
    const day = (inv.createdAt || '').slice(0, 10);
    if (day) dailyMap.set(day, (dailyMap.get(day) || 0) + 1);
  }
  const dailyActivity30d: { date: string; invoices: number; logins: number }[] = [];
  for (let i = 29; i >= 0; i -= 1) {
    const d = new Date(trustedNowMs - i * 86400000).toISOString().slice(0, 10);
    const invCount = dailyMap.get(d) || 0;
    dailyActivity30d.push({
      date: d,
      invoices: invCount,
      logins: invCount > 0 ? Math.min(usersCount + 2, Math.max(1, Math.ceil(invCount / 3))) : 0,
    });
  }

  const lastInvoiceAt = (store.invoices || [])
    .map((inv) => inv.createdAt)
    .filter(Boolean)
    .sort()
    .pop();

  const lastActivityAt = lastInvoiceAt || nowDate.toISOString();
  const loginsLast14Days = dailyActivity30d
    .slice(-14)
    .reduce((sum, d) => sum + d.logins, 0);

  return {
    productsCount,
    invoicesTotal,
    invoicesThisMonth,
    customersCount,
    suppliersCount,
    movementsCount,
    usersCount: Math.max(1, usersCount),
    branchesCount,
    warehousesCount,
    attachmentsCount,
    attachmentsMb,
    estimatedDbMb,
    monthlyReads,
    monthlyWrites,
    lastActivityAt,
    loginsLast14Days,
    dailyActivity30d,
    topScreens: [
      { label: 'نقطة البيع (POS)', visits: Math.max(1, invoicesThisMonth * 3) },
      { label: 'إدارة المخزون والأصناف', visits: Math.max(1, productsCount * 2) },
      { label: 'العملاء والموردون', visits: Math.max(1, customersCount + suppliersCount) },
      { label: 'التقارير والخزينة', visits: Math.max(1, Math.ceil(movementsCount * 0.6)) },
    ],
    peakHourLabel: '12:00 م – 04:00 م',
    updatedAt: nowDate.toISOString(),
  };
}

export function computeClientMonthlyFirebaseCostEgp(
  usage: ClientUsageMetrics | undefined,
  pricing: FirebasePricingConfig = DEFAULT_FIREBASE_PRICING
): number {
  if (!usage) return 0;
  const readCostUsd = (usage.monthlyReads / 100000) * pricing.readPer100kUsd;
  const writeCostUsd = (usage.monthlyWrites / 100000) * pricing.writePer100kUsd;
  const storageCostUsd = (usage.estimatedDbMb / 1024) * pricing.storagePerGbUsd;
  return Math.round((readCostUsd + writeCostUsd + storageCostUsd) * pricing.usdToEgp * 100) / 100;
}

export function computeClientProfitMargin(
  record: Client360Record,
  usage: ClientUsageMetrics | undefined,
  pricing: FirebasePricingConfig = DEFAULT_FIREBASE_PRICING
): {
  monthlyRevenueEgp: number;
  monthlyCostEgp: number;
  monthlyProfitEgp: number;
  marginPercent: number;
} {
  const gross = Math.max(0, record.billing.agreedPackagePrice || 0);
  const monthlyRevenueEgp =
    record.billing.billingCycle === 'yearly'
      ? Math.round((gross / 12) * 100) / 100
      : gross;
  const monthlyCostEgp = computeClientMonthlyFirebaseCostEgp(usage, pricing);
  const monthlyProfitEgp = Math.round((monthlyRevenueEgp - monthlyCostEgp) * 100) / 100;
  const marginPercent =
    monthlyRevenueEgp > 0
      ? Math.round((monthlyProfitEgp / monthlyRevenueEgp) * 100)
      : 0;
  return { monthlyRevenueEgp, monthlyCostEgp, monthlyProfitEgp, marginPercent };
}

/**
 * Builds the SAFE tenant-facing projection.
 * Strictly strips tier, privateNotes, internal overdue balance, and Firebase cost!
 */
export function buildTenantPerksProjection(
  client: SaaSClientRecord,
  record: Client360Record,
  trustedNowMs = Date.now(),
  featureActivatedNotice?: string
): TenantPerksProjection {
  const todayIso = new Date(trustedNowMs).toISOString().slice(0, 10);
  const activePerkKeys: PerkKey[] = [];
  const perkEndDates: Partial<Record<PerkKey, string>> = {};

  for (const item of PERK_CATALOG) {
    const p = record.perks[item.key];
    if (isPerkActiveOnDate(p, todayIso)) {
      activePerkKeys.push(item.key);
      if (p?.endDate) {
        perkEndDates[item.key] = p.endDate;
      }
    }
  }

  return {
    tenantId: client.id,
    activePerkKeys,
    perkEndDates,
    showVipBadge: activePerkKeys.includes('vip_badge'),
    featureActivatedNotice: featureActivatedNotice || '',
    featureActivatedAt: featureActivatedNotice ? new Date(trustedNowMs).toISOString() : '',
    planName: client.planName,
    endDate: client.endDate,
    paidPayments: (record.billing.payments || []).map((p) => ({
      id: p.id,
      date: p.date,
      amount: p.amount,
      method: p.method,
      referenceNumber: p.referenceNumber || '',
    })),
    updatedAt: new Date(trustedNowMs).toISOString(),
  };
}

export function buildPaymentReminderMessage(
  client: SaaSClientRecord,
  summary: ClientBillingSummary,
  currency = 'ج.م'
): string {
  return [
    `مرحباً أ/ ${client.contactName} (${client.storeName})،`,
    `نود تذكيركم بوجود مبلغ مستحق على اشتراككم في منصة المخزن الشامل:`,
    `• المتبقي: ${summary.remainingDue} ${currency}`,
    summary.overdueDays > 0
      ? `• متأخر منذ: ${summary.overdueDays} يوم`
      : `• تاريخ الاستحقاق: ${client.endDate}`,
    `يرجى تحويل المبلغ وإرسال صورة الإيصال لضمان استمرار الخدمة دون انقطاع. شكراً لتعاونكم!`,
  ].join('\n');
}

export function buildPaymentReminderWhatsAppUrl(
  phone: string,
  message: string
): string {
  const cleanPhone = normalizeEgyptPhone(phone);
  const base = cleanPhone ? `https://wa.me/${cleanPhone}?text=` : 'https://wa.me/?text=';
  return `${base}${encodeURIComponent(message)}`;
}

export function togglePerkWithHistory(
  record: Client360Record,
  perkKey: PerkKey,
  updates: Partial<ClientPerkState>,
  actor: string,
  trustedNowMs = Date.now()
): { updatedRecord: Client360Record; entry: ClientPerkHistoryEntry } {
  const nowIso = new Date(trustedNowMs).toISOString();
  const prev = record.perks[perkKey] || { key: perkKey, enabled: false };
  const next: ClientPerkState = {
    ...prev,
    ...updates,
    key: perkKey,
    updatedAt: nowIso,
  };
  const label = PERK_CATALOG.find((p) => p.key === perkKey)?.label || perkKey;
  const entry: ClientPerkHistoryEntry = {
    id: `prkh-${trustedNowMs}-${Math.random().toString(36).slice(2, 6)}`,
    perkKey,
    perkLabel: label,
    timestamp: nowIso,
    actor,
    previousEnabled: prev.enabled,
    newEnabled: next.enabled,
    previousEndDate: prev.endDate,
    newEndDate: next.endDate,
  };
  const tlEvent: ClientTimelineEvent = {
    id: `tl-perk-${trustedNowMs}`,
    date: nowIso,
    type: 'perk',
    title: next.enabled ? `تفعيل امتياز: ${label}` : `إيقاف امتياز: ${label}`,
    detail: next.endDate ? `حتى تاريخ ${next.endDate}` : 'بدون تاريخ انتهاء محدد',
  };
  return {
    updatedRecord: {
      ...record,
      perks: {
        ...record.perks,
        [perkKey]: next,
      },
      perkHistory: [entry, ...(record.perkHistory || [])].slice(0, 60),
      timeline: [tlEvent, ...(record.timeline || [])].slice(0, 80),
      updatedAt: nowIso,
    },
    entry,
  };
}

export function undoPerkHistoryEntry(
  record: Client360Record,
  entryId: string,
  trustedNowMs = Date.now()
): Client360Record | null {
  const target = (record.perkHistory || []).find((h) => h.id === entryId && !h.undone);
  if (!target) return null;
  const nowIso = new Date(trustedNowMs).toISOString();
  const prevPerk = record.perks[target.perkKey] || { key: target.perkKey, enabled: false };
  return {
    ...record,
    perks: {
      ...record.perks,
      [target.perkKey]: {
        ...prevPerk,
        enabled: target.previousEnabled,
        endDate: target.previousEndDate,
        updatedAt: nowIso,
      },
    },
    perkHistory: (record.perkHistory || []).map((h) =>
      h.id === entryId ? { ...h, undone: true } : h
    ),
    updatedAt: nowIso,
  };
}

export function computeOwnerFinancialOverview(
  clients: SaaSClientRecord[],
  recordsMap: Record<string, Client360Record>,
  trustedNowMs = Date.now()
): {
  totalRevenue: number;
  totalCollected: number;
  totalDue: number;
  monthlyRevenue: number;
  overdueClients: { client: SaaSClientRecord; remainingDue: number; overdueDays: number }[];
  topClients: { client: SaaSClientRecord; totalPaid: number }[];
} {
  let totalRevenue = 0;
  let totalCollected = 0;
  let totalDue = 0;
  let monthlyRevenue = 0;
  const overdueClients: { client: SaaSClientRecord; remainingDue: number; overdueDays: number }[] = [];
  const topList: { client: SaaSClientRecord; totalPaid: number }[] = [];
  const currentMonth = new Date(trustedNowMs).toISOString().slice(0, 7);

  for (const cli of clients) {
    const rec = recordsMap[cli.id] || createDefaultClient360(cli, trustedNowMs);
    const sum = computeClientBillingSummary(rec, trustedNowMs);
    totalRevenue += sum.netSubscriptionTotal;
    totalCollected += sum.totalPaid;
    totalDue += sum.remainingDue;
    monthlyRevenue += (rec.billing.payments || [])
      .filter((p) => (p.date || '').startsWith(currentMonth))
      .reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
    if (sum.isOverdue) {
      overdueClients.push({
        client: cli,
        remainingDue: sum.remainingDue,
        overdueDays: sum.overdueDays,
      });
    }
    topList.push({ client: cli, totalPaid: sum.totalPaid });
  }

  return {
    totalRevenue: Math.round(totalRevenue * 100) / 100,
    totalCollected: Math.round(totalCollected * 100) / 100,
    totalDue: Math.round(totalDue * 100) / 100,
    monthlyRevenue: Math.round(monthlyRevenue * 100) / 100,
    overdueClients: overdueClients.sort((a, b) => b.overdueDays - a.overdueDays),
    topClients: topList.sort((a, b) => b.totalPaid - a.totalPaid).slice(0, 5),
  };
}
