import {
  Client360Record,
  DEFAULT_FIREBASE_PRICING,
  FirebasePricingConfig,
  PaymentMethod,
} from '../types/client360';
import {
  SaaSClientRecord,
  SubscriptionRequestRecord,
} from '../types/marketing';
import { OwnerAuditEntry } from '../types/platform';
import {
  buildOwnerReport,
  buildOwnerWhatsAppSummaryText,
  buildOwnerWhatsAppUrl,
  buildOverdueReminderText,
} from './ownerReports';
import { createDefaultClient360 } from './client360Helpers';
import { diffDaysIso } from './platformControl';
import { normalizeEgyptPhone } from './whatsapp';

export type DashboardPeriodPreset =
  | 'current_month'
  | 'previous_month'
  | 'last_30_days'
  | 'custom';

export type DashboardCardId =
  | 'revenue'
  | 'overdue'
  | 'expiring'
  | 'active_clients'
  | 'pending_approval'
  | 'mrr'
  | 'profit_margin'
  | 'usage_alerts';

export const DEFAULT_DASHBOARD_CARD_ORDER: DashboardCardId[] = [
  'revenue',
  'overdue',
  'expiring',
  'active_clients',
  'pending_approval',
  'mrr',
  'profit_margin',
  'usage_alerts',
];

export const DASHBOARD_CARD_LABELS: Record<DashboardCardId, string> = {
  revenue: 'إيراد الفترة',
  overdue: 'المتأخرون في السداد',
  expiring: 'قريبو انتهاء الاشتراك',
  active_clients: 'العملاء النشطون',
  pending_approval: 'بانتظار الاعتماد',
  mrr: 'الإيراد المتكرر الشهري (MRR)',
  profit_margin: 'هامش الربح',
  usage_alerts: 'تنبيهات الاستهلاك',
};

export interface OwnerDashboardPrefs {
  cardOrder: DashboardCardId[];
  hiddenCards: DashboardCardId[];
  hideAmounts: boolean;
  updatedAt: string;
}

export const DEFAULT_DASHBOARD_PREFS: OwnerDashboardPrefs = {
  cardOrder: [...DEFAULT_DASHBOARD_CARD_ORDER],
  hiddenCards: [],
  hideAmounts: false,
  updatedAt: new Date(0).toISOString(),
};

export interface MonthlyRevenuePoint {
  monthKey: string; // YYYY-MM
  label: string;
  amount: number;
}

export interface DonutSlice {
  key: string;
  label: string;
  count: number;
  color: string;
}

export interface ClientGrowthPoint {
  monthKey: string;
  label: string;
  totalClients: number;
}

export interface DashboardActivityEvent {
  id: string;
  timestamp: string;
  kind: 'payment' | 'renewal' | 'new_client' | 'request' | 'audit';
  title: string;
  detail: string;
}

export interface OwnerDashboardSnapshot {
  periodPreset: DashboardPeriodPreset;
  periodStart: string;
  periodEnd: string;
  periodTitle: string;
  computedAt: string;
  currency: string;

  // 8 KPI metrics
  collectedTotal: number;
  previousCollectedTotal: number;
  revenueChangePercent: number | null;
  revenueSparkline: number[];

  overdueCount: number;
  overdueAmount: number;
  overdueSparkline: number[];

  expiring30Count: number;
  expiring7Count: number;
  expectedRenewalTotal: number;
  expiringSparkline: number[];

  activeClientsCount: number;
  totalClientsCount: number;
  newClientsInPeriod: number;
  activeSparkline: number[];

  pendingClientsCount: number;
  newRequestsCount: number;
  pendingSparkline: number[];

  estimatedMrr: number;
  mrrSparkline: number[];

  monthlyProfitEgp: number;
  monthlyFirebaseCostEgp: number;
  overallMarginPercent: number;
  marginSparkline: number[];

  usageAlerts80Count: number;
  usageAlerts100Count: number;
  usageSparkline: number[];

