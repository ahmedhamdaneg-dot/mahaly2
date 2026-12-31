import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { isProductionBuild } from '../config/appConfig';
import {
  OWNER_DEFAULT_USERNAME,
  OWNER_EMAIL,
  OWNER_TENANT_STORE_ID,
  saveStoredOwnerUsername,
} from '../config/ownerConfig';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  ActivationCodeRecord,
  LicensePlan,
  OwnerAuditEntry,
  OwnerRegistryRecord,
  OwnerSessionRecord,
  OwnerVaultState,
  PlatformControlState,
  PublicBrandingProjection,
  SecurityAlertRecord,
  ServerClockState,
} from '../types/platform';
import { BOOTSTRAP_ADMIN_EMAILS } from './firestoreSync';
import { LIVE_STORE_ID } from '../utils/appEnvironment';
import {
  buildInitialOwnerVault,
  DEFAULT_OWNER_USERNAME,
  generateActivationCodeString,
  maskActivationCode,
  normalizeActivationCode,
  sha256Hex,
  validateOwnerUsername,
} from '../utils/ownerSecurity';
import {
  DEFAULT_LOGIN_CARD_SUBTITLE,
  DEFAULT_LOGIN_CARD_TITLE,
  DEFAULT_SECTORS_MORE_TEXT,
  DEFAULT_SECTORS_TITLE,
  migrateLegacyStoreSubtitle,
  normalizeBusinessSectors,
} from '../utils/loginAndSectors';
import {
  buildDefaultPlatformControlState,
  buildPublicBrandingProjection,
  DEFAULT_DEVICE_PROTECTION_CONFIG,
  extendLicenseByDays,
  PLAN_LABELS_AR,
  redeemDeviceActivationCodeInConfig,
} from '../utils/platformControl';

const OWNER_VAULT_STORAGE_KEY = 'almakhzan_owner_vault_v1';
const OWNER_AUDIT_STORAGE_KEY = 'almakhzan_owner_audit_v1';
const PLATFORM_CONTROL_PREFIX = 'almakhzan_platform_control_v1_';
const PUBLIC_BRANDING_PREFIX = 'almakhzan_public_branding_v1_';
const LOCAL_ACTIVATION_CODES_KEY = 'almakhzan_activation_codes_local_v1';
const SERVER_CLOCK_ANCHOR_KEY = 'almakhzan_clock_anchor_v1';
const SYSTEM_ERROR_LOG_KEY = 'almakhzan_system_error_logs_v1';

export interface SystemErrorLogEntry {
  id: string;
  timestamp: string;
  source: string;
  message: string;
}

function stripUndefined<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function hasBootstrapCloudAuth(): boolean {
  const email = auth.currentUser?.email?.trim().toLowerCase() || '';
  return Boolean(
    auth.currentUser &&
      auth.currentUser.emailVerified &&
      BOOTSTRAP_ADMIN_EMAILS.includes(email)
  );
}

function hasVerifiedCloudAuth(): boolean {
  return Boolean(auth.currentUser && auth.currentUser.emailVerified);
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
    // ignore storage quota issue
  }
}

// ==================== Error Log Utilities (for Owner System Health Dashboard) ====================

