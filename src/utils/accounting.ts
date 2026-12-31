import {
  AccountDefinition,
  AccountGroup,
  CoreJournalAccountCode,
  DisbursementRecord,
  Expense,
  Invoice,
  JournalAccountCode,
  JournalEntry,
  JournalLine,
  JournalSourceType,
  Partner,
  PartnerWithdrawal,
  ProfitDistribution,
  PurchaseInvoice,
  PurchaseReturn,
  ReceiptVoucher,
  SalesReturn,
  StockAdjustment,
  StoreState,
  TreasuryTransaction,
} from '../types/store';
import { computeCartLineCost, roundMoney } from './rounding';

export interface AccountMeta {
  code: JournalAccountCode;
  name: string;
  group: AccountGroup;
  groupLabel: string;
  normalSide: 'debit' | 'credit';
  externalCode?: string;
}

export const ACCOUNT_GROUP_LABELS: Record<AccountGroup, string> = {
  asset: 'الأصول',
  liability: 'الالتزامات',
  equity: 'حقوق الملكية',
  revenue: 'الإيرادات',
  expense: 'التكاليف والمصروفات',
};

export const ACCOUNT_CATALOG: Record<CoreJournalAccountCode, AccountMeta> = {
  '1010': {
    code: '1010',
    name: 'الخزينة والنقدية',
    group: 'asset',
    groupLabel: 'الأصول',
    normalSide: 'debit',
  },
  '1100': {
    code: '1100',
    name: 'ذمم العملاء والمقاولين',
    group: 'asset',
    groupLabel: 'الأصول',
    normalSide: 'debit',
  },
  '1200': {
    code: '1200',
    name: 'المخزون السلعي (بسعر التكلفة)',
    group: 'asset',
    groupLabel: 'الأصول',
    normalSide: 'debit',
  },
  '2010': {
    code: '2010',
    name: 'ذمم الموردين',
    group: 'liability',
    groupLabel: 'الالتزامات',
    normalSide: 'credit',
  },
  '2200': {
    code: '2200',
    name: 'ضريبة القيمة المضافة المستحقة',
    group: 'liability',
    groupLabel: 'الالتزامات',
    normalSide: 'credit',
  },
  '2300': {
    code: '2300',
    name: 'التزامات ومستحقات أخرى',
    group: 'liability',
    groupLabel: 'الالتزامات',
    normalSide: 'credit',
  },
  '3010': {
    code: '3010',
    name: 'رأس مال المالك والشركاء',
    group: 'equity',
    groupLabel: 'حقوق الملكية',
    normalSide: 'credit',
  },
  '3200': {
    code: '3200',
    name: 'توزيعات ومسحوبات الأرباح',
    group: 'equity',
    groupLabel: 'حقوق الملكية',
    normalSide: 'debit',
  },
  '4010': {
    code: '4010',
    name: 'إيرادات المبيعات',
    group: 'revenue',
    groupLabel: 'الإيرادات',
    normalSide: 'credit',
  },
  '4020': {
    code: '4020',
    name: 'مرتجعات ومسموحات المبيعات',
    group: 'revenue',
    groupLabel: 'الإيرادات',
    normalSide: 'debit',
  },
  '5010': {
    code: '5010',
    name: 'تكلفة البضاعة المباعة',
    group: 'expense',
    groupLabel: 'التكاليف والمصروفات',
    normalSide: 'debit',
  },
  '5100': {
    code: '5100',
    name: 'مصروفات التشغيل والرواتب',
    group: 'expense',
    groupLabel: 'التكاليف والمصروفات',
    normalSide: 'debit',
  },
  '5200': {
    code: '5200',
    name: 'فروق وتسويات الجرد',
    group: 'expense',
    groupLabel: 'التكاليف والمصروفات',
    normalSide: 'debit',
  },
};

export const JOURNAL_SOURCE_LABELS: Record<JournalSourceType, string> = {
  opening: 'قيد افتتاحي',
  sale: 'فاتورة بيع',
  sales_return: 'مرتجع بيع',
  purchase: 'فاتورة شراء',
  purchase_return: 'مرتجع شراء',
  receipt: 'إيصال قبض',
  disbursement: 'إذن صرف',
  expense: 'مصروف تشغيلي',
  stock_adjustment: 'تسوية جردية',
  partner: 'حركة شركاء',
  profit_distribution: 'توزيع أرباح',
  tax_payment: 'سداد ضريبة',
  treasury_manual: 'حركة خزينة يدوية',
  manual: 'قيد يومية يدوي',
};

export const DEFAULT_CHART_OF_ACCOUNTS: AccountDefinition[] = (
  Object.values(ACCOUNT_CATALOG) as AccountMeta[]
).map((meta) => ({
  code: meta.code,
  name: meta.name,
  group: meta.group,
  normalSide: meta.normalSide,
  isSystem: true,
  active: true,
}));

