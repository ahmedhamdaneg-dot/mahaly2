import { INITIAL_STORE_STATE } from '../data/seedData';
import { StoreState } from '../types/store';
import { generateBaselineJournalEntries } from '../utils/accounting';
import { getActiveStorageKey, LIVE_STORAGE_KEY } from '../utils/appEnvironment';
import { repairDataIntegrity } from '../utils/integrity';
import { commitFullStoreOverwrite } from './firestoreSync';

export const LOCAL_STORAGE_KEY = LIVE_STORAGE_KEY;

export interface MigrationReport {
  source: 'localStorage' | 'jsonFile';
  productsCount: number;
  invoicesCount: number;
  customersCount: number;
  purchasesCount: number;
  branchesCount: number;
  journalEntriesCount: number;
  autoRepairedCount: number;
  uploadedToCloud: boolean;
  migratedAt: string;
}

export function normalizeLegacyStoreState(
  rawPartial: Partial<StoreState>
): StoreState {
  const merged: StoreState = {
    ...INITIAL_STORE_STATE,
    ...rawPartial,
    settings: {
      ...INITIAL_STORE_STATE.settings,
      ...(rawPartial.settings || {}),
    },
    branches:
      Array.isArray(rawPartial.branches) && rawPartial.branches.length > 0
        ? rawPartial.branches
        : INITIAL_STORE_STATE.branches,
    activeBranchId: rawPartial.activeBranchId || 'all',
    rolePermissions: {
      ...INITIAL_STORE_STATE.rolePermissions,
      ...(rawPartial.rolePermissions || {}),
    },
    journalEntries: Array.isArray(rawPartial.journalEntries)
      ? rawPartial.journalEntries
      : [],
    nextJournalNumber: rawPartial.nextJournalNumber || 1,
  };

  const baseline = generateBaselineJournalEntries(merged);
  merged.journalEntries = baseline.entries;
  merged.nextJournalNumber = Math.max(
    merged.nextJournalNumber,
    baseline.nextJournalNumber
  );

  const repaired = repairDataIntegrity(merged, 'ترحيل البيانات للسحابة');
  return repaired.nextState;
}

export function readLocalStorageStoreState(): StoreState | null {
  try {
    const raw = localStorage.getItem(getActiveStorageKey());
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoreState>;
    if (!parsed || !Array.isArray(parsed.products)) return null;
    return normalizeLegacyStoreState(parsed);
  } catch {
    return null;
  }
}

export async function migrateLocalStoreToCloud(
  sourceState?: StoreState,
  sourceKind: 'localStorage' | 'jsonFile' = 'localStorage'
): Promise<MigrationReport> {
  const base = sourceState
    ? normalizeLegacyStoreState(sourceState)
    : readLocalStorageStoreState();
  if (!base) {
    throw new Error('لا توجد بيانات محلية صالحة للترحيل إلى السحابة.');
  }

  const repairedBefore = repairDataIntegrity(base, 'ترحيل البيانات للسحابة');
  const cleanState = repairedBefore.nextState;

  await commitFullStoreOverwrite(cleanState);

  return {
    source: sourceKind,
    productsCount: cleanState.products.length,
    invoicesCount: cleanState.invoices.length,
    customersCount: cleanState.customers.length,
    purchasesCount: cleanState.purchaseInvoices.length,
    branchesCount: cleanState.branches.length,
    journalEntriesCount: cleanState.journalEntries.length,
    autoRepairedCount: repairedBefore.fixedCount,
    uploadedToCloud: true,
    migratedAt: new Date().toISOString(),
  };
}
