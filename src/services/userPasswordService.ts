import { deleteApp, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  getAuth,
  linkWithCredential,
  sendPasswordResetEmail,
  signOut,
  updatePassword,
} from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  FIREBASE_PUBLIC_CONFIG,
  getFirebaseAuthActionCodeSettings,
} from '../config/appConfig';
import { isOwnerEmail } from '../config/ownerConfig';
import { auth, db, firebaseApp } from '../firebase';
import { UserRole } from '../types/store';

export interface PasswordActionResult {
  ok: boolean;
  message: string;
  errorCode?: string;
  uid?: string;
}

const MIN_PASSWORD_LENGTH = 6;

function translatePasswordAuthError(code: string, action: 'self' | 'provision' | 'reset'): string {
  switch (code) {
    case 'auth/operation-not-allowed':
      return 'تسجيل الدخول بالبريد الإلكتروني وكلمة المرور غير مفعّل بعد في Firebase Console. فعّله من: Authentication ← Sign-in method ← Email/Password.';
    case 'auth/weak-password':
      return 'كلمة المرور ضعيفة — يجب أن تكون 6 أحرف أو أرقام على الأقل.';
    case 'auth/requires-recent-login':
      return 'يتطلب تغيير كلمة المرور تسجيل دخول حديث. سجّل خروجاً ثم ادخل مرة أخرى، أو استخدم زر "إرسال رابط تعيين كلمة المرور عبر البريد".';
    case 'auth/email-already-in-use':
    case 'auth/credential-already-in-use':
      if (action === 'provision') {
        return 'هذا البريد مسجل بالفعل في Firebase Authentication (إما عبر Google أو من حساب محذوف سابقاً لم يُحذف من Auth). احذفه من Firebase Console ← Authentication ← Users ثم أعد المحاولة (أو انشر دالة deleteCloudUserAndAuth)، أو اترك حقل كلمة المرور فارغاً لإنشاء العميل الآن ثم أرسل له رابط تعيين كلمة المرور.';
      }
      return 'هذا البريد مرتبط بالفعل بكلمة مرور — يمكنك تغييرها أو استخدام زر إرسال رابط إعادة التعيين.';
    case 'auth/invalid-email':
      return 'صيغة البريد الإلكتروني غير صحيحة.';
    case 'auth/user-not-found':
      return 'لم يتم العثور على حساب بهذا البريد في Firebase Auth بعد. يمكنك إنشاء كلمة مرور أولية له أولاً أو دخوله مرة واحدة عبر Google.';
    case 'auth/too-many-requests':
      return 'تم إرسال عدد كبير من المحاولات خلال وقت قصير. انتظر قليلاً ثم حاول مجدداً.';
    case 'auth/network-request-failed':
      return 'تعذر الاتصال بخادم المصادقة حالياً. تأكد من الاتصال بالإنترنت وحاول مجدداً.';
    default:
      return action === 'reset'
        ? 'تعذر إرسال رابط تعيين كلمة المرور حالياً. تأكد من تفعيل Email/Password في Firebase Console وصحة البريد.'
        : 'تعذر تحديث كلمة المرور حالياً. يرجى المحاولة مرة أخرى.';
  }
}

export function validateNewUserPassword(password: string): { ok: boolean; error?: string } {
  if (!password) {
    return { ok: false, error: 'يرجى إدخال كلمة المرور.' };
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return {
      ok: false,
      error: `كلمة المرور يجب أن تكون ${MIN_PASSWORD_LENGTH} أحرف على الأقل.`,
    };
  }
  return { ok: true };
}

/**
 * Sets or updates the password for the CURRENTLY signed-in Firebase Auth user.
 * - If the user signed in via Google only, links an Email/Password credential.
 * - If the user already has a password credential, updates it directly.
 * Never persists the password in Firestore or localStorage.
 */
