import { deleteApp, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  signOut,
} from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { FIREBASE_PUBLIC_CONFIG } from '../config/appConfig';
import { INITIAL_STORE_STATE } from '../data/seedData';
import { auth, db } from '../firebase';
import { SaaSClientRecord } from '../types/marketing';
import { StoreState } from '../types/store';
import {
  getActiveTenantStoreOverride,
  setActiveTenantStoreOverride,
} from '../utils/appEnvironment';
import {
  QuickTrialClientInput,
  validateQuickTrialClientInput,
} from '../utils/phase30Helpers';
import { createDefaultTenantCustomization } from '../utils/tenantCustomization';
import { initializeCloudStore } from './firestoreSync';
import { savePlatformClient } from './marketingSync';
import { saveTenantCustomization } from './tenantCustomizationSync';

function translatePasswordAuthError(code: string): string {
  switch (code) {
    case 'auth/email-already-in-use':
      return 'هذا البريد الإلكتروني مسجل مسبقاً. استخدم بريداً إلكترونياً آخر للعميل التجريبي.';
    case 'auth/invalid-email':
      return 'صيغة البريد الإلكتروني غير صحيحة.';
    case 'auth/weak-password':
      return 'كلمة المرور ضعيفة جداً. استخدم 8 أحرف على الأقل مع أرقام أو حروف متنوعة.';
    case 'auth/network-request-failed':
      return 'تعذر الاتصال بخادم المصادقة. تأكد من اتصال الإنترنت.';
    case 'auth/operation-not-allowed':
      return 'طريقة الدخول بالبريد وكلمة المرور غير مفعلة في إعدادات Firebase Authentication.';
    default:
      return 'تعذر إنشاء حساب العميل التجريبي. يرجى المحاولة مرة أخرى.';
  }
}

export interface QuickTrialClientResult {
  ok: boolean;
  error?: string;
  client?: SaaSClientRecord;
  shopUrl?: string;
  email?: string;
  uid?: string;
}

function buildEmptyTrialStoreState(storeName: string, contactName: string): StoreState {
  const nowIso = new Date().toISOString();
  return {
    ...INITIAL_STORE_STATE,
    ownerName: contactName || storeName || 'المدير',
    ownerShares: 0,
    ownerDistributedProfits: 0,
    treasuryOpeningBalance: 0,
    otherLiabilities: 0,
    settings: {
      ...INITIAL_STORE_STATE.settings,
      storeName,
    },
    products: [],
    invoices: [],
    heldInvoices: [],
    salesReturns: [],
    quotations: [],
    cheques: [],
    installmentPlans: [],
    purchaseOrders: [],
    cashierShifts: [],
    partnerWithdrawals: [],
    customers: [],
    payments: [],
    receiptVouchers: [],
    employees: [],
    disbursements: [],
    warehouseStocks: {},
    stockTransfers: [],
    stocktakes: [],
    stockAdjustments: [],
    expenses: [],
    purchaseInvoices: [],
    purchaseReturns: [],
    journalEntries: [],
    customerProjects: [],
    deliveries: [],
    priceChangeLogs: [],
    customerSpecialPrices: [],
    employeeAttendance: [],
    warranties: [],
    warrantyClaims: [],
    onlineOrders: [],
    treasuryTransactions: [],
    dailyClosings: [],
    auditLogs: [],
    partners: [],
    profitDistributions: [],
    sharePriceHistory: [],
    lastSavedAt: nowIso,
  };
}

function buildDemoTrialStoreState(storeName: string, contactName: string): StoreState {
  const nowIso = new Date().toISOString();
  return {
    ...INITIAL_STORE_STATE,
    ownerName: contactName || storeName || 'المدير',
    settings: {
      ...INITIAL_STORE_STATE.settings,
      storeName,
    },
    lastSavedAt: nowIso,
  };
}

/**
 * Creates a standalone quick trial client from inside the Owner Panel:
 * 1. Provisions a real Email/Password Firebase Auth user via a temporary secondary app
 *    so the signed-in owner is NEVER logged out.
 * 2. Creates /users/{uid} with provisionedByOwner: true, role: 'admin', tenantId: newTenantId.
 * 3. Initializes /stores/{newTenantId} with either empty or optional demo seed data.
 * 4. Creates the SaaSClientRecord with status: 'trial' and default tenant customization.
 */
