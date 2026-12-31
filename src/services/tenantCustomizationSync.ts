import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  Unsubscribe,
  updateDoc,
  where,
} from 'firebase/firestore';
import { HOME_SECTIONS } from '../config/navigationConfig';
import { auth, db } from '../firebase';
import { NavTab } from '../types/store';
import {
  TenantBrandingAuditEntry,
  TenantBrandingPendingChange,
  TenantBrandingValuesSnapshot,
  TenantCustomTemplate,
  TenantCustomizationConfig,
  TenantSettingsAuditEntry,
} from '../types/tenantCustomization';
import { PublicBrandingProjection } from '../types/platform';
import {
  appendBrandingAuditCapped,
  applyBrandingAuditRollback,
} from '../utils/tenantBranding';
import {
  buildSettingsAuditEntry,
  buildTileKeyToTabMap,
  createDefaultTenantCustomization,
  detectVersionConflict,
  migrateTenantScreensOnce,
  normalizeTenantCustomization,
  stripTileHiddenFlags,
  syncDerivedCustomizationFlags,
} from '../utils/tenantCustomization';
import { TENANT_SCREEN_CATALOG } from '../utils/tenantLifecycle';
import { BOOTSTRAP_ADMIN_EMAILS } from './firestoreSync';

const STORAGE_KEY = 'almakhzan_tenant_customization_v1';
const TEMPLATES_STORAGE_KEY = 'almakhzan_tenant_templates_v1';
const AUDIT_STORAGE_KEY = 'almakhzan_tenant_settings_audit_v1';

const DEFAULT_TILE_KEY_TO_TAB = buildTileKeyToTabMap(HOME_SECTIONS);
const DEFAULT_PROTECTED_TABS: NavTab[] = TENANT_SCREEN_CATALOG
  .filter((s) => s.isCoreProtected)
  .map((s) => s.tab);

function stripUndefined<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) out[k] = stripUndefined(v);
    }
    return out as T;
  }
  return value;
}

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

export function loadLocalAllTenantCustomizations(): Record<string, TenantCustomizationConfig> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, Partial<TenantCustomizationConfig>>;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, TenantCustomizationConfig> = {};
    for (const [tid, cfg] of Object.entries(parsed)) {
      out[tid] = normalizeTenantCustomization(cfg, tid);
    }
    return out;
  } catch {
    return {};
  }
}

export function saveLocalAllTenantCustomizations(
  map: Record<string, TenantCustomizationConfig>
): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    for (const [tid, cfg] of Object.entries(map)) {
      if (tid) {
        localStorage.setItem(getTenantCustomizationScopedKey(tid), JSON.stringify(cfg));
      }
    }
  } catch {
    // ignore storage quota errors gracefully
  }
}

/**
 * Remove stale local customization copy for a specific tenant after a successful cloud save
 * so future owner drafts always start cleanly from the latest cloud version.
 */
function getTenantCustomizationScopedKey(tenantId: string): string {
  return `${STORAGE_KEY}__t_${safeId(tenantId)}`;
}

export function clearLocalTenantCustomization(tenantId: string): void {
  if (typeof window === 'undefined' || !tenantId) return;
  try {
    localStorage.removeItem(getTenantCustomizationScopedKey(tenantId));
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (parsed && typeof parsed === 'object' && tenantId in parsed) {
      delete parsed[tenantId];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
    }
  } catch {
    // ignore storage errors
  }
}

export function loadLocalTenantCustomization(tenantId: string): TenantCustomizationConfig {
  if (typeof window !== 'undefined' && tenantId) {
    try {
      const scopedRaw = localStorage.getItem(getTenantCustomizationScopedKey(tenantId));
      if (scopedRaw) {
        return normalizeTenantCustomization(
          JSON.parse(scopedRaw) as Partial<TenantCustomizationConfig>,
          tenantId
        );
      }
    } catch {
      // fallback to legacy map below
    }
  }
  const all = loadLocalAllTenantCustomizations();
  return all[tenantId] || createDefaultTenantCustomization(tenantId);
}