export async function setOwnFirebasePassword(
  email: string,
  newPassword: string
): Promise<PasswordActionResult> {
  const check = validateNewUserPassword(newPassword);
  if (!check.ok) {
    return { ok: false, message: check.error || 'كلمة المرور غير صالحة.' };
  }
  const current = auth.currentUser;
  if (!current) {
    return {
      ok: false,
      message: 'لا توجد جلسة Firebase نشطة لتعديل كلمة المرور مباشرة. استخدم رابط البريد الإلكتروني.',
    };
  }

  const targetEmail = (current.email || email).trim().toLowerCase();
  const hasPasswordProvider = current.providerData.some(
    (p) => p.providerId === 'password'
  );

  try {
    if (hasPasswordProvider) {
      await updatePassword(current, newPassword);
      return {
        ok: true,
        message: 'تم تحديث كلمة المرور بنجاح — يمكنك الآن الدخول باسم المستخدم أو البريد مع كلمة المرور الجديدة.',
      };
    }

    const credential = EmailAuthProvider.credential(targetEmail, newPassword);
    await linkWithCredential(current, credential);
    return {
      ok: true,
      message: 'تم ربط كلمة المرور بحسابك بنجاح — يمكنك الآن الدخول عبر Google أو باسم المستخدم وكلمة المرور.',
    };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || 'auth/unknown';
    return {
      ok: false,
      errorCode: code,
      message: translatePasswordAuthError(code, 'self'),
    };
  }
}

/**
 * Provisions a new Email/Password login in Firebase Auth using a temporary
 * secondary Firebase App instance so the admin's active session is never signed out.
 * Never stores the password in Firestore or localStorage.
 */