export function getEffectiveAccountCatalog(
  customAccounts?: AccountDefinition[]
): Record<string, AccountMeta> {
  const catalog: Record<string, AccountMeta> = { ...ACCOUNT_CATALOG };
  (customAccounts || []).forEach((acc) => {
    if (!acc.code) return;
    catalog[acc.code] = {
      code: acc.code,
      name: acc.name || catalog[acc.code]?.name || acc.code,
      group: acc.group || catalog[acc.code]?.group || 'expense',
      groupLabel: ACCOUNT_GROUP_LABELS[acc.group || 'expense'],
      normalSide: acc.normalSide || catalog[acc.code]?.normalSide || 'debit',
      externalCode: acc.externalCode,
    };
  });
  return catalog;
}

export function makeLine(
  accountCode: JournalAccountCode,
  debit: number,
  credit: number,
  memo?: string,
  customAccounts?: AccountDefinition[]
): JournalLine {
  const catalog = getEffectiveAccountCatalog(customAccounts);
  const meta = catalog[accountCode];
  return {
    accountCode,
    accountName: meta?.name || `حساب ${accountCode}`,
    debit: roundMoney(Math.max(0, debit)),
    credit: roundMoney(Math.max(0, credit)),
    ...(memo ? { memo } : {}),
  };
}

export function buildBalancedEntry(params: {
  id: string;
  entryNumber: number;
  date: string;
  sourceType: JournalSourceType;
  sourceId: string;
  branchId?: string;
  description: string;
  lines: JournalLine[];
  createdBy: string;
}): JournalEntry {
  const cleanLines = params.lines
    .map((l) => ({
      ...l,
      debit: roundMoney(Math.max(0, l.debit)),
      credit: roundMoney(Math.max(0, l.credit)),
    }))
    .filter((l) => l.debit > 0 || l.credit > 0);

  let totalDebit = roundMoney(cleanLines.reduce((s, l) => s + l.debit, 0));
  let totalCredit = roundMoney(cleanLines.reduce((s, l) => s + l.credit, 0));
  const diff = roundMoney(totalDebit - totalCredit);

  // Compensate sub-piastre rounding drift up to 0.05 safely on the largest opposite line
  if (Math.abs(diff) > 0 && Math.abs(diff) <= 0.05 && cleanLines.length >= 2) {
    if (diff > 0) {
      const creditLine = [...cleanLines]
        .reverse()
        .find((l) => l.credit > 0);
      if (creditLine) {
        creditLine.credit = roundMoney(creditLine.credit + diff);
      }
    } else {
      const debitLine = [...cleanLines]
        .reverse()
        .find((l) => l.debit > 0);
      if (debitLine) {
        debitLine.debit = roundMoney(debitLine.debit + Math.abs(diff));
      }
    }
    totalDebit = roundMoney(cleanLines.reduce((s, l) => s + l.debit, 0));
    totalCredit = roundMoney(cleanLines.reduce((s, l) => s + l.credit, 0));
  }

  return {
    id: params.id,
    entryNumber: params.entryNumber,
    date: params.date,
    sourceType: params.sourceType,
    sourceId: params.sourceId,
    ...(params.branchId ? { branchId: params.branchId } : {}),
    description: params.description,
    lines: cleanLines,
    totalDebit,
    totalCredit,
    createdBy: params.createdBy,
  };
}

export function createSaleJournalEntry(
  invoice: Invoice,
  entryNumber: number,
  createdBy: string
): JournalEntry {
  const tax = roundMoney(invoice.taxAmount || 0);
  const netRevenue = roundMoney(Math.max(0, invoice.total - tax));
  const cogs = roundMoney(
    invoice.items.reduce((sum, item) => sum + computeCartLineCost(item), 0)
  );

  const lines: JournalLine[] = [];
  if (invoice.paidAmount > 0) {
    lines.push(
      makeLine(
        '1010',
        invoice.paidAmount,
        0,
        `تحصيل نقدي فاتورة #${invoice.invoiceNumber}`
      )
    );
  }
  if (invoice.remainingAmount > 0) {
    lines.push(
      makeLine(
        '1100',
        invoice.remainingAmount,
        0,
        `آجل على ${invoice.customerName}`
      )
    );
  }
  lines.push(
    makeLine(
      '4010',
      0,
      netRevenue,
      `صافي مبيعات فاتورة #${invoice.invoiceNumber}`
    )
  );
  if (tax > 0) {
    lines.push(makeLine('2200', 0, tax, 'ضريبة القيمة المضافة على المبيعات'));
  }
  if (cogs > 0) {
    lines.push(makeLine('5010', cogs, 0, 'إثبات تكلفة البضاعة المباعة'));
    lines.push(makeLine('1200', 0, cogs, 'صرف مخزون مباع بالتكلفة'));
  }

  return buildBalancedEntry({
    id: `je-sale-${invoice.id}`,
    entryNumber,
    date: invoice.createdAt,
    sourceType: 'sale',
    sourceId: invoice.id,
    branchId: invoice.branchId,
    description: `قيد مبيعات فاتورة #${invoice.invoiceNumber} — ${invoice.customerName}`,
    lines,
    createdBy,
  });
}

