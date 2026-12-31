import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTenantPerksProjection,
  computeClientBillingSummary,
  computeClientHealthScore,
  computeClientMonthlyFirebaseCostEgp,
  computeClientProfitMargin,
  computeClientUsageFromStore,
  computeOwnerFinancialOverview,
  computeTenureMonths,
  createDefaultClient360,
  isPerkActiveOnDate,
  resolveEffectiveLimits,
  suggestClientTier,
  togglePerkWithHistory,
  undoPerkHistoryEntry,
} from './client360Helpers';
import { SaaSClientRecord } from '../types/marketing';
import { StoreState } from '../types/store';

const FIXED_NOW_MS = new Date('2026-06-15T12:00:00Z').getTime();

function makeClient(overrides: Partial<SaaSClientRecord> = {}): SaaSClientRecord {
  return {
    id: 'cli_test_1',
    requestId: 'req_test_1',
    requestNumber: 'REQ-0001',
    storeName: 'متجر النور',
    contactName: 'أحمد علي',
    phone: '01001234567',
    whatsapp: '01001234567',
    email: 'noor@example.com',
    activity: 'سوبر ماركت',
    governorate: 'القاهرة',
    planId: 'plan_monthly',
    planName: 'الباقة الشهرية',
    licensePlan: 'monthly',
    maxUsers: 5,
    maxBranches: 2,
    trialDays: 14,
    startDate: '2026-01-01',
    endDate: '2026-07-01',
    status: 'active',
    approvalStatus: 'approved',
    notes: '',
    createdAt: '2026-01-01T10:00:00Z',
    updatedAt: '2026-06-14T10:00:00Z',
    ...overrides,
  };
}

test('computeTenureMonths calculates whole months accurately', () => {
  assert.equal(computeTenureMonths('2026-01-01', FIXED_NOW_MS), 5);
  assert.equal(computeTenureMonths('2025-06-01', FIXED_NOW_MS), 12);
  assert.equal(computeTenureMonths('invalid', FIXED_NOW_MS), 0);
});

test('computeClientBillingSummary handles percent, fixed, expired discounts and overdue policy', () => {
  const client = makeClient();
  const base = createDefaultClient360(client, FIXED_NOW_MS);

  // 20% discount active + partial payment + overdue
  const withPercent = {
    ...base,
    billing: {
      ...base.billing,
      agreedPackagePrice: 1000,
      discount: { type: 'percent' as const, value: 20, expiresAt: '2026-08-01' },
      nextDueDate: '2026-06-01',
      payments: [
        {
          id: 'p1',
          date: '2026-06-02',
          amount: 300,
          method: 'vodafone_cash' as const,
          referenceNumber: 'VC-100',
          note: '',
          createdAt: '2026-06-02T10:00:00Z',
          createdBy: 'owner',
        },
      ],
      overduePolicy: {
        notifyAfterDays: 3,
        autoLockEnabled: true,
        autoLockAfterDays: 10,
      },
    },
  };
  const s1 = computeClientBillingSummary(withPercent, FIXED_NOW_MS);
  assert.equal(s1.discountAmount, 200);
  assert.equal(s1.netSubscriptionTotal, 800);
  assert.equal(s1.totalPaid, 300);
  assert.equal(s1.remainingDue, 500);
  assert.equal(s1.overdueDays, 14);
  assert.equal(s1.isOverdue, true);
  assert.equal(s1.shouldNotifyOverdue, true);
  assert.equal(s1.shouldAutoLockOverdue, true);

  // Expired fixed discount should be ignored
  const withExpired = {
    ...withPercent,
    billing: {
      ...withPercent.billing,
      discount: { type: 'fixed' as const, value: 250, expiresAt: '2026-05-01' },
    },
  };
  const s2 = computeClientBillingSummary(withExpired, FIXED_NOW_MS);
  assert.equal(s2.discountAmount, 0);
  assert.equal(s2.netSubscriptionTotal, 1000);
  assert.equal(s2.remainingDue, 700);
});