export async function loadAllTenantCustomizations(): Promise<Record<string, TenantCustomizationConfig>> {
  const local = loadLocalAllTenantCustomizations();
  if (!hasBootstrapCloudAuth()) return local;
  try {
    const snap = await getDocs(collection(db, 'tenantCustomization'));
    const merged: Record<string, TenantCustomizationConfig> = { ...local };
    snap.forEach((d) => {
      const data = d.data() as Partial<TenantCustomizationConfig>;
      const tid = data?.tenantId || d.id;
      merged[tid] = normalizeTenantCustomization(data, tid);
    });
    saveLocalAllTenantCustomizations(merged);
    return merged;
  } catch {
    return local;
  }
}

export interface LoadTenantCustomizationResult {
  config: TenantCustomizationConfig;
  source: 'cloud' | 'local' | 'default';
  cloudExists: boolean;
  migrated: boolean;
  migratedFromLegacyScreens: NavTab[];
  migratedFromHiddenTiles: NavTab[];
  legacyMaxAllowedScreens?: number;
}

/**
 * Phase 39: Cloud-first loader with one-time migration from legacy
 * tenantScreenConfigs.hiddenTabs and deprecated tileOverrides.*.hidden.
 * Once migratedScreens === true, legacy hiddenTabs are NEVER read again.
 */
export async function loadTenantCustomizationFromCloud(
  tenantId: string,
  options?: {
    legacyScreenHiddenTabs?: readonly NavTab[] | null;
    tileKeyToTab?: Record<string, NavTab>;
    protectedTabs?: readonly NavTab[];
  }
): Promise<LoadTenantCustomizationResult> {
  const tileKeyToTab = options?.tileKeyToTab || DEFAULT_TILE_KEY_TO_TAB;
  const protectedTabs = options?.protectedTabs || DEFAULT_PROTECTED_TABS;
  const isOwnerCloud = hasBootstrapCloudAuth();

  let rawData: Partial<TenantCustomizationConfig> | null = null;
  let source: 'cloud' | 'local' | 'default' = 'default';
  let cloudExists = false;
  let legacyScreenHidden: readonly NavTab[] | null = options?.legacyScreenHiddenTabs ?? null;
  let legacyMaxAllowedScreens: number | undefined;

  if (auth.currentUser && tenantId) {
    try {
      const snap = await getDoc(doc(db, 'tenantCustomization', safeId(tenantId)));
      if (snap.exists()) {
        rawData = snap.data() as Partial<TenantCustomizationConfig>;
        source = 'cloud';
        cloudExists = true;
      }
    } catch {
      // fall through to local fallback if offline
    }
  }

  // Only read local cache when cloud doc did not exist (or offline/non-cloud mode)
  if (!rawData) {
    const all = loadLocalAllTenantCustomizations();
    if (all[tenantId]) {
      rawData = all[tenantId];
      source = 'local';
    }
  }

  const alreadyMigrated = rawData?.migratedScreens === true;

  // Read legacy tenantScreenConfigs ONLY if migration has NOT run yet
  if (!alreadyMigrated && auth.currentUser && tenantId) {
    try {
      const legacySnap = await getDoc(doc(db, 'tenantScreenConfigs', safeId(tenantId)));
      if (legacySnap.exists()) {
        const legacyData = legacySnap.data() as {
          hiddenTabs?: NavTab[];
          maxAllowedScreens?: number;
        };
        if (typeof legacyData?.maxAllowedScreens === 'number') {
          legacyMaxAllowedScreens = legacyData.maxAllowedScreens;
        }
        if (legacyScreenHidden === null && Array.isArray(legacyData?.hiddenTabs)) {
          legacyScreenHidden = legacyData.hiddenTabs;
        }
      }
    } catch {
      // ignore if restricted
    }
  }

  // One-time migration (never reads legacy hiddenTabs again if migratedScreens === true)
  const migration = migrateTenantScreensOnce({
    raw: rawData,
    tenantId,
    legacyScreenHiddenTabs: alreadyMigrated ? null : legacyScreenHidden,
    tileKeyToTab,
    protectedTabs,
    updatedBy: rawData?.updatedBy || 'صاحب التطبيق',
  });

  if (migration.migrated && isOwnerCloud) {
    // Persist the migrated canonical doc ONCE so legacy sources are never read again
    try {
      const cleanMigrated = stripUndefined({
        ...migration.config,
        tileOverrides: stripTileHiddenFlags(migration.config.tileOverrides),
        migratedScreens: true,
      });
      await setDoc(doc(db, 'tenantCustomization', safeId(tenantId)), cleanMigrated);
      await setDoc(
        doc(db, 'tenantScreenConfigs', safeId(tenantId)),
        stripUndefined({
          tenantId,
          hiddenTabs: cleanMigrated.hiddenTabs,
          appliedPresetId: cleanMigrated.appliedPresetId || '',
          maxAllowedScreens: legacyMaxAllowedScreens ?? 0,
          updatedAt: cleanMigrated.updatedAt,
          updatedBy: cleanMigrated.updatedBy,
        })
      );
      clearLocalTenantCustomization(tenantId);
      cloudExists = true;
      source = 'cloud';
    } catch {
      // If cloud write fails temporarily, keep migrated result in memory for this session
    }
  } else if (source === 'cloud') {
    // Keep local cache free of stale drafts for owner; client runtime subscribes directly
    if (isOwnerCloud) {
      clearLocalTenantCustomization(tenantId);
    } else {
      const all = loadLocalAllTenantCustomizations();
      all[tenantId] = migration.config;
      saveLocalAllTenantCustomizations(all);
    }
  }

  return {
    config: migration.config,
    source,
    cloudExists,
    migrated: migration.migrated,
    migratedFromLegacyScreens: migration.migratedFromLegacyScreens,
    migratedFromHiddenTiles: migration.migratedFromHiddenTiles,
    legacyMaxAllowedScreens,
  };
}

