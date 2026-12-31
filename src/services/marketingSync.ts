import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, firebaseApp, handleFirestoreError, OperationType } from '../firebase';
import { FIREBASE_PUBLIC_CONFIG, isProductionBuild } from '../config/appConfig';
import {
  MarketingSiteConfig,
  SaaSClientRecord,
  SubscriptionRequestInput,
  SubscriptionRequestRecord,
  SubscriptionRequestStatus,
} from '../types/marketing';
import { BOOTSTRAP_ADMIN_EMAILS } from './firestoreSync';
import {
  appendDeviceSubmissionTimestamp,
  checkDeviceRateLimit,
  DEFAULT_MARKETING_SITE_CONFIG,
  generateRequestNumber,
  generateSafeDocId,
  normalizeEgyptianPhoneForWhatsApp,
  sanitizeExternalUrl,
  validateSubscriptionRequestForm,
} from '../utils/marketing';

const SITE_CONFIG_STORAGE_KEY = 'almakhzan_marketing_site_v1';
const REQUESTS_STORAGE_KEY = 'almakhzan_subscription_requests_v1';
const CLIENTS_STORAGE_KEY = 'almakhzan_platform_clients_v1';
const RATE_LIMIT_STORAGE_KEY = 'almakhzan_marketing_req_rl_v1';

export const MARKETING_SITE_DOC_ID = 'default';

function hasBootstrapCloudAuth(): boolean {
  const email = auth.currentUser?.email?.trim().toLowerCase() || '';
  return Boolean(
    auth.currentUser &&
      auth.currentUser.emailVerified &&
      BOOTSTRAP_ADMIN_EMAILS.includes(email)
  );
}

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

function normalizeSiteConfig(raw: Partial<MarketingSiteConfig> | null): MarketingSiteConfig {
  const def = DEFAULT_MARKETING_SITE_CONFIG;
  if (!raw || typeof raw !== 'object') return def;
  const migratedPhone =
    !raw.contactPhone || raw.contactPhone.trim() === '01024889910'
      ? def.contactPhone
      : raw.contactPhone;
  const migratedWhatsapp =
    !raw.contactWhatsapp || raw.contactWhatsapp.trim() === '201024889910'
      ? def.contactWhatsapp
      : raw.contactWhatsapp;
  return {
    ...def,
    ...raw,
    id: MARKETING_SITE_DOC_ID,
    contactPhone: migratedPhone,
    contactWhatsapp: migratedWhatsapp,
    heroImageUrl: sanitizeExternalUrl(raw.heroImageUrl ?? def.heroImageUrl) || def.heroImageUrl,
    sections: {
      ...def.sections,
      ...(raw.sections || {}),
    },
    problemSolutions: Array.isArray(raw.problemSolutions) && raw.problemSolutions.length > 0
      ? raw.problemSolutions
      : def.problemSolutions,
    gallery: Array.isArray(raw.gallery)
      ? raw.gallery.map((g) => ({
          ...g,
          imageUrl: sanitizeExternalUrl(g.imageUrl || ''),
        }))
      : def.gallery,
    plans: Array.isArray(raw.plans) && raw.plans.length > 0 ? raw.plans : def.plans,
    faqs: Array.isArray(raw.faqs) ? raw.faqs : def.faqs,
    testimonials: Array.isArray(raw.testimonials) ? raw.testimonials : def.testimonials,
  };
}

// ==================== Public Marketing Site CMS ====================

export function loadLocalMarketingSiteConfig(): MarketingSiteConfig {
  const stored = safeReadJson<Partial<MarketingSiteConfig> | null>(SITE_CONFIG_STORAGE_KEY, null);
  return normalizeSiteConfig(stored);
}

export async function loadPublicMarketingSiteConfig(): Promise<MarketingSiteConfig> {
  const local = loadLocalMarketingSiteConfig();
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return local;
  }
  try {
    const snap = await getDoc(doc(db, 'marketingSite', MARKETING_SITE_DOC_ID));
    if (snap.exists()) {
      const normalized = normalizeSiteConfig(snap.data() as Partial<MarketingSiteConfig>);
      safeWriteJson(SITE_CONFIG_STORAGE_KEY, normalized);
      return normalized;
    }
  } catch {
    // gracefully fall back to local / default demo config for offline or unseeded DB
  }
  return local;
}

