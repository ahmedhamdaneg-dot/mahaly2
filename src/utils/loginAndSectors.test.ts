import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_BUSINESS_SECTORS,
  DEFAULT_FEATURE_HIGHLIGHTS,
  deriveGreetingFirstName,
  formatCountdownMMSS,
  getBusinessActivityPreset,
  getLockoutRemainingSeconds,
  isUsernameUniqueInTenant,
  clearKnownDeviceProfile,
  loadKnownDeviceProfile,
  loadKnownDeviceProfiles,
  migrateLegacyStoreSubtitle,
  normalizeBusinessSectors,
  normalizePersonName,
  normalizeUsername,
  orderSectorsForActivity,
  recordLoginFailure,
  resolveEmailFromUsername,
  sanitizeKnownDeviceProfile,
  saveKnownDeviceProfile,
  UNIFORM_LOGIN_ERROR,
  UNIVERSAL_STORE_SUBTITLE,
  validateUsernameFormat,
} from './loginAndSectors';

test('default business sectors contain exactly 12 universal retail sectors', () => {
  assert.equal(DEFAULT_BUSINESS_SECTORS.length, 12);
  const labels = DEFAULT_BUSINESS_SECTORS.map((s) => s.label);
  assert.ok(labels.includes('مواد البناء والسباكة والكهرباء'));
  assert.ok(labels.includes('الصيدليات والمستلزمات الطبية'));
  assert.ok(labels.includes('الملابس والأحذية'));
  assert.ok(labels.includes('مستحضرات التجميل والعطور'));
  assert.equal(DEFAULT_FEATURE_HIGHLIGHTS.length, 3);
});

test('legacy construction subtitle migrates to universal subtitle', () => {
  assert.equal(
    migrateLegacyStoreSubtitle('لمستلزمات البناء والتشييد والعدد الصناعية'),
    UNIVERSAL_STORE_SUBTITLE
  );
  assert.equal(migrateLegacyStoreSubtitle(''), UNIVERSAL_STORE_SUBTITLE);
  assert.equal(
    migrateLegacyStoreSubtitle('صيدلية النور الحديثة'),
    'صيدلية النور الحديثة'
  );
});

test('activity presets reorder relevant sectors first without mutating source', () => {
  const ordered = orderSectorsForActivity(DEFAULT_BUSINESS_SECTORS, 'pharmacy');
  assert.equal(ordered[0].id, 'pharmacy');
  assert.equal(DEFAULT_BUSINESS_SECTORS[0].id, 'building');
  const preset = getBusinessActivityPreset('clothing');
  assert.ok(preset.recommendedFields.includes('المقاسات'));
});

test('normalizeBusinessSectors sanitizes invalid entries and ensures unique ids', () => {
  const normalized = normalizeBusinessSectors([
    { id: 'dup', label: 'قطاع أول', icon: 'cart' },
    { id: 'dup', label: 'قطاع ثاني', icon: 'invalid_icon' },
    { id: 'empty', label: '   ', icon: 'store' },
  ]);
  assert.equal(normalized.length, 2);
  assert.notEqual(normalized[0].id, normalized[1].id);
  assert.equal(normalized[1].icon, 'store');
});

test('lockout triggers after 5 failed attempts and counts down until expiry', () => {
  const t0 = 1_700_000_000_000;
  let state = { failedAttempts: 0, lockedUntilMs: null as number | null };
  for (let i = 1; i <= 4; i += 1) {
    state = recordLoginFailure(state, t0 + i * 1000, 5, 5);
    assert.equal(state.failedAttempts, i);
    assert.equal(getLockoutRemainingSeconds(state, t0 + i * 1000), 0);
  }
  state = recordLoginFailure(state, t0 + 5000, 5, 5);
  assert.equal(state.failedAttempts, 5);
  assert.equal(getLockoutRemainingSeconds(state, t0 + 5000), 300);
  assert.equal(formatCountdownMMSS(300), '05:00');
  assert.equal(formatCountdownMMSS(65), '01:05');
  assert.equal(getLockoutRemainingSeconds(state, t0 + 5000 + 301_000), 0);

  // Subsequent failure after lockout expires resets counter to 1
  const afterExpiry = recordLoginFailure(state, t0 + 5000 + 301_000, 5, 5);
  assert.equal(afterExpiry.failedAttempts, 1);
  assert.equal(afterExpiry.lockedUntilMs, null);
});

test('known device profile NEVER persists password field', () => {
  const clean = sanitizeKnownDeviceProfile({
    username: 'Ahmed.Ali',
    displayName: 'أحمد علي',
    email: 'Ahmed@Example.com',
    deviceId: 'dev-1',
    password: 'SuperSecretPassword123!',
  });
  assert.ok(clean);
  assert.equal(clean?.username, 'ahmed.ali');
  assert.equal(clean?.email, 'ahmed@example.com');
  assert.equal('password' in (clean as unknown as Record<string, unknown>), false);
  assert.equal(deriveGreetingFirstName(clean?.displayName, clean?.username), 'أحمد');
});

