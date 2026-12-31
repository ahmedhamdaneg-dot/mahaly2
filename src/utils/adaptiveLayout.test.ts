import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canFeaturedTileSpanTwoCols,
  filterNonEmptySections,
  filterVisibleColumns,
  filterVisibleItems,
  getFormGridClasses,
  getKpiGridClasses,
  getTileGridClasses,
  groupSectionsForBalancedGrid,
  resolveEffectiveHomeLayoutMode,
  shouldShowSectionFilterBar,
  shouldShowTabsBar,
  shouldStretchOrphanFormField,
} from './adaptiveLayout';

test('Phase 37 (أ/ب): filterNonEmptySections removes empty sections completely', () => {
  const sections = [
    { id: 'sales', title: 'المبيعات', items: [{ key: 'pos' }, { key: 'invoices', visible: false }] },
    { id: 'finance', title: 'المالية', items: [{ key: 'treasury', visible: false }] },
    { id: 'inventory', title: 'المخزون', items: [{ key: 'stock', visible: true }] },
  ];
  const result = filterNonEmptySections(sections);
  assert.equal(result.length, 2);
  assert.deepEqual(result.map((s) => s.id), ['sales', 'inventory']);
  assert.deepEqual(result[0].items.map((i) => i.key), ['pos']);
});

test('Phase 37 (ج): groupSectionsForBalancedGrid merges consecutive 1-tile sections', () => {
  const sections = [
    { id: 's1', title: 'قسم 1', items: [{ key: 'a' }] },
    { id: 's2', title: 'قسم 2', items: [{ key: 'b' }] },
    { id: 's3', title: 'قسم 3', items: [{ key: 'c' }] },
    { id: 's4', title: 'قسم 4', items: [{ key: 'd' }, { key: 'e' }] },
  ];
  const grouped = groupSectionsForBalancedGrid(sections, { mergeMaxSize: 1 });
  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].kind, 'merged');
  assert.deepEqual(grouped[0].items.map((i) => i.key), ['a', 'b', 'c']);
  assert.equal(grouped[1].kind, 'single');
  assert.equal(grouped[1].id, 's4');
});

test('Phase 37 (د): section filter bar hides when 0 or 1 section remains', () => {
  assert.equal(shouldShowSectionFilterBar(0), false);
  assert.equal(shouldShowSectionFilterBar(1), false);
  assert.equal(shouldShowSectionFilterBar(2), true);
  assert.equal(shouldShowSectionFilterBar(5), true);
});

test('Phase 37 (هـ/و): featured tile spans 2 cols ONLY when section has >=4 tiles & >=4 cols & not compact', () => {
  assert.equal(
    canFeaturedTileSpanTwoCols({
      isFeatured: true,
      sectionItemCount: 4,
      estimatedRowCols: 4,
      mode: 'grid',
    }),
    true
  );
  // Fewer than 4 tiles -> must NOT span
  assert.equal(
    canFeaturedTileSpanTwoCols({
      isFeatured: true,
      sectionItemCount: 3,
      estimatedRowCols: 4,
      mode: 'grid',
    }),
    false
  );
  // Row fits fewer than 4 cols -> must NOT span
  assert.equal(
    canFeaturedTileSpanTwoCols({
      isFeatured: true,
      sectionItemCount: 6,
      estimatedRowCols: 3,
      mode: 'grid',
    }),
    false
  );
  // Compact list mode -> must NOT span
  assert.equal(
    canFeaturedTileSpanTwoCols({
      isFeatured: true,
      sectionItemCount: 6,
      estimatedRowCols: 4,
      mode: 'compact_list',
    }),
    false
  );
  // Non-featured -> must NOT span
  assert.equal(
    canFeaturedTileSpanTwoCols({
      isFeatured: false,
      sectionItemCount: 6,
      estimatedRowCols: 4,
      mode: 'grid',
    }),
    false
  );
});

test('Phase 37 (ز): sparse (<4 screens) auto-upgrades grid to large_tiles, preserves compact_list', () => {
  assert.equal(resolveEffectiveHomeLayoutMode('grid', 3), 'large_tiles');
  assert.equal(resolveEffectiveHomeLayoutMode('grid', 1), 'large_tiles');
  assert.equal(resolveEffectiveHomeLayoutMode('grid', 4), 'grid');
  assert.equal(resolveEffectiveHomeLayoutMode('grid', 0), 'grid');
  assert.equal(resolveEffectiveHomeLayoutMode('compact_list', 2), 'compact_list');
  assert.equal(resolveEffectiveHomeLayoutMode('large_tiles', 10), 'large_tiles');
});

test('Phase 37 grid classes use repeat(auto-fill, minmax(190px, 1fr)) in standard grid mode', () => {
  const cls = getTileGridClasses('grid', 8);
  assert.match(cls, /repeat\(auto-fill,minmax\(190px,1fr\)\)/);
  assert.match(cls, /grid-cols-2/);
  const listCls = getTileGridClasses('compact_list', 5);
  assert.match(listCls, /grid-cols-1/);
});

test('Phase 37 (ح): filterVisibleColumns omits hidden columns & empty actions column', () => {
  const cols = [
    { key: 'name', visible: true },
    { key: 'purchasePrice', visible: false },
    { key: 'profit', visible: false },
    { key: 'actions', visible: true },
  ];
  const withActions = filterVisibleColumns(cols, { actionsColumnKey: 'actions', hasRowActions: true });
  assert.deepEqual(withActions.map((c) => c.key), ['name', 'actions']);

  const withoutActions = filterVisibleColumns(cols, { actionsColumnKey: 'actions', hasRowActions: false });
  assert.deepEqual(withoutActions.map((c) => c.key), ['name']);
});

test('Phase 37 (ح): FormGrid collapses to 1 column when only 1 field remains & stretches orphan', () => {
  assert.match(getFormGridClasses(1, 2), /grid-cols-1/);
  assert.doesNotMatch(getFormGridClasses(1, 2), /md:grid-cols-2/);
  assert.match(getFormGridClasses(2, 2), /md:grid-cols-2/);
  assert.equal(shouldStretchOrphanFormField(2, 3, 2), true);
  assert.equal(shouldStretchOrphanFormField(1, 2, 2), false);
});

test('Phase 37 (ط): KPI strip balances remaining cards evenly across full width', () => {
  assert.equal(getKpiGridClasses(0), '');
  assert.match(getKpiGridClasses(1), /grid-cols-1/);
  assert.match(getKpiGridClasses(2), /sm:grid-cols-2/);
  assert.match(getKpiGridClasses(3), /sm:grid-cols-3/);
  assert.match(getKpiGridClasses(4), /lg:grid-cols-4/);
  assert.match(getKpiGridClasses(5), /auto-fit/);
});

test('Phase 37: TabsBar hides when <=1 visible tab & filterVisibleItems strips hidden nodes', () => {
  assert.equal(shouldShowTabsBar(0), false);
  assert.equal(shouldShowTabsBar(1), false);
  assert.equal(shouldShowTabsBar(2), true);

  const visible = filterVisibleItems([
    { key: 'a', visible: true },
    { key: 'b', visible: false },
    { key: 'c' },
  ]);
  assert.deepEqual(visible.map((v) => v.key), ['a', 'c']);
});
