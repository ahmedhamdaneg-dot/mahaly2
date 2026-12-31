import {
  doc,
  getDoc,
  onSnapshot,
  setDoc,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import { SaaSClientRecord, TenantStatusProjection } from '../types/marketing';
import { BOOTSTRAP_ADMIN_EMAILS } from './firestoreSync';
import { buildTenantStatusProjection } from '../utils/phase33OwnerHelpers';

const TENANT_STATUS_LOCAL_PREFIX = 'almakhzan_tenant_status_v1_';

function safeId(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
}

function hasBootstrapCloudAuth(): boolean {
  const email = auth.currentUser?.email?.trim().toLowerCase() || '';
  return Boolean(
    auth.currentUser &&
      auth.currentUser.emailVerified &&
      BOOTSTRAP_ADMIN_EMAILS.includes(email)
  );
}

function readLocalTenantStatus(tenantId: string): TenantStatusProjection | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`${TENANT_STATUS_LOCAL_PREFIX}${safeId(tenantId)}`);
    if (!raw) return null;
    return JSON.parse(raw) as TenantStatusProjection;
  } catch {
    return null;
  }
}

function writeLocalTenantStatus(proj: TenantStatusProjection): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      `${TENANT_STATUS_LOCAL_PREFIX}${safeId(proj.tenantId)}`,
      JSON.stringify(proj)
    );
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Publishes a lightweight non-PII tenant status document to Firestore (and local mirror)
 * so both Firestore security rules and the client app immediately react to approval,
 * blocking, and subscription duration edits without reload.
 */
export async function syncTenantStatusProjection(
  client: SaaSClientRecord
): Promise<TenantStatusProjection> {
  const proj = buildTenantStatusProjection(client);
  writeLocalTenantStatus(proj);

  if (hasBootstrapCloudAuth()) {
    try {
      await setDoc(doc(db, 'tenantStatus', safeId(proj.tenantId)), proj);
    } catch {
      // Keep local mirror active if offline or rules not yet deployed
    }
  }
  return proj;
}

export async function loadTenantStatusProjection(
  tenantId: string
): Promise<TenantStatusProjection | null> {
  const cleanId = safeId(tenantId);
  if (!cleanId || cleanId === 'owner_store') return null;
  const local = readLocalTenantStatus(cleanId);
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return local;
  }
  try {
    const snap = await getDoc(doc(db, 'tenantStatus', cleanId));
    if (snap.exists()) {
      const data = snap.data() as TenantStatusProjection;
      writeLocalTenantStatus(data);
      return data;
    }
  } catch {
    // Fallback cleanly to local mirror
  }
  return local;
}

export function subscribeTenantStatusProjection(
  tenantId: string,
  onUpdate: (status: TenantStatusProjection | null) => void,
  onLoaded?: (meta: { fromCache: boolean; exists: boolean }) => void
): () => void {
  const cleanId = safeId(tenantId);
  if (!cleanId || cleanId === 'owner_store') {
    onUpdate(null);
    onLoaded?.({ fromCache: true, exists: false });
    return () => {};
  }
  const local = readLocalTenantStatus(cleanId);
  if (local) {
    onUpdate(local);
    onLoaded?.({ fromCache: true, exists: true });
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    onUpdate(local);
    onLoaded?.({ fromCache: true, exists: Boolean(local) });
    return () => {};
  }
  return onSnapshot(
    doc(db, 'tenantStatus', cleanId),
    (snap) => {
      if (snap.exists()) {
        const data = snap.data() as TenantStatusProjection;
        writeLocalTenantStatus(data);
        onUpdate(data);
        onLoaded?.({ fromCache: false, exists: true });
      } else {
        const fallback = readLocalTenantStatus(cleanId);
        onUpdate(fallback);
        onLoaded?.({ fromCache: false, exists: Boolean(fallback) });
      }
    },
    () => {
      const fallback = readLocalTenantStatus(cleanId);
      onUpdate(fallback);
      onLoaded?.({ fromCache: true, exists: Boolean(fallback) });
    }
  );
}
