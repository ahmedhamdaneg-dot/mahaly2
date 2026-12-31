import assert from 'node:assert/strict';
import {
  buildEmployeeWhatsAppMessage,
  buildInternalEmployeeEmail,
  buildMinimalPermissionOverrides,
  buildMinimalSpecialOverrides,
  canAssignRole,
  countCustomUserPermissionOverrides,
  DEFAULT_REMEMBER_ME_DAYS,
  evaluatePasswordStrength,
  extractTenantIdFromInternalEmail,
  formatUserIdentityLabel,
  generateStrongPassword,
  getDefaultSpecialPermissions,
  getEffectiveRememberMeDays,
  hasCustomUserPermissions,
  isDeviceAllowedForUser,
  isInternalEmployeeEmail,
  isRememberMeDisabledForUserOrRole,
  isRememberMeExpired,
  isWithinWorkHours,
  resolveEffectivePagePermissions,
  resolveEffectiveSpecialPermissions,
} from './employeeSecurity';
import {
  isUsernameUniqueInTenant,
  normalizeUsername,
  validateUsernameFormat,
} from './loginAndSectors';
import { INITIAL_STORE_STATE } from '../data/seedData';
import type { CloudUser, StoreState } from '../types/store';

function runTest(name: string, fn: () => void): void {
  fn();
  console.log(`PASS: ${name}`);
}

// 1. Internal email generation, multi-tenant uniqueness, and UI hiding
runTest('internal email isolates same username across two tenants', () => {
  const emailA = buildInternalEmployeeEmail('cashier1', 'shop_a');
  const emailB = buildInternalEmployeeEmail('cashier1', 'shop_b');
  assert.equal(emailA, 'cashier1@shop0u0a.internal');
  assert.equal(emailB, 'cashier1@shop0u0b.internal');
  assert.notEqual(emailA, emailB);
  assert.equal(isInternalEmployeeEmail(emailA), true);
  assert.equal(extractTenantIdFromInternalEmail(emailA), 'shop_a');
  assert.equal(extractTenantIdFromInternalEmail(emailB), 'shop_b');
  assert.equal(isInternalEmployeeEmail('owner@gmail.com'), false);
  assert.equal(extractTenantIdFromInternalEmail('owner@gmail.com'), null);
});

runTest('UI identity label never leaks .internal email address', () => {
  const labelWithUser = formatUserIdentityLabel({
    email: 'ahmed@shop0u0a.internal',
    username: 'ahmed',
  });
  assert.equal(labelWithUser, '@ahmed');
  assert.equal(labelWithUser.includes('.internal'), false);

  const labelNoUser = formatUserIdentityLabel({
    email: 'ahmed@shop0u0a.internal',
  });
  assert.equal(labelNoUser.includes('.internal'), false);
  assert.equal(labelNoUser, 'حساب موظف');
});

runTest('username uniqueness works per tenant', () => {
  assert.equal(validateUsernameFormat('cashier_01').ok, true);
  assert.equal(normalizeUsername(' Cashier_01 '), 'cashier_01');
  const tenantAUsers = [
    { uid: 'u1', username: 'ahmed', email: 'ahmed@shop0u0a.internal', role: 'cashier' as const, active: true, fullName: 'أحمد' },
  ];
  assert.equal(isUsernameUniqueInTenant('ahmed', tenantAUsers, []), false);
  assert.equal(isUsernameUniqueInTenant('ahmed', tenantAUsers, [], 'u1'), true);
  assert.equal(isUsernameUniqueInTenant('sara', tenantAUsers, []), true);
});

// 2. Password strength & strong password generator
runTest('password strength evaluates weak vs strong passwords', () => {
  assert.equal(evaluatePasswordStrength('12345').ok, false);
  const weak = evaluatePasswordStrength('abcdefgh');
  assert.equal(weak.ok, true);
  assert.ok(weak.score <= 2);

  const strong = evaluatePasswordStrength('Store@2026!');
  assert.equal(strong.ok, true);
  assert.ok(strong.score >= 4);

  const generated = generateStrongPassword(12);
  assert.equal(generated.length, 12);
  assert.equal(evaluatePasswordStrength(generated).ok, true);
  assert.ok(evaluatePasswordStrength(generated).score >= 3);
});

// 3. Role privilege hierarchy (no upward escalation)
runTest('canAssignRole enforces privilege rank hierarchy', () => {
  assert.equal(canAssignRole('admin', 'admin'), true);
  assert.equal(canAssignRole('admin', 'accountant'), true);
  assert.equal(canAssignRole('admin', 'cashier'), true);
  assert.equal(canAssignRole('accountant', 'admin'), false);
  assert.equal(canAssignRole('cashier', 'accountant'), false);
  assert.equal(canAssignRole('cashier', 'cashier'), true);
});