export async function provisionEmailPasswordAccount(
  email: string,
  password: string
): Promise<PasswordActionResult> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return { ok: false, message: 'صيغة البريد الإلكتروني غير صحيحة.' };
  }
  const check = validateNewUserPassword(password);
  if (!check.ok) {
    return { ok: false, message: check.error || 'كلمة المرور غير صالحة.' };
  }

  const secondaryName = `pwd_provision_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const secondaryApp = initializeApp(FIREBASE_PUBLIC_CONFIG, secondaryName);
  const secondaryAuth = getAuth(secondaryApp);

  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, cleanEmail, password);
    return {
      ok: true,
      uid: cred.user.uid,
      message: `تم تفعيل الدخول بكلمة المرور للبريد "${cleanEmail}" بنجاح.`,
    };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || 'auth/unknown';
    return {
      ok: false,
      errorCode: code,
      message: translatePasswordAuthError(code, 'provision'),
    };
  } finally {
    await signOut(secondaryAuth).catch(() => undefined);
    await deleteApp(secondaryApp).catch(() => undefined);
  }
}

export interface CreateOwnerManagedUserInput {
  fullName: string;
  email: string;
  role: UserRole;
  password: string;
  tenantId?: string;
}

/**
 * Creates a Firebase Auth Email/Password login via a secondary app instance
 * AND creates an active /users/{uid} Firestore document so the user can sign
 * in immediately and work on the app. Never stores plaintext passwords.
 */
export async function createOwnerManagedUser(
  input: CreateOwnerManagedUserInput
): Promise<PasswordActionResult> {
  const ownerUid = auth.currentUser?.uid;
  if (!ownerUid) {
    return { ok: false, message: 'يجب تسجيل دخول المالك أولاً.' };
  }
  const cleanEmail = input.email.trim().toLowerCase();
  const cleanName = input.fullName.trim().slice(0, 120);
  if (!cleanName || cleanName.length < 2) {
    return { ok: false, message: 'يرجى إدخال اسم المستخدم (حرفين على الأقل).' };
  }
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return { ok: false, message: 'صيغة البريد الإلكتروني غير صحيحة.' };
  }
  if (isOwnerEmail(cleanEmail)) {
    return {
      ok: false,
      message: 'هذا هو بريد المالك الرئيسي — يمكنك تعيين كلمة مروره مباشرة من زر «كلمة المرور» بجانب حساب المالك.',
    };
  }
  const check = validateNewUserPassword(input.password);
  if (!check.ok) {
    return { ok: false, message: check.error || 'كلمة المرور غير صالحة.' };
  }

  const provisioned = await provisionEmailPasswordAccount(cleanEmail, input.password);
  if (!provisioned.ok || !provisioned.uid) {
    return provisioned;
  }

  const nowIso = new Date().toISOString();
  const safeTenant =
    input.tenantId && input.tenantId.trim() && input.tenantId.trim() !== 'owner_store'
      ? input.tenantId.trim().slice(0, 64)
      : 'main_store';

  try {
    await setDoc(doc(db, 'users', provisioned.uid), {
      uid: provisioned.uid,
      email: cleanEmail,
      fullName: cleanName,
      role: input.role,
      active: true,
      tenantId: safeTenant,
      provisionedByOwner: true,
      createdByUid: ownerUid,
      createdAtIso: nowIso,
      lastLoginAt: nowIso,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      ok: true,
      uid: provisioned.uid,
      message: `تم إنشاء وتفعيل حساب "${cleanName}" (${cleanEmail}) بنجاح — يمكنه الدخول الآن بالبريد وكلمة المرور.`,
    };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    return {
      ok: false,
      uid: provisioned.uid,
      errorCode: code || 'firestore/write-failed',
      message:
        `تم إنشاء حساب الدخول في Firebase Auth، لكن تعذر حفظ ملف المستخدم في قاعدة البيانات${code ? ` (${code})` : ''}. تأكد من نشر أحدث قواعد firestore.rules.`,
    };
  }
}

export interface WriteProvisionedUserProfileInput {
  email: string;
  fullName: string;
  tenantId: string;
  role?: UserRole;
  phone?: string;
  username?: string;
  mustChangePassword?: boolean;
}

/**
 * Writes an active /users/{uid} profile document marked provisionedByOwner: true
 * so the newly created client Auth account immediately satisfies Firestore tenant rules.
 * Never writes passwords or allows owner_store assignment.
 */
export async function writeProvisionedUserProfile(
  uid: string,
  input: WriteProvisionedUserProfileInput
): Promise<PasswordActionResult> {
  const ownerUid = auth.currentUser?.uid;
  if (!ownerUid) {
    return { ok: false, message: 'يجب تسجيل دخول المالك أولاً.' };
  }
  const cleanEmail = input.email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return { ok: false, message: 'صيغة البريد الإلكتروني غير صحيحة.' };
  }
  if (isOwnerEmail(cleanEmail)) {
    return {
      ok: false,
      message: 'لا يمكن تعيين بريد المالك الرئيسي كحساب عميل.',
    };
  }
  const cleanTenant = input.tenantId.trim();
  if (!cleanTenant || cleanTenant === 'owner_store') {
    return { ok: false, message: 'معرّف مساحة العميل غير صالح.' };
  }

  const nowIso = new Date().toISOString();
  const payload: Record<string, unknown> = {
    uid,
    email: cleanEmail,
    fullName: (input.fullName || cleanEmail.split('@')[0] || 'مدير المتجر').trim().slice(0, 120),
    role: input.role || 'admin',
    active: true,
    tenantId: cleanTenant.slice(0, 64),
    provisionedByOwner: true,
    createdByUid: ownerUid,
    createdAtIso: nowIso,
    lastLoginAt: nowIso,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const cleanPhone = (input.phone || '').trim().slice(0, 32);
  if (cleanPhone) payload.phone = cleanPhone;

  const cleanUsername = (input.username || '').trim().toLowerCase().slice(0, 32);
  if (cleanUsername) payload.username = cleanUsername;

  if (input.mustChangePassword) payload.mustChangePassword = true;

  try {
    await setDoc(doc(db, 'users', uid), payload);
    return {
      ok: true,
      uid,
      message: `تم ربط حساب "${cleanEmail}" بمساحة العميل في قاعدة البيانات بنجاح.`,
    };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    return {
      ok: false,
      uid,
      errorCode: code || 'firestore/write-failed',
      message:
        `تم إنشاء حساب الدخول في Firebase Auth، لكن تعذر حفظ ملف المستخدم في قاعدة البيانات${code ? ` (${code})` : ''}. تأكد من نشر أحدث قواعد firestore.rules.`,
    };
  }
}

export interface ProvisionTenantAccountInput extends WriteProvisionedUserProfileInput {
  password: string;
}

/**
 * End-to-end client provisioning from the Owner Panel:
 * 1) Creates the Email/Password user in Firebase Auth via a temporary secondary app (owner stays signed in).
 * 2) Writes /users/{uid} with provisionedByOwner: true bound strictly to the client tenantId.
 * Never persists plaintext passwords in Firestore or localStorage.
 */
export async function provisionTenantAdminAccount(
  input: ProvisionTenantAccountInput
): Promise<PasswordActionResult> {
  const ownerUid = auth.currentUser?.uid;
  if (!ownerUid) {
    return { ok: false, message: 'يجب تسجيل دخول المالك أولاً.' };
  }
  const cleanEmail = input.email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return { ok: false, message: 'يرجى إدخال بريد إلكتروني صحيح للعميل.' };
  }
  if (isOwnerEmail(cleanEmail)) {
    return {
      ok: false,
      message: 'لا يمكن إنشاء حساب عميل بنفس بريد المالك الرئيسي.',
    };
  }
  const cleanTenant = input.tenantId.trim();
  if (!cleanTenant || cleanTenant === 'owner_store') {
    return { ok: false, message: 'معرّف مساحة العميل غير صالح.' };
  }
  const check = validateNewUserPassword(input.password);
  if (!check.ok) {
    return { ok: false, message: check.error || 'كلمة المرور غير صالحة.' };
  }

  const provisioned = await provisionEmailPasswordAccount(cleanEmail, input.password);
  if (!provisioned.ok || !provisioned.uid) {
    // If email already exists in Firebase Auth (e.g. previously deleted from Firestore while
    // deleteCloudUserAndAuth wasn't deployed), try owner-only setClientUserPassword CF
    // which safely refuses active accounts belonging to other tenants.
    if (
      provisioned.errorCode === 'auth/email-already-in-use' ||
      provisioned.errorCode === 'auth/credential-already-in-use'
    ) {
      try {
        const { getFunctions, httpsCallable } = await import('firebase/functions');
        const functions = getFunctions(firebaseApp, 'europe-west1');
        const fn = httpsCallable<
          {
            tenantId: string;
            email: string;
            newPassword: string;
            fullName?: string;
            role?: string;
            mustChangePassword?: boolean;
          },
          { ok?: boolean; uid?: string }
        >(functions, 'setClientUserPassword');
        const res = await fn({
          tenantId: cleanTenant,
          email: cleanEmail,
          newPassword: input.password,
          fullName: input.fullName,
          role: input.role || 'admin',
          mustChangePassword: Boolean(input.mustChangePassword),
        });
        if (res.data?.ok && res.data?.uid) {
          const profileRes = await writeProvisionedUserProfile(res.data.uid, {
            ...input,
            email: cleanEmail,
            tenantId: cleanTenant,
          });
          if (!profileRes.ok) {
            return profileRes;
          }
          return {
            ok: true,
            uid: res.data.uid,
            message: `تم تحديث كلمة مرور الحساب (${cleanEmail}) وربطه بمساحة العميل الجديدة في Firebase Authentication بنجاح.`,
          };
        }
      } catch (err: unknown) {
        const code = String((err as { code?: string })?.code || '');
        if (code.includes('permission-denied')) {
          return {
            ok: false,
            errorCode: code,
            message:
              'هذا البريد مرتبط بالفعل بعميل آخر نشط ولا يمكن إعادة تخصيصه. استخدم بريداً مختلفاً أو احذف العميل السابق أولاً.',
          };
        }
        // Cloud Function unavailable — fall through to the clear actionable Arabic error below
      }
    }
    return provisioned;
  }

  const profileRes = await writeProvisionedUserProfile(provisioned.uid, {
    ...input,
    email: cleanEmail,
    tenantId: cleanTenant,
  });
  if (!profileRes.ok) {
    return profileRes;
  }

  return {
    ok: true,
    uid: provisioned.uid,
    message: `تم إنشاء حساب العميل (${cleanEmail}) تلقائياً في Firebase Authentication وتفعيله بنجاح.`,
  };
}

export interface SetClientPasswordInput {
  tenantId: string;
  email: string;
  newPassword: string;
  targetUid?: string;
  fullName?: string;
  username?: string;
  role?: UserRole;
  mustChangePassword?: boolean;
}

export interface SetClientPasswordResult extends PasswordActionResult {
  syncedAuth: boolean;
  action?: 'updated' | 'created';
  cloudFunctionUnavailable?: boolean;
}

/**
 * Sets or resets a client user's password in Firebase Authentication:
 * 1) Tries owner-only callable Cloud Function `setClientUserPassword` (updates existing Auth users & revokes old sessions).
 * 2) If Cloud Function is not deployed yet, falls back to secondary-app `createUserWithEmailAndPassword`
 *    (which succeeds immediately if the user doesn't exist in Firebase Auth yet).
 * 3) If the Auth user already exists and CF isn't deployed, reports honestly without lying.
 * Never persists plaintext passwords anywhere.
 */
export async function setClientPasswordInFirebase(
  input: SetClientPasswordInput
): Promise<SetClientPasswordResult> {
  const ownerUid = auth.currentUser?.uid;
  if (!ownerUid) {
    return {
      ok: false,
      syncedAuth: false,
      message: 'يجب تسجيل دخول المالك أولاً.',
    };
  }
  const cleanEmail = input.email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return {
      ok: false,
      syncedAuth: false,
      message: 'صيغة البريد الإلكتروني غير صحيحة.',
    };
  }
  if (isOwnerEmail(cleanEmail)) {
    return {
      ok: false,
      syncedAuth: false,
      message: 'لا يمكن تعديل كلمة مرور المالك الرئيسي من هذه النافذة.',
    };
  }
  const cleanTenant = input.tenantId.trim();
  if (!cleanTenant || cleanTenant === 'owner_store' || cleanTenant === 'main_store') {
    return {
      ok: false,
      syncedAuth: false,
      message: 'معرّف مساحة العميل غير صالح.',
    };
  }
  const check = validateNewUserPassword(input.newPassword);
  if (!check.ok) {
    return {
      ok: false,
      syncedAuth: false,
      message: check.error || 'كلمة المرور غير صالحة.',
    };
  }

  // 1) Try owner-only Cloud Function (Admin SDK updateUser + revokeRefreshTokens)
  let cloudFunctionUnavailable = false;
  try {
    const { getFunctions, httpsCallable } = await import('firebase/functions');
    const functions = getFunctions(firebaseApp, 'europe-west1');
    const fn = httpsCallable<
      {
        tenantId: string;
        email: string;
        newPassword: string;
        targetUid?: string;
        fullName?: string;
        role?: string;
        mustChangePassword?: boolean;
      },
      { ok?: boolean; uid?: string; action?: 'updated' | 'created' }
    >(functions, 'setClientUserPassword');
    const res = await fn({
      tenantId: cleanTenant,
      email: cleanEmail,
      newPassword: input.newPassword,
      targetUid: input.targetUid,
      fullName: input.fullName,
      role: input.role || 'admin',
      mustChangePassword: Boolean(input.mustChangePassword),
    });
    if (res.data?.ok) {
      const action = res.data.action === 'created' ? 'created' : 'updated';
      return {
        ok: true,
        syncedAuth: true,
        action,
        uid: res.data.uid,
        message:
          action === 'created'
            ? `تم إنشاء حساب (${cleanEmail}) بكلمة المرور الجديدة داخل Firebase Authentication بنجاح.`
            : `تم تحديث كلمة مرور (${cleanEmail}) مباشرة داخل Firebase Authentication وإنهاء الجلسات القديمة.`,
      };
    }
  } catch (err: unknown) {
    const code = String((err as { code?: string })?.code || '');
    // Surface explicit server-side permission/validation errors immediately
    if (
      code.includes('permission-denied') ||
      code.includes('invalid-argument')
    ) {
      return {
        ok: false,
        syncedAuth: false,
        errorCode: code,
        message:
          err instanceof Error
            ? err.message
            : 'تم رفض تعديل كلمة المرور من الخادم. تحقق من صلاحية المالك وبيانات الحساب.',
      };
    }
    cloudFunctionUnavailable = true;
  }

  // 2) Fallback when CF isn't deployed yet: if Auth account doesn't exist yet, create it now!
  const provRes = await provisionEmailPasswordAccount(cleanEmail, input.newPassword);
  if (provRes.ok && provRes.uid) {
    await writeProvisionedUserProfile(provRes.uid, {
      email: cleanEmail,
      fullName: input.fullName || cleanEmail.split('@')[0] || 'مدير المتجر',
      tenantId: cleanTenant,
      username: input.username,
      role: input.role || 'admin',
      mustChangePassword: input.mustChangePassword,
    });
    return {
      ok: true,
      syncedAuth: true,
      action: 'created',
      uid: provRes.uid,
      cloudFunctionUnavailable,
      message: `تم إنشاء وتفعيل كلمة المرور للحساب (${cleanEmail}) داخل Firebase Authentication بنجاح.`,
    };
  }

  // 3) Existing Auth user cannot be updated from browser without Cloud Function deployed
  if (provRes.errorCode === 'auth/email-already-in-use' || provRes.errorCode === 'auth/credential-already-in-use') {
    return {
      ok: false,
      syncedAuth: false,
      cloudFunctionUnavailable: true,
      errorCode: 'requires-cloud-function-or-reset-link',
      message:
        'الحساب موجود بالفعل داخل Firebase Authentication. لتحديث كلمة المرور مباشرةً من لوحة المالك يجب نشر دالة السحابة setClientUserPassword (على خطة Blaze) — أو اضغط «إرسال رابط إعادة تعيين للبريد» ليعيّنها العميل فوراً.',
    };
  }

  return {
    ok: false,
    syncedAuth: false,
    cloudFunctionUnavailable,
    errorCode: provRes.errorCode,
    message: provRes.message,
  };
}

export interface DeleteCloudUserResult {
  ok: boolean;
  authDeleted: boolean;
  cloudFunctionUnavailable?: boolean;
  message: string;
}

/**
 * Deletes a single non-owner user from Firebase Authentication (via owner-only Cloud Function
 * `deleteCloudUserAndAuth`) and `/users/{uid}` in Firestore.
 * Falls back cleanly to Firestore deletion if the Cloud Function is not yet deployed.
 */
export async function deleteUserAndAuthAccount(user: {
  uid: string;
  email: string;
}): Promise<DeleteCloudUserResult> {
  const ownerUid = auth.currentUser?.uid;
  if (!ownerUid) {
    return { ok: false, authDeleted: false, message: 'يجب تسجيل دخول المالك أولاً.' };
  }
  const cleanEmail = (user.email || '').trim().toLowerCase();
  if (!user.uid || user.uid === ownerUid || isOwnerEmail(cleanEmail)) {
    return {
      ok: false,
      authDeleted: false,
      message: 'لا يمكن حذف حساب المالك الرئيسي المحمي.',
    };
  }

  let authDeleted = false;
  let cloudFunctionUnavailable = false;
  let firestoreDeleted = false;

  try {
    const { getFunctions, httpsCallable } = await import('firebase/functions');
    const functions = getFunctions(firebaseApp, 'europe-west1');
    const fn = httpsCallable<
      { uid: string; email?: string },
      { ok?: boolean; authDeleted?: boolean }
    >(functions, 'deleteCloudUserAndAuth');
    const res = await fn({ uid: user.uid, email: cleanEmail || undefined });
    if (res.data?.ok) {
      authDeleted = Boolean(res.data.authDeleted);
      firestoreDeleted = true;
    }
  } catch (err: unknown) {
    const code = String((err as { code?: string })?.code || '');
    if (code.includes('permission-denied')) {
      return {
        ok: false,
        authDeleted: false,
        message: 'غير مسموح بحذف هذا الحساب.',
      };
    }
    cloudFunctionUnavailable = true;
  }

  if (!firestoreDeleted) {
    try {
      const { deleteCloudUser } = await import('./firestoreSync');
      await deleteCloudUser(user.uid);
      firestoreDeleted = true;
    } catch (err) {
      return {
        ok: false,
        authDeleted: false,
        cloudFunctionUnavailable,
        message:
          err instanceof Error
            ? `تعذر حذف المستخدم من قاعدة البيانات: ${err.message}`
            : 'تعذر حذف المستخدم من قاعدة البيانات.',
      };
    }
  }

  if (authDeleted) {
    return {
      ok: true,
      authDeleted: true,
      message: `تم حذف المستخدم (${cleanEmail || user.uid}) نهائياً من قاعدة البيانات وFirebase Authentication — يمكن إعادة استخدام البريد الآن.`,
    };
  }

  return {
    ok: true,
    authDeleted: false,
    cloudFunctionUnavailable,
    message: `تم حذف المستخدم (${cleanEmail || user.uid}) من التطبيق وFirestore. لحذف البريد من Firebase Authentication تلقائياً وإتاحة إعادة تسجيله، انشر دالة deleteCloudUserAndAuth (أو احذفه يدوياً من Authentication ← Users).`,
  };
}

/**
 * Sends an official Firebase Auth password setup/reset email link to the user.
 * Works for any user without exposing or storing plaintext passwords.
 */
export async function sendUserPasswordResetLink(
  email: string
): Promise<PasswordActionResult> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return { ok: false, message: 'صيغة البريد الإلكتروني غير صحيحة.' };
  }

  try {
    await sendPasswordResetEmail(
      auth,
      cleanEmail,
      getFirebaseAuthActionCodeSettings({ login: '1' })
    );
    return {
      ok: true,
      message: `تم إرسال رابط تعيين / تغيير كلمة المرور إلى البريد "${cleanEmail}".`,
    };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || 'auth/unknown';
    return {
      ok: false,
      errorCode: code,
      message: translatePasswordAuthError(code, 'reset'),
    };
  }
}

/**
 * Checks whether the currently signed-in Firebase Auth user matches the given email/uid.
 */
export function isCurrentFirebaseAuthUser(uid: string, email: string): boolean {
  const current = auth.currentUser;
  if (!current) return false;
  if (current.uid === uid) return true;
  const currentEmail = (current.email || '').trim().toLowerCase();
  return Boolean(currentEmail && currentEmail === email.trim().toLowerCase());
}

/**
 * Returns true if the current Firebase Auth user already has an Email/Password credential linked.
 */
export function currentFirebaseUserHasPasswordProvider(): boolean {
  const current = auth.currentUser;
  if (!current) return false;
  return current.providerData.some((p) => p.providerId === 'password');
}
