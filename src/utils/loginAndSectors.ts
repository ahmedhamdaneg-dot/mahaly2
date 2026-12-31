export type BusinessSectorIconId =
  | 'building'
  | 'paint'
  | 'hammer'
  | 'cart'
  | 'pill'
  | 'shirt'
  | 'smartphone'
  | 'appliance'
  | 'car'
  | 'book'
  | 'sofa'
  | 'sparkles'
  | 'store'
  | 'utensils'
  | 'sprout'
  | 'gift';

export interface BusinessSectorItem {
  id: string;
  label: string;
  icon: BusinessSectorIconId;
  enabled?: boolean;
}

export type BusinessActivityId =
  | 'general'
  | 'building'
  | 'pharmacy'
  | 'clothing'
  | 'supermarket'
  | 'electronics'
  | 'automotive'
  | 'furniture'
  | 'stationery'
  | 'cosmetics'
  | 'restaurant';

export interface BusinessActivityPreset {
  id: BusinessActivityId;
  label: string;
  subtitle: string;
  terminologyNote: string;
  highlightedSectorIds: string[];
  recommendedFields: string[];
}

export interface FeatureHighlightItem {
  id: string;
  title: string;
  description: string;
}

export const UNIVERSAL_STORE_SUBTITLE = 'نظام إدارة متكامل لكل أنواع المحلات والمتاجر';
export const DEFAULT_LOGIN_CARD_TITLE = 'تسجيل الدخول الآمن';
export const DEFAULT_LOGIN_CARD_SUBTITLE = 'ادخل إلى نظام الإدارة والمحاسبة المتكامل';
export const DEFAULT_SECTORS_TITLE = 'يناسب كل الأنشطة التجارية';
export const DEFAULT_SECTORS_MORE_TEXT =
  'وغيرها من الأنشطة: الجملة والتجزئة، المطاعم والكافيهات، المستلزمات الزراعية، الهدايا والألعاب، المخابز، المعارض والتوكيلات';

export const LEGACY_CONSTRUCTION_SUBTITLES = [
  'لمستلزمات البناء والتشييد والعدد الصناعية',
  'المخزن الشامل لمستلزمات البناء',
];

export const DEFAULT_BUSINESS_SECTORS: BusinessSectorItem[] = [
  {
    id: 'building',
    label: 'مواد البناء والسباكة والكهرباء',
    icon: 'building',
    enabled: true,
  },
  {
    id: 'paint',
    label: 'الدهانات والديكور',
    icon: 'paint',
    enabled: true,
  },
  {
    id: 'carpentry_hardware',
    label: 'النجارة والحدادة والعدد',
    icon: 'hammer',
    enabled: true,
  },
  {
    id: 'supermarket',
    label: 'السوبر ماركت والبقالة',
    icon: 'cart',
    enabled: true,
  },
  {
    id: 'pharmacy',
    label: 'الصيدليات والمستلزمات الطبية',
    icon: 'pill',
    enabled: true,
  },
  {
    id: 'clothing',
    label: 'الملابس والأحذية',
    icon: 'shirt',
    enabled: true,
  },
  {
    id: 'electronics',
    label: 'الإلكترونيات والموبايلات',
    icon: 'smartphone',
    enabled: true,
  },
  {
    id: 'appliances',
    label: 'الأجهزة الكهربائية والمنزلية',
    icon: 'appliance',
    enabled: true,
  },
  {
    id: 'automotive',
    label: 'قطع غيار السيارات والإكسسوارات',
    icon: 'car',
    enabled: true,
  },
  {
    id: 'stationery',
    label: 'الأدوات المكتبية والمطبوعات',
    icon: 'book',
    enabled: true,
  },
  {
    id: 'furniture',
    label: 'الأثاث والمفروشات',
    icon: 'sofa',
    enabled: true,
  },
  {
    id: 'cosmetics',
    label: 'مستحضرات التجميل والعطور',
    icon: 'sparkles',
    enabled: true,
  },
];