  // Action lists ("تحتاج تصرفك الآن")
  overdueRows: {
    clientId: string;
    storeName: string;
    contactName: string;
    phone: string;
    whatsapp: string;
    remainingDue: number;
    overdueDays: number;
    lastPaymentDate: string | null;
    lastPaymentAmount: number;
    planName: string;
  }[];
  expiringRows: {
    clientId: string;
    storeName: string;
    contactName: string;
    phone: string;
    endDate: string;
    daysRemaining: number;
    planName: string;
    expectedRenewalAmount: number;
  }[];
  pendingClientIds: string[];
  inactive14dRows: {
    clientId: string;
    storeName: string;
    contactName: string;
    phone: string;
    daysInactive: number;
    detail: string;
  }[];
  recentActivities: DashboardActivityEvent[];

  // 3 lightweight charts
  revenueLast12Months: MonthlyRevenuePoint[];
  clientsByStatus: DonutSlice[];
  clientsByPlan: DonutSlice[];
  clientGrowth12Months: ClientGrowthPoint[];

  // Ready WhatsApp summary text
  whatsAppSummaryText: string;
}

const ARABIC_MONTHS_SHORT = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

function shortMonthLabel(monthKey: string): string {
  const m = Number(monthKey.slice(5, 7));
  return ARABIC_MONTHS_SHORT[Math.max(0, Math.min(11, m - 1))] || monthKey;
}

function getLast12MonthKeys(trustedNowMs: number): string[] {
  const now = new Date(trustedNowMs);
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const keys: string[] = [];
  for (let i = 11; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(y, m - i, 1));
    keys.push(d.toISOString().slice(0, 7));
  }
  return keys;
}

export function resolveDashboardPeriodDates(
  preset: DashboardPeriodPreset,
  trustedNowMs = Date.now(),
  customStart?: string,
  customEnd?: string
): { reportPreset: 'current_month' | 'previous_month' | 'custom'; start?: string; end?: string; label: string } {
  const nowIso = new Date(trustedNowMs).toISOString().slice(0, 10);
  if (preset === 'current_month') {
    return { reportPreset: 'current_month', label: 'هذا الشهر' };
  }
  if (preset === 'previous_month') {
    return { reportPreset: 'previous_month', label: 'الشهر السابق' };
  }
  if (preset === 'last_30_days') {
    const startDate = new Date(trustedNowMs - 29 * 86400000).toISOString().slice(0, 10);
    return { reportPreset: 'custom', start: startDate, end: nowIso, label: 'آخر 30 يوماً' };
  }
  return {
    reportPreset: 'custom',
    start: customStart || nowIso.slice(0, 7) + '-01',
    end: customEnd || nowIso,
    label: 'فترة مخصصة',
  };
}

/**
 * Pure Dashboard aggregator reusing Phase 35 `buildOwnerReport` so zero formulas are duplicated.
 * STRICTLY contains ZERO sales/profit/balance figures from inside client stores.
 */