export function subscribePublicMarketingSiteConfig(
  onUpdate: (config: MarketingSiteConfig) => void
): () => void {
  onUpdate(loadLocalMarketingSiteConfig());

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return () => {};
  }

  return onSnapshot(
    doc(db, 'marketingSite', MARKETING_SITE_DOC_ID),
    (snap) => {
      if (snap.exists()) {
        const normalized = normalizeSiteConfig(snap.data() as Partial<MarketingSiteConfig>);
        safeWriteJson(SITE_CONFIG_STORAGE_KEY, normalized);
        onUpdate(normalized);
      }
    },
    () => {
      // ignore unseeded/offline read fallback errors on public page
    }
  );
}

export async function saveMarketingSiteConfig(config: MarketingSiteConfig): Promise<MarketingSiteConfig> {
  const clean: MarketingSiteConfig = normalizeSiteConfig({
    ...config,
    id: MARKETING_SITE_DOC_ID,
    brandName: (config.brandName || 'المخزن الشامل').trim().slice(0, 120),
    brandTagline: (config.brandTagline || '').trim().slice(0, 200),
    heroTitle: (config.heroTitle || '').trim().slice(0, 160),
    heroSubtitle: (config.heroSubtitle || '').trim().slice(0, 500),
    primaryCtaLabel: (config.primaryCtaLabel || 'اطلب تجربة مجانية').trim().slice(0, 60),
    secondaryCtaLabel: (config.secondaryCtaLabel || 'شاهد المميزات').trim().slice(0, 60),
    contactPhone: (config.contactPhone || '').trim().slice(0, 40),
    contactWhatsapp: (config.contactWhatsapp || '').trim().slice(0, 40),
    contactEmail: (config.contactEmail || '').trim().slice(0, 160),
    contactAddress: (config.contactAddress || '').trim().slice(0, 240),
    copyrightText: (config.copyrightText || '').trim().slice(0, 200),
    privacyTitle: (config.privacyTitle || 'سياسة الخصوصية').trim().slice(0, 120),
    privacyContent: (config.privacyContent || '').slice(0, 40000),
    privacyUpdatedAt: (config.privacyUpdatedAt || new Date().toISOString().slice(0, 10)).slice(0, 24),
    termsTitle: (config.termsTitle || 'شروط الاستخدام').trim().slice(0, 120),
    termsContent: (config.termsContent || '').slice(0, 40000),
    termsUpdatedAt: (config.termsUpdatedAt || new Date().toISOString().slice(0, 10)).slice(0, 24),
    problemSolutions: config.problemSolutions.slice(0, 6),
    gallery: config.gallery.slice(0, 12),
    plans: config.plans.slice(0, 8),
    faqs: config.faqs.slice(0, 25),
    testimonials: config.testimonials.slice(0, 12),
    updatedAt: new Date().toISOString(),
  });

  safeWriteJson(SITE_CONFIG_STORAGE_KEY, clean);

  if (hasBootstrapCloudAuth()) {
    try {
      await setDoc(doc(db, 'marketingSite', MARKETING_SITE_DOC_ID), clean);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `marketingSite/${MARKETING_SITE_DOC_ID}`);
    }
  }
  return clean;
}

// ==================== Subscription Requests (Public Create-Only, Owner Read/Manage) ====================

export interface SubmitRequestOutcome {
  ok: boolean;
  record?: SubscriptionRequestRecord;
  errorMessage?: string;
  fieldErrors?: Record<string, string>;
  cloudSaved?: boolean;
}

export function loadLocalSubscriptionRequests(): SubscriptionRequestRecord[] {
  const list = safeReadJson<SubscriptionRequestRecord[]>(REQUESTS_STORAGE_KEY, []);
  return Array.isArray(list) ? list : [];
}