test('computeClientHealthScore and suggestClientTier detect risk, vip, trial, and delinquent', () => {
  const client = makeClient({ startDate: '2025-10-01', updatedAt: '2026-06-14T10:00:00Z' });
  const rec = createDefaultClient360(client, FIXED_NOW_MS);
  rec.billing.agreedPackagePrice = 1000;
  rec.billing.nextDueDate = '2026-07-01';
  rec.billing.payments = [
    {
      id: 'p1',
      date: '2026-06-01',
      amount: 3500,
      method: 'instapay',
      referenceNumber: 'IP-1',
      note: '',
      createdAt: '2026-06-01T10:00:00Z',
      createdBy: 'owner',
    },
  ];
  rec.billing.renewals = [
    { id: 'r1', date: '2026-01-01', durationDays: 30, amount: 1000 },
    { id: 'r2', date: '2026-03-01', durationDays: 30, amount: 1000 },
    { id: 'r3', date: '2026-05-01', durationDays: 30, amount: 500 },
  ];
  rec.usage = {
    productsCount: 100,
    invoicesTotal: 300,
    invoicesThisMonth: 80,
    customersCount: 50,
    suppliersCount: 10,
    movementsCount: 40,
    usersCount: 4,
    branchesCount: 2,
    warehousesCount: 2,
    attachmentsCount: 5,
    attachmentsMb: 0.6,
    estimatedDbMb: 1.5,
    monthlyReads: 10000,
    monthlyWrites: 600,
    lastActivityAt: '2026-06-14T10:00:00Z',
    loginsLast14Days: 20,
    dailyActivity30d: [],
    topScreens: [],
    peakHourLabel: '12:00 م',
    updatedAt: '2026-06-14T10:00:00Z',
  };

  const healthVip = computeClientHealthScore(client, rec, FIXED_NOW_MS);
  assert.ok(healthVip.score >= 85);
  assert.equal(healthVip.isAtRiskInactive14d, false);
  assert.equal(suggestClientTier(client, rec, FIXED_NOW_MS), 'vip');

  // Inactive >= 14 days
  const inactiveRec = {
    ...rec,
    usage: { ...rec.usage, lastActivityAt: '2026-05-20T10:00:00Z' },
  };
  const healthRisk = computeClientHealthScore(client, inactiveRec, FIXED_NOW_MS);
  assert.equal(healthRisk.isAtRiskInactive14d, true);
  assert.equal(suggestClientTier(client, inactiveRec, FIXED_NOW_MS), 'at_risk');

  // Delinquent
  const delinqRec = {
    ...rec,
    billing: { ...rec.billing, nextDueDate: '2026-05-01', payments: [] },
  };
  assert.equal(suggestClientTier(client, delinqRec, FIXED_NOW_MS), 'delinquent');

  // Trial
  const trialClient = makeClient({ licensePlan: 'trial' });
  const trialRec = createDefaultClient360(trialClient, FIXED_NOW_MS);
  assert.equal(suggestClientTier(trialClient, trialRec, FIXED_NOW_MS), 'trial');
});

test('isPerkActiveOnDate and resolveEffectiveLimits respect dates, overrides, and boosts', () => {
  const client = makeClient({ maxUsers: 5, maxBranches: 2 });
  const rec = createDefaultClient360(client, FIXED_NOW_MS);
  rec.overrideMaxUsers = 8;
  rec.perks.boost_users = {
    key: 'boost_users',
    enabled: true,
    startDate: '2026-06-01',
    endDate: '2026-06-30',
    boostValue: 4,
  };
  rec.perks.boost_branches = {
    key: 'boost_branches',
    enabled: true,
    startDate: '2026-05-01',
    endDate: '2026-05-31', // expired
    boostValue: 3,
  };

  assert.equal(isPerkActiveOnDate(rec.perks.boost_users, '2026-06-15'), true);
  assert.equal(isPerkActiveOnDate(rec.perks.boost_branches, '2026-06-15'), false);

  const limits = resolveEffectiveLimits(client, rec, FIXED_NOW_MS);
  assert.equal(limits.maxUsers, 12); // override 8 + active boost 4
  assert.equal(limits.maxBranches, 2); // expired boost ignored
});

test('computeClientUsageFromStore extracts strictly non-financial counts only', () => {
  const mockStore = {
    products: [
      { id: 'p1', imageUrl: 'https://x/a.png', price: 99999, cost: 50000 },
      { id: 'p2', price: 1000, cost: 200 },
    ],
    invoices: [
      { id: 'i1', createdAt: '2026-06-10T10:00:00Z', total: 123456, profit: 45678 },
      { id: 'i2', createdAt: '2026-05-01T10:00:00Z', total: 55555, profit: 11111 },
    ],
    customers: [
      { id: 'c1', type: 'retail', balance: 77777 },
      { id: 's1', type: 'supplier', balance: 88888 },
    ],
    treasuryTransactions: [{ id: 't1', amount: 999999 }],
    stockTransfers: [],
    purchaseInvoices: [],
    branches: [{ id: 'b1' }, { id: 'b2' }],
    warehouses: [{ id: 'w1' }],
  } as unknown as StoreState;

  const usage = computeClientUsageFromStore(mockStore, 3, FIXED_NOW_MS);
  assert.equal(usage.productsCount, 2);
  assert.equal(usage.invoicesTotal, 2);
  assert.equal(usage.invoicesThisMonth, 1);
  assert.equal(usage.customersCount, 1);
  assert.equal(usage.suppliersCount, 1);
  assert.equal(usage.movementsCount, 1);
  assert.equal(usage.attachmentsCount, 1);

  const serialized = JSON.stringify(usage);
  assert.equal(serialized.includes('123456'), false);
  assert.equal(serialized.includes('45678'), false);
  assert.equal(serialized.includes('77777'), false);
  assert.equal(serialized.includes('88888'), false);
  assert.equal(serialized.includes('999999'), false);
});

