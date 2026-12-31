import React, { useMemo, useState } from 'react';
import {
  Activity,
  Check,
  Clock,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Laptop,
  LogOut,
  MessageCircle,
  RefreshCw,
  Shield,
  Smartphone,
  UserPlus,
  X,
} from 'lucide-react';
import {
  AuditLogEntry,
  Branch,
  CloudUser,
  CustomRoleDefinition,
  Invoice,
  SalesReturn,
  TenantSessionRecord,
  TreasuryTransaction,
  UserRole,
  Warehouse,
  WorkHoursConfig,
} from '../types/store';
import {
  buildEmployeeWhatsAppMessage,
  canAssignRole,
  evaluatePasswordStrength,
  formatUserIdentityLabel,
  generateStrongPassword,
  WEEKDAYS_AR,
} from '../utils/employeeSecurity';
import { formatCurrency, formatDateTimeArabic, formatNumber } from '../utils/formatters';
import { normalizeUsername, validateUsernameFormat } from '../utils/loginAndSectors';

const ROLE_AR: Record<UserRole, string> = {
  admin: 'مدير',
  accountant: 'محاسب',
  cashier: 'كاشير',
  warehouse: 'أمين مخزن',
};

// ==================== Create Employee Modal ====================

interface CreateEmployeeModalProps {
  open: boolean;
  actorRole: UserRole;
  branches: Branch[];
  warehouses: Warehouse[];
  customRoles: CustomRoleDefinition[];
  currentDeviceId?: string;
  onClose: () => void;
  onSubmit: (payload: {
    fullName: string;
    username: string;
    password: string;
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
  }) => Promise<{ ok: boolean; error?: string }>;
}

