import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  APP_FONT_OPTIONS,
  APP_SCALE_MAX,
  APP_SCALE_MIN,
  applyAppearanceToDocument,
  DEFAULT_APPEARANCE,
  FONT_SCALE_MAX,
  FONT_SCALE_MIN,
  formatScalePercent,
  getFontCssStack,
  normalizeAppearancePreferences,
  resolveEffectiveAppearance,
  stepAppScale,
} from './appearance';
import { buildDefaultLockedGroups } from './tenantCustomization';

describe('Phase 45-A: unified appearance & display system', () => {
  it('supports all 6 Arabic & system fonts with valid CSS stacks', () => {
    const ids = APP_FONT_OPTIONS.map((f) => f.id);
    assert.deepEqual(ids, [
      'Cairo',
      'Tajawal',
      'Almarai',
      'Noto Kufi Arabic',
      'Amiri',
      'system',
    ]);
    assert.match(getFontCssStack('Noto Kufi Arabic'), /Noto Kufi Arabic/);
    assert.match(getFontCssStack('system'), /system-ui/);
  });

  it('clamps fontScale (80%–140%) and appScale (80%–150%) and steps cleanly', () => {
    const tooSmall = normalizeAppearancePreferences({ fontScale: 0.4, appScale: 0.3 });
    assert.equal(tooSmall.fontScale, FONT_SCALE_MIN);
    assert.equal(tooSmall.appScale, APP_SCALE_MIN);

    const tooLarge = normalizeAppearancePreferences({ fontScale: 2.2, appScale: 3 });
    assert.equal(tooLarge.fontScale, FONT_SCALE_MAX);
    assert.equal(tooLarge.appScale, APP_SCALE_MAX);

    assert.equal(stepAppScale(1, 0.05), 1.05);
    assert.equal(stepAppScale(1, -0.05), 0.95);
    assert.equal(stepAppScale(1.5, 0.05), 1.5);
    assert.equal(stepAppScale(0.8, -0.05), 0.8);
    assert.equal(formatScalePercent(0.8), '80%');
    assert.equal(formatScalePercent(1.5), '150%');
  });

  it('defaults appearance group lock to unlocked (false) in lockedGroups', () => {
    const defaults = buildDefaultLockedGroups();
    assert.equal(defaults.appearance, false);
    assert.equal(defaults.branding, true);
  });

  it('applies two-level hierarchy: store default -> personal override without leaking', () => {
    const storeDef = {
      fontFamily: 'Tajawal' as const,
      fontScale: 1.1,
      appScale: 1.05,
      density: 'comfortable' as const,
    };

    const userA = resolveEffectiveAppearance({
      storeDefault: storeDef,
      userPersonal: { fontFamily: 'Almarai', fontScale: 1.25, appScale: 1.2, density: 'compact' },
      userRole: 'cashier',
      isOwnerSuperAdmin: false,
      canEditStoreSettings: false,
      personalOverrideDisabledRoles: [],
      appearanceGroupLocked: false,
    });
    assert.equal(userA.hasPersonalOverride, true);
    assert.equal(userA.effective.fontFamily, 'Almarai');
    assert.equal(userA.effective.appScale, 1.2);
    assert.equal(userA.effective.density, 'compact');
    assert.equal(userA.canEditStoreDefault, false);
    assert.equal(userA.canEditPersonalOverride, true);

    // User B with no personal override still inherits store default cleanly
    const userB = resolveEffectiveAppearance({
      storeDefault: storeDef,
      userPersonal: null,
      userRole: 'cashier',
      isOwnerSuperAdmin: false,
      canEditStoreSettings: false,
      personalOverrideDisabledRoles: [],
      appearanceGroupLocked: false,
    });
    assert.equal(userB.hasPersonalOverride, false);
    assert.equal(userB.effective.fontFamily, 'Tajawal');
    assert.equal(userB.effective.appScale, 1.05);
    assert.equal(userB.effective.density, 'comfortable');
  });

  it('enforces store manager role locks (e.g. cashier blocked, accountant allowed)', () => {
    const storeDef = { ...DEFAULT_APPEARANCE, fontFamily: 'Noto Kufi Arabic' as const, appScale: 1 };

    const cashierRes = resolveEffectiveAppearance({
      storeDefault: storeDef,
      userPersonal: { fontFamily: 'Amiri', appScale: 1.5 },
      userRole: 'cashier',
      isOwnerSuperAdmin: false,
      canEditStoreSettings: false,
      personalOverrideDisabledRoles: ['cashier'],
      appearanceGroupLocked: false,
    });
    assert.equal(cashierRes.canEditPersonalOverride, false);
    assert.equal(cashierRes.effective.fontFamily, 'Noto Kufi Arabic');
    assert.equal(cashierRes.effective.appScale, 1);
    assert.ok(cashierRes.lockedReason);

    const accountantRes = resolveEffectiveAppearance({
      storeDefault: storeDef,
      userPersonal: { fontFamily: 'Amiri', appScale: 1.25 },
      userRole: 'accountant',
      isOwnerSuperAdmin: false,
      canEditStoreSettings: false,
      personalOverrideDisabledRoles: ['cashier'],
      appearanceGroupLocked: false,
    });
    assert.equal(accountantRes.canEditPersonalOverride, true);
    assert.equal(accountantRes.effective.fontFamily, 'Amiri');
    assert.equal(accountantRes.effective.appScale, 1.25);
  });

  it('enforces owner lockedGroups.appearance while keeping owner unrestricted', () => {
    const clientManager = resolveEffectiveAppearance({
      storeDefault: DEFAULT_APPEARANCE,
      userPersonal: { fontFamily: 'Tajawal', appScale: 1.3 },
      userRole: 'admin',
      isOwnerSuperAdmin: false,
      canEditStoreSettings: true,
      personalOverrideDisabledRoles: [],
      appearanceGroupLocked: true,
    });
    assert.equal(clientManager.canEditStoreDefault, false);
    assert.equal(clientManager.canEditPersonalOverride, false);
    assert.equal(clientManager.effective.fontFamily, 'Cairo');
    assert.equal(clientManager.effective.appScale, 1);
    assert.ok(clientManager.lockedReason);

    const owner = resolveEffectiveAppearance({
      storeDefault: DEFAULT_APPEARANCE,
      userPersonal: { fontFamily: 'Tajawal', appScale: 1.3 },
      userRole: 'admin',
      isOwnerSuperAdmin: true,
      canEditStoreSettings: true,
      personalOverrideDisabledRoles: ['admin'],
      appearanceGroupLocked: true,
    });
    assert.equal(owner.canEditStoreDefault, true);
    assert.equal(owner.canEditPersonalOverride, true);
    assert.equal(owner.effective.fontFamily, 'Tajawal');
    assert.equal(owner.effective.appScale, 1.3);
    assert.doesNotThrow(() => applyAppearanceToDocument(owner.effective));
  });
});