export function createSalesReturnJournalEntry(
  ret: SalesReturn,
  entryNumber: number,
  createdBy: string
): JournalEntry {
  const tax = roundMoney(ret.taxAmount || 0);
  const netReturn = roundMoney(Math.max(0, ret.total - tax));
  const cogsRestored = roundMoney(
    ret.items.reduce((sum, item) => sum + computeCartLineCost(item), 0)
  );

  const lines: JournalLine[] = [
    makeLine('4020', netReturn, 0, `مرتجع مبيعات #${ret.returnNumber}`),
  ];
  if (tax > 0) {
    lines.push(makeLine('2200', tax, 0, 'تخفيض ضريبة القيمة المضافة للمرتجع'));
  }
  if (ret.settlementMethod === 'cash_refund') {
    lines.push(makeLine('1010', 0, ret.total, 'رد نقدي من الخزينة'));
  } else {
    lines.push(
      makeLine('1100', 0, ret.total, `خصم من رصيد ${ret.customerName}`)
    );
  }
  if (cogsRestored > 0) {
    lines.push(makeLine('1200', cogsRestored, 0, 'إعادة بضاعة مرتجعة للمخزون'));
    lines.push(makeLine('5010', 0, cogsRestored, 'عكس تكلفة البضاعة المرتجعة'));
  }

  return buildBalancedEntry({
    id: `je-sret-${ret.id}`,
    entryNumber,
    date: ret.date,
    sourceType: 'sales_return',
    sourceId: ret.id,
    branchId: ret.branchId,
    description: `قيد مرتجع مبيعات #${ret.returnNumber} — ${ret.customerName}`,
    lines,
    createdBy,
  });
}

export function createPurchaseJournalEntry(
  purchase: PurchaseInvoice,
  entryNumber: number,
  createdBy: string
): JournalEntry {
  const tax = roundMoney(purchase.taxAmount || 0);
  const netStockCost = roundMoney(Math.max(0, purchase.total - tax));

  const lines: JournalLine[] = [
    makeLine(
      '1200',
      netStockCost,
      0,
      `إضافة مخزون فاتورة شراء #${purchase.purchaseNumber}`
    ),
  ];
  if (tax > 0) {
    lines.push(makeLine('2200', tax, 0, 'ضريبة مدخلات مشتريات قابلة للخصم'));
  }
  if (purchase.paidAmount > 0) {
    lines.push(makeLine('1010', 0, purchase.paidAmount, 'سداد نقدي للمورد'));
  }
  if (purchase.remainingAmount > 0) {
    lines.push(
      makeLine(
        '2010',
        0,
        purchase.remainingAmount,
        `متبقي آجل للمورد ${purchase.supplierName}`
      )
    );
  }

  return buildBalancedEntry({
    id: `je-pur-${purchase.id}`,
    entryNumber,
    date: purchase.date,
    sourceType: 'purchase',
    sourceId: purchase.id,
    branchId: purchase.branchId,
    description: `قيد شراء #${purchase.purchaseNumber} — ${purchase.supplierName}`,
    lines,
    createdBy,
  });
}

export function createPurchaseReturnJournalEntry(
  ret: PurchaseReturn,
  entryNumber: number,
  createdBy: string
): JournalEntry {
  const tax = roundMoney(ret.taxAmount || 0);
  const netCost = roundMoney(Math.max(0, ret.total - tax));
  const inventoryCredit =
    ret.inventoryCostDelta !== undefined
      ? roundMoney(Math.max(0, ret.inventoryCostDelta))
      : netCost;
  const costVariance = roundMoney(netCost - inventoryCredit);

  const lines: JournalLine[] = [];
  if (ret.settlementMethod === 'cash_refund') {
    lines.push(makeLine('1010', ret.total, 0, 'استرداد نقدي من المورد'));
  } else {
    lines.push(
      makeLine('2010', ret.total, 0, `تخفيض مستحق المورد ${ret.supplierName}`)
    );
  }
  if (inventoryCredit > 0) {
    lines.push(makeLine('1200', 0, inventoryCredit, 'صرف بضاعة مرتجعة للمورد'));
  }
  if (costVariance > 0.005) {
    lines.push(
      makeLine('5010', 0, costVariance, 'تسوية فروق تكلفة مرتجع المشتريات')
    );
  } else if (costVariance < -0.005) {
    lines.push(
      makeLine('5010', Math.abs(costVariance), 0, 'تسوية فروق تكلفة مرتجع المشتريات')
    );
  }
  if (tax > 0) {
    lines.push(makeLine('2200', 0, tax, 'عكس ضريبة مدخلات مرتجع شراء'));
  }

  return buildBalancedEntry({
    id: `je-pret-${ret.id}`,
    entryNumber,
    date: ret.date,
    sourceType: 'purchase_return',
    sourceId: ret.id,
    branchId: ret.branchId,
    description: `قيد مرتجع شراء #${ret.returnNumber} — ${ret.supplierName}`,
    lines,
    createdBy,
  });
}

