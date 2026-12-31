import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  LegalAcceptanceRecord,
  LegalDocumentId,
  LegalDocumentRecord,
  LegalDocumentsMap,
} from '../types/legal';
import { BOOTSTRAP_ADMIN_EMAILS } from './firestoreSync';
import {
  buildDefaultLegalDocuments,
  LEGAL_DRAFT_NOTICE,
} from '../utils/legal';

const LEGAL_DOCS_STORAGE_KEY = 'almakhzan_legal_documents_v1';
const LEGAL_ACCEPTANCES_STORAGE_KEY = 'almakhzan_legal_acceptances_v1';

const ALL_DOC_IDS: LegalDocumentId[] = ['saas_contract', 'privacy', 'terms'];

function safeReadJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

function hasBootstrapCloudAuth(): boolean {
  const email = auth.currentUser?.email?.trim().toLowerCase() || '';
  return Boolean(
    auth.currentUser &&
      auth.currentUser.emailVerified &&
      BOOTSTRAP_ADMIN_EMAILS.includes(email)
  );
}

function normalizeLegalDoc(
  id: LegalDocumentId,
  raw: Partial<LegalDocumentRecord> | null | undefined,
  fallback: LegalDocumentRecord
): LegalDocumentRecord {
  if (!raw || typeof raw !== 'object' || typeof raw.content !== 'string') {
    return fallback;
  }
  const versions = Array.isArray(raw.versions) && raw.versions.length > 0
    ? raw.versions
    : fallback.versions;
  return {
    ...fallback,
    ...raw,
    id,
    draftBanner: raw.draftBanner?.trim() || LEGAL_DRAFT_NOTICE,
    currentVersion: raw.currentVersion?.trim() || fallback.currentVersion,
    title: raw.title?.trim() || fallback.title,
    versions: versions.slice(-20),
  };
}

export function loadLocalLegalDocuments(): LegalDocumentsMap {
  const defaults = buildDefaultLegalDocuments();
  const stored = safeReadJson<Partial<LegalDocumentsMap> | null>(LEGAL_DOCS_STORAGE_KEY, null);
  if (!stored) return defaults;
  return {
    saas_contract: normalizeLegalDoc('saas_contract', stored.saas_contract, defaults.saas_contract),
    privacy: normalizeLegalDoc('privacy', stored.privacy, defaults.privacy),
    terms: normalizeLegalDoc('terms', stored.terms, defaults.terms),
  };
}

export function subscribePublicLegalDocuments(
  onUpdate: (docs: LegalDocumentsMap) => void
): () => void {
  const initial = loadLocalLegalDocuments();
  onUpdate(initial);

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return () => {};
  }

  let latest: LegalDocumentsMap = { ...initial };
  const defaults = buildDefaultLegalDocuments();
  const publicIds: LegalDocumentId[] = ['privacy', 'terms'];
  const unsubs = publicIds.map((docId) =>
    onSnapshot(
      doc(db, 'legalDocuments', docId),
      (snap) => {
        if (snap.exists()) {
          const normalized = normalizeLegalDoc(
            docId,
            snap.data() as Partial<LegalDocumentRecord>,
            defaults[docId]
          );
          latest = { ...latest, [docId]: normalized };
          safeWriteJson(LEGAL_DOCS_STORAGE_KEY, latest);
          onUpdate(latest);
        }
      },
      () => {
        // gracefully keep local/default drafts if unseeded or offline
      }
    )
  );

  return () => {
    unsubs.forEach((u) => u());
  };
}

export function subscribeOwnerLegalDocuments(
  onUpdate: (docs: LegalDocumentsMap) => void
): () => void {
  const initial = loadLocalLegalDocuments();
  onUpdate(initial);

  if (!hasBootstrapCloudAuth()) {
    return () => {};
  }

  let latest: LegalDocumentsMap = { ...initial };
  const defaults = buildDefaultLegalDocuments();
  const unsubs = ALL_DOC_IDS.map((docId) =>
    onSnapshot(
      doc(db, 'legalDocuments', docId),
      (snap) => {
        if (snap.exists()) {
          const normalized = normalizeLegalDoc(
            docId,
            snap.data() as Partial<LegalDocumentRecord>,
            defaults[docId]
          );
          latest = { ...latest, [docId]: normalized };
          safeWriteJson(LEGAL_DOCS_STORAGE_KEY, latest);
          onUpdate(latest);
        }
      },
      () => {
        // keep local/default drafts if unseeded
      }
    )
  );

  return () => {
    unsubs.forEach((u) => u());
  };
}

export async function saveLegalDocument(
  record: LegalDocumentRecord
): Promise<LegalDocumentsMap> {
  const current = loadLocalLegalDocuments();
  const clean: LegalDocumentRecord = {
    ...record,
    draftBanner: LEGAL_DRAFT_NOTICE,
    title: record.title.trim().slice(0, 160),
    content: record.content.slice(0, 45000),
    currentVersion: record.currentVersion.trim().slice(0, 24),
    updatedBy: record.updatedBy.trim().slice(0, 120),
    updatedAt: record.updatedAt.slice(0, 64),
    versions: record.versions.slice(-20).map((v) => ({
      version: v.version.trim().slice(0, 24),
      title: v.title.trim().slice(0, 160),
      content: v.content.slice(0, 45000),
      updatedAt: v.updatedAt.slice(0, 64),
      updatedBy: v.updatedBy.trim().slice(0, 120),
      changeNote: v.changeNote.trim().slice(0, 300),
    })),
  };

  const nextMap: LegalDocumentsMap = {
    ...current,
    [clean.id]: clean,
  };
  safeWriteJson(LEGAL_DOCS_STORAGE_KEY, nextMap);

  if (hasBootstrapCloudAuth()) {
    try {
      await setDoc(doc(db, 'legalDocuments', clean.id), clean);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `legalDocuments/${clean.id}`);
    }
  }
  return nextMap;
}