export const BUSINESS_SECTOR_ICON_OPTIONS: {
  id: BusinessSectorIconId;
  label: string;
}[] = [
  { id: 'building', label: 'مباني ومواد بناء' },
  { id: 'paint', label: 'دهانات وديكور' },
  { id: 'hammer', label: 'عدد ونجارة وحدادة' },
  { id: 'cart', label: 'سوبر ماركت وبقالة' },
  { id: 'pill', label: 'صيدلية وطبي' },
  { id: 'shirt', label: 'ملابس وأحذية' },
  { id: 'smartphone', label: 'إلكترونيات وموبايلات' },
  { id: 'appliance', label: 'أجهزة كهربائية' },
  { id: 'car', label: 'سيارات وقطع غيار' },
  { id: 'book', label: 'مكتبية ومطبوعات' },
  { id: 'sofa', label: 'أثاث ومفروشات' },
  { id: 'sparkles', label: 'تجميل وعطور' },
  { id: 'store', label: 'متجر عام' },
  { id: 'utensils', label: 'مطاعم وكافيهات' },
  { id: 'sprout', label: 'زراعية' },
  { id: 'gift', label: 'هدايا وألعاب' },
];

export const DEFAULT_FEATURE_HIGHLIGHTS: FeatureHighlightItem[] = [
  {
    id: 'inventory',
    title: 'مخزون دقيق',
    description: 'مخزون دقيق بوحدات متعددة وتواريخ صلاحية',
  },
  {
    id: 'accounting',
    title: 'حسابات مترابطة',
    description: 'حسابات مترابطة: قيود مزدوجة وضرائب وتقارير',
  },
  {
    id: 'partners',
    title: 'شركاء وأرباح',
    description: 'شركاء وأرباح: سعر السهم وتوزيع الأرباح',
  },
];

