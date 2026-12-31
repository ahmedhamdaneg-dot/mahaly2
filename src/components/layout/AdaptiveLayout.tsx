import React from 'react';
import { HomeLayoutMode } from '../../types/tenantCustomization';
import { tGlobal } from '../../i18n/engine';
import {
  AdaptiveItemBase,
  canFeaturedTileSpanTwoCols,
  filterVisibleColumns,
  filterVisibleItems,
  getFormGridClasses,
  getKpiGridClasses,
  getTileGridClasses,
  resolveEffectiveHomeLayoutMode,
  shouldShowTabsBar,
  shouldStretchOrphanFormField,
} from '../../utils/adaptiveLayout';

// ---------------------------------------------------------------------------
// TileGrid — Adaptive grid for Home Launcher cards / module tiles
// ---------------------------------------------------------------------------
export interface TileGridItem extends AdaptiveItemBase {
  featured?: boolean;
  node: React.ReactNode | ((ctx: { canSpanTwoCols: boolean; effectiveMode: HomeLayoutMode }) => React.ReactNode);
}

export interface TileGridProps {
  items: TileGridItem[];
  mode?: HomeLayoutMode;
  totalVisibleScreens?: number;
  className?: string;
}

export const TileGrid: React.FC<TileGridProps> = ({
  items,
  mode = 'grid',
  totalVisibleScreens,
  className = '',
}) => {
  const visibleItems = filterVisibleItems(items);
  if (visibleItems.length === 0) return null;

  const effectiveMode = resolveEffectiveHomeLayoutMode(
    mode,
    totalVisibleScreens ?? visibleItems.length
  );
  const gridClasses = getTileGridClasses(effectiveMode, visibleItems.length);

  return (
    <div className={`${gridClasses} ${className}`}>
      {visibleItems.map((item) => {
        // Tailwind breakpoints map: lg/xl container (>=1024px within max-w-[1400px]) fits >=4 cols of 190px.
        // We compute logical eligibility strictly (section has >= 4 items & not compact_list).
        const eligibleForSpan = canFeaturedTileSpanTwoCols({
          isFeatured: Boolean(item.featured),
          sectionItemCount: visibleItems.length,
          estimatedRowCols: 4,
          mode: effectiveMode,
        });

        const spanClass = eligibleForSpan ? 'lg:col-span-2' : '';

        return (
          <div key={item.key} className={`min-w-0 h-full ${spanClass}`}>
            {typeof item.node === 'function'
              ? item.node({ canSpanTwoCols: eligibleForSpan, effectiveMode })
              : item.node}
          </div>
        );
      })}
    </div>
  );
};

// ---------------------------------------------------------------------------
// KpiStrip — Evenly distributed KPI summary strip
// ---------------------------------------------------------------------------
export interface KpiStripItem extends AdaptiveItemBase {
  node: React.ReactNode;
}

export interface KpiStripProps {
  items: KpiStripItem[];
  className?: string;
}

export const KpiStrip: React.FC<KpiStripProps> = ({ items, className = '' }) => {
  const visibleItems = filterVisibleItems(items);
  if (visibleItems.length === 0) return null;

  return (
    <div className={`${getKpiGridClasses(visibleItems.length)} ${className}`}>
      {visibleItems.map((item) => (
        <div key={item.key} className="min-w-0 h-full">
          {item.node}
        </div>
      ))}
    </div>
  );
};

// ---------------------------------------------------------------------------
// ActionBar — Auto-collapsing, gap-free RTL action button container
// ---------------------------------------------------------------------------
export interface ActionBarItem extends AdaptiveItemBase {
  node: React.ReactNode;
}

export interface ActionBarProps {
  items: ActionBarItem[];
  className?: string;
  align?: 'start' | 'end' | 'center' | 'between';
  wrap?: boolean;
}

export const ActionBar: React.FC<ActionBarProps> = ({
  items,
  className = '',
  align = 'start',
  wrap = true,
}) => {
  const visibleItems = filterVisibleItems(items);
  if (visibleItems.length === 0) return null;

  const alignClass =
    align === 'end'
      ? 'justify-end'
      : align === 'center'
      ? 'justify-center'
      : align === 'between'
      ? 'justify-between'
      : 'justify-start';

  return (
    <div
      className={`flex items-center gap-2 ${wrap ? 'flex-wrap' : 'flex-nowrap'} ${alignClass} ${className}`}
    >
      {visibleItems.map((item) => (
        <React.Fragment key={item.key}>{item.node}</React.Fragment>
      ))}
    </div>
  );
};

// ---------------------------------------------------------------------------
// FormGrid — Auto-reflowing form field grid (2/3 cols → 1 col when needed)
// ---------------------------------------------------------------------------
export interface FormGridField extends AdaptiveItemBase {
  fullWidth?: boolean;
  node: React.ReactNode;
}

