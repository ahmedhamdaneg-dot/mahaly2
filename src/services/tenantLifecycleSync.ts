import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import {
  BoundRenewalCodeRecord,
  CodeRedemptionLockoutState,
  DeliveryChecklistState,
  ProvisionedClientAccount,
  ScreenPresetRecord,
  TenantLifecycleData,
  TenantResetBackupRecord,
  TenantScreenConfig,
} from '../types/phase25';
import { BOOTSTRAP_ADMIN_EMAILS } from './firestoreSync';
import {
  buildEmptyLifecycleData,
  BUILT_IN_SCREEN_PRESETS,
} from '../utils/tenantLifecycle';

const LIFECYCLE_STORAGE_KEY = 'almakhzan_tenant_lifecycle_v1';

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

function safeId(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
}

export function loadLocalLifecycleData(): TenantLifecycleData {
  const empty = buildEmptyLifecycleData();
  if (typeof window === 'undefined') return empty;
  try {
    const raw = localStorage.getItem(LIFECYCLE_STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<TenantLifecycleData>;
    const customPresets = Array.isArray(parsed.screenPresets)
      ? parsed.screenPresets.filter((p) => !p.isBuiltIn)
      : [];
    return {
      backups: Array.isArray(parsed.backups) ? parsed.backups : [],
      screenConfigs:
        parsed.screenConfigs && typeof parsed.screenConfigs === 'object'
          ? parsed.screenConfigs
          : {},
      screenPresets: [...BUILT_IN_SCREEN_PRESETS, ...customPresets],
      provisionedAccounts: Array.isArray(parsed.provisionedAccounts)
        ? parsed.provisionedAccounts
        : [],
      boundCodes: Array.isArray(parsed.boundCodes) ? parsed.boundCodes : [],
      codeLockouts:
        parsed.codeLockouts && typeof parsed.codeLockouts === 'object'
          ? parsed.codeLockouts
          : {},
      deliveryChecklists:
        parsed.deliveryChecklists && typeof parsed.deliveryChecklists === 'object'
          ? parsed.deliveryChecklists
          : {},
    };
  } catch {
    return empty;
  }
}

export function saveLocalLifecycleData(data: TenantLifecycleData): void {
  if (typeof window === 'undefined') return;
  try {
    // Keep only non-expired backups (max 15 to avoid quota issues in localStorage)
    const nowMs = Date.now();
    const trimmed: TenantLifecycleData = {
      ...data,
      backups: data.backups
        .filter((b) => new Date(b.expiresAt).getTime() > nowMs)
        .slice(0, 15),
    };
    localStorage.setItem(LIFECYCLE_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore storage quota errors gracefully
  }
}

export async function loadLifecycleData(): Promise<TenantLifecycleData> {
  const local = loadLocalLifecycleData();
  if (!hasBootstrapCloudAuth()) {
    return local;
  }
  try {
    const [configsSnap, presetsSnap, accountsSnap, codesSnap, checklistsSnap] =
      await Promise.all([
        getDocs(collection(db, 'tenantScreenConfigs')),
        getDocs(collection(db, 'screenPresets')),
        getDocs(collection(db, 'provisionedAccounts')),
        getDocs(collection(db, 'boundRenewalCodes')),
        getDocs(collection(db, 'deliveryChecklists')),
      ]);

    const screenConfigs: Record<string, TenantScreenConfig> = { ...local.screenConfigs };
    configsSnap.forEach((d) => {
      const data = d.data() as TenantScreenConfig;
      if (data?.tenantId) screenConfigs[data.tenantId] = data;
    });

    const customPresetsMap = new Map<string, ScreenPresetRecord>();
    for (const p of local.screenPresets.filter((x) => !x.isBuiltIn)) {
      customPresetsMap.set(p.id, p);
    }
    presetsSnap.forEach((d) => {
      const p = d.data() as ScreenPresetRecord;
      if (p?.id && !p.isBuiltIn) customPresetsMap.set(p.id, p);
    });

    const accountsMap = new Map<string, ProvisionedClientAccount>();
    for (const a of local.provisionedAccounts) accountsMap.set(a.id, a);
    accountsSnap.forEach((d) => {
      const a = d.data() as ProvisionedClientAccount;
      if (a?.id) accountsMap.set(a.id, a);
    });

    const codesMap = new Map<string, BoundRenewalCodeRecord>();
    for (const c of local.boundCodes) codesMap.set(c.id, c);
    codesSnap.forEach((d) => {
      const c = d.data() as BoundRenewalCodeRecord;
      if (c?.id) codesMap.set(c.id, c);
    });

    const deliveryChecklists: Record<string, DeliveryChecklistState> = {
      ...local.deliveryChecklists,
    };
    checklistsSnap.forEach((d) => {
      const dc = d.data() as DeliveryChecklistState;
      if (dc?.tenantId) deliveryChecklists[dc.tenantId] = dc;
    });

    const merged: TenantLifecycleData = {
      backups: local.backups,
      screenConfigs,
      screenPresets: [...BUILT_IN_SCREEN_PRESETS, ...Array.from(customPresetsMap.values())],
      provisionedAccounts: Array.from(accountsMap.values()),
      boundCodes: Array.from(codesMap.values()),
      codeLockouts: local.codeLockouts,
      deliveryChecklists,
    };
    saveLocalLifecycleData(merged);
    return merged;
  } catch {
    return local;
  }
}

export async function loadTenantScreenConfigForClient(
  tenantId: string
): Promise<TenantScreenConfig | null> {
  const local = loadLocalLifecycleData();
  if (hasVerifiedCloudAuth()) {
    try {
      const snap = await getDoc(doc(db, 'tenantScreenConfigs', safeId(tenantId)));
      if (snap.exists()) {
        return snap.data() as TenantScreenConfig;
      }
    } catch {
      // fall back to local
    }
  }
  return local.screenConfigs[tenantId] || null;
}

export async function saveTenantScreenConfig(
  config: TenantScreenConfig
): Promise<TenantLifecycleData> {
  const current = loadLocalLifecycleData();
  const next: TenantLifecycleData = {
    ...current,
    screenConfigs: {
      ...current.screenConfigs,
      [config.tenantId]: config,
    },
  };
  saveLocalLifecycleData(next);
  if (hasBootstrapCloudAuth()) {
    try {
      await setDoc(
        doc(db, 'tenantScreenConfigs', safeId(config.tenantId)),
        stripUndefined({
          tenantId: config.tenantId,
          hiddenTabs: config.hiddenTabs,
          appliedPresetId: config.appliedPresetId || '',
          maxAllowedScreens: config.maxAllowedScreens ?? 0,
          updatedAt: config.updatedAt,
          updatedBy: config.updatedBy,
        })
      );
    } catch {
      // local copy remains active
    }
  }
  return next;
}

export async function saveCustomScreenPreset(
  preset: ScreenPresetRecord
): Promise<TenantLifecycleData> {
  const current = loadLocalLifecycleData();
  const customOnly = [
    preset,
    ...current.screenPresets.filter((p) => !p.isBuiltIn && p.id !== preset.id),
  ];
  const next: TenantLifecycleData = {
    ...current,
    screenPresets: [...BUILT_IN_SCREEN_PRESETS, ...customOnly],
  };
  saveLocalLifecycleData(next);
  if (hasBootstrapCloudAuth()) {
    try {
      await setDoc(
        doc(db, 'screenPresets', safeId(preset.id)),
        stripUndefined(preset)
      );
    } catch {
      // ignore offline
    }
  }
  return next;
}

export async function deleteCustomScreenPreset(
  presetId: string
): Promise<TenantLifecycleData> {
  const current = loadLocalLifecycleData();
  const next: TenantLifecycleData = {
    ...current,
    screenPresets: current.screenPresets.filter((p) => p.isBuiltIn || p.id !== presetId),
  };
  saveLocalLifecycleData(next);
  if (hasBootstrapCloudAuth()) {
    try {
      await deleteDoc(doc(db, 'screenPresets', safeId(presetId)));
    } catch {
      // ignore
    }
  }
  return next;
}

export async function saveProvisionedAccount(
  account: ProvisionedClientAccount
): Promise<TenantLifecycleData> {
  const current = loadLocalLifecycleData();
  const next: TenantLifecycleData = {
    ...current,
    provisionedAccounts: [
      account,
      ...current.provisionedAccounts.filter((a) => a.id !== account.id),
    ],
  };
  saveLocalLifecycleData(next);
  if (hasBootstrapCloudAuth()) {
    try {
      await setDoc(
        doc(db, 'provisionedAccounts', safeId(account.id)),
        stripUndefined(account)
      );
    } catch {
      // keep local copy
    }
  }
  return next;
}

export async function findProvisionedAccountByEmail(
  email: string
): Promise<ProvisionedClientAccount | null> {
  const clean = email.trim().toLowerCase();
  if (!clean) return null;
  const local = loadLocalLifecycleData();
  const localMatch = local.provisionedAccounts.find(
    (a) => a.email.toLowerCase() === clean
  );
  if (localMatch) return localMatch;
  if (hasVerifiedCloudAuth()) {
    try {
      const q = query(
        collection(db, 'provisionedAccounts'),
        where('email', '==', clean)
      );
      const snap = await getDocs(q);
      if (!snap.empty) {
        return snap.docs[0].data() as ProvisionedClientAccount;
      }
    } catch {
      // ignore if restricted
    }
  }
  return null;
}

export async function saveBoundRenewalCode(
  record: BoundRenewalCodeRecord
): Promise<TenantLifecycleData> {
  const current = loadLocalLifecycleData();
  const next: TenantLifecycleData = {
    ...current,
    boundCodes: [
      record,
      ...current.boundCodes.filter((c) => c.id !== record.id),
    ],
  };
  saveLocalLifecycleData(next);
  if (hasBootstrapCloudAuth()) {
    try {
      await setDoc(
        doc(db, 'boundRenewalCodes', safeId(record.id)),
        stripUndefined(record)
      );
    } catch {
      // ignore
    }
  }
  return next;
}

export async function saveBoundCodeLockout(
  key: string,
  lockout: CodeRedemptionLockoutState
): Promise<TenantLifecycleData> {
  const current = loadLocalLifecycleData();
  const next: TenantLifecycleData = {
    ...current,
    codeLockouts: {
      ...current.codeLockouts,
      [key]: lockout,
    },
  };
  saveLocalLifecycleData(next);
  return next;
}

export async function lookupBoundRenewalCodeByHash(
  codeHash: string
): Promise<BoundRenewalCodeRecord | null> {
  const local = loadLocalLifecycleData();
  const localMatch = local.boundCodes.find((c) => c.id === codeHash);
  if (localMatch) return localMatch;
  if (hasVerifiedCloudAuth()) {
    try {
      const snap = await getDoc(doc(db, 'boundRenewalCodes', safeId(codeHash)));
      if (snap.exists()) {
        return snap.data() as BoundRenewalCodeRecord;
      }
    } catch {
      // ignore
    }
  }
  return null;
}

export async function markBoundRenewalCodeUsedCloud(
  record: BoundRenewalCodeRecord
): Promise<void> {
  const current = loadLocalLifecycleData();
  const next: TenantLifecycleData = {
    ...current,
    boundCodes: current.boundCodes.map((c) => (c.id === record.id ? record : c)),
  };
  saveLocalLifecycleData(next);
  if (hasVerifiedCloudAuth()) {
    try {
      await setDoc(
        doc(db, 'boundRenewalCodes', safeId(record.id)),
        stripUndefined(record)
      );
    } catch {
      // ignore
    }
  }
}

export async function saveTenantResetBackup(
  backup: TenantResetBackupRecord
): Promise<TenantLifecycleData> {
  const current = loadLocalLifecycleData();
  const next: TenantLifecycleData = {
    ...current,
    backups: [backup, ...current.backups.filter((b) => b.id !== backup.id)].slice(
      0,
      20
    ),
  };
  saveLocalLifecycleData(next);
  if (hasBootstrapCloudAuth()) {
    try {
      // Save backup metadata only to Firestore (full snapshot lives safely in IndexedDB/local archive to stay well below Firestore 1MB doc limit)
      await setDoc(doc(db, 'tenantResetBackups', safeId(backup.id)), {
        id: backup.id,
        tenantId: backup.tenantId,
        storeName: backup.storeName,
        createdAt: backup.createdAt,
        expiresAt: backup.expiresAt,
        createdBy: backup.createdBy,
        preserveOptions: backup.preserveOptions,
        itemCounts: backup.itemCounts,
      });
    } catch {
      // local backup preserved
    }
  }
  return next;
}

export async function saveDeliveryChecklistState(
  state: DeliveryChecklistState
): Promise<TenantLifecycleData> {
  const current = loadLocalLifecycleData();
  const next: TenantLifecycleData = {
    ...current,
    deliveryChecklists: {
      ...current.deliveryChecklists,
      [state.tenantId]: state,
    },
  };
  saveLocalLifecycleData(next);
  if (hasBootstrapCloudAuth()) {
    try {
      await setDoc(
        doc(db, 'deliveryChecklists', safeId(state.tenantId)),
        stripUndefined(state)
      );
    } catch {
      // ignore
    }
  }
  return next;
}