export function createReceiptJournalEntry(
  receipt: {
    id: string;
    date: string;
    amount: number;
    customerName: string;
    branchId?: string;
    note?: string;
  },
  entryNumber: number,
  createdBy: string
): JournalEntry {
  return buildBalancedEntry({
    id: `je-rec-${receipt.id}`,
    entryNumber,
    date: receipt.date,
    sourceType: 'receipt',
    sourceId: receipt.id,
    branchId: receipt.branchId,
    description: `قيد تحصيل نقدية من ${receipt.customerName}`,
    lines: [
      makeLine('1010', receipt.amount, 0, receipt.note || 'إيداع تحصيل بالخزينة'),
      makeLine('1100', 0, receipt.amount, `سداد ذمة ${receipt.customerName}`),
    ],
    createdBy,
  });
}

export function createDisbursementJournalEntry(
  disb: {
    id: string;
    date: string;
    amount: number;
    kind: 'salary' | 'expense' | 'supplier';
    title: string;
    supplierName?: string;
    branchId?: string;
  },
  entryNumber: number,
  createdBy: string
): JournalEntry {
  const isSupplier = disb.kind === 'supplier';
  return buildBalancedEntry({
    id: `je-disb-${disb.id}`,
    entryNumber,
    date: disb.date,
    sourceType: isSupplier ? 'disbursement' : 'expense',
    sourceId: disb.id,
    branchId: disb.branchId,
    description: disb.title,
    lines: [
      isSupplier
        ? makeLine(
            '2010',
            disb.amount,
            0,
            `سداد للمورد ${disb.supplierName || ''}`
          )
        : makeLine('5100', disb.amount, 0, disb.title),
      makeLine('1010', 0, disb.amount, 'صرف نقدي من الخزينة'),
    ],
    createdBy,
  });
}

export function createExpenseJournalEntry(
  expense: Expense,
  entryNumber: number,
  createdBy: string,
  customAccounts?: AccountDefinition[]
): JournalEntry {
  const targetAccount = expense.accountCode || '5100';
  return buildBalancedEntry({
    id: `je-exp-${expense.id}`,
    entryNumber,
    date: expense.date,
    sourceType: 'expense',
    sourceId: expense.id,
    branchId: expense.branchId,
    description: `قيد مصروف: ${expense.title}`,
    lines: [
      makeLine(targetAccount, expense.amount, 0, expense.title, customAccounts),
      makeLine('1010', 0, expense.amount, 'صرف مصروف من الخزينة', customAccounts),
    ],
    createdBy,
  });
}

export function createStockAdjustmentJournalEntry(
  adj: StockAdjustment,
  entryNumber: number,
  createdBy: string
): JournalEntry {
  const variance = roundMoney(adj.totalVarianceValue);
  if (variance === 0) {
    return buildBalancedEntry({
      id: `je-adj-${adj.id}`,
      entryNumber,
      date: adj.date,
      sourceType: 'stock_adjustment',
      sourceId: adj.id,
      description: `قيد تسوية جردية #${adj.adjustmentNumber} (بدون فروق قيمة)`,
      lines: [
        makeLine('1200', 0.01, 0, 'مطابقة جردية'),
        makeLine('5200', 0, 0.01, 'مطابقة جردية'),
      ],
      createdBy,
    });
  }
  const absVal = roundMoney(Math.abs(variance));
  return buildBalancedEntry({
    id: `je-adj-${adj.id}`,
    entryNumber,
    date: adj.date,
    sourceType: 'stock_adjustment',
    sourceId: adj.id,
    description: `قيد تسوية جردية #${adj.adjustmentNumber} — ${adj.reason}`,
    lines:
      variance > 0
        ? [
            makeLine('1200', absVal, 0, 'زيادة مخزون نتيجة الجرد'),
            makeLine('5200', 0, absVal, 'إثبات فائض الجرد'),
          ]
        : [
            makeLine('5200', absVal, 0, 'إثبات عجز الجرد بالمخزون'),
            makeLine('1200', 0, absVal, 'تخفيض المخزون بعجز الجرد'),
          ],
    createdBy,
  });
}

