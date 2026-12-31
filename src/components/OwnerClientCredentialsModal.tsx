import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  MessageCircle,
  Power,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  UserCog,
  X,
} from 'lucide-react';
import { SaaSClientRecord } from '../types/marketing';
import {
  ProvisionedClientAccount,
  TenantLifecycleData,
} from '../types/phase25';
import { CloudUser } from '../types/store';
import {
  buildClientShopUrl,
  buildTwoStepCredentialWhatsAppMessages,
  cascadeEmailChangeToBoundCodes,
  validateUniqueEmailAcrossClients,
  validateUniqueUsernameInTenant,
} from '../utils/phase33OwnerHelpers';
import {
  createProvisionedAccountRecord,
  generateStrongTempPassword,
} from '../utils/tenantLifecycle';
import {
  saveBoundRenewalCode,
  saveProvisionedAccount,
} from '../services/tenantLifecycleSync';
import {
  terminateEmployeeSessions,
  updateTenantEmployee,
} from '../services/employeeAuthService';
import {
  sendUserPasswordResetLink,
  setClientPasswordInFirebase,
} from '../services/userPasswordService';

export interface CredentialTargetUser {
  kind: 'provisioned' | 'cloud';
  id: string;
  tenantId: string;
  fullName: string;
  username: string;
  email: string;
  active: boolean;
  lockedUntil?: string;
  rawProvisioned?: ProvisionedClientAccount;
  rawCloud?: CloudUser;
}

interface OwnerClientCredentialsModalProps {
  client: SaaSClientRecord;
  allClients: SaaSClientRecord[];
  cloudUsers: CloudUser[];
  lifecycleData: TenantLifecycleData;
  actorName: string;
  initialTarget?: CredentialTargetUser | null;
  onUpdateLifecycleData: (next: TenantLifecycleData) => void;
  onSaveClient: (
    updatedClient: SaaSClientRecord,
    auditAction: string,
    auditDetails: string
  ) => Promise<void>;
  onAppendAudit: (action: string, target: string, details: string) => Promise<void>;
  onRequestOwnerReauth?: (
    actionTitle: string,
    actionDescription: string,
    onConfirmed: () => Promise<void> | void
  ) => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
  onClose: () => void;
}

