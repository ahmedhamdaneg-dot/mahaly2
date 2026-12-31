import { doc, getDoc, setDoc } from 'firebase/firestore';
import { isVerifiedOwnerIdentity } from '../config/ownerConfig';
import { auth, db } from '../firebase';
import {
  BusinessProfile,
  BusinessProfileId,
  TenantAdaptiveState,
} from '../types/businessProfile';
import {
  BUILT_IN_BUSINESS_PROFILES,
  createEmptyTenantAdaptiveState,
} from '../utils/businessProfiles';
import { LIVE_STORE_ID } from '../utils/appEnvironment';

const PROFILES_CATALOG_KEY = 'almakhzan_business_profiles_v1';
const TENANT_ADAPTIVE_PREFIX = 'almakhzan_adaptive_tenant_v1_';

function safeRead<T>(key: string, fallback: T): T {
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite(key: string, value: unknown): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

function stripUndefined<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function mergeWithBuiltInProfiles(
  saved: BusinessProfile[] | null | undefined
): BusinessProfile[] {
  if (!Array.isArray(saved) || saved.length === 0) {
    return BUILT_IN_BUSINESS_PROFILES.map((p) => ({ ...p }));
  }
  const byId = new Map<string, BusinessProfile>();
  for (const b of BUILT_IN_BUSINESS_PROFILES) {
    byId.set(b.id, { ...b });
  }
  for (const s of saved) {
    if (s && s.id && s.name) {
      byId.set(s.id, s);
    }
  }
  return Array.from(byId.values());
}

export function loadLocalBusinessProfiles(): BusinessProfile[] {
  const saved = safeRead<BusinessProfile[] | null>(PROFILES_CATALOG_KEY, null);
  return mergeWithBuiltInProfiles(saved);
}

export function saveLocalBusinessProfiles(profiles: BusinessProfile[]): void {
  safeWrite(PROFILES_CATALOG_KEY, stripUndefined(profiles));
}

function isCurrentOwnerVerified(): boolean {
  return isVerifiedOwnerIdentity(auth.currentUser?.email, auth.currentUser?.emailVerified);
}

export async function loadBusinessProfiles(): Promise<BusinessProfile[]> {
  const local = loadLocalBusinessProfiles();
  if (!isCurrentOwnerVerified()) {
    return local;
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return local;
  }
  try {
    const snap = await getDoc(doc(db, 'businessProfiles', 'catalog'));
    if (snap.exists()) {
      const data = snap.data() as { profiles?: BusinessProfile[] };
      if (Array.isArray(data.profiles) && data.profiles.length > 0) {
        const merged = mergeWithBuiltInProfiles(data.profiles);
        saveLocalBusinessProfiles(merged);
        return merged;
      }
    }
  } catch {
    // fallback cleanly to local catalog
  }
  return local;
}

export async function saveBusinessProfiles(
  profiles: BusinessProfile[]
): Promise<void> {
  const clean = stripUndefined(profiles);
  saveLocalBusinessProfiles(clean);
  if (!isCurrentOwnerVerified()) return;
  try {
    await setDoc(doc(db, 'businessProfiles', 'catalog'), {
      id: 'catalog',
      profiles: clean,
      updatedAt: new Date().toISOString(),
    });
  } catch {
    // keep local persisted copy cleanly
  }
}

export function loadLocalTenantAdaptiveState(
  storeId = LIVE_STORE_ID,
  defaultProfileId: BusinessProfileId = 'building'
): TenantAdaptiveState {
  const fallback = createEmptyTenantAdaptiveState(storeId, defaultProfileId);
  const stored = safeRead<Partial<TenantAdaptiveState> | null>(
    `${TENANT_ADAPTIVE_PREFIX}${storeId}`,
    null
  );
  if (!stored) return fallback;
  return {
    ...fallback,
    ...stored,
    storeId,
    activeProfileId: stored.activeProfileId || defaultProfileId,
    productCustomFieldValues: stored.productCustomFieldValues || {},
    batches: Array.isArray(stored.batches) ? stored.batches : [],
    disposals: Array.isArray(stored.disposals) ? stored.disposals : [],
    variants: Array.isArray(stored.variants) ? stored.variants : [],
    serials: Array.isArray(stored.serials) ? stored.serials : [],
    promotions: Array.isArray(stored.promotions) ? stored.promotions : [],
    loyaltyAccounts: Array.isArray(stored.loyaltyAccounts)
      ? stored.loyaltyAccounts
      : [],
    scheduledDrugLogs: Array.isArray(stored.scheduledDrugLogs)
      ? stored.scheduledDrugLogs
      : [],
    demoItems: Array.isArray(stored.demoItems) ? stored.demoItems : [],
  };
}

export function saveLocalTenantAdaptiveState(
  state: TenantAdaptiveState
): TenantAdaptiveState {
  const clean: TenantAdaptiveState = stripUndefined({
    ...state,
    updatedAt: new Date().toISOString(),
  });
  safeWrite(`${TENANT_ADAPTIVE_PREFIX}${clean.storeId}`, clean);
  return clean;
}

export async function syncTenantAdaptiveStateToCloud(
  state: TenantAdaptiveState
): Promise<void> {
  const clean = saveLocalTenantAdaptiveState(state);
  if (!auth.currentUser) return;
  try {
    await setDoc(doc(db, 'adaptiveTenantData', clean.storeId), {
      storeId: clean.storeId,
      activeProfileId: clean.activeProfileId,
      customTerminologyOverrides: clean.customTerminologyOverrides || {},
      customFieldsExtra: clean.customFieldsExtra || [],
      batches: clean.batches.slice(0, 500),
      disposals: clean.disposals.slice(0, 200),
      variants: clean.variants.slice(0, 500),
      serials: clean.serials.slice(0, 500),
      promotions: clean.promotions.slice(0, 100),
      loyaltyEnabled: Boolean(clean.loyaltyEnabled),
      loyaltyPointsPerCurrency: clean.loyaltyPointsPerCurrency,
      loyaltyPointValue: clean.loyaltyPointValue,
      scheduledDrugLogs: clean.scheduledDrugLogs.slice(0, 500),
      updatedAt: clean.updatedAt,
    });
  } catch {
    // localStorage keeps tenant state completely intact if offline or rule blocks
  }
}

export async function loadTenantAdaptiveState(
  storeId = LIVE_STORE_ID,
  defaultProfileId: BusinessProfileId = 'building'
): Promise<TenantAdaptiveState> {
  const local = loadLocalTenantAdaptiveState(storeId, defaultProfileId);
  if (typeof navigator !== 'undefined' && !navigator.onLine) return local;
  if (!auth.currentUser) return local;
  try {
    const snap = await getDoc(doc(db, 'adaptiveTenantData', storeId));
    if (snap.exists()) {
      const remote = snap.data() as Partial<TenantAdaptiveState>;
      const merged: TenantAdaptiveState = {
        ...local,
        ...remote,
        storeId,
        activeProfileId: remote.activeProfileId || local.activeProfileId,
        productCustomFieldValues: local.productCustomFieldValues,
        demoItems: local.demoItems,
      };
      saveLocalTenantAdaptiveState(merged);
      return merged;
    }
  } catch {
    // keep isolated local state
  }
  return local;
}
