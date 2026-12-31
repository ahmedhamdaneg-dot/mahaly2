/**
 * Centralized Production & Staging Configuration (Single Source of Truth).
 *
 * Security Rules:
 * - Firebase web keys below are PUBLIC client identifiers protected strictly
 *   by Firestore Security Rules and Firebase Auth Authorized Domains.
 * - NEVER put any secret API key (e.g., GEMINI_API_KEY), service account key,
 *   or password in this file or any VITE_* variable. Server-side secrets must
 *   live exclusively on the backend (Cloud Run / Cloud Functions environment).
 */
import {
  OWNER_DEFAULT_USERNAME,
  OWNER_EMAIL,
  OWNER_TENANT_STORE_ID,
} from './ownerConfig';

export type DeployEnvironment = 'production' | 'staging';

export interface FirebasePublicConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId: string;
  storageBucket: string;
  messagingSenderId: string;
  measurementId: string;
}

export interface EnvironmentProfile {
  env: DeployEnvironment;
  storeId: string;
  label: string;
  allowDevPreview: boolean;
}

export const FIREBASE_PUBLIC_CONFIG: FirebasePublicConfig = {
  apiKey: (import.meta.env.VITE_FIREBASE_API_KEY || '').trim() || 'AIzaSyBn4Zx9vCJR9PRLSUWx7PUwGkgVwDWqffc',
  authDomain: (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '').trim() || 'mahaly-77a84.firebaseapp.com',
  projectId: (import.meta.env.VITE_FIREBASE_PROJECT_ID || '').trim() || 'mahaly-77a84',
  storageBucket: (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '').trim() || 'mahaly-77a84.firebasestorage.app',
  messagingSenderId: (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '').trim() || '824135323115',
  appId: (import.meta.env.VITE_FIREBASE_APP_ID || '').trim() || '1:824135323115:web:f1eb9995ec5b6bf8161dae',
  measurementId: (import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || '').trim() || 'G-D1KXCBZ3RT',
  firestoreDatabaseId: (import.meta.env.VITE_FIREBASE_DATABASE_ID || '').trim() || '(default)',
};

export const OWNER_CONFIG_REF = {
  email: OWNER_EMAIL,
  defaultUsername: OWNER_DEFAULT_USERNAME,
  privateStoreId: OWNER_TENANT_STORE_ID,
} as const;

export const ENVIRONMENT_PROFILES: Record<DeployEnvironment, EnvironmentProfile> = {
  production: {
    env: 'production',
    storeId: 'main_store',
    label: 'بيئة التشغيل الفعلية (Live)',
    allowDevPreview: false,
  },
  staging: {
    env: 'staging',
    storeId: 'staging_store',
    label: 'بيئة التجربة (Staging)',
    allowDevPreview: false,
  },
};

export function isProductionBuild(): boolean {
  return Boolean(import.meta.env.PROD);
}

/**
 * Resolves the canonical public URL of the deployed application.
 * Prefers VITE_APP_URL if configured at build time; otherwise uses window.location.origin.
 */
export function getCanonicalAppUrl(): string {
  const envUrl = (import.meta.env.VITE_APP_URL || '').trim().replace(/\/+$/, '');
  if (envUrl && /^https?:\/\//i.test(envUrl)) {
    return envUrl;
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return `https://${FIREBASE_PUBLIC_CONFIG.authDomain}`;
}

/**
 * Returns the actionCodeSettings URL used by Firebase Auth for
 * email verification and password reset links so they always return
 * users to the published site origin.
 */
export function getAuthActionUrl(extraQuery?: Record<string, string>): string {
  const base = getCanonicalAppUrl();
  try {
    const url = new URL(base);
    if (extraQuery) {
      for (const [k, v] of Object.entries(extraQuery)) {
        url.searchParams.set(k, v);
      }
    }
    return url.toString();
  } catch {
    return base;
  }
}

export function getFirebaseAuthActionCodeSettings(extraQuery?: Record<string, string>) {
  return {
    url: getAuthActionUrl(extraQuery),
    handleCodeInApp: false,
  };
}
