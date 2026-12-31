import { User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocFromCache,
  getDocs,
  limit,
  onSnapshot,
  onSnapshotsInSync,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  DocumentData,
} from 'firebase/firestore';
import {
  isOwnerEmail,
  isVerifiedOwnerIdentity,
  OWNER_EMAIL,
} from '../config/ownerConfig';
import { INITIAL_STORE_STATE } from '../data/seedData';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  AuditLogEntry,
  CashierShift,
  ChequeRecord,
  CloudUser,
  Customer,
  CustomerProject,
  CustomerSpecialPrice,
  DailyClosing,
  DeliveryOrder,
  DisbursementRecord,
  Employee,
  EmployeeAttendanceRecord,
  Expense,
  HeldInvoice,
  InstallmentPlan,
  Invoice,
  JournalEntry,
  OnlineOrder,
  Partner,
  PartnerWithdrawal,
  PaymentRecord,
  PriceChangeLog,
  Product,
  ProfitDistribution,
  PublicCatalogProduct,
  PublicCatalogStore,
  PurchaseInvoice,
  PurchaseOrder,
  PurchaseReturn,
  Quotation,
  ReceiptVoucher,
  SalesReturn,
  SharePricePoint,
  StockAdjustment,
  StockTransfer,
  StocktakeSession,
  StoreState,
  TreasuryTransaction,
  UserInvite,
  UserRole,
  Warehouse,
  WarrantyClaim,
  WarrantyRecord,
} from '../types/store';
import { getActiveStoreId, LIVE_STORE_ID } from '../utils/appEnvironment';
import { buildPublicCatalogItems, buildPublicCatalogStore } from '../utils/phase9';
import { roundMoney, roundQuantity } from '../utils/rounding';

export const STORE_ID = LIVE_STORE_ID;
export const BOOTSTRAP_ADMIN_EMAIL = OWNER_EMAIL;
export const BOOTSTRAP_ADMIN_EMAILS = [OWNER_EMAIL];

export function emailToInviteId(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
}

export const SUBCOLLECTION_KEYS = [
  'products',
  'invoices',
  'heldInvoices',
  'salesReturns',
  'quotations',
  'cheques',
  'installmentPlans',
  'purchaseOrders',
  'cashierShifts',
  'partnerWithdrawals',
  'customers',
  'payments',
  'receiptVouchers',
  'employees',
  'disbursements',
  'stockTransfers',
  'stocktakes',
  'stockAdjustments',
  'expenses',
  'purchaseInvoices',
  'purchaseReturns',
  'treasuryTransactions',
  'dailyClosings',
  'auditLogs',
  'partners',
  'profitDistributions',
  'sharePriceHistory',
  'journalEntries',
  'customerProjects',
  'deliveries',
  'priceChangeLogs',
  'customerSpecialPrices',
  'employeeAttendance',
  'warranties',
  'warrantyClaims',
] as const;

export type SubcollectionKey = (typeof SUBCOLLECTION_KEYS)[number];

const WORKSPACE_FIELDS = [
  'settings',
  'treasuryOpeningBalance',
  'ownerName',
  'ownerShares',
  'ownerDistributedProfits',
  'otherLiabilities',
  'invoiceTemplates',
  'activeInvoiceTemplateId',
  'rolePermissions',
  'warehouses',
  'warehouseStocks',
  'branches',
  'activeBranchId',
  'chartOfAccounts',
  'nextInvoiceNumber',
  'nextPurchaseNumber',
  'nextReturnNumber',
  'nextSalesReturnNumber',
  'nextQuotationNumber',
  'nextPurchaseOrderNumber',
  'nextShiftNumber',
  'nextInstallmentPlanNumber',
  'nextWithdrawalNumber',
  'nextReceiptNumber',
  'nextDisbursementNumber',
  'nextTransferNumber',
  'nextStocktakeNumber',
  'nextAdjustmentNumber',
  'nextJournalNumber',
  'nextDeliveryNumber',
  'nextWarrantyClaimNumber',
  'nextOnlineOrderNumber',
  'lastSavedAt',
] as const;

const SYSTEM_META_FIELDS = new Set([
  'storeId',
  'ownerUid',
  'seeded',
  'syncedCreatedAt',
  'syncedUpdatedAt',
]);

function stripUndefinedDeep<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

function clampString(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  return val.length > maxLen ? val.slice(0, maxLen) : val;
}

function sanitizeDocId(raw: string, fallbackPrefix: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_');
  if (cleaned.length >= 1 && cleaned.length <= 128) return cleaned;
  return `${fallbackPrefix}-${Date.now()}`;
}

function sanitizeEntityDoc<T extends { id: string }>(
  col: SubcollectionKey,
  item: T
): Record<string, unknown> {
  const copy = stripUndefinedDeep({ ...item }) as Record<string, unknown>;
  copy.id = sanitizeDocId(String(copy.id || ''), col.slice(0, 4));

  if (col === 'products') {
    copy.name = clampString(copy.name, 200, 'صنف') || 'صنف';
    copy.barcode = clampString(copy.barcode, 64, '');
    copy.unit = clampString(copy.unit, 40, 'قطعة') || 'قطعة';
    if (typeof copy.subCategory === 'string') {
      copy.subCategory = clampString(copy.subCategory, 100, '');
    }
    if (typeof copy.location === 'string') {
      copy.location = clampString(copy.location, 120, '');
    }
    if (typeof copy.imageUrl === 'string') {
      copy.imageUrl = clampString(copy.imageUrl, 240000, '');
    }
  } else if (col === 'auditLogs') {
    copy.actor = clampString(copy.actor, 120, 'النظام') || 'النظام';
    copy.action = clampString(copy.action, 40, 'update') || 'update';
    copy.entity = clampString(copy.entity, 100, 'النظام') || 'النظام';
    copy.details = clampString(copy.details, 600, 'عملية') || 'عملية';
  } else if (col === 'customers') {
    copy.name = clampString(copy.name, 160, 'عميل') || 'عميل';
    copy.phone = clampString(copy.phone, 40, '');
    if (typeof copy.address === 'string') {
      copy.address = clampString(copy.address, 300, '');
    }
    if (typeof copy.taxNumber === 'string') {
      copy.taxNumber = clampString(copy.taxNumber, 40, '');
    }
    if (typeof copy.commercialRegister === 'string') {
      copy.commercialRegister = clampString(copy.commercialRegister, 40, '');
    }
    if (typeof copy.nationalId === 'string') {
      copy.nationalId = clampString(copy.nationalId, 30, '');
    }
  } else if (col === 'invoices') {
    copy.customerName = clampString(copy.customerName, 160, 'عميل نقدي') || 'عميل نقدي';
    copy.cashierName = clampString(copy.cashierName, 120, 'الكاشير') || 'الكاشير';
    if (typeof copy.notes === 'string') copy.notes = clampString(copy.notes, 500, '');
    if (typeof copy.eInvoiceUuid === 'string') copy.eInvoiceUuid = clampString(copy.eInvoiceUuid, 128, '');
    if (typeof copy.eInvoiceQrPayload === 'string') {
      copy.eInvoiceQrPayload = clampString(copy.eInvoiceQrPayload, 2000, '');
    }
    if (typeof copy.customerTaxNumber === 'string') {
      copy.customerTaxNumber = clampString(copy.customerTaxNumber, 40, '');
    }
  } else if (col === 'expenses') {
    copy.title = clampString(copy.title, 200, 'مصروف') || 'مصروف';
    if (typeof copy.note === 'string') copy.note = clampString(copy.note, 500, '');
    if (typeof copy.accountCode === 'string') copy.accountCode = clampString(copy.accountCode, 64, '');
  } else if (col === 'treasuryTransactions') {
    copy.title = clampString(copy.title, 240, 'حركة خزينة') || 'حركة خزينة';
    copy.actor = clampString(copy.actor, 120, 'النظام') || 'النظام';
    if (typeof copy.reference === 'string') {
      copy.reference = clampString(copy.reference, 80, '');
    }
    if (typeof copy.accountCode === 'string') {
      copy.accountCode = clampString(copy.accountCode, 64, '');
    }
    if (typeof copy.notes === 'string') copy.notes = clampString(copy.notes, 500, '');
  } else if (col === 'salesReturns') {
    copy.customerName = clampString(copy.customerName, 160, 'عميل نقدي') || 'عميل نقدي';
    copy.reason = clampString(copy.reason, 400, '');
    copy.createdBy = clampString(copy.createdBy, 120, 'النظام') || 'النظام';
  } else if (col === 'quotations') {
    copy.customerName = clampString(copy.customerName, 160, 'عميل') || 'عميل';
    copy.createdBy = clampString(copy.createdBy, 120, 'النظام') || 'النظام';
    if (typeof copy.customerPhone === 'string') copy.customerPhone = clampString(copy.customerPhone, 40, '');
    if (typeof copy.notes === 'string') copy.notes = clampString(copy.notes, 500, '');
  } else if (col === 'cheques') {
    copy.chequeNumber = clampString(copy.chequeNumber, 80, 'CHQ') || 'CHQ';
    copy.bankName = clampString(copy.bankName, 120, 'بنك') || 'بنك';
    copy.partyName = clampString(copy.partyName, 160, 'طرف') || 'طرف';
    copy.createdBy = clampString(copy.createdBy, 120, 'النظام') || 'النظام';
    if (typeof copy.notes === 'string') copy.notes = clampString(copy.notes, 500, '');
  } else if (col === 'installmentPlans') {
    copy.customerName = clampString(copy.customerName, 160, 'عميل') || 'عميل';
    copy.createdBy = clampString(copy.createdBy, 120, 'النظام') || 'النظام';
    if (typeof copy.notes === 'string') copy.notes = clampString(copy.notes, 500, '');
  } else if (col === 'purchaseOrders') {
    copy.supplierName = clampString(copy.supplierName, 160, 'مورد') || 'مورد';
    copy.createdBy = clampString(copy.createdBy, 120, 'النظام') || 'النظام';
    if (typeof copy.notes === 'string') copy.notes = clampString(copy.notes, 500, '');
  } else if (col === 'cashierShifts') {
    copy.cashierName = clampString(copy.cashierName, 120, 'الكاشير') || 'الكاشير';
    if (typeof copy.note === 'string') copy.note = clampString(copy.note, 400, '');
  } else if (col === 'partnerWithdrawals') {
    copy.personName = clampString(copy.personName, 160, 'المالك') || 'المالك';
    copy.createdBy = clampString(copy.createdBy, 120, 'النظام') || 'النظام';
    if (typeof copy.note === 'string') copy.note = clampString(copy.note, 400, '');
    if (typeof copy.sharesReduced === 'number') copy.sharesReduced = roundQuantity(copy.sharesReduced);
  } else if (col === 'purchaseReturns') {
    copy.supplierName = clampString(copy.supplierName, 160, 'مورد') || 'مورد';
    copy.reason = clampString(copy.reason, 400, '');
    copy.createdBy = clampString(copy.createdBy, 120, 'النظام') || 'النظام';
    if (typeof copy.inventoryCostDelta === 'number') {
      copy.inventoryCostDelta = roundMoney(copy.inventoryCostDelta);
    }
  } else if (col === 'journalEntries') {
    copy.description = clampString(copy.description, 300, 'قيد يومي') || 'قيد يومي';
    copy.createdBy = clampString(copy.createdBy, 120, 'النظام') || 'النظام';
    copy.sourceType = clampString(copy.sourceType, 40, 'opening') || 'opening';
    copy.sourceId = clampString(copy.sourceId, 128, 'sys') || 'sys';
    copy.totalDebit = roundMoney(Number(copy.totalDebit) || 0);
    copy.totalCredit = roundMoney(Number(copy.totalCredit) || 0);
  } else if (col === 'customerProjects') {
    copy.customerName = clampString(copy.customerName, 160, 'عميل') || 'عميل';
    copy.name = clampString(copy.name, 160, 'مشروع') || 'مشروع';
    copy.location = clampString(copy.location, 240, '');
    if (typeof copy.notes === 'string') copy.notes = clampString(copy.notes, 500, '');
  } else if (col === 'deliveries') {
    copy.customerName = clampString(copy.customerName, 160, 'عميل') || 'عميل';
    copy.address = clampString(copy.address, 300, 'العنوان') || 'العنوان';
    copy.driverName = clampString(copy.driverName, 120, 'سائق') || 'سائق';
    copy.createdBy = clampString(copy.createdBy, 120, 'النظام') || 'النظام';
    if (typeof copy.notes === 'string') copy.notes = clampString(copy.notes, 500, '');
    if (typeof copy.signatureDataUrl === 'string') {
      copy.signatureDataUrl = clampString(copy.signatureDataUrl, 150000, '');
    }
  } else if (col === 'priceChangeLogs') {
    copy.scopeLabel = clampString(copy.scopeLabel, 160, 'تعديل') || 'تعديل';
    copy.summary = clampString(copy.summary, 400, 'تعديل أسعار') || 'تعديل أسعار';
    copy.actor = clampString(copy.actor, 120, 'النظام') || 'النظام';
  } else if (col === 'customerSpecialPrices') {
    copy.customerName = clampString(copy.customerName, 160, 'عميل') || 'عميل';
    copy.productName = clampString(copy.productName, 200, 'صنف') || 'صنف';
    if (typeof copy.notes === 'string') copy.notes = clampString(copy.notes, 300, '');
  } else if (col === 'employeeAttendance') {
    copy.employeeName = clampString(copy.employeeName, 120, 'موظف') || 'موظف';
    if (typeof copy.note === 'string') copy.note = clampString(copy.note, 300, '');
  } else if (col === 'warranties') {
    copy.productName = clampString(copy.productName, 200, 'صنف') || 'صنف';
    copy.customerName = clampString(copy.customerName, 160, 'عميل') || 'عميل';
    if (typeof copy.serialNumber === 'string') copy.serialNumber = clampString(copy.serialNumber, 120, '');
  } else if (col === 'warrantyClaims') {
    copy.productName = clampString(copy.productName, 200, 'صنف') || 'صنف';
    copy.customerName = clampString(copy.customerName, 160, 'عميل') || 'عميل';
    copy.issueDescription = clampString(copy.issueDescription, 600, 'فحص') || 'فحص';
    copy.createdBy = clampString(copy.createdBy, 120, 'النظام') || 'النظام';
    if (typeof copy.resolutionNote === 'string') copy.resolutionNote = clampString(copy.resolutionNote, 500, '');
  }

  return copy;
}