export function recordSystemErrorLog(source: string, error: unknown): void {
  const existing = safeReadJson<SystemErrorLogEntry[]>(SYSTEM_ERROR_LOG_KEY, []);
  const message =
    error instanceof Error ? error.message : typeof error === 'string' ? error : 'خطأ غير متوقع';
  const entry: SystemErrorLogEntry = {
    id: `err-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    source: source.slice(0, 80),
    message: message.slice(0, 300),
  };
  safeWriteJson(SYSTEM_ERROR_LOG_KEY, [entry, ...existing].slice(0, 60));
}

export function loadSystemErrorLogs(): SystemErrorLogEntry[] {
  return safeReadJson<SystemErrorLogEntry[]>(SYSTEM_ERROR_LOG_KEY, []);
}

export function clearSystemErrorLogs(): void {
  safeWriteJson(SYSTEM_ERROR_LOG_KEY, []);
}

// ==================== Server Clock Anchor (Anti-Clock-Tampering) ====================

export function loadLocalClockState(): ServerClockState {
  const stored = safeReadJson<Partial<ServerClockState> | null>(
    SERVER_CLOCK_ANCHOR_KEY,
    null
  );
  const clientNow = Date.now();
  const maxObserved = Number(stored?.maxObservedServerTimeMs || clientNow);
  const lastServer =
    typeof stored?.lastServerTimeMs === 'number' ? stored.lastServerTimeMs : null;
  const offsetMs = typeof stored?.offsetMs === 'number' ? stored.offsetMs : 0;

  return {
    offsetMs,
    lastServerTimeMs: lastServer,
    maxObservedServerTimeMs: Math.max(maxObserved, clientNow),
    tamperDetected: Boolean(stored?.tamperDetected),
    tamperReason: stored?.tamperReason,
  };
}

export function persistLocalClockState(clock: ServerClockState): void {
  safeWriteJson(SERVER_CLOCK_ANCHOR_KEY, clock);
}

export function bumpClockHighWaterMark(current: ServerClockState): ServerClockState {
  const clientNow = Date.now();
  const estimatedServerNow =
    current.lastServerTimeMs !== null ? clientNow + current.offsetMs : clientNow;
  const nextMax = Math.max(current.maxObservedServerTimeMs || 0, estimatedServerNow);
  const next: ServerClockState = {
    ...current,
    maxObservedServerTimeMs: nextMax,
  };
  persistLocalClockState(next);
  return next;
}

export async function syncServerClockAnchor(uid?: string): Promise<ServerClockState> {
  const current = loadLocalClockState();
  if (!uid || !hasVerifiedCloudAuth()) {
    return bumpClockHighWaterMark(current);
  }
  try {
    const pingRef = doc(db, 'serverTimePings', uid);
    await setDoc(pingRef, {
      uid,
      pingAt: serverTimestamp(),
    });
    const snap = await getDocFromServer(pingRef);
    const pingAt = snap.data()?.pingAt;
    if (pingAt && typeof (pingAt as Timestamp).toMillis === 'function') {
      const serverMs = (pingAt as Timestamp).toMillis();
      const clientNow = Date.now();
      const offsetMs = serverMs - clientNow;
      const next: ServerClockState = {
        offsetMs,
        lastServerTimeMs: serverMs,
        maxObservedServerTimeMs: Math.max(
          current.maxObservedServerTimeMs || 0,
          serverMs
        ),
        tamperDetected: Math.abs(offsetMs) > 2 * 60 * 60 * 1000,
        tamperReason:
          Math.abs(offsetMs) > 2 * 60 * 60 * 1000
            ? 'يوجد انحراف يتجاوز ساعتين بين ساعة الجهاز وتوقيت الخادم الموثق.'
            : undefined,
      };
      persistLocalClockState(next);
      return next;
    }
  } catch (err) {
    recordSystemErrorLog('serverClock', err);
  }
  return bumpClockHighWaterMark(current);
}

// ==================== Owner Vault & Audit Logs ====================

function normalizeLoadedOwnerVault(
  raw: OwnerVaultState | null | undefined,
  fallback: OwnerVaultState
): { vault: OwnerVaultState; migrated: boolean } {
  if (
    !raw ||
    typeof raw.username !== 'string' ||
    typeof raw.passwordSalt !== 'string' ||
    typeof raw.passwordHash !== 'string'
  ) {
    return { vault: fallback, migrated: false };
  }
  const usernameCheck = validateOwnerUsername(raw.username);
  if (!usernameCheck.valid) {
    return { vault: fallback, migrated: false };
  }

  const isLegacyPristineVault =
    usernameCheck.normalized === 'owner' ||
    Boolean(raw.passwordHash && raw.passwordHash.length > 0 && raw.iterations > 0);

  const vault: OwnerVaultState = {
    ...fallback,
    ...raw,
    username:
      usernameCheck.normalized === 'owner'
        ? DEFAULT_OWNER_USERNAME
        : usernameCheck.normalized,
    mustChangePassword: false,
    loginHistory: Array.isArray(raw.loginHistory) ? raw.loginHistory : fallback.loginHistory,
    activationCodes: Array.isArray(raw.activationCodes)
      ? raw.activationCodes
      : fallback.activationCodes,
  };
  return { vault, migrated: isLegacyPristineVault && usernameCheck.normalized === 'owner' };
}

export function loadLocalOwnerVault(): OwnerVaultState {
  const initial = buildInitialOwnerVault();
  const stored = safeReadJson<OwnerVaultState | null>(OWNER_VAULT_STORAGE_KEY, null);
  const { vault, migrated } = normalizeLoadedOwnerVault(stored, initial);
  if (!stored || migrated || vault.username !== stored.username) {
    safeWriteJson(OWNER_VAULT_STORAGE_KEY, vault);
  }
  return vault;
}

export async function loadOwnerVault(): Promise<OwnerVaultState> {
  const local = loadLocalOwnerVault();
  if (!hasBootstrapCloudAuth()) {
    return local;
  }
  try {
    const vaultRef = doc(db, 'ownerVault', 'primary');
    const snap = await getDoc(vaultRef);
    if (snap.exists()) {
      const data = snap.data() as OwnerVaultState;
      const { vault: merged, migrated } = normalizeLoadedOwnerVault(data, local);
      safeWriteJson(OWNER_VAULT_STORAGE_KEY, merged);
      if (migrated) {
        try {
          await setDoc(vaultRef, stripUndefined(merged));
        } catch (migrateErr) {
          recordSystemErrorLog('migrateOwnerVaultUsername', migrateErr);
        }
      }
      return merged;
    }
    await setDoc(vaultRef, stripUndefined(local));
  } catch (err) {
    recordSystemErrorLog('loadOwnerVault', err);
  }
  return local;
}

export async function saveOwnerVault(vault: OwnerVaultState): Promise<void> {
  const cleanVault = stripUndefined({
    ...vault,
    loginHistory: vault.loginHistory.slice(0, 120),
    activationCodes: vault.activationCodes.slice(0, 450),
  });
  safeWriteJson(OWNER_VAULT_STORAGE_KEY, cleanVault);
  if (!hasBootstrapCloudAuth()) {
    return;
  }
  try {
    await setDoc(doc(db, 'ownerVault', 'primary'), cleanVault);
  } catch (err) {
    recordSystemErrorLog('saveOwnerVault', err);
    handleFirestoreError(err, OperationType.WRITE, 'ownerVault/primary');
  }
}

export function loadLocalOwnerAuditLogs(): OwnerAuditEntry[] {
  return safeReadJson<OwnerAuditEntry[]>(OWNER_AUDIT_STORAGE_KEY, []);
}

export async function loadOwnerAuditLogs(): Promise<OwnerAuditEntry[]> {
  const local = loadLocalOwnerAuditLogs();
  if (!hasBootstrapCloudAuth()) {
    return local;
  }
  try {
    const q = query(
      collection(db, 'ownerAuditLogs'),
      orderBy('timestamp', 'desc'),
      limit(150)
    );
    const snap = await getDocs(q);
    const cloudEntries = snap.docs.map((d) => d.data() as OwnerAuditEntry);
    const map = new Map<string, OwnerAuditEntry>();
    for (const item of [...cloudEntries, ...local]) {
      if (item?.id && !map.has(item.id)) {
        map.set(item.id, item);
      }
    }
    const merged = Array.from(map.values())
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      .slice(0, 150);
    safeWriteJson(OWNER_AUDIT_STORAGE_KEY, merged);
    return merged;
  } catch (err) {
    recordSystemErrorLog('loadOwnerAuditLogs', err);
    return local;
  }
}

export async function appendOwnerAuditLog(
  entry: OwnerAuditEntry
): Promise<OwnerAuditEntry[]> {
  const clean: OwnerAuditEntry = {
    id: entry.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120),
    timestamp: entry.timestamp.slice(0, 64),
    actor: (entry.actor || 'إدارة المنصة').slice(0, 120),
    action: (entry.action || 'action').slice(0, 80),
    target: (entry.target || 'النظام').slice(0, 120),
    details: (entry.details || '-').slice(0, 600),
  };
  const existing = loadLocalOwnerAuditLogs();
  const next = [clean, ...existing.filter((x) => x.id !== clean.id)].slice(0, 150);
  safeWriteJson(OWNER_AUDIT_STORAGE_KEY, next);

  if (hasBootstrapCloudAuth()) {
    try {
      await setDoc(doc(db, 'ownerAuditLogs', clean.id), clean);
    } catch (err) {
      recordSystemErrorLog('appendOwnerAuditLog', err);
    }
  }
  return next;
}

// ==================== Platform Control & Public Branding ====================

function normalizePlatformControl(
  raw: Partial<PlatformControlState> | null,
  storeId: string
): PlatformControlState {
  const defaults = buildDefaultPlatformControlState(storeId);
  if (!raw) return defaults;
  return {
    ...defaults,
    ...raw,
    storeId,
    branding: {
      ...defaults.branding,
      ...(raw.branding || {}),
      storeSubtitle: migrateLegacyStoreSubtitle(raw.branding?.storeSubtitle),
      loginCardTitle: raw.branding?.loginCardTitle || DEFAULT_LOGIN_CARD_TITLE,
      loginCardSubtitle: raw.branding?.loginCardSubtitle || DEFAULT_LOGIN_CARD_SUBTITLE,
      sectorsSectionTitle: raw.branding?.sectorsSectionTitle || DEFAULT_SECTORS_TITLE,
      sectorsSectionVisible: raw.branding?.sectorsSectionVisible !== false,
      sectorsMoreText: raw.branding?.sectorsMoreText ?? DEFAULT_SECTORS_MORE_TEXT,
      sectors: normalizeBusinessSectors(raw.branding?.sectors),
      businessActivity: raw.branding?.businessActivity || 'general',
      supportPhone:
        !raw.branding?.supportPhone || raw.branding.supportPhone.trim() === '01024889910'
          ? defaults.branding.supportPhone
          : raw.branding.supportPhone,
      supportWhatsapp:
        !raw.branding?.supportWhatsapp || raw.branding.supportWhatsapp.trim() === '201024889910'
          ? defaults.branding.supportWhatsapp
          : raw.branding.supportWhatsapp,
      showLogoIn: {
        ...defaults.branding.showLogoIn,
        ...(raw.branding?.showLogoIn || {}),
      },
    },
    license: {
      ...defaults.license,
      ...(raw.license || {}),
      renewalsHistory: Array.isArray(raw.license?.renewalsHistory)
        ? raw.license.renewalsHistory
        : defaults.license.renewalsHistory,
    },
    disabledModules: Array.isArray(raw.disabledModules) ? raw.disabledModules : [],
    lockedAdminControls: {
      ...defaults.lockedAdminControls,
      ...(raw.lockedAdminControls || {}),
    },
    userOverrides:
      raw.userOverrides && typeof raw.userOverrides === 'object'
        ? raw.userOverrides
        : {},
    maintenance: {
      ...defaults.maintenance,
      ...(raw.maintenance || {}),
    },
    announcement: {
      ...defaults.announcement,
      ...(raw.announcement || {}),
    },
    securityPolicy: {
      ...defaults.securityPolicy,
      ...(raw.securityPolicy || {}),
    },
    deviceProtection: {
      ...(defaults.deviceProtection || {
        restrictToAuthorizedDevices: false,
        bindCopyToDevice: false,
        boundDeviceId: '',
        maxDevices: 5,
        authorizedDevices: [],
        deviceActivationCodes: [],
      }),
      ...(raw.deviceProtection || {}),
      authorizedDevices: Array.isArray(raw.deviceProtection?.authorizedDevices)
        ? raw.deviceProtection.authorizedDevices
        : [],
      deviceActivationCodes: Array.isArray(raw.deviceProtection?.deviceActivationCodes)
        ? raw.deviceProtection.deviceActivationCodes
        : [],
    },
  };
}

export function loadLocalPlatformControl(
  storeId = LIVE_STORE_ID
): PlatformControlState {
  const stored = safeReadJson<Partial<PlatformControlState> | null>(
    `${PLATFORM_CONTROL_PREFIX}${storeId}`,
    null
  );
  const normalized = normalizePlatformControl(stored, storeId);
  if (!stored) {
    safeWriteJson(`${PLATFORM_CONTROL_PREFIX}${storeId}`, normalized);
  }
  return normalized;
}

function normalizePublicBrandingSupport(
  proj: PublicBrandingProjection
): PublicBrandingProjection {
  return {
    ...proj,
    storeSubtitle: migrateLegacyStoreSubtitle(proj.storeSubtitle),
    loginCardTitle: proj.loginCardTitle || DEFAULT_LOGIN_CARD_TITLE,
    loginCardSubtitle: proj.loginCardSubtitle || DEFAULT_LOGIN_CARD_SUBTITLE,
    sectorsSectionTitle: proj.sectorsSectionTitle || DEFAULT_SECTORS_TITLE,
    sectorsSectionVisible: proj.sectorsSectionVisible !== false,
    sectorsMoreText: proj.sectorsMoreText ?? DEFAULT_SECTORS_MORE_TEXT,
    sectors: normalizeBusinessSectors(proj.sectors),
    businessActivity: proj.businessActivity || 'general',
    supportPhone:
      !proj.supportPhone || proj.supportPhone.trim() === '01024889910'
        ? '01270502567'
        : proj.supportPhone,
    supportWhatsapp:
      !proj.supportWhatsapp || proj.supportWhatsapp.trim() === '201024889910'
        ? '201270502567'
        : proj.supportWhatsapp,
  };
}

export function loadLocalPublicBranding(
  storeId = LIVE_STORE_ID
): PublicBrandingProjection {
  const stored = safeReadJson<PublicBrandingProjection | null>(
    `${PUBLIC_BRANDING_PREFIX}${storeId}`,
    null
  );
  if (stored && stored.storeId === storeId) {
    return normalizePublicBrandingSupport(stored);
  }
  return normalizePublicBrandingSupport(
    buildPublicBrandingProjection(loadLocalPlatformControl(storeId))
  );
}

export async function loadPublicBranding(
  storeId = LIVE_STORE_ID
): Promise<PublicBrandingProjection> {
  const local = loadLocalPublicBranding(storeId);
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return local;
  }
  try {
    const snap = await getDoc(doc(db, 'publicBranding', storeId));
    if (snap.exists()) {
      const data = normalizePublicBrandingSupport(snap.data() as PublicBrandingProjection);
      safeWriteJson(`${PUBLIC_BRANDING_PREFIX}${storeId}`, data);
      return data;
    }
  } catch {
    // fallback cleanly to local projection before sign-in
  }
  return local;
}

export async function savePlatformControl(
  control: PlatformControlState
): Promise<void> {
  const storeId = control.storeId || LIVE_STORE_ID;
  const cleanControl = stripUndefined({
    ...control,
    storeId,
    updatedAt: new Date().toISOString(),
  });
  const publicProj = stripUndefined(buildPublicBrandingProjection(cleanControl));

  safeWriteJson(`${PLATFORM_CONTROL_PREFIX}${storeId}`, cleanControl);
  safeWriteJson(`${PUBLIC_BRANDING_PREFIX}${storeId}`, publicProj);

  if (!hasBootstrapCloudAuth()) {
    return;
  }

  try {
    await setDoc(doc(db, 'platformControl', storeId), cleanControl);
  } catch (err) {
    recordSystemErrorLog('savePlatformControl', err);
    handleFirestoreError(err, OperationType.WRITE, `platformControl/${storeId}`);
  }

  try {
    await setDoc(doc(db, 'publicBranding', storeId), publicProj);
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    const isPermissionDenied =
      code === 'permission-denied' || msg.includes('missing or insufficient permissions');

    if (
      isPermissionDenied &&
      ('maxLoginFailedAttempts' in publicProj || 'loginLockoutMinutes' in publicProj)
    ) {
      const legacyProj = { ...publicProj };
      delete legacyProj.maxLoginFailedAttempts;
      delete legacyProj.loginLockoutMinutes;
      try {
        await setDoc(doc(db, 'publicBranding', storeId), legacyProj);
        if (!isProductionBuild()) {
          console.warn(
            'Synced publicBranding without lockout policy fields; deploy updated firestore.rules to mahaly-77a84 to sync maxLoginFailedAttempts and loginLockoutMinutes.'
          );
        }
        return;
      } catch (legacyErr) {
        recordSystemErrorLog('savePublicBranding', legacyErr);
        handleFirestoreError(legacyErr, OperationType.WRITE, `publicBranding/${storeId}`);
      }
    }

    recordSystemErrorLog('savePublicBranding', err);
    handleFirestoreError(err, OperationType.WRITE, `publicBranding/${storeId}`);
  }
}

export function subscribePlatformControl(
  storeId: string,
  onUpdate: (control: PlatformControlState) => void
): () => void {
  const initial = loadLocalPlatformControl(storeId);
  onUpdate(initial);

  // platformControl is strictly owner-only in Firestore Rules.
  // Non-owners rely on publicBranding projection so zero permission-denied errors fire.
  if (!hasBootstrapCloudAuth()) {
    return () => {};
  }

  return onSnapshot(
    doc(db, 'platformControl', storeId),
    (snap) => {
      if (snap.exists()) {
        const normalized = normalizePlatformControl(
          snap.data() as PlatformControlState,
          storeId
        );
        safeWriteJson(`${PLATFORM_CONTROL_PREFIX}${storeId}`, normalized);
        safeWriteJson(
          `${PUBLIC_BRANDING_PREFIX}${storeId}`,
          buildPublicBrandingProjection(normalized)
        );
        onUpdate(normalized);
      } else {
        void savePlatformControl(initial).catch(() => {});
      }
    },
    (err) => {
      recordSystemErrorLog('subscribePlatformControl', err);
    }
  );
}

// ==================== Activation Codes (Issue & Atomic Redeem) ====================

function loadLocalActivationCodeMap(): Record<string, ActivationCodeRecord> {
  return safeReadJson<Record<string, ActivationCodeRecord>>(
    LOCAL_ACTIVATION_CODES_KEY,
    {}
  );
}

function saveLocalActivationCodeMap(map: Record<string, ActivationCodeRecord>): void {
  safeWriteJson(LOCAL_ACTIVATION_CODES_KEY, map);
}

export async function issueActivationCode(params: {
  durationDays: number;
  plan: Exclude<LicensePlan, 'lifetime'>;
  expiresAt?: string;
  vault: OwnerVaultState;
}): Promise<{
  plainCode: string;
  record: ActivationCodeRecord;
  nextVault: OwnerVaultState;
}> {
  const { durationDays, plan, expiresAt, vault } = params;
  const plainCode = generateActivationCodeString('ALM');
  const normalized = normalizeActivationCode(plainCode);
  const codeHash = await sha256Hex(normalized);
  const record: ActivationCodeRecord = stripUndefined({
    id: codeHash,
    codePreview: maskActivationCode(plainCode),
    durationDays: Math.max(1, Math.min(3650, Math.round(durationDays))),
    plan,
    createdAt: new Date().toISOString(),
    expiresAt: expiresAt || undefined,
    used: false,
  });

  const codeMap = loadLocalActivationCodeMap();
  codeMap[codeHash] = record;
  saveLocalActivationCodeMap(codeMap);

  const nextVault: OwnerVaultState = {
    ...vault,
    activationCodes: [record, ...vault.activationCodes].slice(0, 450),
  };
  await saveOwnerVault(nextVault);

  if (hasBootstrapCloudAuth()) {
    try {
      await setDoc(doc(db, 'activationCodes', codeHash), stripUndefined(record));
    } catch (err) {
      recordSystemErrorLog('issueActivationCode', err);
    }
  }

  return { plainCode, record, nextVault };
}

export async function redeemActivationCode(params: {
  rawCode: string;
  storeId: string;
  actorName: string;
  currentControl: PlatformControlState;
  trustedNowMs: number;
}): Promise<{
  ok: boolean;
  errorMessage?: string;
  updatedControl?: PlatformControlState;
  addedDays?: number;
}> {
  const { rawCode, storeId, actorName, currentControl, trustedNowMs } = params;
  const normalized = normalizeActivationCode(rawCode);
  if (normalized.length < 8) {
    return { ok: false, errorMessage: 'كود التفعيل غير مكتمل أو غير صالح.' };
  }

  const codeHash = await sha256Hex(normalized);
  const nowIso = new Date(trustedNowMs).toISOString();
  const todayIso = nowIso.slice(0, 10);

  // 1. Atomic Cloud Transaction when authenticated against Firestore
  if (hasVerifiedCloudAuth()) {
    try {
      const codeRef = doc(db, 'activationCodes', codeHash);
      const controlRef = doc(db, 'platformControl', storeId);
      const cloudResult = await runTransaction(db, async (tx) => {
        const codeSnap = await tx.get(codeRef);
        if (!codeSnap.exists()) {
          return { ok: false as const, error: 'كود التفعيل غير موجود في السجل السحابي.' };
        }
        const codeData = codeSnap.data() as ActivationCodeRecord;
        if (codeData.used) {
          return { ok: false as const, error: 'تم استخدام كود التفعيل هذا مسبقاً.' };
        }
        if (codeData.expiresAt && todayIso > codeData.expiresAt) {
          return { ok: false as const, error: 'انتهت صلاحية كود التفعيل هذا.' };
        }

        const controlSnap = await tx.get(controlRef);
        const baseControl = controlSnap.exists()
          ? normalizePlatformControl(
              controlSnap.data() as PlatformControlState,
              storeId
            )
          : currentControl;

        if (baseControl.license.suspended) {
          return {
            ok: false as const,
            error:
              'الترخيص موقوف حالياً — تواصل مع الدعم الفني لإعادة التفعيل.',
          };
        }

        const nextLicenseBase = extendLicenseByDays(
          baseControl.license,
          codeData.durationDays,
          actorName,
          trustedNowMs,
          `تفعيل الاشتراك بكود (${codeData.codePreview}) — ${PLAN_LABELS_AR[codeData.plan]}`,
          codeData.plan,
          'activation_code',
          codeHash
        );
        const nextLicense = {
          ...nextLicenseBase,
          suspended: baseControl.license.suspended,
          suspendReason: baseControl.license.suspendReason,
        };

        const nextControl: PlatformControlState = stripUndefined({
          ...baseControl,
          license: nextLicense,
          updatedAt: nowIso,
        });

        tx.update(codeRef, {
          used: true,
          usedAt: nowIso,
          usedBy: actorName.slice(0, 120),
          usedByStore: storeId,
        });
        tx.update(controlRef, {
          license: nextControl.license,
          updatedAt: nowIso,
        });

        return {
          ok: true as const,
          nextControl,
          durationDays: codeData.durationDays,
          updatedCode: {
            ...codeData,
            used: true,
            usedAt: nowIso,
            usedBy: actorName,
            usedByStore: storeId,
          },
        };
      });

      if (!cloudResult.ok) {
        return { ok: false, errorMessage: cloudResult.error };
      }

      safeWriteJson(`${PLATFORM_CONTROL_PREFIX}${storeId}`, cloudResult.nextControl);
      const localMap = loadLocalActivationCodeMap();
      localMap[codeHash] = cloudResult.updatedCode;
      saveLocalActivationCodeMap(localMap);

      return {
        ok: true,
        updatedControl: cloudResult.nextControl,
        addedDays: cloudResult.durationDays,
      };
    } catch (err) {
      recordSystemErrorLog('redeemActivationCodeCloud', err);
      // Only fall back to local if document was simply not synced offline/local test
    }
  }

  // 2. Local / Offline Activation Code Redemption
  if (currentControl.license.suspended) {
    return {
      ok: false,
      errorMessage:
        'الترخيص موقوف حالياً — تواصل مع الدعم الفني لإعادة التفعيل.',
    };
  }
  const localMap = loadLocalActivationCodeMap();
  const vault = loadLocalOwnerVault();
  const record =
    localMap[codeHash] || vault.activationCodes.find((c) => c.id === codeHash);
  if (!record) {
    return { ok: false, errorMessage: 'كود التفعيل غير صحيح أو غير موجود.' };
  }
  if (record.used) {
    return { ok: false, errorMessage: 'تم استخدام كود التفعيل هذا مسبقاً ولا يمكن إعادة استخدامه.' };
  }
  if (record.expiresAt && todayIso > record.expiresAt) {
    return { ok: false, errorMessage: 'انتهت صلاحية كود التفعيل هذا.' };
  }

  const nextLicenseBase = extendLicenseByDays(
    currentControl.license,
    record.durationDays,
    actorName,
    trustedNowMs,
    `تفعيل الاشتراك بكود (${record.codePreview}) — ${PLAN_LABELS_AR[record.plan]}`,
    record.plan,
    'activation_code',
    codeHash
  );
  const nextLicense = {
    ...nextLicenseBase,
    suspended: currentControl.license.suspended,
    suspendReason: currentControl.license.suspendReason,
  };
  const updatedControl: PlatformControlState = {
    ...currentControl,
    license: nextLicense,
    updatedAt: nowIso,
  };
  safeWriteJson(`${PLATFORM_CONTROL_PREFIX}${storeId}`, updatedControl);

  const usedRecord: ActivationCodeRecord = {
    ...record,
    used: true,
    usedAt: nowIso,
    usedBy: actorName,
    usedByStore: storeId,
  };
  localMap[codeHash] = usedRecord;
  saveLocalActivationCodeMap(localMap);

  const nextVault: OwnerVaultState = {
    ...vault,
    activationCodes: vault.activationCodes.map((c) =>
      c.id === codeHash ? usedRecord : c
    ),
  };
  safeWriteJson(OWNER_VAULT_STORAGE_KEY, nextVault);

  return {
    ok: true,
    updatedControl,
    addedDays: record.durationDays,
  };
}

export async function redeemDeviceActivationCodeCloudAndLocal(params: {
  rawCode: string;
  deviceId: string;
  deviceLabel?: string;
  storeId: string;
  actorName: string;
  currentControl: PlatformControlState;
  trustedNowMs: number;
}): Promise<{
  ok: boolean;
  errorMessage?: string;
  updatedControl?: PlatformControlState;
}> {
  const {
    rawCode,
    deviceId,
    deviceLabel,
    storeId,
    actorName,
    currentControl,
    trustedNowMs,
  } = params;
  const nowIso = new Date(trustedNowMs).toISOString();
  const baseDeviceConfig =
    currentControl.deviceProtection || DEFAULT_DEVICE_PROTECTION_CONFIG;

  const res = await redeemDeviceActivationCodeInConfig(baseDeviceConfig, {
    rawCode,
    deviceId,
    deviceLabel,
    actorName,
    nowIso,
  });

  if (!res.ok || !res.nextConfig) {
    return { ok: false, errorMessage: res.errorMessage };
  }

  const updatedControl: PlatformControlState = stripUndefined({
    ...currentControl,
    deviceProtection: res.nextConfig,
    updatedAt: nowIso,
  });

  safeWriteJson(`${PLATFORM_CONTROL_PREFIX}${storeId}`, updatedControl);

  if (hasVerifiedCloudAuth()) {
    try {
      await updateDoc(doc(db, 'platformControl', storeId), {
        deviceProtection: stripUndefined(res.nextConfig),
        updatedAt: nowIso,
      });
    } catch (err) {
      recordSystemErrorLog('redeemDeviceActivationCodeCloud', err);
    }
  }

  return { ok: true, updatedControl };
}

// ==================== Phase 26: Owner Bootstrap, Bounded Retry, Sessions & Security Alerts ====================

export async function withExponentialRetry<T>(
  operation: () => Promise<T>,
  maxAttempts = 3,
  baseDelayMs = 350
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await operation();
    } catch (err) {
      lastError = err;
      if (attempt >= maxAttempts) break;
      const delay = baseDelayMs * Math.pow(2, attempt - 1);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastError;
}

export async function bootstrapOwnerRegistry(
  uid: string
): Promise<OwnerRegistryRecord | null> {
  if (!uid || !hasBootstrapCloudAuth()) return null;
  const nowIso = new Date().toISOString();
  const ref = doc(db, 'ownerRegistry', uid);
  return withExponentialRetry(async () => {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const existing = snap.data() as OwnerRegistryRecord;
      const username = (existing.username || OWNER_DEFAULT_USERNAME).trim().toLowerCase();
      saveStoredOwnerUsername(username);
      const updated: OwnerRegistryRecord = stripUndefined({
        ...existing,
        uid,
        email: OWNER_EMAIL,
        role: 'platform_owner',
        tenantStoreId: OWNER_TENANT_STORE_ID,
        username,
        mustChangePassword:
          typeof existing.mustChangePassword === 'boolean'
            ? existing.mustChangePassword
            : false,
        lastLoginAt: nowIso,
      });
      await setDoc(ref, updated);
      return updated;
    }
    // First-ever bootstrap: force initial password change before entering Owner Panel
    saveStoredOwnerUsername(OWNER_DEFAULT_USERNAME);
    const created: OwnerRegistryRecord = {
      uid,
      email: OWNER_EMAIL,
      role: 'platform_owner',
      tenantStoreId: OWNER_TENANT_STORE_ID,
      username: OWNER_DEFAULT_USERNAME,
      mustChangePassword: true,
      bootstrappedAt: nowIso,
      lastLoginAt: nowIso,
    };
    await setDoc(ref, created);
    return created;
  }, 3, 350);
}

export async function updateOwnerRegistrySecurity(
  uid: string,
  updates: Partial<Pick<OwnerRegistryRecord, 'username' | 'mustChangePassword' | 'passwordChangedAt'>>
): Promise<void> {
  if (!uid || !hasBootstrapCloudAuth()) return;
  const payload = stripUndefined({
    ...(updates.username !== undefined
      ? { username: updates.username.trim().toLowerCase().slice(0, 32) }
      : {}),
    ...(updates.mustChangePassword !== undefined
      ? { mustChangePassword: Boolean(updates.mustChangePassword) }
      : {}),
    ...(updates.passwordChangedAt !== undefined
      ? { passwordChangedAt: updates.passwordChangedAt }
      : {}),
  });
  if (Object.keys(payload).length === 0) return;
  await updateDoc(doc(db, 'ownerRegistry', uid), payload);
  if (payload.username) {
    saveStoredOwnerUsername(String(payload.username));
  }
}

const OWNER_CURRENT_SESSION_KEY = 'almakhzan_owner_session_id_v1';

export function getOrCreateOwnerSessionId(): string {
  if (typeof sessionStorage === 'undefined') {
    return `osess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }
  try {
    const existing = sessionStorage.getItem(OWNER_CURRENT_SESSION_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,100}$/.test(existing)) return existing;
    const next = `osess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(OWNER_CURRENT_SESSION_KEY, next);
    return next;
  } catch {
    return `osess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }
}