export const CreateEmployeeModal: React.FC<CreateEmployeeModalProps> = ({
  open,
  actorRole,
  branches,
  warehouses,
  customRoles,
  currentDeviceId,
  onClose,
  onSubmit,
}) => {
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState(() => generateStrongPassword(12));
  const [showPwd, setShowPwd] = useState(true);
  const [role, setRole] = useState<UserRole>('cashier');
  const [customRoleId, setCustomRoleId] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [active, setActive] = useState(true);
  const [selectedBranchIds, setSelectedBranchIds] = useState<string[]>([]);
  const [selectedWarehouseIds, setSelectedWarehouseIds] = useState<string[]>([]);
  const [bindCurrentDevice, setBindCurrentDevice] = useState(false);
  const [rememberMeDisabled, setRememberMeDisabled] = useState(false);
  const [workHoursEnabled, setWorkHoursEnabled] = useState(false);
  const [shiftStart, setShiftStart] = useState('08:00');
  const [shiftEnd, setShiftEnd] = useState('22:00');
  const [shiftDays, setShiftDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const strength = useMemo(() => evaluatePasswordStrength(password, 8), [password]);

  if (!open) return null;

  const availableRoles: UserRole[] = (['cashier', 'warehouse', 'accountant', 'admin'] as UserRole[]).filter(
    (r) => canAssignRole(actorRole, r)
  );

  const toggleShiftDay = (day: number) => {
    setShiftDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const toggleBranch = (id: string) => {
    setSelectedBranchIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleWarehouse = (id: string) => {
    setSelectedWarehouseIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanName = fullName.trim();
    if (!cleanName) {
      setError('يرجى إدخال الاسم الكامل للموظف.');
      return;
    }
    const uCheck = validateUsernameFormat(username);
    if (!uCheck.ok || !uCheck.normalized) {
      setError(uCheck.error || 'اسم المستخدم مطلوب (أحرف إنجليزية وأرقام فقط).');
      return;
    }
    if (!strength.ok) {
      setError('كلمة المرور يجب أن تكون 8 أحرف على الأقل.');
      return;
    }
    if (!canAssignRole(actorRole, role)) {
      setError('لا يمكنك إنشاء حساب بصلاحية أعلى من صلاحيتك.');
      return;
    }

    setBusy(true);
    try {
      const res = await onSubmit({
        fullName: cleanName,
        username: uCheck.normalized,
        password,
        email: email.trim() || undefined,
        role,
        customRoleId: customRoleId || undefined,
        phone: phone.trim() || undefined,
        active,
        allowedBranchIds: selectedBranchIds.length ? selectedBranchIds : undefined,
        allowedWarehouseIds: selectedWarehouseIds.length ? selectedWarehouseIds : undefined,
        allowedDeviceIds:
          bindCurrentDevice && currentDeviceId ? [currentDeviceId] : undefined,
        allowedWorkHours: workHoursEnabled
          ? {
              enabled: true,
              startTime: shiftStart,
              endTime: shiftEnd,
              days: shiftDays.length ? shiftDays : [0, 1, 2, 3, 4, 5, 6],
            }
          : undefined,
        rememberMeDisabled,
      });
      if (!res.ok) {
        setError(res.error || 'تعذر إنشاء الحساب.');
        return;
      }
      setFullName('');
      setUsername('');
      setPassword(generateStrongPassword(12));
      setPhone('');
      setEmail('');
      setCustomRoleId('');
      setSelectedBranchIds([]);
      setSelectedWarehouseIds([]);
      setBindCurrentDevice(false);
      setWorkHoursEnabled(false);
      setRememberMeDisabled(false);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-blue-100 dark:border-slate-700 shadow-2xl w-full max-w-lg overflow-hidden">
        <div className="px-5 py-3.5 bg-[#F4F8FF] dark:bg-slate-800 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white inline-flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-blue-600" />
            <span>إضافة مستخدم / موظف جديد</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-3.5 text-xs max-h-[82vh] overflow-y-auto">
          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-700 px-3 py-2 font-bold">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                الاسم الكامل *
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="مثال: محمد أحمد"
                data-testid="create-emp-fullname"
                className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-800 rounded-lg focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                اسم المستخدم (فريد بالمحل) *
              </label>
              <input
                type="text"
                required
                dir="ltr"
                value={username}
                onChange={(e) => setUsername(normalizeUsername(e.target.value))}
                placeholder="cashier1"
                data-testid="create-emp-username"
                className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-800 rounded-lg font-mono text-left focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
              البريد الإلكتروني (اختياري)
            </label>
            <input
              type="email"
              dir="ltr"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              data-testid="create-emp-email"
              className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-800 rounded-lg font-mono text-left focus:outline-none focus:border-blue-500"
            />
            <p className="text-[10px] text-slate-500 mt-1">
              اتركه فارغاً للدخول باسم المستخدم. مع البريد يجب على الموظف تأكيده من رسالة التحقق قبل أول دخول، ثم يدخل بالبريد.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                رقم الهاتف (اختياري)
              </label>
              <input
                type="tel"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="01000000000"
                className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-800 rounded-lg font-mono text-left focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                الدور الوظيفي *
              </label>
              <select
                value={customRoleId ? `custom:${customRoleId}` : role}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val.startsWith('custom:')) {
                    const id = val.slice(7);
                    const found = customRoles.find((r) => r.id === id);
                    setCustomRoleId(id);
                    if (found) setRole(found.baseRole);
                  } else {
                    setCustomRoleId('');
                    setRole(val as UserRole);
                  }
                }}
                data-testid="create-emp-role"
                className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-800 rounded-lg focus:outline-none focus:border-blue-500"
              >
                {availableRoles.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_AR[r]}
                  </option>
                ))}
                {customRoles
                  .filter((cr) => canAssignRole(actorRole, cr.baseRole))
                  .map((cr) => (
                    <option key={cr.id} value={`custom:${cr.id}`}>
                      {cr.name} (دور مخصص)
                    </option>
                  ))}
              </select>
            </div>
          </div>

          {/* Password + Generator + Strength Meter */}
          <div className="rounded-xl border border-blue-100 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/50 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="font-bold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-blue-600" />
                <span>كلمة المرور المؤقتة (تُعرض مرة واحدة فقط)</span>
              </label>
              <button
                type="button"
                onClick={() => {
                  setPassword(generateStrongPassword(12));
                  setShowPwd(true);
                }}
                data-testid="generate-emp-password"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-bold cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>توليد كلمة قوية</span>
              </button>
            </div>

            <div className="relative">
              <input
                type={showPwd ? 'text' : 'password'}
                dir="ltr"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                data-testid="create-emp-password"
                className="w-full pl-9 pr-3 py-2 border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 rounded-lg font-mono text-left focus:outline-none focus:border-blue-500"
              />
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            <div className="space-y-1">
              <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                <div className={`h-full transition-all duration-300 ${strength.barWidthClass}`} />
              </div>
              <div className="flex items-center justify-between text-[10px]">
                <span className={`font-bold ${strength.colorClass}`}>القوة: {strength.label}</span>
                <span className="text-slate-500">سيُجبر الموظف على تغييرها عند أول دخول</span>
              </div>
            </div>
          </div>

          {/* Allowed Branches */}
          {branches.length > 0 && (
            <div className="space-y-1.5">
              <div className="font-bold text-slate-700 dark:text-slate-200">
                الفروع المسموح بها (اتركها فارغة لكل الفروع)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {branches.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => toggleBranch(b.id)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                      selectedBranchIds.includes(b.id)
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {b.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Allowed Warehouses */}
          {warehouses.length > 0 && (
            <div className="space-y-1.5">
              <div className="font-bold text-slate-700 dark:text-slate-200">
                المخازن المسموح بها (اتركها فارغة لكل المخازن)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {warehouses.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => toggleWarehouse(w.id)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                      selectedWarehouseIds.includes(w.id)
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {w.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Security Options: Active, Remember Me, Device Binding, Shift Hours */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-2.5">
            <label className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-100 cursor-pointer">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="w-4 h-4 rounded text-emerald-600"
              />
              <span>الحساب نشط ويسمح بتسجيل الدخول</span>
            </label>

            <label className="flex items-center gap-2 font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={rememberMeDisabled}
                onChange={(e) => setRememberMeDisabled(e.target.checked)}
                className="w-4 h-4 rounded text-amber-600"
              />
              <span>تعطيل خيار "تذكرني" لهذا الموظف (موصى به للأجهزة المشتركة)</span>
            </label>

            {currentDeviceId && (
              <label className="flex items-center gap-2 font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bindCurrentDevice}
                  onChange={(e) => setBindCurrentDevice(e.target.checked)}
                  className="w-4 h-4 rounded text-blue-600"
                />
                <span>ربط الموظف بهذا الجهاز فقط (يمكن تعديله لاحقاً)</span>
              </label>
            )}

            <div className="pt-1 border-t border-slate-100 dark:border-slate-700 space-y-2">
              <label className="flex items-center gap-2 font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={workHoursEnabled}
                  onChange={(e) => setWorkHoursEnabled(e.target.checked)}
                  className="w-4 h-4 rounded text-indigo-600"
                />
                <span>تحديد أوقات عمل مسموحة للدخول</span>
              </label>

              {workHoursEnabled && (
                <div className="space-y-2 pr-6">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-[10px] text-slate-500 block mb-0.5">من الساعة</span>
                      <input
                        type="time"
                        value={shiftStart}
                        onChange={(e) => setShiftStart(e.target.value)}
                        className="w-full px-2 py-1.5 border border-slate-200 dark:border-slate-600 rounded-lg text-xs"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block mb-0.5">إلى الساعة</span>
                      <input
                        type="time"
                        value={shiftEnd}
                        onChange={(e) => setShiftEnd(e.target.value)}
                        className="w-full px-2 py-1.5 border border-slate-200 dark:border-slate-600 rounded-lg text-xs"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {WEEKDAYS_AR.map((wd) => (
                      <button
                        key={wd.day}
                        type="button"
                        onClick={() => toggleShiftDay(wd.day)}
                        className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                          shiftDays.includes(wd.day)
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {wd.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={busy}
              data-testid="submit-create-emp-btn"
              className="px-5 py-2 font-extrabold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg cursor-pointer"
            >
              {busy ? 'جاري الإنشاء...' : 'إنشاء الحساب وإصدار البيانات'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ==================== One-Time Credentials Copy Modal ====================

interface CredentialsCopyModalProps {
  data: {
    storeName: string;
    shopCode: string;
    fullName: string;
    username: string;
    tempPassword: string;
    isPasswordReset?: boolean;
  } | null;
  onClose: () => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const CredentialsCopyModal: React.FC<CredentialsCopyModalProps> = ({
  data,
  onClose,
  onNotify,
}) => {
  const [copied, setCopied] = useState(false);
  if (!data) return null;

  const appUrl =
    typeof window !== 'undefined' ? window.location.origin + window.location.pathname : '';
  const message = buildEmployeeWhatsAppMessage({
    storeName: data.storeName,
    appUrl,
    shopCode: data.shopCode,
    fullName: data.fullName,
    username: data.username,
    tempPassword: data.tempPassword,
    isPasswordReset: data.isPasswordReset,
  });

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      onNotify('تم نسخ بيانات الدخول الجاهزة للواتساب بنجاح.', 'success');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      onNotify('تعذر النسخ التلقائي — انسخ النص يدوياً من المربع.', 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-emerald-200 dark:border-emerald-800 shadow-2xl w-full max-w-md overflow-hidden">
        <div className="px-5 py-3.5 bg-emerald-50 dark:bg-emerald-950/50 border-b border-emerald-100 dark:border-emerald-800 flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-emerald-900 dark:text-emerald-200 inline-flex items-center gap-2">
            <MessageCircle className="w-4 h-4" />
            <span>بيانات الدخول (تُعرض مرة واحدة فقط)</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-emerald-700 hover:bg-emerald-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3 text-xs">
          <div className="rounded-xl bg-amber-50 border border-amber-200 text-amber-900 p-2.5 font-bold">
            ملاحظة أمنية: لن تظهر كلمة المرور المؤقتة مرة أخرى بعد إغلاق هذه النافذة. انسخها وأرسلها للموظف الآن.
          </div>

          <textarea
            readOnly
            rows={8}
            value={message}
            data-testid="whatsapp-credentials-text"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 text-xs leading-relaxed font-sans resize-none"
          />

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100 font-bold cursor-pointer"
            >
              إغلاق
            </button>
            <button
              type="button"
              onClick={() => void handleCopy()}
              data-testid="copy-whatsapp-credentials-btn"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'تم النسخ!' : 'نسخ بيانات الدخول للواتساب'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ==================== Active Sessions Tab ====================

interface ActiveSessionsTabProps {
  sessions: TenantSessionRecord[];
  currentUserId: string;
  onTerminateSession: (sessionId: string) => Promise<void>;
  onTerminateAll: () => Promise<void>;
}

export const ActiveSessionsTab: React.FC<ActiveSessionsTabProps> = ({
  sessions,
  currentUserId,
  onTerminateSession,
  onTerminateAll,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const activeSessions = useMemo(
    () => sessions.filter((s) => s.active !== false),
    [sessions]
  );

  const handleTerminate = async (id: string) => {
    setBusyId(id);
    try {
      await onTerminateSession(id);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 text-xs">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-blue-100 dark:border-slate-700 p-3 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-emerald-600" />
          <span className="font-bold text-slate-800 dark:text-slate-100">
            الجلسات النشطة حالياً: {formatNumber(activeSessions.length)}
          </span>
        </div>
        {activeSessions.some((s) => s.uid !== currentUserId) && (
          <button
            type="button"
            onClick={() => void onTerminateAll()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>إنهاء كل جلسات الموظفين</span>
          </button>
        )}
      </div>

      <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 rounded-xl border border-blue-100 dark:border-slate-700 overflow-auto desktop-scroll">
        <table className="w-full text-right border-collapse">
          <thead className="sticky top-0 bg-[#F4F8FF] dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold border-b border-blue-100 dark:border-slate-700">
            <tr>
              <th className="py-3 px-4">الموظف</th>
              <th className="py-3 px-4">الدور</th>
              <th className="py-3 px-4">الجهاز</th>
              <th className="py-3 px-4">بدأ الدخول</th>
              <th className="py-3 px-4">آخر نشاط</th>
              <th className="py-3 px-4 text-center">تذكرني</th>
              <th className="py-3 px-4 text-center">إجراء</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {activeSessions.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-slate-400 font-semibold">
                  لا توجد جلسات نشطة مسجلة حالياً.
                </td>
              </tr>
            ) : (
              activeSessions.map((s) => {
                const isMobile = /android|iphone|ipad|mobile/i.test(s.userAgent || '');
                const isCurrent = s.uid === currentUserId;
                return (
                  <tr key={s.id} className="hover:bg-blue-50/40 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900 dark:text-white">
                        {s.fullName}
                        {isCurrent && (
                          <span className="mr-1.5 text-[10px] px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 font-bold">
                            أنت
                          </span>
                        )}
                      </div>
                      {s.username && (
                        <div dir="ltr" className="text-[10px] text-slate-500 font-mono text-right">
                          @{s.username}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-700 dark:text-slate-300">
                      {ROLE_AR[s.role] || s.role}
                    </td>
                    <td className="py-3 px-4">
                      <div className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                        {isMobile ? (
                          <Smartphone className="w-3.5 h-3.5 text-slate-400" />
                        ) : (
                          <Laptop className="w-3.5 h-3.5 text-slate-400" />
                        )}
                        <span>{s.deviceSummary || 'متصفح ويب'}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-500 tabular-nums">
                      {s.startedAt ? formatDateTimeArabic(s.startedAt) : '—'}
                    </td>
                    <td className="py-3 px-4 text-emerald-700 dark:text-emerald-400 font-semibold tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {s.lastActiveAt ? formatDateTimeArabic(s.lastActiveAt) : '—'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          s.rememberMe
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {s.rememberMe ? 'مفعّل' : 'جلسة فقط'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      {isCurrent ? (
                        <span className="text-[10px] text-slate-400 font-semibold">الجلسة الحالية</span>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === s.id}
                          onClick={() => void handleTerminate(s.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white font-bold text-[11px] transition-colors cursor-pointer"
                        >
                          <LogOut className="w-3 h-3" />
                          <span>{busyId === s.id ? '...' : 'إنهاء الجلسة'}</span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// ==================== Employee Activity Report Tab ====================

interface EmployeeActivityReportTabProps {
  users: CloudUser[];
  invoices: Invoice[];
  salesReturns: SalesReturn[];
  treasuryTransactions: TreasuryTransaction[];
  auditLogs: AuditLogEntry[];
  currency: string;
}

export const EmployeeActivityReportTab: React.FC<EmployeeActivityReportTabProps> = ({
  users,
  invoices,
  salesReturns,
  treasuryTransactions,
  auditLogs,
  currency,
}) => {
  const [selectedName, setSelectedName] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const inRange = (iso?: string) => {
    if (!iso) return true;
    const d = iso.slice(0, 10);
    if (dateFrom && d < dateFrom) return false;
    if (dateTo && d > dateTo) return false;
    return true;
  };

  const rows = useMemo(() => {
    const names = new Set<string>();
    users.forEach((u) => names.add(u.fullName));
    invoices.forEach((i) => i.cashierName && names.add(i.cashierName));
    treasuryTransactions.forEach((t) => t.actor && names.add(t.actor));
    auditLogs.forEach((a) => a.actor && names.add(a.actor));

    return Array.from(names)
      .filter((name) => selectedName === 'all' || name === selectedName)
      .map((name) => {
        const userObj = users.find((u) => u.fullName === name);
        const empInvoices = invoices.filter(
          (i) => (i.cashierName === name || i.salespersonName === name) && inRange(i.createdAt)
        );
        const empReturns = salesReturns.filter(
          (r) => r.createdBy === name && inRange(r.date)
        );
        const empTreasuryIn = treasuryTransactions.filter(
          (t) => t.actor === name && t.type === 'in' && inRange(t.date)
        );
        const empTreasuryOut = treasuryTransactions.filter(
          (t) => t.actor === name && t.type === 'out' && inRange(t.date)
        );
        const empLogs = auditLogs.filter((a) => a.actor === name && inRange(a.timestamp));

        return {
          name,
          identity: userObj ? formatUserIdentityLabel(userObj) : '',
          deleted: Boolean(userObj?.deleted),
          invoicesCount: empInvoices.length,
          salesTotal: empInvoices.reduce((s, i) => s + (i.total || 0), 0),
          returnsCount: empReturns.length,
          returnsTotal: empReturns.reduce((s, r) => s + (r.total || 0), 0),
          cashIn: empTreasuryIn.reduce((s, t) => s + (t.amount || 0), 0),
          cashOut: empTreasuryOut.reduce((s, t) => s + (t.amount || 0), 0),
          actionsCount: empLogs.length,
          lastActionAt: empLogs[0]?.timestamp || empInvoices[0]?.createdAt || '',
        };
      })
      .sort((a, b) => b.salesTotal - a.salesTotal || b.actionsCount - a.actionsCount);
  }, [users, invoices, salesReturns, treasuryTransactions, auditLogs, selectedName, dateFrom, dateTo]);

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 text-xs">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-blue-100 dark:border-slate-700 p-3 flex flex-wrap items-center gap-3 shrink-0">
        <div className="inline-flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-100">
          <Activity className="w-4 h-4 text-blue-600" />
          <span>تقرير حركة كل موظف</span>
        </div>
        <select
          value={selectedName}
          onChange={(e) => setSelectedName(e.target.value)}
          className="px-3 py-1.5 border border-slate-200 dark:border-slate-700 dark:bg-slate-800 rounded-lg font-semibold"
        >
          <option value="all">جميع الموظفين</option>
          {users.map((u) => (
            <option key={u.uid} value={u.fullName}>
              {u.fullName} {u.deleted ? '(محذوف)' : ''}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          className="px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 dark:bg-slate-800 rounded-lg"
        />
        <span className="text-slate-400">إلى</span>
        <input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          className="px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 dark:bg-slate-800 rounded-lg"
        />
      </div>

      <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 rounded-xl border border-blue-100 dark:border-slate-700 overflow-auto desktop-scroll">
        <table className="w-full text-right border-collapse">
          <thead className="sticky top-0 bg-[#F4F8FF] dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold border-b border-blue-100 dark:border-slate-700">
            <tr>
              <th className="py-3 px-4">الموظف</th>
              <th className="py-3 px-3 text-center">الفواتير</th>
              <th className="py-3 px-3">إجمالي المبيعات</th>
              <th className="py-3 px-3 text-center">المرتجعات</th>
              <th className="py-3 px-3">وارد الخزينة</th>
              <th className="py-3 px-3">منصرف الخزينة</th>
              <th className="py-3 px-3 text-center">العمليات</th>
              <th className="py-3 px-3">آخر نشاط</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((r) => (
              <tr key={r.name} className="hover:bg-blue-50/40 dark:hover:bg-slate-800/40">
                <td className="py-3 px-4">
                  <div className="font-bold text-slate-900 dark:text-white">
                    {r.name}
                    {r.deleted && (
                      <span className="mr-1.5 text-[10px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-600">
                        سجل مؤرشف
                      </span>
                    )}
                  </div>
                  {r.identity && (
                    <div dir="ltr" className="text-[10px] text-slate-400 font-mono text-right">
                      {r.identity}
                    </div>
                  )}
                </td>
                <td className="py-3 px-3 text-center font-bold tabular-nums">
                  {formatNumber(r.invoicesCount)}
                </td>
                <td className="py-3 px-3 font-extrabold text-emerald-700 tabular-nums">
                  {formatCurrency(r.salesTotal, currency)}
                </td>
                <td className="py-3 px-3 text-center tabular-nums text-amber-700">
                  {formatNumber(r.returnsCount)}
                </td>
                <td className="py-3 px-3 tabular-nums text-blue-700">
                  {formatCurrency(r.cashIn, currency)}
                </td>
                <td className="py-3 px-3 tabular-nums text-rose-700">
                  {formatCurrency(r.cashOut, currency)}
                </td>
                <td className="py-3 px-3 text-center font-semibold tabular-nums">
                  {formatNumber(r.actionsCount)}
                </td>
                <td className="py-3 px-3 text-slate-500 tabular-nums">
                  {r.lastActionAt ? formatDateTimeArabic(r.lastActionAt) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
