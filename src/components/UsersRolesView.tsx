import React, { useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  CheckSquare,
  Clock,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  Monitor,
  Plus,
  RotateCcw,
  Save,
  Search,
  Shield,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  Users,
  X,
} from 'lucide-react';
import { isOwnerEmail } from '../config/ownerConfig';
import { INITIAL_STORE_STATE } from '../data/seedData';
import {
  AuditLogEntry,
  Branch,
  CloudUser,
  CloudUserRole,
  CustomRoleDefinition,
  Invoice,
  NavTab,
  PagePermission,
  RolePermissionsMap,
  SalesReturn,
  SpecialPermissions,
  TenantSessionRecord,
  TreasuryTransaction,
  UserInvite,
  UserRole,
  Warehouse,
  WorkHoursConfig,
} from '../types/store';
import { formatDateTimeArabic, formatNumber } from '../utils/formatters';
import {
  isUsernameUniqueInTenant,
  normalizeUsername,
  validateUsernameFormat,
} from '../utils/loginAndSectors';
import {
  canAssignRole,
  DEFAULT_OWNER_MAX_REMEMBER_ME_DAYS,
  DEFAULT_REMEMBER_ME_DAYS,
  formatUserIdentityLabel,
  getDefaultSpecialPermissions,
  getEffectiveRememberMeDays,
  hasCustomUserPermissions,
  isInternalEmployeeEmail,
  REPORT_KEY_OPTIONS,
} from '../utils/employeeSecurity';
import {
  createTenantEmployeeAccount,
  flagEmployeeForcedPasswordChange,
  softDeleteTenantEmployee,
  purgeTenantEmployee,
  terminateAllEmployeeSessionsInTenant,
  terminateEmployeeSessions,
  terminateTenantSession,
  updateTenantEmployee,
} from '../services/employeeAuthService';
import {
  currentFirebaseUserHasPasswordProvider,
  isCurrentFirebaseAuthUser,
  provisionEmailPasswordAccount,
  sendUserPasswordResetLink,
  setOwnFirebasePassword,
} from '../services/userPasswordService';
import {
  ActiveSessionsTab,
  CreateEmployeeModal,
  CredentialsCopyModal,
  EmployeeActivityReportTab,
} from './EmployeePanels';
import { ConfirmModal } from './ConfirmModal';
import { UserPermissionsModal } from './UserPermissionsModal';
import { useI18n } from '../i18n';

