import { HomeLayoutMode } from '../types/tenantCustomization';

export type ResolvedHomeLayoutMode = HomeLayoutMode;

export interface AdaptiveItemBase {
  key: string;
  visible?: boolean;
}

export interface AdaptiveSection<T extends AdaptiveItemBase = AdaptiveItemBase> {
  id: string;
  title: string;
  items: T[];
}

export interface GroupedAdaptiveSection<T extends AdaptiveItemBase = AdaptiveItemBase> {
  kind: 'single' | 'merged';
  id: string;
  title: string;
  items: T[];
  subSections: { id: string; title: string; items: T[] }[];
}

export const HOME_LAYOUT_MODES: { value: HomeLayoutMode; label: string; description: string }[] = [
  {
    value: 'grid',
    label: 'شبكة متوازنة (افتراضي)',
    description: 'بلاطات متساوية تملأ العرض تلقائياً بحد أدنى 190px للبلاطة.',
  },
  {
    value: 'large_tiles',
    label: 'بلاطات كبيرة',
    description: 'بطاقات أوسع وأوضح مناسبة للفرق أو الحسابات ذات الشاشات القليلة.',
  },
  {
    value: 'compact_list',
    label: 'قائمة مضغوطة',
    description: 'صفوف سريعة ومرتبة تستهلك ارتفاعاً أقل وتناسب الشاشات المزدحمة.',
  },
];

/**
 * Filter out any hidden/disabled items before rendering.
 * Never reserves empty placeholders for hidden items.
 */
export function filterVisibleItems<T extends AdaptiveItemBase>(items: readonly T[]): T[] {
  return items.filter((item) => item.visible !== false);
}

/**
 * Auto-upgrades layout to `large_tiles` when total visible screens are fewer than 4
 * (unless the user explicitly selected `compact_list`).
 */
export function resolveEffectiveHomeLayoutMode(
  configuredMode: HomeLayoutMode | undefined | null,
  totalVisibleItems: number
): ResolvedHomeLayoutMode {
  const mode: HomeLayoutMode =
    configuredMode === 'compact_list' || configuredMode === 'large_tiles' ? configuredMode : 'grid';
  if (totalVisibleItems > 0 && totalVisibleItems < 4 && mode === 'grid') {
    return 'large_tiles';
  }
  return mode;
}

/**
 * Determines whether a featured tile (e.g., POS) may span 2 columns.
 * Rule (Phase 37): ONLY when the row fits >= 4 columns AND the section has >= 4 visible tiles.
 * Never changes row height (same uniform height as neighboring tiles).
 */
export function canFeaturedTileSpanTwoCols(params: {
  isFeatured: boolean;
  sectionItemCount: number;
  estimatedRowCols: number;
  mode: ResolvedHomeLayoutMode;
}): boolean {
  const { isFeatured, sectionItemCount, estimatedRowCols, mode } = params;
  if (!isFeatured) return false;
  if (mode === 'compact_list') return false;
  return sectionItemCount >= 4 && estimatedRowCols >= 4;
}

/**
 * Computes responsive grid CSS template classes for TileGrid.
 * Uses `repeat(auto-fill, minmax(190px, 1fr))` in standard grid mode so uniform width/height
 * is maintained even with 1–2 items, preventing distorted ultra-wide tiles.
 */
export function getTileGridClasses(mode: ResolvedHomeLayoutMode, totalVisibleItems: number): string {
  if (mode === 'compact_list') {
    if (totalVisibleItems <= 1) {
      return 'grid grid-cols-1 max-w-xl gap-3';
    }
    return 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3';
  }
  if (mode === 'large_tiles') {
    if (totalVisibleItems <= 1) {
      return 'grid grid-cols-1 max-w-md gap-4';
    }
    if (totalVisibleItems === 2) {
      return 'grid grid-cols-1 sm:grid-cols-2 max-w-3xl gap-4';
    }
    return 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-4';
  }
  // Standard Phase 37 grid: 2 cols on mobile, repeat(auto-fill, minmax(12rem, 1fr)) on sm+
  return 'grid grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-3 sm:gap-4';
}

/**
 * Removes empty sections completely so no orphaned headings remain.
 */
export function filterNonEmptySections<T extends AdaptiveItemBase>(
  sections: readonly AdaptiveSection<T>[]
): AdaptiveSection<T>[] {
  return sections
    .map((sec) => ({
      ...sec,
      items: filterVisibleItems(sec.items),
    }))
    .filter((sec) => sec.items.length > 0);
}

