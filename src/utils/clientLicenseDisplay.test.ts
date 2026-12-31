import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LicenseConfig } from '../types/platform';
import { TenantStatusProjection } from '../types/marketing';
import {
  evaluateLicenseStatus,
  PLAN_LABELS_AR,
  resolveEffectiveClientLicense,
  resolveSubscriptionPlanDisplayLabel,
  SUBSCRIPTION_LOADING_LABEL_AR,
} from './platformControl';

const PLATFORM_DEFAULT_TRIAL_LICENSE: LicenseConfig = {
  licenseKey: 'TEST-KEY',
  plan: 'trial',
  customerName: 'منصة المخزن الشامل',
  startDate: '2026-12-01',
  endDate: '2026-12-15',
  graceDays: 3,
  maxUsers: 15,
  maxBranches: 5,
  suspended: false,
  suspendReason: 'تعليق المنصة التجريبي',
  expiredActionMode: 'full_lock',
  alertDays: [30, 15, 7, 3, 2, 1],
  urgentDays: 3,
  customWarningMessage: '',
  renewalsHistory: [],
};

const NOW_MS = Date.parse('2026-12-27T10:00:00.000Z');

describe('Phase 47: client license single-source display & plan labels', () => {
  it('shows اشتراك سنوي and ~360 days for yearly client even when platformControl.license is trial', () => {
    const status: TenantStatusProjection = {
      tenantId: 'cli_yearly',
      approvalStatus: 'approved',
      licensePlan: 'yearly',
      startDate: '2026-12-22',
      endDate: '2027-12-22',
      graceDays: 7,
      suspended: false,
      updatedAt: '2026-12-27T08:00:00.000Z',
    };

    const resolved = resolveEffectiveClientLicense({
      isOwnerSuperAdmin: false,
      platformLicense: PLATFORM_DEFAULT_TRIAL_LICENSE,
      tenantStatus: status,
      tenantStatusLoaded: true,
    });
    const evaluated = evaluateLicenseStatus(resolved.license, NOW_MS);

    assert.equal(resolved.isLoading, false);
    assert.equal(resolved.hasVerifiedPlan, true);
    assert.equal(resolved.planLabel, 'اشتراك سنوي');
    assert.equal(resolved.license.plan, 'yearly');
    assert.equal(resolved.license.startDate, '2026-12-22');
    assert.equal(resolved.license.endDate, '2027-12-22');
    assert.equal(resolved.license.graceDays, 7);
    assert.equal(evaluated.daysRemaining, 360);
    assert.equal(evaluated.status, 'active');
  });

  it('shows فترة تجربة and exact remaining days for trial client', () => {
    const status: TenantStatusProjection = {
      tenantId: 'cli_trial',
      approvalStatus: 'approved',
      licensePlan: 'trial',
      startDate: '2026-12-27',
      endDate: '2027-01-10',
      graceDays: 2,
      suspended: false,
      updatedAt: '2026-12-27T08:00:00.000Z',
    };

    const resolved = resolveEffectiveClientLicense({
      isOwnerSuperAdmin: false,
      platformLicense: { ...PLATFORM_DEFAULT_TRIAL_LICENSE, plan: 'yearly' },
      tenantStatus: status,
      tenantStatusLoaded: true,
    });
    const evaluated = evaluateLicenseStatus(resolved.license, NOW_MS);

    assert.equal(resolved.planLabel, 'فترة تجربة');
    assert.equal(evaluated.daysRemaining, 14);
    assert.equal(resolved.license.graceDays, 2);
  });

  it('shows اشتراك دائم with null remaining days for lifetime client', () => {
    const status: TenantStatusProjection = {
      tenantId: 'cli_life',
      approvalStatus: 'approved',
      licensePlan: 'lifetime',
      startDate: '2026-01-01',
      endDate: '2099-12-31',
      graceDays: 0,
      suspended: false,
      updatedAt: '2026-12-27T08:00:00.000Z',
    };

    const resolved = resolveEffectiveClientLicense({
      isOwnerSuperAdmin: false,
      platformLicense: PLATFORM_DEFAULT_TRIAL_LICENSE,
      tenantStatus: status,
      tenantStatusLoaded: true,
    });
    const evaluated = evaluateLicenseStatus(resolved.license, NOW_MS);

    assert.equal(resolved.planLabel, 'اشتراك دائم');
    assert.equal(evaluated.daysRemaining, null);
    assert.equal(evaluated.status, 'active');
  });

  it('supports canonical labels for monthly and 3-month (quarterly) plans', () => {
    assert.equal(PLAN_LABELS_AR.trial, 'فترة تجربة');
    assert.equal(PLAN_LABELS_AR.monthly, 'اشتراك شهري');
    assert.equal(PLAN_LABELS_AR.yearly, 'اشتراك سنوي');
    assert.equal(PLAN_LABELS_AR.lifetime, 'اشتراك دائم');
    assert.equal(resolveSubscriptionPlanDisplayLabel('monthly', 'اشتراك 3 أشهر'), 'اشتراك 3 أشهر');
    assert.equal(resolveSubscriptionPlanDisplayLabel('monthly', 'باقة ربع سنوية'), 'اشتراك 3 أشهر');
    assert.equal(resolveSubscriptionPlanDisplayLabel('monthly', 'باقة شهرية'), 'اشتراك شهري');
  });

  it('updates client label immediately when owner switches plan from trial to yearly to lifetime', () => {
    const base: TenantStatusProjection = {
      tenantId: 'cli_switch',
      approvalStatus: 'approved',
      licensePlan: 'trial',
      startDate: '2026-12-27',
      endDate: '2027-01-10',
      graceDays: 5,
      suspended: false,
      updatedAt: '2026-12-27T08:00:00.000Z',
    };

    const step1 = resolveEffectiveClientLicense({
      isOwnerSuperAdmin: false,
      platformLicense: PLATFORM_DEFAULT_TRIAL_LICENSE,
      tenantStatus: base,
      tenantStatusLoaded: true,
    });
    assert.equal(step1.planLabel, 'فترة تجربة');

    const step2 = resolveEffectiveClientLicense({
      isOwnerSuperAdmin: false,
      platformLicense: PLATFORM_DEFAULT_TRIAL_LICENSE,
      tenantStatus: { ...base, licensePlan: 'yearly', endDate: '2027-12-27' },
      tenantStatusLoaded: true,
    });
    assert.equal(step2.planLabel, 'اشتراك سنوي');
    assert.equal(evaluateLicenseStatus(step2.license, NOW_MS).daysRemaining, 365);

    const step3 = resolveEffectiveClientLicense({
      isOwnerSuperAdmin: false,
      platformLicense: PLATFORM_DEFAULT_TRIAL_LICENSE,
      tenantStatus: { ...base, licensePlan: 'lifetime', endDate: '2099-12-31' },
      tenantStatusLoaded: true,
    });
    assert.equal(step3.planLabel, 'اشتراك دائم');
    assert.equal(evaluateLicenseStatus(step3.license, NOW_MS).daysRemaining, null);
  });

  it('shows جاري التحقق instead of platform default when client status is loading or unverified', () => {
    const loadingRes = resolveEffectiveClientLicense({
      isOwnerSuperAdmin: false,
      platformLicense: PLATFORM_DEFAULT_TRIAL_LICENSE,
      tenantStatus: null,
      tenantStatusLoaded: false,
    });
    assert.equal(loadingRes.isLoading, true);
    assert.equal(loadingRes.hasVerifiedPlan, false);
    assert.equal(loadingRes.planLabel, SUBSCRIPTION_LOADING_LABEL_AR);

    const missingPlanRes = resolveEffectiveClientLicense({
      isOwnerSuperAdmin: false,
      platformLicense: PLATFORM_DEFAULT_TRIAL_LICENSE,
      tenantStatus: {
        tenantId: 'cli_no_plan',
        approvalStatus: 'approved',
        updatedAt: '2026-12-27T08:00:00.000Z',
      },
      tenantStatusLoaded: true,
    });
    assert.equal(missingPlanRes.hasVerifiedPlan, false);
    assert.equal(missingPlanRes.planLabel, SUBSCRIPTION_LOADING_LABEL_AR);
  });

  it('uses client blockedReason (never platform suspendReason) and leaves owner unaffected', () => {
    const suspendedClient = resolveEffectiveClientLicense({
      isOwnerSuperAdmin: false,
      platformLicense: PLATFORM_DEFAULT_TRIAL_LICENSE,
      tenantStatus: {
        tenantId: 'cli_susp',
        approvalStatus: 'approved',
        licensePlan: 'yearly',
        startDate: '2026-01-01',
        endDate: '2027-01-01',
        graceDays: 7,
        suspended: true,
        blockedReason: 'تأخر سداد الاشتراك السنوي',
        updatedAt: '2026-12-27T08:00:00.000Z',
      },
      tenantStatusLoaded: true,
    });
    assert.equal(suspendedClient.suspendReason, 'تأخر سداد الاشتراك السنوي');
    assert.equal(suspendedClient.license.suspendReason, 'تأخر سداد الاشتراك السنوي');

    const ownerRes = resolveEffectiveClientLicense({
      isOwnerSuperAdmin: true,
      platformLicense: PLATFORM_DEFAULT_TRIAL_LICENSE,
      tenantStatus: null,
      tenantStatusLoaded: false,
    });
    assert.equal(ownerRes.isLoading, false);
    assert.equal(ownerRes.hasVerifiedPlan, true);
    assert.equal(ownerRes.license, PLATFORM_DEFAULT_TRIAL_LICENSE);
  });
});