function buildWorkspacePayload(state: StoreState, ownerUid: string): Record<string, unknown> {
  const safeSettings = {
    ...state.settings,
    logoUrl:
      typeof state.settings.logoUrl === 'string'
        ? clampString(state.settings.logoUrl, 200000, '')
        : undefined,
  };

  return stripUndefinedDeep({
    storeId: getActiveStoreId(),
    ownerUid,
    seeded: true,
    settings: safeSettings,
    treasuryOpeningBalance: Number(state.treasuryOpeningBalance) || 0,
    ownerName: clampString(state.ownerName, 120, 'المالك') || 'المالك',
    ownerShares: Number.isFinite(Number(state.ownerShares)) ? Math.max(0, Number(state.ownerShares)) : 1000,
    ownerDistributedProfits: Number(state.ownerDistributedProfits) || 0,
    otherLiabilities: Number(state.otherLiabilities) || 0,
    invoiceTemplates: (state.invoiceTemplates || []).slice(0, 30),
    activeInvoiceTemplateId: clampString(state.activeInvoiceTemplateId, 128, 'tpl-a4') || 'tpl-a4',
    rolePermissions: state.rolePermissions,
    warehouses: (state.warehouses || []).slice(0, 30),
    warehouseStocks: state.warehouseStocks || {},
    branches: (state.branches || []).slice(0, 30),
    activeBranchId: clampString(state.activeBranchId, 128, 'all') || 'all',
    chartOfAccounts: (state.chartOfAccounts || []).slice(0, 120),
    nextInvoiceNumber: Number(state.nextInvoiceNumber) || 1,
    nextPurchaseNumber: Number(state.nextPurchaseNumber) || 1,
    nextReturnNumber: Number(state.nextReturnNumber) || 1,
    nextSalesReturnNumber: Number(state.nextSalesReturnNumber) || 1,
    nextQuotationNumber: Number(state.nextQuotationNumber) || 1,
    nextPurchaseOrderNumber: Number(state.nextPurchaseOrderNumber) || 1,
    nextShiftNumber: Number(state.nextShiftNumber) || 1,
    nextInstallmentPlanNumber: Number(state.nextInstallmentPlanNumber) || 1,
    nextWithdrawalNumber: Number(state.nextWithdrawalNumber) || 1,
    nextReceiptNumber: Number(state.nextReceiptNumber) || 1,
    nextDisbursementNumber: Number(state.nextDisbursementNumber) || 1,
    nextTransferNumber: Number(state.nextTransferNumber) || 1,
    nextStocktakeNumber: Number(state.nextStocktakeNumber) || 1,
    nextAdjustmentNumber: Number(state.nextAdjustmentNumber) || 1,
    nextJournalNumber: Number(state.nextJournalNumber) || 1,
    nextDeliveryNumber: Number(state.nextDeliveryNumber) || 101,
    nextWarrantyClaimNumber: Number(state.nextWarrantyClaimNumber) || 101,
    nextOnlineOrderNumber: Number(state.nextOnlineOrderNumber) || 101,
    lastSavedAt: clampString(state.lastSavedAt || new Date().toISOString(), 64),
  });
}

function stripSystemMeta<T extends object = Record<string, unknown>>(docData: DocumentData): T {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(docData)) {
    if (!SYSTEM_META_FIELDS.has(k)) {
      clean[k] = v;
    }
  }
  return clean as T;
}

function sortCollection(col: SubcollectionKey, items: Record<string, unknown>[]): unknown[] {
  const arr = [...items];
  switch (col) {
    case 'invoices':
      return arr.sort((a, b) =>
        String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
      );
    case 'auditLogs':
      return arr.sort((a, b) =>
        String(b.timestamp || '').localeCompare(String(a.timestamp || ''))
      );
    case 'cashierShifts':
      return arr.sort((a, b) =>
        String(b.openedAt || '').localeCompare(String(a.openedAt || ''))
      );
    case 'cheques':
      return arr.sort((a, b) =>
        String(a.dueDate || '').localeCompare(String(b.dueDate || ''))
      );
    case 'installmentPlans':
      return arr.sort((a, b) =>
        String(b.startDate || '').localeCompare(String(a.startDate || ''))
      );
    case 'sharePriceHistory':
      return arr.sort((a, b) =>
        String(a.date || '').localeCompare(String(b.date || ''))
      );
    case 'deliveries':
    case 'warranties':
    case 'customerProjects':
      return arr.sort((a, b) =>
        String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
      );
    case 'warrantyClaims':
      return arr.sort((a, b) =>
        String(b.openedAt || '').localeCompare(String(a.openedAt || ''))
      );
    case 'treasuryTransactions':
    case 'dailyClosings':
    case 'expenses':
    case 'purchaseInvoices':
    case 'purchaseReturns':
    case 'salesReturns':
    case 'quotations':
    case 'purchaseOrders':
    case 'partnerWithdrawals':
    case 'receiptVouchers':
    case 'disbursements':
    case 'payments':
    case 'stockTransfers':
    case 'stocktakes':
    case 'stockAdjustments':
    case 'profitDistributions':
    case 'journalEntries':
    case 'priceChangeLogs':
    case 'employeeAttendance':
      return arr.sort((a, b) =>
        String(b.date || '').localeCompare(String(a.date || ''))
      );
    default:
      return arr;
  }
}

