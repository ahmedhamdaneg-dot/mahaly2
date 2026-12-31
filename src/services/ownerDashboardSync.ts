import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { BOOTSTRAP_ADMIN_EMAILS } from './firestoreSync';
import {
  DEFAULT_DASHBOARD_CARD_ORDER,
  DEFAULT_DASHBOARD_PREFS,
  OwnerDashboardPrefs,
  OwnerDashboardSnapshot,
} from '../utils/ownerDashboard';

import { buildUserScopedStorageKey } from '../utils/scopedStorage';

const LOCAL_CACHE_KEY = 'almakhzan_owner_dashboard_cache_v1';
const LOCAL_PREFS_KEY = 'almakhzan_owner_dashboard_prefs_v1';
const CACHE_DOC_ID = 'summary';
const PREFS_DOC_ID = 'default';

function getOwnerCacheKey(): string {
  return buildUserScopedStorageKey(LOCAL_CACHE_KEY, auth.currentUser?.uid || 'anon');
}

function getOwnerPrefsKey(): string {
  return buildUserScopedStorageKey(LOCAL_PREFS_KEY, auth.currentUser?.uid || 'anon');
}

function hasBootstrapOwnerAuth(): boolean {
  const email = auth.currentUser?.email?.trim().toLowerCase() || '';
  return Boolean(
    auth.currentUser &&
      auth.currentUser.emailVerified &&
      BOOTSTRAP_ADMIN_EMAILS.includes(email)
  );
}

export function loadLocalDashboardCache(): OwnerDashboardSnapshot | null {
  if (typeof window === 'undefined' || !auth.currentUser?.uid) return null;
  try {
    const raw = localStorage.getItem(getOwnerCacheKey());
    return raw ? (JSON.parse(raw) as OwnerDashboardSnapshot) : null;
  } catch {
    return null;
  }
}

export function saveLocalDashboardCache(snapshot: OwnerDashboardSnapshot): void {
  if (typeof window === 'undefined' || !auth.currentUser?.uid) return;
  try {
    localStorage.setItem(getOwnerCacheKey(), JSON.stringify(snapshot));
  } catch {
    // ignore storage quota errors
  }
}

export async function saveOwnerDashboardCache(
  snapshot: OwnerDashboardSnapshot
): Promise<void> {
  saveLocalDashboardCache(snapshot);
  if (!hasBootstrapOwnerAuth()) return;
  try {
    await setDoc(doc(db, 'ownerDashboardCache', CACHE_DOC_ID), {
      ...snapshot,
      // Clamp arrays so the cached doc stays super compact for fast <2s reads
      overdueRows: snapshot.overdueRows.slice(0, 50),
      expiringRows: snapshot.expiringRows.slice(0, 50),
      inactive14dRows: snapshot.inactive14dRows.slice(0, 50),
      pendingClientIds: snapshot.pendingClientIds.slice(0, 50),
      recentActivities: snapshot.recentActivities.slice(0, 10),
    });
  } catch {
    // keep local mirror when offline or rules deploying
  }
}

export async function loadOwnerDashboardCache(): Promise<OwnerDashboardSnapshot | null> {
  const local = loadLocalDashboardCache();
  if (!hasBootstrapOwnerAuth()) return local;
  try {
    const snap = await getDoc(doc(db, 'ownerDashboardCache', CACHE_DOC_ID));
    if (snap.exists()) {
      const data = snap.data() as OwnerDashboardSnapshot;
      saveLocalDashboardCache(data);
      return data;
    }
  } catch {
    // fallback to local
  }
  return local;
}

export function loadLocalDashboardPrefs(): OwnerDashboardPrefs {
  if (typeof window === 'undefined' || !auth.currentUser?.uid) return DEFAULT_DASHBOARD_PREFS;
  try {
    const raw = localStorage.getItem(getOwnerPrefsKey());
    if (!raw) return DEFAULT_DASHBOARD_PREFS;
    const parsed = JSON.parse(raw) as Partial<OwnerDashboardPrefs>;
    const validOrder = Array.isArray(parsed.cardOrder)
      ? [
          ...parsed.cardOrder.filter((id) => DEFAULT_DASHBOARD_CARD_ORDER.includes(id)),
          ...DEFAULT_DASHBOARD_CARD_ORDER.filter(
            (id) => !(parsed.cardOrder || []).includes(id)
          ),
        ]
      : [...DEFAULT_DASHBOARD_CARD_ORDER];
    return {
      cardOrder: validOrder,
      hiddenCards: Array.isArray(parsed.hiddenCards) ? parsed.hiddenCards : [],
      hideAmounts: Boolean(parsed.hideAmounts),
      updatedAt: parsed.updatedAt || DEFAULT_DASHBOARD_PREFS.updatedAt,
    };
  } catch {
    return DEFAULT_DASHBOARD_PREFS;
  }
}

export async function loadOwnerDashboardPrefs(): Promise<OwnerDashboardPrefs> {
  const local = loadLocalDashboardPrefs();
  if (!hasBootstrapOwnerAuth()) return local;
  try {
    const snap = await getDoc(doc(db, 'ownerDashboardPrefs', PREFS_DOC_ID));
    if (snap.exists()) {
      const parsed = snap.data() as Partial<OwnerDashboardPrefs>;
      const validOrder = Array.isArray(parsed.cardOrder)
        ? [
            ...parsed.cardOrder.filter((id) => DEFAULT_DASHBOARD_CARD_ORDER.includes(id)),
            ...DEFAULT_DASHBOARD_CARD_ORDER.filter(
              (id) => !(parsed.cardOrder || []).includes(id)
            ),
          ]
        : [...DEFAULT_DASHBOARD_CARD_ORDER];
      const merged: OwnerDashboardPrefs = {
        cardOrder: validOrder,
        hiddenCards: Array.isArray(parsed.hiddenCards) ? parsed.hiddenCards : [],
        hideAmounts: Boolean(parsed.hideAmounts),
        updatedAt: parsed.updatedAt || new Date().toISOString(),
      };
      if (typeof window !== 'undefined' && auth.currentUser?.uid) {
        try {
          localStorage.setItem(getOwnerPrefsKey(), JSON.stringify(merged));
        } catch {
          // ignore
        }
      }
      return merged;
    }
  } catch {
    // fallback to local
  }
  return local;
}

export async function saveOwnerDashboardPrefs(
  prefs: OwnerDashboardPrefs
): Promise<OwnerDashboardPrefs> {
  const payload: OwnerDashboardPrefs = {
    cardOrder: prefs.cardOrder.slice(0, 12),
    hiddenCards: prefs.hiddenCards.slice(0, 12),
    hideAmounts: Boolean(prefs.hideAmounts),
    updatedAt: new Date().toISOString(),
  };
  if (typeof window !== 'undefined' && auth.currentUser?.uid) {
    try {
      localStorage.setItem(getOwnerPrefsKey(), JSON.stringify(payload));
    } catch {
      // ignore
    }
  }
  if (hasBootstrapOwnerAuth()) {
    try {
      await setDoc(doc(db, 'ownerDashboardPrefs', PREFS_DOC_ID), payload);
    } catch {
      // keep local copy
    }
  }
  return payload;
}