export async function loadTenantCustomizationForClient(
  tenantId: string
): Promise<TenantCustomizationConfig> {
  const result = await loadTenantCustomizationFromCloud(tenantId);
  return result.config;
}

export function subscribeTenantCustomization(
  tenantId: string,
  onChange: (cfg: TenantCustomizationConfig) => void
): Unsubscribe {
  if (!auth.currentUser || !tenantId) {
    onChange(loadLocalTenantCustomization(tenantId));
    return () => {};
  }
  const ref = doc(db, 'tenantCustomization', safeId(tenantId));
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        const normalized = normalizeTenantCustomization(
          snap.data() as Partial<TenantCustomizationConfig>,
          tenantId
        );
        const all = loadLocalAllTenantCustomizations();
        all[tenantId] = normalized;
        saveLocalAllTenantCustomizations(all);
        onChange(normalized);
      } else {
        onChange(loadLocalTenantCustomization(tenantId));
      }
    },
    () => {
      onChange(loadLocalTenantCustomization(tenantId));
    }
  );
}

export interface SaveTenantCustomizationOptions {
  /** Optimistic concurrency guard: version when owner loaded the draft */
  expectedVersion?: number;
  /** Optimistic concurrency guard: updatedAt when owner loaded the draft */
  expectedUpdatedAt?: string;
  /** Bypass conflict warning when owner explicitly chooses to overwrite */
  forceOverwrite?: boolean;
  /** Preserve existing screenConfigs.maxAllowedScreens in derived compatibility mirror */
  maxAllowedScreens?: number;
  /** Clear stale local copy after successful cloud save (default: true) */
  clearLocalAfterCloudSave?: boolean;
}

export interface SaveTenantCustomizationResult {
  ok: boolean;
  conflict?: boolean;
  cloudConfig?: TenantCustomizationConfig;
  cloudSynced: boolean;
  saved: TenantCustomizationConfig;
  all: Record<string, TenantCustomizationConfig>;
  auditEntry?: TenantSettingsAuditEntry | null;
}