export const OwnerClientCredentialsModal: React.FC<OwnerClientCredentialsModalProps> = ({
  client,
  allClients,
  cloudUsers,
  lifecycleData,
  actorName,
  initialTarget,
  onUpdateLifecycleData,
  onSaveClient,
  onAppendAudit,
  onRequestOwnerReauth,
  onNotify,
  onClose,
}) => {
  const allTargets = useMemo<CredentialTargetUser[]>(() => {
    const list: CredentialTargetUser[] = [];
    for (const a of lifecycleData.provisionedAccounts) {
      if (a.tenantId === client.id) {
        list.push({
          kind: 'provisioned',
          id: a.id,
          tenantId: a.tenantId,
          fullName: a.fullName,
          username: a.username,
          email: a.email,
          active: a.active,
          lockedUntil: a.lockedUntil,
          rawProvisioned: a,
        });
      }
    }
    for (const u of cloudUsers) {
      if (!u.deleted && (u.tenantId || 'main_store') === client.id) {
        list.push({
          kind: 'cloud',
          id: u.uid,
          tenantId: u.tenantId || client.id,
          fullName: u.fullName,
          username: u.username || u.email.split('@')[0] || 'user',
          email: u.email,
          active: u.active,
          rawCloud: u,
        });
      }
    }
    return list;
  }, [lifecycleData.provisionedAccounts, cloudUsers, client.id]);

  const [selectedId, setSelectedId] = useState<string>(
    initialTarget?.id || allTargets[0]?.id || ''
  );
  const selected = useMemo<CredentialTargetUser | null>(
    () =>
      allTargets.find((t) => t.id === selectedId) ||
      initialTarget ||
      allTargets[0] ||
      null,
    [allTargets, selectedId, initialTarget]
  );

  const [newUsername, setNewUsername] = useState(selected?.username || '');
  const [newEmail, setNewEmail] = useState(selected?.email || client.email || '');
  const [customPassword, setCustomPassword] = useState('');
  const [showCustomPassword, setShowCustomPassword] = useState(false);
  const [forceChangeOnNextLogin, setForceChangeOnNextLogin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [oneTimeReveal, setOneTimeReveal] = useState<{
    username: string;
    email: string;
    tempPassword: string;
  } | null>(null);

  const runWithReauth = (
    title: string,
    description: string,
    fn: () => Promise<void>
  ) => {
    if (onRequestOwnerReauth) {
      onRequestOwnerReauth(title, description, fn);
    } else {
      void fn();
    }
  };

  const selectUser = (t: CredentialTargetUser) => {
    setSelectedId(t.id);
    setNewUsername(t.username);
    setNewEmail(t.email);
    setCustomPassword('');
    setShowCustomPassword(false);
    setOneTimeReveal(null);
  };

  const handleRenameUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const check = validateUniqueUsernameInTenant({
      username: newUsername,
      tenantId: client.id,
      currentId: selected.id,
      provisionedAccounts: lifecycleData.provisionedAccounts,
      cloudUsers,
    });
    if (!check.ok) {
      onNotify(check.error || 'اسم المستخدم غير صالح.', 'error');
      return;
    }
    const oldUsername = selected.username;
    runWithReauth(
      'تغيير اسم المستخدم',
      `سيتم تغيير اسم المستخدم للحساب (${selected.fullName}) من "@${oldUsername}" إلى "@${check.normalized}".`,
      async () => {
        setBusy(true);
        try {
          const nowIso = new Date().toISOString();
          if (selected.kind === 'provisioned' && selected.rawProvisioned) {
            const next = await saveProvisionedAccount({
              ...selected.rawProvisioned,
              username: check.normalized,
              credentialsUpdatedBySupportAt: nowIso,
              sessionVersion: (selected.rawProvisioned.sessionVersion || 1) + 1,
              updatedAt: nowIso,
            });
            onUpdateLifecycleData(next);
          } else if (selected.kind === 'cloud') {
            await updateTenantEmployee(selected.id, {
              username: check.normalized,
              sessionRevokedBefore: nowIso,
            });
          }
          await onSaveClient(
            { ...client, credentialsUpdatedBySupportAt: nowIso, updatedAt: nowIso },
            'client_username_changed',
            `تغيير اسم المستخدم للحساب (${selected.id}) داخل "${client.storeName}" من "@${oldUsername}" إلى "@${check.normalized}" — سجل العمليات يحتفظ بالاسم القديم.`
          );
          onNotify(`تم تغيير اسم المستخدم إلى @${check.normalized} بنجاح.`, 'success');
        } finally {
          setBusy(false);
        }
      }
    );
  };

  const handleChangeEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const check = validateUniqueEmailAcrossClients({
      email: newEmail,
      currentClientId: client.id,
      currentAccountId: selected.id,
      allClients,
      provisionedAccounts: lifecycleData.provisionedAccounts,
      cloudUsers,
    });
    if (!check.ok) {
      onNotify(check.error || 'البريد الإلكتروني غير صالح.', 'error');
      return;
    }
    const oldEmail = selected.email;
    runWithReauth(
      'تغيير البريد الإلكتروني للعميل',
      `سيتم تغيير البريد من (${oldEmail}) إلى (${check.normalized}) وتحديث الأكواد المرتبطة وإنهاء الجلسات القديمة.`,
      async () => {
        setBusy(true);
        try {
          const nowIso = new Date().toISOString();
          let updatedLifecycle = lifecycleData;

          if (selected.kind === 'provisioned' && selected.rawProvisioned) {
            updatedLifecycle = await saveProvisionedAccount({
              ...selected.rawProvisioned,
              email: check.normalized,
              credentialsUpdatedBySupportAt: nowIso,
              sessionVersion: (selected.rawProvisioned.sessionVersion || 1) + 1,
              updatedAt: nowIso,
            });
          } else if (selected.kind === 'cloud') {
            await terminateEmployeeSessions(client.id, selected.id, actorName).catch(
              () => undefined
            );
            await updateTenantEmployee(selected.id, {
              sessionRevokedBefore: nowIso,
            });
          }

          // Cascade email update to all unused bound renewal codes for this tenant
          const cascaded = cascadeEmailChangeToBoundCodes(
            updatedLifecycle.boundCodes,
            client.id,
            oldEmail,
            check.normalized
          );
          for (const code of cascaded.updatedCodes) {
            if (code.boundEmail === check.normalized && code.status === 'generated') {
              updatedLifecycle = await saveBoundRenewalCode(code);
            }
          }
          onUpdateLifecycleData(updatedLifecycle);

          const isManagerEmail =
            (client.email || '').trim().toLowerCase() === oldEmail.trim().toLowerCase();
          await onSaveClient(
            {
              ...client,
              email: isManagerEmail ? check.normalized : client.email,
              credentialsUpdatedBySupportAt: nowIso,
              updatedAt: nowIso,
            },
            'client_email_changed',
            `تغيير البريد للحساب (${selected.id}) داخل "${client.storeName}" من (${oldEmail}) إلى (${check.normalized}) — تحديث ${cascaded.changedCount} كود تفعيل مرتبط وإنهاء الجلسات القديمة.`
          );
          onNotify(
            `تم تحديث البريد الإلكتروني وربط ${cascaded.changedCount} كود تجديد وإنهاء الجلسات القديمة. (تحديث Firebase Auth يحتاج Cloud Function على خطة Blaze).`,
            'success'
          );
        } finally {
          setBusy(false);
        }
      }
    );
  };

  const applyPasswordToRecordAndFirebase = async (
    plainPassword: string,
    mustChange: boolean,
    auditAction: string
  ) => {
    if (!selected) return;
    setBusy(true);
    try {
      const nowIso = new Date().toISOString();

      // 1) Sync directly with Firebase Authentication (Cloud Function updateUser, or create if missing)
      const fbRes = await setClientPasswordInFirebase({
        tenantId: selected.tenantId,
        email: selected.email,
        newPassword: plainPassword,
        targetUid: selected.kind === 'cloud' ? selected.id : undefined,
        fullName: selected.fullName,
        username: selected.username,
        role:
          selected.rawProvisioned?.role ||
          (selected.rawCloud?.role && selected.rawCloud.role !== 'pending'
            ? selected.rawCloud.role
            : 'admin'),
        mustChangePassword: mustChange,
      });

      // 2) Update Firestore metadata / hashed provisioned record (never stores plaintext password)
      if (selected.kind === 'provisioned' && selected.rawProvisioned) {
        const res = await createProvisionedAccountRecord({
          tenantId: selected.tenantId,
          email: selected.email,
          username: selected.username,
          fullName: selected.fullName,
          role: selected.rawProvisioned.role,
          plainTempPassword: plainPassword,
          existingTenantAccountsCount: 0,
          maxUsers: 999,
          createdBy: actorName,
        });
        if (!res.ok || !res.account) {
          onNotify(res.errorMessage || 'تعذر حفظ بيانات كلمة المرور.', 'error');
          return;
        }
        const next = await saveProvisionedAccount({
          ...selected.rawProvisioned,
          tempPasswordSalt: res.account.tempPasswordSalt,
          tempPasswordHash: res.account.tempPasswordHash,
          tempPasswordIterations: res.account.tempPasswordIterations,
          mustChangePassword: mustChange,
          credentialsUpdatedBySupportAt: nowIso,
          sessionVersion: (selected.rawProvisioned.sessionVersion || 1) + 1,
          updatedAt: nowIso,
        });
        onUpdateLifecycleData(next);
      } else {
        await updateTenantEmployee(selected.id, {
          mustChangePassword: mustChange,
          sessionRevokedBefore: nowIso,
        }).catch(() => undefined);
      }

      setOneTimeReveal({
        username: selected.username,
        email: selected.email,
        tempPassword: plainPassword,
      });
      setCustomPassword('');
      setShowCustomPassword(false);

      await onSaveClient(
        { ...client, credentialsUpdatedBySupportAt: nowIso, updatedAt: nowIso },
        auditAction,
        `${auditAction === 'client_password_set_custom' ? 'ضبط كلمة مرور مخصصة' : 'إعادة تعيين كلمة مرور مؤقتة'} للحساب (${selected.id} / ${selected.email}) داخل "${client.storeName}" — ${
          fbRes.syncedAuth
            ? 'متزامنة مباشرةً مع Firebase Authentication'
            : 'تعذر تحديث Firebase Auth تلقائياً (دون حفظ كلمة المرور نصاً)'
        }.`
      );

      if (fbRes.syncedAuth) {
        onNotify(fbRes.message, 'success');
      } else {
        onNotify(fbRes.message, 'info');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSetCustomPassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const pwd = customPassword.trim();
    if (pwd.length < 6) {
      onNotify('كلمة المرور يجب أن تكون 6 أحرف على الأقل.', 'error');
      return;
    }
    runWithReauth(
      'ضبط كلمة المرور في Firebase',
      `سيتم ضبط كلمة المرور الجديدة للحساب (${selected.fullName} / ${selected.email}) ومزامنتها مع Firebase Authentication وإنهاء الجلسات القديمة.`,
      () =>
        applyPasswordToRecordAndFirebase(
          pwd,
          forceChangeOnNextLogin,
          'client_password_set_custom'
        )
    );
  };

  const handleResetTempPassword = () => {
    if (!selected) return;
    runWithReauth(
      'إعادة تعيين كلمة المرور المؤقتة',
      `سيتم توليد كلمة مرور مؤقتة قوية تظهر مرة واحدة فقط للحساب (${selected.fullName}) ومزامنتها مع Firebase Authentication وإجباره على تغييرها عند أول دخول.`,
      () =>
        applyPasswordToRecordAndFirebase(
          generateStrongTempPassword(12),
          true,
          'client_password_reset_temp'
        )
    );
  };

  const handleSendResetLink = () => {
    if (!selected) return;
    runWithReauth(
      'إرسال رابط إعادة تعيين كلمة المرور',
      `سيتم إرسال رابط رسمي إلى البريد (${selected.email}) لتعيين كلمة مرور جديدة.`,
      async () => {
        setBusy(true);
        try {
          const res = await sendUserPasswordResetLink(selected.email);
          if (res.ok) {
            await onAppendAudit(
              'client_password_reset_link',
              selected.email,
              `إرسال رابط إعادة تعيين كلمة المرور إلى ${selected.email} (${client.storeName})`
            );
            onNotify(res.message, 'success');
          } else {
            onNotify(res.message, 'error');
          }
        } finally {
          setBusy(false);
        }
      }
    );
  };

  const handleToggleActive = () => {
    if (!selected) return;
    const nextActive = !selected.active;
    runWithReauth(
      nextActive ? 'تفعيل حساب المستخدم' : 'تعطيل حساب المستخدم',
      `سيتم ${nextActive ? 'تفعيل' : 'تعطيل'} حساب (${selected.fullName}) ${nextActive ? '' : 'وإنهاء جلساته فوراً'}.`,
      async () => {
        const nowIso = new Date().toISOString();
        if (selected.kind === 'provisioned' && selected.rawProvisioned) {
          const next = await saveProvisionedAccount({
            ...selected.rawProvisioned,
            active: nextActive,
            sessionVersion: (selected.rawProvisioned.sessionVersion || 1) + 1,
            updatedAt: nowIso,
          });
          onUpdateLifecycleData(next);
        } else {
          await updateTenantEmployee(selected.id, {
            active: nextActive,
            sessionRevokedBefore: nextActive ? undefined : nowIso,
          });
        }
        await onAppendAudit(
          nextActive ? 'client_user_enabled' : 'client_user_disabled',
          selected.email,
          `${nextActive ? 'تفعيل' : 'تعطيل'} حساب "${selected.fullName}" داخل "${client.storeName}"`
        );
        onNotify(nextActive ? 'تم تفعيل الحساب بنجاح.' : 'تم تعطيل الحساب وإنهاء جلساته.', 'info');
      }
    );
  };

  const handleTerminateSessions = () => {
    if (!selected) return;
    runWithReauth(
      'إنهاء جميع الجلسات',
      `سيتم تسجيل خروج (${selected.fullName}) من جميع الأجهزة فوراً.`,
      async () => {
        const nowIso = new Date().toISOString();
        if (selected.kind === 'provisioned' && selected.rawProvisioned) {
          const next = await saveProvisionedAccount({
            ...selected.rawProvisioned,
            sessionVersion: (selected.rawProvisioned.sessionVersion || 1) + 1,
            updatedAt: nowIso,
          });
          onUpdateLifecycleData(next);
        } else {
          await terminateEmployeeSessions(client.id, selected.id, actorName).catch(() => undefined);
          await updateTenantEmployee(selected.id, { sessionRevokedBefore: nowIso });
        }
        await onAppendAudit(
          'client_sessions_terminated',
          selected.email,
          `إنهاء جميع جلسات "${selected.fullName}" داخل "${client.storeName}"`
        );
        onNotify('تم إنهاء جميع جلسات المستخدم بنجاح.', 'success');
      }
    );
  };

  const handleUnlockAccount = () => {
    if (!selected) return;
    runWithReauth(
      'فك قفل الحساب',
      `سيتم مسح عداد المحاولات الفاشلة وفك القفل المؤقت للحساب (${selected.fullName}).`,
      async () => {
        const nowIso = new Date().toISOString();
        if (selected.kind === 'provisioned' && selected.rawProvisioned) {
          const next = await saveProvisionedAccount({
            ...selected.rawProvisioned,
            failedLoginAttempts: 0,
            lockedUntil: undefined,
            updatedAt: nowIso,
          });
          onUpdateLifecycleData(next);
        }
        await onAppendAudit(
          'client_user_unlocked',
          selected.email,
          `فك قفل المحاولات الفاشلة للحساب "${selected.fullName}" داخل "${client.storeName}"`
        );
        onNotify('تم فك قفل الحساب ويمكنه المحاولة الآن.', 'success');
      }
    );
  };

  const shopUrl = buildClientShopUrl(client.id);
  const waMessages = oneTimeReveal
    ? buildTwoStepCredentialWhatsAppMessages({
        storeName: client.storeName,
        shopUrl,
        username: oneTimeReveal.username,
        email: oneTimeReveal.email,
        tempPassword: oneTimeReveal.tempPassword,
        phone: client.whatsapp || client.phone,
      })
    : null;

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label={`إدارة بيانات دخول ${client.storeName}`}
      className="fixed inset-0 z-[106] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[92vh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <UserCog className="w-4 h-4 text-indigo-600" />
              <span className="truncate">إدارة بيانات الدخول: {client.storeName}</span>
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5">
              <Lock className="w-3 h-3 text-emerald-600" />
              <span>كل عملية تتطلب إعادة تأكيد هوية المالك ولا تُخزّن كلمات المرور كنص واضح أبداً.</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {/* User selector if multiple users */}
          {allTargets.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {allTargets.map((t) => (
                <button
                  key={`${t.kind}-${t.id}`}
                  type="button"
                  onClick={() => selectUser(t)}
                  className={`px-3 py-1.5 rounded-xl border font-bold cursor-pointer transition ${
                    selected?.id === t.id
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {t.fullName} (@{t.username})
                </button>
              ))}
            </div>
          )}

          {!selected ? (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-slate-500 space-y-2">
              <AlertTriangle className="w-8 h-8 mx-auto text-amber-500" />
              <div className="font-bold">لا توجد حسابات دخول مسجلة لهذا العميل بعد.</div>
              <p>أنشئ حساب المدير الأول من تبويب «حساب الدخول» داخل ملف العميل.</p>
            </div>
          ) : (
            <>
              {/* One-time reveal password box with TWO separate WhatsApp messages */}
              {oneTimeReveal && waMessages && (
                <div className="rounded-xl border-2 border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="font-black text-sm text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>كلمة المرور المؤقتة (تظهر لمرة واحدة فقط!)</span>
                      </h4>
                      <p className="text-[11px] text-emerald-800 dark:text-emerald-300 mt-0.5">
                        أرسل الرابط واسم المستخدم في رسالة أولى، وكلمة المرور المؤقتة في رسالة ثانية منفصلة لمزيد من الأمان.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setOneTimeReveal(null)}
                      className="text-emerald-800 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div dir="ltr" className="bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 rounded-xl p-3 font-mono text-sm flex items-center justify-between gap-2">
                    <span className="font-black text-emerald-700 dark:text-emerald-300 select-all">
                      {oneTimeReveal.tempPassword}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(oneTimeReveal.tempPassword).catch(() => {});
                        onNotify('تم نسخ كلمة المرور المؤقتة.', 'success');
                      }}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-sans font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>نسخ</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <a
                      href={waMessages.hrefOne}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>رسالة واتساب 1 (الرابط + اسم المستخدم)</span>
                    </a>
                    <a
                      href={waMessages.hrefTwo}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>رسالة واتساب 2 (الباسورد المؤقت)</span>
                    </a>
                  </div>
                </div>
              )}

              {/* Server-side Admin SDK transparency note */}
              <div className="rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 p-3 text-[11px] text-blue-900 dark:text-blue-200 flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-blue-600" />
                <div>
                  <strong>ملاحظة تقنية:</strong> لتحديث كلمة مرور حساب موجود أو تغيير البريد أو حذف الحساب مباشرة داخل Firebase Auth، يلزم نشر دوال السحابة (<span dir="ltr" className="font-mono">setClientUserPassword</span> و<span dir="ltr" className="font-mono">deleteClientAndAuthAccount</span>) على خطة Blaze. أما الحسابات الجديدة غير المسجّلة بعد في Auth فتُنشأ تلقائياً فوراً، كما يعمل زر <strong>إرسال رابط إعادة تعيين للبريد</strong> دائماً بدون Blaze.
                </div>
              </div>

              {/* 1. Change Username */}
              <form
                onSubmit={handleRenameUsername}
                className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-2.5"
              >
                <div className="font-extrabold text-slate-900 dark:text-white">
                  تغيير اسم المستخدم (فريد داخل العميل)
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    dir="ltr"
                    required
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    placeholder="username"
                    data-testid="cred-username-input"
                    className="flex-1 min-w-[180px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    data-testid="cred-save-username-btn"
                    className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-indigo-600 text-white font-bold cursor-pointer"
                  >
                    حفظ اسم المستخدم
                  </button>
                </div>
              </form>

              {/* 2. Change Email */}
              <form
                onSubmit={handleChangeEmail}
                className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-2.5"
              >
                <div className="font-extrabold text-slate-900 dark:text-white">
                  تغيير البريد الإلكتروني (فريد على مستوى المنصة + تحديث الأكواد المرتبطة)
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="email"
                    dir="ltr"
                    required
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="new@example.com"
                    data-testid="cred-email-input"
                    className="flex-1 min-w-[220px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    data-testid="cred-save-email-btn"
                    className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
                  >
                    تغيير البريد الإلكتروني
                  </button>
                </div>
              </form>

              {/* 3. Password & Security Quick Actions */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-3">
                <div className="font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>كلمة المرور والتحكم في الحساب والجلسات</span>
                </div>

                {/* Direct custom password set/reset form synced to Firebase Auth */}
                <form
                  onSubmit={handleSetCustomPassword}
                  className="rounded-xl bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/70 p-3 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <label className="font-extrabold text-emerald-900 dark:text-emerald-200">
                      ضبط كلمة مرور جديدة مباشرةً (تُسمّع في Firebase Auth)
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setCustomPassword(generateStrongTempPassword(10));
                        setShowCustomPassword(true);
                      }}
                      className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
                    >
                      توليد كلمة قوية
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-[200px]">
                      <input
                        type={showCustomPassword ? 'text' : 'password'}
                        dir="ltr"
                        required
                        minLength={6}
                        value={customPassword}
                        onChange={(e) => setCustomPassword(e.target.value)}
                        placeholder="أدخل كلمة مرور (6 أحرف على الأقل)"
                        data-testid="cred-custom-password-input"
                        className="w-full rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-800 px-3 py-2 pl-9 font-mono text-right"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCustomPassword((p) => !p)}
                        aria-label={showCustomPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700 cursor-pointer"
                      >
                        {showCustomPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      data-testid="cred-save-custom-password-btn"
                      className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>حفظ في Firebase</span>
                    </button>
                  </div>
                  <label className="flex items-center gap-2 text-[11px] font-semibold text-emerald-900/90 dark:text-emerald-200/90 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={forceChangeOnNextLogin}
                      onChange={(e) => setForceChangeOnNextLogin(e.target.checked)}
                      className="w-3.5 h-3.5 accent-emerald-600 rounded"
                    />
                    <span>إجبار العميل على تغيير كلمة المرور عند تسجيل الدخول القادم</span>
                  </label>
                </form>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    data-testid="cred-reset-temp-password-btn"
                    onClick={handleResetTempPassword}
                    className="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <KeyRound className="w-4 h-4" />
                    <span>توليد كلمة مرور مؤقتة (مرة واحدة)</span>
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSendResetLink}
                    className="px-3.5 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800 font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Mail className="w-4 h-4" />
                    <span>إرسال رابط إعادة تعيين للبريد</span>
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleToggleActive}
                    className={`px-3.5 py-2.5 rounded-xl font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer border ${
                      selected.active
                        ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-200 dark:border-rose-800'
                        : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
                    }`}
                  >
                    <Power className="w-4 h-4" />
                    <span>{selected.active ? 'تعطيل الحساب' : 'تفعيل الحساب'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleTerminateSessions}
                    className="px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>إنهاء كل الجلسات النشطة</span>
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleUnlockAccount}
                    className="sm:col-span-2 px-3.5 py-2.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 dark:bg-blue-950/40 dark:text-blue-200 dark:border-blue-800 font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Unlock className="w-4 h-4" />
                    <span>فتح الحساب (مسح قفل المحاولات الفاشلة)</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