export async function createOrTouchOwnerSession(params: {
  uid: string;
  deviceId: string;
  deviceSummary: string;
}): Promise<OwnerSessionRecord | null> {
  if (!hasBootstrapCloudAuth() || !params.uid) return null;
  const sessionId = getOrCreateOwnerSessionId();
  const nowIso = new Date().toISOString();
  const userAgent =
    typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 220) : 'node';
  const ref = doc(db, 'ownerSessions', sessionId);
  try {
    const existingSnap = await getDoc(ref);
    const record: OwnerSessionRecord = {
      id: sessionId,
      uid: params.uid,
      deviceId: params.deviceId.slice(0, 120),
      deviceSummary: params.deviceSummary.slice(0, 150),
      userAgent,
      startedAt: existingSnap.exists()
        ? String(existingSnap.data()?.startedAt || nowIso)
        : nowIso,
      lastActiveAt: nowIso,
      active: true,
    };
    await setDoc(ref, record);
    return record;
  } catch {
    return null;
  }
}

export async function terminateOwnerSession(sessionId: string): Promise<void> {
  if (!hasBootstrapCloudAuth() || !sessionId) return;
  try {
    await updateDoc(doc(db, 'ownerSessions', sessionId), {
      active: false,
      terminatedAt: new Date().toISOString(),
    });
  } catch {
    await deleteDoc(doc(db, 'ownerSessions', sessionId)).catch(() => {});
  }
}

