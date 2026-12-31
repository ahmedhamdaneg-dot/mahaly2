import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { INITIAL_STORE_STATE } from '../data/seedData';
import type { LocaleDictionary } from './types';
import {
  buildBulkDebtReminders,
  buildInvoiceWhatsAppMessage,
  buildQuotationWhatsAppMessage,
  buildReceiptWhatsAppMessage,
  DEFAULT_WHATSAPP_TEMPLATES_AR,
  DEFAULT_WHATSAPP_TEMPLATES_EN,
  getDefaultWhatsAppTemplates,
  resolveWhatsAppTemplate,
} from '../utils/whatsapp';
import { getNestedString, setActiveRuntimeLocale } from './engine';
import { ar } from './locales/ar';
import { en } from './locales/en';
import { b4Ar } from './locales/b4Ar';
import { b4En } from './locales/b4En';

function flattenKeys(obj: LocaleDictionary, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...flattenKeys(v as LocaleDictionary, fullKey));
    } else {
      keys.push(fullKey);
    }
  }
  return keys.sort();
}

test('b4Ar and b4En dictionaries have 1:1 key parity', () => {
  const arKeys = flattenKeys(b4Ar);
  const enKeys = flattenKeys(b4En);
  const arSet = new Set(arKeys);
  const enSet = new Set(enKeys);

  const missingInEn = arKeys.filter((k) => !enSet.has(k));
  const missingInAr = enKeys.filter((k) => !arSet.has(k));

  assert.deepEqual(missingInEn, [], `Keys in b4Ar missing from b4En:\n${missingInEn.join('\n')}`);
  assert.deepEqual(missingInAr, [], `Keys in b4En missing from b4Ar:\n${missingInAr.join('\n')}`);
  assert.ok(arKeys.length > 500, `Expected >500 B4 keys, got ${arKeys.length}`);
});

test('WhatsApp templates are cleanly separated between Arabic and English with isolated overrides', () => {
  assert.deepEqual(getDefaultWhatsAppTemplates('ar'), DEFAULT_WHATSAPP_TEMPLATES_AR);
  assert.deepEqual(getDefaultWhatsAppTemplates('en'), DEFAULT_WHATSAPP_TEMPLATES_EN);

  const customSettings = {
    ...INITIAL_STORE_STATE.settings,
    whatsappTemplates: {
      ...DEFAULT_WHATSAPP_TEMPLATES_AR,
      invoice: 'فاتورة مخصصة {name} #{number} - {total}',
    },
    whatsappTemplatesEn: {
      ...DEFAULT_WHATSAPP_TEMPLATES_EN,
      invoice: 'Custom Invoice {name} #{number} - {total}',
    },
  };

  assert.equal(
    resolveWhatsAppTemplate(customSettings, 'invoice', 'ar'),
    'فاتورة مخصصة {name} #{number} - {total}'
  );
  assert.equal(
    resolveWhatsAppTemplate(customSettings, 'invoice', 'en'),
    'Custom Invoice {name} #{number} - {total}'
  );

  // When EN override is empty, falls back to EN default (never AR template)
  const arOnlySettings = {
    ...INITIAL_STORE_STATE.settings,
    whatsappTemplates: {
      ...DEFAULT_WHATSAPP_TEMPLATES_AR,
      debtReminder: 'تذكير عربي مخصص {name}',
    },
    whatsappTemplatesEn: undefined,
  };
  assert.equal(
    resolveWhatsAppTemplate(arOnlySettings, 'debtReminder', 'ar'),
    'تذكير عربي مخصص {name}'
  );
  assert.equal(
    resolveWhatsAppTemplate(arOnlySettings, 'debtReminder', 'en'),
    DEFAULT_WHATSAPP_TEMPLATES_EN.debtReminder
  );

  const sampleInvoice = INITIAL_STORE_STATE.invoices[0];
  assert.ok(sampleInvoice, 'Expected at least one seed invoice');

  setActiveRuntimeLocale({ language: 'ar', numeralSystem: 'latn', calendarType: 'gregorian' });
  const invAr = buildInvoiceWhatsAppMessage(sampleInvoice, customSettings, 'ar');
  assert.ok(invAr.includes('فاتورة مخصصة'), `Expected custom AR header in:\n${invAr}`);
  if (sampleInvoice.items.length > 0) {
    assert.ok(invAr.includes('الأصناف:'), `Expected الأصناف: heading in:\n${invAr}`);
  }

  setActiveRuntimeLocale({ language: 'en', numeralSystem: 'latn', calendarType: 'gregorian' });
  const invEn = buildInvoiceWhatsAppMessage(sampleInvoice, customSettings, 'en');
  assert.ok(invEn.includes('Custom Invoice'), `Expected custom EN header in:\n${invEn}`);
  if (sampleInvoice.items.length > 0) {
    assert.ok(invEn.includes('Items:'), `Expected Items: heading in:\n${invEn}`);
  }

  const sampleQuotation = INITIAL_STORE_STATE.quotations[0] || {
    id: 'q-test',
    quotationNumber: 901,
    customerId: 'c-1',
    customerName: 'Test Customer',
    customerPhone: '01012345678',
    items: [
      {
        productId: 'p-1',
        name: 'Item A',
        unit: 'pcs',
        quantity: 2,
        sellPrice: 100,
        discount: 0,
        lineTotal: 200,
      },
    ],
    subtotal: 200,
    discount: 0,
    total: 200,
    validUntil: '2027-01-15',
    createdAt: '2026-12-01',
    status: 'open' as const,
  };
  const qAr = buildQuotationWhatsAppMessage(sampleQuotation, customSettings, 'ar');
  const qEn = buildQuotationWhatsAppMessage(sampleQuotation, customSettings, 'en');
  assert.ok(qAr.includes('عرض سعر') && qAr.includes('الأصناف:'));
  assert.ok(qEn.includes('Quotation') && qEn.includes('Items:'));

  const sampleReceipt = INITIAL_STORE_STATE.receiptVouchers[0] || {
    id: 'r-test',
    receiptNumber: 501,
    customerId: 'c-1',
    customerName: 'Test Customer',
    amount: 300,
    paymentMethod: 'cash' as const,
    date: '2026-12-01',
    createdAt: '2026-12-01',
  };
  const rAr = buildReceiptWhatsAppMessage(sampleReceipt, 150, customSettings, 'ar');
  const rEn = buildReceiptWhatsAppMessage(sampleReceipt, 150, customSettings, 'en');
  assert.ok(rAr.includes('إيصال قبض'));
  assert.ok(rEn.includes('Receipt #'));

  const targets = [
    {
      customerId: 'c-1',
      customerName: 'Test Customer',
      phone: '01012345678',
      balance: 500,
      oldestDays: 14,
    },
  ];
  const bulkAr = buildBulkDebtReminders(targets, '', customSettings, 'ar');
  const bulkEn = buildBulkDebtReminders(targets, '', customSettings, 'en');
  assert.ok(bulkAr[0].message.includes('رصيد حسابكم'));
  assert.ok(bulkEn[0].message.includes('outstanding balance'));
  assert.ok(bulkEn[0].href.startsWith('https://wa.me/201012345678?text='));

  // Restore default
  setActiveRuntimeLocale({ language: 'ar', numeralSystem: 'latn', calendarType: 'gregorian' });
});