// ==================== Electronic Legal Acceptances ====================

export function loadLocalLegalAcceptances(): LegalAcceptanceRecord[] {
  const list = safeReadJson<LegalAcceptanceRecord[]>(LEGAL_ACCEPTANCES_STORAGE_KEY, []);
  return Array.isArray(list) ? list : [];
}

export function getLatestLocalAcceptanceForUser(userId: string): LegalAcceptanceRecord | null {
  const all = loadLocalLegalAcceptances();
  const matching = all
    .filter((a) => a.userId === userId)
    .sort((a, b) => b.acceptedAt.localeCompare(a.acceptedAt));
  return matching[0] || null;
}

export async function loadLatestLegalAcceptanceForUser(
  userId: string
): Promise<LegalAcceptanceRecord | null> {
  const local = getLatestLocalAcceptanceForUser(userId);
  const authUid = auth.currentUser?.uid;
  if (!authUid || authUid !== userId || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return local;
  }
  try {
    const q = query(
      collection(db, 'legalAcceptances'),
      where('userId', '==', userId),
      limit(20)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      const cloud = snap.docs
        .map((d) => d.data() as LegalAcceptanceRecord)
        .sort((a, b) => b.acceptedAt.localeCompare(a.acceptedAt));
      if (cloud[0]) {
        const merged = [
          cloud[0],
          ...loadLocalLegalAcceptances().filter((item) => item.id !== cloud[0].id),
        ].slice(0, 200);
        safeWriteJson(LEGAL_ACCEPTANCES_STORAGE_KEY, merged);
        return cloud[0];
      }
    }
  } catch {
    // keep local fallback
  }
  return local;
}

export function subscribeOwnerLegalAcceptances(
  onUpdate: (items: LegalAcceptanceRecord[]) => void
): () => void {
  onUpdate(loadLocalLegalAcceptances());

  if (!hasBootstrapCloudAuth()) {
    return () => {};
  }

  const q = query(
    collection(db, 'legalAcceptances'),
    orderBy('acceptedAt', 'desc'),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      const cloudList = snap.docs.map((d) => d.data() as LegalAcceptanceRecord);
      const map = new Map<string, LegalAcceptanceRecord>();
      for (const item of [...cloudList, ...loadLocalLegalAcceptances()]) {
        if (item?.id && !map.has(item.id)) {
          map.set(item.id, item);
        }
      }
      const merged = Array.from(map.values()).sort((a, b) =>
        b.acceptedAt.localeCompare(a.acceptedAt)
      );
      safeWriteJson(LEGAL_ACCEPTANCES_STORAGE_KEY, merged);
      onUpdate(merged);
    },
    () => {
      // ignore if empty or offline
    }
  );
}

export async function recordLegalAcceptance(
  record: LegalAcceptanceRecord
): Promise<LegalAcceptanceRecord[]> {
  const clean: LegalAcceptanceRecord = {
    id: record.id.trim().slice(0, 128),
    userId: record.userId.trim().slice(0, 128),
    userName: record.userName.trim().slice(0, 120),
    userEmail: record.userEmail.trim().slice(0, 160),
    userRole: record.userRole.trim().slice(0, 40),
    clientId: record.clientId.trim().slice(0, 128),
    storeName: record.storeName.trim().slice(0, 160),
    acceptedAt: record.acceptedAt.slice(0, 64),
    privacyVersion: record.privacyVersion.trim().slice(0, 24),
    termsVersion: record.termsVersion.trim().slice(0, 24),
    deviceSummary: record.deviceSummary.trim().slice(0, 160),
    deviceId: record.deviceId.trim().slice(0, 128),
    userAgent: record.userAgent.trim().slice(0, 240),
  };

  const existing = loadLocalLegalAcceptances();
  const nextLocal = [clean, ...existing.filter((a) => a.id !== clean.id)].slice(0, 300);
  safeWriteJson(LEGAL_ACCEPTANCES_STORAGE_KEY, nextLocal);

  if (auth.currentUser && auth.currentUser.uid === clean.userId) {
    try {
      await setDoc(doc(db, 'legalAcceptances', clean.id), clean);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `legalAcceptances/${clean.id}`);
    }
  }
  return nextLocal;
}

export async function loadPublicLegalDocOnce(
  id: 'privacy' | 'terms'
): Promise<LegalDocumentRecord> {
  const local = loadLocalLegalDocuments()[id];
  if (typeof navigator !== 'undefined' && !navigator.onLine) return local;
  try {
    const snap = await getDoc(doc(db, 'legalDocuments', id));
    if (snap.exists()) {
      return normalizeLegalDoc(id, snap.data() as Partial<LegalDocumentRecord>, local);
    }
  } catch {
    // fallback
  }
  return local;
}
