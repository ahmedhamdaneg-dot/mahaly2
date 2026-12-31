import { StoreState } from '../types/store';
import {
  computeTrialBalance,
  generateBaselineJournalEntries,
} from './accounting';
import {
  clampNonNegative,
  hasUnroundedPrecision,
  roundMoney,
  roundQuantity,
} from './rounding';

export type IntegritySeverity = 'ok' | 'warning' | 'error';

export interface IntegrityDiscrepancy {
  id: string;
  category:
    | 'inventory'
    | 'treasury'
    | 'customers'
    | 'suppliers'
    | 'journal'
    | 'sanity';
  title: string;
  expectedValue: number;
  actualValue: number;
  difference: number;
  severity: IntegritySeverity;
  repairHint: string;
}

export interface IntegrityCheckSummary {
  key: 'inventory' | 'treasury' | 'parties' | 'journal' | 'sanity';
  label: string;
  passed: boolean;
  checkedCount: number;
  issueCount: number;
  details: string;
}

export interface IntegrityAuditReport {
  checkedAt: string;
  overallHealthy: boolean;
  scorePercent: number;
  checks: IntegrityCheckSummary[];
  discrepancies: IntegrityDiscrepancy[];
  totals: {
    inventoryBookStock: number;
    warehouseSumStock: number;
    treasuryBalance: number;
    customerLedgerSum: number;
    customerDeclaredSum: number;
    supplierLedgerSum: number;
    supplierDeclaredSum: number;
    trialBalanceDebit: number;
    trialBalanceCredit: number;
    missingJournalEntries: number;
  };
}

export function computeExpectedCustomerBalance(
  state: StoreState,
  customerId: string
): number {
  const cust = state.customers.find((c) => c.id === customerId);
  if (!cust) return 0;

  if (cust.type === 'supplier') {
    const openPurchases = state.purchaseInvoices
      .filter((p) => p.supplierId === cust.id)
      .reduce((s, p) => s + p.remainingAmount, 0);
    const returnsReduce = state.purchaseReturns
      .filter(
        (r) =>
          r.supplierId === cust.id && r.settlementMethod === 'reduce_balance'
      )
      .reduce((s, r) => s + r.total, 0);
    const supplierDisbursements = state.disbursements
      .filter((d) => d.kind === 'supplier' && d.supplierId === cust.id)
      .reduce((s, d) => s + d.amount, 0);
    const outgoingCheques = state.cheques
      .filter(
        (ch) =>
          ch.direction === 'outgoing' &&
          ch.status === 'collected' &&
          ch.partyId === cust.id
      )
      .reduce((s, ch) => s + ch.amount, 0);

    return clampNonNegative(
      (cust.openingBalance || 0) +
        openPurchases -
        returnsReduce -
        supplierDisbursements -
        outgoingCheques
    );
  }

  const openInvoices = state.invoices
    .filter((inv) => inv.customerId === cust.id)
    .reduce((s, inv) => s + inv.remainingAmount, 0);
  const unallocatedReceipts = state.receiptVouchers
    .filter((rv) => rv.customerId === cust.id)
    .reduce((s, rv) => s + (rv.unallocatedToOpening || 0), 0);
  const unlinkedSalesReturns = state.salesReturns
    .filter(
      (sr) =>
        sr.customerId === cust.id &&
        sr.settlementMethod === 'reduce_balance' &&
        !sr.invoiceId
    )
    .reduce((s, sr) => s + sr.total, 0);
  const unlinkedInstallmentsDown = state.installmentPlans
    .filter((pl) => pl.customerId === cust.id && !pl.invoiceId)
    .reduce(
      (s, pl) =>
        s +
        pl.downPayment +
        pl.installments.reduce((acc, ins) => acc + ins.paidAmount, 0),
      0
    );

  return clampNonNegative(
    (cust.openingBalance || 0) +
      openInvoices -
      unallocatedReceipts -
      unlinkedSalesReturns -
      unlinkedInstallmentsDown
  );
}

