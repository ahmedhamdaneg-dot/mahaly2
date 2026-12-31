import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInactiveContactUrl,
  buildOwnerDashboardSnapshot,
  buildQuickOverdueReminderUrl,
  buildRenewalReminderUrl,
  recordQuickPaymentOnClient360,
} from './ownerDashboard';
import { createDefaultClient360 } from './client360Helpers';
import { applyClientApprovalTransition } from './phase33OwnerHelpers';
import {
  SaaSClientRecord,
  SubscriptionRequestRecord,
} from '../types/marketing';
import { Client360Record } from '../types/client360';

const NOW_MS = new Date('2026-06-15T12:00:00Z').getTime();

function makeClient(overrides: Partial<SaaSClientRecord>): SaaSClientRecord {
  return {
    id: 'cli_default',
    requestId: 'req_1',
    requestNumber: 'REQ-1',
    storeName: 'متجر',
    contactName: 'مسؤول',
    phone: '01001234567',
    whatsapp: '01001234567',
    email: 'c@example.com',
    governorate: 'القاهرة',
    activity: 'تجزئة',
    planId: 'monthly',
    planName: 'الباقة الشهرية',
    licensePlan: 'monthly',
    maxUsers: 5,
    maxBranches: 2,
    trialDays: 14,
    startDate: '2026-01-01',
    endDate: '2026-07-10',
    status: 'active',
    approvalStatus: 'approved',
    notes: '',
    createdAt: '2026-01-01T10:00:00Z',
    updatedAt: '2026-06-14T10:00:00Z',
    ...overrides,
  };
}

function makeFixture() {
  const c1 = makeClient({
    id: 'c1',
    storeName: 'المتحدة',
    endDate: '2026-06-20', // 5 days remaining (<= 7d red badge!)
    createdAt: '2026-01-10T10:00:00Z',
  });
  const r1 = createDefaultClient360(c1, NOW_MS);
  r1.billing.agreedPackagePrice = 1000;
  r1.billing.nextDueDate = '2026-06-20';
  r1.billing.payments = [
    {
      id: 'p1',
      date: '2026-06-05',
      amount: 1000,
      method: 'instapay',
      referenceNumber: 'IP-1',
      note: '',
      createdAt: '2026-06-05T10:00:00Z',
      createdBy: 'owner',
    },
    {
      id: 'p2',
      date: '2026-05-05',
      amount: 500,
      method: 'cash',
      referenceNumber: '',
      note: '',
      createdAt: '2026-05-05T10:00:00Z',
      createdBy: 'owner',
    },
  ];

  const c2 = makeClient({
    id: 'c2',
    storeName: 'النور',
    endDate: '2026-07-05', // 20 days remaining (<= 30d)
    createdAt: '2026-06-01T10:00:00Z',
  });
  const r2 = createDefaultClient360(c2, NOW_MS);
  r2.billing.agreedPackagePrice = 800;
  r2.billing.nextDueDate = '2026-06-01'; // overdue 14d
  r2.billing.payments = [
    {
      id: 'p3',
      date: '2026-06-02',
      amount: 200,
      method: 'vodafone_cash',
      referenceNumber: 'VC-2',
      note: '',
      createdAt: '2026-06-02T10:00:00Z',
      createdBy: 'owner',
    },
  ];
  r2.usage = {
    productsCount: 10,
    invoicesTotal: 20,
    invoicesThisMonth: 5,
    customersCount: 5,
    suppliersCount: 2,
    movementsCount: 3,
    usersCount: 6, // 120% -> exceeded
    branchesCount: 1,
    warehousesCount: 1,
    attachmentsCount: 0,
    attachmentsMb: 0,
    estimatedDbMb: 0.4,
    monthlyReads: 10000,
    monthlyWrites: 1000,
    lastActivityAt: '2026-05-20T10:00:00Z', // 26d inactive
    loginsLast14Days: 0,
    dailyActivity30d: [],
    topScreens: [],
    peakHourLabel: '—',
    updatedAt: '2026-05-20T10:00:00Z',
  };

  const c3 = makeClient({
    id: 'c3',
    storeName: 'الفتح',
    endDate: '2026-08-01',
    approvalStatus: 'pending',
    createdAt: '2026-06-14T10:00:00Z',
  });
  const r3 = createDefaultClient360(c3, NOW_MS);
  r3.billing.agreedPackagePrice = 400;
  r3.billing.nextDueDate = '2026-07-01';

  const req1: SubscriptionRequestRecord = {
    id: 'req_new_1',
    requestNumber: 'REQ-100',
    storeName: 'متجر جديد',
    contactName: 'خالد',
    phone: '01112223334',
    whatsapp: '01112223334',
    email: 'khaled@example.com',
    governorate: 'الإسكندرية',
    activity: 'أدوات كهربائية',
    expectedUsers: 3,
    planId: 'monthly',
    planName: 'شهرية',
    notes: '',
    consentAccepted: true,
    status: 'new',
    ownerNotes: '',
    convertedClientId: '',
    createdAt: '2026-06-15T09:00:00Z',
    updatedAt: '2026-06-15T09:00:00Z',
  };

  const recordsMap: Record<string, Client360Record> = { c1: r1, c2: r2, c3: r3 };
  return { clients: [c1, c2, c3], recordsMap, requests: [req1] };
}