export function createPartnerEntryJournalEntry(
  partner: Partner,
  entryNumber: number,
  createdBy: string
): JournalEntry {
  return buildBalancedEntry({
    id: `je-part-in-${partner.id}`,
    entryNumber,
    date: partner.entryDate,
    sourceType: 'partner',
    sourceId: partner.id,
    description: `إيداع حصة الشريك ${partner.name} (${partner.shares} سهم)`,
    lines: [
      makeLine('1010', partner.paidAmount, 0, `مساهمة ${partner.name} بالخزينة`),
      makeLine('3010', 0, partner.paidAmount, `زيادة رأس مال الشركاء`),
    ],
    createdBy,
  });
}

export function createPartnerExitJournalEntry(
  partner: Partner,
  payout: number,
  settlementMethod: 'treasury' | 'liability',
  entryNumber: number,
  createdBy: string
): JournalEntry {
  return buildBalancedEntry({
    id: `je-part-out-${partner.id}`,
    entryNumber,
    date: partner.exitDate || new Date().toISOString(),
    sourceType: 'partner',
    sourceId: `${partner.id}-exit`,
    description: `تخارج الشريك ${partner.name} وتصفية ${partner.shares} سهم`,
    lines: [
      makeLine('3010', payout, 0, `تخفيض رأس مال الشريك ${partner.name}`),
      settlementMethod === 'treasury'
        ? makeLine('1010', 0, payout, 'سداد قيمة التخارج من الخزينة')
        : makeLine('2300', 0, payout, 'إثبات التزام مستحق للشريك المتخارج'),
    ],
    createdBy,
  });
}

export function createPartnerWithdrawalJournalEntry(
  wd: PartnerWithdrawal,
  entryNumber: number,
  createdBy: string
): JournalEntry {
  return buildBalancedEntry({
    id: `je-wd-${wd.id}`,
    entryNumber,
    date: wd.date,
    sourceType: 'partner',
    sourceId: wd.id,
    description: `مسحوبات ${wd.personName} (${wd.drawFrom === 'profits' ? 'من الأرباح' : 'من رأس المال'})`,
    lines: [
      makeLine(
        wd.drawFrom === 'profits' ? '3200' : '3010',
        wd.amount,
        0,
        wd.note || 'مسحوبات شريك/مالك'
      ),
      makeLine('1010', 0, wd.amount, 'صرف مسحوبات من الخزينة'),
    ],
    createdBy,
  });
}

export function createProfitDistributionJournalEntry(
  dist: ProfitDistribution,
  entryNumber: number,
  createdBy: string
): JournalEntry {
  return buildBalancedEntry({
    id: `je-dist-${dist.id}`,
    entryNumber,
    date: dist.date,
    sourceType: 'profit_distribution',
    sourceId: dist.id,
    description: `توزيع أرباح بإجمالي ${dist.totalAmount}`,
    lines: [
      makeLine('3200', dist.totalAmount, 0, 'إثبات توزيع أرباح على المالك والشركاء'),
      dist.deductFromTreasury
        ? makeLine('1010', 0, dist.totalAmount, 'سداد الأرباح الموزعة من الخزينة')
        : makeLine('2300', 0, dist.totalAmount, 'استحقاق أرباح موزعة غير مصروفة'),
    ],
    createdBy,
  });
}

export function createTaxPaymentJournalEntry(
  tx: TreasuryTransaction,
  entryNumber: number,
  createdBy: string
): JournalEntry {
  return buildBalancedEntry({
    id: `je-tax-${tx.id}`,
    entryNumber,
    date: tx.date,
    sourceType: 'tax_payment',
    sourceId: tx.id,
    branchId: tx.branchId,
    description: tx.title,
    lines: [
      makeLine('2200', tx.amount, 0, 'سداد ضريبة القيمة المضافة المستحقة'),
      makeLine('1010', 0, tx.amount, 'صرف سداد ضريبي من الخزينة'),
    ],
    createdBy,
  });
}

export function createTreasuryManualJournalEntry(
  tx: TreasuryTransaction,
  entryNumber: number,
  createdBy: string,
  customAccounts?: AccountDefinition[]
): JournalEntry {
  const customCode = tx.accountCode || (tx.type === 'in' ? '3010' : '5100');
  return buildBalancedEntry({
    id: `je-tr-${tx.id}`,
    entryNumber,
    date: tx.date,
    sourceType: 'treasury_manual',
    sourceId: tx.id,
    branchId: tx.branchId,
    description: tx.title,
    lines:
      tx.type === 'in'
        ? [
            makeLine('1010', tx.amount, 0, tx.title, customAccounts),
            makeLine(customCode, 0, tx.amount, 'مقابل إيداع خزينة', customAccounts),
          ]
        : [
            makeLine(customCode, tx.amount, 0, tx.title, customAccounts),
            makeLine('1010', 0, tx.amount, 'سحب يدوي من الخزينة', customAccounts),
          ],
    createdBy,
  });
}

