import assert from 'node:assert/strict';
import {
  canOwnerWriteDuringImpersonation,
  createImpersonationSession,
  getDefaultTenantProfileExtras,
  getImpersonationRemainingMinutes,
  getViewportContainerWidthClass,
  isImpersonationIdleExpired,
  OWNER_IMPERSONATION_IDLE_MS,
  resolveImpersonatedUser,
  SUPPORT_ACTOR_LABEL,
} from './impersonation';
import { resolveEffectivePagePermissions, resolveEffectiveSpecialPermissions } from './employeeSecurity';
import { INITIAL_STORE_STATE } from '../data/seedData';
import type { SaaSClientRecord } from '../types/marketing';
import type { CloudUser } from '../types/store';

function runTest(name: string, fn: () => void): void {
  fn();
  console.log(`PASS: ${name}`);
}

const CLIENT_A: SaaSClientRecord = {
  id: 'shop_alpha',
  requestId: 'r1',
  requestNumber: 'REQ-101',
  storeName: 'متجر ألفا',
  contactName: 'أحمد',
  phone: '01000000001',
  whatsapp: '01000000001',
  email: 'alpha@example.com',
  governorate: 'القاهرة',
  activity: 'مواد بناء',
  planId: 'monthly',
  planName: 'الباقة الشهرية',
  licensePlan: 'monthly',
  maxUsers: 5,
  maxBranches: 2,
  trialDays: 14,
  startDate: '2026-01-01',
  endDate: '2026-12-31',
  status: 'active',
  notes: '',
  createdAt: '2026-01-01T00:00:00.000Z',
};

const CLIENT_B: SaaSClientRecord = {
  ...CLIENT_A,
  id: 'shop_beta',
  requestId: 'r2',
  requestNumber: 'REQ-102',
  storeName: 'متجر بيتا',
  contactName: 'سارة',
};

const TENANT_USERS: CloudUser[] = [
  {
    uid: 'emp_beta_cashier',
    email: 'mona@shop0u0beta.internal',
    username: 'mona',
    fullName: 'منى كاشير',
    role: 'cashier',
    active: true,
    tenantId: 'shop_beta',
  },
];

runTest('entering two different clients keeps tenantStoreId isolated', () => {
  const sA = createImpersonationSession(CLIENT_A, 'preview', 1000);
  const sB = createImpersonationSession(CLIENT_B, 'preview', 1000);
  assert.equal(sA.tenantStoreId, 'shop_alpha');
  assert.equal(sB.tenantStoreId, 'shop_beta');
  assert.notEqual(sA.tenantStoreId, sB.tenantStoreId);
  assert.equal(sA.mode, 'preview');
  assert.equal(sA.confirmedSetupWrite, false);
});

runTest('preview mode strictly blocks ALL mutations without changing data', () => {
  const s = createImpersonationSession(CLIENT_A, 'preview');
  const check = canOwnerWriteDuringImpersonation(s);
  assert.equal(check.allowed, false);
  assert.equal(check.reason, 'preview_readonly');
});

runTest('setup mode requires first-edit confirmation then allows writes', () => {
  const s = createImpersonationSession(CLIENT_A, 'setup');
  const before = canOwnerWriteDuringImpersonation(s);
  assert.equal(before.allowed, false);
  assert.equal(before.reason, 'needs_confirmation');

  const confirmed = { ...s, confirmedSetupWrite: true };
  const after = canOwnerWriteDuringImpersonation(confirmed);
  assert.equal(after.allowed, true);
  assert.equal(after.reason, 'none');
});

runTest('support actor label shown to client admin is exactly "دعم فني"', () => {
  assert.equal(SUPPORT_ACTOR_LABEL, 'دعم فني');
});

runTest('view-as cashier enforces cashier permissions (no profits, no cost, no users)', () => {
  const s = { ...createImpersonationSession(CLIENT_B, 'preview'), viewAsRole: 'cashier' as const };
  const u = resolveImpersonatedUser(s, TENANT_USERS);
  assert.equal(u.role, 'cashier');
  assert.equal(u.tenantId, 'shop_beta');

  const special = resolveEffectiveSpecialPermissions(u, INITIAL_STORE_STATE);
  assert.equal(special.viewCostPrice, false);
  assert.equal(special.viewProfits, false);
  assert.equal(special.deleteInvoice, false);

  const pages = resolveEffectivePagePermissions(u, INITIAL_STORE_STATE);
  assert.ok(pages);
  assert.equal(pages.users.view, false);
  assert.equal(pages.profitLoss.view, false);
});

runTest('view-as specific employee resolves actual employee record', () => {
  const s = {
    ...createImpersonationSession(CLIENT_B, 'preview'),
    viewAsRole: 'cashier' as const,
    viewAsUserUid: 'emp_beta_cashier',
  };
  const u = resolveImpersonatedUser(s, TENANT_USERS);
  assert.equal(u.uid, 'emp_beta_cashier');
  assert.equal(u.fullName, 'منى كاشير');
});

runTest('idle auto-exit expires strictly after 30 minutes of inactivity', () => {
  const t0 = 1_700_000_000_000;
  const s = createImpersonationSession(CLIENT_A, 'preview', t0);
  assert.equal(OWNER_IMPERSONATION_IDLE_MS, 30 * 60 * 1000);
  assert.equal(isImpersonationIdleExpired(s, t0 + 29 * 60 * 1000), false);
  assert.equal(getImpersonationRemainingMinutes(s, t0 + 29 * 60 * 1000), 1);
  assert.equal(isImpersonationIdleExpired(s, t0 + 30 * 60 * 1000), true);
  assert.equal(getImpersonationRemainingMinutes(s, t0 + 35 * 60 * 1000), 0);
});

runTest('viewport preview returns correct width classes for mobile, tablet, desktop', () => {
  assert.equal(getViewportContainerWidthClass('mobile'), 'w-[390px] max-w-full');
  assert.equal(getViewportContainerWidthClass('tablet'), 'w-[768px] max-w-full');
  assert.equal(getViewportContainerWidthClass('desktop'), 'w-full');
});

runTest('client profile extras initialize defaults without exposing passwords', () => {
  const extras = getDefaultTenantProfileExtras(CLIENT_A);
  assert.equal(extras.tenantId, 'shop_alpha');
  assert.equal(extras.limits.maxUsers, 5);
  assert.equal('password' in extras, false);
  assert.equal(extras.terminology.invoiceLabel, 'فاتورة مبيعات');
});

console.log('ALL PHASE 28-A IMPERSONATION TESTS PASSED!');
