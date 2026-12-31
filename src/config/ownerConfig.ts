/**
 * Single Source of Truth for Platform Owner Configuration.
 * NEVER store any password in code, comments, logs, or localStorage.
 * NEVER display OWNER_EMAIL to non-owner users.
 * Authorization is ALWAYS enforced strictly by Firestore Security Rules using
 * `request.auth.token.email == 'ahmed.hamdan.eg@gmail.com' && request.auth.token.email_verified == true`.
 * Username is a login convenience alias ONLY — never grants privileges.
 */

export const OWNER_EMAIL = 'ahmed.hamdan.eg@gmail.com';
export const OWNER_DEFAULT_USERNAME = 'ahmed.hamdan';
export const OWNER_TENANT_STORE_ID = 'owner_store';
export const OWNER_IDLE_LOCK_MS = 15 * 60 * 1000; // 15 minutes
export const OWNER_MAX_FAILED_ATTEMPTS = 5;
export const OWNER_LOCKOUT_MINUTES = 15;
export const OWNER_LAST_MODE_KEY = 'almakhzan_owner_last_mode_v1';
export const OWNER_USERNAME_ALIAS_KEY = 'almakhzan_owner_username_alias_v1';

export type OwnerWorkMode = 'chooser' | 'app' | 'console';

const OWNER_USERNAME_ALIAS_PATTERN = /^[a-zA-Z0-9._-]{3,32}$/;

export function isOwnerEmail(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === OWNER_EMAIL;
}

export function isVerifiedOwnerIdentity(
  email?: string | null,
  emailVerified?: boolean | null
): boolean {
  return Boolean(emailVerified === true && isOwnerEmail(email));
}

export function normalizeOwnerUsername(raw?: string | null): string {
  return (raw || '').trim().toLowerCase();
}

export function validateOwnerUsernameAlias(raw: string): {
  ok: boolean;
  normalized: string;
  error?: string;
} {
  const normalized = normalizeOwnerUsername(raw);
  if (!OWNER_USERNAME_ALIAS_PATTERN.test(normalized)) {
    return {
      ok: false,
      normalized,
      error:
        'اسم المستخدم يجب أن يكون بين 3 و32 حرفاً ويحتوي على حروف إنجليزية أو أرقام أو (. _ -) فقط.',
    };
  }
  return { ok: true, normalized };
}

export function readStoredOwnerUsername(): string {
  if (typeof window === 'undefined') return OWNER_DEFAULT_USERNAME;
  try {
    const val = normalizeOwnerUsername(window.localStorage.getItem(OWNER_USERNAME_ALIAS_KEY));
    if (val && OWNER_USERNAME_ALIAS_PATTERN.test(val)) return val;
    return OWNER_DEFAULT_USERNAME;
  } catch {
    return OWNER_DEFAULT_USERNAME;
  }
}

export function saveStoredOwnerUsername(username: string): string {
  const clean = normalizeOwnerUsername(username);
  if (!OWNER_USERNAME_ALIAS_PATTERN.test(clean)) return OWNER_DEFAULT_USERNAME;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(OWNER_USERNAME_ALIAS_KEY, clean);
    } catch {
      // ignore storage quota errors
    }
  }
  return clean;
}

/**
 * Checks whether a login/reset identifier matches the owner's email OR username alias.
 * Used ONLY to resolve the Firebase Auth email address and apply owner lockout policy —
 * NEVER used to grant owner permissions!
 */
export function isOwnerLoginAlias(
  rawIdentifier?: string | null,
  customOwnerUsername?: string | null
): boolean {
  const clean = normalizeOwnerUsername(rawIdentifier);
  if (!clean) return false;
  if (clean === OWNER_EMAIL) return true;
  if (clean === OWNER_DEFAULT_USERNAME) return true;
  const activeCustom = normalizeOwnerUsername(customOwnerUsername || readStoredOwnerUsername());
  return Boolean(activeCustom && clean === activeCustom);
}

export interface OwnerPasswordChecks {
  minLength: boolean;
  hasUpper: boolean;
  hasLower: boolean;
  hasDigit: boolean;
  hasSymbol: boolean;
  score: number; // 0..5
  ok: boolean;
  label: string;
  colorClass: string;
  barWidthClass: string;
}

export function evaluateOwnerPasswordChecks(password: string): OwnerPasswordChecks {
  const value = password || '';
  const minLength = value.length >= 8;
  const hasUpper = /[A-Z]/.test(value);
  const hasLower = /[a-z]/.test(value);
  const hasDigit = /\d/.test(value);
  const hasSymbol = /[^A-Za-z0-9]/.test(value);
  const score = [minLength, hasUpper, hasLower, hasDigit, hasSymbol].filter(Boolean).length;
  const ok = minLength && hasUpper && hasLower && hasDigit && hasSymbol;

  if (!value) {
    return {
      minLength,
      hasUpper,
      hasLower,
      hasDigit,
      hasSymbol,
      score: 0,
      ok: false,
      label: 'غير مدخلة',
      colorClass: 'text-slate-400',
      barWidthClass: 'w-0 bg-slate-300',
    };
  }
  if (score <= 2) {
    return {
      minLength,
      hasUpper,
      hasLower,
      hasDigit,
      hasSymbol,
      score,
      ok: false,
      label: 'ضعيفة',
      colorClass: 'text-rose-600',
      barWidthClass: 'w-1/4 bg-rose-500',
    };
  }
  if (score <= 4) {
    return {
      minLength,
      hasUpper,
      hasLower,
      hasDigit,
      hasSymbol,
      score,
      ok: false,
      label: 'متوسطة (أكمل جميع الشروط)',
      colorClass: 'text-amber-600',
      barWidthClass: 'w-3/4 bg-amber-500',
    };
  }
  return {
    minLength,
    hasUpper,
    hasLower,
    hasDigit,
    hasSymbol,
    score: 5,
    ok: true,
    label: 'قوية جداً',
    colorClass: 'text-emerald-600',
    barWidthClass: 'w-full bg-emerald-500',
  };
}

export function validateStrongOwnerPassword(
  newPassword: string,
  confirmPassword: string,
  forbiddenCurrentPassword?: string
): { ok: boolean; error?: string; checks: OwnerPasswordChecks } {
  const checks = evaluateOwnerPasswordChecks(newPassword);
  if (!checks.ok) {
    return {
      ok: false,
      error:
        'كلمة المرور يجب أن تحتوي على 8 أحرف على الأقل وتشمل حرفاً كبيراً وصغيراً ورقماً ورمزاً خاصاً.',
      checks,
    };
  }
  if (forbiddenCurrentPassword && newPassword === forbiddenCurrentPassword) {
    return {
      ok: false,
      error: 'لا يمكن إعادة استخدام كلمة المرور الحالية/المبدئية نفسها. اختر كلمة مرور مختلفة.',
      checks,
    };
  }
  if (newPassword !== confirmPassword) {
    return {
      ok: false,
      error: 'تأكيد كلمة المرور الجديدة غير مطابق.',
      checks,
    };
  }
  return { ok: true, checks };
}

export function readStoredOwnerLastMode(): Exclude<OwnerWorkMode, 'chooser'> | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(OWNER_LAST_MODE_KEY);
    if (val === 'app' || val === 'console') return val;
    return null;
  } catch {
    return null;
  }
}

export function saveStoredOwnerLastMode(mode: Exclude<OwnerWorkMode, 'chooser'>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(OWNER_LAST_MODE_KEY, mode);
  } catch {
    // ignore storage quota errors
  }
}