export async function submitPublicSubscriptionRequest(
  input: SubscriptionRequestInput
): Promise<SubmitRequestOutcome> {
  const validation = validateSubscriptionRequestForm(input);
  if (validation.isBotTrap) {
    // Reject automated bots silently without storing anything
    return {
      ok: true,
      record: {
        id: 'req_filtered',
        requestNumber: generateRequestNumber(),
        storeName: input.storeName.trim(),
        contactName: input.contactName.trim(),
        phone: input.phone.trim(),
        whatsapp: (input.whatsapp || input.phone).trim(),
        email: input.email.trim(),
        governorate: input.governorate,
        activity: input.activity,
        expectedUsers: input.expectedUsers,
        planId: input.planId,
        planName: input.planName,
        notes: input.notes.trim(),
        consentAccepted: true,
        status: 'new',
        ownerNotes: '',
        convertedClientId: '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      cloudSaved: false,
    };
  }
  if (!validation.valid) {
    return {
      ok: false,
      fieldErrors: validation.errors,
      errorMessage: 'يرجى مراجعة الحقول المطلوبة وتصحيح الأخطاء قبل الإرسال.',
    };
  }

  const nowMs = Date.now();
  const timestamps = safeReadJson<number[]>(RATE_LIMIT_STORAGE_KEY, []);
  const rl = checkDeviceRateLimit(nowMs, timestamps);
  if (!rl.allowed) {
    return {
      ok: false,
      errorMessage: `تم الوصول للحد الأقصى للطلبات من هذا الجهاز. يرجى المحاولة بعد ${rl.retryAfterMinutes} دقيقة أو التواصل مباشرة عبر واتساب.`,
    };
  }

  const nowIso = new Date(nowMs).toISOString();
  const normalizedWhatsapp =
    normalizeEgyptianPhoneForWhatsApp(input.whatsapp || input.phone) ||
    input.phone.trim();
  const record: SubscriptionRequestRecord = {
    id: generateSafeDocId('req', nowMs),
    requestNumber: generateRequestNumber(nowMs),
    storeName: input.storeName.trim().slice(0, 160),
    contactName: input.contactName.trim().slice(0, 120),
    phone: input.phone.trim().slice(0, 30),
    whatsapp: normalizedWhatsapp.slice(0, 30),
    email: input.email.trim().slice(0, 160),
    governorate: input.governorate.trim().slice(0, 60),
    activity: input.activity.trim().slice(0, 100),
    expectedUsers: Math.max(1, Math.min(500, Math.round(input.expectedUsers))),
    planId: input.planId.trim().slice(0, 80),
    planName: input.planName.trim().slice(0, 120),
    notes: input.notes.trim().slice(0, 800),
    consentAccepted: true,
    status: 'new',
    ownerNotes: '',
    convertedClientId: '',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  let cloudSaved = false;
  if (typeof navigator === 'undefined' || navigator.onLine) {
    try {
      await setDoc(doc(db, 'subscriptionRequests', record.id), record);
      cloudSaved = true;
    } catch (err) {
      console.error('Failed to save subscriptionRequest to Firestore:', err);
      return {
        ok: false,
        cloudSaved: false,
        errorMessage:
          'تعذر حفظ الطلب على قاعدة البيانات الآن. يرجى المحاولة مرة أخرى أو التواصل مباشرة عبر واتساب.',
      };
    }
  }

  // Record timestamp for per-device anti-spam rate limiting
  safeWriteJson(RATE_LIMIT_STORAGE_KEY, appendDeviceSubmissionTimestamp(nowMs, timestamps));

  // Mirror locally ONLY for owner local preview / offline fallback (never read by public UI)
  const existing = loadLocalSubscriptionRequests();
  safeWriteJson(REQUESTS_STORAGE_KEY, [record, ...existing].slice(0, 300));

  return { ok: true, record, cloudSaved };
}

export interface SubscriptionRequestsSnapshotMeta {
  fromCloudSnapshot: boolean;
  fromCache: boolean;
}

export function subscribeOwnerSubscriptionRequests(
  onUpdate: (
    requests: SubscriptionRequestRecord[],
    meta?: SubscriptionRequestsSnapshotMeta
  ) => void,
  onError?: (err: unknown) => void
): () => void {
  const local = loadLocalSubscriptionRequests();
  onUpdate(local, { fromCloudSnapshot: false, fromCache: true });

  if (!hasBootstrapCloudAuth()) {
    return () => {};
  }

  const q = query(
    collection(db, 'subscriptionRequests'),
    orderBy('createdAt', 'desc'),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      const cloudList = snap.docs.map((d) => d.data() as SubscriptionRequestRecord);
      const map = new Map<string, SubscriptionRequestRecord>();
      for (const item of [...cloudList, ...loadLocalSubscriptionRequests()]) {
        if (item?.id && !map.has(item.id)) {
          map.set(item.id, item);
        }
      }
      const merged = Array.from(map.values()).sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      );
      safeWriteJson(REQUESTS_STORAGE_KEY, merged);
      onUpdate(merged, {
        fromCloudSnapshot: true,
        fromCache: snap.metadata.fromCache,
      });
    },
    (err) => {
      onError?.(err);
    }
  );
}