export const BUSINESS_ACTIVITY_PRESETS: BusinessActivityPreset[] = [
  {
    id: 'general',
    label: 'عام / متعدد الأنشطة',
    subtitle: UNIVERSAL_STORE_SUBTITLE,
    terminologyNote: 'مصطلحات تجارية عامة تناسب جميع المحلات والمتاجر.',
    highlightedSectorIds: DEFAULT_BUSINESS_SECTORS.map((s) => s.id),
    recommendedFields: ['وحدات متعددة', 'باركود', 'موردون وعملاء'],
  },
  {
    id: 'building',
    label: 'مواد بناء وسباكة وكهرباء',
    subtitle: 'نظام إدارة متكامل لمواد البناء والسباكة والكهرباء والعدد',
    terminologyNote: 'تركيز على الوحدات المتعددة (كرتونة/قطعة/متر) والآجل للمقاولين.',
    highlightedSectorIds: ['building', 'paint', 'carpentry_hardware'],
    recommendedFields: ['وحدات قياس متعددة', 'مشاريع ومقاولين', 'مرتجعات'],
  },
  {
    id: 'pharmacy',
    label: 'صيدليات ومستلزمات طبية',
    subtitle: 'نظام إدارة متكامل للصيدليات والمستلزمات الطبية',
    terminologyNote: 'تكييف المصطلحات لتواريخ الصلاحية ورقم التشغيلة (Batch).',
    highlightedSectorIds: ['pharmacy', 'cosmetics'],
    recommendedFields: ['تاريخ الصلاحية', 'رقم التشغيلة', 'تنبيهات النواقص'],
  },
  {
    id: 'clothing',
    label: 'ملابس وأحذية',
    subtitle: 'نظام إدارة متكامل لمحلات الملابس والأحذية',
    terminologyNote: 'تكييف المصطلحات للمقاسات والألوان والمواسم.',
    highlightedSectorIds: ['clothing', 'cosmetics'],
    recommendedFields: ['المقاسات', 'الألوان', 'باركود الصنف'],
  },
  {
    id: 'supermarket',
    label: 'سوبر ماركت وبقالة',
    subtitle: 'نظام إدارة متكامل للسوبر ماركت والبقالة',
    terminologyNote: 'تركيز على سرعة نقطة البيع، الباركود، وتواريخ الصلاحية.',
    highlightedSectorIds: ['supermarket', 'cosmetics'],
    recommendedFields: ['نقطة بيع سريعة', 'تاريخ الصلاحية', 'جرد يومي'],
  },
  {
    id: 'electronics',
    label: 'إلكترونيات وموبايلات',
    subtitle: 'نظام إدارة متكامل لمحلات الإلكترونيات والموبايلات',
    terminologyNote: 'تركيز على الضمانات والأرقام التسلسلية والأقساط.',
    highlightedSectorIds: ['electronics', 'appliances'],
    recommendedFields: ['فترة الضمان', 'الأقساط', 'رقم الجهاز (Serial)'],
  },
  {
    id: 'automotive',
    label: 'قطع غيار سيارات وإكسسوارات',
    subtitle: 'نظام إدارة متكامل لقطع غيار السيارات والإكسسوارات',
    terminologyNote: 'تركيز على كود القطعة والموديل والموردين.',
    highlightedSectorIds: ['automotive', 'carpentry_hardware'],
    recommendedFields: ['كود القطعة', 'الماركة/الموديل', 'طلبات الجملة'],
  },
  {
    id: 'furniture',
    label: 'أثاث ومفروشات',
    subtitle: 'نظام إدارة متكامل لمعارض الأثاث والمفروشات',
    terminologyNote: 'تركيز على الطلبات الخاصة والأقساط والتسليم.',
    highlightedSectorIds: ['furniture', 'appliances'],
    recommendedFields: ['عروض الأسعار', 'الأقساط والشيكات', 'التوصيل والتركيب'],
  },
  {
    id: 'stationery',
    label: 'أدوات مكتبية ومطبوعات',
    subtitle: 'نظام إدارة متكامل للمكتبات والمطبوعات',
    terminologyNote: 'تركيز على التجزئة والجملة وتنوع الوحدات.',
    highlightedSectorIds: ['stationery', 'electronics'],
    recommendedFields: ['باكيت/قطعة', 'خصومات الجملة', 'فواتير سريعة'],
  },
  {
    id: 'cosmetics',
    label: 'مستحضرات تجميل وعطور',
    subtitle: 'نظام إدارة متكامل لمستحضرات التجميل والعطور',
    terminologyNote: 'تركيز على تواريخ الصلاحية والعروض والتصنيفات.',
    highlightedSectorIds: ['cosmetics', 'pharmacy'],
    recommendedFields: ['تاريخ الصلاحية', 'العروض والخصومات', 'تصنيف الماركة'],
  },
  {
    id: 'restaurant',
    label: 'مطاعم وكافيهات ومخابز',
    subtitle: 'نظام إدارة متكامل للمطاعم والكافيهات والمخابز',
    terminologyNote: 'تركيز على المبيعات اليومية والمصروفات وتكلفة الخامات.',
    highlightedSectorIds: ['supermarket'],
    recommendedFields: ['ورديات الكاشير', 'الخامات والمصروفات', 'تقارير يومية'],
  },
];

export function getBusinessActivityPreset(
  activityId?: BusinessActivityId | string
): BusinessActivityPreset {
  const found = BUSINESS_ACTIVITY_PRESETS.find((p) => p.id === activityId);
  return found || BUSINESS_ACTIVITY_PRESETS[0];
}

export function migrateLegacyStoreSubtitle(rawSubtitle?: string): string {
  const trimmed = (rawSubtitle || '').trim();
  if (!trimmed || LEGACY_CONSTRUCTION_SUBTITLES.includes(trimmed)) {
    return UNIVERSAL_STORE_SUBTITLE;
  }
  return trimmed;
}

export function orderSectorsForActivity(
  sectors: BusinessSectorItem[],
  activityId?: BusinessActivityId
): BusinessSectorItem[] {
  if (!activityId || activityId === 'general') {
    return sectors;
  }
  const preset = getBusinessActivityPreset(activityId);
  const priority = new Set(preset.highlightedSectorIds);
  const top: BusinessSectorItem[] = [];
  const rest: BusinessSectorItem[] = [];
  for (const sector of sectors) {
    if (priority.has(sector.id)) {
      top.push(sector);
    } else {
      rest.push(sector);
    }
  }
  return [...top, ...rest];
}

