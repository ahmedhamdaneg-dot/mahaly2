import { deleteApp, initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  getAuth,
  reauthenticateWithCredential,
  sendEmailVerification,
  setPersistence,
  signOut,
  updatePassword,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { FIREBASE_PUBLIC_CONFIG } from '../config/appConfig';
import { auth, db } from '../firebase';
import {
  CloudUser,
  CloudUserRole,
  NavTab,
  PagePermission,
  SpecialPermissions,
  TenantSessionRecord,
  UserRole,
  WorkHoursConfig,
} from '../types/store';
import { getActiveStoreId } from '../utils/appEnvironment';
import {
  buildInternalEmployeeEmail,
  clearRememberMeMeta,
  evaluatePasswordStrength,
  getEffectiveRememberMeDays,
  isDeviceAllowedForUser,
  isInternalEmployeeEmail,
  isRememberMeDisabledForUserOrRole,
  isRememberMeExpired,
  isWithinWorkHours,
  loadRememberMeMeta,
  normalizeShopCode,
  saveRememberMeMeta,
  saveShopCode,
} from '../utils/employeeSecurity';
import { normalizeUsername, validateUsernameFormat } from '../utils/loginAndSectors';

export interface CreateEmployeeInput {
  tenantId?: string;
  fullName: string;
  username: string;
  password: string;
  /** Optional real email. Empty means an internal username-only login. */
  email?: string;
  role: UserRole;
  customRoleId?: string;
  phone?: string;
  active: boolean;
  allowedBranchIds?: string[];
  allowedWarehouseIds?: string[];
  allowedDeviceIds?: string[];
  allowedWorkHours?: WorkHoursConfig;
  rememberMeDisabled?: boolean;
  specialPermissions?: Partial<SpecialPermissions>;
  permissionOverrides?: Partial<Record<NavTab, Partial<PagePermission>>>;
}

export interface CreateEmployeeResult {
  ok: boolean;
  user?: CloudUser;
  error?: string;
  errorCode?: string;
}

function cleanFirestoreUndefined<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out as T;
}

/**
 * Creates a tenant-scoped employee account using a temporary secondary Firebase Auth app
 * so the admin's current session is never interrupted.
 *
 * NOTE: Server-side Firebase Admin SDK (Cloud Functions / Custom Claims) requires
 * upgrading the Firebase project from Starter Tier to a user-owned Blaze project with IAM.
 * Until then, strict tenant isolation and role/permission gating are enforced in
 * firestore.rules on every read/write using the employee's /users/{uid} record.
 * NEVER persists plaintext passwords anywhere.
 */