/**
 * Section filter bar visibility rule (Phase 37):
 * Show only when there are 2 or more non-empty sections.
 */
export function shouldShowSectionFilterBar(nonEmptySectionCount: number): boolean {
  return nonEmptySectionCount > 1;
}

/**
 * Tab bar visibility rule (Phase 37):
 * Hide the tab bar completely when 0 or 1 visible tab remains.
 */
export function shouldShowTabsBar(visibleTabCount: number): boolean {
  return visibleTabCount > 1;
}

/**
 * Groups consecutive tiny sections (1 tile each) together so they share a single balanced grid
 * with compact sub-headers, eliminating awkward large vertical whitespace gaps.
 */
export function groupSectionsForBalancedGrid<T extends AdaptiveItemBase>(
  sections: readonly AdaptiveSection<T>[],
  options?: { mergeMaxSize?: number }
): GroupedAdaptiveSection<T>[] {
  const mergeMaxSize = options?.mergeMaxSize ?? 1;
  const result: GroupedAdaptiveSection<T>[] = [];
  let buffer: AdaptiveSection<T>[] = [];

  const flush = () => {
    if (buffer.length === 0) return;
    if (buffer.length === 1) {
      const only = buffer[0];
      result.push({
        kind: 'single',
        id: only.id,
        title: only.title,
        items: only.items,
        subSections: [only],
      });
    } else {
      result.push({
        kind: 'merged',
        id: buffer.map((s) => s.id).join('__'),
        title: buffer.map((s) => s.title).join(' · '),
        items: buffer.flatMap((s) => s.items),
        subSections: [...buffer],
      });
    }
    buffer = [];
  };

  for (const sec of sections) {
    if (sec.items.length <= mergeMaxSize) {
      buffer.push(sec);
    } else {
      flush();
      result.push({
        kind: 'single',
        id: sec.id,
        title: sec.title,
        items: sec.items,
        subSections: [sec],
      });
    }
  }
  flush();
  return result;
}

/**
 * Determines optimal column class for KPI summary cards so remaining cards
 * stretch evenly across the full container width (e.g., 1 card = full/centered,
 * 2 cards = 50/50, 3 cards = thirds, 4+ cards = responsive auto-fit).
 */
export function getKpiGridClasses(visibleCount: number): string {
  if (visibleCount <= 0) return '';
  if (visibleCount === 1) return 'grid grid-cols-1 gap-3';
  if (visibleCount === 2) return 'grid grid-cols-1 sm:grid-cols-2 gap-3';
  if (visibleCount === 3) return 'grid grid-cols-1 sm:grid-cols-3 gap-3';
  if (visibleCount === 4) return 'grid grid-cols-2 lg:grid-cols-4 gap-3';
  return 'grid grid-cols-2 sm:grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3';
}

/**
 * Determines optimal column class for FormGrid based on visible field count.
 * Reflows automatically from 2/3 columns down to 1 column when only 1 field remains.
 */
export function getFormGridClasses(
  visibleFieldCount: number,
  maxCols: 2 | 3 = 2
): string {
  if (visibleFieldCount <= 1) {
    return 'grid grid-cols-1 gap-3';
  }
  if (maxCols === 3 && visibleFieldCount >= 3) {
    return 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3';
  }
  return 'grid grid-cols-1 md:grid-cols-2 gap-3';
}

/**
 * Filters table columns and optionally drops an actions column if `hasRowActions` is false.
 */
export function filterVisibleColumns<T extends AdaptiveItemBase>(
  columns: readonly T[],
  options?: { actionsColumnKey?: string; hasRowActions?: boolean }
): T[] {
  const actionsKey = options?.actionsColumnKey;
  const hasRowActions = options?.hasRowActions ?? true;
  return columns.filter((col) => {
    if (col.visible === false) return false;
    if (actionsKey && col.key === actionsKey && !hasRowActions) return false;
    return true;
  });
}

/**
 * Returns true if the last field in a multi-column form grid is orphaned on a new row,
 * allowing callers to stretch it full width for visual balance.
 */
export function shouldStretchOrphanFormField(
  index: number,
  visibleCount: number,
  cols: number
): boolean {
  if (cols <= 1 || visibleCount <= 1) return false;
  return index === visibleCount - 1 && visibleCount % cols === 1;
}