interface UsersRolesViewProps {
  users: CloudUser[];
  invites?: UserInvite[];
  currentUserId: string;
  currentUserRole?: UserRole;
  currentUserName?: string;
  currentDeviceId?: string;
  storeId?: string;
  storeName?: string;
  currency?: string;
  rolePermissions: RolePermissionsMap;
  roleSpecialPermissions?: Partial<Record<UserRole, SpecialPermissions>>;
  customRoles?: CustomRoleDefinition[];
  rememberMeDays?: number;
  rememberMeDisabledRoles?: UserRole[];
  ownerMaxRememberMeDays?: number;
  branches?: Branch[];
  warehouses?: Warehouse[];
  sessions?: TenantSessionRecord[];
  invoices?: Invoice[];
  salesReturns?: SalesReturn[];
  treasuryTransactions?: TreasuryTransaction[];
  auditLogs?: AuditLogEntry[];
  maxUsers?: number;
  lockedUsersManagement?: boolean;
  lockedRolePermissions?: boolean;
  onUpdateUser: (
    uid: string,
    updates: { fullName: string; username?: string; role: CloudUserRole; active: boolean }
  ) => void;
  onUserCreated?: (user: CloudUser) => void;
  onUserPatched?: (uid: string, patch: Partial<CloudUser>) => void;
  onDeleteUser: (uid: string) => void;
  onUpsertInvite?: (payload: {
    email: string;
    username?: string;
    fullName: string;
    role: UserRole;
  }) => Promise<void> | void;
  onDeleteInvite?: (inviteId: string) => Promise<void> | void;
  onUpdateRolePermissions: (next: RolePermissionsMap) => void;
  onUpdateSecuritySettings?: (updates: {
    roleSpecialPermissions?: Partial<Record<UserRole, SpecialPermissions>>;
    customRoles?: CustomRoleDefinition[];
    rememberMeDays?: number;
    rememberMeDisabledRoles?: UserRole[];
  }) => void;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

const ROLE_META: Record<CloudUserRole, { labelKey: string; badge: string }> = {
  pending: {
    labelKey: 'usersRoles.roles.pending',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  admin: { labelKey: 'usersRoles.roles.admin', badge: 'bg-blue-50 text-blue-700 border-blue-200' },
  accountant: {
    labelKey: 'usersRoles.roles.accountant',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  cashier: {
    labelKey: 'usersRoles.roles.cashier',
    badge: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  warehouse: {
    labelKey: 'usersRoles.roles.warehouse',
    badge: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
};

const PAGE_LABELS: { id: NavTab; labelKey: string; groupKey: string }[] = [
  { id: 'dashboard', labelKey: 'usersRoles.pages.dashboard', groupKey: 'usersRoles.groups.sales' },
  { id: 'executiveDashboard', labelKey: 'usersRoles.pages.executiveDashboard', groupKey: 'usersRoles.groups.sales' },
  { id: 'pos', labelKey: 'usersRoles.pages.pos', groupKey: 'usersRoles.groups.sales' },
  { id: 'salesReturns', labelKey: 'usersRoles.pages.salesReturns', groupKey: 'usersRoles.groups.sales' },
  { id: 'quotations', labelKey: 'usersRoles.pages.quotations', groupKey: 'usersRoles.groups.sales' },
  { id: 'cashierShifts', labelKey: 'usersRoles.pages.cashierShifts', groupKey: 'usersRoles.groups.sales' },
  { id: 'invoices', labelKey: 'usersRoles.pages.invoices', groupKey: 'usersRoles.groups.sales' },
  { id: 'dailyMovements', labelKey: 'usersRoles.pages.dailyMovements', groupKey: 'usersRoles.groups.sales' },
  { id: 'purchases', labelKey: 'usersRoles.pages.purchases', groupKey: 'usersRoles.groups.purchases' },
  { id: 'purchaseOrders', labelKey: 'usersRoles.pages.purchaseOrders', groupKey: 'usersRoles.groups.purchases' },
  { id: 'purchaseReturns', labelKey: 'usersRoles.pages.purchaseReturns', groupKey: 'usersRoles.groups.purchases' },
  { id: 'inventory', labelKey: 'usersRoles.pages.inventory', groupKey: 'usersRoles.groups.inventory' },
  { id: 'warehouses', labelKey: 'usersRoles.pages.warehouses', groupKey: 'usersRoles.groups.inventory' },
  { id: 'stocktake', labelKey: 'usersRoles.pages.stocktake', groupKey: 'usersRoles.groups.inventory' },
  { id: 'stockAdjustments', labelKey: 'usersRoles.pages.stockAdjustments', groupKey: 'usersRoles.groups.inventory' },
  { id: 'treasury', labelKey: 'usersRoles.pages.treasury', groupKey: 'usersRoles.groups.finance' },
  { id: 'receipts', labelKey: 'usersRoles.pages.receipts', groupKey: 'usersRoles.groups.finance' },
  { id: 'disbursements', labelKey: 'usersRoles.pages.disbursements', groupKey: 'usersRoles.groups.finance' },
  { id: 'chequesInstallments', labelKey: 'usersRoles.pages.chequesInstallments', groupKey: 'usersRoles.groups.finance' },
  { id: 'debtAging', labelKey: 'usersRoles.pages.debtAging', groupKey: 'usersRoles.groups.finance' },
  { id: 'customers', labelKey: 'usersRoles.pages.customers', groupKey: 'usersRoles.groups.finance' },
  { id: 'taxes', labelKey: 'usersRoles.pages.taxes', groupKey: 'usersRoles.groups.finance' },
  { id: 'partners', labelKey: 'usersRoles.pages.partners', groupKey: 'usersRoles.groups.partners' },
  { id: 'partnerReport', labelKey: 'usersRoles.pages.partnerReport', groupKey: 'usersRoles.groups.partners' },
  { id: 'partnerWithdrawals', labelKey: 'usersRoles.pages.partnerWithdrawals', groupKey: 'usersRoles.groups.partners' },
  { id: 'profitLoss', labelKey: 'usersRoles.pages.profitLoss', groupKey: 'usersRoles.groups.reports' },
  { id: 'budgetPlanning', labelKey: 'usersRoles.pages.budgetPlanning', groupKey: 'usersRoles.groups.reports' },
  { id: 'profitabilityDeep', labelKey: 'usersRoles.pages.profitabilityDeep', groupKey: 'usersRoles.groups.reports' },
  { id: 'cashFlowForecast', labelKey: 'usersRoles.pages.cashFlowForecast', groupKey: 'usersRoles.groups.reports' },
  { id: 'salesAnalytics', labelKey: 'usersRoles.pages.salesAnalytics', groupKey: 'usersRoles.groups.reports' },
  { id: 'reports', labelKey: 'usersRoles.pages.reports', groupKey: 'usersRoles.groups.reports' },
  { id: 'auditLog', labelKey: 'usersRoles.pages.auditLog', groupKey: 'usersRoles.groups.reports' },
  { id: 'journalLedger', labelKey: 'usersRoles.pages.journalLedger', groupKey: 'usersRoles.groups.reports' },
  { id: 'dataIntegrity', labelKey: 'usersRoles.pages.dataIntegrity', groupKey: 'usersRoles.groups.reports' },
  { id: 'branches', labelKey: 'usersRoles.pages.branches', groupKey: 'usersRoles.groups.settings' },
  { id: 'invoiceDesigner', labelKey: 'usersRoles.pages.invoiceDesigner', groupKey: 'usersRoles.groups.settings' },
  { id: 'users', labelKey: 'usersRoles.pages.users', groupKey: 'usersRoles.groups.settings' },
  { id: 'settings', labelKey: 'usersRoles.pages.settings', groupKey: 'usersRoles.groups.settings' },
  { id: 'userGuide', labelKey: 'usersRoles.pages.userGuide', groupKey: 'usersRoles.groups.settings' },
  { id: 'whatsNew', labelKey: 'usersRoles.pages.whatsNew', groupKey: 'usersRoles.groups.settings' },
];

export const UsersRolesView: React.FC<UsersRolesViewProps> = ({
  users,
  invites = [],
  currentUserId,
  currentUserRole = 'admin',
  currentUserName,
  currentDeviceId,
  storeId = 'main_store',
  storeName,
  currency = 'EGP',
  rolePermissions,
  roleSpecialPermissions = {},
  customRoles = [],
  rememberMeDays = DEFAULT_REMEMBER_ME_DAYS,
  rememberMeDisabledRoles = [],
  ownerMaxRememberMeDays = DEFAULT_OWNER_MAX_REMEMBER_ME_DAYS,
  branches = [],
  warehouses = [],
  sessions = [],
  invoices = [],
  salesReturns = [],
  treasuryTransactions = [],
  auditLogs = [],
  maxUsers,
  lockedUsersManagement = false,
  lockedRolePermissions = false,
  onUpdateUser,
  onUserCreated,
  onUserPatched,
  onDeleteUser,
  onUpsertInvite,
  onDeleteInvite,
  onUpdateRolePermissions,
  onUpdateSecuritySettings,
  onNotify,
}) => {
  const { t, dir } = useI18n();
  const resolvedAdminName = currentUserName || t('usersRoles.defaultAdminName');
  const resolvedStoreName = storeName || t('usersRoles.defaultStoreName');
  const safeUsers = useMemo(
    () =>
      users.filter(
        (u) =>
          u.uid !== 'owner' &&
          u.email.trim().toLowerCase() !== 'owner' &&
          !isOwnerEmail(u.email)
      ),
    [users]
  );

  const [subTab, setSubTab] = useState<'users' | 'permissions' | 'sessions' | 'activity'>('users');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | CloudUserRole>('all');
  const [editingUser, setEditingUser] = useState<CloudUser | null>(null);
  const [permsTargetUser, setPermsTargetUser] = useState<CloudUser | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CloudUser | null>(null);
  const [createEmpOpen, setCreateEmpOpen] = useState(false);
  const [credentialsModalData, setCredentialsModalData] = useState<{
    storeName: string;
    shopCode: string;
    fullName: string;
    username: string;
    tempPassword: string;
    isPasswordReset?: boolean;
  } | null>(null);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteUsername, setInviteUsername] = useState('');
  const [inviteFullName, setInviteFullName] = useState('');
  const [inviteRole, setInviteRole] = useState<UserRole>('cashier');
  const [invitePassword, setInvitePassword] = useState('');
  const [showInvitePassword, setShowInvitePassword] = useState(false);

  const [formFullName, setFormFullName] = useState('');
  const [formUsername, setFormUsername] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formRole, setFormRole] = useState<CloudUserRole>('cashier');
  const [formActive, setFormActive] = useState(true);
  const [formRememberDisabled, setFormRememberDisabled] = useState(false);
  const [formWorkHoursEnabled, setFormWorkHoursEnabled] = useState(false);
  const [formWorkStart, setFormWorkStart] = useState('08:00');
  const [formWorkEnd, setFormWorkEnd] = useState('22:00');
  const [formSpecialOverrides, setFormSpecialOverrides] = useState<Partial<SpecialPermissions>>({});
  const [formPassword, setFormPassword] = useState('');
  const [showFormPassword, setShowFormPassword] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [selectedRole, setSelectedRole] = useState<UserRole>('cashier');
  const [permDraft, setPermDraft] = useState<RolePermissionsMap>(rolePermissions);
  const [specialDraft, setSpecialDraft] = useState<Partial<Record<UserRole, SpecialPermissions>>>(() => ({
    admin: roleSpecialPermissions.admin || getDefaultSpecialPermissions('admin'),
    accountant: roleSpecialPermissions.accountant || getDefaultSpecialPermissions('accountant'),
    cashier: roleSpecialPermissions.cashier || getDefaultSpecialPermissions('cashier'),
    warehouse: roleSpecialPermissions.warehouse || getDefaultSpecialPermissions('warehouse'),
  }));
  const [rememberDaysDraft, setRememberDaysDraft] = useState<number>(() =>
    getEffectiveRememberMeDays(rememberMeDays, ownerMaxRememberMeDays)
  );
  const [rememberDisabledRolesDraft, setRememberDisabledRolesDraft] = useState<UserRole[]>(
    rememberMeDisabledRoles
  );
  const [newCustomRoleName, setNewCustomRoleName] = useState('');
  const [newCustomRoleBase, setNewCustomRoleBase] = useState<UserRole>('cashier');

  const registeredEmailSet = useMemo(
    () => new Set(safeUsers.map((u) => u.email.trim().toLowerCase())),
    [safeUsers]
  );

  const activePendingInvites = useMemo(
    () =>
      invites.filter(
        (inv) => !registeredEmailSet.has(inv.email.trim().toLowerCase())
      ),
    [invites, registeredEmailSet]
  );

  const activeUsersCount = useMemo(
    () => safeUsers.filter((u) => u.active && !u.deleted && u.role !== 'pending').length,
    [safeUsers]
  );

  const isAtUserLimit = Boolean(
    maxUsers && maxUsers > 0 && activeUsersCount + activePendingInvites.length >= maxUsers
  );

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockedUsersManagement) {
      onNotify(t('usersRoles.errLockedUsers'), 'error');
      return;
    }
    if (isAtUserLimit) {
      onNotify(t('usersRoles.errUserLimit', { max: formatNumber(maxUsers || 0) }), 'error');
      return;
    }
    const cleanEmail = inviteEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      onNotify(t('usersRoles.errInvalidEmail'), 'error');
      return;
    }
    if (isOwnerEmail(cleanEmail)) {
      onNotify(t('usersRoles.errOwnerEmail'), 'error');
      return;
    }
    const cleanUser = normalizeUsername(inviteUsername);
    if (cleanUser) {
      const check = validateUsernameFormat(cleanUser);
      if (!check.ok) {
        onNotify(check.error || t('usersRoles.errInvalidUsername'), 'error');
        return;
      }
      if (!isUsernameUniqueInTenant(cleanUser, safeUsers, invites, undefined, cleanEmail)) {
        onNotify(t('usersRoles.errDuplicateUsername'), 'error');
        return;
      }
    }
    const cleanPassword = invitePassword;
    if (cleanPassword && cleanPassword.length < 6) {
      onNotify(t('usersRoles.errInviteMinPwd'), 'error');
      return;
    }
    if (!onUpsertInvite) return;
    await onUpsertInvite({
      email: cleanEmail,
      username: cleanUser || undefined,
      fullName: inviteFullName.trim() || cleanEmail.split('@')[0],
      role: inviteRole,
    });
    if (cleanPassword) {
      const prov = await provisionEmailPasswordAccount(cleanEmail, cleanPassword);
      onNotify(prov.message, prov.ok ? 'success' : 'error');
    }
    setInviteEmail('');
    setInviteUsername('');
    setInviteFullName('');
    setInviteRole('admin');
    setInvitePassword('');
    setShowInvitePassword(false);
    setInviteModalOpen(false);
  };