export interface FormGridProps {
  fields: FormGridField[];
  maxCols?: 2 | 3;
  stretchOrphan?: boolean;
  className?: string;
}

export const FormGrid: React.FC<FormGridProps> = ({
  fields,
  maxCols = 2,
  stretchOrphan = false,
  className = '',
}) => {
  const visibleFields = filterVisibleItems(fields);
  if (visibleFields.length === 0) return null;

  const gridClass = getFormGridClasses(visibleFields.length, maxCols);

  return (
    <div className={`${gridClass} ${className}`}>
      {visibleFields.map((field, index) => {
        const spanAll =
          field.fullWidth ||
          (stretchOrphan && shouldStretchOrphanFormField(index, visibleFields.length, maxCols));
        const spanClass = spanAll
          ? maxCols === 3
            ? 'sm:col-span-2 lg:col-span-3'
            : 'md:col-span-2'
          : '';
        return (
          <div key={field.key} className={`min-w-0 ${spanClass}`}>
            {field.node}
          </div>
        );
      })}
    </div>
  );
};

// ---------------------------------------------------------------------------
// TabsBar — Hides itself completely when 0 or 1 visible tab remains
// ---------------------------------------------------------------------------
export interface AdaptiveTabItem extends AdaptiveItemBase {
  label: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
}

export interface TabsBarProps {
  tabs: AdaptiveTabItem[];
  activeKey: string;
  onChange: (key: string) => void;
  className?: string;
  variant?: 'underline' | 'segmented';
}

export const TabsBar: React.FC<TabsBarProps> = ({
  tabs,
  activeKey,
  onChange,
  className = '',
  variant = 'segmented',
}) => {
  const visibleTabs = filterVisibleItems(tabs);
  if (!shouldShowTabsBar(visibleTabs.length)) return null;

  if (variant === 'underline') {
    return (
      <div
        role="tablist"
        className={`flex items-center gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-700 ${className}`}
      >
        {visibleTabs.map((tab) => {
          const isActive = tab.key === activeKey;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onChange(tab.key)}
              className={`min-h-[44px] px-4 inline-flex items-center gap-2 whitespace-nowrap text-sm font-semibold border-b-2 transition-colors ${
                isActive
                  ? 'border-blue-600 text-blue-600 dark:text-blue-400 dark:border-blue-400'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {tab.badge}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="tablist"
      className={`inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 ${className}`}
    >
      {visibleTabs.map((tab) => {
        const isActive = tab.key === activeKey;
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(tab.key)}
            className={`min-h-[44px] px-4 rounded-lg inline-flex items-center gap-2 whitespace-nowrap text-sm font-semibold transition-all ${
              isActive
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
            {tab.badge}
          </button>
        );
      })}
    </div>
  );
};

// ---------------------------------------------------------------------------
// DataTable — Completely omits hidden columns and empty Actions column
// ---------------------------------------------------------------------------
export interface DataTableColumn<T> extends AdaptiveItemBase {
  header: React.ReactNode;
  headerClassName?: string;
  cellClassName?: string;
  renderCell: (row: T, index: number) => React.ReactNode;
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  rows: T[];
  rowKey: (row: T, index: number) => string;
  actionsColumnKey?: string;
  hasRowActions?: boolean;
  emptyState?: React.ReactNode;
  className?: string;
  tableClassName?: string;
  rowClassName?: (row: T, index: number) => string;
  onRowClick?: (row: T, index: number) => void;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  actionsColumnKey = 'actions',
  hasRowActions = true,
  emptyState,
  className = '',
  tableClassName = '',
  rowClassName,
  onRowClick,
}: DataTableProps<T>) {
  const visibleColumns = filterVisibleColumns(columns, {
    actionsColumnKey,
    hasRowActions,
  });

  if (visibleColumns.length === 0) return null;

  return (
    <div className={`overflow-x-auto ${className}`}>
      <table className={`w-full text-start border-collapse ${tableClassName}`}>
        <thead>
          <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/60 text-xs font-bold text-slate-600 dark:text-slate-300">
            {visibleColumns.map((col) => (
              <th
                key={col.key}
                className={`py-3 px-3 whitespace-nowrap ${col.headerClassName || ''}`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={visibleColumns.length}
                className="py-10 px-4 text-center text-sm text-slate-500 dark:text-slate-400"
              >
                {emptyState ?? tGlobal('sharedUi.noData')}
              </td>
            </tr>
          ) : (
            rows.map((row, idx) => (
              <tr
                key={rowKey(row, idx)}
                onClick={onRowClick ? () => onRowClick(row, idx) : undefined}
                className={`${onRowClick ? 'cursor-pointer' : ''} transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40 ${
                  rowClassName ? rowClassName(row, idx) : ''
                }`}
              >
                {visibleColumns.map((col) => (
                  <td
                    key={col.key}
                    className={`py-3 px-3 align-middle ${col.cellClassName || ''}`}
                  >
                    {col.renderCell(row, idx)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
