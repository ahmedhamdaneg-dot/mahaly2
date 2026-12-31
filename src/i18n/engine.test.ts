import assert from 'node:assert/strict';
import test from 'node:test';
import {
  findMissingTranslationKeys,
  formatCurrencyByPrefs,
  formatDateByPrefs,
  formatNumberByPrefs,
  getDirectionForLanguage,
  loadLocaleDictionary,
  resolveEffectiveLanguage,
  translateKey,
} from './engine';
import { ar } from './locales/ar';
import { en } from './locales/en';

test('AR is default and EN falls back to AR then key without crashing', () => {
  const partialEn = { common: { save: 'Save' } };
  assert.equal(translateKey('common.save', undefined, 'en', partialEn, ar), 'Save');
  assert.equal(
    translateKey('common.cancel', undefined, 'en', partialEn, ar),
    translateKey('common.cancel', undefined, 'ar', ar, ar)
  );
  assert.equal(translateKey('nonexistent.missing.key', undefined, 'en', partialEn, ar), 'nonexistent.missing.key');
});

test('variable interpolation works in both Arabic and English', () => {
  const outEn = translateKey('auth.setupWelcome', { name: 'Ahmed' }, 'en', en, ar);
  assert.ok(outEn.includes('Ahmed'), `Expected name in: ${outEn}`);
  const outAr = translateKey('auth.setupWelcome', { name: 'أحمد' }, 'ar', ar, ar);
  assert.ok(outAr.includes('أحمد'), `Expected name in: ${outAr}`);
});

test('pluralization resolves English singular/plural and Arabic forms cleanly', () => {
  const dictAr = { items: { count_zero: 'لا توجد أصناف', count_one: 'صنف واحد', count_two: 'صنفان', count_few: '{count} أصناف', count_other: '{count} صنف' } };
  const dictEn = { items: { count_one: '{count} item', count_other: '{count} items' } };
  assert.equal(translateKey('items.count', { count: 0 }, 'ar', dictAr, dictAr), 'لا توجد أصناف');
  assert.equal(translateKey('items.count', { count: 1 }, 'ar', dictAr, dictAr), 'صنف واحد');
  assert.equal(translateKey('items.count', { count: 2 }, 'ar', dictAr, dictAr), 'صنفان');
  assert.equal(translateKey('items.count', { count: 5 }, 'ar', dictAr, dictAr), '5 أصناف');
  assert.equal(translateKey('items.count', { count: 1 }, 'en', dictEn, dictAr), '1 item');
  assert.equal(translateKey('items.count', { count: 4 }, 'en', dictEn, dictAr), '4 items');
});

test('direction flips automatically between RTL and LTR', () => {
  assert.equal(getDirectionForLanguage('ar'), 'rtl');
  assert.equal(getDirectionForLanguage('en'), 'ltr');
});

test('independent numeral system works regardless of UI language', () => {
  const arabInEn = formatNumberByPrefs(1234, { language: 'en', numeralSystem: 'arab', calendarType: 'gregorian' });
  const latnInAr = formatNumberByPrefs(1234, { language: 'ar', numeralSystem: 'latn', calendarType: 'gregorian' });
  assert.match(arabInEn, /[٠-٩]/);
  assert.match(latnInAr, /[0-9]/);
});

test('currency formatting follows language default (EGP vs ج.م)', () => {
  const enCurr = formatCurrencyByPrefs(250, 'ج.م', { language: 'en', numeralSystem: 'latn', calendarType: 'gregorian' });
  const arCurr = formatCurrencyByPrefs(250, 'ج.م', { language: 'ar', numeralSystem: 'latn', calendarType: 'gregorian' });
  assert.ok(enCurr.includes('EGP'), `Expected EGP in: ${enCurr}`);
  assert.ok(arCurr.includes('ج.م'), `Expected ج.م in: ${arCurr}`);
});