export function normalizeCloudUser(data: DocumentData): CloudUser {
  return {
    uid: String(data.uid || ''),
    email: String(data.email || ''),
    username:
      typeof data.username === 'string' && data.username.trim()
        ? data.username.trim().toLowerCase()
        : undefined,
    fullName: String(data.fullName || 'مستخدم'),
    role: (data.role as CloudUser['role']) || 'pending',
    active: Boolean(data.active),
    photoUrl: typeof data.photoUrl === 'string' ? data.photoUrl : undefined,
    lastLoginAt: typeof data.lastLoginAt === 'string' ? data.lastLoginAt : undefined,
    tenantId: typeof data.tenantId === 'string' && data.tenantId.trim() ? data.tenantId.trim() : undefined,
    phone: typeof data.phone === 'string' ? data.phone : undefined,
    allowedBranchIds: Array.isArray(data.allowedBranchIds) ? (data.allowedBranchIds as string[]) : undefined,
    allowedWarehouseIds: Array.isArray(data.allowedWarehouseIds) ? (data.allowedWarehouseIds as string[]) : undefined,
    customRoleId: typeof data.customRoleId === 'string' && data.customRoleId ? data.customRoleId : undefined,
    specialPermissions:
      data.specialPermissions && typeof data.specialPermissions === 'object'
        ? (data.specialPermissions as CloudUser['specialPermissions'])
        : undefined,
    permissionOverrides:
      data.permissionOverrides && typeof data.permissionOverrides === 'object'
        ? (data.permissionOverrides as CloudUser['permissionOverrides'])
        : undefined,
    mustChangePassword: Boolean(data.mustChangePassword),
    allowedDeviceIds: Array.isArray(data.allowedDeviceIds) ? (data.allowedDeviceIds as string[]) : undefined,
    allowedWorkHours:
      data.allowedWorkHours && typeof data.allowedWorkHours === 'object'
        ? (data.allowedWorkHours as CloudUser['allowedWorkHours'])
        : undefined,
    rememberMeDisabled: Boolean(data.rememberMeDisabled),
    sessionRevokedBefore:
      typeof data.sessionRevokedBefore === 'string' ? data.sessionRevokedBefore : undefined,
    deleted: Boolean(data.deleted),
    deletedAt: typeof data.deletedAt === 'string' ? data.deletedAt : undefined,
    createdByUid: typeof data.createdByUid === 'string' ? data.createdByUid : undefined,
    createdAtIso: typeof data.createdAtIso === 'string' ? data.createdAtIso : undefined,
  };
}

export function isTransientFirestoreConnectionError(err: unknown): boolean {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code || '').toLowerCase()
      : '';
  const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
  if (code === 'permission-denied' || msg.includes('missing or insufficient permissions')) {
    return false;
  }
  return (
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    msg.includes('the client is offline') ||
    msg.includes('could not reach cloud firestore') ||
    msg.includes("didn't respond") ||
    msg.includes('failed to get document because the client is offline') ||
    msg.includes('network')
  );
}

function withConnectionTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`FIRESTORE_TIMEOUT:${label}`));
    }, ms);
    promise.then(
      (res) => {
        clearTimeout(timer);
        resolve(res);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export async function ensureCloudUserProfile(
  firebaseUser: FirebaseUser
): Promise<CloudUser> {
  const uid = firebaseUser.uid;
  const userPath = `users/${uid}`;
  const ref = doc(db, 'users', uid);

  const email = (firebaseUser.email || '').trim().slice(0, 200);
  const rawDisplay = (firebaseUser.displayName || '').trim();
  const fullName = (
    rawDisplay ||
    email.split('@')[0] ||
    'مستخدم المتجر'
  ).slice(0, 120);
  const photoUrl = firebaseUser.photoURL
    ? firebaseUser.photoURL.slice(0, 512)
    : undefined;
  const nowIso = new Date().toISOString();
  const isBootstrap =
    BOOTSTRAP_ADMIN_EMAILS.includes(email.toLowerCase()) &&
    firebaseUser.emailVerified === true;

  let existingSnap;
  try {
    existingSnap = await withConnectionTimeout(getDoc(ref), 9000, 'user_get');
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (isTransientFirestoreConnectionError(err) || msg.startsWith('FIRESTORE_TIMEOUT:')) {
      try {
        existingSnap = await getDocFromCache(ref);
      } catch {
        throw new Error('FIRESTORE_OFFLINE_NO_CACHE');
      }
    } else {
      handleFirestoreError(err, OperationType.GET, userPath);
    }
  }

  const isPermissionDeniedError = (err: unknown): boolean => {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code?: unknown }).code || '').toLowerCase()
        : '';
    const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
    return code === 'permission-denied' || msg.includes('missing or insufficient permissions');
  };

  if (!existingSnap.exists()) {
    const baseProfile: Record<string, unknown> = {
      uid,
      email,
      fullName,
      lastLoginAt: nowIso,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (photoUrl) {
      baseProfile.photoUrl = photoUrl;
    }

    let createdRole: CloudUser['role'] = isBootstrap ? 'admin' : 'pending';
    let createdActive = isBootstrap;

    if (isBootstrap) {
      try {
        await withConnectionTimeout(
          setDoc(ref, { ...baseProfile, role: 'admin', active: true }),
          9000,
          'user_create'
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (isTransientFirestoreConnectionError(err) || msg.startsWith('FIRESTORE_TIMEOUT:')) {
          throw new Error('FIRESTORE_OFFLINE_NO_CACHE');
        }
        handleFirestoreError(err, OperationType.CREATE, userPath);
      }
    } else {
      // 1) Check if an admin pre-invited this verified email via /invites/{inviteId}
      let invitedRole: UserRole | null = null;
      let invitedFullName = fullName;
      if (firebaseUser.emailVerified === true && email) {
        const inviteId = emailToInviteId(email);
        if (inviteId) {
          try {
            const inviteSnap = await withConnectionTimeout(
              getDoc(doc(db, 'invites', inviteId)),
              6000,
              'invite_get'
            );
            if (inviteSnap.exists()) {
              const inv = inviteSnap.data();
              const invEmail = String(inv.email || '').trim().toLowerCase();
              const invRole = String(inv.role || '');
              if (
                inv.active === true &&
                invEmail === email.toLowerCase() &&
                (invRole === 'admin' ||
                  invRole === 'accountant' ||
                  invRole === 'cashier' ||
                  invRole === 'warehouse')
              ) {
                invitedRole = invRole as UserRole;
                if (typeof inv.fullName === 'string' && inv.fullName.trim()) {
                  invitedFullName = inv.fullName.trim().slice(0, 120);
                }
              }
            }
          } catch {
            // ignore missing/unreachable invite and proceed with normal claim/pending flow
          }
        }
      }

      if (invitedRole) {
        try {
          await withConnectionTimeout(
            setDoc(ref, {
              ...baseProfile,
              fullName: invitedFullName,
              role: invitedRole,
              active: true,
            }),
            9000,
            'user_create_invited'
          );
          createdRole = invitedRole;
          createdActive = true;
        } catch (invErr) {
          if (!isPermissionDeniedError(invErr)) {
            const msg = invErr instanceof Error ? invErr.message : '';
            if (
              isTransientFirestoreConnectionError(invErr) ||
              msg.startsWith('FIRESTORE_TIMEOUT:')
            ) {
              throw new Error('FIRESTORE_OFFLINE_NO_CACHE');
            }
            handleFirestoreError(invErr, OperationType.CREATE, userPath);
          }
        }
      }

      // 2) Phase 25 Strict Allowlist: Do NOT auto-grant admin to unregistered Google accounts.
      // Any email not in BOOTSTRAP_ADMIN_EMAILS and without an active /invites record stays pending/inactive.
      if (createdRole === 'pending') {
        try {
          await withConnectionTimeout(
            setDoc(ref, { ...baseProfile, role: 'pending', active: false }),
            9000,
            'user_create_pending'
          );
          createdRole = 'pending';
          createdActive = false;
        } catch (pendingErr) {
          const pMsg = pendingErr instanceof Error ? pendingErr.message : '';
          if (
            isTransientFirestoreConnectionError(pendingErr) ||
            pMsg.startsWith('FIRESTORE_TIMEOUT:')
          ) {
            throw new Error('FIRESTORE_OFFLINE_NO_CACHE');
          }
          handleFirestoreError(pendingErr, OperationType.CREATE, userPath);
        }
      }
    }

    return {
      uid,
      email,
      fullName,
      role: createdRole,
      active: createdActive,
      photoUrl,
      lastLoginAt: nowIso,
    };
  }

  const existingData = existingSnap.data();
  const needsBootstrapUpgrade =
    isBootstrap &&
    (existingData.role !== 'admin' ||
      existingData.active !== true ||
      !existingData.uid ||
      !existingData.createdAt ||
      !existingData.fullName);
  const canTryInitialClaimOnPending =
    !isBootstrap && existingData.role === 'pending';

  const updatePayload: Record<string, unknown> = {
    fullName: existingData.fullName || fullName,
    lastLoginAt: nowIso,
    updatedAt: serverTimestamp(),
  };
  if (photoUrl) {
    updatePayload.photoUrl = photoUrl;
  }
  if (needsBootstrapUpgrade) {
    updatePayload.role = 'admin';
    updatePayload.active = true;
  }

  let resolvedRole: CloudUser['role'] = isBootstrap
    ? 'admin'
    : ((existingData.role as CloudUser['role']) || 'pending');
  let resolvedActive = isBootstrap ? true : Boolean(existingData.active);

  if (needsBootstrapUpgrade) {
    try {
      const hasRequiredImmutableFields =
        Boolean(existingData.uid) &&
        Boolean(existingData.email) &&
        Boolean(existingData.createdAt);
      if (hasRequiredImmutableFields) {
        await withConnectionTimeout(updateDoc(ref, updatePayload), 9000, 'user_bootstrap_upgrade');
      } else {
        await withConnectionTimeout(
          setDoc(ref, {
            uid,
            email: String(existingData.email || email),
            fullName: existingData.fullName || fullName,
            role: 'admin',
            active: true,
            ...(photoUrl ? { photoUrl } : {}),
            lastLoginAt: nowIso,
            createdAt: existingData.createdAt || serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
          9000,
          'user_bootstrap_repair'
        );
      }
    } catch (err) {
      if (!isTransientFirestoreConnectionError(err)) {
        console.warn('Bootstrap upgrade warning:', err);
      }
    }
  } else if (canTryInitialClaimOnPending) {
    let upgradedViaInvite = false;
    if (firebaseUser.emailVerified === true && email) {
      const inviteId = emailToInviteId(email);
      if (inviteId) {
        try {
          const inviteSnap = await withConnectionTimeout(
            getDoc(doc(db, 'invites', inviteId)),
            6000,
            'invite_get_pending'
          );
          if (inviteSnap.exists()) {
            const inv = inviteSnap.data();
            const invEmail = String(inv.email || '').trim().toLowerCase();
            const invRole = String(inv.role || '');
            if (
              inv.active === true &&
              invEmail === email.toLowerCase() &&
              (invRole === 'admin' ||
                invRole === 'accountant' ||
                invRole === 'cashier' ||
                invRole === 'warehouse')
            ) {
              await withConnectionTimeout(
                updateDoc(ref, { ...updatePayload, role: invRole, active: true }),
                9000,
                'user_invite_upgrade'
              );
              resolvedRole = invRole as UserRole;
              resolvedActive = true;
              upgradedViaInvite = true;
            }
          }
        } catch {
          // fall through to initial claim attempt
        }
      }
    }
    if (!upgradedViaInvite) {
      // Phase 25 Strict Allowlist: never auto-promote pending users to admin on login.
      void updateDoc(ref, updatePayload).catch(() => undefined);
    }
  } else {
    // Non-blocking profile touch so offline or slow networks never hang login
    void updateDoc(ref, updatePayload).catch((err) => {
      if (!isTransientFirestoreConnectionError(err)) {
        console.warn('Non-fatal profile refresh warning:', err);
      }
    });
  }

  const normalizedExisting = normalizeCloudUser({
    ...existingData,
    uid,
    email: String(existingData.email || email),
    fullName: existingData.fullName || fullName,
    role: resolvedRole,
    active: resolvedActive,
    photoUrl: photoUrl || (existingData.photoUrl as string | undefined),
    lastLoginAt: nowIso,
  });
  return normalizedExisting;
}

export function subscribeCurrentUserProfile(
  uid: string,
  onProfile: (user: CloudUser | null) => void,
  onError?: (err: unknown) => void
): () => void {
  const userPath = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) {
        onProfile(null);
      } else {
        const raw = snap.data();
        const normalized = normalizeCloudUser(raw);
        const fbUser = auth.currentUser;
        const isCurrentVerifiedOwner = Boolean(
          fbUser &&
            fbUser.uid === uid &&
            isVerifiedOwnerIdentity(fbUser.email, fbUser.emailVerified)
        );
        if (isCurrentVerifiedOwner) {
          onProfile({
            ...normalized,
            uid,
            email: normalized.email || fbUser?.email || OWNER_EMAIL,
            fullName:
              (typeof raw.fullName === 'string' && raw.fullName.trim()) ||
              fbUser?.displayName ||
              (fbUser?.email || OWNER_EMAIL).split('@')[0] ||
              'المالك',
            role: 'admin',
            active: true,
          });
        } else {
          onProfile(normalized);
        }
      }
    },
    (err) => {
      if (onError) {
        onError(err);
      } else {
        console.warn(`Profile snapshot error (${userPath}):`, err);
      }
    }
  );
}

