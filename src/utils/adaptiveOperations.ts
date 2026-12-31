import type {
  BatchDisposalRecord,
  LoyaltyAccount,
  ProductBatch,
  ProductVariant,
  PromotionRule,
  ScheduledDrugLogEntry,
  SerialNumberRecord,
} from '../types/businessProfile';
import { roundMoney } from './rounding';

// ==================== 1) FEFO Batch & Expiry Engine ====================

export interface FefoAllocationItem {
  batchId: string;
  batchNumber: string;
  expiryDate: string;
  quantityTaken: number;
  unitCost: number;
  isExpiredOverride: boolean;
}

export interface FefoAllocationResult {
  ok: boolean;
  blockedReason?: string;
  allocations: FefoAllocationItem[];
  updatedBatches: ProductBatch[];
  remainingUnallocated: number;
  totalAllocatedCost: number;
  weightedAvgUnitCost: number;
}

export function allocateBatchesFEFO(
  batches: ProductBatch[],
  productId: string,
  quantityNeeded: number,
  todayIso: string,
  options?: { allowExpiredByManager?: boolean }
): FefoAllocationResult {
  const qty = Math.max(0, Number(quantityNeeded) || 0);
  if (qty <= 0) {
    return {
      ok: true,
      allocations: [],
      updatedBatches: batches,
      remainingUnallocated: 0,
      totalAllocatedCost: 0,
      weightedAvgUnitCost: 0,
    };
  }

  const allowExpired = Boolean(options?.allowExpiredByManager);
  const candidates = batches
    .filter(
      (b) =>
        b.productId === productId &&
        b.status !== 'disposed' &&
        b.quantity > 0
    )
    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));

  const validCandidates = candidates.filter((b) =>
    allowExpired ? true : b.expiryDate >= todayIso
  );
  const validAvailable = validCandidates.reduce((s, b) => s + b.quantity, 0);
  const hasOnlyExpired =
    validCandidates.length === 0 && candidates.some((b) => b.expiryDate < todayIso);

  if (hasOnlyExpired) {
    return {
      ok: false,
      blockedReason:
        'الكمية المتوفرة منتهية الصلاحية — يُمنع بيع الأصناف المنتهية إلا بصلاحية المدير.',
      allocations: [],
      updatedBatches: batches,
      remainingUnallocated: qty,
      totalAllocatedCost: 0,
      weightedAvgUnitCost: 0,
    };
  }

  if (validAvailable < qty && candidates.some((b) => b.expiryDate < todayIso) && !allowExpired) {
    return {
      ok: false,
      blockedReason: `الكمية الصالحة المتاحة (${validAvailable}) أقل من المطلوب (${qty})، وبقية الرصيد منتهي الصلاحية (يتطلب صلاحية المدير).`,
      allocations: [],
      updatedBatches: batches,
      remainingUnallocated: qty - validAvailable,
      totalAllocatedCost: 0,
      weightedAvgUnitCost: 0,
    };
  }

  let left = qty;
  const takeById = new Map<string, number>();
  const allocations: FefoAllocationItem[] = [];
  let totalCost = 0;

  for (const batch of validCandidates) {
    if (left <= 0) break;
    const take = Math.min(batch.quantity, left);
    takeById.set(batch.id, take);
    allocations.push({
      batchId: batch.id,
      batchNumber: batch.batchNumber,
      expiryDate: batch.expiryDate,
      quantityTaken: take,
      unitCost: batch.unitCost,
      isExpiredOverride: batch.expiryDate < todayIso,
    });
    totalCost += take * batch.unitCost;
    left -= take;
  }

  const updatedBatches = batches.map((b) => {
    const taken = takeById.get(b.id);
    if (!taken) return b;
    const nextQty = roundMoney(Math.max(0, b.quantity - taken));
    return {
      ...b,
      quantity: nextQty,
      status: b.expiryDate < todayIso && nextQty > 0 ? 'expired' : b.status,
    };
  });

  const allocatedQty = qty - left;
  return {
    ok: left === 0,
    blockedReason: left > 0 ? `الرصيد المتاح في التشغيلات غير كافٍ (نقص: ${left}).` : undefined,
    allocations,
    updatedBatches,
    remainingUnallocated: roundMoney(left),
    totalAllocatedCost: roundMoney(totalCost),
    weightedAvgUnitCost: allocatedQty > 0 ? roundMoney(totalCost / allocatedQty) : 0,
  };
}

