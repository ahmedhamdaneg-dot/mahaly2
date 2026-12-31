import {
  OwnerImpersonationSession,
  OwnerPreviewViewport,
  OwnerTenantProfileExtras,
} from '../types/impersonation';
import { SaaSClientRecord } from '../types/marketing';
import { CloudUser, UserRole } from '../types/store';

export const OWNER_IMPERSONATION_IDLE_MS = 30 * 60 * 1000; // 30 minutes
export const SUPPORT_ACTOR_LABEL = 'دعم فني';
export const OWNER_PROFILE_EXTRAS_STORAGE_KEY = 'almakhzan_owner_tenant_extras_v1';

export const IMPERSONATION_ROLE_LABELS: Record<UserRole, string> = {
  admin: 'مدير العميل',
  accountant: 'محاسب',
  cashier: 'كاشير',
  warehouse: 'أمين مخزن',
};

export function createImpersonationSession(
  client: SaaSClientRecord,
  mode: 'preview' | 'setup' = 'preview',
  nowMs: number = Date.now()
): OwnerImpersonationSession {
  return {
    client,
    tenantStoreId: client.id,
    mode,
    viewAsRole: 'admin',
    viewport: 'desktop',
    startedAtIso: new Date(nowMs).toISOString(),
    lastActivityMs: nowMs,
    confirmedSetupWrite: false,
  };
}

export function isImpersonationIdleExpired(
  session: OwnerImpersonationSession | null,
  nowMs: number = Date.now()
): boolean {
  if (!session) return false;
  return nowMs - session.lastActivityMs >= OWNER_IMPERSONATION_IDLE_MS;
}

export function getImpersonationRemainingMinutes(
  session: OwnerImpersonationSession | null,
  nowMs: number = Date.now()
): number {
  if (!session) return 0;
  const remainingMs = Math.max(0, OWNER_IMPERSONATION_IDLE_MS - (nowMs - session.lastActivityMs));
  return Math.ceil(remainingMs / 60_000);
}

export function canOwnerWriteDuringImpersonation(
  session: OwnerImpersonationSession | null
): { allowed: boolean; reason: 'none' | 'preview_readonly' | 'needs_confirmation' } {
  if (!session) return { allowed: true, reason: 'none' };
  if (session.mode === 'preview') {
    return { allowed: false, reason: 'preview_readonly' };
  }
  if (!session.confirmedSetupWrite) {
    return { allowed: false, reason: 'needs_confirmation' };
  }
  return { allowed: true, reason: 'none' };
}

export function resolveImpersonatedUser(
  session: OwnerImpersonationSession,
  tenantUsers: CloudUser[]
): CloudUser {
  if (session.viewAsUserUid) {
    const matched = tenantUsers.find(
      (u) => u.uid === session.viewAsUserUid && !u.deleted
    );
    if (matched) return matched;
  }
  return {
    uid: `preview_${session.tenantStoreId}_${session.viewAsRole}`,
    email: '',
    username: `preview_${session.viewAsRole}`,
    fullName: `${IMPERSONATION_ROLE_LABELS[session.viewAsRole]} (معاينة)`,
    role: session.viewAsRole,
    active: true,
    tenantId: session.tenantStoreId,
  };
}

export function getViewportContainerWidthClass(viewport: OwnerPreviewViewport): string {
  if (viewport === 'mobile') return 'w-[390px] max-w-full';
  if (viewport === 'tablet') return 'w-[768px] max-w-full';
  return 'w-full';
}

export function getDefaultTenantProfileExtras(
  client: SaaSClientRecord
): OwnerTenantProfileExtras {
  return {
    tenantId: client.id,
    privateOwnerNotes: client.notes || '',
    fieldRules: {
      hideBarcode: false,
      hideTaxField: false,
      hideDiscountField: false,
      hideWholesalePrice: false,
      hideNotesField: false,
      hideSalesperson: false,
      requireCustomerPhone: false,
    },
    terminology: {
      invoiceLabel: 'فاتورة مبيعات',
      customerLabel: 'عميل',
      supplierLabel: 'مورد',
      productLabel: 'صنف',
      treasuryLabel: 'خزينة',
    },
    printDefaults: {
      defaultPaperSize: 'a4',
      showLogo: true,
      showQrCode: true,
      invoicePrefix: 'INV-',
      footerNote: '',
    },
    formulaDefaults: {
      currency: 'ج.م',
      vatEnabled: false,
      vatRate: 14,
      defaultMinStock: 5,
      inventoryValuationMethod: 'cost',
      maxDiscountPercent: 100,
    },
    notificationPrefs: {
      lowStockAlerts: true,
      debtOverdueAlerts: true,
      dailyClosingReminder: true,
      expiryAlerts: true,
    },
    limits: {
      maxUsers: client.maxUsers || 3,
      maxBranches: client.maxBranches || 1,
      maxWarehouses: 2,
      maxProducts: 5000,
      maxStorageMb: 100,
      maxRememberMeDays: 14,
      maxDevices: 5,
    },
    updatedAt: new Date().toISOString(),
  };
}

export function loadAllTenantProfileExtras(): Record<string, OwnerTenantProfileExtras> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(OWNER_PROFILE_EXTRAS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveTenantProfileExtras(
  extras: OwnerTenantProfileExtras
): Record<string, OwnerTenantProfileExtras> {
  const all = loadAllTenantProfileExtras();
  const next = {
    ...all,
    [extras.tenantId]: {
      ...extras,
      updatedAt: new Date().toISOString(),
    },
  };
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(OWNER_PROFILE_EXTRAS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota error
    }
  }
  return next;
}