export function subscribeCloudUsers(
  onUsers: (users: CloudUser[]) => void,
  tenantId?: string
): () => void {
  const usersPath = 'users';
  const currentIsOwner = isVerifiedOwnerIdentity(
    auth.currentUser?.email,
    auth.currentUser?.emailVerified
  );
  const scopeTenant = tenantId || getActiveStoreId();
  const q = currentIsOwner
    ? query(collection(db, usersPath), limit(100))
    : query(collection(db, usersPath), where('email', '!=', OWNER_EMAIL), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => normalizeCloudUser(d.data()))
        .filter((u) => {
          if (currentIsOwner) return true;
          if (isOwnerEmail(u.email)) return false;
          const userTenant = u.tenantId || 'main_store';
          return userTenant === scopeTenant;
        });
      onUsers(list);
    },
    (err) => {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (code !== 'permission-denied') {
        console.warn(`Users list snapshot error (${usersPath}):`, err);
      }
    }
  );
}

export function subscribeUserInvites(
  onInvites: (invites: UserInvite[]) => void
): () => void {
  const q = query(
    collection(db, 'invites'),
    where('storeId', '==', STORE_ID),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: UserInvite[] = snap.docs.map((d) => {
        const data = d.data();
        const rawRole = String(data.role || 'cashier');
        const role: UserRole =
          rawRole === 'admin' ||
          rawRole === 'accountant' ||
          rawRole === 'cashier' ||
          rawRole === 'warehouse'
            ? rawRole
            : 'cashier';
        return {
          inviteId: String(data.inviteId || d.id),
          email: String(data.email || ''),
          username:
            typeof data.username === 'string' && data.username.trim()
              ? data.username.trim().toLowerCase()
              : undefined,
          fullName: String(data.fullName || 'مستخدم مدعو'),
          role,
          active: data.active !== false,
          invitedBy: String(data.invitedBy || ''),
        };
      });
      onInvites(list);
    },
    (err) => console.warn('Invites list snapshot error:', err)
  );
}