test('username normalization, validation, uniqueness, and email resolution', () => {
  assert.equal(normalizeUsername('  Ahmed.K  '), 'ahmed.k');
  assert.equal(validateUsernameFormat('ab').ok, false);
  assert.equal(validateUsernameFormat('ahmed ali').ok, true); // whitespace removed
  assert.equal(validateUsernameFormat('أحمد').ok, false);
  assert.equal(validateUsernameFormat('ahmed_1').ok, true);

  const users = [
    { uid: 'u1', email: 'ahmed@store.com', username: 'ahmed' },
    { uid: 'u2', email: 'sara@store.com', username: 'sara.m' },
  ];
  const invites = [
    { inviteId: 'i1', email: 'omar@store.com', username: 'omar' },
  ];

  assert.equal(isUsernameUniqueInTenant('ahmed', users, invites), false);
  assert.equal(isUsernameUniqueInTenant('ahmed', users, invites, 'u1'), true);
  assert.equal(isUsernameUniqueInTenant('omar', users, invites), false);
  assert.equal(isUsernameUniqueInTenant('newuser', users, invites), true);

  const known = sanitizeKnownDeviceProfile({
    username: 'mona',
    displayName: 'منى',
    email: 'mona@store.com',
    deviceId: 'd1',
  });
  assert.equal(resolveEmailFromUsername('mona', known, users, invites), 'mona@store.com');
  assert.equal(resolveEmailFromUsername('sara.m', known, users, invites), 'sara@store.com');
  assert.equal(resolveEmailFromUsername('omar', known, users, invites), 'omar@store.com');
  assert.equal(resolveEmailFromUsername('direct@mail.com', known, users, invites), 'direct@mail.com');
  assert.equal(resolveEmailFromUsername('unknown', known, users, invites), null);
  assert.equal(UNIFORM_LOGIN_ERROR, 'بيانات الدخول غير صحيحة');
});

test('Arabic and English full names normalize and resolve remembered emails on return visits', () => {
  assert.equal(normalizePersonName('  صبري   بهجات  '), normalizePersonName('صبرى بهجات'));
  assert.equal(normalizePersonName('أحمد إبراهيم'), normalizePersonName('احمد ابراهيم'));
  assert.equal(normalizePersonName('فاطمة'), normalizePersonName('فاطمه'));
  assert.equal(normalizePersonName('مُحمَّد ـ علي'), 'محمد علي');
  assert.equal(normalizePersonName('  Sabry   BAHGAT '), 'sabry bahgat');

  const arabProfile = sanitizeKnownDeviceProfile({
    username: 'ahmed.hamdan.ab',
    displayName: 'صبرى بهجات',
    email: 'ahmed.hamdan.ab@gmail.com',
    deviceId: 'd1',
  });
  const engProfile = sanitizeKnownDeviceProfile({
    username: 'sabry.en',
    displayName: 'Sabry Bahgat',
    email: 'sabry.en@store.com',
    deviceId: 'd1',
  });
  assert.ok(arabProfile && engProfile);

  // Exact & normalized Arabic full name
  assert.equal(
    resolveEmailFromUsername('صبرى بهجات', arabProfile),
    'ahmed.hamdan.ab@gmail.com'
  );
  assert.equal(
    resolveEmailFromUsername('  صبري   بهجات ', arabProfile),
    'ahmed.hamdan.ab@gmail.com'
  );
  // Email prefix & username still work
  assert.equal(
    resolveEmailFromUsername('ahmed.hamdan.ab', arabProfile),
    'ahmed.hamdan.ab@gmail.com'
  );
  // Multi-profile device matching (both Arabic and English names)
  assert.equal(
    resolveEmailFromUsername('sabry bahgat', arabProfile, [], [], [arabProfile, engProfile]),
    'sabry.en@store.com'
  );
  assert.equal(
    resolveEmailFromUsername('SABRY   BAHGAT', arabProfile, [], [], [arabProfile, engProfile]),
    'sabry.en@store.com'
  );
  assert.equal(
    resolveEmailFromUsername('صبري بهجات', engProfile, [], [], [arabProfile, engProfile]),
    'ahmed.hamdan.ab@gmail.com'
  );
  // Optional cloudUsers / invites fullName fallback
  assert.equal(
    resolveEmailFromUsername('أحمد علي', null, [{ email: 'ali@shop.com', fullName: 'احمد علي' }]),
    'ali@shop.com'
  );
});

test('saveKnownDeviceProfile preserves real full name, rejects Arabic in username field, and manages multiple profiles safely', () => {
  const store = new Map<string, string>();
  const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
    clear: () => { store.clear(); },
  };
  try {
    const first = saveKnownDeviceProfile({
      email: 'ahmed.hamdan.ab@gmail.com',
      displayName: 'صبرى بهجات',
      deviceId: 'dev-1',
    });
    assert.equal(first?.displayName, 'صبرى بهجات');
    assert.equal(first?.username, 'ahmed.hamdan.ab');

    // Subsequent update with empty/email-prefix displayName and Arabic username must NOT clobber real values
    const updated = saveKnownDeviceProfile({
      email: 'ahmed.hamdan.ab@gmail.com',
      displayName: 'ahmed.hamdan.ab',
      username: 'صبرى بهجات',
      deviceId: 'dev-1',
    });
    assert.equal(updated?.displayName, 'صبرى بهجات');
    assert.equal(updated?.username, 'ahmed.hamdan.ab');

    // Add second profile (English name)
    saveKnownDeviceProfile({
      email: 'second@store.com',
      displayName: 'Sabry Bahgat',
      deviceId: 'dev-1',
    });
    const list = loadKnownDeviceProfiles();
    assert.equal(list.length, 2);
    assert.equal(loadKnownDeviceProfile()?.email, 'second@store.com');

    // Remove only active profile; first remains active
    clearKnownDeviceProfile('second@store.com');
    assert.equal(loadKnownDeviceProfiles().length, 1);
    assert.equal(loadKnownDeviceProfile()?.email, 'ahmed.hamdan.ab@gmail.com');

    // Clearing without email removes all
    clearKnownDeviceProfile();
    assert.equal(loadKnownDeviceProfiles().length, 0);
    assert.equal(loadKnownDeviceProfile(), null);
  } finally {
    if (prevStorage === undefined) {
      delete (globalThis as { localStorage?: Storage }).localStorage;
    } else {
      (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
    }
  }
});