export async function saveTenantCustomization(
  config: TenantCustomizationConfig,
  auditMeta?: {
    prev?: TenantCustomizationConfig;
    tenantName?: string;
    actor?: string;
    action?: TenantSettingsAuditEntry['action'];
    customSummary?: string;
  },
  options?: SaveTenantCustomizationOptions
): Promise<SaveTenantCustomizationResult> {
  const all = loadLocalAllTenantCustomizations();
  const prevConfig =
    auditMeta?.prev || all[config.tenantId] || createDefaultTenantCustomization(config.tenantId);

  let cloudVersionBase = Math.max(0, Number(config.version || prevConfig.version || 0));
  let preservedMaxAllowedScreens = options?.maxAllowedScreens;

  // Phase 39: Optimistic concurrency check against latest Firestore document
  if (hasBootstrapCloudAuth()) {
    try {
      const docRef = doc(db, 'tenantCustomization', safeId(config.tenantId));
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        const cloudNormalized = normalizeTenantCustomization(
          snap.data() as Partial<TenantCustomizationConfig>,
          config.tenantId
        );
        cloudVersionBase = Math.max(cloudVersionBase, cloudNormalized.version || 0);

        if (
          !options?.forceOverwrite &&
          (options?.expectedVersion !== undefined || options?.expectedUpdatedAt !== undefined) &&
          detectVersionConflict(
            cloudNormalized,
            options?.expectedVersion,
            options?.expectedUpdatedAt
          )
        ) {
          return {
            ok: false,
            conflict: true,
            cloudConfig: cloudNormalized,
            cloudSynced: false,
            saved: cloudNormalized,
            all,
            auditEntry: null,
          };
        }
      }

      // Read legacy doc only to preserve maxAllowedScreens so we never wipe it to 0
      if (preservedMaxAllowedScreens === undefined) {
        const screenSnap = await getDoc(doc(db, 'tenantScreenConfigs', safeId(config.tenantId)));
        if (screenSnap.exists()) {
          const sd = screenSnap.data() as { maxAllowedScreens?: number };
          if (typeof sd?.maxAllowedScreens === 'number') {
            preservedMaxAllowedScreens = sd.maxAllowedScreens;
          }
        }
      }
    } catch {
      // proceed cautiously if offline
    }
  }

  const protectedSet = new Set<NavTab>(DEFAULT_PROTECTED_TABS);
  const cleanHiddenTabs = Array.from(new Set(config.hiddenTabs || [])).filter(
    (t) => !protectedSet.has(t)
  );

  const clean = syncDerivedCustomizationFlags({
    ...config,
    hiddenTabs: cleanHiddenTabs,
    tileOverrides: stripTileHiddenFlags(config.tileOverrides),
    landingScreen:
      config.landingScreen !== 'home' && cleanHiddenTabs.includes(config.landingScreen)
        ? 'home'
        : config.landingScreen,
    migratedScreens: true,
    version: cloudVersionBase + 1,
    updatedAt: new Date().toISOString(),
  });

  let auditEntry: TenantSettingsAuditEntry | null = null;
  if (auditMeta) {
    auditEntry = buildSettingsAuditEntry({
      prev: prevConfig,
      next: clean,
      tenantName: auditMeta.tenantName || clean.tenantId,
      actor: auditMeta.actor || clean.updatedBy || 'صاحب التطبيق',
      action: auditMeta.action,
      customSummary: auditMeta.customSummary,
    });
    if (auditEntry) {
      await appendTenantSettingsAuditEntry(auditEntry);
    }
  }

  let cloudSynced = false;
  if (hasBootstrapCloudAuth()) {
    try {
      await setDoc(
        doc(db, 'tenantCustomization', safeId(clean.tenantId)),
        stripUndefined(clean)
      );
      // Derived compatibility mirror ONLY (never read back as authority after migration)
      await setDoc(
        doc(db, 'tenantScreenConfigs', safeId(clean.tenantId)),
        stripUndefined({
          tenantId: clean.tenantId,
          hiddenTabs: clean.hiddenTabs,
          appliedPresetId: clean.appliedPresetId || '',
          maxAllowedScreens: preservedMaxAllowedScreens ?? 0,
          updatedAt: clean.updatedAt,
          updatedBy: clean.updatedBy,
        })
      );
      cloudSynced = true;
    } catch {
      cloudSynced = false;
    }
  }

  let nextAll: Record<string, TenantCustomizationConfig>;
  if (cloudSynced && options?.clearLocalAfterCloudSave !== false) {
    // Clear stale local draft copy after a successful cloud save
    clearLocalTenantCustomization(clean.tenantId);
    nextAll = { ...all };
    delete nextAll[clean.tenantId];
  } else {
    nextAll = { ...all, [clean.tenantId]: clean };
    saveLocalAllTenantCustomizations(nextAll);
  }

  return { ok: true, conflict: false, cloudSynced, saved: clean, all: nextAll, auditEntry };
}

// ==================== Reusable Client Templates (Owner Only) ====================