export function createChequeJournalEntry(
  tx: TreasuryTransaction,
  entryNumber: number,
  createdBy: string,
  direction: 'incoming' | 'outgoing'
): JournalEntry {
  const amt = roundMoney(tx.amount);
  return buildBalancedEntry({
    id: `je-chq-${tx.id}`,
    entryNumber,
    date: tx.date,
    sourceType: 'receipt',
    sourceId: tx.id,
    branchId: tx.branchId,
    description: tx.title,
    lines:
      direction === 'incoming'
        ? [
            makeLine('1010', amt, 0, tx.title),
            makeLine('1100', 0, amt, 'تحصيل شيك عميل'),
          ]
        : [
            makeLine('2010', amt, 0, tx.title),
            makeLine('1010', 0, amt, 'صرف شيك مورد من الخزينة'),
          ],
    createdBy,
  });
}

export function createInstallmentJournalEntry(
  tx: TreasuryTransaction,
  entryNumber: number,
  createdBy: string
): JournalEntry {
  const amt = roundMoney(tx.amount);
  return buildBalancedEntry({
    id: `je-inst-${tx.id}`,
    entryNumber,
    date: tx.date,
    sourceType: 'receipt',
    sourceId: tx.id,
    branchId: tx.branchId,
    description: tx.title,
    lines: [
      makeLine('1010', amt, 0, tx.title),
      makeLine('1100', 0, amt, 'سداد قسط عميل'),
    ],
    createdBy,
  });
}

export function createShiftAdjustmentJournalEntry(
  tx: TreasuryTransaction,
  entryNumber: number,
  createdBy: string
): JournalEntry {
  const amt = roundMoney(tx.amount);
  return buildBalancedEntry({
    id: `je-shift-${tx.id}`,
    entryNumber,
    date: tx.date,
    sourceType: 'treasury_manual',
    sourceId: tx.id,
    branchId: tx.branchId,
    description: tx.title,
    lines:
      tx.type === 'in'
        ? [
            makeLine('1010', amt, 0, tx.title),
            makeLine('5200', 0, amt, 'فائض جرد وردية الكاشير'),
          ]
        : [
            makeLine('5200', amt, 0, 'عجز جرد وردية الكاشير'),
            makeLine('1010', 0, amt, tx.title),
          ],
    createdBy,
  });
}

export function createManualJournalEntry(params: {
  id: string;
  entryNumber: number;
  date: string;
  branchId?: string;
  description: string;
  lines: Array<{
    accountCode: string;
    debit: number;
    credit: number;
    memo?: string;
  }>;
  createdBy: string;
  customAccounts?: AccountDefinition[];
}): JournalEntry {
  const builtLines = params.lines
    .map((l) =>
      makeLine(l.accountCode, l.debit, l.credit, l.memo, params.customAccounts)
    )
    .filter((l) => l.debit > 0 || l.credit > 0);
  if (builtLines.length < 2) {
    throw new Error('القيد اليدوي يجب أن يحتوي على طرفين (مدين ودائن) على الأقل.');
  }
  const sumDebit = roundMoney(builtLines.reduce((s, l) => s + l.debit, 0));
  const sumCredit = roundMoney(builtLines.reduce((s, l) => s + l.credit, 0));
  if (Math.abs(sumDebit - sumCredit) >= 0.01) {
    throw new Error(
      `القيد غير متوازن: إجمالي المدين (${sumDebit}) لا يساوي إجمالي الدائن (${sumCredit}).`
    );
  }
  return buildBalancedEntry({
    id: params.id,
    entryNumber: params.entryNumber,
    date: params.date,
    sourceType: 'manual',
    sourceId: params.id,
    branchId: params.branchId,
    description: params.description.trim() || 'قيد يومية يدوي',
    lines: builtLines,
    createdBy: params.createdBy,
  });
}

/**
 * يولد القيود الافتتاحية والقيود الناقصة للبيانات القائمة بحيث يكون دفتر اليومية وميزان المراجعة مطابقين تماماً.
 */