export async function createTenantEmployeeAccount(
  input: CreateEmployeeInput
): Promise<CreateEmployeeResult> {
  const tenantId = normalizeShopCode(input.tenantId || getActiveStoreId()) || 'main_store';
  const usernameCheck = validateUsernameFormat(input.username);
  if (!usernameCheck.ok || !usernameCheck.normalized) {
    return {
      ok: false,
      error: usernameCheck.error || 'اسم المستخدم مطلوب ويجب أن يتكون من حروف إنجليزية وأرقام فقط.',
    };
  }
  const cleanUsername = usernameCheck.normalized;
  const cleanName = input.fullName.trim().slice(0, 120);
  if (!cleanName) {
    return { ok: false, error: 'الاسم الكامل مطلوب.' };
  }
  const pwdCheck = evaluatePasswordStrength(input.password, 8);
  if (!pwdCheck.ok) {
    return { ok: false, error: 'كلمة المرور يجب أن تكون 8 أحرف على الأقل.' };
  }

  const adminUid = auth.currentUser?.uid;
  if (!adminUid) {
    return { ok: false, error: 'يجب تسجيل الدخول كمدير لإضافة موظف جديد.' };
  }

  const realEmail = input.email?.trim().toLowerCase() || '';
  if (realEmail && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(realEmail) || realEmail.endsWith('.internal'))) {
    return { ok: false, error: 'صيغة البريد الإلكتروني غير صحيحة.' };
  }
  const loginEmail = realEmail || buildInternalEmployeeEmail(cleanUsername, tenantId);
  const secondaryName = `emp_create_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const secondaryApp = initializeApp(FIREBASE_PUBLIC_CONFIG, secondaryName);
  const secondaryAuth = getAuth(secondaryApp);

  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, loginEmail, input.password);
    const newUid = cred.user.uid;
    const nowIso = new Date().toISOString();

    const userDocData = cleanFirestoreUndefined({
      uid: newUid,
      email: loginEmail,
      username: cleanUsername,
      fullName: cleanName,
      role: input.role,
      active: input.active,
      tenantId,
      phone: input.phone?.trim().slice(0, 32) || undefined,
      allowedBranchIds: input.allowedBranchIds?.length ? input.allowedBranchIds : undefined,
      allowedWarehouseIds: input.allowedWarehouseIds?.length
        ? input.allowedWarehouseIds
        : undefined,
      customRoleId: input.customRoleId || undefined,
      specialPermissions: input.specialPermissions || undefined,
      permissionOverrides: input.permissionOverrides || undefined,
      mustChangePassword: true,
      allowedDeviceIds: input.allowedDeviceIds?.length ? input.allowedDeviceIds : undefined,
      allowedWorkHours: input.allowedWorkHours || undefined,
      rememberMeDisabled: Boolean(input.rememberMeDisabled),
      deleted: false,
      createdByUid: adminUid,
      createdAtIso: nowIso,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    try {
      await setDoc(doc(db, 'users', newUid), userDocData);
    } catch (writeErr) {
      // Don't leave a login without a profile behind.
      await cred.user.delete().catch(() => undefined);
      throw writeErr;
    }
    // Firestore rules require a verified address for real emails.
    if (realEmail) await sendEmailVerification(cred.user).catch(() => undefined);

    const createdUser: CloudUser = {
      uid: newUid,
      email: loginEmail,
      username: cleanUsername,
      fullName: cleanName,
      role: input.role,
      active: input.active,
      tenantId,
      phone: input.phone?.trim().slice(0, 32) || undefined,
      allowedBranchIds: input.allowedBranchIds,
      allowedWarehouseIds: input.allowedWarehouseIds,
      customRoleId: input.customRoleId,
      specialPermissions: input.specialPermissions,
      permissionOverrides: input.permissionOverrides,
      mustChangePassword: true,
      allowedDeviceIds: input.allowedDeviceIds,
      allowedWorkHours: input.allowedWorkHours,
      rememberMeDisabled: Boolean(input.rememberMeDisabled),
      deleted: false,
      createdByUid: adminUid,
      createdAtIso: nowIso,
    };

    return { ok: true, user: createdUser };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || 'unknown';
    if (code === 'auth/email-already-in-use') {
      return {
        ok: false,
        errorCode: code,
        error: realEmail
          ? 'هذا البريد مسجل بالفعل في Firebase.'
          : 'اسم المستخدم مسجل في Firebase (ربما لحساب محذوف لم يُمسح نهائياً). اختر اسماً آخر أو امسح الحساب القديم.',
      };
    }
    if (code === 'auth/invalid-email') {
      return { ok: false, errorCode: code, error: 'Firebase رفض عنوان الدخول. راجع البريد أو اسم المستخدم.' };
    }
    if (code === 'auth/operation-not-allowed') {
      return {
        ok: false,
        errorCode: code,
        error: 'تسجيل الدخول بكلمة المرور غير مفعّل في Firebase Console (Authentication ← Email/Password).',
      };
    }
    if (code === 'auth/weak-password') {
      return {
        ok: false,
        errorCode: code,
        error: 'كلمة المرور ضعيفة — استخدم 8 أحرف على الأقل مع أرقام ورموز.',
      };
    }
    return {
      ok: false,
      errorCode: code,
      error: 'تعذر إنشاء حساب الموظف حالياً. تحقق من الاتصال وصلاحياتك وحاول مجدداً.',
    };
  } finally {
    await signOut(secondaryAuth).catch(() => undefined);
    await deleteApp(secondaryApp).catch(() => undefined);
  }
}

export async function updateTenantEmployee(
  uid: string,
  updates: {
    fullName?: string;
    username?: string;
    role?: CloudUserRole;
    active?: boolean;
    phone?: string;
    customRoleId?: string | null;
    allowedBranchIds?: string[];
    allowedWarehouseIds?: string[];
    allowedDeviceIds?: string[];
    allowedWorkHours?: WorkHoursConfig;
    rememberMeDisabled?: boolean;
    specialPermissions?: Partial<SpecialPermissions>;
    permissionOverrides?: Partial<Record<NavTab, Partial<PagePermission>>>;
    mustChangePassword?: boolean;
    sessionRevokedBefore?: string;
  }
): Promise<void> {
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (updates.fullName !== undefined) payload.fullName = updates.fullName.trim().slice(0, 120);
  if (updates.username !== undefined) payload.username = normalizeUsername(updates.username).slice(0, 32);
  if (updates.role !== undefined) payload.role = updates.role;
  if (updates.active !== undefined) payload.active = Boolean(updates.active);
  if (updates.phone !== undefined) payload.phone = updates.phone.trim().slice(0, 32);
  if (updates.customRoleId !== undefined) payload.customRoleId = updates.customRoleId || '';
  if (updates.allowedBranchIds !== undefined) payload.allowedBranchIds = updates.allowedBranchIds;
  if (updates.allowedWarehouseIds !== undefined) payload.allowedWarehouseIds = updates.allowedWarehouseIds;
  if (updates.allowedDeviceIds !== undefined) payload.allowedDeviceIds = updates.allowedDeviceIds;
  if (updates.allowedWorkHours !== undefined) payload.allowedWorkHours = updates.allowedWorkHours;
  if (updates.rememberMeDisabled !== undefined) payload.rememberMeDisabled = Boolean(updates.rememberMeDisabled);
  if (updates.specialPermissions !== undefined) payload.specialPermissions = updates.specialPermissions;
  if (updates.permissionOverrides !== undefined) payload.permissionOverrides = updates.permissionOverrides;
  if (updates.mustChangePassword !== undefined) payload.mustChangePassword = Boolean(updates.mustChangePassword);
  if (updates.sessionRevokedBefore !== undefined) payload.sessionRevokedBefore = updates.sessionRevokedBefore;

  await updateDoc(doc(db, 'users', uid), payload);
}

/**
 * Marks an employee account as soft-deleted so historical invoices, receipts,
 * and audit logs keep referencing the employee's name while login is blocked immediately.
 */
export async function softDeleteTenantEmployee(
  uid: string,
  storeId: string,
  actorName: string
): Promise<void> {
  const nowIso = new Date().toISOString();
  await updateDoc(doc(db, 'users', uid), {
    active: false,
    deleted: true,
    deletedAt: nowIso,
    sessionRevokedBefore: nowIso,
    updatedAt: serverTimestamp(),
  });
  await terminateEmployeeSessions(storeId, uid, actorName).catch(() => undefined);
}

/**
 * Removes the employee's Firebase Auth login and profile through the Cloud Function.
 * Returns false when the function is unavailable (the account stays soft-deleted).
 */
export async function purgeTenantEmployee(uid: string): Promise<boolean> {
  try {
    const { getFunctions, httpsCallable } = await import('firebase/functions');
    const call = httpsCallable<{ uid: string }, { ok: boolean }>(
      getFunctions(auth.app, 'europe-west1'),
      'deleteTenantEmployee'
    );
    return Boolean((await call({ uid })).data?.ok);
  } catch {
    return false;
  }
}

/**
 * Forces a password change flag on next login and revokes all active sessions.
 * Note: Changing another existing user's actual Firebase Auth password silently requires
 * Firebase Admin SDK (server-side Cloud Functions on a Blaze user-owned project).
 */
export async function flagEmployeeForcedPasswordChange(
  uid: string,
  storeId: string,
  actorName: string
): Promise<void> {
  const nowIso = new Date().toISOString();
  await updateDoc(doc(db, 'users', uid), {
    mustChangePassword: true,
    sessionRevokedBefore: nowIso,
    updatedAt: serverTimestamp(),
  });
  await terminateEmployeeSessions(storeId, uid, actorName).catch(() => undefined);
}

/**
 * Clears the employee's own mustChangePassword flag after updating Firebase Auth password.
 */
export async function completeOwnForcedPasswordChange(
  newPassword: string
): Promise<{ ok: boolean; error?: string }> {
  const current = auth.currentUser;
  if (!current) {
    return { ok: false, error: 'انتهت جلسة تسجيل الدخول. يرجى الدخول مجدداً.' };
  }
  const strength = evaluatePasswordStrength(newPassword, 8);
  if (!strength.ok) {
    return { ok: false, error: 'كلمة المرور يجب أن تكون 8 أحرف على الأقل.' };
  }
  try {
    await updatePassword(current, newPassword);
    await updateDoc(doc(db, 'users', current.uid), {
      mustChangePassword: false,
      updatedAt: serverTimestamp(),
    });
    return { ok: true };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/requires-recent-login') {
      return {
        ok: false,
        error: 'تتطلب العملية تسجيل دخول حديث. سجّل خروجاً ثم ادخل مجدداً وأعد المحاولة.',
      };
    }
    if (code === 'auth/weak-password') {
      return { ok: false, error: 'كلمة المرور ضعيفة، اختر كلمة مرور أقوى.' };
    }
    return { ok: false, error: 'تعذر تحديث كلمة المرور حالياً. حاول مرة أخرى.' };
  }
}

/**
 * Re-authenticates the currently logged-in password user with ONLY their password
 * (used when idle lock triggers without asking them to retype their username).
 */
export async function reauthenticateWithPasswordOnly(
  password: string
): Promise<{ ok: boolean; error?: string }> {
  const current = auth.currentUser;
  if (!current || !current.email) {
    return { ok: false, error: 'انتهت جلسة المصادقة. يرجى تسجيل الخروج والدخول مجدداً.' };
  }
  if (!password) {
    return { ok: false, error: 'يرجى إدخال كلمة المرور.' };
  }
  try {
    const cred = EmailAuthProvider.credential(current.email, password);
    await reauthenticateWithCredential(current, cred);
    return { ok: true };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/too-many-requests') {
      return { ok: false, error: 'تم إيقاف المحاولات مؤقتاً لكثرة الأخطاء. انتظر قليلاً.' };
    }
    return { ok: false, error: 'كلمة المرور غير صحيحة.' };
  }
}

export async function applyAuthPersistence(rememberMe: boolean): Promise<void> {
  try {
    await setPersistence(
      auth,
      rememberMe ? browserLocalPersistence : browserSessionPersistence
    );
  } catch {
    // Some restricted browsers may fall back silently
  }
}

export function enforceRememberMePolicyOnStartup(
  user: CloudUser | null,
  settings: { rememberMeDisabledRoles?: UserRole[]; customRoles?: { id: string; rememberMeDisabled?: boolean }[]; rememberMeDays?: number },
  ownerMaxDays?: number
): { shouldSignOut: boolean; reason?: string } {
  const meta = loadRememberMeMeta();
  if (!meta || !meta.enabled) return { shouldSignOut: false };

  if (isRememberMeExpired(meta)) {
    clearRememberMeMeta();
    return {
      shouldSignOut: true,
      reason: 'انتهت صلاحية جلسة "تذكرني" على هذا الجهاز. يرجى تسجيل الدخول مجدداً.',
    };
  }

  if (
    user &&
    isRememberMeDisabledForUserOrRole(user, {
      rememberMeDisabledRoles: settings.rememberMeDisabledRoles,
      customRoles: settings.customRoles as never,
    })
  ) {
    clearRememberMeMeta();
    // Don't abruptly kick mid-click if they just logged in without rememberMe
    return { shouldSignOut: false };
  }

  // Re-clamp expiry if owner/admin lowered max days
  const effectiveDays = getEffectiveRememberMeDays(settings.rememberMeDays, ownerMaxDays);
  const maxAllowedExpiry = meta.savedAtMs + effectiveDays * 24 * 60 * 60 * 1000;
  if (meta.expiresAtMs && meta.expiresAtMs > maxAllowedExpiry && Date.now() >= maxAllowedExpiry) {
    clearRememberMeMeta();
    return {
      shouldSignOut: true,
      reason: 'انتهت المدة المسموحة لتذكر الجلسة على هذا الجهاز.',
    };
  }

  return { shouldSignOut: false };
}

export function saveEmployeeLoginRememberChoice(params: {
  rememberMe: boolean;
  shopCode: string;
  username: string;
  displayName?: string;
  role?: UserRole;
  uid?: string;
  storeRememberMeDays?: number;
  ownerMaxRememberMeDays?: number;
}): void {
  if (params.shopCode) {
    saveShopCode(params.shopCode);
  }
  if (!params.rememberMe) {
    clearRememberMeMeta();
    return;
  }
  const days = getEffectiveRememberMeDays(
    params.storeRememberMeDays,
    params.ownerMaxRememberMeDays
  );
  saveRememberMeMeta(
    {
      enabled: true,
      shopCode: params.shopCode,
      username: params.username,
      displayName: params.displayName,
      role: params.role,
      uid: params.uid,
    },
    days
  );
}

export function validateEmployeeLoginAccess(
  user: CloudUser,
  currentDeviceId: string
): { allowed: boolean; reason?: string } {
  if (user.deleted) {
    return { allowed: false, reason: 'تم إيقاف هذا الحساب.' };
  }
  if (!user.active) {
    return { allowed: false, reason: 'هذا الحساب معطل حالياً من قِبل الإدارة.' };
  }
  if (!isDeviceAllowedForUser(user.allowedDeviceIds, currentDeviceId)) {
    return {
      allowed: false,
      reason: 'لا يُسمح بتسجيل الدخول من هذا الجهاز لهذا الحساب. راجع مدير المتجر.',
    };
  }
  const shiftCheck = isWithinWorkHours(user.allowedWorkHours);
  if (!shiftCheck.allowed) {
    return {
      allowed: false,
      reason: shiftCheck.reason || 'خارج مواعيد العمل المسموح بها.',
    };
  }
  return { allowed: true };
}

export function isInternalEmailUser(email?: string | null): boolean {
  return isInternalEmployeeEmail(email);
}

// ==================== Tenant Session Tracking ====================

export async function createOrTouchTenantSession(params: {
  storeId: string;
  sessionId: string;
  user: CloudUser;
  deviceId: string;
  deviceSummary: string;
  rememberMe?: boolean;
  isInitial?: boolean;
}): Promise<void> {
  if (!params.storeId || !params.sessionId || !auth.currentUser) return;
  const nowIso = new Date().toISOString();
  const ref = doc(db, 'stores', params.storeId, 'sessions', params.sessionId);
  const userAgent =
    typeof navigator !== 'undefined' ? (navigator.userAgent || '').slice(0, 240) : 'web';

  try {
    if (params.isInitial) {
      await setDoc(ref, {
        id: params.sessionId,
        storeId: params.storeId,
        uid: params.user.uid,
        username: params.user.username || '',
        fullName: params.user.fullName.slice(0, 120),
        role: params.user.role === 'pending' ? 'cashier' : params.user.role,
        deviceId: params.deviceId.slice(0, 80),
        deviceSummary: params.deviceSummary.slice(0, 160),
        userAgent,
        startedAt: nowIso,
        lastActiveAt: nowIso,
        active: true,
        rememberMe: Boolean(params.rememberMe),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        lastActiveAt: nowIso,
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-fatal if offline or transient error
  }
}

export function subscribeOwnTenantSession(
  storeId: string,
  sessionId: string,
  onStatus: (active: boolean, record: TenantSessionRecord | null) => void
): () => void {
  if (!storeId || !sessionId) return () => undefined;
  return onSnapshot(
    doc(db, 'stores', storeId, 'sessions', sessionId),
    (snap) => {
      if (!snap.exists()) {
        onStatus(true, null);
        return;
      }
      const data = snap.data() as TenantSessionRecord;
      onStatus(data.active !== false, data);
    },
    () => undefined
  );
}

export function subscribeTenantSessions(
  storeId: string,
  onSessions: (sessions: TenantSessionRecord[]) => void
): () => void {
  if (!storeId) return () => undefined;
  const q = query(
    collection(db, 'stores', storeId, 'sessions'),
    where('storeId', '==', storeId),
    limit(150)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as TenantSessionRecord)
        .sort((a, b) => String(b.lastActiveAt || '').localeCompare(String(a.lastActiveAt || '')));
      onSessions(list);
    },
    (err) => {
      const code = (err as { code?: string })?.code;
      if (code !== 'permission-denied') {
        console.warn('Tenant sessions listener warning:', err);
      }
    }
  );
}

export async function terminateTenantSession(
  storeId: string,
  sessionId: string,
  terminatedBy: string
): Promise<void> {
  if (!storeId || !sessionId) return;
  const nowIso = new Date().toISOString();
  await updateDoc(doc(db, 'stores', storeId, 'sessions', sessionId), {
    active: false,
    terminatedAt: nowIso,
    terminatedBy: terminatedBy.slice(0, 120),
    updatedAt: serverTimestamp(),
  });
}

export async function terminateEmployeeSessions(
  storeId: string,
  targetUid: string,
  terminatedBy: string
): Promise<void> {
  const nowIso = new Date().toISOString();
  // 1) Revoke via user profile timestamp so even offline/other-tab clients lock out immediately
  await updateDoc(doc(db, 'users', targetUid), {
    sessionRevokedBefore: nowIso,
    updatedAt: serverTimestamp(),
  }).catch(() => undefined);

  // 2) Mark all active session docs for this employee as terminated
  const q = query(
    collection(db, 'stores', storeId, 'sessions'),
    where('storeId', '==', storeId),
    where('uid', '==', targetUid),
    where('active', '==', true),
    limit(50)
  );
  const snap = await getDocs(q);
  if (snap.empty) return;
  const batch = writeBatch(db);
  snap.docs.forEach((d) => {
    batch.update(d.ref, {
      active: false,
      terminatedAt: nowIso,
      terminatedBy: terminatedBy.slice(0, 120),
      updatedAt: serverTimestamp(),
    });
  });
  await batch.commit();
}

export async function terminateAllEmployeeSessionsInTenant(
  storeId: string,
  excludeUid: string,
  terminatedBy: string
): Promise<number> {
  const nowIso = new Date().toISOString();
  const q = query(
    collection(db, 'stores', storeId, 'sessions'),
    where('storeId', '==', storeId),
    where('active', '==', true),
    limit(150)
  );
  const snap = await getDocs(q);
  const targets = snap.docs.filter((d) => d.data().uid !== excludeUid);
  if (targets.length === 0) return 0;

  const batch = writeBatch(db);
  const affectedUids = new Set<string>();
  targets.forEach((d) => {
    affectedUids.add(String(d.data().uid || ''));
    batch.update(d.ref, {
      active: false,
      terminatedAt: nowIso,
      terminatedBy: terminatedBy.slice(0, 120),
      updatedAt: serverTimestamp(),
    });
  });
  await batch.commit();

  await Promise.all(
    Array.from(affectedUids)
      .filter(Boolean)
      .map((uid) =>
        updateDoc(doc(db, 'users', uid), {
          sessionRevokedBefore: nowIso,
          updatedAt: serverTimestamp(),
        }).catch(() => undefined)
      )
  );
  return targets.length;
}