test('Hijri and Gregorian date formatting both return non-empty strings', () => {
  const iso = '2026-06-15T10:30:00.000Z';
  const g = formatDateByPrefs(iso, { language: 'en', numeralSystem: 'latn', calendarType: 'gregorian' });
  const h = formatDateByPrefs(iso, { language: 'ar', numeralSystem: 'latn', calendarType: 'hijri' });
  assert.ok(g.length > 4);
  assert.ok(h.length > 4);
  assert.notEqual(g, h);
});

test('two-level hierarchy, manager role lock, Owner lock (bypass by Owner), and ar_only restriction', () => {
  // Store default en, user personal ar -> effective ar
  const r1 = resolveEffectiveLanguage({
    storeDefault: { language: 'en', numeralSystem: 'latn', calendarType: 'gregorian' },
    userPersonal: { language: 'ar' },
    allowedLanguages: ['ar', 'en'],
    userRole: 'cashier',
    isOwnerSuperAdmin: false,
    canEditStoreSettings: false,
    personalOverrideDisabledRoles: [],
    languageGroupLocked: false,
  });
  assert.equal(r1.effective.language, 'ar');
  assert.equal(r1.hasPersonalOverride, true);
  assert.equal(r1.canEditPersonalOverride, true);

  // Manager disables personal override for cashier -> falls back to store default
  const r2 = resolveEffectiveLanguage({
    storeDefault: { language: 'en' },
    userPersonal: { language: 'ar' },
    allowedLanguages: ['ar', 'en'],
    userRole: 'cashier',
    isOwnerSuperAdmin: false,
    canEditStoreSettings: false,
    personalOverrideDisabledRoles: ['cashier'],
    languageGroupLocked: false,
  });
  assert.equal(r2.effective.language, 'en');
  assert.equal(r2.canEditPersonalOverride, false);

  // Owner locks language group for tenant -> tenant admin blocked, Owner bypasses
  const r3 = resolveEffectiveLanguage({
    storeDefault: { language: 'ar' },
    userPersonal: { language: 'en' },
    allowedLanguages: ['ar', 'en'],
    userRole: 'admin',
    isOwnerSuperAdmin: false,
    canEditStoreSettings: true,
    personalOverrideDisabledRoles: [],
    languageGroupLocked: true,
  });
  assert.equal(r3.effective.language, 'ar');
  assert.equal(r3.canEditStoreDefault, false);
  assert.equal(r3.canSwitchLanguage, false);

  const r4 = resolveEffectiveLanguage({
    storeDefault: { language: 'ar' },
    userPersonal: { language: 'en' },
    allowedLanguages: ['ar', 'en'],
    userRole: 'admin',
    isOwnerSuperAdmin: true,
    canEditStoreSettings: true,
    personalOverrideDisabledRoles: [],
    languageGroupLocked: true,
  });
  assert.equal(r4.effective.language, 'en');
  assert.equal(r4.canEditStoreDefault, true);
  assert.equal(r4.canSwitchLanguage, true);

  // Tenant restricted to ar_only clamps EN preference back to AR
  const r5 = resolveEffectiveLanguage({
    storeDefault: { language: 'en' },
    userPersonal: { language: 'en' },
    allowedLanguages: ['ar'],
    userRole: 'admin',
    isOwnerSuperAdmin: false,
    canEditStoreSettings: true,
    personalOverrideDisabledRoles: [],
    languageGroupLocked: false,
  });
  assert.equal(r5.effective.language, 'ar');
  assert.equal(r5.canSwitchLanguage, false);
});

test('AR and EN dictionaries have full key parity', () => {
  const missingInEn = findMissingTranslationKeys(ar, en);
  const missingInAr = findMissingTranslationKeys(en, ar);
  assert.deepEqual(missingInEn, [], `Keys missing in EN: ${missingInEn.join(', ')}`);
  assert.deepEqual(missingInAr, [], `Keys missing in AR: ${missingInAr.join(', ')}`);
});

test('lazy English locale loader returns dictionary', async () => {
  const loaded = await loadLocaleDictionary('en');
  assert.ok(loaded && typeof loaded === 'object');
  assert.ok(Object.keys(loaded).length > 5);
});