export function generateBaselineJournalEntries(
  state: Pick<
    StoreState,
    | 'products'
    | 'customers'
    | 'invoices'
    | 'salesReturns'
    | 'purchaseInvoices'
    | 'purchaseReturns'
    | 'receiptVouchers'
    | 'disbursements'
    | 'expenses'
    | 'stockAdjustments'
    | 'partners'
    | 'partnerWithdrawals'
    | 'profitDistributions'
    | 'treasuryOpeningBalance'
    | 'treasuryTransactions'
    | 'journalEntries'
    | 'ownerName'
  >
): { entries: JournalEntry[]; nextJournalNumber: number } {
  const existing = [...(state.journalEntries || [])];
  const seenKeys = new Set(existing.map((e) => `${e.sourceType}:${e.sourceId}`));
  let seq = existing.reduce((m, e) => Math.max(m, e.entryNumber), 0) + 1;

  const added: JournalEntry[] = [];
  const pushIfMissing = (entry: JournalEntry) => {
    const key = `${entry.sourceType}:${entry.sourceId}`;
    if (seenKeys.has(key) || entry.lines.length === 0) return;
    seenKeys.add(key);
    added.push(entry);
  };

  // Opening balance entry reflecting initial cash, receivables, inventory vs initial payables & owner equity
  if (!seenKeys.has('opening:init-store')) {
    const openingCash = roundMoney(Math.max(0, state.treasuryOpeningBalance));
    const openingReceivables = roundMoney(
      state.customers
        .filter((c) => c.type !== 'supplier' && c.openingBalance > 0)
        .reduce((s, c) => s + c.openingBalance, 0)
    );
    const openingInventory = roundMoney(
      state.products.reduce((s, p) => s + p.stock * p.purchasePrice, 0)
    );
    const openingPayables = roundMoney(
      state.customers
        .filter((c) => c.type === 'supplier' && c.openingBalance > 0)
        .reduce((s, c) => s + c.openingBalance, 0)
    );
    const netOwnerCapital = roundMoney(
      openingCash + openingReceivables + openingInventory - openingPayables
    );
    const openingLines: JournalLine[] = [];
    if (openingCash > 0)
      openingLines.push(makeLine('1010', openingCash, 0, 'رصيد الخزينة الافتتاحي'));
    if (openingReceivables > 0)
      openingLines.push(
        makeLine('1100', openingReceivables, 0, 'أرصدة العملاء الافتتاحية')
      );
    if (openingInventory > 0)
      openingLines.push(
        makeLine('1200', openingInventory, 0, 'بضاعة أول المدة بالتكلفة')
      );
    if (openingPayables > 0)
      openingLines.push(
        makeLine('2010', 0, openingPayables, 'أرصدة الموردين الافتتاحية')
      );
    if (netOwnerCapital > 0) {
      openingLines.push(
        makeLine('3010', 0, netOwnerCapital, 'صافي رأس المال الافتتاحي')
      );
    } else if (netOwnerCapital < 0) {
      openingLines.push(
        makeLine('3010', Math.abs(netOwnerCapital), 0, 'عجز افتتاحي مرحل')
      );
    }

    if (openingLines.length >= 2) {
      pushIfMissing(
        buildBalancedEntry({
          id: 'je-opening-init',
          entryNumber: seq++,
          date: new Date(Date.now() - 86400000 * 30).toISOString(),
          sourceType: 'opening',
          sourceId: 'init-store',
          description: 'القيد الافتتاحي للأرصدة وبداية النشاط',
          lines: openingLines,
          createdBy: state.ownerName || 'النظام',
        })
      );
    }
  }

  state.purchaseInvoices.forEach((pur) => {
    pushIfMissing(createPurchaseJournalEntry(pur, seq++, pur.createdBy || 'النظام'));
  });
  state.purchaseReturns.forEach((ret) => {
    pushIfMissing(
      createPurchaseReturnJournalEntry(ret, seq++, ret.createdBy || 'النظام')
    );
  });
  state.invoices.forEach((inv) => {
    pushIfMissing(createSaleJournalEntry(inv, seq++, inv.cashierName || 'النظام'));
  });
  state.salesReturns.forEach((sr) => {
    pushIfMissing(createSalesReturnJournalEntry(sr, seq++, sr.createdBy || 'النظام'));
  });
  state.receiptVouchers.forEach((rv) => {
    pushIfMissing(createReceiptJournalEntry(rv, seq++, rv.createdBy || 'النظام'));
  });

  const expCoveredIds = new Set(
    state.disbursements.map((d) => d.expenseId).filter(Boolean)
  );
  state.disbursements.forEach((d) => {
    pushIfMissing(createDisbursementJournalEntry(d, seq++, d.createdBy || 'النظام'));
  });
  state.expenses.forEach((exp) => {
    if (!expCoveredIds.has(exp.id)) {
      pushIfMissing(createExpenseJournalEntry(exp, seq++, state.ownerName || 'النظام'));
    }
  });

  state.stockAdjustments.forEach((adj) => {
    pushIfMissing(
      createStockAdjustmentJournalEntry(adj, seq++, adj.createdBy || 'النظام')
    );
  });
  state.partners.forEach((p) => {
    pushIfMissing(
      createPartnerEntryJournalEntry(p, seq++, state.ownerName || 'النظام')
    );
    if (p.status === 'exited' && (p.exitPayout || 0) > 0) {
      pushIfMissing(
        createPartnerExitJournalEntry(
          p,
          p.exitPayout || 0,
          p.settlementMethod || 'treasury',
          seq++,
          state.ownerName || 'النظام'
        )
      );
    }
  });
  state.partnerWithdrawals.forEach((wd) => {
    pushIfMissing(
      createPartnerWithdrawalJournalEntry(wd, seq++, wd.createdBy || 'النظام')
    );
  });
  state.profitDistributions.forEach((dist) => {
    pushIfMissing(
      createProfitDistributionJournalEntry(dist, seq++, dist.createdBy || 'النظام')
    );
  });
  state.treasuryTransactions.forEach((tx) => {
    if (tx.source === 'tax_payment') {
      pushIfMissing(createTaxPaymentJournalEntry(tx, seq++, tx.actor || 'النظام'));
    } else if (tx.source === 'manual' || tx.source === 'opening') {
      pushIfMissing(
        createTreasuryManualJournalEntry(tx, seq++, tx.actor || 'النظام')
      );
    } else if (tx.source === 'cheque') {
      pushIfMissing(
        createChequeJournalEntry(
          tx,
          seq++,
          tx.actor || 'النظام',
          tx.type === 'in' ? 'incoming' : 'outgoing'
        )
      );
    } else if (tx.source === 'installment') {
      pushIfMissing(
        createInstallmentJournalEntry(tx, seq++, tx.actor || 'النظام')
      );
    } else if (tx.source === 'shift_adjustment') {
      pushIfMissing(
        createShiftAdjustmentJournalEntry(tx, seq++, tx.actor || 'النظام')
      );
    }
  });

  const combined = [...added, ...existing].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );
  return { entries: combined, nextJournalNumber: seq };
}

