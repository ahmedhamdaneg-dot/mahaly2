import { InventoryValuationMethod } from '../types/store';
import { formatNumber } from '../utils/formatters';

export function formatValuationMethodLabel(
  t: (key: string, params?: Record<string, string | number>) => string,
  method?: InventoryValuationMethod,
  midpointPercent = 50
): string {
  if (method === 'sell') return t('valuation.methodSell');
  if (method === 'midpoint') {
    const pct = Math.min(100, Math.max(0, Number(midpointPercent) || 0));
    return t('valuation.methodMidpoint', { pct: formatNumber(pct) });
  }
  return t('valuation.methodCost');
}
