import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  setDoc,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import {
  Client360Record,
  DEFAULT_FIREBASE_PRICING,
  FirebasePricingConfig,
  TenantPerksProjection,
} from '../types/client360';
import { SaaSClientRecord } from '../types/marketing';
import { BOOTSTRAP_ADMIN_EMAILS } from './firestoreSync';
import {
  buildTenantPerksProjection,
  createDefaultClient360,
} from '../utils/client360Helpers';

const OWNER_360_LOCAL_KEY = 'almakhzan_owner_client360_v1';
const TENANT_PERKS_LOCAL_PREFIX = 'almakhzan_tenant_perks_v1_';
const FIREBASE_PRICING_LOCAL_KEY = 'almakhzan_owner_firebase_pricing_v1';

function safeId(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
}

function hasBootstrapOwnerAuth(): boolean {
  const email = auth.currentUser?.email?.trim().toLowerCase() || '';
  return Boolean(
    auth.currentUser &&
      auth.currentUser.emailVerified &&
      BOOTSTRAP_ADMIN_EMAILS.includes(email)
  );
}

export function loadLocalAllClient360(): Record<string, Client360Record> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(OWNER_360_LOCAL_KEY);
    return raw ? (JSON.parse(raw) as Record<string, Client360Record>) : {};
  } catch {
    return {};
  }
}

function saveLocalAllClient360(map: Record<string, Client360Record>): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(OWNER_360_LOCAL_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function loadLocalFirebasePricing(): FirebasePricingConfig {
  if (typeof window === 'undefined') return DEFAULT_FIREBASE_PRICING;
  try {
    const raw = localStorage.getItem(FIREBASE_PRICING_LOCAL_KEY);
    if (!raw) return DEFAULT_FIREBASE_PRICING;
    return { ...DEFAULT_FIREBASE_PRICING, ...(JSON.parse(raw) as Partial<FirebasePricingConfig>) };
  } catch {
    return DEFAULT_FIREBASE_PRICING;
  }
}

export function saveLocalFirebasePricing(config: FirebasePricingConfig): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(FIREBASE_PRICING_LOCAL_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

export function readLocalTenantPerks(tenantId: string): TenantPerksProjection | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`${TENANT_PERKS_LOCAL_PREFIX}${safeId(tenantId)}`);
    return raw ? (JSON.parse(raw) as TenantPerksProjection) : null;
  } catch {
    return null;
  }
}

function writeLocalTenantPerks(proj: TenantPerksProjection): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      `${TENANT_PERKS_LOCAL_PREFIX}${safeId(proj.tenantId)}`,
      JSON.stringify(proj)
    );
  } catch {
    // ignore storage quota errors
  }
}

export async function loadAllOwnerClient360(): Promise<Record<string, Client360Record>> {
  const local = loadLocalAllClient360();
  if (!hasBootstrapOwnerAuth()) return local;
  try {
    const snap = await getDocs(collection(db, 'ownerClient360'));
    const next: Record<string, Client360Record> = { ...local };
    snap.forEach((docSnap) => {
      const data = docSnap.data() as Client360Record;
      if (data && data.clientId) {
        next[data.clientId] = data;
      }
    });
    saveLocalAllClient360(next);
    return next;
  } catch {
    return local;
  }
}

export async function saveOwnerClient360(
  client: SaaSClientRecord,
  record: Client360Record,
  options?: { featureActivatedNotice?: string; trustedNowMs?: number }
): Promise<{ record: Client360Record; projection: TenantPerksProjection }> {
  const nowMs = options?.trustedNowMs ?? Date.now();
  const stamped: Client360Record = {
    ...record,
    clientId: client.id,
    updatedAt: new Date(nowMs).toISOString(),
  };

  // Clamp receipt images / notes size so Firestore doc stays safely below 1MB
  const cleanPayments = (stamped.billing.payments || []).slice(0, 120).map((p) => ({
    ...p,
    note: (p.note || '').slice(0, 500),
    referenceNumber: (p.referenceNumber || '').slice(0, 80),
    receiptImageUrl:
      p.receiptImageUrl && p.receiptImageUrl.length <= 120000
        ? p.receiptImageUrl
        : undefined,
  }));

  const payload: Client360Record = {
    ...stamped,
    privateNotes: (stamped.privateNotes || '').slice(0, 8000),
    tasks: (stamped.tasks || []).slice(0, 100),
    timeline: (stamped.timeline || []).slice(0, 80),
    perkHistory: (stamped.perkHistory || []).slice(0, 60),
    billing: {
      ...stamped.billing,
      payments: cleanPayments,
      renewals: (stamped.billing.renewals || []).slice(0, 80),
    },
  };

  const localAll = loadLocalAllClient360();
  localAll[client.id] = payload;
  saveLocalAllClient360(localAll);

  const projection = buildTenantPerksProjection(
    client,
    payload,
    nowMs,
    options?.featureActivatedNotice
  );
  writeLocalTenantPerks(projection);

  if (hasBootstrapOwnerAuth()) {
    try {
      await setDoc(doc(db, 'ownerClient360', safeId(client.id)), payload);
      await setDoc(doc(db, 'tenantPerks', safeId(client.id)), projection);
    } catch {
      // Local mirror keeps Owner working offline; rules deploy activates cloud persistence
    }
  }

  return { record: payload, projection };
}

export async function getOrInitOwnerClient360(
  client: SaaSClientRecord
): Promise<Client360Record> {
  const local = loadLocalAllClient360()[client.id];
  if (!hasBootstrapOwnerAuth()) return local || createDefaultClient360(client);
  try {
    const snap = await getDoc(doc(db, 'ownerClient360', safeId(client.id)));
    if (snap.exists()) {
      const data = snap.data() as Client360Record;
      const all = loadLocalAllClient360();
      all[client.id] = data;
      saveLocalAllClient360(all);
      return data;
    }
  } catch {
    // ignore offline error
  }
  return local || createDefaultClient360(client);
}

/**
 * Real-time subscription for the tenant app to receive ONLY its own safe perks,
 * VIP badge, optional "feature activated" banner, and paid payment receipts.
 * NEVER exposes tier, privateNotes, overdue internals, or Firebase cost!
 */
export function subscribeTenantPerksProjection(
  tenantId: string,
  onUpdate: (projection: TenantPerksProjection | null) => void
): () => void {
  const cleanId = safeId(tenantId);
  if (!cleanId || cleanId === 'owner_store') {
    onUpdate(null);
    return () => {};
  }
  onUpdate(readLocalTenantPerks(cleanId));
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return () => {};
  }
  return onSnapshot(
    doc(db, 'tenantPerks', cleanId),
    (snap) => {
      if (snap.exists()) {
        const data = snap.data() as TenantPerksProjection;
        writeLocalTenantPerks(data);
        onUpdate(data);
      } else {
        onUpdate(readLocalTenantPerks(cleanId));
      }
    },
    () => {
      onUpdate(readLocalTenantPerks(cleanId));
    }
  );
}