export function normalizeBusinessSectors(
  raw?: unknown
): BusinessSectorItem[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_BUSINESS_SECTORS.map((s) => ({ ...s }));
  }
  const validIcons = new Set<string>(BUSINESS_SECTOR_ICON_OPTIONS.map((i) => i.id));
  const out: BusinessSectorItem[] = [];
  const seenIds = new Set<string>();
  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<BusinessSectorItem>;
    const label = String(obj.label || '').trim().slice(0, 80);
    if (!label) continue;
    let id = String(obj.id || `sector_${i + 1}`)
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 48);
    if (!id) id = `sector_${i + 1}`;
    while (seenIds.has(id)) {
      id = `${id}_${out.length + 1}`.slice(0, 48);
    }
    seenIds.add(id);
    const icon = validIcons.has(String(obj.icon || ''))
      ? (obj.icon as BusinessSectorIconId)
      : 'store';
    out.push({
      id,
      label,
      icon,
      enabled: obj.enabled !== false,
    });
  }
  return out.length > 0 ? out : DEFAULT_BUSINESS_SECTORS.map((s) => ({ ...s }));
}

// ==================== Login Security & Known Device ====================

export const UNIFORM_LOGIN_ERROR = 'بيانات الدخول غير صحيحة';
export const DEFAULT_MAX_LOGIN_ATTEMPTS = 5;
export const DEFAULT_LOCKOUT_MINUTES = 5;

export const KNOWN_LOGIN_USER_STORAGE_KEY = 'almakhzan_known_login_user_v1';
export const KNOWN_LOGIN_PROFILES_LIST_KEY = 'almakhzan_known_login_profiles_v1';
export const LOGIN_LOCKOUT_STORAGE_KEY = 'almakhzan_user_login_lockout_v1';
const MAX_KNOWN_DEVICE_PROFILES = 10;

export interface KnownDeviceProfile {
  username: string;
  displayName: string;
  email: string;
  uid?: string;
  photoUrl?: string;
  deviceId: string;
  savedAt: string;
}

export interface LoginLockoutState {
  failedAttempts: number;
  lockedUntilMs: number | null;
}

export function normalizeUsername(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '');
}

/**
 * Normalizes Arabic or English person full names for forgiving return-visit login matching:
 * - trims and collapses whitespace
 * - strips Arabic diacritics (tashkeel) and tatweel
 * - normalizes Arabic alef variants (أ/إ/آ → ا), alef maqsura (ى → ي), and ta marbuta (ة → ه)
 * - lowercases English characters
 */