export async function createQuickTrialClient(
  input: QuickTrialClientInput
): Promise<QuickTrialClientResult> {
  const ownerUid = auth.currentUser?.uid;
  if (!ownerUid) {
    return { ok: false, error: 'يجب تسجيل دخول المالك أولاً.' };
  }

  const validation = validateQuickTrialClientInput(input);
  if (!validation.ok) {
    return { ok: false, error: validation.error };
  }

  const nowIso = new Date().toISOString();
  const suffix = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const tenantId = `trial_${suffix}`.replace(/[^a-zA-Z0-9_-]/g, '_');
  const contactName = (input.contactName || validation.cleanStoreName).trim().slice(0, 120);
  const startDate = nowIso.slice(0, 10);
  const endDate = new Date(Date.now() + validation.cleanTrialDays * 86400000)
    .toISOString()
    .slice(0, 10);

  // 1) Create Auth user using temporary secondary Firebase App instance
  const secondaryName = `quick_trial_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const secondaryApp = initializeApp(FIREBASE_PUBLIC_CONFIG, secondaryName);
  const secondaryAuth = getAuth(secondaryApp);
  let newUid = '';

  try {
    const cred = await createUserWithEmailAndPassword(
      secondaryAuth,
      validation.cleanEmail,
      input.password
    );
    newUid = cred.user.uid;
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || 'auth/unknown';
    return {
      ok: false,
      error: translatePasswordAuthError(code),
    };
  } finally {
    await signOut(secondaryAuth).catch(() => undefined);
    await deleteApp(secondaryApp).catch(() => undefined);
  }

  // 2) Create /users/{newUid} as verified owner
  try {
    await setDoc(doc(db, 'users', newUid), {
      uid: newUid,
      email: validation.cleanEmail,
      fullName: contactName,
      role: 'admin',
      active: true,
      tenantId,
      phone: (input.phone || '').trim().slice(0, 32),
      provisionedByOwner: true,
      createdByUid: ownerUid,
      createdAtIso: nowIso,
      lastLoginAt: nowIso,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    return {
      ok: false,
      error: msg || 'تم إنشاء حساب الدخول لكن تعذر حفظ ملف المستخدم في قاعدة البيانات.',
    };
  }

  // 3) Initialize isolated /stores/{tenantId} workspace (empty or with optional demo data)
  const previousOverride = getActiveTenantStoreOverride();
  try {
    setActiveTenantStoreOverride(tenantId);
    const initialStore = input.includeDemoData
      ? buildDemoTrialStoreState(validation.cleanStoreName, contactName)
      : buildEmptyTrialStoreState(validation.cleanStoreName, contactName);
    await initializeCloudStore(initialStore);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    return {
      ok: false,
      error: msg || 'تعذر تهيئة مساحة بيانات العميل التجريبي.',
    };
  } finally {
    setActiveTenantStoreOverride(previousOverride);
  }

  // 4) Initialize default tenant customization & save SaaS client record
  const defaultCustomization = createDefaultTenantCustomization(tenantId);
  await saveTenantCustomization(defaultCustomization).catch(() => undefined);

  const newClient: SaaSClientRecord = {
    id: tenantId,
    requestId: `trial-${Date.now()}`,
    requestNumber: `TRL-${String(Date.now()).slice(-5)}`,
    storeName: validation.cleanStoreName,
    contactName,
    phone: (input.phone || '').trim(),
    whatsapp: (input.phone || '').trim(),
    email: validation.cleanEmail,
    governorate: '',
    activity: (input.activity || 'تجارة عامة').trim(),
    planId: 'trial',
    planName: 'فترة تجربة سريعة',
    licensePlan: 'trial',
    trialDays: validation.cleanTrialDays,
    maxUsers: 5,
    maxBranches: 2,
    startDate,
    endDate,
    graceDays: 7,
    status: 'trial',
    approvalStatus: 'pending',
    businessProfileId: input.businessProfileId || 'building',
    notes: input.includeDemoData
      ? 'عميل تجريبي سريع (مع بيانات تجريبية جاهزة)'
      : 'عميل تجريبي سريع (متجر فارغ جاهز للتهيئة)',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await savePlatformClient(newClient);
  const { syncTenantStatusProjection } = await import('./tenantStatusSync');
  await syncTenantStatusProjection(newClient).catch(() => undefined);

  const baseUrl =
    typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '';
  const shopUrl = baseUrl ? `${baseUrl}?shop=${encodeURIComponent(tenantId)}` : `?shop=${tenantId}`;

  return {
    ok: true,
    client: newClient,
    shopUrl,
    email: validation.cleanEmail,
    uid: newUid,
  };
}