export function loadLocalTenantTemplates(): TenantCustomTemplate[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(TEMPLATES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalTenantTemplates(list: TenantCustomTemplate[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(TEMPLATES_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore quota
  }
}

export async function loadTenantTemplates(): Promise<TenantCustomTemplate[]> {
  const local = loadLocalTenantTemplates();
  if (!hasBootstrapCloudAuth()) return local;
  try {
    const snap = await getDocs(collection(db, 'tenantTemplates'));
    const map = new Map<string, TenantCustomTemplate>();
    local.forEach((t) => map.set(t.id, t));
    snap.forEach((d) => {
      const data = d.data() as TenantCustomTemplate;
      if (data?.id) map.set(data.id, data);
    });
    const merged = Array.from(map.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
    saveLocalTenantTemplates(merged);
    return merged;
  } catch {
    return local;
  }
}

export async function saveTenantTemplate(
  tpl: TenantCustomTemplate
): Promise<{ ok: boolean; cloudSynced: boolean; list: TenantCustomTemplate[] }> {
  const local = loadLocalTenantTemplates().filter((t) => t.id !== tpl.id);
  const next = [tpl, ...local];
  saveLocalTenantTemplates(next);
  let cloudSynced = false;
  if (hasBootstrapCloudAuth()) {
    try {
      await setDoc(doc(db, 'tenantTemplates', safeId(tpl.id)), stripUndefined(tpl));
      cloudSynced = true;
    } catch {
      cloudSynced = false;
    }
  }
  return { ok: true, cloudSynced, list: next };
}

export async function deleteTenantTemplate(
  templateId: string
): Promise<{ ok: boolean; list: TenantCustomTemplate[] }> {
  const next = loadLocalTenantTemplates().filter((t) => t.id !== templateId);
  saveLocalTenantTemplates(next);
  if (hasBootstrapCloudAuth()) {
    try {
      await deleteDoc(doc(db, 'tenantTemplates', safeId(templateId)));
    } catch {
      // ignore
    }
  }
  return { ok: true, list: next };
}

// ==================== Settings Change Audit Log (Owner Only) ====================

export function loadLocalTenantSettingsAudit(tenantId?: string): TenantSettingsAuditEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(AUDIT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const list: TenantSettingsAuditEntry[] = Array.isArray(parsed) ? parsed : [];
    const filtered = tenantId ? list.filter((e) => e.tenantId === tenantId) : list;
    return filtered.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  } catch {
    return [];
  }
}

function saveLocalTenantSettingsAudit(list: TenantSettingsAuditEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(AUDIT_STORAGE_KEY, JSON.stringify(list.slice(0, 500)));
  } catch {
    // ignore quota
  }
}

export async function loadTenantSettingsAudit(
  tenantId: string
): Promise<TenantSettingsAuditEntry[]> {
  const local = loadLocalTenantSettingsAudit(tenantId);
  if (!hasBootstrapCloudAuth()) return local;
  try {
    const q = query(
      collection(db, 'tenantSettingsAudit'),
      where('tenantId', '==', tenantId)
    );
    const snap = await getDocs(q);
    const map = new Map<string, TenantSettingsAuditEntry>();
    local.forEach((e) => map.set(e.id, e));
    snap.forEach((d) => {
      const data = d.data() as TenantSettingsAuditEntry;
      if (data?.id) map.set(data.id, data);
    });
    const merged = Array.from(map.values()).sort((a, b) =>
      b.timestamp.localeCompare(a.timestamp)
    );
    const others = loadLocalTenantSettingsAudit().filter((e) => e.tenantId !== tenantId);
    saveLocalTenantSettingsAudit([...merged, ...others]);
    return merged;
  } catch {
    return local;
  }
}

export async function appendTenantSettingsAuditEntry(
  entry: TenantSettingsAuditEntry
): Promise<TenantSettingsAuditEntry[]> {
  const all = loadLocalTenantSettingsAudit();
  const next = [entry, ...all.filter((e) => e.id !== entry.id)];
  saveLocalTenantSettingsAudit(next);
  if (hasBootstrapCloudAuth()) {
    try {
      await setDoc(doc(db, 'tenantSettingsAudit', safeId(entry.id)), stripUndefined(entry));
    } catch {
      // ignore cloud write failure; local copy preserved
    }
  }
  return next.filter((e) => e.tenantId === entry.tenantId);
}

export async function markTenantAuditRolledBack(
  entryId: string,
  tenantId: string
): Promise<TenantSettingsAuditEntry[]> {
  const rolledBackAt = new Date().toISOString();
  const all = loadLocalTenantSettingsAudit().map((e) =>
    e.id === entryId ? { ...e, rolledBackAt } : e
  );
  saveLocalTenantSettingsAudit(all);
  if (hasBootstrapCloudAuth()) {
    try {
      await updateDoc(doc(db, 'tenantSettingsAudit', safeId(entryId)), { rolledBackAt });
    } catch {
      // ignore
    }
  }
  return all.filter((e) => e.tenantId === tenantId);
}

// ==================== Phase 44: Per-Client Branding Sync, Public Projection, Approval & Rollback ====================

const PUBLIC_BRANDING_PREFIX = 'almakhzan_public_branding_v1_';

function saveLocalTenantPublicBranding(
  tenantId: string,
  snapshot: TenantBrandingValuesSnapshot,
  platformFallback?: Partial<PublicBrandingProjection>
): PublicBrandingProjection {
  const proj: PublicBrandingProjection = {
    storeId: tenantId,
    storeName:
      snapshot.storeName?.trim() ||
      platformFallback?.storeName ||
      'المخزن الشامل',
    storeSubtitle:
      snapshot.storeSubtitle !== undefined
        ? snapshot.storeSubtitle
        : platformFallback?.storeSubtitle || '',
    logoUrl:
      snapshot.logoUrl !== undefined
        ? snapshot.logoUrl
        : platformFallback?.logoUrl || '',
    showLogoLogin: true,
    primaryAccent:
      snapshot.primaryAccent || platformFallback?.primaryAccent || 'blue',
    footerCopyright: platformFallback?.footerCopyright || '',
    supportPhone: platformFallback?.supportPhone || '',
    supportWhatsapp: platformFallback?.supportWhatsapp || '',
    maintenanceEnabled: false,
    maintenanceMessage: '',
    updatedAt: new Date().toISOString(),
  };
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(`${PUBLIC_BRANDING_PREFIX}${tenantId}`, JSON.stringify(proj));
    } catch {
      // ignore storage quota
    }
  }
  return proj;
}