export function normalizePersonName(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function isLikelyEmailPrefixDisplayName(displayName: string, email: string): boolean {
  const cleanName = String(displayName || '').trim();
  if (!cleanName) return true;
  const localPart = String(email || '').trim().toLowerCase().split('@')[0] || '';
  if (!localPart) return false;
  return cleanName.toLowerCase() === localPart;
}

export function validateUsernameFormat(raw: string): {
  ok: boolean;
  normalized: string;
  error?: string;
} {
  const normalized = normalizeUsername(raw);
  if (!normalized) {
    return { ok: true, normalized: '' };
  }
  if (normalized.length < 3 || normalized.length > 32) {
    return {
      ok: false,
      normalized,
      error: 'اسم المستخدم يجب أن يكون بين 3 و32 حرفاً.',
    };
  }
  if (!/^[a-z0-9._-]+$/.test(normalized)) {
    return {
      ok: false,
      normalized,
      error: 'استخدم أحرفاً إنجليزية وأرقاماً أو (. _ -) فقط في اسم المستخدم.',
    };
  }
  return { ok: true, normalized };
}

export function isUsernameUniqueInTenant(
  rawUsername: string,
  users: { uid: string; email: string; username?: string }[],
  invites: { inviteId: string; email: string; username?: string }[],
  excludeUid?: string,
  excludeEmail?: string
): boolean {
  const target = normalizeUsername(rawUsername);
  if (!target) return true;
  const cleanExcludeEmail = (excludeEmail || '').trim().toLowerCase();

  for (const u of users) {
    if (excludeUid && u.uid === excludeUid) continue;
    if (cleanExcludeEmail && u.email.trim().toLowerCase() === cleanExcludeEmail) {
      continue;
    }
    if (u.username && normalizeUsername(u.username) === target) {
      return false;
    }
  }
  for (const inv of invites) {
    if (cleanExcludeEmail && inv.email.trim().toLowerCase() === cleanExcludeEmail) {
      continue;
    }
    if (inv.username && normalizeUsername(inv.username) === target) {
      return false;
    }
  }
  return true;
}

export function deriveGreetingFirstName(
  displayName?: string,
  username?: string,
  email?: string
): string {
  const name = (displayName || '').trim();
  if (name) {
    return name.split(/\s+/)[0];
  }
  const user = (username || '').trim();
  if (user) {
    return user.split(/[._-]/)[0] || user;
  }
  const mail = (email || '').trim();
  if (mail.includes('@')) {
    return mail.split('@')[0];
  }
  return 'بك';
}

export function deriveUsernameFromEmail(email: string): string {
  const localPart = String(email || '')
    .trim()
    .toLowerCase()
    .split('@')[0] || '';
  const cleaned = localPart.replace(/[^a-z0-9._-]/g, '').slice(0, 32);
  if (cleaned.length >= 3) return cleaned;
  return cleaned.padEnd(3, '0') || 'user';
}

export function resolveEmailFromUsername(
  rawUsername: string,
  knownProfile: KnownDeviceProfile | null,
  users: { email: string; username?: string; fullName?: string }[] = [],
  invites: { email: string; username?: string; fullName?: string }[] = [],
  knownProfiles: KnownDeviceProfile[] = []
): string | null {
  const normalized = normalizeUsername(rawUsername);
  const normalizedName = normalizePersonName(rawUsername);
  if (!normalized && !normalizedName) return null;

  // If the user typed a valid email directly, allow it seamlessly
  if (normalized.includes('@')) {
    return normalized;
  }

  const candidateProfiles: KnownDeviceProfile[] = [];
  const seenEmails = new Set<string>();
  const addProfile = (p: KnownDeviceProfile | null | undefined) => {
    if (!p?.email) return;
    const key = p.email.trim().toLowerCase();
    if (!key || seenEmails.has(key)) return;
    seenEmails.add(key);
    candidateProfiles.push(p);
  };
  addProfile(knownProfile);
  for (const p of knownProfiles) {
    addProfile(p);
  }

  for (const profile of candidateProfiles) {
    const knownNorm = normalizeUsername(profile.username);
    const knownEmailPrefix = normalizeUsername(
      profile.email.split('@')[0] || ''
    );
    const knownDisplayNorm = normalizePersonName(profile.displayName);
    if (
      (normalized && (knownNorm === normalized || knownEmailPrefix === normalized)) ||
      (normalizedName && knownDisplayNorm && knownDisplayNorm === normalizedName)
    ) {
      return profile.email.trim().toLowerCase();
    }
  }

  for (const u of users) {
    const uUserNorm = u.username ? normalizeUsername(u.username) : '';
    const uNameNorm = u.fullName ? normalizePersonName(u.fullName) : '';
    if (
      (normalized && uUserNorm && uUserNorm === normalized) ||
      (normalizedName && uNameNorm && uNameNorm === normalizedName)
    ) {
      return u.email.trim().toLowerCase();
    }
  }

  for (const inv of invites) {
    const invUserNorm = inv.username ? normalizeUsername(inv.username) : '';
    const invNameNorm = inv.fullName ? normalizePersonName(inv.fullName) : '';
    if (
      (normalized && invUserNorm && invUserNorm === normalized) ||
      (normalizedName && invNameNorm && invNameNorm === normalizedName)
    ) {
      return inv.email.trim().toLowerCase();
    }
  }

  return null;
}

export function recordLoginFailure(
  state: LoginLockoutState,
  nowMs = Date.now(),
  maxAttempts = DEFAULT_MAX_LOGIN_ATTEMPTS,
  lockoutMinutes = DEFAULT_LOCKOUT_MINUTES
): LoginLockoutState {
  if (state.lockedUntilMs && nowMs < state.lockedUntilMs) {
    return state;
  }
  const baseFailures =
    state.lockedUntilMs && nowMs >= state.lockedUntilMs ? 0 : state.failedAttempts;
  const nextFailures = baseFailures + 1;
  if (nextFailures >= maxAttempts) {
    if (lockoutMinutes <= 0) {
      return {
        failedAttempts: nextFailures,
        lockedUntilMs: null,
      };
    }
    return {
      failedAttempts: nextFailures,
      lockedUntilMs: nowMs + Math.max(1, lockoutMinutes) * 60 * 1000,
    };
  }
  return {
    failedAttempts: nextFailures,
    lockedUntilMs: null,
  };
}

export function getLockoutRemainingSeconds(
  state: LoginLockoutState,
  nowMs = Date.now()
): number {
  if (!state.lockedUntilMs || nowMs >= state.lockedUntilMs) {
    return 0;
  }
  return Math.ceil((state.lockedUntilMs - nowMs) / 1000);
}

export function formatCountdownMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function sanitizeKnownDeviceProfile(
  input: Partial<KnownDeviceProfile> & { password?: unknown }
): KnownDeviceProfile | null {
  const email = String(input.email || '').trim().toLowerCase();
  if (!email || !email.includes('@')) return null;
  const rawUsername = normalizeUsername(input.username || '');
  const username =
    rawUsername && /^[a-z0-9._-]+$/.test(rawUsername)
      ? rawUsername
      : deriveUsernameFromEmail(email);
  const displayName =
    String(input.displayName || '').trim() || deriveGreetingFirstName('', username, email);
  const deviceId = String(input.deviceId || 'local-device').trim();
  const savedAt = String(input.savedAt || new Date().toISOString());

  // Explicitly construct allowlisted fields — NEVER persist any password field
  return {
    username,
    displayName,
    email,
    uid: input.uid ? String(input.uid) : undefined,
    photoUrl: input.photoUrl ? String(input.photoUrl) : undefined,
    deviceId,
    savedAt,
  };
}

export function loadKnownDeviceProfile(): KnownDeviceProfile | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(KNOWN_LOGIN_USER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<KnownDeviceProfile>;
    return sanitizeKnownDeviceProfile(parsed);
  } catch {
    return null;
  }
}