export function buildOwnerDashboardSnapshot(params: {
  clients: SaaSClientRecord[];
  recordsMap: Record<string, Client360Record>;
  subscriptionRequests: SubscriptionRequestRecord[];
  ownerAuditLogs: OwnerAuditEntry[];
  preset: DashboardPeriodPreset;
  customStart?: string;
  customEnd?: string;
  trustedNowMs?: number;
  firebasePricing?: FirebasePricingConfig;
}): OwnerDashboardSnapshot {
  const {
    clients,
    recordsMap,
    subscriptionRequests,
    ownerAuditLogs,
    preset,
    customStart,
    customEnd,
    trustedNowMs = Date.now(),
    firebasePricing = DEFAULT_FIREBASE_PRICING,
  } = params;

  const period = resolveDashboardPeriodDates(preset, trustedNowMs, customStart, customEnd);
  const report = buildOwnerReport({
    clients,
    recordsMap,
    preset: period.reportPreset,
    customStart: period.start,
    customEnd: period.end,
    trustedNowMs,
    firebasePricing,
  });

  const visibleClients = clients.filter((c) => !c.archived);
  const todayIso = new Date(trustedNowMs).toISOString().slice(0, 10);

  // Expiring <= 7 days
  const expiring7Count = report.expiringSoon.filter((c) => c.daysRemaining <= 7).length;

  // Pending approval clients + new subscription requests
  const pendingClients = visibleClients.filter((c) => c.approvalStatus === 'pending');
  const newRequests = (subscriptionRequests || []).filter((r) => r.status === 'new');

  // Inactive >= 14 days
  const inactive14dRows = report.usageAlerts
    .filter((u) => u.alertKind === 'inactive_14d')
    .map((u) => {
      const cli = visibleClients.find((c) => c.id === u.clientId);
      return {
        clientId: u.clientId,
        storeName: u.storeName,
        contactName: cli?.contactName || u.storeName,
        phone: cli?.whatsapp || cli?.phone || '',
        daysInactive: u.daysInactive ?? 14,
        detail: u.detail,
      };
    });

  // 12-month revenue bars + client growth line + status/plan donuts
  const monthKeys = getLast12MonthKeys(trustedNowMs);
  const revByMonth = new Map<string, number>();
  for (const mk of monthKeys) revByMonth.set(mk, 0);

  const statusCounts = { active: 0, trial: 0, expired: 0, suspended: 0 };
  const planCounts = { trial: 0, monthly: 0, yearly: 0, lifetime: 0 };

  const activityEvents: DashboardActivityEvent[] = [];

  for (const client of visibleClients) {
    const rec = recordsMap[client.id] || createDefaultClient360(client, trustedNowMs);

    // Status donut
    const isExpired =
      client.licensePlan !== 'lifetime' &&
      Boolean(client.endDate) &&
      client.endDate.slice(0, 10) < todayIso;
    if (client.status === 'suspended' || client.approvalStatus === 'blocked') {
      statusCounts.suspended += 1;
    } else if (isExpired) {
      statusCounts.expired += 1;
    } else if (client.licensePlan === 'trial') {
      statusCounts.trial += 1;
    } else {
      statusCounts.active += 1;
    }

    // Plan donut
    if (client.licensePlan === 'trial') planCounts.trial += 1;
    else if (client.licensePlan === 'yearly') planCounts.yearly += 1;
    else if (client.licensePlan === 'lifetime') planCounts.lifetime += 1;
    else planCounts.monthly += 1;

    // 12-month revenue & payment activities
    for (const p of rec.billing.payments || []) {
      const mk = (p.date || '').slice(0, 7);
      if (revByMonth.has(mk)) {
        revByMonth.set(mk, (revByMonth.get(mk) || 0) + (Number(p.amount) || 0));
      }
      activityEvents.push({
        id: `pay_${client.id}_${p.id}`,
        timestamp: p.createdAt || `${p.date}T12:00:00Z`,
        kind: 'payment',
        title: `دفعة مالية: ${client.storeName}`,
        detail: `${Math.round(Number(p.amount) || 0).toLocaleString('en-US')} ${report.currency}`,
      });
    }

    // Renewals
    for (const r of rec.billing.renewals || []) {
      activityEvents.push({
        id: `ren_${client.id}_${r.id}`,
        timestamp: `${r.date}T12:00:00Z`,
        kind: 'renewal',
        title: `تجديد اشتراك: ${client.storeName}`,
        detail: `مدة ${r.durationDays} يوم`,
      });
    }

    // New client signup
    if (client.createdAt) {
      activityEvents.push({
        id: `cli_${client.id}`,
        timestamp: client.createdAt,
        kind: 'new_client',
        title: `عميل جديد: ${client.storeName}`,
        detail: `${client.planName} — ${client.governorate || 'مصر'}`,
      });
    }
  }

  for (const req of newRequests) {
    activityEvents.push({
      id: `req_${req.id}`,
      timestamp: req.createdAt,
      kind: 'request',
      title: `طلب اشتراك جديد: ${req.storeName}`,
      detail: `${req.contactName} (${req.planName})`,
    });
  }

  for (const aud of (ownerAuditLogs || []).slice(0, 12)) {
    activityEvents.push({
      id: `aud_${aud.id}`,
      timestamp: aud.timestamp,
      kind: 'audit',
      title: aud.action,
      detail: `${aud.target} — ${aud.details}`.slice(0, 120),
    });
  }

  activityEvents.sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  const revenueLast12Months: MonthlyRevenuePoint[] = monthKeys.map((mk) => ({
    monthKey: mk,
    label: shortMonthLabel(mk),
    amount: Math.round((revByMonth.get(mk) || 0) * 100) / 100,
  }));

  const clientGrowth12Months: ClientGrowthPoint[] = monthKeys.map((mk) => {
    const endOfMonth = `${mk}-31`;
    const count = visibleClients.filter(
      (c) => (c.createdAt || '').slice(0, 10) <= endOfMonth
    ).length;
    return {
      monthKey: mk,
      label: shortMonthLabel(mk),
      totalClients: count,
    };
  });

  const revSpark = revenueLast12Months.slice(-7).map((p) => p.amount);
  const growthSpark = clientGrowth12Months.slice(-7).map((p) => p.totalClients);

  return {
    periodPreset: preset,
    periodStart: report.periodStart,
    periodEnd: report.periodEnd,
    periodTitle: period.label,
    computedAt: new Date(trustedNowMs).toISOString(),
    currency: report.currency,

    collectedTotal: report.collectedTotal,
    previousCollectedTotal: report.previousCollectedTotal,
    revenueChangePercent: report.revenueChangePercent,
    revenueSparkline: revSpark,

    overdueCount: report.overdueClients.length,
    overdueAmount: report.totalOverdueAmount,
    overdueSparkline: [
      Math.max(0, report.overdueClients.length - 1),
      report.overdueClients.length,
      report.overdueClients.length,
    ],

    expiring30Count: report.expiringSoon.length,
    expiring7Count,
    expectedRenewalTotal: report.expectedRenewalTotal,
    expiringSparkline: [
      expiring7Count,
      Math.max(expiring7Count, Math.ceil(report.expiringSoon.length * 0.6)),
      report.expiringSoon.length,
    ],

    activeClientsCount: report.clientStats.active,
    totalClientsCount: report.clientStats.total,
    newClientsInPeriod: report.clientStats.newInPeriod,
    activeSparkline: growthSpark,

    pendingClientsCount: pendingClients.length,
    newRequestsCount: newRequests.length,
    pendingSparkline: [newRequests.length, pendingClients.length, pendingClients.length + newRequests.length],

    estimatedMrr: report.estimatedMrr,
    mrrSparkline: growthSpark.map((c) => c * (visibleClients.length > 0 ? Math.round(report.estimatedMrr / Math.max(1, report.clientStats.active)) : 0)),

    monthlyProfitEgp: report.totalMonthlyProfitEgp,
    monthlyFirebaseCostEgp: report.totalMonthlyFirebaseCostEgp,
    overallMarginPercent: report.overallMarginPercent,
    marginSparkline: revSpark.map((v) => Math.max(0, v - Math.round(report.totalMonthlyFirebaseCostEgp))),

    usageAlerts80Count: report.limitNearCount + report.limitExceededCount,
    usageAlerts100Count: report.limitExceededCount,
    usageSparkline: [0, report.limitNearCount, report.limitNearCount + report.limitExceededCount],

    overdueRows: report.overdueClients.map((r) => ({
      clientId: r.clientId,
      storeName: r.storeName,
      contactName: r.contactName,
      phone: r.phone,
      whatsapp: r.whatsapp,
      remainingDue: r.remainingDue,
      overdueDays: r.overdueDays,
      lastPaymentDate: r.lastPaymentDate,
      lastPaymentAmount: r.lastPaymentAmount,
      planName: r.planName,
    })),
    expiringRows: report.expiringSoon.map((r) => ({
      clientId: r.clientId,
      storeName: r.storeName,
      contactName: r.contactName,
      phone: r.phone,
      endDate: r.endDate,
      daysRemaining: r.daysRemaining,
      planName: r.planName,
      expectedRenewalAmount: r.expectedRenewalAmount,
    })),
    pendingClientIds: pendingClients.map((c) => c.id),
    inactive14dRows,
    recentActivities: activityEvents.slice(0, 10),

    revenueLast12Months,
    clientsByStatus: [
      { key: 'active', label: 'نشط', count: statusCounts.active, color: '#059669' },
      { key: 'trial', label: 'تجريبي', count: statusCounts.trial, color: '#0284c7' },
      { key: 'expired', label: 'منتهٍ', count: statusCounts.expired, color: '#e11d48' },
      { key: 'suspended', label: 'موقوف', count: statusCounts.suspended, color: '#64748b' },
    ].filter((s) => s.count > 0),
    clientsByPlan: [
      { key: 'monthly', label: 'شهري', count: planCounts.monthly, color: '#2563eb' },
      { key: 'yearly', label: 'سنوي', count: planCounts.yearly, color: '#059669' },
      { key: 'trial', label: 'تجريبي', count: planCounts.trial, color: '#0ea5e9' },
      { key: 'lifetime', label: 'دائم', count: planCounts.lifetime, color: '#d97706' },
    ].filter((s) => s.count > 0),
    clientGrowth12Months,

    whatsAppSummaryText: buildOwnerWhatsAppSummaryText(report),
  };
}

