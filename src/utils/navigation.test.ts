import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_STORE_STATE } from '../data/seedData';
import {
  canAccessNavTab,
  filterVisibleNavGroups,
  NavGroupConfig,
  resolveAllowedTab,
} from './navigation';
import {
  filterVisibleHomeSections,
  getHomeCardMeta,
  HOME_SECTIONS,
} from '../config/navigationConfig';

const SAMPLE_GROUPS: NavGroupConfig[] = [
  {
    groupTitle: 'المبيعات',
    items: [
      { id: 'dashboard', label: 'لوحة التحكم', description: 'ملخص' },
      { id: 'pos', label: 'نقطة البيع (POS)', description: 'كاشير' },
    ],
  },
  {
    groupTitle: 'المخزون',
    items: [{ id: 'inventory', label: 'إدارة المخزون', description: 'أصناف' }],
  },
  {
    groupTitle: 'الإعدادات',
    items: [
      { id: 'users', label: 'المستخدمون', description: 'صلاحيات' },
      { id: 'settings', label: 'الإعدادات', description: 'إعدادات' },
    ],
  },
];

test('admin always has access to dashboard, users, and settings', () => {
  const perms = INITIAL_STORE_STATE.rolePermissions.admin;
  assert.equal(canAccessNavTab('admin', perms, 'dashboard', 'view'), true);
  assert.equal(canAccessNavTab('admin', perms, 'users', 'view'), true);
  assert.equal(canAccessNavTab('admin', perms, 'settings', 'view'), true);
});

test('filterVisibleNavGroups hides restricted groups for cashier role', () => {
  const perms = INITIAL_STORE_STATE.rolePermissions.cashier;
  const visible = filterVisibleNavGroups(SAMPLE_GROUPS, 'cashier', perms);
  const visibleIds = visible.flatMap((g) => g.items.map((i) => i.id));
  assert.equal(visibleIds.includes('pos'), true);
  assert.equal(visibleIds.includes('users'), false);
  assert.equal(visibleIds.includes('settings'), false);
});

test('resolveAllowedTab falls back to first permitted tab when requested tab is forbidden', () => {
  const perms = INITIAL_STORE_STATE.rolePermissions.warehouse;
  const visible = filterVisibleNavGroups(SAMPLE_GROUPS, 'warehouse', perms);
  const resolved = resolveAllowedTab('users', visible, 'warehouse', perms);
  assert.notEqual(resolved, 'users');
  assert.equal(visible.flatMap((g) => g.items.map((i) => i.id)).includes(resolved), true);
});

test('resolveAllowedTab keeps requested tab when permitted', () => {
  const perms = INITIAL_STORE_STATE.rolePermissions.admin;
  const visible = filterVisibleNavGroups(SAMPLE_GROUPS, 'admin', perms);
  assert.equal(resolveAllowedTab('dashboard', visible, 'admin', perms), 'dashboard');
  assert.equal(resolveAllowedTab('pos', visible, 'admin', perms), 'pos');
});

test('filterVisibleHomeSections hides non-permitted sections and cards for cashier role', () => {
  const perms = INITIAL_STORE_STATE.rolePermissions.cashier;
  const visible = filterVisibleHomeSections(HOME_SECTIONS, (tab, action = 'view') =>
    canAccessNavTab('cashier', perms, tab, action)
  );
  const visibleKeys = visible.flatMap((s) => s.items.map((i) => i.key));
  const sectionTitles = visible.map((s) => s.groupTitle);

  assert.equal(visibleKeys.includes('pos'), true);
  assert.equal(visibleKeys.includes('salesReturns'), true);
  assert.equal(visibleKeys.includes('quotations'), true);
  assert.equal(visibleKeys.includes('onlineOrders'), true);
  assert.equal(visibleKeys.includes('deliveries'), true);

  assert.equal(sectionTitles.includes('المشتريات'), false);
  assert.equal(sectionTitles.includes('الشركاء والأرباح'), false);
  assert.equal(visibleKeys.includes('treasury'), false);
  assert.equal(visibleKeys.includes('disbursements'), false);
  assert.equal(visibleKeys.includes('settings'), false);
  assert.equal(visibleKeys.includes('users'), false);
  assert.equal(visibleKeys.includes('newProduct'), false);
});

test('HOME_SECTIONS exposes all 46 router screens for admin with valid metadata', () => {
  const perms = INITIAL_STORE_STATE.rolePermissions.admin;
  const visible = filterVisibleHomeSections(HOME_SECTIONS, (tab, action = 'view') =>
    canAccessNavTab('admin', perms, tab, action)
  );
  const tabs = new Set(visible.flatMap((s) => s.items.map((i) => i.tab)));
  assert.equal(tabs.size, 46);
  assert.equal(getHomeCardMeta('pos').pageTitle, 'نقطة البيع');
  assert.equal(getHomeCardMeta('settings').sectionTitle, 'النظام');
});