export function loadKnownDeviceProfiles(): KnownDeviceProfile[] {
  if (typeof localStorage === 'undefined') return [];
  const results: KnownDeviceProfile[] = [];
  const seen = new Set<string>();
  const add = (candidate: Partial<KnownDeviceProfile> | null | undefined) => {
    if (!candidate) return;
    const clean = sanitizeKnownDeviceProfile(candidate);
    if (!clean || seen.has(clean.email)) return;
    seen.add(clean.email);
    results.push(clean);
  };

  add(loadKnownDeviceProfile());
  try {
    const rawList = localStorage.getItem(KNOWN_LOGIN_PROFILES_LIST_KEY);
    if (rawList) {
      const parsed = JSON.parse(rawList);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          add(item as Partial<KnownDeviceProfile>);
        }
      }
    }
  } catch {
    // ignore malformed cache
  }
  return results.slice(0, MAX_KNOWN_DEVICE_PROFILES);
}

export function saveKnownDeviceProfile(
  input: Partial<KnownDeviceProfile>
): KnownDeviceProfile | null {
  const incomingEmail = String(input.email || '').trim().toLowerCase();
  if (!incomingEmail || !incomingEmail.includes('@')) return null;

  const existingProfiles = loadKnownDeviceProfiles();
  const existing = existingProfiles.find((p) => p.email === incomingEmail);

  const incomingDisplay = String(input.displayName || '').trim();
  const mergedDisplayName =
    incomingDisplay && !isLikelyEmailPrefixDisplayName(incomingDisplay, incomingEmail)
      ? incomingDisplay
      : existing?.displayName &&
          !isLikelyEmailPrefixDisplayName(existing.displayName, incomingEmail)
        ? existing.displayName
        : incomingDisplay || existing?.displayName;

  const incomingUsernameNorm = normalizeUsername(input.username || '');
  const mergedUsername =
    incomingUsernameNorm && /^[a-z0-9._-]+$/.test(incomingUsernameNorm)
      ? incomingUsernameNorm
      : existing?.username;

  const clean = sanitizeKnownDeviceProfile({
    ...existing,
    ...input,
    email: incomingEmail,
    displayName: mergedDisplayName,
    username: mergedUsername,
    uid: input.uid || existing?.uid,
    photoUrl: input.photoUrl || existing?.photoUrl,
    deviceId: input.deviceId || existing?.deviceId || 'local-device',
    savedAt: input.savedAt || new Date().toISOString(),
  });
  if (!clean) return null;

  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(KNOWN_LOGIN_USER_STORAGE_KEY, JSON.stringify(clean));
      const nextList = [
        clean,
        ...existingProfiles.filter((p) => p.email !== clean.email),
      ].slice(0, MAX_KNOWN_DEVICE_PROFILES);
      localStorage.setItem(KNOWN_LOGIN_PROFILES_LIST_KEY, JSON.stringify(nextList));
    } catch {
      // ignore quota errors
    }
  }
  return clean;
}

