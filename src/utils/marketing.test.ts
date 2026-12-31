import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendDeviceSubmissionTimestamp,
  buildPlanWhatsAppUrl,
  checkDeviceRateLimit,
  convertRequestToClientRecord,
  DEFAULT_MARKETING_SITE_CONFIG,
  filterSubscriptionRequests,
  generateRequestNumber,
  sanitizeExternalUrl,
  validateEgyptianPhone,
  validateSubscriptionRequestForm,
} from './marketing';
import { SubscriptionRequestRecord } from '../types/marketing';

test('validateEgyptianPhone accepts valid Egyptian mobile numbers and rejects invalid ones', () => {
  assert.equal(validateEgyptianPhone('01012345678'), true);
  assert.equal(validateEgyptianPhone('011 9876 5432'), true);
  assert.equal(validateEgyptianPhone('012-3456-7890'), true);
  assert.equal(validateEgyptianPhone('+201512345678'), true);
  assert.equal(validateEgyptianPhone('00201024889910'), true);

  assert.equal(validateEgyptianPhone(''), false);
  assert.equal(validateEgyptianPhone('12345'), false);
  assert.equal(validateEgyptianPhone('01312345678'), false);
  assert.equal(validateEgyptianPhone('0101234567'), false);
  assert.equal(validateEgyptianPhone('0223456789'), false);
});

test('validateSubscriptionRequestForm enforces honeypot, Egyptian phone, email, and consent', () => {
  const validInput = {
    storeName: 'معرض النور لمواد البناء',
    contactName: 'أحمد محمود',
    phone: '01024889910',
    whatsapp: '01024889910',
    email: 'owner@store.eg',
    governorate: 'الدقهلية',
    activity: 'سباكة وأدوات صحية',
    expectedUsers: 4,
    planId: 'plan-pro',
    planName: 'الباقة الاحترافية',
    notes: 'أرغب في تجربة أسبوع',
    consentAccepted: true,
    websiteTrap: '',
  };

  assert.equal(validateSubscriptionRequestForm(validInput).valid, true);

  const botAttempt = validateSubscriptionRequestForm({
    ...validInput,
    websiteTrap: 'https://spam.example',
  });
  assert.equal(botAttempt.valid, false);
  assert.equal(botAttempt.isBotTrap, true);

  const badPhoneAndConsent = validateSubscriptionRequestForm({
    ...validInput,
    phone: '01012',
    email: 'not-an-email',
    consentAccepted: false,
  });
  assert.equal(badPhoneAndConsent.valid, false);
  assert.ok(badPhoneAndConsent.errors.phone);
  assert.ok(badPhoneAndConsent.errors.email);
  assert.ok(badPhoneAndConsent.errors.consentAccepted);
});

test('checkDeviceRateLimit caps submissions to 3 per hour per device', () => {
  const now = 1_800_000_000_000;
  let stamps: number[] = [];
  assert.equal(checkDeviceRateLimit(now, stamps).allowed, true);

  stamps = appendDeviceSubmissionTimestamp(now - 50 * 60_000, stamps);
  stamps = appendDeviceSubmissionTimestamp(now - 20 * 60_000, stamps);
  assert.equal(checkDeviceRateLimit(now, stamps).remaining, 1);

  stamps = appendDeviceSubmissionTimestamp(now - 5 * 60_000, stamps);
  const blocked = checkDeviceRateLimit(now, stamps);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  assert.ok(blocked.retryAfterMinutes >= 1);

  // After oldest stamp ages out past 60m, device can submit again
  const later = now + 15 * 60_000;
  assert.equal(checkDeviceRateLimit(later, stamps).allowed, true);
});

test('buildPlanWhatsAppUrl normalizes Egyptian phone and encodes plan name', () => {
  const url = buildPlanWhatsAppUrl('01024889910', 'الباقة الاحترافية', 'المخزن الشامل', 'REQ-261219-0042');
  assert.ok(url.startsWith('https://wa.me/201024889910?text='));
  const decoded = decodeURIComponent(url.split('?text=')[1]);
  assert.ok(decoded.includes('الباقة الاحترافية'));
  assert.ok(decoded.includes('REQ-261219-0042'));
});

