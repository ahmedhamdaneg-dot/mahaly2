import { StoreState } from '../types/store';
import {
  AppEnvironment,
  getActiveEnvironment,
  getActiveStoreId,
} from './appEnvironment';
import { roundMoney, roundQuantity } from './rounding';
import { normalizeStoreSnapshot, sanitizeUsers } from './storePersistence';

export type BackupKind = 'auto_daily' | 'manual' | 'pre_restore';

export interface BackupSummaryMetrics {
  productsCount: number;
  totalStockUnits: number;
  inventoryCostValue: number;
  invoicesCount: number;
  totalSalesAmount: number;
  customersCount: number;
  totalCustomerBalances: number;
  treasuryBalance: number;
  journalEntriesCount: number;
}

export interface BackupSnapshotRecord {
  id: string;
  createdAt: string;
  dateKey: string;
  kind: BackupKind;
  env: AppEnvironment;
  note?: string;
  summary: BackupSummaryMetrics;
  payloadJson: string;
}

const MAX_BACKUPS_PER_ENV = 10;

export function getBackupHistoryKey(
  env: AppEnvironment = getActiveEnvironment(),
  tenantId?: string | null
): string {
  const base =
    env === 'staging'
      ? 'almakhzan_backup_history_staging_v1'
      : 'almakhzan_backup_history_live_v1';
  const effectiveTenant = (tenantId ?? getActiveStoreId() ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 96);
  return effectiveTenant ? `${base}__t_${effectiveTenant}` : base;
}

export function computeBackupSummary(state: StoreState): BackupSummaryMetrics {
  const products = state.products || [];
  const invoices = state.invoices || [];
  const customers = state.customers || [];
  const txs = state.treasuryTransactions || [];

  const totalStockUnits = roundQuantity(
    products.reduce((s, p) => s + (Number(p.stock) || 0), 0)
  );
  const inventoryCostValue = roundMoney(
    products.reduce((s, p) => s + (Number(p.stock) || 0) * (Number(p.purchasePrice) || 0), 0)
  );
  const totalSalesAmount = roundMoney(
    invoices.reduce((s, inv) => s + (Number(inv.total) || 0), 0)
  );
  const totalCustomerBalances = roundMoney(
    customers
      .filter((c) => c.type !== 'supplier')
      .reduce((s, c) => s + (Number(c.balance) || 0), 0)
  );
  const totalIn = txs
    .filter((t) => t.type === 'in')
    .reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const totalOut = txs
    .filter((t) => t.type === 'out')
    .reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const treasuryBalance = roundMoney(
    (Number(state.treasuryOpeningBalance) || 0) + totalIn - totalOut
  );

  return {
    productsCount: products.length,
    totalStockUnits,
    inventoryCostValue,
    invoicesCount: invoices.length,
    totalSalesAmount,
    customersCount: customers.length,
    totalCustomerBalances,
    treasuryBalance,
    journalEntriesCount: (state.journalEntries || []).length,
  };
}

export function listBackupSnapshots(
  env: AppEnvironment = getActiveEnvironment()
): BackupSnapshotRecord[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(getBackupHistoryKey(env));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is BackupSnapshotRecord =>
        Boolean(item && typeof item.id === 'string' && typeof item.payloadJson === 'string')
    );
  } catch {
    return [];
  }
}

function writeBackupSnapshots(
  records: BackupSnapshotRecord[],
  env: AppEnvironment
): BackupSnapshotRecord[] {
  if (typeof localStorage === 'undefined') return records;
  const key = getBackupHistoryKey(env);
  let trimmed = records.slice(0, MAX_BACKUPS_PER_ENV);

  while (trimmed.length > 0) {
    try {
      localStorage.setItem(key, JSON.stringify(trimmed));
      return trimmed;
    } catch {
      // Storage quota full: drop the oldest record and retry
      trimmed = trimmed.slice(0, trimmed.length - 1);
    }
  }
  return [];
}

export function createBackupSnapshot(
  state: StoreState,
  kind: BackupKind,
  env: AppEnvironment = getActiveEnvironment(),
  note?: string
): BackupSnapshotRecord {
  const now = new Date();
  const createdAt = now.toISOString();
  const dateKey = createdAt.slice(0, 10);
  const sanitizedState: StoreState = {
    ...state,
    users: sanitizeUsers(state.users),
  };

  const record: BackupSnapshotRecord = {
    id: `bak-${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt,
    dateKey,
    kind,
    env,
    note,
    summary: computeBackupSummary(sanitizedState),
    payloadJson: JSON.stringify(sanitizedState),
  };

  const existing = listBackupSnapshots(env);
  const next = [record, ...existing].slice(0, MAX_BACKUPS_PER_ENV);
  writeBackupSnapshots(next, env);
  return record;
}

export function ensureDailyAutoBackup(
  state: StoreState,
  env: AppEnvironment = getActiveEnvironment()
): { created: boolean; record: BackupSnapshotRecord | null } {
  const todayKey = new Date().toISOString().slice(0, 10);
  const existing = listBackupSnapshots(env);
  const todayAuto = existing.find(
    (b) => b.kind === 'auto_daily' && b.dateKey === todayKey
  );
  if (todayAuto) {
    return { created: false, record: todayAuto };
  }
  const record = createBackupSnapshot(
    state,
    'auto_daily',
    env,
    `نسخة احتياطية يومية تلقائية (${todayKey})`
  );
  return { created: true, record };
}

export function deleteBackupSnapshot(
  id: string,
  env: AppEnvironment = getActiveEnvironment()
): BackupSnapshotRecord[] {
  const existing = listBackupSnapshots(env);
  const next = existing.filter((b) => b.id !== id);
  return writeBackupSnapshots(next, env);
}

export function parseBackupSnapshotPayload(payloadJson: string): StoreState {
  const raw = JSON.parse(payloadJson) as Partial<StoreState>;
  const normalized = normalizeStoreSnapshot(raw);
  if (!normalized) {
    throw new Error('ملف النسخة الاحتياطية غير صالح أو تالف.');
  }
  return normalized;
}