export function runDataIntegrityAudit(state: StoreState): IntegrityAuditReport {
  const discrepancies: IntegrityDiscrepancy[] = [];
  const whIds = state.warehouses.map((w) => w.id);

  // 1. Inventory vs Warehouse Stocks
  let inventoryBookStock = 0;
  let warehouseSumStock = 0;
  let inventoryIssues = 0;

  state.products.forEach((p) => {
    const whSum = roundQuantity(
      whIds.reduce(
        (sum, whId) => sum + (state.warehouseStocks[whId]?.[p.id] || 0),
        0
      )
    );
    const book = roundQuantity(p.stock);
    inventoryBookStock = roundQuantity(inventoryBookStock + book);
    warehouseSumStock = roundQuantity(warehouseSumStock + whSum);

    if (p.stock < 0) {
      inventoryIssues += 1;
      discrepancies.push({
        id: `inv-neg-${p.id}`,
        category: 'inventory',
        title: `رصيد مخزون سالب للصنف "${p.name}"`,
        expectedValue: Math.max(0, whSum),
        actualValue: p.stock,
        difference: roundMoney(Math.max(0, whSum) - p.stock),
        severity: 'error',
        repairHint: 'ضبط الرصيد السالب ومطابقته مع أرصدة المخازن',
      });
    } else if (Math.abs(book - whSum) > 0.001) {
      inventoryIssues += 1;
      discrepancies.push({
        id: `inv-wh-${p.id}`,
        category: 'inventory',
        title: `عدم تطابق رصيد "${p.name}" مع مجموع المخازن`,
        expectedValue: whSum,
        actualValue: book,
        difference: roundQuantity(book - whSum),
        severity: 'error',
        repairHint: 'مزامنة رصيد الصنف أو المخزن الرئيسي لتطابق الأرصدة',
      });
    }
  });

  // 2. Treasury Balance & Movements
  let treasuryIssues = 0;
  const totalIn = roundMoney(
    state.treasuryTransactions
      .filter((t) => t.type === 'in')
      .reduce((s, t) => s + t.amount, 0)
  );
  const totalOut = roundMoney(
    state.treasuryTransactions
      .filter((t) => t.type === 'out')
      .reduce((s, t) => s + t.amount, 0)
  );
  const treasuryBalance = roundMoney(
    state.treasuryOpeningBalance + totalIn - totalOut
  );

  if (treasuryBalance < 0) {
    treasuryIssues += 1;
    discrepancies.push({
      id: 'tr-neg-balance',
      category: 'treasury',
      title: 'رصيد الخزينة الإجمالي سالب',
      expectedValue: 0,
      actualValue: treasuryBalance,
      difference: treasuryBalance,
      severity: 'error',
      repairHint: 'تعديل الرصيد الافتتاحي للخزينة أو مراجعة حركات الصرف',
    });
  }

  state.treasuryTransactions.forEach((tx) => {
    if (tx.amount < 0) {
      treasuryIssues += 1;
      discrepancies.push({
        id: `tr-neg-${tx.id}`,
        category: 'treasury',
        title: `قيمة سالبة في حركة الخزينة "${tx.title}"`,
        expectedValue: Math.abs(tx.amount),
        actualValue: tx.amount,
        difference: roundMoney(Math.abs(tx.amount) - tx.amount),
        severity: 'error',
        repairHint: 'تحويل المبلغ إلى رقم موجب مقرب لأقرب قرشين',
      });
    }
  });

  // Verify every paid invoice (excluding historical pre-opening seed archive) has matching treasury cash movement
  const HISTORICAL_PRE_OPENING_SEEDS = new Set([
    'inv-2472',
    'inv-2473',
    'inv-2474',
    'inv-2475',
    'inv-2476',
    'inv-2477',
  ]);
  const treasuryRefs = new Set(
    state.treasuryTransactions.map((t) => t.reference).filter(Boolean)
  );
  const missingCashSaleEntries = state.invoices.filter(
    (inv) =>
      inv.paidAmount > 0 &&
      !HISTORICAL_PRE_OPENING_SEEDS.has(inv.id) &&
      !treasuryRefs.has(`#${inv.invoiceNumber}`)
  );
  if (missingCashSaleEntries.length > 0) {
    treasuryIssues += missingCashSaleEntries.length;
    const sumMissing = roundMoney(
      missingCashSaleEntries.reduce((s, i) => s + i.paidAmount, 0)
    );
    discrepancies.push({
      id: 'tr-missing-sales',
      category: 'treasury',
      title: `فواتير مسددة غير مرحّلة إلى الخزينة (${missingCashSaleEntries.length} فاتورة)`,
      expectedValue: roundMoney(treasuryBalance + sumMissing),
      actualValue: treasuryBalance,
      difference: sumMissing,
      severity: 'warning',
      repairHint: 'ترحيل حركات التحصيل الناقصة إلى دفتر الخزينة',
    });
  }

  // 3. Customers & Suppliers Balances vs Ledger
  let partyIssues = 0;
  let customerLedgerSum = 0;
  let customerDeclaredSum = 0;
  let supplierLedgerSum = 0;
  let supplierDeclaredSum = 0;

  state.customers.forEach((c) => {
    const expected = computeExpectedCustomerBalance(state, c.id);
    const actual = roundMoney(c.balance);
    if (c.type === 'supplier') {
      supplierLedgerSum = roundMoney(supplierLedgerSum + expected);
      supplierDeclaredSum = roundMoney(supplierDeclaredSum + actual);
    } else {
      customerLedgerSum = roundMoney(customerLedgerSum + expected);
      customerDeclaredSum = roundMoney(customerDeclaredSum + actual);
    }

    if (c.balance < 0 || Math.abs(actual - expected) > 0.02) {
      partyIssues += 1;
      discrepancies.push({
        id: `party-${c.id}`,
        category: c.type === 'supplier' ? 'suppliers' : 'customers',
        title: `اختلاف رصيد ${c.type === 'supplier' ? 'المورد' : 'العميل'} "${c.name}" عن كشف الحساب`,
        expectedValue: expected,
        actualValue: actual,
        difference: roundMoney(actual - expected),
        severity: 'error',
        repairHint: 'مطابقة الرصيد المسجل مع صافي الفواتير والإيصالات والمرتجعات',
      });
    }
  });

  // 4. Double-entry Journal & Trial Balance
  const baselineCheck = generateBaselineJournalEntries(state);
  const missingJournalEntries = Math.max(
    0,
    baselineCheck.entries.length - (state.journalEntries?.length || 0)
  );
  const tb = computeTrialBalance(state.journalEntries || []);
  let journalIssues = 0;
  if (!tb.isBalanced) {
    journalIssues += 1;
    discrepancies.push({
      id: 'je-unbalanced',
      category: 'journal',
      title: 'عدم توازن ميزان المراجعة (المدين لا يساوي الدائن)',
      expectedValue: tb.totalDebit,
      actualValue: tb.totalCredit,
      difference: tb.difference,
      severity: 'error',
      repairHint: 'إعادة موازنة القيود اليومية وتوليد القيود المزدوجة المفقودة',
    });
  }
  if (missingJournalEntries > 0) {
    journalIssues += 1;
    discrepancies.push({
      id: 'je-missing',
      category: 'journal',
      title: `توجد ${missingJournalEntries} حركة مالية بدون قيد مزدوج`,
      expectedValue: baselineCheck.entries.length,
      actualValue: state.journalEntries?.length || 0,
      difference: missingJournalEntries,
      severity: 'warning',
      repairHint: 'توليد القيود اليومية تلقائياً لجميع الفواتير والسندات القائمة',
    });
  }

  // 5. Sanity Bounds & Rounding Precision
  let sanityIssues = 0;
  state.products.forEach((p) => {
    if (
      p.purchasePrice < 0 ||
      p.sellPrice < 0 ||
      p.wholesalePrice < 0 ||
      p.minStock < 0 ||
      hasUnroundedPrecision(p.purchasePrice) ||
      hasUnroundedPrecision(p.sellPrice)
    ) {
      sanityIssues += 1;
      discrepancies.push({
        id: `sanity-prod-${p.id}`,
        category: 'sanity',
        title: `بيانات سعر أو حد طلب غير منضبطة للصنف "${p.name}"`,
        expectedValue: roundMoney(Math.max(0, p.sellPrice)),
        actualValue: p.sellPrice,
        difference: roundMoney(Math.abs(p.sellPrice - roundMoney(Math.max(0, p.sellPrice)))),
        severity: 'warning',
        repairHint: 'تنظيف الأرقام السالبة وتقريب الأسعار لأقرب قرشين',
      });
    }
  });
  state.invoices.forEach((inv) => {
    if (
      inv.discount < 0 ||
      inv.discount > inv.subtotal + 0.01 ||
      inv.paidAmount < 0 ||
      inv.total < 0 ||
      hasUnroundedPrecision(inv.total)
    ) {
      sanityIssues += 1;
      discrepancies.push({
        id: `sanity-inv-${inv.id}`,
        category: 'sanity',
        title: `قيم مالية غير متسقة في الفاتورة #${inv.invoiceNumber}`,
        expectedValue: roundMoney(Math.max(0, inv.total)),
        actualValue: inv.total,
        difference: roundMoney(Math.abs(inv.total - roundMoney(Math.max(0, inv.total)))),
        severity: 'warning',
        repairHint: 'ضبط الخصم وإجمالي الفاتورة وتقريب المبالغ (قرشين)',
      });
    }
  });

  const checks: IntegrityCheckSummary[] = [
    {
      key: 'inventory',
      label: 'مطابقة المخزون مع أرصدة المخازن',
      passed: inventoryIssues === 0,
      checkedCount: state.products.length,
      issueCount: inventoryIssues,
      details:
        inventoryIssues === 0
          ? `جميع الأصناف (${state.products.length}) متطابقة بين البطاقة والمخازن`
          : `يوجد ${inventoryIssues} صنف به فرق بين الرصيد الإجمالي والمخازن`,
    },
    {
      key: 'treasury',
      label: 'مطابقة رصيد الخزينة وحركات النقدية',
      passed: treasuryIssues === 0,
      checkedCount: state.treasuryTransactions.length,
      issueCount: treasuryIssues,
      details:
        treasuryIssues === 0
          ? `رصيد الخزينة (${treasuryBalance.toFixed(2)}) مطابق لمجموع المقبوضات والمدفوعات`
          : `رُصد ${treasuryIssues} ملاحظة في حركات الخزينة`,
    },
    {
      key: 'parties',
      label: 'مطابقة أرصدة العملاء والموردين مع كشوف الحساب',
      passed: partyIssues === 0,
      checkedCount: state.customers.length,
      issueCount: partyIssues,
      details:
        partyIssues === 0
          ? `جميع حسابات العملاء والموردين (${state.customers.length}) مطابقة للكشوف`
          : `يوجد ${partyIssues} حساب عميل/مورد به فرق عن كشف الحساب`,
    },
    {
      key: 'journal',
      label: 'توازن ميزان المراجعة والقيد المزدوج',
      passed: journalIssues === 0,
      checkedCount: state.journalEntries?.length || 0,
      issueCount: journalIssues,
      details:
        journalIssues === 0
          ? `ميزان المراجعة متوازن تماماً (${tb.totalDebit.toFixed(2)})`
          : `يوجد فرق أو قيود مفقودة (${missingJournalEntries} قيد مفقود)`,
    },
    {
      key: 'sanity',
      label: 'منع الأرقام السالبة والتقريب الموحد (قرشين)',
      passed: sanityIssues === 0,
      checkedCount: state.products.length + state.invoices.length,
      issueCount: sanityIssues,
      details:
        sanityIssues === 0
          ? 'جميع الأسعار والكميات موجبة ومقربة لأقرب قرشين'
          : `يوجد ${sanityIssues} سجل بحاجة لتقريب أو ضبط القيم السالبة`,
    },
  ];

  const passedCount = checks.filter((c) => c.passed).length;
  const scorePercent = Math.round((passedCount / checks.length) * 100);

  return {
    checkedAt: new Date().toISOString(),
    overallHealthy: discrepancies.length === 0,
    scorePercent,
    checks,
    discrepancies,
    totals: {
      inventoryBookStock,
      warehouseSumStock,
      treasuryBalance,
      customerLedgerSum,
      customerDeclaredSum,
      supplierLedgerSum,
      supplierDeclaredSum,
      trialBalanceDebit: tb.totalDebit,
      trialBalanceCredit: tb.totalCredit,
      missingJournalEntries,
    },
  };
}