export async function updateSubscriptionRequest(
  requestId: string,
  updates: Partial<Pick<SubscriptionRequestRecord, 'status' | 'ownerNotes' | 'convertedClientId'>>
): Promise<SubscriptionRequestRecord[]> {
  const nowIso = new Date().toISOString();
  const nextLocal = loadLocalSubscriptionRequests().map((r) =>
    r.id === requestId
      ? {
          ...r,
          ...updates,
          ownerNotes:
            updates.ownerNotes !== undefined
              ? updates.ownerNotes.slice(0, 1000)
              : r.ownerNotes,
          updatedAt: nowIso,
        }
      : r
  );
  safeWriteJson(REQUESTS_STORAGE_KEY, nextLocal);

  if (hasBootstrapCloudAuth()) {
    try {
      await updateDoc(doc(db, 'subscriptionRequests', requestId), {
        ...updates,
        ...(updates.ownerNotes !== undefined
          ? { ownerNotes: updates.ownerNotes.slice(0, 1000) }
          : {}),
        updatedAt: nowIso,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `subscriptionRequests/${requestId}`);
    }
  }
  return nextLocal;
}

export async function deleteSubscriptionRequest(
  requestId: string
): Promise<SubscriptionRequestRecord[]> {
  const nextLocal = loadLocalSubscriptionRequests().filter((r) => r.id !== requestId);
  safeWriteJson(REQUESTS_STORAGE_KEY, nextLocal);

  if (hasBootstrapCloudAuth()) {
    try {
      await deleteDoc(doc(db, 'subscriptionRequests', requestId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `subscriptionRequests/${requestId}`);
    }
  }
  return nextLocal;
}

// ==================== SaaS Clients Registry (Owner Only) ====================

export function loadLocalPlatformClients(): SaaSClientRecord[] {
  const list = safeReadJson<SaaSClientRecord[]>(CLIENTS_STORAGE_KEY, []);
  return Array.isArray(list) ? list : [];
}

export function subscribeOwnerPlatformClients(
  onUpdate: (clients: SaaSClientRecord[]) => void
): () => void {
  onUpdate(loadLocalPlatformClients());

  if (!hasBootstrapCloudAuth()) {
    return () => {};
  }

  const q = query(
    collection(db, 'platformClients'),
    orderBy('createdAt', 'desc'),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      const cloudList = snap.docs.map((d) => d.data() as SaaSClientRecord);
      const map = new Map<string, SaaSClientRecord>();
      for (const item of [...cloudList, ...loadLocalPlatformClients()]) {
        if (item?.id && !map.has(item.id)) {
          map.set(item.id, item);
        }
      }
      const merged = Array.from(map.values()).sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      );
      safeWriteJson(CLIENTS_STORAGE_KEY, merged);
      onUpdate(merged);
    },
    () => {
      // ignore if unseeded
    }
  );
}