export interface TrialBalanceRow {
  accountCode: JournalAccountCode;
  accountName: string;
  group: AccountMeta['group'];
  groupLabel: string;
  debitTotal: number;
  creditTotal: number;
  netDebit: number;
  netCredit: number;
}

export interface TrialBalanceReport {
  rows: TrialBalanceRow[];
  totalDebit: number;
  totalCredit: number;
  totalNetDebit: number;
  totalNetCredit: number;
  difference: number;
  isBalanced: boolean;
  entryCount: number;
}

export function computeTrialBalance(
  entries: JournalEntry[],
  customAccounts?: AccountDefinition[]
): TrialBalanceReport {
  const catalog = getEffectiveAccountCatalog(customAccounts);
  const agg = new Map<
    JournalAccountCode,
    { debitTotal: number; creditTotal: number; fallbackName?: string }
  >();

  Object.keys(catalog).forEach((code) => {
    agg.set(code, { debitTotal: 0, creditTotal: 0 });
  });

  entries.forEach((entry) => {
    entry.lines.forEach((line) => {
      const bucket = agg.get(line.accountCode) || {
        debitTotal: 0,
        creditTotal: 0,
        fallbackName: line.accountName,
      };
      bucket.debitTotal = roundMoney(bucket.debitTotal + line.debit);
      bucket.creditTotal = roundMoney(bucket.creditTotal + line.credit);
      if (!bucket.fallbackName && line.accountName) {
        bucket.fallbackName = line.accountName;
      }
      agg.set(line.accountCode, bucket);
    });
  });

  const rows: TrialBalanceRow[] = [];
  let totalDebit = 0;
  let totalCredit = 0;
  let totalNetDebit = 0;
  let totalNetCredit = 0;

  Array.from(agg.keys())
    .sort((a, b) => a.localeCompare(b))
    .forEach((code) => {
      const meta = catalog[code];
      const totals = agg.get(code) || { debitTotal: 0, creditTotal: 0 };
      if (totals.debitTotal === 0 && totals.creditTotal === 0) return;

      const net = roundMoney(totals.debitTotal - totals.creditTotal);
      const netDebit = net > 0 ? net : 0;
      const netCredit = net < 0 ? roundMoney(Math.abs(net)) : 0;

      totalDebit = roundMoney(totalDebit + totals.debitTotal);
      totalCredit = roundMoney(totalCredit + totals.creditTotal);
      totalNetDebit = roundMoney(totalNetDebit + netDebit);
      totalNetCredit = roundMoney(totalNetCredit + netCredit);

      rows.push({
        accountCode: code,
        accountName: meta?.name || totals.fallbackName || `حساب ${code}`,
        group: meta?.group || 'expense',
        groupLabel: meta?.groupLabel || ACCOUNT_GROUP_LABELS[meta?.group || 'expense'],
        debitTotal: totals.debitTotal,
        creditTotal: totals.creditTotal,
        netDebit,
        netCredit,
      });
    });

  const difference = roundMoney(Math.abs(totalDebit - totalCredit));
  const netDiff = roundMoney(Math.abs(totalNetDebit - totalNetCredit));

  return {
    rows,
    totalDebit,
    totalCredit,
    totalNetDebit,
    totalNetCredit,
    difference: Math.max(difference, netDiff),
    isBalanced: difference < 0.02 && netDiff < 0.02,
    entryCount: entries.length,
  };
}