export function buildRenewalReminderUrl(
  phone: string,
  storeName: string,
  contactName: string,
  daysRemaining: number,
  endDate: string,
  expectedAmount: number
): string {
  const clean = normalizeEgyptPhone(phone);
  const text = [
    `مرحباً أ/ ${contactName || storeName}،`,
    `نود تذكيركم بأن اشتراك *${storeName}* في منصة المخزن الشامل سينتهي خلال *${daysRemaining} يوم* (بتاريخ ${endDate}).`,
    expectedAmount > 0 ? `• قيمة التجديد المتوقعة: ${Math.round(expectedAmount).toLocaleString('en-US')} ج.م` : '',
    `يسعدنا تجديد اشتراككم مبكراً لضمان استمرار العمل دون انقطاع!`,
  ]
    .filter(Boolean)
    .join('\n');
  const prefix = clean ? `https://wa.me/${clean}?text=` : 'https://wa.me/?text=';
  return `${prefix}${encodeURIComponent(text)}`;
}

export function buildInactiveContactUrl(
  phone: string,
  storeName: string,
  contactName: string,
  daysInactive: number
): string {
  const clean = normalizeEgyptPhone(phone);
  const text = [
    `مرحباً أ/ ${contactName || storeName}،`,
    `لاحظنا عدم دخولكم لمنصة المخزن الشامل (${storeName}) منذ ${daysInactive} يوماً.`,
    `هل تواجهون أي صعوبة أو تحتاجون مساعدة فنية في الإعداد؟ نحن جاهزون لمساعدتكم فوراً!`,
  ].join('\n');
  const prefix = clean ? `https://wa.me/${clean}?text=` : 'https://wa.me/?text=';
  return `${prefix}${encodeURIComponent(text)}`;
}