const VALID_LICENSE_PLANS = new Set(['trial', 'monthly', 'yearly', 'lifetime']);
const VALID_CLIENT_STATUSES = new Set(['trial', 'active', 'suspended']);
const VALID_APPROVAL_STATUSES = new Set(['pending', 'approved', 'blocked']);
const VALID_APPROVAL_START_MODES = new Set(['from_approval', 'from_creation']);

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function normalizeDateOnly(val: unknown, fallback: string): string {
  const s = typeof val === 'string' ? val.trim().slice(0, 24) : '';
  return s.length >= 8 ? s : fallback;
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

/**
 * Ensures outgoing platformClients payloads strictly comply with
 * `isValidPlatformClient` in `firestore.rules` (no undefined keys,
 * required non-empty strings, clamped bounds, valid enums).
 */
export function sanitizePlatformClientForFirestore(client: SaaSClientRecord): SaaSClientRecord {
  const nowIso = new Date().toISOString();
  const todayDate = nowIso.slice(0, 10);
  const cleanStoreName = String(client.storeName || '').trim().slice(0, 160) || 'متجر جديد';
  const cleanContactName =
    String(client.contactName || '').trim().slice(0, 120) ||
    cleanStoreName.slice(0, 120) ||
    'مدير المتجر';
  const cleanPhone = String(client.phone || '').trim().slice(0, 30);
  const cleanLicensePlan = VALID_LICENSE_PLANS.has(client.licensePlan)
    ? client.licensePlan
    : 'trial';
  const cleanStatus = VALID_CLIENT_STATUSES.has(client.status) ? client.status : 'trial';

  const sanitized: SaaSClientRecord = {
    id: String(client.id || '').trim().slice(0, 128),
    requestId: String(client.requestId || '').trim().slice(0, 128),
    requestNumber: String(client.requestNumber || '').trim().slice(0, 40),
    storeName: cleanStoreName,
    contactName: cleanContactName,
    phone: cleanPhone,
    whatsapp: String(client.whatsapp ?? cleanPhone).trim().slice(0, 30),
    email: String(client.email || '').trim().toLowerCase().slice(0, 160),
    governorate: String(client.governorate || '').trim().slice(0, 60),
    activity: String(client.activity || '').trim().slice(0, 100),
    planId: String(client.planId || cleanLicensePlan).trim().slice(0, 80) || cleanLicensePlan,
    planName: String(client.planName || cleanLicensePlan).trim().slice(0, 120) || cleanLicensePlan,
    licensePlan: cleanLicensePlan,
    maxUsers: clampInt(client.maxUsers, 1, 1000, 3),
    maxBranches: clampInt(client.maxBranches, 1, 500, 1),
    trialDays: clampInt(client.trialDays, 0, 36500, 14),
    startDate: normalizeDateOnly(client.startDate, todayDate),
    endDate: normalizeDateOnly(client.endDate, todayDate),
    status: cleanStatus,
    notes: String(client.notes || '').slice(0, 1000),
    createdAt: String(client.createdAt || nowIso).trim().slice(0, 64) || nowIso,
  };

  const bp = typeof client.businessProfileId === 'string' ? client.businessProfileId.trim().slice(0, 64) : '';
  if (bp) sanitized.businessProfileId = bp;
  if (client.graceDays !== undefined) sanitized.graceDays = clampInt(client.graceDays, 0, 365, 7);
  if (client.approvalStatus && VALID_APPROVAL_STATUSES.has(client.approvalStatus)) {
    sanitized.approvalStatus = client.approvalStatus;
  }
  if (client.approvalStartMode && VALID_APPROVAL_START_MODES.has(client.approvalStartMode)) {
    sanitized.approvalStartMode = client.approvalStartMode;
  }
  if (typeof client.approvedAt === 'string') sanitized.approvedAt = client.approvedAt.slice(0, 64);
  if (typeof client.approvedBy === 'string') sanitized.approvedBy = client.approvedBy.slice(0, 120);
  if (typeof client.blockedAt === 'string') sanitized.blockedAt = client.blockedAt.slice(0, 64);
  if (typeof client.blockedReason === 'string') sanitized.blockedReason = client.blockedReason.slice(0, 500);
  if (typeof client.archived === 'boolean') sanitized.archived = client.archived;
  if (typeof client.archivedAt === 'string') sanitized.archivedAt = client.archivedAt.slice(0, 64);
  if (Array.isArray(client.subscriptionHistory)) {
    sanitized.subscriptionHistory = stripUndefinedDeep(client.subscriptionHistory.slice(0, 100));
  }
  if (typeof client.credentialsUpdatedBySupportAt === 'string') {
    sanitized.credentialsUpdatedBySupportAt = client.credentialsUpdatedBySupportAt.slice(0, 64);
  }
  if (typeof client.credentialsUpdatedNoticeSeenAt === 'string') {
    sanitized.credentialsUpdatedNoticeSeenAt = client.credentialsUpdatedNoticeSeenAt.slice(0, 64);
  }
  sanitized.updatedAt = String(client.updatedAt || nowIso).trim().slice(0, 64) || nowIso;

  return sanitized;
}

export async function savePlatformClient(client: SaaSClientRecord): Promise<SaaSClientRecord[]> {
  const sanitized = sanitizePlatformClientForFirestore(client);

  if (hasBootstrapCloudAuth()) {
    try {
      await setDoc(doc(db, 'platformClients', sanitized.id), sanitized);
    } catch (err) {
      if (!isProductionBuild()) {
        const shape = Object.fromEntries(
          Object.entries(sanitized).map(([k, v]) => [
            k,
            Array.isArray(v)
              ? `array(${v.length})`
              : typeof v === 'string'
                ? `string(${v.length})`
                : typeof v,
          ])
        );
        console.error('platformClients write rejected:', {
          projectId: FIREBASE_PUBLIC_CONFIG.projectId,
          databaseId: FIREBASE_PUBLIC_CONFIG.firestoreDatabaseId,
          docId: sanitized.id,
          code: (err as { code?: string })?.code,
          fieldShape: shape,
        });
      }
      handleFirestoreError(err, OperationType.WRITE, `platformClients/${sanitized.id}`);
    }
  }

  const existing = loadLocalPlatformClients();
  const nextLocal = [sanitized, ...existing.filter((c) => c.id !== sanitized.id)].slice(0, 300);
  safeWriteJson(CLIENTS_STORAGE_KEY, nextLocal);
  return nextLocal;
}

export async function deletePlatformClient(clientId: string): Promise<SaaSClientRecord[]> {
  const nextLocal = loadLocalPlatformClients().filter((c) => c.id !== clientId);
  safeWriteJson(CLIENTS_STORAGE_KEY, nextLocal);

  if (hasBootstrapCloudAuth()) {
    try {
      await deleteDoc(doc(db, 'platformClients', clientId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `platformClients/${clientId}`);
    }
  }
  return nextLocal;
}

export interface DeleteClientCompleteResult {
  nextClients: SaaSClientRecord[];
  authDeleted: boolean;
  authDeletedCount: number;
  firestoreCleaned: boolean;
  cloudFunctionUnavailable: boolean;
}

const LIFECYCLE_STORAGE_KEY = 'almakhzan_tenant_lifecycle_v1';

function cleanupLocalCachesForDeletedClient(clientId: string): void {
  try {
    const rawLifecycle = localStorage.getItem(LIFECYCLE_STORAGE_KEY);
    if (rawLifecycle) {
      const parsed = JSON.parse(rawLifecycle) as Record<string, unknown>;
      if (parsed && Array.isArray(parsed.provisionedAccounts)) {
        const nextAccounts = parsed.provisionedAccounts.filter(
          (a) => (a as { tenantId?: string })?.tenantId !== clientId
        );
        localStorage.setItem(
          LIFECYCLE_STORAGE_KEY,
          JSON.stringify({ ...parsed, provisionedAccounts: nextAccounts })
        );
      }
    }
  } catch {
    // ignore cache cleanup error
  }
  try {
    localStorage.removeItem(`almakhzan_tenant_customization_v1_${clientId}`);
  } catch {
    // ignore cache cleanup error
  }
}

/**
 * Permanently deletes a client record across:
 * 1) Local caches (platformClients, provisionedAccounts, customization cache)
 * 2) Firebase Authentication + recursive Firestore via owner-only Cloud Function `deleteClientAndAuthAccount`
 * 3) Client-side Firestore cleanup fallback if the Cloud Function is not yet deployed.
 *
 * Truthfully reports whether Firebase Auth user deletion succeeded so the owner knows
 * if the email is immediately reusable or needs function deployment.
 */
export async function deleteClientCompletelyFromFirebase(
  client: SaaSClientRecord
): Promise<DeleteClientCompleteResult> {
  const clientId = client.id;
  const cleanEmail = (client.email || '').trim().toLowerCase();

  // Safety guard: never delete system workspaces
  if (!clientId || clientId === 'owner_store' || clientId === 'main_store') {
    return {
      nextClients: loadLocalPlatformClients(),
      authDeleted: false,
      authDeletedCount: 0,
      firestoreCleaned: false,
      cloudFunctionUnavailable: false,
    };
  }

  let authDeleted = false;
  let authDeletedCount = 0;
  let cloudFunctionUnavailable = false;
  let firestoreCleaned = false;

  if (hasBootstrapCloudAuth()) {
    // 1) Try privileged owner-only Cloud Function (deletes Auth users + recursive store)
    try {
      const { getFunctions, httpsCallable } = await import('firebase/functions');
      const functions = getFunctions(firebaseApp, 'europe-west1');
      const deleteFn = httpsCallable<
        { tenantId: string; email?: string },
        { ok?: boolean; deletedAuthCount?: number; failedAuthEmails?: string[] }
      >(functions, 'deleteClientAndAuthAccount');
      const res = await deleteFn({ tenantId: clientId, email: cleanEmail || undefined });
      if (res.data?.ok) {
        authDeleted = (res.data.failedAuthEmails?.length || 0) === 0;
        authDeletedCount = Number(res.data.deletedAuthCount || 0);
        firestoreCleaned = true;
      }
    } catch {
      cloudFunctionUnavailable = true;
    }

    // 2) Client-side Firestore cleanup (always runs as backup when CF is unavailable or partial)
    if (!firestoreCleaned) {
      try {
        const directDeletes = [
          deleteDoc(doc(db, 'platformClients', clientId)).catch(() => undefined),
          deleteDoc(doc(db, 'tenantStatus', clientId)).catch(() => undefined),
          deleteDoc(doc(db, 'tenantCustomizations', clientId)).catch(() => undefined),
          deleteDoc(doc(db, 'ownerClient360', clientId)).catch(() => undefined),
          deleteDoc(doc(db, 'stores', clientId)).catch(() => undefined),
        ];

        const [usersSnap, provSnap] = await Promise.all([
          getDocs(query(collection(db, 'users'), where('tenantId', '==', clientId))).catch(
            () => null
          ),
          getDocs(
            query(collection(db, 'provisionedAccounts'), where('tenantId', '==', clientId))
          ).catch(() => null),
        ]);

        if (usersSnap) {
          for (const d of usersSnap.docs) {
            const docEmail = String(d.data()?.email || '').trim().toLowerCase();
            if (BOOTSTRAP_ADMIN_EMAILS.includes(docEmail)) continue;
            directDeletes.push(deleteDoc(d.ref).catch(() => undefined));
          }
        }
        if (provSnap) {
          for (const d of provSnap.docs) {
            const docEmail = String(d.data()?.email || '').trim().toLowerCase();
            if (BOOTSTRAP_ADMIN_EMAILS.includes(docEmail)) continue;
            directDeletes.push(deleteDoc(d.ref).catch(() => undefined));
          }
        }

        await Promise.all(directDeletes);
        firestoreCleaned = true;
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `platformClients/${clientId}`);
      }
    }
  }

  // 3) Clean local caches so the email can be re-added immediately in the UI
  const nextClients = loadLocalPlatformClients().filter((c) => c.id !== clientId);
  safeWriteJson(CLIENTS_STORAGE_KEY, nextClients);
  cleanupLocalCachesForDeletedClient(clientId);

  return {
    nextClients,
    authDeleted,
    authDeletedCount,
    firestoreCleaned,
    cloudFunctionUnavailable,
  };
}

export async function loadAllOwnerRequestsOnce(): Promise<SubscriptionRequestRecord[]> {
  const local = loadLocalSubscriptionRequests();
  if (!hasBootstrapCloudAuth()) return local;
  const snap = await getDocs(
    query(collection(db, 'subscriptionRequests'), orderBy('createdAt', 'desc'), limit(200))
  );
  return snap.docs.map((d) => d.data() as SubscriptionRequestRecord);
}

export function getStatusLabel(status: SubscriptionRequestStatus): string {
  switch (status) {
    case 'new':
      return 'جديد';
    case 'contacted':
      return 'تم التواصل';
    case 'trial_active':
      return 'تجربة مفعلة';
    case 'subscribed':
      return 'مشترك';
    case 'rejected':
      return 'مرفوض';
  }
}