test('sanitizeExternalUrl blocks javascript: and non-image data: URLs', () => {
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeExternalUrl('data:text/html,<script>alert(1)</script>'), '');
  assert.equal(sanitizeExternalUrl('/src/assets/images/hero.jpg'), '/src/assets/images/hero.jpg');
  assert.equal(sanitizeExternalUrl('https://example.com/photo.png'), 'https://example.com/photo.png');
  assert.equal(sanitizeExternalUrl('data:image/png;base64,AAAA'), 'data:image/png;base64,AAAA');
});

test('filterSubscriptionRequests filters by status, date range, and query text', () => {
  const sample: SubscriptionRequestRecord[] = [
    {
      id: 'r1',
      requestNumber: 'REQ-261210-0001',
      storeName: 'متجر السلام',
      contactName: 'علي حسن',
      phone: '01011111111',
      whatsapp: '01011111111',
      email: '',
      governorate: 'القاهرة',
      activity: 'سباكة وأدوات صحية',
      expectedUsers: 2,
      planId: 'plan-starter',
      planName: 'باقة البداية',
      notes: '',
      consentAccepted: true,
      status: 'new',
      ownerNotes: '',
      convertedClientId: '',
      createdAt: '2026-12-10T10:00:00.000Z',
      updatedAt: '2026-12-10T10:00:00.000Z',
    },
    {
      id: 'r2',
      requestNumber: 'REQ-261218-0002',
      storeName: 'شركة الدلتا للدهانات',
      contactName: 'سامي عمر',
      phone: '01222222222',
      whatsapp: '01222222222',
      email: 'sami@delta.eg',
      governorate: 'الدقهلية',
      activity: 'دهانات ونقاشة',
      expectedUsers: 6,
      planId: 'plan-pro',
      planName: 'الباقة الاحترافية',
      notes: '',
      consentAccepted: true,
      status: 'subscribed',
      ownerNotes: 'تم التفعيل',
      convertedClientId: 'cli_1',
      createdAt: '2026-12-18T12:00:00.000Z',
      updatedAt: '2026-12-18T14:00:00.000Z',
    },
  ];

  assert.equal(
    filterSubscriptionRequests(sample, { status: 'new', dateFrom: '', dateTo: '', search: '' }).length,
    1
  );
  assert.equal(
    filterSubscriptionRequests(sample, { status: 'all', dateFrom: '2026-12-15', dateTo: '', search: '' })[0].id,
    'r2'
  );
  assert.equal(
    filterSubscriptionRequests(sample, { status: 'all', dateFrom: '', dateTo: '', search: 'الدقهلية' })[0].id,
    'r2'
  );
});

test('convertRequestToClientRecord carries request details and computes endDate accurately', () => {
  const req: SubscriptionRequestRecord = {
    id: 'req_1',
    requestNumber: generateRequestNumber(1_797_700_000_000),
    storeName: 'معرض التوحيد للكهرباء',
    contactName: 'محمد فتحي',
    phone: '01112345678',
    whatsapp: '01112345678',
    email: 'm@tawhid.eg',
    governorate: 'الجيزة',
    activity: 'كهرباء وإضاءة',
    expectedUsers: 5,
    planId: 'plan-pro',
    planName: 'الباقة الاحترافية',
    notes: 'جاهز للبدء',
    consentAccepted: true,
    status: 'new',
    ownerNotes: '',
    convertedClientId: '',
    createdAt: '2026-12-19T10:00:00.000Z',
    updatedAt: '2026-12-19T10:00:00.000Z',
  };

  const client = convertRequestToClientRecord(req, {
    trialDays: 14,
    licensePlan: 'trial',
    maxBranches: 2,
    startDate: '2026-12-19',
    nowIso: '2026-12-19T12:00:00.000Z',
  });

  assert.equal(client.storeName, req.storeName);
  assert.equal(client.contactName, req.contactName);
  assert.equal(client.phone, req.phone);
  assert.equal(client.maxUsers, 5);
  assert.equal(client.maxBranches, 2);
  assert.equal(client.startDate, '2026-12-19');
  assert.equal(client.endDate, '2027-01-02');
  assert.equal(client.requestId, req.id);
  assert.ok(DEFAULT_MARKETING_SITE_CONFIG.plans.length >= 3);
});