test('buildOwnerDashboardSnapshot matches manual calculations and includes 3 charts + actions', () => {
  const { clients, recordsMap, requests } = makeFixture();
  const snap = buildOwnerDashboardSnapshot({
    clients,
    recordsMap,
    subscriptionRequests: requests,
    ownerAuditLogs: [],
    preset: 'current_month',
    trustedNowMs: NOW_MS,
  });

  // Revenue: June = 1000 + 200 = 1200; May = 500 -> +140%
  assert.equal(snap.collectedTotal, 1200);
  assert.equal(snap.previousCollectedTotal, 500);
  assert.equal(snap.revenueChangePercent, 140);

  // Overdue: c2 (800 - 200 = 600, 14d)
  assert.equal(snap.overdueCount, 1);
  assert.equal(snap.overdueAmount, 600);

  // Expiring: 2 within 30d, 1 within 7d (c1 = 5d)
  assert.equal(snap.expiring30Count, 2);
  assert.equal(snap.expiring7Count, 1);

  // Pending clients = 1 (c3) + new public requests = 1
  assert.equal(snap.pendingClientsCount, 1);
  assert.equal(snap.newRequestsCount, 1);

  // Usage alerts & inactive 14d
  assert.equal(snap.usageAlerts80Count, 1);
  assert.equal(snap.usageAlerts100Count, 1);
  assert.equal(snap.inactive14dRows.length, 1);
  assert.equal(snap.inactive14dRows[0].clientId, 'c2');

  // 12-month revenue bars & client growth line
  assert.equal(snap.revenueLast12Months.length, 12);
  assert.equal(snap.clientGrowth12Months.length, 12);
  assert.ok(snap.clientsByStatus.length >= 1);
  assert.ok(snap.clientsByPlan.length >= 1);
  assert.ok(snap.recentActivities.length >= 4 && snap.recentActivities.length <= 10);
});

test('quick payment and instant approval immediately update Dashboard KPIs', () => {
  const { clients, recordsMap, requests } = makeFixture();
  const updatedR2 = recordQuickPaymentOnClient360({
    record: recordsMap.c2,
    amount: 600,
    method: 'vodafone_cash',
    referenceNumber: 'VC-PAY',
    note: 'سداد كامل',
    actor: 'ahmed.hamdan.eg@gmail.com',
    trustedNowMs: NOW_MS,
  });
  const approvedRes = applyClientApprovalTransition(clients[2], 'approved', {
    startMode: 'from_approval',
    reason: '',
    actor: 'ahmed.hamdan.eg@gmail.com',
    trustedNowMs: NOW_MS,
  });
  const nextClients = [clients[0], clients[1], approvedRes.updatedClient];
  const nextMap = { ...recordsMap, c2: updatedR2 };

  const after = buildOwnerDashboardSnapshot({
    clients: nextClients,
    recordsMap: nextMap,
    subscriptionRequests: requests,
    ownerAuditLogs: [],
    preset: 'current_month',
    trustedNowMs: NOW_MS,
  });

  assert.equal(after.collectedTotal, 1800); // 1200 + 600
  assert.equal(after.overdueCount, 0);
  assert.equal(after.overdueAmount, 0);
  assert.equal(after.pendingClientsCount, 0);
});

test('WhatsApp reminder, renewal, and inactive contact URLs format cleanly', () => {
  const { clients, recordsMap, requests } = makeFixture();
  const snap = buildOwnerDashboardSnapshot({
    clients,
    recordsMap,
    subscriptionRequests: requests,
    ownerAuditLogs: [],
    preset: 'previous_month',
    trustedNowMs: NOW_MS,
  });
  assert.equal(snap.collectedTotal, 500);

  const overdueUrl = buildQuickOverdueReminderUrl({
    clientId: 'c2',
    storeName: 'النور',
    contactName: 'أحمد',
    phone: '01001234567',
    whatsapp: '01001234567',
    remainingDue: 600,
    overdueDays: 14,
    lastPaymentDate: '2026-06-02',
    lastPaymentAmount: 200,
    planName: 'شهرية',
  });
  assert.ok(overdueUrl.startsWith('https://wa.me/201001234567?text='));

  const renewalUrl = buildRenewalReminderUrl('01001234567', 'المتحدة', 'محمد', 5, '2026-06-20', 1000);
  assert.ok(renewalUrl.startsWith('https://wa.me/201001234567?text='));

  const inactiveUrl = buildInactiveContactUrl('01001234567', 'النور', 'أحمد', 26);
  assert.ok(inactiveUrl.startsWith('https://wa.me/201001234567?text='));
});