export async function syncTenantPublicBrandingProjection(
  tenantId: string,
  snapshot: TenantBrandingValuesSnapshot,
  platformFallback?: Partial<PublicBrandingProjection>,
  options?: { allowTenantSelfWrite?: boolean }
): Promise<boolean> {
  if (!tenantId || tenantId === 'owner_store' || tenantId === 'main_store') {
    return false;
  }
  const proj = stripUndefined(
    saveLocalTenantPublicBranding(tenantId, snapshot, platformFallback)
  );
  if (!auth.currentUser) return false;
  if (!hasBootstrapCloudAuth() && !options?.allowTenantSelfWrite) return false;
  try {
    await setDoc(doc(db, 'publicBranding', safeId(tenantId)), proj);
    return true;
  } catch {
    return false;
  }
}

export interface SubmitClientBrandingParams {
  tenantId: string;
  currentConfig: TenantCustomizationConfig | null;
  nextBranding?: TenantBrandingValuesSnapshot;
  pendingChange?: TenantBrandingPendingChange | null;
  auditEntry: TenantBrandingAuditEntry;
  actor: string;
  platformFallback?: Partial<PublicBrandingProjection>;
  syncPublicProjection?: boolean;
}

/**
 * Persists a tenant admin's permitted branding changes (or pending approval request)
 * strictly to that tenant's own customization doc — NEVER touching platformControl
 * or any other tenant's data.
 */