export interface ExpiryReportRow {
  batch: ProductBatch;
  daysRemaining: number;
  bucket: 'expired' | 'd30' | 'd60' | 'd90' | 'safe';
  stockValueAtCost: number;
}

export function getExpiringBatchesReport(
  batches: ProductBatch[],
  todayIso: string
): {
  expired: ExpiryReportRow[];
  within30: ExpiryReportRow[];
  within60: ExpiryReportRow[];
  within90: ExpiryReportRow[];
  allActive: ExpiryReportRow[];
} {
  const todayMs = Date.parse(`${todayIso.slice(0, 10)}T00:00:00Z`);
  const rows: ExpiryReportRow[] = batches
    .filter((b) => b.status !== 'disposed' && b.quantity > 0)
    .map((b) => {
      const expMs = Date.parse(`${b.expiryDate.slice(0, 10)}T00:00:00Z`);
      const daysRemaining = Math.floor((expMs - todayMs) / 86_400_000);
      const bucket: ExpiryReportRow['bucket'] =
        daysRemaining < 0
          ? 'expired'
          : daysRemaining <= 30
            ? 'd30'
            : daysRemaining <= 60
              ? 'd60'
              : daysRemaining <= 90
                ? 'd90'
                : 'safe';
      return {
        batch: b,
        daysRemaining,
        bucket,
        stockValueAtCost: roundMoney(b.quantity * b.unitCost),
      };
    })
    .sort((a, b) => a.daysRemaining - b.daysRemaining);

  return {
    expired: rows.filter((r) => r.bucket === 'expired'),
    within30: rows.filter((r) => r.daysRemaining >= 0 && r.daysRemaining <= 30),
    within60: rows.filter((r) => r.daysRemaining >= 0 && r.daysRemaining <= 60),
    within90: rows.filter((r) => r.daysRemaining >= 0 && r.daysRemaining <= 90),
    allActive: rows,
  };
}