test('every literal t()/tUi()/tGlobal() key across all 53 B1+B3+B4 files exists in both AR and EN', () => {
  const snapshotPath = path.resolve('src/i18n/auditSnapshot.json');
  const snapshot = JSON.parse(fs.readFileSync(snapshotPath, 'utf8')) as {
    entries: Array<{ file: string; scope: string }>;
  };

  const inScopeFiles = snapshot.entries.filter(
    (entry) => entry.scope === 'B1' || entry.scope === 'B3' || entry.scope === 'B4'
  );
  assert.equal(inScopeFiles.length, 53, `Expected 53 B1+B3+B4 files, got ${inScopeFiles.length}`);

  const keyRegex = /\b(?:t|tUi|tGlobal)\(\s*(['"])([A-Za-z0-9_.-]+)\1/g;
  const missingInAr: string[] = [];
  const missingInEn: string[] = [];
  let checkedCalls = 0;

  for (const entry of inScopeFiles) {
    const content = fs.readFileSync(path.resolve(entry.file), 'utf8');
    let match: RegExpExecArray | null;
    while ((match = keyRegex.exec(content)) !== null) {
      const key = match[2];
      // Ignore single-segment non-i18n keys only if none exist (all i18n keys have a dot)
      if (!key.includes('.')) continue;

      const arDirect = getNestedString(ar, key);
      const arPlural = getNestedString(ar, `${key}_other`);
      const enDirect = getNestedString(en, key);
      const enPlural = getNestedString(en, `${key}_other`);

      checkedCalls += 1;
      if (arDirect === undefined && arPlural === undefined) {
        missingInAr.push(`${entry.file}: ${key}`);
      }
      if (enDirect === undefined && enPlural === undefined) {
        missingInEn.push(`${entry.file}: ${key}`);
      }
    }
  }

  assert.ok(checkedCalls > 2800, `Expected >2800 literal translation calls, got ${checkedCalls}`);
  assert.deepEqual(missingInAr, [], `Missing keys in AR:\n${missingInAr.join('\n')}`);
  assert.deepEqual(missingInEn, [], `Missing keys in EN:\n${missingInEn.join('\n')}`);
});

test('all dynamic UsersRolesView reportKeys exist in both AR and EN', () => {
  const reportKeys = [
    'profitLoss',
    'salesAnalytics',
    'reports',
    'dailyMovements',
    'profitabilityDeep',
    'cashFlowForecast',
    'budgetPlanning',
    'partnerReport',
    'journalLedger',
    'auditLog',
    'employeeActivity',
  ];
  for (const rk of reportKeys) {
    assert.ok(getNestedString(ar, `usersRoles.reportKeys.${rk}`), `Missing AR reportKey: ${rk}`);
    assert.ok(getNestedString(en, `usersRoles.reportKeys.${rk}`), `Missing EN reportKey: ${rk}`);
  }
});