  const pendingCount = useMemo(
    () => safeUsers.filter((u) => u.role === 'pending' || !u.active).length,
    [safeUsers]
  );

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return safeUsers.filter((u) => {
      if (u.deleted) return false;
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (
        q &&
        !u.fullName.toLowerCase().includes(q) &&
        !u.email.toLowerCase().includes(q) &&
        !(u.username || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [safeUsers, search, roleFilter]);

  const openEditModal = (u: CloudUser) => {
    if (lockedUsersManagement) {
      onNotify(t('usersRoles.errLockedEdit'), 'error');
      return;
    }
    setEditingUser(u);
    setFormFullName(u.fullName);
    setFormUsername(u.username || '');
    setFormPhone(u.phone || '');
    setFormRole(u.role === 'pending' ? 'cashier' : u.role);
    setFormActive(u.role === 'pending' ? true : u.active);
    setFormRememberDisabled(Boolean(u.rememberMeDisabled));
    setFormWorkHoursEnabled(Boolean(u.allowedWorkHours?.enabled));
    setFormWorkStart(u.allowedWorkHours?.startTime || '08:00');
    setFormWorkEnd(u.allowedWorkHours?.endTime || '22:00');
    setFormSpecialOverrides(u.specialPermissions ? { ...u.specialPermissions } : {});
    setFormPassword('');
    setShowFormPassword(false);
    setPasswordFeedback(null);
  };

  const handleCreateEmployeeSubmit = async (payload: {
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
  }): Promise<{ ok: boolean; error?: string }> => {
    if (isAtUserLimit) {
      const msg = t('usersRoles.errUserLimit', { max: formatNumber(maxUsers || 0) });
      onNotify(msg, 'error');
      return { ok: false, error: msg };
    }
    if (!canAssignRole(currentUserRole, payload.role)) {
      const msg = t('usersRoles.errHigherRoleCreate');
      onNotify(msg, 'error');
      return { ok: false, error: msg };
    }
    if (!isUsernameUniqueInTenant(payload.username, safeUsers.filter((u) => !u.deleted), invites)) {
      const msg = t('usersRoles.errDuplicateUsernameShop');
      onNotify(msg, 'error');
      return { ok: false, error: msg };
    }
    const res = await createTenantEmployeeAccount({
      tenantId: storeId,
      ...payload,
    });
    if (!res.ok) {
      onNotify(res.error || t('usersRoles.errCreateFailed'), 'error');
      return { ok: false, error: res.error };
    }
    if (res.user) {
      onUserCreated?.(res.user);
    }
    onNotify(t('usersRoles.msgEmployeeCreated', { name: payload.fullName }), 'success');
    setCredentialsModalData({
      storeName: resolvedStoreName,
      shopCode: storeId,
      fullName: payload.fullName,
      username: payload.email || payload.username,
      tempPassword: payload.password,
    });
    return { ok: true };
  };

  const handleForceResetEmployee = async (u: CloudUser) => {
    try {
      await flagEmployeeForcedPasswordChange(u.uid, storeId, resolvedAdminName);
      onNotify(t('usersRoles.msgForceResetDone', { name: u.fullName }), 'success');
    } catch {
      onNotify(t('usersRoles.errForceResetFailed'), 'error');
    }
  };

  const handleTerminateUserSessions = async (u: CloudUser) => {
    try {
      await terminateEmployeeSessions(storeId, u.uid, resolvedAdminName);
      onNotify(t('usersRoles.msgSessionsTerminated', { name: u.fullName }), 'success');
    } catch {
      onNotify(t('usersRoles.errTerminateSessionsFailed'), 'error');
    }
  };

  const closeEditModal = () => {
    setEditingUser(null);
    setFormPassword('');
    setShowFormPassword(false);
    setPasswordFeedback(null);
  };

  const handleApplyPasswordAction = async () => {
    if (!editingUser || passwordBusy) return;
    setPasswordFeedback(null);
    setPasswordBusy(true);
    try {
      const isSelf = isCurrentFirebaseAuthUser(editingUser.uid, editingUser.email);
      const res = isSelf
        ? await setOwnFirebasePassword(editingUser.email, formPassword)
        : await provisionEmailPasswordAccount(editingUser.email, formPassword);
      setPasswordFeedback({
        type: res.ok ? 'success' : 'error',
        message: res.message,
      });
      if (res.ok) {
        setFormPassword('');
        onNotify(res.message, 'success');
      } else {
        onNotify(res.message, 'error');
      }
    } finally {
      setPasswordBusy(false);
    }
  };

  const handleSendResetLink = async () => {
    if (!editingUser || passwordBusy) return;
    setPasswordFeedback(null);
    setPasswordBusy(true);
    try {
      const res = await sendUserPasswordResetLink(editingUser.email);
      setPasswordFeedback({
        type: res.ok ? 'success' : 'error',
        message: res.message,
      });
      onNotify(res.message, res.ok ? 'success' : 'error');
    } finally {
      setPasswordBusy(false);
    }
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser || passwordBusy) return;
    if (lockedUsersManagement) {
      onNotify(t('usersRoles.errLockedEdit'), 'error');
      return;
    }
    const cleanName = formFullName.trim();
    if (!cleanName) {
      onNotify(t('usersRoles.errFullNameReq'), 'error');
      return;
    }
    const cleanUser = normalizeUsername(formUsername);
    if (cleanUser) {
      const check = validateUsernameFormat(cleanUser);
      if (!check.ok) {
        onNotify(check.error || t('usersRoles.errInvalidUsername'), 'error');
        return;
      }
      if (
        !isUsernameUniqueInTenant(
          cleanUser,
          safeUsers,
          invites,
          editingUser.uid,
          editingUser.email
        )
      ) {
        onNotify(t('usersRoles.errDuplicateUsername'), 'error');
        return;
      }
    }

    if (
      editingUser.uid !== currentUserId &&
      formRole !== 'pending' &&
      !canAssignRole(currentUserRole, formRole)
    ) {
      onNotify(t('usersRoles.errHigherRolePromote'), 'error');
      return;
    }

    const finalRole: CloudUserRole = editingUser.uid === currentUserId ? 'admin' : formRole;
    const finalActive = editingUser.uid === currentUserId ? true : formActive;

    onUpdateUser(editingUser.uid, {
      fullName: cleanName,
      username: cleanUser,
      role: finalRole,
      active: finalActive,
    });

    const nextWorkHours: WorkHoursConfig = formWorkHoursEnabled
      ? {
          enabled: true,
          startTime: formWorkStart,
          endTime: formWorkEnd,
          days: editingUser.allowedWorkHours?.days?.length
            ? editingUser.allowedWorkHours.days
            : [0, 1, 2, 3, 4, 5, 6],
        }
      : {
          enabled: false,
          startTime: formWorkStart,
          endTime: formWorkEnd,
          days: [0, 1, 2, 3, 4, 5, 6],
        };
    const nextSpecialOverrides =
      Object.keys(formSpecialOverrides).length > 0 ? formSpecialOverrides : {};
    const revokedIso =
      editingUser.active && !finalActive ? new Date().toISOString() : undefined;

    onUserPatched?.(editingUser.uid, {
      fullName: cleanName,
      username: cleanUser,
      phone: formPhone.trim(),
      role: finalRole,
      active: finalActive,
      rememberMeDisabled: formRememberDisabled,
      allowedWorkHours: nextWorkHours,
      specialPermissions: nextSpecialOverrides,
      ...(revokedIso ? { sessionRevokedBefore: revokedIso } : {}),
    });

    await updateTenantEmployee(editingUser.uid, {
      fullName: cleanName,
      username: cleanUser,
      phone: formPhone.trim(),
      role: finalRole,
      active: finalActive,
      rememberMeDisabled: formRememberDisabled,
      allowedWorkHours: nextWorkHours,
      specialPermissions: nextSpecialOverrides,
      ...(revokedIso ? { sessionRevokedBefore: revokedIso } : {}),
    }).catch(() => undefined);

    if (formPassword) {
      setPasswordBusy(true);
      try {
        const isSelf = isCurrentFirebaseAuthUser(editingUser.uid, editingUser.email);
        const res = isSelf
          ? await setOwnFirebasePassword(editingUser.email, formPassword)
          : await provisionEmailPasswordAccount(editingUser.email, formPassword);
        if (!res.ok) {
          setPasswordFeedback({ type: 'error', message: res.message });
          onNotify(res.message, 'error');
          return;
        }
        onNotify(res.message, 'success');
      } finally {
        setPasswordBusy(false);
      }
    }

    closeEditModal();
  };

  const handleSaveUserCustomPermissions = async (
    uid: string,
    payload: {
      customRoleId: string;
      permissionOverrides: Partial<Record<NavTab, Partial<PagePermission>>>;
      specialPermissions: Partial<SpecialPermissions>;
    }
  ): Promise<boolean> => {
    const target = safeUsers.find((u) => u.uid === uid);
    if (!target) return false;
    if (lockedRolePermissions || lockedUsersManagement) {
      onNotify(t('usersRoles.errLockedPermsShort'), 'error');
      return false;
    }
    try {
      await updateTenantEmployee(uid, {
        customRoleId: payload.customRoleId || '',
        permissionOverrides: payload.permissionOverrides,
        specialPermissions: payload.specialPermissions,
      });
      onUserPatched?.(uid, {
        customRoleId: payload.customRoleId || undefined,
        permissionOverrides:
          Object.keys(payload.permissionOverrides).length > 0
            ? payload.permissionOverrides
            : undefined,
        specialPermissions:
          Object.keys(payload.specialPermissions).length > 0
            ? payload.specialPermissions
            : undefined,
      });
      onNotify(
        t('usersRoles.userPermsModal.savedMsg', { name: target.fullName }),
        'success'
      );
      return true;
    } catch {
      onNotify(t('usersRoles.userPermsModal.saveErrorMsg'), 'error');
      return false;
    }
  };

  const handleQuickApprove = (u: CloudUser, role: UserRole) => {
    if (lockedUsersManagement) {
      onNotify(t('usersRoles.errLockedUsers'), 'error');
      return;
    }
    if (maxUsers && maxUsers > 0 && activeUsersCount >= maxUsers) {
      onNotify(t('usersRoles.errUserLimitActive', { max: formatNumber(maxUsers) }), 'error');
      return;
    }
    onUpdateUser(u.uid, {
      fullName: u.fullName,
      role,
      active: true,
    });
  };

  const togglePerm = (tab: NavTab, field: keyof PagePermission) => {
    if (lockedRolePermissions) {
      onNotify(t('usersRoles.errLockedPerms'), 'error');
      return;
    }
    if (selectedRole === 'admin' && (tab === 'users' || tab === 'settings')) {
      onNotify(t('usersRoles.errAdminProtected'), 'error');
      return;
    }

    setPermDraft((prev) => {
      const current = prev[selectedRole][tab] || {
        view: false,
        create: false,
        edit: false,
        delete: false,
      };
      const nextVal = !current[field];
      const updatedPerm: PagePermission = {
        ...current,
        [field]: nextVal,
      };
      if (field !== 'view' && nextVal) {
        updatedPerm.view = true;
      }
      if (field === 'view' && !nextVal) {
        updatedPerm.create = false;
        updatedPerm.edit = false;
        updatedPerm.delete = false;
      }
      return {
        ...prev,
        [selectedRole]: {
          ...prev[selectedRole],
          [tab]: updatedPerm,
        },
      };
    });
  };

  const handleSelectAllForRole = (grant: boolean) => {
    if (lockedRolePermissions) {
      onNotify(t('usersRoles.errLockedPermsShort'), 'error');
      return;
    }
    setPermDraft((prev) => {
      const updatedRoleMap = { ...prev[selectedRole] };
      PAGE_LABELS.forEach(({ id }) => {
        if (selectedRole === 'admin' && (id === 'users' || id === 'settings')) {
          updatedRoleMap[id] = { view: true, create: true, edit: true, delete: true };
          return;
        }
        updatedRoleMap[id] = {
          view: grant,
          create: grant,
          edit: grant,
          delete: grant,
        };
      });
      return { ...prev, [selectedRole]: updatedRoleMap };
    });
  };

  const handleSavePermissions = () => {
    if (lockedRolePermissions) {
      onNotify(t('usersRoles.errLockedPermsShort'), 'error');
      return;
    }
    onUpdateRolePermissions(permDraft);
    if (onUpdateSecuritySettings) {
      const clampedDays = getEffectiveRememberMeDays(rememberDaysDraft, ownerMaxRememberMeDays);
      onUpdateSecuritySettings({
        roleSpecialPermissions: specialDraft,
        rememberMeDays: clampedDays,
        rememberMeDisabledRoles: rememberDisabledRolesDraft,
      });
    }
  };

  const handleAddCustomRole = () => {
    const name = newCustomRoleName.trim();
    if (!name || !onUpdateSecuritySettings) return;
    const id = `role_${Date.now()}`;
    const nextRole: CustomRoleDefinition = {
      id,
      name,
      baseRole: newCustomRoleBase,
      permissions: { ...permDraft[newCustomRoleBase] },
      specialPermissions: {
        ...(specialDraft[newCustomRoleBase] || getDefaultSpecialPermissions(newCustomRoleBase)),
      },
      createdAt: new Date().toISOString(),
    };
    onUpdateSecuritySettings({ customRoles: [...customRoles, nextRole] });
    setNewCustomRoleName('');
    onNotify(t('usersRoles.msgCustomRoleCreated', { name }), 'success');
  };

  const handleDeleteCustomRole = (id: string) => {
    if (!onUpdateSecuritySettings) return;
    onUpdateSecuritySettings({
      customRoles: customRoles.filter((r) => r.id !== id),
    });
    onNotify(t('usersRoles.msgCustomRoleDeleted'), 'success');
  };

  const handleResetDefaultPerms = () => {
    if (lockedRolePermissions) {
      onNotify(t('usersRoles.errLockedPermsShort'), 'error');
      return;
    }
    const defRole = INITIAL_STORE_STATE.rolePermissions[selectedRole];
    setPermDraft((prev) => ({
      ...prev,
      [selectedRole]: { ...defRole },
    }));
    setSpecialDraft((prev) => ({
      ...prev,
      [selectedRole]: getDefaultSpecialPermissions(selectedRole),
    }));
    onNotify(t('usersRoles.msgRoleDefaultRestored', { role: t(ROLE_META[selectedRole].labelKey) }));
  };

  return (
    <div dir={dir} className="h-full flex flex-col gap-4 overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{t('usersRoles.title')}</h1>
          <p className="text-xs text-slate-500">{t('usersRoles.subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setSubTab('users')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold transition-colors cursor-pointer ${
              subTab === 'users'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-blue-50'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>
              {t('usersRoles.tabUsers', {
                count: `${formatNumber(activeUsersCount)}${maxUsers && maxUsers > 0 ? ` / ${formatNumber(maxUsers)}` : ''}`,
              })}
            </span>
            {pendingCount > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-extrabold">
                {formatNumber(pendingCount)}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setPermDraft(rolePermissions);
              setSubTab('permissions');
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold transition-colors cursor-pointer ${
              subTab === 'permissions'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-blue-50'
            }`}
          >
            <Shield className="w-4 h-4" />
            <span>{t('usersRoles.tabPermissions')}</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('sessions')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold transition-colors cursor-pointer ${
              subTab === 'sessions'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-blue-50'
            }`}
          >
            <Monitor className="w-4 h-4" />
            <span>{t('usersRoles.tabSessions', { count: formatNumber(sessions.filter((s) => s.active !== false).length) })}</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('activity')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-bold transition-colors cursor-pointer ${
              subTab === 'activity'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-blue-50'
            }`}
          >
            <Activity className="w-4 h-4" />
            <span>{t('usersRoles.tabActivity')}</span>
          </button>
        </div>
      </div>

      {/* Tab 1: Users Table */}
      {subTab === 'users' && (
        <div className="flex-1 min-h-0 flex flex-col gap-3">
          {lockedUsersManagement && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 text-xs text-amber-900 font-bold flex items-center gap-2 shrink-0">
              <Lock className="w-4 h-4 text-amber-700 shrink-0" />
              <span>{t('usersRoles.lockedBannerUsers')}</span>
            </div>
          )}
          <div className="bg-blue-50 border border-blue-100 rounded-xl px-4 py-2.5 text-xs text-blue-900 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <span>
              {isAtUserLimit
                ? t('usersRoles.limitReachedBanner', { max: formatNumber(maxUsers || 0) })
                : t('usersRoles.createHintBanner')}
            </span>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={lockedUsersManagement || isAtUserLimit}
                onClick={() => setCreateEmpOpen(true)}
                data-testid="open-create-emp-btn"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold text-xs cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{t('usersRoles.addEmployeeBtn')}</span>
              </button>
              {onUpsertInvite && (
                <button
                  type="button"
                  disabled={lockedUsersManagement || isAtUserLimit}
                  onClick={() => setInviteModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-xs cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>{t('usersRoles.inviteEmailBtn')}</span>
                </button>
              )}
            </div>
          </div>

          {activePendingInvites.length > 0 && (
            <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 space-y-2 shrink-0 text-xs">
              <div className="font-bold text-emerald-900">
                {t('usersRoles.pendingInvitesTitle', { count: formatNumber(activePendingInvites.length) })}
              </div>
              <div className="flex flex-wrap gap-2">
                {activePendingInvites.map((inv) => (
                  <div
                    key={inv.inviteId}
                    className="inline-flex items-center gap-2 bg-white border border-emerald-200 rounded-lg px-2.5 py-1.5"
                  >
                    <span className="font-bold text-slate-800">{inv.fullName}</span>
                    {inv.username && (
                      <span className="font-mono text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded" dir="ltr">
                        @{inv.username}
                      </span>
                    )}
                    <span className="font-mono text-[11px] text-slate-500" dir="ltr">
                      {inv.email}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-bold text-[10px]">
                      {t(ROLE_META[inv.role].labelKey)}
                    </span>
                    {onDeleteInvite && (
                      <button
                        type="button"
                        onClick={() => void onDeleteInvite(inv.inviteId)}
                        className="p-0.5 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                        title={t('usersRoles.cancelInviteTitle')}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-white rounded-xl border border-blue-100 p-3 flex flex-wrap items-center justify-between gap-3 shrink-0 text-xs">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative min-w-[220px] flex-1 max-w-xs">
                <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('usersRoles.searchPlaceholder')}
                  className="w-full ps-9 pe-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>

              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as 'all' | CloudUserRole)}
                className="px-3 py-2 border border-slate-200 rounded-lg font-semibold text-slate-700"
              >
                <option value="all">{t('usersRoles.filterAllRoles')}</option>
                <option value="pending">{t('usersRoles.roles.pending')}</option>
                <option value="admin">{t('usersRoles.roles.admin')}</option>
                <option value="accountant">{t('usersRoles.roles.accountant')}</option>
                <option value="cashier">{t('usersRoles.roles.cashier')}</option>
                <option value="warehouse">{t('usersRoles.roles.warehouse')}</option>
              </select>
            </div>
          </div>

          <div className="flex-1 min-h-0 bg-white rounded-xl border border-blue-100 overflow-auto desktop-scroll">
            <table className="w-full text-start text-xs border-collapse">
              <thead className="sticky top-0 bg-[#F4F8FF] text-slate-600 font-bold border-b border-blue-100">
                <tr>
                  <th className="py-3 px-4 text-start">{t('usersRoles.colFullName')}</th>
                  <th className="py-3 px-4 text-start">{t('usersRoles.colUsername')}</th>
                  <th className="py-3 px-4 text-start">{t('usersRoles.colEmail')}</th>
                  <th className="py-3 px-4 text-start">{t('usersRoles.colRole')}</th>
                  <th className="py-3 px-4 text-center">{t('usersRoles.colStatus')}</th>
                  <th className="py-3 px-4 text-start">{t('usersRoles.colLastLogin')}</th>
                  <th className="py-3 px-4 text-center">{t('usersRoles.colActions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUsers.map((u) => (
                  <tr key={u.uid} className="hover:bg-blue-50/40">
                    <td className="py-3 px-4 font-bold text-slate-900">
                      {u.fullName}
                      {u.uid === currentUserId && (
                        <span className="ms-2 text-[10px] font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-700">
                          {t('usersRoles.currentUserBadge')}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600" dir="ltr">
                      {u.username ? `@${u.username}` : '—'}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-700" dir="ltr">
                      {isInternalEmployeeEmail(u.email) ? t('usersRoles.employeeAccountLabel') : u.email}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap items-center gap-1">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-md border text-[11px] font-bold ${ROLE_META[u.role].badge}`}
                        >
                          {u.customRoleId
                            ? customRoles.find((r) => r.id === u.customRoleId)?.name || t(ROLE_META[u.role].labelKey)
                            : t(ROLE_META[u.role].labelKey)}
                        </span>
                        {!u.deleted && u.role !== 'pending' && hasCustomUserPermissions(u) && (
                          <span className="inline-block px-1.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold">
                            {t('usersRoles.customPermsBadge')}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-center">
                      {u.deleted ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-bold">
                          {t('usersRoles.statusDeleted')}
                        </span>
                      ) : u.role === 'pending' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 font-bold">
                          <Clock className="w-3.5 h-3.5" />
                          {t('usersRoles.statusPending')}
                        </span>
                      ) : u.active ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 font-bold">
                          <UserCheck className="w-3.5 h-3.5" />
                          {t('usersRoles.statusActive')}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 font-bold">
                          <UserX className="w-3.5 h-3.5" />
                          {t('usersRoles.statusDisabled')}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-500 tabular-nums">
                      {u.lastLoginAt ? formatDateTimeArabic(u.lastLoginAt) : '—'}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-center gap-1 flex-wrap">
                        {!u.deleted && u.role === 'pending' && (
                          <button
                            type="button"
                            onClick={() => handleQuickApprove(u, 'cashier')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] cursor-pointer"
                            title={t('usersRoles.quickApproveTitle')}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{t('usersRoles.quickApproveBtn')}</span>
                          </button>
                        )}
                        {!u.deleted && (
                          <>
                            <button
                              type="button"
                              disabled={lockedUsersManagement}
                              onClick={() => openEditModal(u)}
                              className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 disabled:opacity-40 cursor-pointer"
                              title={t('usersRoles.editUserTitle')}
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            {u.uid !== currentUserId && (
                              <>
                                {u.role !== 'pending' && (
                                  <button
                                    type="button"
                                    disabled={lockedUsersManagement || lockedRolePermissions}
                                    onClick={() => setPermsTargetUser(u)}
                                    data-testid={`user-perms-btn-${u.uid}`}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 disabled:opacity-40 cursor-pointer text-[11px] font-bold"
                                    title={t('usersRoles.userPermsBtnTitle')}
                                  >
                                    <Shield className="w-3.5 h-3.5" />
                                    <span>{t('usersRoles.customPermsBadge')}</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={lockedUsersManagement}
                                  onClick={() => void handleForceResetEmployee(u)}
                                  className="p-1.5 rounded-lg text-amber-600 hover:bg-amber-50 disabled:opacity-40 cursor-pointer"
                                  title={t('usersRoles.forceResetTitle')}
                                >
                                  <KeyRound className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  disabled={lockedUsersManagement}
                                  onClick={() => void handleTerminateUserSessions(u)}
                                  className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                                  title={t('usersRoles.terminateSessionsTitle')}
                                >
                                  <LogOut className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  disabled={lockedUsersManagement}
                                  onClick={() => setDeleteTarget(u)}
                                  className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-40 cursor-pointer"
                                  title={t('usersRoles.deleteAccountTitle')}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Role Permissions Matrix */}
      {subTab === 'permissions' && (
        <div className="flex-1 min-h-0 flex flex-col gap-3 text-xs">
          {lockedRolePermissions && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 text-xs text-amber-900 font-bold flex items-center gap-2 shrink-0">
              <Lock className="w-4 h-4 text-amber-700 shrink-0" />
              <span>{t('usersRoles.lockedBannerPerms')}</span>
            </div>
          )}
          <div className="bg-white rounded-xl border border-blue-100 p-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex flex-wrap items-center gap-2">
              {(['admin', 'accountant', 'cashier', 'warehouse'] as UserRole[]).map(
                (r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setSelectedRole(r)}
                    className={`px-3.5 py-2 rounded-lg font-bold border transition-colors cursor-pointer ${
                      selectedRole === r
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-blue-50'
                    }`}
                  >
                    {t(ROLE_META[r].labelKey)}
                  </button>
                )
              )}

              {safeUsers.some((u) => u.uid !== currentUserId && !u.deleted && u.role !== 'pending') && (
                <select
                  defaultValue=""
                  disabled={lockedUsersManagement || lockedRolePermissions}
                  onChange={(e) => {
                    const target = safeUsers.find((u) => u.uid === e.target.value);
                    if (target) setPermsTargetUser(target);
                    e.target.value = '';
                  }}
                  className="px-3 py-2 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-800 font-bold text-xs cursor-pointer disabled:opacity-50"
                >
                  <option value="">{t('usersRoles.pickUserPermsPlaceholder')}</option>
                  {safeUsers
                    .filter((u) => u.uid !== currentUserId && !u.deleted && u.role !== 'pending')
                    .map((u) => (
                      <option key={u.uid} value={u.uid}>
                        {u.fullName} — {t(ROLE_META[u.role].labelKey)}
                      </option>
                    ))}
                </select>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={lockedRolePermissions}
                onClick={() => handleSelectAllForRole(true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 rounded-lg cursor-pointer"
              >
                <CheckSquare className="w-3.5 h-3.5" />
                <span>{t('usersRoles.selectAllBtn')}</span>
              </button>
              <button
                type="button"
                disabled={lockedRolePermissions}
                onClick={handleResetDefaultPerms}
                className="inline-flex items-center gap-1 px-3 py-1.5 font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t('usersRoles.resetRoleDefaultBtn')}</span>
              </button>
              <button
                type="button"
                disabled={lockedRolePermissions}
                onClick={handleSavePermissions}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{t('usersRoles.savePermissionsBtn')}</span>
              </button>
            </div>
          </div>

          {/* Special Permissions & Remember-Me Policy for Selected Role */}
          {(() => {
            const curSpecial: SpecialPermissions =
              specialDraft[selectedRole] || getDefaultSpecialPermissions(selectedRole);
            const updateSpecial = (patch: Partial<SpecialPermissions>) => {
              if (lockedRolePermissions) return;
              setSpecialDraft((prev) => ({
                ...prev,
                [selectedRole]: { ...curSpecial, ...patch },
              }));
            };
            return (
              <div className="bg-white rounded-xl border border-blue-100 p-3.5 space-y-3 shrink-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-extrabold text-slate-900">
                    {t('usersRoles.specialPermsTitle', { role: t(ROLE_META[selectedRole].labelKey) })}
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-1.5 font-bold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rememberDisabledRolesDraft.includes(selectedRole)}
                        disabled={lockedRolePermissions}
                        onChange={(e) => {
                          setRememberDisabledRolesDraft((prev) =>
                            e.target.checked
                              ? Array.from(new Set([...prev, selectedRole]))
                              : prev.filter((r) => r !== selectedRole)
                          );
                        }}
                        className="w-3.5 h-3.5 rounded text-amber-600"
                      />
                      <span>{t('usersRoles.disableRememberRole')}</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 font-bold text-slate-700">
                      <span>{t('usersRoles.rememberDurationLabel')}</span>
                      <input
                        type="number"
                        min={1}
                        max={ownerMaxRememberMeDays}
                        value={rememberDaysDraft}
                        onChange={(e) => setRememberDaysDraft(Number(e.target.value) || 14)}
                        className="w-16 px-2 py-1 border border-slate-200 rounded-lg text-center tabular-nums"
                      />
                      <span className="text-[10px] text-slate-400">
                        {t('usersRoles.rememberMaxHint', { days: formatNumber(ownerMaxRememberMeDays) })}
                      </span>
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2.5 text-[11px]">
                  <label className="flex items-center gap-1.5 p-2 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer font-bold">
                    <input
                      type="checkbox"
                      checked={curSpecial.viewCostPrice}
                      disabled={lockedRolePermissions}
                      onChange={(e) => updateSpecial({ viewCostPrice: e.target.checked })}
                      className="w-3.5 h-3.5 rounded text-blue-600"
                    />
                    <span>{t('usersRoles.permViewCost')}</span>
                  </label>
                  <label className="flex items-center gap-1.5 p-2 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer font-bold">
                    <input
                      type="checkbox"
                      checked={curSpecial.viewProfits}
                      disabled={lockedRolePermissions}
                      onChange={(e) => updateSpecial({ viewProfits: e.target.checked })}
                      className="w-3.5 h-3.5 rounded text-blue-600"
                    />
                    <span>{t('usersRoles.permViewProfits')}</span>
                  </label>
                  <label className="flex items-center gap-1.5 p-2 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer font-bold">
                    <input
                      type="checkbox"
                      checked={curSpecial.editSellPrice}
                      disabled={lockedRolePermissions}
                      onChange={(e) => updateSpecial({ editSellPrice: e.target.checked })}
                      className="w-3.5 h-3.5 rounded text-blue-600"
                    />
                    <span>{t('usersRoles.permEditSellPrice')}</span>
                  </label>
                  <label className="flex items-center gap-1.5 p-2 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer font-bold">
                    <input
                      type="checkbox"
                      checked={curSpecial.deleteInvoice}
                      disabled={lockedRolePermissions}
                      onChange={(e) => updateSpecial({ deleteInvoice: e.target.checked })}
                      className="w-3.5 h-3.5 rounded text-rose-600"
                    />
                    <span>{t('usersRoles.permDeleteInvoice')}</span>
                  </label>
                  <label className="flex items-center gap-1.5 p-2 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer font-bold">
                    <input
                      type="checkbox"
                      checked={curSpecial.sellBelowCost}
                      disabled={lockedRolePermissions}
                      onChange={(e) => updateSpecial({ sellBelowCost: e.target.checked })}
                      className="w-3.5 h-3.5 rounded text-amber-600"
                    />
                    <span>{t('usersRoles.permSellBelowCost')}</span>
                  </label>
                  <label className="flex items-center gap-1.5 p-2 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer font-bold">
                    <input
                      type="checkbox"
                      checked={curSpecial.openCashDrawer}
                      disabled={lockedRolePermissions}
                      onChange={(e) => updateSpecial({ openCashDrawer: e.target.checked })}
                      className="w-3.5 h-3.5 rounded text-emerald-600"
                    />
                    <span>{t('usersRoles.permOpenCashDrawer')}</span>
                  </label>
                  <div className="flex items-center justify-between gap-1.5 p-2 rounded-lg bg-slate-50 border border-slate-200 font-bold">
                    <span>{t('usersRoles.permMaxDiscount')}</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      disabled={lockedRolePermissions}
                      value={curSpecial.maxDiscountPercent}
                      onChange={(e) =>
                        updateSpecial({
                          maxDiscountPercent: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                        })
                      }
                      className="w-12 px-1 py-0.5 border border-slate-300 rounded text-center tabular-nums"
                    />
                  </div>
                </div>

                {/* Custom Roles Quick Create */}
                {onUpdateSecuritySettings && (
                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-600">{t('usersRoles.customRolesLabel')}</span>
                    {customRoles.map((cr) => (
                      <span
                        key={cr.id}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold text-[10px]"
                      >
                        {cr.name}
                        <button
                          type="button"
                          onClick={() => handleDeleteCustomRole(cr.id)}
                          className="hover:text-rose-600 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                    <input
                      type="text"
                      value={newCustomRoleName}
                      onChange={(e) => setNewCustomRoleName(e.target.value)}
                      placeholder={t('usersRoles.customRolePlaceholder')}
                      className="px-2.5 py-1 border border-slate-200 rounded-lg text-[11px]"
                    />
                    <select
                      value={newCustomRoleBase}
                      onChange={(e) => setNewCustomRoleBase(e.target.value as UserRole)}
                      className="px-2 py-1 border border-slate-200 rounded-lg text-[11px]"
                    >
                      <option value="cashier">{t('usersRoles.baseCashier')}</option>
                      <option value="warehouse">{t('usersRoles.baseWarehouse')}</option>
                      <option value="accountant">{t('usersRoles.baseAccountant')}</option>
                    </select>
                    <button
                      type="button"
                      disabled={!newCustomRoleName.trim() || lockedRolePermissions}
                      onClick={handleAddCustomRole}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white font-bold text-[11px] cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>{t('usersRoles.addBtn')}</span>
                    </button>
                  </div>
                )}

                {/* Report Keys Filter */}
                <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-1.5 text-[10px]">
                  <span className="font-bold text-slate-600 me-1">{t('usersRoles.allowedReportsLabel')}</span>
                  {REPORT_KEY_OPTIONS.map((rk) => {
                    const list = curSpecial.allowedReportKeys || [];
                    const checked = list.includes(rk.key);
                    return (
                      <button
                        key={rk.key}
                        type="button"
                        disabled={lockedRolePermissions}
                        onClick={() => {
                          const next = checked
                            ? list.filter((k) => k !== rk.key)
                            : [...list, rk.key];
                          updateSpecial({ allowedReportKeys: next });
                        }}
                        className={`px-2 py-0.5 rounded border font-bold cursor-pointer ${
                          checked
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white text-slate-500 border-slate-200'
                        }`}
                      >
                        {t(`usersRoles.reportKeys.${rk.key}`)}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          <div className="flex-1 min-h-0 bg-white rounded-xl border border-blue-100 overflow-auto desktop-scroll">
            <table className="w-full text-start border-collapse">
              <thead className="sticky top-0 bg-[#F4F8FF] text-slate-700 font-bold border-b border-blue-100">
                <tr>
                  <th className="py-2.5 px-4 text-start">{t('usersRoles.colGroup')}</th>
                  <th className="py-2.5 px-4 text-start">{t('usersRoles.colPage')}</th>
                  <th className="py-2.5 px-3 text-center">{t('usersRoles.colView')}</th>
                  <th className="py-2.5 px-3 text-center">{t('usersRoles.colCreate')}</th>
                  <th className="py-2.5 px-3 text-center">{t('usersRoles.colEdit')}</th>
                  <th className="py-2.5 px-3 text-center">{t('usersRoles.colDelete')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {PAGE_LABELS.map((pg) => {
                  const p = permDraft[selectedRole]?.[pg.id] || {
                    view: false,
                    create: false,
                    edit: false,
                    delete: false,
                  };
                  return (
                    <tr key={pg.id} className="hover:bg-blue-50/40">
                      <td className="py-2.5 px-4 text-slate-500 font-semibold">
                        {t(pg.groupKey)}
                      </td>
                      <td className="py-2.5 px-4 font-bold text-slate-900">
                        {t(pg.labelKey)}
                      </td>
                      {(['view', 'create', 'edit', 'delete'] as const).map((field) => (
                        <td key={field} className="py-2.5 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={p[field]}
                            onChange={() => togglePerm(pg.id, field)}
                            className="w-4 h-4 rounded border-slate-300 text-blue-600 cursor-pointer"
                          />
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Active Sessions */}
      {subTab === 'sessions' && (
        <ActiveSessionsTab
          sessions={sessions}
          currentUserId={currentUserId}
          onTerminateSession={async (sessionId) => {
            await terminateTenantSession(storeId, sessionId, resolvedAdminName);
            onNotify(t('usersRoles.msgSessionTerminated'), 'success');
          }}
          onTerminateAll={async () => {
            const count = await terminateAllEmployeeSessionsInTenant(
              storeId,
              currentUserId,
              resolvedAdminName
            );
            onNotify(t('usersRoles.msgAllSessionsTerminated', { count: formatNumber(count) }), 'success');
          }}
        />
      )}

      {/* Tab 4: Employee Activity Report */}
      {subTab === 'activity' && (
        <EmployeeActivityReportTab
          users={safeUsers}
          invoices={invoices}
          salesReturns={salesReturns}
          treasuryTransactions={treasuryTransactions}
          auditLogs={auditLogs}
          currency={currency}
        />
      )}

      {/* Edit Cloud User Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {t('usersRoles.editModalTitle')}
              </h3>
              <button
                type="button"
                onClick={closeEditModal}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveUser(e)} className="p-5 space-y-3.5 text-xs max-h-[82vh] overflow-y-auto">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {isInternalEmployeeEmail(editingUser.email) ? t('usersRoles.accountTypeLabel') : t('usersRoles.googleEmailLabel')}
                </label>
                <input
                  type="text"
                  readOnly
                  dir="ltr"
                  value={formatUserIdentityLabel(editingUser)}
                  className="w-full px-3 py-2 border border-slate-200 bg-slate-50 rounded-lg font-mono text-start text-slate-600"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">{t('usersRoles.phoneLabel')}</label>
                <input
                  type="tel"
                  dir="ltr"
                  value={formPhone}
                  onChange={(e) => setFormPhone(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono text-left focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">{t('usersRoles.fullNameLabel')}</label>
                <input
                  type="text"
                  required
                  value={formFullName}
                  onChange={(e) => setFormFullName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {t('usersRoles.usernameLabel')}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  placeholder="ahmed.ali"
                  value={formUsername}
                  onChange={(e) => setFormUsername(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono text-left focus:outline-none focus:border-blue-500"
                />
                <p className="text-[10px] text-slate-500 mt-1">
                  {t('usersRoles.usernameHint')}
                </p>
              </div>

              {/* Password Management (Firebase Auth — never stored in Firestore) */}
              {(() => {
                const isSelf = isCurrentFirebaseAuthUser(editingUser.uid, editingUser.email);
                const hasOwnPwd = isSelf && currentFirebaseUserHasPasswordProvider();
                return (
                  <div className="rounded-xl border border-blue-100 bg-slate-50/80 p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="font-bold text-slate-800 inline-flex items-center gap-1.5">
                        <KeyRound className="w-3.5 h-3.5 text-blue-600" />
                        <span>
                          {isSelf
                            ? hasOwnPwd
                              ? t('usersRoles.pwdChangeSelf')
                              : t('usersRoles.pwdSetSelf')
                            : t('usersRoles.pwdOtherLabel')}
                        </span>
                      </label>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <input
                          type={showFormPassword ? 'text' : 'password'}
                          dir="ltr"
                          autoComplete="new-password"
                          minLength={6}
                          placeholder="••••••••"
                          value={formPassword}
                          onChange={(e) => setFormPassword(e.target.value)}
                          className="w-full pl-9 pr-3 py-2 border border-slate-200 bg-white rounded-lg font-mono text-left focus:outline-none focus:border-blue-500"
                        />
                        <button
                          type="button"
                          onClick={() => setShowFormPassword((v) => !v)}
                          className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                          title={showFormPassword ? t('usersRoles.hidePassword') : t('usersRoles.showPassword')}
                        >
                          {showFormPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                      <button
                        type="button"
                        disabled={passwordBusy || !formPassword}
                        onClick={() => void handleApplyPasswordAction()}
                        className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold whitespace-nowrap cursor-pointer"
                      >
                        {passwordBusy ? '...' : isSelf ? t('usersRoles.savePasswordBtn') : t('usersRoles.activatePasswordBtn')}
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={passwordBusy}
                      onClick={() => void handleSendResetLink()}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-blue-200 bg-white hover:bg-blue-50 disabled:opacity-50 text-blue-700 font-bold cursor-pointer"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>{t('usersRoles.sendResetLinkBtn')}</span>
                    </button>

                    <p className="text-[10px] text-slate-500 leading-4">
                      {isSelf ? t('usersRoles.pwdHintSelf') : t('usersRoles.pwdHintOther')}
                    </p>

                    {passwordFeedback && (
                      <div
                        className={`rounded-lg border px-3 py-2 text-[11px] font-semibold leading-5 ${
                          passwordFeedback.type === 'success'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : 'bg-rose-50 border-rose-200 text-rose-800'
                        }`}
                      >
                        {passwordFeedback.message}
                      </div>
                    )}
                  </div>
                );
              })()}

              <div>
                <label className="block font-bold text-slate-700 mb-1">{t('usersRoles.jobRoleLabel')}</label>
                <select
                  disabled={editingUser.uid === currentUserId}
                  value={formRole}
                  onChange={(e) => setFormRole(e.target.value as CloudUserRole)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500 disabled:bg-slate-50"
                >
                  <option value="admin">{t('usersRoles.roles.admin')}</option>
                  <option value="accountant">{t('usersRoles.roles.accountant')}</option>
                  <option value="cashier">{t('usersRoles.roles.cashier')}</option>
                  <option value="warehouse">{t('usersRoles.roles.warehouse')}</option>
                  <option value="pending">{t('usersRoles.roles.pending')}</option>
                </select>
              </div>

              {editingUser.uid !== currentUserId && (
                <div className="rounded-xl border border-slate-200 p-3 space-y-2.5 bg-slate-50/60">
                  <label className="inline-flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formActive}
                      onChange={(e) => setFormActive(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-blue-600"
                    />
                    <span>{t('usersRoles.activeCheckboxLabel')}</span>
                  </label>

                  <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formRememberDisabled}
                      onChange={(e) => setFormRememberDisabled(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-amber-600"
                    />
                    <span>{t('usersRoles.disableRememberUser')}</span>
                  </label>

                  <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formWorkHoursEnabled}
                      onChange={(e) => setFormWorkHoursEnabled(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-indigo-600"
                    />
                    <span>{t('usersRoles.workHoursLabel')}</span>
                  </label>
                  {formWorkHoursEnabled && (
                    <div className="grid grid-cols-2 gap-2 ps-6">
                      <input
                        type="time"
                        value={formWorkStart}
                        onChange={(e) => setFormWorkStart(e.target.value)}
                        className="px-2 py-1 border border-slate-200 bg-white rounded-lg"
                      />
                      <input
                        type="time"
                        value={formWorkEnd}
                        onChange={(e) => setFormWorkEnd(e.target.value)}
                        className="px-2 py-1 border border-slate-200 bg-white rounded-lg"
                      />
                    </div>
                  )}

                  {/* Per-Employee Special Permission Overrides */}
                  <div className="pt-2 border-t border-slate-200 space-y-1.5">
                    <div className="font-bold text-slate-800 text-[11px]">
                      {t('usersRoles.overridesTitle')}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                      {(
                        [
                          ['viewCostPrice', 'usersRoles.overrideViewCost'],
                          ['viewProfits', 'usersRoles.overrideViewProfits'],
                          ['editSellPrice', 'usersRoles.overrideEditSellPrice'],
                          ['deleteInvoice', 'usersRoles.overrideDeleteInvoice'],
                          ['sellBelowCost', 'usersRoles.overrideSellBelowCost'],
                          ['openCashDrawer', 'usersRoles.overrideOpenDrawer'],
                        ] as const
                      ).map(([k, lblKey]) => (
                        <label key={k} className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={
                              formSpecialOverrides[k] ??
                              (specialDraft[(formRole === 'pending' ? 'cashier' : formRole)] ||
                                getDefaultSpecialPermissions('cashier'))[k]
                            }
                            onChange={(e) =>
                              setFormSpecialOverrides((prev) => ({
                                ...prev,
                                [k]: e.target.checked,
                              }))
                            }
                            className="w-3.5 h-3.5 rounded text-blue-600"
                          />
                          <span>{t(lblKey)}</span>
                        </label>
                      ))}
                    </div>
                    <button
                      type="button"
                      disabled={lockedRolePermissions}
                      onClick={() => {
                        const target = editingUser;
                        closeEditModal();
                        setPermsTargetUser(target);
                      }}
                      className="mt-2 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-50 text-indigo-800 font-bold text-[11px] cursor-pointer"
                    >
                      <Shield className="w-3.5 h-3.5" />
                      <span>
                        {t('usersRoles.openUserPermsFromEdit', { name: editingUser.fullName })}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={closeEditModal}
                  className="px-4 py-2 font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  {t('usersRoles.cancelBtn')}
                </button>
                <button
                  type="submit"
                  disabled={passwordBusy}
                  className="px-5 py-2 font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {passwordBusy ? t('usersRoles.savingBtn') : t('usersRoles.saveEditBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {inviteModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-blue-100 shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F4F8FF] border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {t('usersRoles.inviteModalTitle')}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setInviteModalOpen(false);
                  setInvitePassword('');
                  setShowInvitePassword(false);
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleInviteSubmit(e)} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {t('usersRoles.inviteGoogleEmail')}
                </label>
                <input
                  type="email"
                  required
                  dir="ltr"
                  placeholder="name@gmail.com"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono text-left focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">{t('usersRoles.inviteOptionalName')}</label>
                <input
                  type="text"
                  placeholder={t('usersRoles.inviteNamePlaceholder')}
                  value={inviteFullName}
                  onChange={(e) => setInviteFullName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {t('usersRoles.usernameLabel')}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  placeholder="ahmed.ali"
                  value={inviteUsername}
                  onChange={(e) => setInviteUsername(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono text-left focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {t('usersRoles.inviteTempPassword')}
                </label>
                <div className="relative">
                  <input
                    type={showInvitePassword ? 'text' : 'password'}
                    dir="ltr"
                    autoComplete="new-password"
                    minLength={6}
                    placeholder="••••••••"
                    value={invitePassword}
                    onChange={(e) => setInvitePassword(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg font-mono text-left focus:outline-none focus:border-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowInvitePassword((v) => !v)}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    title={showInvitePassword ? t('usersRoles.hidePassword') : t('usersRoles.showPassword')}
                  >
                    {showInvitePassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
                <p className="text-[10px] text-slate-500 mt-1">
                  {t('usersRoles.invitePasswordHint')}
                </p>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">{t('usersRoles.jobRoleLabel')}</label>
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                >
                  <option value="admin">{t('usersRoles.roleAdminFull')}</option>
                  <option value="accountant">{t('usersRoles.roles.accountant')}</option>
                  <option value="cashier">{t('usersRoles.roles.cashier')}</option>
                  <option value="warehouse">{t('usersRoles.roles.warehouse')}</option>
                </select>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setInviteModalOpen(false);
                    setInvitePassword('');
                    setShowInvitePassword(false);
                  }}
                  className="px-4 py-2 font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  {t('usersRoles.cancelBtn')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                >
                  {t('usersRoles.inviteSubmitBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <CreateEmployeeModal
        open={createEmpOpen}
        actorRole={currentUserRole}
        branches={branches}
        warehouses={warehouses}
        customRoles={customRoles}
        currentDeviceId={currentDeviceId}
        onClose={() => setCreateEmpOpen(false)}
        onSubmit={handleCreateEmployeeSubmit}
      />

      <CredentialsCopyModal
        data={credentialsModalData}
        onClose={() => setCredentialsModalData(null)}
        onNotify={onNotify}
      />

      {permsTargetUser && (
        <UserPermissionsModal
          user={permsTargetUser}
          allUsers={safeUsers}
          pages={PAGE_LABELS}
          rolePermissions={rolePermissions}
          roleSpecialPermissions={roleSpecialPermissions}
          customRoles={customRoles}
          roleLabelKeys={Object.fromEntries(
            Object.entries(ROLE_META).map(([k, v]) => [k, v.labelKey])
          ) as Record<CloudUserRole, string>}
          onClose={() => setPermsTargetUser(null)}
          onSave={handleSaveUserCustomPermissions}
          onNotify={onNotify}
        />
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={t('usersRoles.deleteModalTitle')}
        message={t('usersRoles.deleteModalMessage', { name: deleteTarget?.fullName || '' })}
        confirmLabel={t('usersRoles.deleteConfirmBtn')}
        onConfirm={() => {
          if (deleteTarget) {
            void softDeleteTenantEmployee(deleteTarget.uid, storeId, resolvedAdminName)
              .then(async () => {
                if (await purgeTenantEmployee(deleteTarget.uid)) {
                  onNotify(t('usersRoles.msgEmployeeDeleted', { name: deleteTarget.fullName }), 'success');
                } else {
                  onNotify(
                    `تم إيقاف ${deleteTarget.fullName} وإخفاؤه، لكن حساب الدخول ما زال في Firebase (دالة الحذف غير متاحة).`,
                    'error'
                  );
                }
              })
              .catch(() => {
                onDeleteUser(deleteTarget.uid);
              });
            setDeleteTarget(null);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
