import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClientContractVariables,
  buildContractWhatsAppUrl,
  buildDefaultLegalDocuments,
  bumpLegalVersion,
  computeLineDiff,
  extractLegalPlaceholders,
  LEGAL_DRAFT_NOTICE,
  needsLegalReacceptance,
  renderContractTemplate,
  saveLegalDocumentRevision,
} from './legal';
import { DEFAULT_MARKETING_SITE_CONFIG } from './marketing';
import { SaaSClientRecord } from '../types/marketing';

test('default legal documents include mandatory Arabic draft notice and all required clauses', () => {
  const docs = buildDefaultLegalDocuments();
  assert.equal(docs.saas_contract.currentVersion, '1.0');
  assert.equal(docs.privacy.currentVersion, '1.0');
  assert.equal(docs.terms.currentVersion, '1.0');

  assert.equal(docs.saas_contract.draftBanner, LEGAL_DRAFT_NOTICE);
  assert.equal(docs.privacy.draftBanner, LEGAL_DRAFT_NOTICE);
  assert.equal(docs.terms.draftBanner, LEGAL_DRAFT_NOTICE);

  assert.ok(docs.saas_contract.content.includes('17. بيانات الأطراف والتوقيعات'));
  assert.ok(docs.saas_contract.content.includes('[90]'));
  assert.ok(docs.saas_contract.content.includes('[3]'));
  assert.ok(docs.privacy.content.includes('Firebase'));
  assert.ok(docs.privacy.content.includes('151 لسنة 2020'));
  assert.ok(docs.privacy.content.includes('01270502567'));
  assert.ok(docs.terms.content.includes('القانون') && docs.terms.content.includes('مصر'));
});

test('version bumping and revision archiving preserve history cleanly', () => {
  assert.equal(bumpLegalVersion('1.0'), '1.1');
  assert.equal(bumpLegalVersion('2.9'), '2.10');
  assert.equal(bumpLegalVersion('invalid'), '1.1');

  const docs = buildDefaultLegalDocuments();
  const updated = saveLegalDocumentRevision(docs.privacy, {
    title: 'سياسة الخصوصية المحدثة',
    content: docs.privacy.content + '\nبند إضافي للتوضيح.',
    changeNote: 'إضافة بند توضيحي',
    updatedBy: 'ahmed.hamdan',
    nowIso: '2026-12-21T10:00:00.000Z',
  });

  assert.equal(updated.currentVersion, '1.1');
  assert.equal(updated.versions.length, 2);
  assert.equal(updated.versions[0].version, '1.0');
  assert.equal(updated.versions[1].version, '1.1');
  assert.equal(updated.versions[1].changeNote, 'إضافة بند توضيحي');
});

test('computeLineDiff highlights added, removed, and unchanged lines accurately', () => {
  const oldText = 'سطر أول\nسطر قديم\nسطر أخير';
  const newText = 'سطر أول\nسطر جديد\nسطر أخير';
  const diff = computeLineDiff(oldText, newText);
  assert.ok(diff.some((d) => d.type === 'same' && d.text === 'سطر أول'));
  assert.ok(diff.some((d) => d.type === 'removed' && d.text === 'سطر قديم'));
  assert.ok(diff.some((d) => d.type === 'added' && d.text === 'سطر جديد'));
  assert.ok(diff.some((d) => d.type === 'same' && d.text === 'سطر أخير'));
});

test('contract template variables auto-fill from client record and extract bracket review items', () => {
  const docs = buildDefaultLegalDocuments();
  const sampleClient: SaaSClientRecord = {
    id: 'cli-test-9999',
    requestId: 'req-1',
    requestNumber: 'REQ-1001',
    storeName: 'معرض النور لمواد البناء',
    contactName: 'محمود علي',
    phone: '01270502567',
    whatsapp: '01270502567',
    email: 'noor@example.com',
    governorate: 'الدقهلية',
    activity: 'مواد بناء وسباكة',
    planId: DEFAULT_MARKETING_SITE_CONFIG.plans[0].id,
    planName: DEFAULT_MARKETING_SITE_CONFIG.plans[0].name,
    licensePlan: 'monthly',
    maxUsers: 5,
    maxBranches: 2,
    trialDays: 30,
    startDate: '2026-12-20',
    endDate: '2027-01-19',
    status: 'trial',
    notes: '',
    createdAt: '2026-12-20T00:00:00.000Z',
  };

  const vars = buildClientContractVariables(
    sampleClient,
    DEFAULT_MARKETING_SITE_CONFIG.plans,
    DEFAULT_MARKETING_SITE_CONFIG
  );
  const rendered = renderContractTemplate(docs.saas_contract.content, vars);
  assert.ok(rendered.includes('معرض النور لمواد البناء'));
  assert.ok(rendered.includes('محمود علي'));
  assert.ok(rendered.includes('2026-12-20'));
  assert.ok(rendered.includes('2027-01-19'));
  assert.ok(!rendered.includes('{{clientStoreName}}'));
  assert.ok(rendered.startsWith(LEGAL_DRAFT_NOTICE));

  const placeholders = extractLegalPlaceholders(docs.saas_contract.content);
  assert.ok(placeholders.includes('[اسمي/شركتي]'));
  assert.ok(placeholders.includes('[المحكمة المختصة]'));
  assert.ok(placeholders.includes('[90]'));
});

test('needsLegalReacceptance forces acceptance on missing record or version bump', () => {
  assert.equal(needsLegalReacceptance(null, '1.0', '1.0'), true);
  assert.equal(
    needsLegalReacceptance(
      {
        id: 'acc-1',
        userId: 'u1',
        userName: 'أحمد',
        userEmail: 'a@b.com',
        userRole: 'admin',
        clientId: 'main_store',
        storeName: 'المخزن الشامل',
        acceptedAt: '2026-12-20T00:00:00.000Z',
        privacyVersion: '1.0',
        termsVersion: '1.0',
        deviceSummary: 'Chrome · Windows',
        deviceId: 'dev-1',
        userAgent: 'test',
      },
      '1.0',
      '1.0'
    ),
    false
  );
  assert.equal(
    needsLegalReacceptance(
      {
        id: 'acc-1',
        userId: 'u1',
        userName: 'أحمد',
        userEmail: 'a@b.com',
        userRole: 'admin',
        clientId: 'main_store',
        storeName: 'المخزن الشامل',
        acceptedAt: '2026-12-20T00:00:00.000Z',
        privacyVersion: '1.0',
        termsVersion: '1.0',
        deviceSummary: 'Chrome · Windows',
        deviceId: 'dev-1',
        userAgent: 'test',
      },
      '1.1',
      '1.0'
    ),
    true
  );
});

test('buildContractWhatsAppUrl generates properly encoded wa.me link', () => {
  const url = buildContractWhatsAppUrl({
    rawPhone: '01270502567',
    clientStoreName: 'معرض النور',
    planName: 'الباقة الاحترافية',
    planPrice: '500',
    planCurrency: 'ج.م',
    contractNumber: 'CNT-261220-001',
    startDate: '2026-12-20',
    endDate: '2027-01-20',
    providerName: 'المخزن الشامل',
  });
  assert.ok(url.startsWith('https://wa.me/201270502567?text='));
  assert.ok(decodeURIComponent(url).includes('CNT-261220-001'));
});