export interface IntegrityRepairResult {
  nextState: StoreState;
  fixesSummary: string[];
  fixedCount: number;
}

export function repairDataIntegrity(
  state: StoreState,
  actor = 'فحص سلامة البيانات'
): IntegrityRepairResult {
  const fixesSummary: string[] = [];
  const mainWarehouseId =
    state.warehouses.find((w) => w.type === 'main')?.id ||
    state.warehouses[0]?.id ||
    'wh-main';

  const nextWarehouseStocks: Record<string, Record<string, number>> = {};
  state.warehouses.forEach((w) => {
    const src = state.warehouseStocks[w.id] || {};
    const copy: Record<string, number> = {};
    Object.entries(src).forEach(([pid, qty]) => {
      copy[pid] = roundQuantity(Math.max(0, Number(qty) || 0));
    });
    nextWarehouseStocks[w.id] = copy;
  });

  // 1. Repair product stocks, warehouse synchronization, and price rounding/non-negative
  const nextProducts = state.products.map((p) => {
    const whSum = roundQuantity(
      state.warehouses.reduce(
        (sum, w) => sum + (nextWarehouseStocks[w.id]?.[p.id] || 0),
        0
      )
    );
    const cleanPurchase = clampNonNegative(p.purchasePrice);
    const cleanSell = clampNonNegative(p.sellPrice);
    const cleanWholesale = clampNonNegative(p.wholesalePrice);
    const cleanContractor =
      p.contractorPrice !== undefined
        ? clampNonNegative(p.contractorPrice)
        : undefined;
    const cleanMinStock = Math.max(0, Math.round(p.minStock));

    let syncedStock = roundQuantity(Math.max(0, p.stock));
    if (whSum > 0 && Math.abs(whSum - syncedStock) > 0.001) {
      syncedStock = whSum;
      fixesSummary.push(`مزامنة رصيد الصنف "${p.name}" ليطابق المخازن (${whSum})`);
    } else if (whSum === 0 && syncedStock > 0) {
      if (!nextWarehouseStocks[mainWarehouseId]) {
        nextWarehouseStocks[mainWarehouseId] = {};
      }
      nextWarehouseStocks[mainWarehouseId][p.id] = syncedStock;
      fixesSummary.push(`تخصيص رصيد "${p.name}" (${syncedStock}) في المخزن الرئيسي`);
    } else if (p.stock < 0) {
      syncedStock = 0;
      fixesSummary.push(`تصفير الرصيد السالب للصنف "${p.name}"`);
    }

    if (cleanPurchase !== p.purchasePrice || cleanSell !== p.sellPrice) {
      fixesSummary.push(`تقريب وضبط أسعار "${p.name}"`);
    }

    return {
      ...p,
      purchasePrice: cleanPurchase,
      sellPrice: cleanSell,
      wholesalePrice: cleanWholesale,
      ...(cleanContractor !== undefined ? { contractorPrice: cleanContractor } : {}),
      minStock: cleanMinStock,
      stock: syncedStock,
    };
  });

  // 2. Normalize invoices & backfill missing cash-sale treasury transactions
  const existingRefs = new Set(
    state.treasuryTransactions.map((t) => t.reference).filter(Boolean)
  );
  const addedTreasuryTxs = [...state.treasuryTransactions].map((tx) => ({
    ...tx,
    amount: clampNonNegative(Math.abs(tx.amount)),
  }));

  const nextInvoices = state.invoices.map((inv) => {
    const subtotal = clampNonNegative(inv.subtotal);
    const discount = Math.min(subtotal, clampNonNegative(inv.discount));
    const taxAmount = clampNonNegative(inv.taxAmount || 0);
    const total = roundMoney(Math.max(0, subtotal - discount) + taxAmount);
    const paidAmount = Math.min(total, clampNonNegative(inv.paidAmount));
    const remainingAmount = roundMoney(Math.max(0, total - paidAmount));

    if (paidAmount > 0 && !existingRefs.has(`#${inv.invoiceNumber}`)) {
      addedTreasuryTxs.unshift({
        id: `tr-fix-${inv.id}`,
        date: inv.createdAt,
        type: 'in',
        source: 'sale',
        title: `تسوية ترحيل فاتورة مبيعات #${inv.invoiceNumber} (${inv.customerName})`,
        amount: paidAmount,
        reference: `#${inv.invoiceNumber}`,
        actor,
        ...(inv.branchId ? { branchId: inv.branchId } : {}),
      });
      existingRefs.add(`#${inv.invoiceNumber}`);
      fixesSummary.push(`ترحيل تحصيل الفاتورة #${inv.invoiceNumber} إلى الخزينة`);
    }

    return {
      ...inv,
      subtotal,
      discount,
      taxAmount,
      total,
      paidAmount,
      remainingAmount,
    };
  });

  // 3. Adjust negative treasury balance if needed by correcting opening balance
  const totalIn = roundMoney(
    addedTreasuryTxs
      .filter((t) => t.type === 'in')
      .reduce((s, t) => s + t.amount, 0)
  );
  const totalOut = roundMoney(
    addedTreasuryTxs
      .filter((t) => t.type === 'out')
      .reduce((s, t) => s + t.amount, 0)
  );
  let nextOpeningTreasury = roundMoney(state.treasuryOpeningBalance);
  const resultingTreasury = roundMoney(nextOpeningTreasury + totalIn - totalOut);
  if (resultingTreasury < 0) {
    nextOpeningTreasury = roundMoney(nextOpeningTreasury + Math.abs(resultingTreasury));
    fixesSummary.push(
      `ضبط الرصيد الافتتاحي للخزينة لمنع الرصيد السالب (${resultingTreasury})`
    );
  }

  // 4. Repair customer & supplier balances to match statement calculation
  const tempStateForParty: StoreState = {
    ...state,
    products: nextProducts,
    warehouseStocks: nextWarehouseStocks,
    invoices: nextInvoices,
    treasuryTransactions: addedTreasuryTxs,
    treasuryOpeningBalance: nextOpeningTreasury,
  };

  const nextCustomers = state.customers.map((c) => {
    const expected = computeExpectedCustomerBalance(tempStateForParty, c.id);
    const current = roundMoney(c.balance);
    if (Math.abs(current - expected) > 0.02 || c.balance < 0) {
      fixesSummary.push(
        `مطابقة رصيد ${c.type === 'supplier' ? 'المورد' : 'العميل'} "${c.name}" من ${current} إلى ${expected}`
      );
      return {
        ...c,
        balance: expected,
        openingBalance: clampNonNegative(c.openingBalance),
      };
    }
    return {
      ...c,
      balance: expected,
      openingBalance: clampNonNegative(c.openingBalance),
    };
  });

  // 5. Regenerate missing / repair unbalanced double-entry journal ledger
  const existingBalanced = state.journalEntries.filter(
    (e) => Math.abs(e.totalDebit - e.totalCredit) < 0.02
  );
  const removedUnbalanced = state.journalEntries.length - existingBalanced.length;
  if (removedUnbalanced > 0) {
    fixesSummary.push(`إزالة وإعادة بناء ${removedUnbalanced} قيد يومي غير متوازن`);
  }

  const stateBeforeJournal: StoreState = {
    ...tempStateForParty,
    customers: nextCustomers,
    journalEntries: existingBalanced,
  };
  const { entries: nextJournalEntries, nextJournalNumber } =
    generateBaselineJournalEntries(stateBeforeJournal);

  if (nextJournalEntries.length > existingBalanced.length) {
    fixesSummary.push(
      `توليد ${nextJournalEntries.length - existingBalanced.length} قيد مزدوج لمطابقة ميزان المراجعة`
    );
  }

  const nowIso = new Date().toISOString();
  const nextState: StoreState = {
    ...stateBeforeJournal,
    journalEntries: nextJournalEntries,
    nextJournalNumber: Math.max(state.nextJournalNumber || 1, nextJournalNumber),
    auditLogs:
      fixesSummary.length > 0
        ? [
            {
              id: `log-fix-${Date.now()}`,
              timestamp: nowIso,
              actor,
              action: 'adjustment',
              entity: 'سلامة البيانات',
              details: `إصلاح تلقائي لعدد ${fixesSummary.length} بند: ${fixesSummary.slice(0, 3).join(' · ')}`,
            },
            ...state.auditLogs,
          ]
        : state.auditLogs,
    lastSavedAt: nowIso,
  };

  return {
    nextState,
    fixesSummary,
    fixedCount: fixesSummary.length,
  };
}