export async function upsertUserInvite(payload: {
  email: string;
  username?: string;
  fullName: string;
  role: UserRole;
}): Promise<UserInvite> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('يجب تسجيل الدخول كمدير لإضافة دعوة مستخدم.');
  }
  const cleanEmail = payload.email.trim().toLowerCase().slice(0, 200);
  const inviteId = emailToInviteId(cleanEmail);
  if (!cleanEmail || !cleanEmail.includes('@') || !inviteId) {
    throw new Error('يرجى إدخال بريد إلكتروني صحيح.');
  }
  const cleanName = clampString(
    payload.fullName || cleanEmail.split('@')[0],
    120,
    'مستخدم مدعو'
  );
  const cleanUsername = payload.username
    ? payload.username.trim().toLowerCase().replace(/\s+/g, '').slice(0, 32)
    : undefined;
  const inviteRef = doc(db, 'invites', inviteId);
  const invitePath = `invites/${inviteId}`;
  try {
    const existing = await getDoc(inviteRef);
    const usernameFields = cleanUsername ? { username: cleanUsername } : {};
    if (existing.exists()) {
      await updateDoc(inviteRef, {
        fullName: cleanName,
        role: payload.role,
        active: true,
        invitedBy: uid,
        ...usernameFields,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(inviteRef, {
        inviteId,
        storeId: STORE_ID,
        email: cleanEmail,
        fullName: cleanName,
        role: payload.role,
        active: true,
        invitedBy: uid,
        ...usernameFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return {
      inviteId,
      email: cleanEmail,
      ...(cleanUsername ? { username: cleanUsername } : {}),
      fullName: cleanName,
      role: payload.role,
      active: true,
      invitedBy: uid,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, invitePath);
  }
}

export async function deleteUserInvite(inviteId: string): Promise<void> {
  const invitePath = `invites/${inviteId}`;
  try {
    await deleteDoc(doc(db, 'invites', inviteId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, invitePath);
  }
}

export async function updateCloudUser(
  uid: string,
  updates: {
    fullName: string;
    username?: string;
    role: CloudUser['role'];
    active: boolean;
  }
): Promise<void> {
  const userPath = `users/${uid}`;
  const cleanUsername =
    typeof updates.username === 'string'
      ? updates.username.trim().toLowerCase().replace(/\s+/g, '').slice(0, 32)
      : undefined;
  try {
    await updateDoc(doc(db, 'users', uid), {
      fullName: clampString(updates.fullName, 120, 'مستخدم') || 'مستخدم',
      ...(cleanUsername !== undefined ? { username: cleanUsername } : {}),
      role: updates.role,
      active: updates.active,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, userPath);
  }
}

export async function saveUserUiPreferences(
  uid: string,
  prefs: NonNullable<CloudUser['uiPreferences']>
): Promise<void> {
  if (!uid || !auth.currentUser || auth.currentUser.uid !== uid) return;
  const userPath = `users/${uid}`;
  const validFonts = ['Cairo', 'Tajawal', 'Almarai', 'Noto Kufi Arabic', 'Amiri', 'system'];
  const validDensities = ['compact', 'normal', 'comfortable'];
  const payload = {
    ...(typeof prefs.darkMode === 'boolean' ? { darkMode: prefs.darkMode } : {}),
    ...(prefs.language === 'ar' || prefs.language === 'en'
      ? { language: prefs.language }
      : {}),
    ...(prefs.numeralSystem === 'arab' || prefs.numeralSystem === 'latn'
      ? { numeralSystem: prefs.numeralSystem }
      : {}),
    ...(prefs.calendarType === 'gregorian' || prefs.calendarType === 'hijri'
      ? { calendarType: prefs.calendarType }
      : {}),
    ...(prefs.fontFamily && validFonts.includes(prefs.fontFamily)
      ? { fontFamily: prefs.fontFamily }
      : {}),
    ...(typeof prefs.fontScale === 'number' && Number.isFinite(prefs.fontScale)
      ? { fontScale: Math.max(0.8, Math.min(1.4, Math.round(prefs.fontScale * 100) / 100)) }
      : {}),
    ...(typeof prefs.appScale === 'number' && Number.isFinite(prefs.appScale)
      ? { appScale: Math.max(0.8, Math.min(1.5, Math.round(prefs.appScale * 100) / 100)) }
      : {}),
    ...(prefs.density && validDensities.includes(prefs.density)
      ? { density: prefs.density }
      : {}),
    updatedAt: new Date().toISOString(),
  };
  try {
    await updateDoc(doc(db, 'users', uid), {
      uiPreferences: payload,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, userPath);
  }
}

export async function deleteCloudUser(uid: string): Promise<void> {
  const userPath = `users/${uid}`;
  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, userPath);
  }
}

export interface CloudSyncMetadata {
  fromCache: boolean;
  hasPendingWrites: boolean;
  inSync: boolean;
}

const RESTRICTED_CASHIER_COLS = new Set<SubcollectionKey>([
  'partners',
  'profitDistributions',
  'sharePriceHistory',
  'partnerWithdrawals',
  'journalEntries',
  'expenses',
  'disbursements',
  'dailyClosings',
  'auditLogs',
  'priceChangeLogs',
  'purchaseInvoices',
  'purchaseReturns',
  'purchaseOrders',
]);

const RESTRICTED_WAREHOUSE_COLS = new Set<SubcollectionKey>([
  'partners',
  'profitDistributions',
  'sharePriceHistory',
  'partnerWithdrawals',
  'journalEntries',
  'expenses',
  'disbursements',
  'dailyClosings',
  'auditLogs',
  'priceChangeLogs',
]);

function canSubscribeSubcollection(
  colKey: SubcollectionKey,
  role?: CloudUser['role']
): boolean {
  if (!role || role === 'admin' || role === 'accountant') return true;
  if (role === 'cashier') return !RESTRICTED_CASHIER_COLS.has(colKey);
  if (role === 'warehouse') return !RESTRICTED_WAREHOUSE_COLS.has(colKey);
  return false;
}

export function subscribeStoreRealtime(
  onStoreUpdate: (state: StoreState, meta?: CloudSyncMetadata) => void,
  onStoreMissing: () => void,
  onSyncMetaChange?: (meta: CloudSyncMetadata) => void,
  role?: CloudUser['role'],
  onError?: (err: unknown) => void
): () => void {
  const activeStoreId = getActiveStoreId();
  const storePath = `stores/${activeStoreId}`;
  let rootWorkspace: Record<string, unknown> | null = null;
  const subCollectionsData: Partial<Record<SubcollectionKey, unknown[]>> = {};
  const loadedCols = new Set<SubcollectionKey>();
  let subUnsubs: (() => void)[] = [];
  let subsAttached = false;
  let lastFromCache = false;
  let lastPending = false;
  let lastInSync = true;

  const emitSyncMeta = () => {
    const meta: CloudSyncMetadata = {
      fromCache: lastFromCache,
      hasPendingWrites: lastPending,
      inSync: lastInSync,
    };
    onSyncMetaChange?.(meta);
    return meta;
  };

  const emitIfReady = () => {
    if (!rootWorkspace) return;
    if (loadedCols.size < SUBCOLLECTION_KEYS.length) return;

    const assembled: StoreState = {
      ...INITIAL_STORE_STATE,
      ...(stripSystemMeta<Partial<StoreState>>(rootWorkspace) as Partial<StoreState>),
      settings: {
        ...INITIAL_STORE_STATE.settings,
        ...((rootWorkspace.settings as StoreState['settings']) || {}),
      },
      branches:
        Array.isArray(rootWorkspace.branches) && rootWorkspace.branches.length > 0
          ? (rootWorkspace.branches as StoreState['branches'])
          : INITIAL_STORE_STATE.branches,
      activeBranchId:
        typeof rootWorkspace.activeBranchId === 'string'
          ? rootWorkspace.activeBranchId
          : 'all',
      chartOfAccounts:
        Array.isArray(rootWorkspace.chartOfAccounts) && rootWorkspace.chartOfAccounts.length > 0
          ? (rootWorkspace.chartOfAccounts as StoreState['chartOfAccounts'])
          : INITIAL_STORE_STATE.chartOfAccounts,
      rolePermissions: {
        ...INITIAL_STORE_STATE.rolePermissions,
        admin: {
          ...INITIAL_STORE_STATE.rolePermissions.admin,
          ...((rootWorkspace.rolePermissions as StoreState['rolePermissions'])?.admin || {}),
        },
        accountant: {
          ...INITIAL_STORE_STATE.rolePermissions.accountant,
          ...((rootWorkspace.rolePermissions as StoreState['rolePermissions'])?.accountant || {}),
        },
        cashier: {
          ...INITIAL_STORE_STATE.rolePermissions.cashier,
          ...((rootWorkspace.rolePermissions as StoreState['rolePermissions'])?.cashier || {}),
        },
        warehouse: {
          ...INITIAL_STORE_STATE.rolePermissions.warehouse,
          ...((rootWorkspace.rolePermissions as StoreState['rolePermissions'])?.warehouse || {}),
        },
      },
      products: (subCollectionsData.products as Product[]) || [],
      invoices: (subCollectionsData.invoices as Invoice[]) || [],
      heldInvoices: (subCollectionsData.heldInvoices as HeldInvoice[]) || [],
      salesReturns: (subCollectionsData.salesReturns as SalesReturn[]) || [],
      quotations: (subCollectionsData.quotations as Quotation[]) || [],
      cheques: (subCollectionsData.cheques as ChequeRecord[]) || [],
      installmentPlans: (subCollectionsData.installmentPlans as InstallmentPlan[]) || [],
      purchaseOrders: (subCollectionsData.purchaseOrders as PurchaseOrder[]) || [],
      cashierShifts: (subCollectionsData.cashierShifts as CashierShift[]) || [],
      partnerWithdrawals: (subCollectionsData.partnerWithdrawals as PartnerWithdrawal[]) || [],
      customers: (subCollectionsData.customers as Customer[]) || [],
      payments: (subCollectionsData.payments as PaymentRecord[]) || [],
      receiptVouchers: (subCollectionsData.receiptVouchers as ReceiptVoucher[]) || [],
      employees: (subCollectionsData.employees as Employee[]) || [],
      disbursements: (subCollectionsData.disbursements as DisbursementRecord[]) || [],
      stockTransfers: (subCollectionsData.stockTransfers as StockTransfer[]) || [],
      stocktakes: (subCollectionsData.stocktakes as StocktakeSession[]) || [],
      stockAdjustments: (subCollectionsData.stockAdjustments as StockAdjustment[]) || [],
      expenses: (subCollectionsData.expenses as Expense[]) || [],
      purchaseInvoices: (subCollectionsData.purchaseInvoices as PurchaseInvoice[]) || [],
      purchaseReturns: (subCollectionsData.purchaseReturns as PurchaseReturn[]) || [],
      treasuryTransactions:
        (subCollectionsData.treasuryTransactions as TreasuryTransaction[]) || [],
      dailyClosings: (subCollectionsData.dailyClosings as DailyClosing[]) || [],
      auditLogs: (subCollectionsData.auditLogs as AuditLogEntry[]) || [],
      partners: (subCollectionsData.partners as Partner[]) || [],
      profitDistributions:
        (subCollectionsData.profitDistributions as ProfitDistribution[]) || [],
      sharePriceHistory: (subCollectionsData.sharePriceHistory as SharePricePoint[]) || [],
      journalEntries: (subCollectionsData.journalEntries as JournalEntry[]) || [],
      customerProjects: (subCollectionsData.customerProjects as CustomerProject[]) || [],
      deliveries: (subCollectionsData.deliveries as DeliveryOrder[]) || [],
      priceChangeLogs: (subCollectionsData.priceChangeLogs as PriceChangeLog[]) || [],
      customerSpecialPrices:
        (subCollectionsData.customerSpecialPrices as CustomerSpecialPrice[]) || [],
      employeeAttendance:
        (subCollectionsData.employeeAttendance as EmployeeAttendanceRecord[]) || [],
      warranties: (subCollectionsData.warranties as WarrantyRecord[]) || [],
      warrantyClaims: (subCollectionsData.warrantyClaims as WarrantyClaim[]) || [],
      users: INITIAL_STORE_STATE.users,
    };

    onStoreUpdate(assembled, emitSyncMeta());
  };

  const reportListenerError = (err: unknown, op: OperationType, path: string) => {
    if (onError) {
      try {
        handleFirestoreError(err, op, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    } else {
      handleFirestoreError(err, op, path);
    }
  };

  const attachSubListeners = () => {
    if (subsAttached) return;
    subsAttached = true;

    subUnsubs = SUBCOLLECTION_KEYS.flatMap((colKey) => {
      if (!canSubscribeSubcollection(colKey, role)) {
        subCollectionsData[colKey] = [];
        loadedCols.add(colKey);
        return [];
      }

      const colPath = `stores/${activeStoreId}/${colKey}`;
      const colLimit =
        colKey === 'invoices' ||
        colKey === 'products' ||
        colKey === 'treasuryTransactions' ||
        colKey === 'auditLogs' ||
        colKey === 'journalEntries'
          ? 500
          : 300;
      const q = query(
        collection(db, 'stores', activeStoreId, colKey),
        where('storeId', '==', activeStoreId),
        limit(colLimit)
      );

      return [
        onSnapshot(
          q,
          { includeMetadataChanges: true },
          (snap) => {
            lastFromCache = snap.metadata.fromCache;
            lastPending = snap.metadata.hasPendingWrites;
            if (snap.metadata.hasPendingWrites) lastInSync = false;
            emitSyncMeta();
            const rows = snap.docs.map((d) =>
              stripSystemMeta<Record<string, unknown>>(d.data())
            );
            subCollectionsData[colKey] = sortCollection(colKey, rows);
            loadedCols.add(colKey);
            emitIfReady();
          },
          (err) => reportListenerError(err, OperationType.LIST, colPath)
        ),
      ];
    });
  };

  const unsubRoot = onSnapshot(
    doc(db, 'stores', activeStoreId),
    { includeMetadataChanges: true },
    (snap) => {
      lastFromCache = snap.metadata.fromCache;
      lastPending = snap.metadata.hasPendingWrites;
      if (snap.metadata.hasPendingWrites) lastInSync = false;
      emitSyncMeta();
      if (!snap.exists()) {
        rootWorkspace = null;
        subUnsubs.forEach((u) => u());
        subUnsubs = [];
        subsAttached = false;
        loadedCols.clear();
        onStoreMissing();
        return;
      }
      rootWorkspace = snap.data();
      attachSubListeners();
      emitIfReady();
    },
    (err) => reportListenerError(err, OperationType.GET, storePath)
  );

  const unsubSync = onSnapshotsInSync(db, () => {
    lastInSync = true;
    lastPending = false;
    emitSyncMeta();
  });

  return () => {
    unsubRoot();
    unsubSync();
    subUnsubs.forEach((u) => u());
  };
}

interface PendingOp {
  type: 'set' | 'update' | 'delete';
  path: string;
  col?: SubcollectionKey;
  docId?: string;
  data?: Record<string, unknown>;
}

async function executeChunkedOps(
  ops: PendingOp[],
  activeStoreId: string = getActiveStoreId()
): Promise<void> {
  const CHUNK_SIZE = 380;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const chunk = ops.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const op of chunk) {
      const ref = op.col && op.docId
        ? doc(db, 'stores', activeStoreId, op.col, op.docId)
        : doc(db, 'stores', activeStoreId);

      if (op.type === 'set' && op.data) {
        batch.set(ref, op.data);
      } else if (op.type === 'update' && op.data) {
        batch.update(ref, op.data);
      } else if (op.type === 'delete') {
        batch.delete(ref);
      }
    }
    try {
      await batch.commit();
    } catch (err) {
      const firstPath = chunk[0]?.path || `stores/${activeStoreId}`;
      const pathLabel =
        chunk.length > 1
          ? `${firstPath} [batch:${chunk.length}: ${chunk.slice(0, 6).map((o) => o.path).join(', ')}]`
          : firstPath;
      handleFirestoreError(err, OperationType.WRITE, pathLabel);
    }
  }
}

export async function initializeCloudStore(
  state: StoreState
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;

  const activeStoreId = getActiveStoreId();
  const storePath = `stores/${activeStoreId}`;
  const workspacePayload = buildWorkspacePayload(state, uid);
  try {
    await setDoc(doc(db, 'stores', activeStoreId), {
      ...workspacePayload,
      syncedCreatedAt: serverTimestamp(),
      syncedUpdatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, storePath);
  }

  const ops: PendingOp[] = [];
  for (const colKey of SUBCOLLECTION_KEYS) {
    const items = (state[colKey] || []) as unknown as { id: string }[];
    for (const item of items) {
      const clean = sanitizeEntityDoc(colKey, item);
      const id = String(clean.id);
      ops.push({
        type: 'set',
        col: colKey,
        docId: id,
        path: `stores/${activeStoreId}/${colKey}/${id}`,
        data: {
          ...clean,
          storeId: activeStoreId,
          syncedCreatedAt: serverTimestamp(),
          syncedUpdatedAt: serverTimestamp(),
        },
      });
    }
  }

  await executeChunkedOps(ops, activeStoreId);
}

export async function commitFullStoreOverwrite(
  next: StoreState
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;

  const activeStoreId = getActiveStoreId();
  const storeRef = doc(db, 'stores', activeStoreId);
  let rootSnap;
  try {
    rootSnap = await getDoc(storeRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `stores/${activeStoreId}`);
  }

  const workspacePayload = buildWorkspacePayload(next, uid);
  if (!rootSnap.exists()) {
    await initializeCloudStore(next);
    return;
  }

  try {
    const updateData = { ...workspacePayload };
    delete updateData.storeId;
    delete updateData.ownerUid;
    await updateDoc(storeRef, {
      ...updateData,
      syncedUpdatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `stores/${activeStoreId}`);
  }

  const ops: PendingOp[] = [];
  for (const colKey of SUBCOLLECTION_KEYS) {
    const colRef = collection(db, 'stores', activeStoreId, colKey);
    let existingDocs;
    try {
      existingDocs = await getDocs(
        query(colRef, where('storeId', '==', activeStoreId), limit(500))
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `stores/${activeStoreId}/${colKey}`);
    }

    const existingIds = new Set(existingDocs.docs.map((d) => d.id));
    const nextItems = (next[colKey] || []) as unknown as { id: string }[];
    const nextIds = new Set<string>();

    for (const item of nextItems) {
      const clean = sanitizeEntityDoc(colKey, item);
      const id = String(clean.id);
      nextIds.add(id);

      if (existingIds.has(id)) {
        const updatePayload: Record<string, unknown> = { ...clean };
        delete updatePayload.id;
        ops.push({
          type: 'update',
          col: colKey,
          docId: id,
          path: `stores/${activeStoreId}/${colKey}/${id}`,
          data: {
            ...updatePayload,
            syncedUpdatedAt: serverTimestamp(),
          },
        });
      } else {
        ops.push({
          type: 'set',
          col: colKey,
          docId: id,
          path: `stores/${activeStoreId}/${colKey}/${id}`,
          data: {
            ...clean,
            storeId: activeStoreId,
            syncedCreatedAt: serverTimestamp(),
            syncedUpdatedAt: serverTimestamp(),
          },
        });
      }
    }

    for (const oldId of existingIds) {
      if (!nextIds.has(oldId)) {
        ops.push({
          type: 'delete',
          col: colKey,
          docId: oldId,
          path: `stores/${activeStoreId}/${colKey}/${oldId}`,
        });
      }
    }
  }

  await executeChunkedOps(ops, activeStoreId);
}

function buildEntityUpdatePayload(
  prevClean: Record<string, unknown>,
  nextClean: Record<string, unknown>
): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(nextClean)) {
    if (k === 'id' || SYSTEM_META_FIELDS.has(k)) continue;
    payload[k] = v;
  }
  for (const prevKey of Object.keys(prevClean)) {
    if (prevKey === 'id' || SYSTEM_META_FIELDS.has(prevKey)) continue;
    if (!(prevKey in nextClean)) {
      payload[prevKey] = deleteField();
    }
  }
  payload.syncedUpdatedAt = serverTimestamp();
  return payload;
}

export async function commitStoreDiff(
  prev: StoreState,
  next: StoreState
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;

  const activeStoreId = getActiveStoreId();
  const ops: PendingOp[] = [];

  // 1. Check workspace-level field differences
  const workspaceUpdate: Record<string, unknown> = {};
  const nextWorkspace = buildWorkspacePayload(next, uid);
  let hasWorkspaceChange = false;

  for (const field of WORKSPACE_FIELDS) {
    if (JSON.stringify(prev[field]) !== JSON.stringify(next[field])) {
      workspaceUpdate[field] = nextWorkspace[field];
      hasWorkspaceChange = true;
    }
  }

  if (hasWorkspaceChange) {
    workspaceUpdate.syncedUpdatedAt = serverTimestamp();
    ops.push({
      type: 'update',
      path: `stores/${activeStoreId}`,
      data: workspaceUpdate,
    });
  }

  // 2. Check all 20 subcollections
  for (const colKey of SUBCOLLECTION_KEYS) {
    const prevArr = (prev[colKey] || []) as unknown as { id: string }[];
    const nextArr = (next[colKey] || []) as unknown as { id: string }[];

    const prevMap = new Map<string, { id: string }>();
    for (const item of prevArr) {
      prevMap.set(item.id, item);
    }

    const nextMap = new Map<string, { id: string }>();
    for (const item of nextArr) {
      nextMap.set(item.id, item);
    }

    for (const [id, nextItem] of nextMap.entries()) {
      const prevItem = prevMap.get(id);
      const nextClean = sanitizeEntityDoc(colKey, nextItem);
      const cleanId = String(nextClean.id);

      if (!prevItem) {
        ops.push({
          type: 'set',
          col: colKey,
          docId: cleanId,
          path: `stores/${activeStoreId}/${colKey}/${cleanId}`,
          data: {
            ...nextClean,
            storeId: activeStoreId,
            syncedCreatedAt: serverTimestamp(),
            syncedUpdatedAt: serverTimestamp(),
          },
        });
      } else if (prevItem !== nextItem) {
        const prevClean = sanitizeEntityDoc(colKey, prevItem);
        if (JSON.stringify(prevClean) !== JSON.stringify(nextClean)) {
          ops.push({
            type: 'update',
            col: colKey,
            docId: cleanId,
            path: `stores/${activeStoreId}/${colKey}/${cleanId}`,
            data: buildEntityUpdatePayload(prevClean, nextClean),
          });
        }
      }
    }

    for (const [id] of prevMap.entries()) {
      if (!nextMap.has(id)) {
        const cleanId = sanitizeDocId(id, colKey.slice(0, 4));
        ops.push({
          type: 'delete',
          col: colKey,
          docId: cleanId,
          path: `stores/${activeStoreId}/${colKey}/${cleanId}`,
        });
      }
    }
  }

  if (ops.length === 0) return;
  await executeChunkedOps(ops, activeStoreId);
}

/**
 * معاملات Firestore الذرية (runTransaction) لمنع تعارض خصم نفس الكمية من المخزون عند البيع المتزامن من أكثر من كاشير.
 */
export async function runAtomicSaleTransaction(params: {
  invoice: Invoice;
  journalEntry: JournalEntry;
  treasuryTx: TreasuryTransaction | null;
  auditLog: AuditLogEntry;
  warranties?: WarrantyRecord[];
  openShiftId?: string;
  targetWarehouseId?: string;
}): Promise<{ finalInvoiceNumber: number; updatedWarehouseStocks: Record<string, Record<string, number>> }> {
  const uid = auth.currentUser?.uid;
  if (!uid || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    throw new Error('OFFLINE_FALLBACK');
  }

  const activeStoreId = getActiveStoreId();
  const storeRef = doc(db, 'stores', activeStoreId);
  const qtyByProduct = new Map<string, number>();
  params.invoice.items.forEach((item) => {
    const baseQty =
      item.baseQuantity ?? item.quantity * (item.conversionFactor || 1);
    qtyByProduct.set(
      item.productId,
      roundQuantity((qtyByProduct.get(item.productId) || 0) + baseQty)
    );
  });
  const productIds = Array.from(qtyByProduct.keys());

  try {
    return await runTransaction(db, async (tx) => {
      const storeSnap = await tx.get(storeRef);
      if (!storeSnap.exists()) {
        throw new Error('STORE_NOT_FOUND');
      }
      const storeData = storeSnap.data();
      const warehouses = (storeData.warehouses as Warehouse[]) || [];
      const whStocks = JSON.parse(
        JSON.stringify(storeData.warehouseStocks || {})
      ) as Record<string, Record<string, number>>;

      const prodSnaps = await Promise.all(
        productIds.map((pid) =>
          tx.get(doc(db, 'stores', activeStoreId, 'products', pid))
        )
      );

      let customerSnap = null;
      if (params.invoice.customerId && params.invoice.remainingAmount > 0) {
        customerSnap = await tx.get(
          doc(db, 'stores', activeStoreId, 'customers', params.invoice.customerId)
        );
      }

      let shiftSnap = null;
      if (params.openShiftId) {
        shiftSnap = await tx.get(
          doc(db, 'stores', activeStoreId, 'cashierShifts', params.openShiftId)
        );
      }

      const preferredWhId =
        params.targetWarehouseId ||
        warehouses.find((w) => w.type === 'main')?.id ||
        warehouses[0]?.id ||
        'wh-main';

      // Verify concurrent stock availability across live server docs
      const nextStocksByProduct = new Map<string, number>();
      prodSnaps.forEach((snap, idx) => {
        const pid = productIds[idx];
        const needed = qtyByProduct.get(pid) || 0;
        if (!snap.exists()) {
          throw new Error(
            `CONFLICT_PRODUCT_MISSING: الصنف (${pid}) لم يعد موجوداً في السحابة.`
          );
        }
        const liveStock = Number(snap.data().stock || 0);
        if (liveStock + 0.0001 < needed) {
          throw new Error(
            `CONFLICT_INSUFFICIENT_STOCK: الرصيد الفعلي المتبقي للصنف "${snap.data().name}" هو (${liveStock}) فقط — قام كاشير آخر ببيعه للتو.`
          );
        }
        nextStocksByProduct.set(pid, roundQuantity(liveStock - needed));

        // Deduct from warehouses starting with preferred branch warehouse
        let remToDeduct = needed;
        const orderedWhIds = [
          preferredWhId,
          ...warehouses.map((w) => w.id).filter((id) => id !== preferredWhId),
        ];
        for (const whId of orderedWhIds) {
          if (remToDeduct <= 0) break;
          if (!whStocks[whId]) whStocks[whId] = {};
          const avail = Number(whStocks[whId][pid] || 0);
          const take = Math.min(avail, remToDeduct);
          if (take > 0) {
            whStocks[whId][pid] = roundQuantity(avail - take);
            remToDeduct = roundQuantity(remToDeduct - take);
          }
        }
        if (remToDeduct > 0) {
          if (!whStocks[preferredWhId]) whStocks[preferredWhId] = {};
          whStocks[preferredWhId][pid] = Math.max(
            0,
            roundQuantity((whStocks[preferredWhId][pid] || 0) - remToDeduct)
          );
        }
      });

      const liveInvNum = Math.max(
        Number(storeData.nextInvoiceNumber || 1),
        params.invoice.invoiceNumber
      );
      const liveJeNum = Math.max(
        Number(storeData.nextJournalNumber || 1),
        params.journalEntry.entryNumber
      );

      // Perform atomic writes
      prodSnaps.forEach((snap, idx) => {
        const pid = productIds[idx];
        tx.update(snap.ref, {
          stock: nextStocksByProduct.get(pid) ?? 0,
          syncedUpdatedAt: serverTimestamp(),
        });
      });

      const cleanInv = sanitizeEntityDoc('invoices', {
        ...params.invoice,
        invoiceNumber: liveInvNum,
      });
      tx.set(doc(db, 'stores', activeStoreId, 'invoices', String(cleanInv.id)), {
        ...cleanInv,
        storeId: activeStoreId,
        syncedCreatedAt: serverTimestamp(),
        syncedUpdatedAt: serverTimestamp(),
      });

      const cleanJe = sanitizeEntityDoc('journalEntries', {
        ...params.journalEntry,
        entryNumber: liveJeNum,
      });
      tx.set(
        doc(db, 'stores', activeStoreId, 'journalEntries', String(cleanJe.id)),
        {
          ...cleanJe,
          storeId: activeStoreId,
          syncedCreatedAt: serverTimestamp(),
          syncedUpdatedAt: serverTimestamp(),
        }
      );

      if (params.treasuryTx) {
        const cleanTr = sanitizeEntityDoc('treasuryTransactions', {
          ...params.treasuryTx,
          reference: `#${liveInvNum}`,
        });
        tx.set(
          doc(db, 'stores', activeStoreId, 'treasuryTransactions', String(cleanTr.id)),
          {
            ...cleanTr,
            storeId: activeStoreId,
            syncedCreatedAt: serverTimestamp(),
            syncedUpdatedAt: serverTimestamp(),
          }
        );
      }

      const cleanLog = sanitizeEntityDoc('auditLogs', params.auditLog);
      tx.set(doc(db, 'stores', activeStoreId, 'auditLogs', String(cleanLog.id)), {
        ...cleanLog,
        storeId: activeStoreId,
        syncedCreatedAt: serverTimestamp(),
        syncedUpdatedAt: serverTimestamp(),
      });

      if (params.warranties && params.warranties.length > 0) {
        params.warranties.forEach((w) => {
          const cleanWar = sanitizeEntityDoc('warranties', {
            ...w,
            invoiceNumber: liveInvNum,
          });
          tx.set(doc(db, 'stores', activeStoreId, 'warranties', String(cleanWar.id)), {
            ...cleanWar,
            storeId: activeStoreId,
            syncedCreatedAt: serverTimestamp(),
            syncedUpdatedAt: serverTimestamp(),
          });
        });
      }

      if (customerSnap && customerSnap.exists()) {
        const prevBal = Number(customerSnap.data().balance || 0);
        tx.update(customerSnap.ref, {
          balance: roundMoney(prevBal + params.invoice.remainingAmount),
          lastActivity: new Date().toISOString(),
          syncedUpdatedAt: serverTimestamp(),
        });
      }

      if (shiftSnap && shiftSnap.exists() && shiftSnap.data().status === 'open') {
        const shData = shiftSnap.data();
        const nextCashSales = roundMoney(
          Number(shData.cashSalesTotal || 0) + params.invoice.paidAmount
        );
        const nextCreditSales = roundMoney(
          Number(shData.creditSalesTotal || 0) + params.invoice.remainingAmount
        );
        tx.update(shiftSnap.ref, {
          cashSalesTotal: nextCashSales,
          creditSalesTotal: nextCreditSales,
          expectedCash: roundMoney(
            Number(shData.openingCash || 0) +
              nextCashSales +
              Number(shData.receiptsCashTotal || 0) -
              Number(shData.cashReturnsTotal || 0)
          ),
          syncedUpdatedAt: serverTimestamp(),
        });
      }

      tx.update(storeRef, {
        warehouseStocks: whStocks,
        nextInvoiceNumber: liveInvNum + 1,
        nextJournalNumber: liveJeNum + 1,
        lastSavedAt: new Date().toISOString(),
        syncedUpdatedAt: serverTimestamp(),
      });

      return {
        finalInvoiceNumber: liveInvNum,
        updatedWarehouseStocks: whStocks,
      };
    });
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.startsWith('CONFLICT_') || err.message === 'OFFLINE_FALLBACK')
    ) {
      throw err;
    }
    if (isTransientFirestoreConnectionError(err)) {
      throw new Error('OFFLINE_FALLBACK');
    }
    handleFirestoreError(err, OperationType.WRITE, `stores/${activeStoreId}/invoices`);
  }
}

export async function runAtomicStockTransferTransaction(params: {
  transfer: StockTransfer;
  auditLog: AuditLogEntry;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    throw new Error('OFFLINE_FALLBACK');
  }
  const activeStoreId = getActiveStoreId();
  const storeRef = doc(db, 'stores', activeStoreId);
  try {
    await runTransaction(db, async (tx) => {
      const storeSnap = await tx.get(storeRef);
      if (!storeSnap.exists()) throw new Error('STORE_NOT_FOUND');
      const storeData = storeSnap.data();
      const whStocks = JSON.parse(
        JSON.stringify(storeData.warehouseStocks || {})
      ) as Record<string, Record<string, number>>;

      if (!whStocks[params.transfer.fromWarehouseId]) {
        whStocks[params.transfer.fromWarehouseId] = {};
      }
      if (!whStocks[params.transfer.toWarehouseId]) {
        whStocks[params.transfer.toWarehouseId] = {};
      }

      for (const item of params.transfer.items) {
        const avail = Number(
          whStocks[params.transfer.fromWarehouseId][item.productId] || 0
        );
        if (avail + 0.0001 < item.quantity) {
          throw new Error(
            `CONFLICT_INSUFFICIENT_STOCK: الرصيد المتاح في مخزن المصدر للصنف "${item.name}" هو (${avail}) فقط.`
          );
        }
        whStocks[params.transfer.fromWarehouseId][item.productId] = roundQuantity(
          avail - item.quantity
        );
        whStocks[params.transfer.toWarehouseId][item.productId] = roundQuantity(
          Number(whStocks[params.transfer.toWarehouseId][item.productId] || 0) +
            item.quantity
        );
      }

      const liveTransferNum = Math.max(
        Number(storeData.nextTransferNumber || 1),
        params.transfer.transferNumber
      );

      const cleanTrf = sanitizeEntityDoc('stockTransfers', {
        ...params.transfer,
        transferNumber: liveTransferNum,
      });
      tx.set(
        doc(db, 'stores', activeStoreId, 'stockTransfers', String(cleanTrf.id)),
        {
          ...cleanTrf,
          storeId: activeStoreId,
          syncedCreatedAt: serverTimestamp(),
          syncedUpdatedAt: serverTimestamp(),
        }
      );

      const cleanLog = sanitizeEntityDoc('auditLogs', params.auditLog);
      tx.set(doc(db, 'stores', activeStoreId, 'auditLogs', String(cleanLog.id)), {
        ...cleanLog,
        storeId: activeStoreId,
        syncedCreatedAt: serverTimestamp(),
        syncedUpdatedAt: serverTimestamp(),
      });

      tx.update(storeRef, {
        warehouseStocks: whStocks,
        nextTransferNumber: liveTransferNum + 1,
        lastSavedAt: new Date().toISOString(),
        syncedUpdatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.startsWith('CONFLICT_') || err.message === 'OFFLINE_FALLBACK')
    ) {
      throw err;
    }
    if (isTransientFirestoreConnectionError(err)) {
      throw new Error('OFFLINE_FALLBACK');
    }
    handleFirestoreError(err, OperationType.WRITE, `stores/${activeStoreId}/stockTransfers`);
  }
}

// ==================== Phase 9: Public Catalog & Online Orders ====================

export async function syncPublicCatalogToCloud(state: StoreState): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;

  const activeStoreId = getActiveStoreId();
  const publicStore = buildPublicCatalogStore(state, activeStoreId);
  const publicItems = buildPublicCatalogItems(state.products || [], activeStoreId);

  try {
    await setDoc(doc(db, 'publicCatalog', activeStoreId), stripUndefinedDeep(publicStore));
  } catch (err) {
    if (isTransientFirestoreConnectionError(err)) return;
    handleFirestoreError(err, OperationType.WRITE, `publicCatalog/${activeStoreId}`);
  }

  let existingIds = new Set<string>();
  try {
    const existingSnap = await getDocs(
      query(
        collection(db, 'publicCatalog', activeStoreId, 'items'),
        where('storeId', '==', activeStoreId),
        limit(500)
      )
    );
    existingIds = new Set(existingSnap.docs.map((d) => d.id));
  } catch (err) {
    if (isTransientFirestoreConnectionError(err)) return;
    handleFirestoreError(err, OperationType.LIST, `publicCatalog/${activeStoreId}/items`);
  }

  const nextIds = new Set<string>();
  const ops: Array<{ type: 'set' | 'delete'; id: string; data?: Record<string, unknown> }> = [];

  for (const item of publicItems) {
    const cleanId = sanitizeDocId(item.id, 'cat');
    nextIds.add(cleanId);
    ops.push({
      type: 'set',
      id: cleanId,
      data: stripUndefinedDeep({
        ...item,
        id: cleanId,
        storeId: activeStoreId,
      }) as Record<string, unknown>,
    });
  }

  for (const oldId of existingIds) {
    if (!nextIds.has(oldId)) {
      ops.push({ type: 'delete', id: oldId });
    }
  }

  const CHUNK_SIZE = 380;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const chunk = ops.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const op of chunk) {
      const ref = doc(db, 'publicCatalog', activeStoreId, 'items', op.id);
      if (op.type === 'set' && op.data) {
        batch.set(ref, op.data);
      } else if (op.type === 'delete') {
        batch.delete(ref);
      }
    }
    try {
      await batch.commit();
    } catch (err) {
      if (isTransientFirestoreConnectionError(err)) return;
      handleFirestoreError(err, OperationType.WRITE, `publicCatalog/${activeStoreId}/items`);
    }
  }
}

export async function fetchPublicCatalogFromCloud(): Promise<{
  store: PublicCatalogStore;
  items: PublicCatalogProduct[];
} | null> {
  const activeStoreId = getActiveStoreId();
  try {
    const storeSnap = await withConnectionTimeout(
      getDoc(doc(db, 'publicCatalog', activeStoreId)),
      8000,
      'public_catalog_store'
    );
    if (!storeSnap.exists()) return null;
    const storeData = storeSnap.data() as PublicCatalogStore;

    const itemsSnap = await withConnectionTimeout(
      getDocs(
        query(
          collection(db, 'publicCatalog', activeStoreId, 'items'),
          where('storeId', '==', activeStoreId),
          where('showInCatalog', '==', true),
          limit(500)
        )
      ),
      8000,
      'public_catalog_items'
    );
    const items = itemsSnap.docs.map((d) => d.data() as PublicCatalogProduct);
    return { store: storeData, items };
  } catch (err) {
    if (
      isTransientFirestoreConnectionError(err) ||
      (err instanceof Error && err.message.startsWith('FIRESTORE_TIMEOUT:'))
    ) {
      return null;
    }
    console.warn('Public catalog fetch warning:', err);
    return null;
  }
}

function sanitizeOnlineOrderPayload(order: OnlineOrder): Record<string, unknown> {
  const activeStoreId = getActiveStoreId();
  const cleanId = sanitizeDocId(order.id, 'ord');
  const out: Record<string, unknown> = {
    id: cleanId,
    storeId: activeStoreId,
    orderNumber: Math.max(1, Math.round(Number(order.orderNumber) || 1)),
    createdAt: clampString(order.createdAt || new Date().toISOString(), 64),
    customerName: clampString(order.customerName, 160, 'عميل') || 'عميل',
    customerPhone: clampString(order.customerPhone, 40, '01000000000'),
    address: clampString(order.address, 300, 'استلام من المحل'),
    branchId: order.branchId ? clampString(order.branchId, 128) : undefined,
    items: (order.items || []).slice(0, 200),
    subtotal: roundMoney(Number(order.subtotal) || 0),
    taxAmount: typeof order.taxAmount === 'number' ? roundMoney(order.taxAmount) : undefined,
    total: roundMoney(Number(order.total) || 0),
    status: order.status,
    notes: typeof order.notes === 'string' && order.notes.trim() ? clampString(order.notes, 500) : undefined,
    convertedInvoiceId:
      typeof order.convertedInvoiceId === 'string' && order.convertedInvoiceId
        ? clampString(order.convertedInvoiceId, 128)
        : undefined,
    convertedInvoiceNumber:
      typeof order.convertedInvoiceNumber === 'number' ? order.convertedInvoiceNumber : undefined,
    deliveryId:
      typeof order.deliveryId === 'string' && order.deliveryId
        ? clampString(order.deliveryId, 128)
        : undefined,
    updatedAt: clampString(order.updatedAt || new Date().toISOString(), 64),
  };
  return stripUndefinedDeep(out);
}

export async function submitPublicOnlineOrder(order: OnlineOrder): Promise<void> {
  const payload = sanitizeOnlineOrderPayload({
    ...order,
    status: 'new',
    convertedInvoiceId: undefined,
    convertedInvoiceNumber: undefined,
    deliveryId: undefined,
  });
  delete payload.convertedInvoiceId;
  delete payload.convertedInvoiceNumber;
  delete payload.deliveryId;

  const cleanId = String(payload.id);
  try {
    await setDoc(doc(db, 'onlineOrders', cleanId), {
      ...payload,
      syncedCreatedAt: serverTimestamp(),
      syncedUpdatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (isTransientFirestoreConnectionError(err)) {
      throw new Error('OFFLINE_FALLBACK');
    }
    handleFirestoreError(err, OperationType.CREATE, `onlineOrders/${cleanId}`);
  }
}

export function subscribeOnlineOrders(
  onOrders: (orders: OnlineOrder[]) => void,
  onError?: (err: unknown) => void
): () => void {
  if (!auth.currentUser) {
    return () => {};
  }
  const activeStoreId = getActiveStoreId();
  const q = query(
    collection(db, 'onlineOrders'),
    where('storeId', '==', activeStoreId),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => stripSystemMeta<OnlineOrder>(d.data()))
        .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
      onOrders(list);
    },
    (err) => {
      if (onError) {
        onError(err);
        return;
      }
      handleFirestoreError(err, OperationType.LIST, 'onlineOrders');
    }
  );
}

export async function updateOnlineOrderInCloud(order: OnlineOrder): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const payload = sanitizeOnlineOrderPayload(order);
  const cleanId = String(payload.id);
  delete payload.id;
  delete payload.storeId;
  try {
    await updateDoc(doc(db, 'onlineOrders', cleanId), {
      ...payload,
      syncedUpdatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (isTransientFirestoreConnectionError(err)) return;
    handleFirestoreError(err, OperationType.UPDATE, `onlineOrders/${cleanId}`);
  }
}

export async function deleteOnlineOrderInCloud(orderId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const cleanId = sanitizeDocId(orderId, 'ord');
  try {
    await deleteDoc(doc(db, 'onlineOrders', cleanId));
  } catch (err) {
    if (isTransientFirestoreConnectionError(err)) return;
    handleFirestoreError(err, OperationType.DELETE, `onlineOrders/${cleanId}`);
  }
}

/**
 * Logs a support entry ("دعم فني") directly inside a tenant's auditLogs subcollection
 * without touching any other store document or business record.
 */
export async function appendTenantSupportAuditLog(params: {
  storeId: string;
  action: 'login' | 'update' | 'create' | 'delete' | 'export' | 'restore';
  entity: string;
  details: string;
}): Promise<boolean> {
  const uid = auth.currentUser?.uid;
  if (!uid || !params.storeId) return false;
  const logId = `sup_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `stores/${params.storeId}/auditLogs/${logId}`;
  try {
    await setDoc(doc(db, 'stores', params.storeId, 'auditLogs', logId), {
      id: logId,
      storeId: params.storeId,
      timestamp: new Date().toISOString(),
      actor: 'دعم فني',
      action: params.action.slice(0, 40),
      entity: params.entity.slice(0, 100),
      details: params.details.slice(0, 600),
      syncedCreatedAt: serverTimestamp(),
      syncedUpdatedAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    console.warn(`Support audit log skipped (${path}):`, err);
    return false;
  }
}
