import { ENVIRONMENT_PROFILES, isProductionBuild } from '../config/appConfig';

export type AppEnvironment = 'live' | 'staging';

export const APP_VERSION = '13.0.0';
export const APP_RELEASE_DATE = '2026-12-17';
export const ENV_STORAGE_KEY = 'almakhzan_active_environment_v1';

export const LIVE_STORE_ID = ENVIRONMENT_PROFILES.production.storeId;
export const STAGING_STORE_ID = ENVIRONMENT_PROFILES.staging.storeId;

export const LIVE_STORAGE_KEY = 'almakhzan_alshamel_store_v1';
export const STAGING_STORAGE_KEY = 'almakhzan_alshamel_staging_v1';
export const OWNER_TENANT_STORAGE_KEY = 'almakhzan_owner_private_store_v1';

let tenantStoreOverride: string | null = null;

export function setActiveTenantStoreOverride(storeId: string | null): void {
  tenantStoreOverride = storeId;
}

export function getActiveTenantStoreOverride(): string | null {
  return tenantStoreOverride;
}

export function getActiveEnvironment(): AppEnvironment {
  if (typeof window !== 'undefined') {
    if (!isProductionBuild()) {
      try {
        const urlEnv = new URLSearchParams(window.location.search).get('env');
        if (urlEnv === 'staging') return 'staging';
        if (urlEnv === 'live') return 'live';
      } catch {
        // ignore URL parse error
      }
    }
    try {
      const stored = localStorage.getItem(ENV_STORAGE_KEY);
      if (stored === 'staging') return 'staging';
    } catch {
      // ignore storage access error
    }
  }
  return 'live';
}

export function persistActiveEnvironment(env: AppEnvironment): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(ENV_STORAGE_KEY, env);
  } catch {
    // ignore storage quota error
  }
}

export function getStoreIdForEnvironment(env: AppEnvironment): string {
  if (tenantStoreOverride) return tenantStoreOverride;
  return env === 'staging' ? STAGING_STORE_ID : LIVE_STORE_ID;
}

export function getActiveStoreId(): string {
  if (tenantStoreOverride) return tenantStoreOverride;
  return getStoreIdForEnvironment(getActiveEnvironment());
}

export function getStorageKeyForEnvironment(
  env: AppEnvironment,
  explicitTenantId?: string | null
): string {
  const effectiveTenant = explicitTenantId ?? tenantStoreOverride;
  if (effectiveTenant === 'owner_store') return OWNER_TENANT_STORAGE_KEY;
  const base = env === 'staging' ? STAGING_STORAGE_KEY : LIVE_STORAGE_KEY;
  if (
    effectiveTenant &&
    effectiveTenant !== LIVE_STORE_ID &&
    effectiveTenant !== STAGING_STORE_ID
  ) {
    const safeTenant = effectiveTenant
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 96);
    return `${base}__t_${safeTenant}`;
  }
  return base;
}

export function getActiveStorageKey(): string {
  if (tenantStoreOverride === 'owner_store') return OWNER_TENANT_STORAGE_KEY;
  return getStorageKeyForEnvironment(getActiveEnvironment(), tenantStoreOverride);
}

export function getEnvironmentLabel(env: AppEnvironment): string {
  if (tenantStoreOverride === 'owner_store') return 'مساحة عمل المالك الخاصة';
  return env === 'staging' ? 'بيئة التجربة (Staging)' : 'بيئة التشغيل الفعلية (Live)';
}