export async function submitClientBrandingUpdate(
  params: SubmitClientBrandingParams
): Promise<{
  ok: boolean;
  cloudSynced: boolean;
  config: TenantCustomizationConfig;
}> {
  const base =
    params.currentConfig ||
    loadLocalTenantCustomization(params.tenantId) ||
    createDefaultTenantCustomization(params.tenantId);

  const nowIso = new Date().toISOString();
  const nextAudit = appendBrandingAuditCapped(base.brandingAuditLog, params.auditEntry);
  const nextConfig: TenantCustomizationConfig = {
    ...base,
    tenantId: params.tenantId,
    ...(params.nextBranding !== undefined
      ? { tenantBranding: { ...(base.tenantBranding || {}), ...params.nextBranding } }
      : {}),
    ...(params.pendingChange !== undefined
      ? { pendingBrandingChange: params.pendingChange }
      : {}),
    brandingAuditLog: nextAudit,
    updatedAt: nowIso,
    updatedBy: params.actor || base.updatedBy || 'مدير العميل',
  };

  const all = loadLocalAllTenantCustomizations();
  all[params.tenantId] = nextConfig;
  saveLocalAllTenantCustomizations(all);

  let cloudSynced = false;
  if (auth.currentUser && params.tenantId) {
    const docRef = doc(db, 'tenantCustomization', safeId(params.tenantId));
    try {
      if (hasBootstrapCloudAuth()) {
        await setDoc(docRef, stripUndefined(nextConfig));
        cloudSynced = true;
      } else {
        const patch: Record<string, unknown> = {
          brandingAuditLog: stripUndefined(nextAudit),
          updatedAt: nowIso,
          updatedBy: nextConfig.updatedBy,
        };
        if (params.nextBranding !== undefined) {
          patch.tenantBranding = stripUndefined(nextConfig.tenantBranding || {});
        }
        if (params.pendingChange !== undefined) {
          patch.pendingBrandingChange = params.pendingChange
            ? stripUndefined(params.pendingChange)
            : null;
        }
        await updateDoc(docRef, patch);
        cloudSynced = true;
      }
    } catch {
      cloudSynced = false;
    }
  }

  if (params.syncPublicProjection && nextConfig.tenantBranding) {
    await syncTenantPublicBrandingProjection(
      params.tenantId,
      nextConfig.tenantBranding,
      params.platformFallback,
      { allowTenantSelfWrite: true }
    );
  }

  return { ok: true, cloudSynced, config: nextConfig };
}

export async function approvePendingBrandingChange(params: {
  config: TenantCustomizationConfig;
  pending: TenantBrandingPendingChange;
  reviewer: string;
  reviewNote?: string;
  platformFallback?: Partial<PublicBrandingProjection>;
}): Promise<{ ok: boolean; cloudSynced: boolean; config: TenantCustomizationConfig }> {
  const nowIso = new Date().toISOString();
  const appliedBranding: TenantBrandingValuesSnapshot = {
    ...(params.config.tenantBranding || {}),
    ...params.pending.newValues,
  };
  const resolvedAuditEntry: TenantBrandingAuditEntry = {
    id: `bra_appr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    tenantId: params.config.tenantId,
    tenantName: params.pending.tenantName,
    actor: params.reviewer,
    changedFields: params.pending.changedFields,
    oldValues: params.pending.oldValues,
    newValues: params.pending.newValues,
    summary: `اعتماد المالك لتعديل الهوية (${params.pending.changedFields.join('، ')})${
      params.reviewNote?.trim() ? ` — ${params.reviewNote.trim()}` : ''
    }`,
    timestamp: nowIso,
    status: 'approved',
  };

  const updated: TenantCustomizationConfig = {
    ...params.config,
    tenantBranding: appliedBranding,
    pendingBrandingChange: {
      ...params.pending,
      status: 'approved',
      reviewedAt: nowIso,
      reviewedBy: params.reviewer,
      ...(params.reviewNote?.trim() ? { reviewNote: params.reviewNote.trim() } : {}),
    },
    brandingAuditLog: appendBrandingAuditCapped(
      params.config.brandingAuditLog,
      resolvedAuditEntry
    ),
    updatedAt: nowIso,
    updatedBy: params.reviewer,
  };

  const res = await saveTenantCustomization(
    updated,
    {
      prev: params.config,
      tenantName: params.pending.tenantName,
      actor: params.reviewer,
      action: 'update',
      customSummary: resolvedAuditEntry.summary,
    },
    { forceOverwrite: true }
  );
  await syncTenantPublicBrandingProjection(
    params.config.tenantId,
    appliedBranding,
    params.platformFallback
  );
  return { ok: res.ok, cloudSynced: res.cloudSynced, config: res.saved };
}

export async function rejectPendingBrandingChange(params: {
  config: TenantCustomizationConfig;
  pending: TenantBrandingPendingChange;
  reviewer: string;
  reviewNote?: string;
}): Promise<{ ok: boolean; cloudSynced: boolean; config: TenantCustomizationConfig }> {
  const nowIso = new Date().toISOString();
  const rejectedAuditEntry: TenantBrandingAuditEntry = {
    id: `bra_rej_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    tenantId: params.config.tenantId,
    tenantName: params.pending.tenantName,
    actor: params.reviewer,
    changedFields: params.pending.changedFields,
    oldValues: params.pending.oldValues,
    newValues: params.pending.newValues,
    summary: `رفض المالك لتعديل الهوية${
      params.reviewNote?.trim() ? ` — السبب: ${params.reviewNote.trim()}` : ''
    }`,
    timestamp: nowIso,
    status: 'rejected',
  };

  const updated: TenantCustomizationConfig = {
    ...params.config,
    pendingBrandingChange: {
      ...params.pending,
      status: 'rejected',
      reviewedAt: nowIso,
      reviewedBy: params.reviewer,
      ...(params.reviewNote?.trim() ? { reviewNote: params.reviewNote.trim() } : {}),
    },
    brandingAuditLog: appendBrandingAuditCapped(
      params.config.brandingAuditLog,
      rejectedAuditEntry
    ),
    updatedAt: nowIso,
    updatedBy: params.reviewer,
  };

  const res = await saveTenantCustomization(
    updated,
    {
      prev: params.config,
      tenantName: params.pending.tenantName,
      actor: params.reviewer,
      action: 'update',
      customSummary: rejectedAuditEntry.summary,
    },
    { forceOverwrite: true }
  );
  return { ok: res.ok, cloudSynced: res.cloudSynced, config: res.saved };
}