// 4. Work hours (normal & overnight & disallowed weekday)
runTest('isWithinWorkHours enforces shift schedule and weekdays', () => {
  const dayShift = {
    enabled: true,
    startTime: '09:00',
    endTime: '17:00',
    days: [0, 1, 2, 3, 4], // Sun-Thu
  };
  // Monday 10:30 local
  assert.equal(isWithinWorkHours(dayShift, new Date(2026, 0, 5, 10, 30)).allowed, true);
  // Monday 20:00 local
  assert.equal(isWithinWorkHours(dayShift, new Date(2026, 0, 5, 20, 0)).allowed, false);
  // Friday 11:00 local (day 5 not allowed)
  assert.equal(isWithinWorkHours(dayShift, new Date(2026, 0, 9, 11, 0)).allowed, false);

  const nightShift = {
    enabled: true,
    startTime: '22:00',
    endTime: '06:00',
    days: [0, 1, 2, 3, 4, 5, 6],
  };
  assert.equal(isWithinWorkHours(nightShift, new Date(2026, 0, 5, 23, 30)).allowed, true);
  assert.equal(isWithinWorkHours(nightShift, new Date(2026, 0, 5, 2, 15)).allowed, true);
  assert.equal(isWithinWorkHours(nightShift, new Date(2026, 0, 5, 12, 0)).allowed, false);
});

// 5. Device binding
runTest('isDeviceAllowedForUser permits empty list and blocks unknown devices', () => {
  assert.equal(isDeviceAllowedForUser([], 'dev-1'), true);
  assert.equal(isDeviceAllowedForUser(undefined, 'dev-1'), true);
  assert.equal(isDeviceAllowedForUser(['dev-1', 'dev-2'], 'dev-2'), true);
  assert.equal(isDeviceAllowedForUser(['dev-1'], 'dev-99'), false);
});

// 6. Remember-me policy, expiry, owner cap clamping
runTest('remember-me days clamping, expiry, and role disable work', () => {
  assert.equal(getEffectiveRememberMeDays(undefined, undefined), DEFAULT_REMEMBER_ME_DAYS);
  assert.equal(getEffectiveRememberMeDays(45, 30), 30);
  assert.equal(getEffectiveRememberMeDays(7, 30), 7);
  assert.equal(getEffectiveRememberMeDays(0, 30), DEFAULT_REMEMBER_ME_DAYS);
  assert.equal(getEffectiveRememberMeDays(14, 5), 5);

  const nowMs = Date.now();
  assert.equal(
    isRememberMeExpired(
      {
        enabled: true,
        shopCode: 'shop_a',
        username: 'ahmed',
        savedAtMs: nowMs - 1000,
        expiresAtMs: nowMs + 10000,
      },
      nowMs
    ),
    false
  );
  assert.equal(
    isRememberMeExpired(
      {
        enabled: true,
        shopCode: 'shop_a',
        username: 'ahmed',
        savedAtMs: nowMs - 20000,
        expiresAtMs: nowMs - 1000,
      },
      nowMs
    ),
    true
  );

  const cashierUser: CloudUser = {
    uid: 'u-cashier',
    email: 'c1@shop0u0a.internal',
    username: 'c1',
    fullName: 'كاشير ١',
    role: 'cashier',
    active: true,
  };
  assert.equal(
    isRememberMeDisabledForUserOrRole(cashierUser, {
      rememberMeDisabledRoles: ['cashier'],
    }),
    true
  );
  assert.equal(
    isRememberMeDisabledForUserOrRole(cashierUser, {
      rememberMeDisabledRoles: ['warehouse'],
    }),
    false
  );
});

