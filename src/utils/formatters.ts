import {
  formatCurrencyByPrefs,
  formatDateByPrefs,
  formatDateTimeByPrefs,
  formatNumberByPrefs,
  formatTimeByPrefs,
} from '../i18n/engine';

export function formatCurrency(amount: number, currency?: string): string {
  return formatCurrencyByPrefs(amount, currency);
}

export function formatNumber(value: number): string {
  return formatNumberByPrefs(value);
}

export function formatTimeArabic(iso: string): string {
  return formatTimeByPrefs(iso);
}

export function formatDateArabic(iso: string): string {
  return formatDateByPrefs(iso);
}

export function formatDateTimeArabic(iso: string): string {
  return formatDateTimeByPrefs(iso);
}

export function isSameDay(isoA: string, dateB: Date = new Date()): boolean {
  const a = new Date(isoA);
  return (
    a.getFullYear() === dateB.getFullYear() &&
    a.getMonth() === dateB.getMonth() &&
    a.getDate() === dateB.getDate()
  );
}
