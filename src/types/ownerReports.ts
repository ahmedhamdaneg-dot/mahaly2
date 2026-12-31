import { ClientTier, PaymentMethod } from './client360';
import { LicensePlan } from './platform';

export type ReportPeriodPreset = 'current_month' | 'previous_month' | 'custom';

export type ReportFrequency = 'monthly' | 'weekly' | 'daily';

export type ReportSectionKey =
  | 'summary'
  | 'revenue'
  | 'overdue'
  | 'expiring'
  | 'expired'
  | 'clients'
  | 'usage'
  | 'profitability'
  | 'top_vip';

export const REPORT_SECTION_META: Record<ReportSectionKey, string> = {
  summary: 'الملخص النصي التنفيذي',
  revenue: 'الإيرادات والمقارنة وMRR',
  overdue: 'المتأخرون في السداد',
  expiring: 'قريبو انتهاء الاشتراك (30 يوماً)',
  expired: 'المنتهية اشتراكاتهم والمقفولة',
  clients: 'إحصاءات العملاء والاعتماد',
  usage: 'تنبيهات الاستهلاك وعدم النشاط',
  profitability: 'هامش الربح مقابل تكلفة Firebase',
  top_vip: 'أعلى 5 عملاء وVIP',
};

export interface OwnerReportScheduleSettings {
  enabled: boolean;
  frequency: ReportFrequency;
  dayOfMonth: number; // 1..28
  dayOfWeek: number; // 0 (Sunday) .. 6 (Saturday)
  hourCairo: number; // 0..23
  minuteCairo: number; // 0..59
  timezone: 'Africa/Cairo';
  sections: Record<ReportSectionKey, boolean>;
  secondaryEmail?: string;
  ownerWhatsappPhone?: string;
  emailProvider: 'trigger_email_extension' | 'smtp_secret' | 'sendgrid_secret';
  instantAlerts: {
    enabled: boolean;
    overdueDaysThreshold: number;
    notifyOnExpiry: boolean;
    notifyOnLimitPct: number; // e.g. 80 or 100
  };
  updatedAt: string;
  updatedBy: string;
}

export interface OwnerReportDeliveryLog {
  id: string;
  reportId?: string;
  periodLabel: string;
  channel: 'email' | 'archive' | 'scheduler' | 'instant_alert';
  status: 'success' | 'failed' | 'queued';
  recipients?: string[];
  reason?: string;
  triggeredBy: string;
  timestamp: string;
}

export interface OwnerInstantAlert {
  id: string;
  type: 'overdue' | 'expired' | 'limit_80' | 'limit_100' | 'inactive_14d';
  severity: 'warning' | 'critical';
  clientId: string;
  clientName: string;
  title: string;
  message: string;
  acknowledged: boolean;
  createdAt: string;
}

export interface RevenueBreakdownItem {
  key: string;
  label: string;
  amount: number;
  count: number;
  percent: number;
}

export interface OverdueClientRow {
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
  tier: ClientTier;
}

export interface ExpiringClientRow {
  clientId: string;
  storeName: string;
  contactName: string;
  phone: string;
  endDate: string;
  daysRemaining: number;
  planName: string;
  licensePlan: LicensePlan;
  expectedRenewalAmount: number;
  tier: ClientTier;
}

export interface ExpiredClientRow {
  clientId: string;
  storeName: string;
  endDate: string;
  status: 'expired' | 'suspended' | 'blocked';
  reason: string;
  tier: ClientTier;
}

export interface UsageAlertRow {
  clientId: string;
  storeName: string;
  alertKind: 'limit_100' | 'limit_80' | 'inactive_14d';
  detail: string;
  maxUtilizationPct: number;
  daysInactive: number | null;
}

export interface ClientProfitabilityRow {
  clientId: string;
  storeName: string;
  planName: string;
  monthlyRevenueEgp: number;
  monthlyFirebaseCostEgp: number;
  monthlyProfitEgp: number;
  marginPercent: number;
  tier: ClientTier;
}

export interface TopClientRow {
  clientId: string;
  storeName: string;
  tier: ClientTier;
  periodPaid: number;
  lifetimePaid: number;
  monthlyInvoices: number;
  estimatedDbMb: number;
  healthScore: number;
}

export interface OwnerReportData {
  id: string;
  title: string;
  preset: ReportPeriodPreset;
  periodStart: string; // YYYY-MM-DD
  periodEnd: string; // YYYY-MM-DD
  previousPeriodStart: string;
  previousPeriodEnd: string;
  generatedAt: string;
  currency: string;
  summaryText: string;

  // Revenue
  collectedTotal: number;
  previousCollectedTotal: number;
  revenueChangePercent: number | null; // null if previous == 0 and current > 0
  paymentsCount: number;
  estimatedMrr: number;
  revenueByPlan: RevenueBreakdownItem[];
  revenueByMethod: RevenueBreakdownItem[];

  // Overdue
  overdueClients: OverdueClientRow[];
  totalOverdueAmount: number;

  // Expiring within 30 days
  expiringSoon: ExpiringClientRow[];
  expectedRenewalTotal: number;

  // Expired / locked
  expiredOrLocked: ExpiredClientRow[];

  // Client lifecycle metrics
  clientStats: {
    total: number;
    active: number;
    newInPeriod: number;
    renewedInPeriod: number;
    churnedOrSuspended: number;
    approved: number;
    pendingApproval: number;
    blocked: number;
    vipCount: number;
  };

  // Usage & inactivity alerts
  usageAlerts: UsageAlertRow[];
  limitExceededCount: number;
  limitNearCount: number;
  inactive14dCount: number;

  // Profitability vs Firebase cost
  profitabilityRows: ClientProfitabilityRow[];
  totalMonthlyRevenueEgp: number;
  totalMonthlyFirebaseCostEgp: number;
  totalMonthlyProfitEgp: number;
  overallMarginPercent: number;

  // Top 5 & VIP
  topByRevenue: TopClientRow[];
  topByUsage: TopClientRow[];
  vipClients: TopClientRow[];
}

export interface OwnerArchivedReport {
  id: string;
  monthKey: string; // YYYY-MM or custom id
  label: string;
  savedAt: string;
  savedBy: string;
  source: 'manual' | 'scheduled';
  report: OwnerReportData;
}

export const DEFAULT_REPORT_SECTIONS: Record<ReportSectionKey, boolean> = {
  summary: true,
  revenue: true,
  overdue: true,
  expiring: true,
  expired: true,
  clients: true,
  usage: true,
  profitability: true,
  top_vip: true,
};

export const DEFAULT_REPORT_SCHEDULE_SETTINGS: OwnerReportScheduleSettings = {
  enabled: true,
  frequency: 'monthly',
  dayOfMonth: 1,
  dayOfWeek: 0,
  hourCairo: 9,
  minuteCairo: 0,
  timezone: 'Africa/Cairo',
  sections: { ...DEFAULT_REPORT_SECTIONS },
  secondaryEmail: '',
  ownerWhatsappPhone: '',
  emailProvider: 'trigger_email_extension',
  instantAlerts: {
    enabled: true,
    overdueDaysThreshold: 7,
    notifyOnExpiry: true,
    notifyOnLimitPct: 80,
  },
  updatedAt: new Date(0).toISOString(),
  updatedBy: 'المالك',
};

export const REPORT_PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  vodafone_cash: 'فودافون كاش',
  instapay: 'إنستاباي',
  bank_transfer: 'تحويل بنكي',
  cash: 'نقدي',
};