export function disposeBatchWithLoss(
  batches: ProductBatch[],
  batchId: string,
  reason: string,
  createdBy: string,
  todayIso: string
): { updatedBatches: ProductBatch[]; disposal: BatchDisposalRecord | null } {
  const target = batches.find((b) => b.id === batchId);
  if (!target || target.status === 'disposed' || target.quantity <= 0) {
    return { updatedBatches: batches, disposal: null };
  }
  const totalLoss = roundMoney(target.quantity * target.unitCost);
  const disposal: BatchDisposalRecord = {
    id: `disp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    batchId: target.id,
    productId: target.productId,
    productName: target.productName,
    batchNumber: target.batchNumber,
    quantity: target.quantity,
    unitCost: target.unitCost,
    totalLoss,
    reason: reason.trim() || 'إعدام / تلف بضاعة منتهية الصلاحية',
    date: todayIso,
    createdBy,
    journalSummary: `من ح/ خسائر إعدام وتلف مخزون (${totalLoss}) إلى ح/ المخزون (${totalLoss}) — تشغيلة ${target.batchNumber}`,
  };
  const updatedBatches = batches.map((b) =>
    b.id === batchId ? { ...b, quantity: 0, status: 'disposed' as const } : b
  );
  return { updatedBatches, disposal };
}

// ==================== 2) Weighted Average Helper (Matches Core Formula) ====================

export function computeNextWeightedAverageCost(
  currentQty: number,
  currentUnitCost: number,
  incomingQty: number,
  incomingUnitCost: number
): number {
  const safeOldQty = Math.max(0, currentQty);
  const safeInQty = Math.max(0, incomingQty);
  const totalQty = safeOldQty + safeInQty;
  if (totalQty <= 0) return roundMoney(incomingUnitCost);
  return roundMoney(
    (safeOldQty * currentUnitCost + safeInQty * incomingUnitCost) / totalQty
  );
}

// ==================== 3) Clothing Variants Matrix ====================

export function buildVariantMatrix(variants: ProductVariant[], productId?: string): {
  sizes: string[];
  colors: string[];
  cells: Record<string, ProductVariant>;
  totalStock: number;
} {
  const scoped = productId ? variants.filter((v) => v.productId === productId) : variants;
  const sizesSet = new Set<string>();
  const colorsSet = new Set<string>();
  const cells: Record<string, ProductVariant> = {};
  let totalStock = 0;

  for (const v of scoped) {
    sizesSet.add(v.size);
    colorsSet.add(v.color);
    cells[`${v.size}__${v.color}`] = v;
    if (v.active !== false) {
      totalStock += v.stock;
    }
  }
  return {
    sizes: Array.from(sizesSet),
    colors: Array.from(colorsSet),
    cells,
    totalStock: roundMoney(totalStock),
  };
}

// ==================== 4) Electronic Scale Barcode Decoder (EAN-13) ====================

export interface ParsedScaleBarcode {
  isScaleBarcode: boolean;
  pluCode?: string;
  weightKg?: number;
  weightGrams?: number;
  rawBarcode: string;
}

export function parseScaleBarcode(rawBarcode: string): ParsedScaleBarcode {
  const clean = String(rawBarcode || '').replace(/\s+/g, '');
  // Standard supermarket variable-weight EAN-13 barcode: 20-29 + 5-digit PLU + 5-digit grams + check digit
  if (/^2[0-9]\d{11}$/.test(clean)) {
    const pluCode = clean.slice(2, 7);
    const weightGrams = Number(clean.slice(7, 12));
    return {
      isScaleBarcode: true,
      pluCode,
      weightGrams,
      weightKg: roundMoney(weightGrams / 1000),
      rawBarcode: clean,
    };
  }
  return { isScaleBarcode: false, rawBarcode: clean };
}

// ==================== 5) Serial / IMEI Tracking ====================

export function addMonthsToIso(baseIso: string, months: number): string {
  const dt = new Date(`${baseIso.slice(0, 10)}T00:00:00Z`);
  dt.setUTCMonth(dt.getUTCMonth() + Math.max(0, Math.floor(months)));
  return dt.toISOString().slice(0, 10);
}

export function sellSerialRecord(
  records: SerialNumberRecord[],
  serialNumber: string,
  saleInfo: { customerName: string; invoiceNumber: number; saleDate: string }
): { ok: boolean; updated: SerialNumberRecord[]; error?: string } {
  const needle = serialNumber.trim().toLowerCase();
  const idx = records.findIndex((r) => r.serialNumber.trim().toLowerCase() === needle);
  if (idx === -1) {
    return { ok: false, updated: records, error: 'الرقم التسلسلي غير مسجل في المخزون.' };
  }
  const target = records[idx];
  if (target.status !== 'in_stock') {
    return { ok: false, updated: records, error: `هذا الرقم التسلسلي غير متاح للبيع (الحالة الحالية: ${target.status}).` };
  }
  const updated = [...records];
  updated[idx] = {
    ...target,
    status: 'sold',
    saleDate: saleInfo.saleDate,
    customerName: saleInfo.customerName,
    invoiceNumber: saleInfo.invoiceNumber,
    warrantyEndDate: addMonthsToIso(saleInfo.saleDate, target.warrantyMonths || 0),
  };
  return { ok: true, updated };
}

export function searchSerialRecords(
  records: SerialNumberRecord[],
  query: string
): SerialNumberRecord[] {
  const q = query.trim().toLowerCase();
  if (!q) return records;
  return records.filter(
    (r) =>
      r.serialNumber.toLowerCase().includes(q) ||
      r.productName.toLowerCase().includes(q) ||
      (r.customerName || '').toLowerCase().includes(q)
  );
}

// ==================== 6) Pharmacy Alternatives & Retail Price Cap ====================

export function findMedicineAlternatives<
  T extends { id: string; name: string; activeIngredient?: string; stock: number; sellPrice: number }
>(items: T[], referenceOrIngredient: string | T): T[] {
  const refId = typeof referenceOrIngredient === 'string' ? '' : referenceOrIngredient.id;
  const targetIngredient = (
    typeof referenceOrIngredient === 'string'
      ? referenceOrIngredient
      : referenceOrIngredient.activeIngredient || ''
  )
    .trim()
    .toLowerCase();
  if (!targetIngredient) return [];

  return items
    .filter((item) => {
      if (refId && item.id === refId) return false;
      const ing = (item.activeIngredient || '').trim().toLowerCase();
      return ing && ing === targetIngredient;
    })
    .sort((a, b) => {
      if ((a.stock > 0) !== (b.stock > 0)) return a.stock > 0 ? -1 : 1;
      return a.sellPrice - b.sellPrice;
    });
}

export function checkRetailCapWarning(
  sellPrice: number,
  retailCapPrice?: number
): { exceedsCap: boolean; message?: string; difference?: number } {
  if (!retailCapPrice || retailCapPrice <= 0) {
    return { exceedsCap: false };
  }
  if (sellPrice > retailCapPrice) {
    const diff = roundMoney(sellPrice - retailCapPrice);
    return {
      exceedsCap: true,
      difference: diff,
      message: `تنبيه: سعر البيع (${sellPrice}) أعلى من سعر الجمهور المسجل (${retailCapPrice}) بفرق ${diff} ج.م.`,
    };
  }
  return { exceedsCap: false };
}

// ==================== 7) Scheduled Drug Immutable Log ====================

export function amendScheduledDrugEntry(
  logs: ScheduledDrugLogEntry[],
  entryId: string,
  actorRole: string,
  actorName: string,
  reason: string,
  updates: { buyerName?: string; quantity?: number; prescriptionNumber?: string },
  nowIso = new Date().toISOString()
): { ok: boolean; logs: ScheduledDrugLogEntry[]; error?: string } {
  if (actorRole !== 'admin' && actorRole !== 'owner') {
    return {
      ok: false,
      logs,
      error: 'سجل الأدوية المجدولة محمي — التعديل مسموح للمدير فقط مع تسجيل السبب.',
    };
  }
  if (!reason.trim()) {
    return {
      ok: false,
      logs,
      error: 'يرجى كتابة سبب التعديل لتوثيقه في سجل التدقيق.',
    };
  }
  const idx = logs.findIndex((l) => l.id === entryId);
  if (idx === -1) {
    return { ok: false, logs, error: 'السجل غير موجود.' };
  }
  const current = logs[idx];
  const next = [...logs];
  next[idx] = {
    ...current,
    buyerName: updates.buyerName ?? current.buyerName,
    quantity: updates.quantity ?? current.quantity,
    prescriptionNumber: updates.prescriptionNumber ?? current.prescriptionNumber,
    revisions: [
      ...current.revisions,
      {
        editedAt: nowIso,
        editedBy: actorName,
        reason: reason.trim(),
        previousBuyerName: current.buyerName,
        previousQuantity: current.quantity,
        previousPrescriptionNumber: current.prescriptionNumber,
      },
    ],
  };
  return { ok: true, logs: next };
}

export function deleteScheduledDrugEntry(
  logs: ScheduledDrugLogEntry[],
  entryId: string,
  actorRole: string
): { ok: boolean; logs: ScheduledDrugLogEntry[]; error?: string } {
  if (actorRole !== 'admin' && actorRole !== 'owner') {
    return {
      ok: false,
      logs,
      error: 'ممنوع حذف قيد دواء مجدول إلا بصلاحية المدير.',
    };
  }
  return { ok: true, logs: logs.filter((l) => l.id !== entryId) };
}

// ==================== 8) Promotions & BOGO Engine ====================

export function evaluatePromotionsForLine(
  rules: PromotionRule[],
  line: { productId: string; categoryName?: string; quantity: number; unitPrice: number },
  todayIso: string
): { appliedRule?: PromotionRule; discountAmount: number; freeQty: number; netTotal: number } {
  const gross = roundMoney(line.quantity * line.unitPrice);
  const active = rules.filter((r) => {
    if (!r.active) return false;
    if (r.startDate && todayIso < r.startDate) return false;
    if (r.endDate && todayIso > r.endDate) return false;
    if (r.targetType === 'product') return r.targetId === line.productId;
    if (r.targetType === 'category') return r.targetName === line.categoryName;
    return true;
  });

  let bestDiscount = 0;
  let bestFreeQty = 0;
  let bestRule: PromotionRule | undefined;

  for (const rule of active) {
    let disc = 0;
    let free = 0;
    if (rule.type === 'percent') {
      const pct = Math.min(100, Math.max(0, Number(rule.discountValue) || 0));
      disc = roundMoney((gross * pct) / 100);
    } else if (rule.type === 'fixed') {
      disc = Math.min(gross, Math.max(0, Number(rule.discountValue) || 0));
    } else if (rule.type === 'bogo') {
      const buy = Math.max(1, Math.floor(Number(rule.buyQty) || 1));
      const get = Math.max(1, Math.floor(Number(rule.getQty) || 1));
      const sets = Math.floor(line.quantity / (buy + get));
      free = sets * get;
      disc = roundMoney(free * line.unitPrice);
    }
    if (disc > bestDiscount) {
      bestDiscount = disc;
      bestFreeQty = free;
      bestRule = rule;
    }
  }

  return {
    appliedRule: bestRule,
    discountAmount: bestDiscount,
    freeQty: bestFreeQty,
    netTotal: roundMoney(Math.max(0, gross - bestDiscount)),
  };
}

// ==================== 9) Simple Loyalty Points Engine ====================

export function earnLoyaltyPoints(
  account: LoyaltyAccount,
  invoiceTotal: number,
  pointsPerCurrency: number,
  invoiceNumber: number,
  dateIso: string
): LoyaltyAccount {
  const earned = Math.floor(Math.max(0, invoiceTotal) * Math.max(0, pointsPerCurrency));
  if (earned <= 0) return account;
  return {
    ...account,
    pointsBalance: account.pointsBalance + earned,
    totalEarned: account.totalEarned + earned,
    history: [
      {
        id: `ly_${Date.now()}_${invoiceNumber}`,
        date: dateIso,
        type: 'earn',
        points: earned,
        amountValue: roundMoney(invoiceTotal),
        invoiceNumber,
        note: `اكتساب نقاط من فاتورة #${invoiceNumber}`,
      },
      ...account.history.slice(0, 99),
    ],
  };
}

export function redeemLoyaltyPoints(
  account: LoyaltyAccount,
  pointsToRedeem: number,
  pointValue: number,
  invoiceNumber: number,
  dateIso: string
): { ok: boolean; account: LoyaltyAccount; discountAmount: number; error?: string } {
  const pts = Math.floor(Math.max(0, pointsToRedeem));
  if (pts <= 0 || pts > account.pointsBalance) {
    return {
      ok: false,
      account,
      discountAmount: 0,
      error: 'رصيد النقاط غير كافٍ للاستبدال.',
    };
  }
  const discountAmount = roundMoney(pts * Math.max(0, pointValue));
  return {
    ok: true,
    discountAmount,
    account: {
      ...account,
      pointsBalance: account.pointsBalance - pts,
      totalRedeemed: account.totalRedeemed + pts,
      history: [
        {
          id: `lyr_${Date.now()}_${invoiceNumber}`,
          date: dateIso,
          type: 'redeem',
          points: pts,
          amountValue: discountAmount,
          invoiceNumber,
          note: `استبدال ${pts} نقطة بخصم ${discountAmount} ج.م`,
        },
        ...account.history.slice(0, 99),
      ],
    },
  };
}