export function buildQuickOverdueReminderUrl(
  row: OwnerDashboardSnapshot['overdueRows'][number],
  currency = 'ج.م'
): string {
  const msg = buildOverdueReminderText({ ...row, tier: 'delinquent' }, currency);
  return buildOwnerWhatsAppUrl(row.whatsapp || row.phone, msg);
}

export function recordQuickPaymentOnClient360(params: {
  record: Client360Record;
  amount: number;
  method: PaymentMethod;
  referenceNumber: string;
  note: string;
  actor: string;
  trustedNowMs?: number;
}): Client360Record {
  const nowMs = params.trustedNowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const todayIso = nowIso.slice(0, 10);
  const payment = {
    id: `pay_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
    date: todayIso,
    amount: Math.max(0, Number(params.amount) || 0),
    method: params.method,
    referenceNumber: (params.referenceNumber || '').trim(),
    note: (params.note || '').trim(),
    createdAt: nowIso,
    createdBy: params.actor,
  };
  return {
    ...params.record,
    billing: {
      ...params.record.billing,
      payments: [payment, ...(params.record.billing.payments || [])],
    },
    timeline: [
      {
        id: `tl_pay_${nowMs}`,
        date: nowIso,
        type: 'payment' as const,
        title: `تسجيل دفعة سريعة (${Math.round(payment.amount).toLocaleString('en-US')} ${params.record.billing.currency})`,
        detail: payment.referenceNumber ? `رقم عملية: ${payment.referenceNumber}` : 'من لوحة المؤشرات',
      },
      ...(params.record.timeline || []),
    ].slice(0, 80),
    updatedAt: nowIso,
  };
}