// 7. Special permissions & page permissions (cashier restrictions + custom role + overrides)
runTest('cashier default special permissions block cost/profits/users', () => {
  const cashierDefaults = getDefaultSpecialPermissions('cashier');
  assert.equal(cashierDefaults.viewCostPrice, false);
  assert.equal(cashierDefaults.viewProfits, false);
  assert.equal(cashierDefaults.sellBelowCost, false);
  assert.equal(cashierDefaults.deleteInvoice, false);

  const store: StoreState = {
    ...INITIAL_STORE_STATE,
    settings: {
      ...INITIAL_STORE_STATE.settings,
      customRoles: [
        {
          id: 'role_senior_cashier',
          name: 'كاشير أول',
          baseRole: 'cashier',
          specialPermissions: {
            ...cashierDefaults,
            maxDiscountPercent: 20,
            editSellPrice: true,
          },
          permissions: {},
          createdAt: new Date().toISOString(),
        },
      ],
    },
  };

  const seniorCashier: CloudUser = {
    uid: 'u-senior',
    email: 'sc@shop0u0a.internal',
    username: 'sc',
    fullName: 'كاشير أول',
    role: 'cashier',
    customRoleId: 'role_senior_cashier',
    specialPermissions: { maxDiscountPercent: 25 },
    permissionOverrides: { users: { view: false, create: false, edit: false, delete: false } },
    active: true,
  };

  const special = resolveEffectiveSpecialPermissions(seniorCashier, store);
  assert.equal(special.viewCostPrice, false);
  assert.equal(special.viewProfits, false);
  assert.equal(special.maxDiscountPercent, 25);
  assert.equal(special.editSellPrice, true);

  const pages = resolveEffectivePagePermissions(seniorCashier, store);
  assert.ok(pages);
  assert.equal(pages.users.view, false);
  assert.equal(pages.profitLoss.view, false);
});

// 8. WhatsApp credentials message builder
runTest('buildEmployeeWhatsAppMessage includes shop URL, username, and temp password', () => {
  const msg = buildEmployeeWhatsAppMessage({
    storeName: 'متجر النور',
    fullName: 'محمد علي',
    username: 'mohamed',
    tempPassword: 'Temp@2026!',
    shopCode: 'shop_noor',
    appUrl: 'https://example.com',
  });
  assert.equal(msg.includes('https://example.com?shop=shop_noor'), true);
  assert.equal(msg.includes('mohamed'), true);
  assert.equal(msg.includes('Temp@2026!'), true);
  assert.equal(msg.includes('.internal'), false);
});

// 9. Per-user custom permissions isolate two cashiers in the same role
runTest('minimal permission overrides apply strictly per user without affecting peers in the same role', () => {
  const baseCashier = INITIAL_STORE_STATE.rolePermissions.cashier;
  assert.equal(Boolean(baseCashier.profitLoss?.view), false);
  const draftCashier = {
    ...baseCashier,
    profitLoss: { view: true, create: false, edit: false, delete: false },
    reports: { view: true, create: true, edit: false, delete: false },
  };
  const diff = buildMinimalPermissionOverrides(baseCashier, draftCashier);
  assert.deepEqual(diff.profitLoss, { view: true });
  assert.equal(diff.pos, undefined);

  const baseSpec = getDefaultSpecialPermissions('cashier');
  const draftSpec = { ...baseSpec, viewCostPrice: true, maxDiscountPercent: 15 };
  const specDiff = buildMinimalSpecialOverrides(baseSpec, draftSpec);
  assert.deepEqual(specDiff, { viewCostPrice: true, maxDiscountPercent: 15 });

  const regularCashier: CloudUser = {
    uid: 'cashier_regular',
    email: 'c1@shop.internal',
    fullName: 'كاشير عادي',
    role: 'cashier',
    active: true,
  };
  const seniorCashier: CloudUser = {
    uid: 'cashier_senior',
    email: 'c2@shop.internal',
    fullName: 'احمد حمدان',
    role: 'cashier',
    active: true,
    permissionOverrides: diff,
    specialPermissions: specDiff,
  };

  assert.equal(hasCustomUserPermissions(regularCashier), false);
  assert.equal(hasCustomUserPermissions(seniorCashier), true);
  assert.equal(countCustomUserPermissionOverrides(seniorCashier).screens, Object.keys(diff).length);
  assert.equal(countCustomUserPermissionOverrides(seniorCashier).special, 2);

  const regularPages = resolveEffectivePagePermissions(regularCashier, INITIAL_STORE_STATE);
  const seniorPages = resolveEffectivePagePermissions(seniorCashier, INITIAL_STORE_STATE);
  assert.equal(Boolean(regularPages?.profitLoss.view), false);
  assert.equal(seniorPages?.profitLoss.view, true);

  const regularSpec = resolveEffectiveSpecialPermissions(regularCashier, INITIAL_STORE_STATE);
  const seniorSpec = resolveEffectiveSpecialPermissions(seniorCashier, INITIAL_STORE_STATE);
  assert.equal(regularSpec.viewCostPrice, false);
  assert.equal(seniorSpec.viewCostPrice, true);
  assert.equal(seniorSpec.maxDiscountPercent, 15);
});

console.log('ALL EMPLOYEE SECURITY TESTS PASSED!');