test('computeClientMonthlyFirebaseCostEgp and computeClientProfitMargin compute accurately', () => {
  const client = makeClient();
  const rec = createDefaultClient360(client, FIXED_NOW_MS);
  rec.billing.agreedPackagePrice = 1200;
  rec.billing.billingCycle = 'yearly';
  const usage = {
    estimatedDbMb: 1024, // 1 GB
    monthlyReads: 100000,
    monthlyWrites: 100000,
  } as any;
  const pricing = {
    readPer100kUsd: 0.06,
    writePer100kUsd: 0.18,
    storagePerGbUsd: 0.18,
    usdToEgp: 50,
  };
  const cost = computeClientMonthlyFirebaseCostEgp(usage, pricing);
  assert.equal(cost, 21); // (0.06 + 0.18 + 0.18) * 50 = 21
  const margin = computeClientProfitMargin(rec, usage, pricing);
  assert.equal(margin.monthlyRevenueEgp, 100); // 1200 / 12
  assert.equal(margin.monthlyCostEgp, 21);
  assert.equal(margin.monthlyProfitEgp, 79);
  assert.equal(margin.marginPercent, 79);
});

test('buildTenantPerksProjection strictly strips owner-only sensitive fields', () => {
  const client = makeClient();
  const rec = createDefaultClient360(client, FIXED_NOW_MS);
  rec.tier = 'delinquent';
  rec.privateNotes = 'ملاحظة سرية جداً';
  rec.perks.vip_badge = { key: 'vip_badge', enabled: true };
  rec.billing.payments = [
    {
      id: 'pay1',
      date: '2026-06-05',
      amount: 350,
      method: 'cash',
      referenceNumber: 'REF-1',
      note: 'ملاحظة مالية داخلية',
      createdAt: '2026-06-05T10:00:00Z',
      createdBy: 'owner',
    },
  ];
  const proj = buildTenantPerksProjection(
    client,
    rec,
    FIXED_NOW_MS,
    'تم تفعيل ميزة جديدة لحسابك'
  );
  assert.equal(proj.showVipBadge, true);
  assert.deepEqual(proj.activePerkKeys, ['vip_badge']);
  assert.equal(proj.paidPayments.length, 1);

  const raw = proj as unknown as Record<string, unknown>;
  assert.equal('tier' in raw, false);
  assert.equal('privateNotes' in raw, false);
  assert.equal('remainingDue' in raw, false);
  assert.equal('billing' in raw, false);
  assert.equal('tasks' in raw, false);
  assert.equal('note' in proj.paidPayments[0], false);
  assert.equal(JSON.stringify(proj).includes('ملاحظة سرية جداً'), false);
});

test('togglePerkWithHistory and undoPerkHistoryEntry revert cleanly', () => {
  const rec = createDefaultClient360(makeClient(), FIXED_NOW_MS);
  const { updatedRecord, entry } = togglePerkWithHistory(
    rec,
    'module_delivery',
    { enabled: true, endDate: '2026-12-31' },
    'المالك',
    FIXED_NOW_MS
  );
  assert.equal(updatedRecord.perks.module_delivery.enabled, true);
  assert.equal(updatedRecord.perks.module_delivery.endDate, '2026-12-31');
  assert.equal(updatedRecord.perkHistory.length, 1);

  const reverted = undoPerkHistoryEntry(updatedRecord, entry.id, FIXED_NOW_MS + 1000);
  assert.ok(reverted);
  assert.equal(reverted!.perks.module_delivery.enabled, false);
  assert.equal(reverted!.perkHistory[0].undone, true);
});

test('computeOwnerFinancialOverview aggregates totals, overdue list, and top clients', () => {
  const c1 = makeClient({ id: 'c1', storeName: 'المتحدة' });
  const c2 = makeClient({ id: 'c2', storeName: 'النور' });
  const r1 = createDefaultClient360(c1, FIXED_NOW_MS);
  r1.billing.agreedPackagePrice = 1000;
  r1.billing.nextDueDate = '2026-07-01';
  r1.billing.payments = [
    {
      id: 'p1',
      date: '2026-06-10',
      amount: 1000,
      method: 'cash',
      referenceNumber: '',
      note: '',
      createdAt: '2026-06-10T10:00:00Z',
      createdBy: 'owner',
    },
  ];
  const r2 = createDefaultClient360(c2, FIXED_NOW_MS);
  r2.billing.agreedPackagePrice = 500;
  r2.billing.nextDueDate = '2026-06-01';
  r2.billing.payments = [];

  const overview = computeOwnerFinancialOverview([c1, c2], { c1: r1, c2: r2 }, FIXED_NOW_MS);
  assert.equal(overview.totalRevenue, 1500);
  assert.equal(overview.totalCollected, 1000);
  assert.equal(overview.totalDue, 500);
  assert.equal(overview.monthlyRevenue, 1000);
  assert.equal(overview.overdueClients.length, 1);
  assert.equal(overview.overdueClients[0].client.id, 'c2');
  assert.equal(overview.topClients[0].client.id, 'c1');
});