export async function terminateAllOwnerSessions(
  uid: string,
  keepSessionId?: string
): Promise<void> {
  if (!hasBootstrapCloudAuth() || !uid) return;
  const nowIso = new Date().toISOString();
  try {
    const snap = await getDocs(collection(db, 'ownerSessions'));
    await Promise.all(
      snap.docs
        .filter((d) => !keepSessionId || d.id !== keepSessionId)
        .map((d) =>
          updateDoc(doc(db, 'ownerSessions', d.id), {
            active: false,
            terminatedAt: nowIso,
          }).catch(() => {})
        )
    );
    await updateDoc(doc(db, 'ownerRegistry', uid), {
      revokedBefore: nowIso,
    }).catch(() => {});
  } catch {
    // ignore transient failures
  }
}

export function subscribeOwnerSessions(
  onUpdate: (sessions: OwnerSessionRecord[]) => void
): () => void {
  if (!hasBootstrapCloudAuth()) {
    onUpdate([]);
    return () => {};
  }
  const q = query(
    collection(db, 'ownerSessions'),
    orderBy('lastActiveAt', 'desc'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(snap.docs.map((d) => d.data() as OwnerSessionRecord));
    },
    () => {
      onUpdate([]);
    }
  );
}

export async function logSecurityAlert(params: {
  attemptedPath: string;
  actorUid?: string | null;
  actorEmail?: string | null;
  emailVerified?: boolean;
  deviceSummary: string;
  reason: string;
}): Promise<void> {
  const id = `sec_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const entry: SecurityAlertRecord = {
    id,
    timestamp: new Date().toISOString(),
    attemptedPath: String(params.attemptedPath || '/owner').slice(0, 220),
    actorUid: String(params.actorUid || 'anonymous').slice(0, 120),
    actorEmail: String(params.actorEmail || '').slice(0, 180),
    emailVerified: Boolean(params.emailVerified),
    deviceSummary: String(params.deviceSummary || '').slice(0, 150),
    userAgent:
      typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 220) : 'node',
    reason: String(params.reason || 'محاولة وصول غير مصرح بها').slice(0, 220),
    acknowledged: false,
  };
  try {
    await setDoc(doc(db, 'securityAlerts', id), entry);
  } catch {
    // Never surface error noise on the neutral 404 screen
  }
}

export function subscribeSecurityAlerts(
  onUpdate: (alerts: SecurityAlertRecord[]) => void
): () => void {
  if (!hasBootstrapCloudAuth()) {
    onUpdate([]);
    return () => {};
  }
  const q = query(
    collection(db, 'securityAlerts'),
    orderBy('timestamp', 'desc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(snap.docs.map((d) => d.data() as SecurityAlertRecord));
    },
    () => {
      onUpdate([]);
    }
  );
}

export async function acknowledgeSecurityAlert(alertId: string): Promise<void> {
  if (!hasBootstrapCloudAuth() || !alertId) return;
  try {
    await updateDoc(doc(db, 'securityAlerts', alertId), {
      acknowledged: true,
    });
  } catch {
    // ignore
  }
}