export function clearKnownDeviceProfile(email?: string): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail) {
      localStorage.removeItem(KNOWN_LOGIN_USER_STORAGE_KEY);
      localStorage.removeItem(KNOWN_LOGIN_PROFILES_LIST_KEY);
      return;
    }
    const remaining = loadKnownDeviceProfiles().filter((p) => p.email !== cleanEmail);
    if (remaining.length === 0) {
      localStorage.removeItem(KNOWN_LOGIN_USER_STORAGE_KEY);
      localStorage.removeItem(KNOWN_LOGIN_PROFILES_LIST_KEY);
      return;
    }
    localStorage.setItem(KNOWN_LOGIN_PROFILES_LIST_KEY, JSON.stringify(remaining));
    const current = loadKnownDeviceProfile();
    if (!current || current.email === cleanEmail) {
      localStorage.setItem(KNOWN_LOGIN_USER_STORAGE_KEY, JSON.stringify(remaining[0]));
    }
  } catch {
    // ignore
  }
}

export function loadLoginLockoutState(): LoginLockoutState {
  if (typeof localStorage === 'undefined') {
    return { failedAttempts: 0, lockedUntilMs: null };
  }
  try {
    const raw = localStorage.getItem(LOGIN_LOCKOUT_STORAGE_KEY);
    if (!raw) return { failedAttempts: 0, lockedUntilMs: null };
    const parsed = JSON.parse(raw) as Partial<LoginLockoutState>;
    const failedAttempts =
      typeof parsed.failedAttempts === 'number' && Number.isFinite(parsed.failedAttempts)
        ? Math.max(0, Math.floor(parsed.failedAttempts))
        : 0;
    const lockedUntilMs =
      typeof parsed.lockedUntilMs === 'number' && Number.isFinite(parsed.lockedUntilMs)
        ? parsed.lockedUntilMs
        : null;
    if (lockedUntilMs && Date.now() >= lockedUntilMs) {
      return { failedAttempts: 0, lockedUntilMs: null };
    }
    return { failedAttempts, lockedUntilMs };
  } catch {
    return { failedAttempts: 0, lockedUntilMs: null };
  }
}

export function saveLoginLockoutState(state: LoginLockoutState): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(LOGIN_LOCKOUT_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export function clearLoginLockoutState(): LoginLockoutState {
  const empty: LoginLockoutState = { failedAttempts: 0, lockedUntilMs: null };
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.removeItem(LOGIN_LOCKOUT_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  return empty;
}