export async function rollbackTenantBrandingAuditEntry(params: {
  config: TenantCustomizationConfig;
  entry: TenantBrandingAuditEntry;
  actor: string;
  platformFallback?: Partial<PublicBrandingProjection>;
}): Promise<{
  ok: boolean;
  cloudSynced: boolean;
  config: TenantCustomizationConfig;
  restoredBranding: TenantBrandingValuesSnapshot;
}> {
  const nowIso = new Date().toISOString();
  const restoredBranding = applyBrandingAuditRollback(
    params.config.tenantBranding || {},
    params.entry
  );

  const rollbackEntry: TenantBrandingAuditEntry = {
    id: `bra_rb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    tenantId: params.config.tenantId,
    tenantName: params.entry.tenantName,
    actor: params.actor,
    changedFields: params.entry.changedFields,
    oldValues: params.entry.newValues,
    newValues: params.entry.oldValues,
    summary: `تراجع عن تعديل هوية بتاريخ ${params.entry.timestamp.slice(0, 10)}`,
    timestamp: nowIso,
    status: 'applied',
  };

  const updatedAudit = appendBrandingAuditCapped(
    (params.config.brandingAuditLog || []).map((e) =>
      e.id === params.entry.id
        ? { ...e, status: 'rolled_back' as const, rolledBackAt: nowIso, rolledBackBy: params.actor }
        : e
    ),
    rollbackEntry
  );

  const updated: TenantCustomizationConfig = {
    ...params.config,
    tenantBranding: restoredBranding,
    brandingAuditLog: updatedAudit,
    updatedAt: nowIso,
    updatedBy: params.actor,
  };

  if (hasBootstrapCloudAuth()) {
    const res = await saveTenantCustomization(
      updated,
      {
        prev: params.config,
        tenantName: params.entry.tenantName,
        actor: params.actor,
        action: 'rollback',
        customSummary: rollbackEntry.summary,
      },
      { forceOverwrite: true }
    );
    await syncTenantPublicBrandingProjection(
      params.config.tenantId,
      restoredBranding,
      params.platformFallback
    );
    return { ok: res.ok, cloudSynced: res.cloudSynced, config: res.saved, restoredBranding };
  }

  const all = loadLocalAllTenantCustomizations();
  all[params.config.tenantId] = updated;
  saveLocalAllTenantCustomizations(all);

  let cloudSynced = false;
  if (auth.currentUser) {
    try {
      await updateDoc(doc(db, 'tenantCustomization', safeId(params.config.tenantId)), {
        tenantBranding: stripUndefined(restoredBranding),
        brandingAuditLog: stripUndefined(updatedAudit),
        updatedAt: nowIso,
        updatedBy: params.actor,
      });
      cloudSynced = true;
    } catch {
      cloudSynced = false;
    }
  }
  await syncTenantPublicBrandingProjection(
    params.config.tenantId,
    restoredBranding,
    params.platformFallback,
    { allowTenantSelfWrite: true }
  );
  return { ok: true, cloudSynced, config: updated, restoredBranding };
}

