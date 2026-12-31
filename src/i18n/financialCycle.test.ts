import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { INITIAL_STORE_STATE } from '../data/seedData';
import {
  formatCurrency,
  formatDateArabic,
  formatNumber,
} from '../utils/formatters';
import { buildMonthlyPartnerReport } from '../utils/phase10';
import {
  buildBalanceSheet,
  buildIncomeStatement,
  buildItemMovementLedger,
  buildUnifiedAccountStatement,
  computeMonthlyPayrollSummary,
} from '../utils/phase8';
import { computeCompanyValuation, computeVatSummary } from '../utils/valuation';
import {
  getNestedString,
  setActiveRuntimeLocale,
  translateKey,
} from './engine';
import { ar } from './locales/ar';
import { en } from './locales/en';
import { formatValuationMethodLabel } from './valuationLabel';

function computeFullCycleSnapshot() {
  const state = INITIAL_STORE_STATE;
  const totalPurchases = Number(
    state.purchaseInvoices.reduce((s, p) => s + p.total, 0).toFixed(2)
  );
  const totalPurchaseReturns = Number(
    state.purchaseReturns.reduce((s, r) => s + r.total, 0).toFixed(2)
  );
  const totalSales = Number(
    state.invoices.reduce((s, i) => s + i.total, 0).toFixed(2)
  );
  const totalSalesReturns = Number(
    state.salesReturns.reduce((s, r) => s + r.total, 0).toFixed(2)
  );
  const totalReceipts = Number(
    state.receiptVouchers.reduce((s, r) => s + r.amount, 0).toFixed(2)
  );
  const totalDisbursements = Number(
    state.disbursements.reduce((s, p) => s + p.amount, 0).toFixed(2)
  );
  const totalExpenses = Number(
    state.expenses.reduce((s, e) => s + e.amount, 0).toFixed(2)
  );
  const totalCheques = Number(
    state.cheques.reduce((s, c) => s + c.amount, 0).toFixed(2)
  );
  const totalInstallmentsRemaining = Number(
    state.installmentPlans
      .reduce(
        (s, plan) =>
          s +
          plan.installments
            .filter((it) => it.status !== 'paid')
            .reduce((is, it) => is + Math.max(0, it.amount - (it.paidAmount || 0)), 0),
        0
      )
      .toFixed(2)
  );

  const vat = computeVatSummary({
    invoices: state.invoices,
    salesReturns: state.salesReturns,
    purchaseInvoices: state.purchaseInvoices,
    purchaseReturns: state.purchaseReturns,
    treasuryTransactions: state.treasuryTransactions,
  });

  const incomeStatement = buildIncomeStatement(state);
  const balanceSheet = buildBalanceSheet(state);

  const valuationCost = computeCompanyValuation({
    products: state.products,
    customers: state.customers,
    invoices: state.invoices,
    salesReturns: state.salesReturns,
    purchaseInvoices: state.purchaseInvoices,
    purchaseReturns: state.purchaseReturns,
    treasuryOpeningBalance: state.treasuryOpeningBalance,
    treasuryTransactions: state.treasuryTransactions,
    ownerShares: state.ownerShares,
    partners: state.partners,
    otherLiabilities: state.otherLiabilities,
    valuationMethod: 'cost',
    goodwillAmount: 0,
  });

  const valuationSell = computeCompanyValuation({
    products: state.products,
    customers: state.customers,
    invoices: state.invoices,
    salesReturns: state.salesReturns,
    purchaseInvoices: state.purchaseInvoices,
    purchaseReturns: state.purchaseReturns,
    treasuryOpeningBalance: state.treasuryOpeningBalance,
    treasuryTransactions: state.treasuryTransactions,
    ownerShares: state.ownerShares,
    partners: state.partners,
    otherLiabilities: state.otherLiabilities,
    valuationMethod: 'sell',
    goodwillAmount: 0,
  });

  const valuationMidpoint = computeCompanyValuation({
    products: state.products,
    customers: state.customers,
    invoices: state.invoices,
    salesReturns: state.salesReturns,
    purchaseInvoices: state.purchaseInvoices,
    purchaseReturns: state.purchaseReturns,
    treasuryOpeningBalance: state.treasuryOpeningBalance,
    treasuryTransactions: state.treasuryTransactions,
    ownerShares: state.ownerShares,
    partners: state.partners,
    otherLiabilities: state.otherLiabilities,
    valuationMethod: 'midpoint',
    valuationMidpointPercent: 50,
    goodwillAmount: 0,
  });

  const firstEmployee = state.employees[0];
  const monthKey = new Date().toISOString().slice(0, 7);
  const payroll = firstEmployee
    ? computeMonthlyPayrollSummary({
        employee: firstEmployee,
        monthKey,
        attendanceRecords: state.employeeAttendance,
        invoices: state.invoices,
        salesReturns: state.salesReturns,
      })
    : null;

  const firstProduct = state.products[0];
  const itemLedger = firstProduct
    ? buildItemMovementLedger(state, firstProduct.id)
    : [];
  const itemLedgerFinalQty = itemLedger.length
    ? itemLedger[itemLedger.length - 1].runningQty
    : 0;

  const firstCustomer = state.customers.find((c) => c.type !== 'supplier');
  const unifiedStatement = firstCustomer
    ? buildUnifiedAccountStatement(state, firstCustomer.id)
    : [];
  const unifiedFinalBalance = unifiedStatement.length
    ? unifiedStatement[unifiedStatement.length - 1].runningBalance
    : 0;

  const activePartner = state.partners.find((p) => p.status === 'active');
  const partnerReport = buildMonthlyPartnerReport({
    month: monthKey,
    holderId: activePartner ? activePartner.id : 'owner',
    storeName: state.settings.storeName,
    currency: state.settings.currency,
    products: state.products,
    customers: state.customers,
    invoices: state.invoices,
    salesReturns: state.salesReturns,
    purchaseInvoices: state.purchaseInvoices,
    purchaseReturns: state.purchaseReturns,
    treasuryOpeningBalance: state.treasuryOpeningBalance,
    treasuryTransactions: state.treasuryTransactions,
    ownerName: state.ownerName,
    ownerShares: state.ownerShares,
    ownerDistributedProfits: state.ownerDistributedProfits,
    partners: state.partners,
    profitDistributions: state.profitDistributions,
    sharePriceHistory: state.sharePriceHistory,
    otherLiabilities: state.otherLiabilities,
    valuationMethod: 'cost',
    valuationMidpointPercent: 50,
    goodwillAmount: 0,
  });

  return {
    totalPurchases,
    totalPurchaseReturns,
    totalSales,
    totalSalesReturns,
    totalReceipts,
    totalDisbursements,
    totalExpenses,
    totalCheques,
    totalInstallmentsRemaining,
    vat,
    incomeStatement: {
      grossSalesExTax: incomeStatement.grossSalesExTax,
      salesReturnsExTax: incomeStatement.salesReturnsExTax,
      netSales: incomeStatement.netSales,
      cogs: incomeStatement.cogs,
      grossProfit: incomeStatement.grossProfit,
      grossMarginPercent: incomeStatement.grossMarginPercent,
      totalOperatingExpenses: incomeStatement.totalOperatingExpenses,
      stockVarianceImpact: incomeStatement.stockVarianceImpact,
      netOperatingProfit: incomeStatement.netOperatingProfit,
      vatCollected: incomeStatement.vatCollected,
      vatInput: incomeStatement.vatInput,
    },
    balanceSheet: {
      treasuryCash: balanceSheet.assets.treasuryCash,
      customerReceivables: balanceSheet.assets.customerReceivables,
      inventoryCost: balanceSheet.assets.inventoryCost,
      totalAssets: balanceSheet.assets.totalAssets,
      totalLiabilities: balanceSheet.liabilities.totalLiabilities,
      totalEquity: balanceSheet.equity.totalEquity,
      totalLiabilitiesAndEquity: balanceSheet.totalLiabilitiesAndEquity,
      balanceDiff: balanceSheet.balanceDiff,
      isBalanced: balanceSheet.isBalanced,
    },
    valuationCost: {
      inventoryValuation: valuationCost.inventoryValuation,
      companyEquity: valuationCost.companyEquity,
      totalShares: valuationCost.totalShares,
      sharePrice: valuationCost.sharePrice,
    },
    valuationSell: {
      inventoryValuation: valuationSell.inventoryValuation,
      companyEquity: valuationSell.companyEquity,
      sharePrice: valuationSell.sharePrice,
    },
    valuationMidpoint: {
      inventoryValuation: valuationMidpoint.inventoryValuation,
      companyEquity: valuationMidpoint.companyEquity,
      sharePrice: valuationMidpoint.sharePrice,
    },
    payroll: payroll
      ? {
          baseSalary: firstEmployee.baseSalary,
          attendanceDeduction: payroll.attendanceDeduction,
          commissionAmount: payroll.commissionAmount,
          suggestedNetSalary: payroll.suggestedNetSalary,
        }
      : null,
    itemLedgerCount: itemLedger.length,
    itemLedgerFinalQty,
    unifiedStatementCount: unifiedStatement.length,
    unifiedFinalBalance,
    partnerReport: {
      shares: partnerReport.shares,
      ownershipPercent: partnerReport.ownershipPercent,
      currentSharePrice: partnerReport.currentSharePrice,
      currentStakeValue: partnerReport.currentStakeValue,
      totalEconomicReturn: partnerReport.totalEconomicReturn,
      roiPct: partnerReport.roiPct,
    },
  };
}

test('full financial cycle numbers and formulas are identical in Arabic and English', () => {
  setActiveRuntimeLocale({
    language: 'ar',
    numeralSystem: 'arab',
    calendarType: 'hijri',
  });
  const arSnapshot = computeFullCycleSnapshot();

  setActiveRuntimeLocale({
    language: 'en',
    numeralSystem: 'latn',
    calendarType: 'gregorian',
  });
  const enSnapshot = computeFullCycleSnapshot();

  assert.deepEqual(enSnapshot, arSnapshot);
  assert.equal(enSnapshot.balanceSheet.isBalanced, true);
  assert.ok(enSnapshot.balanceSheet.totalAssets > 0);
  assert.ok(enSnapshot.totalPurchases > 0);
  assert.ok(enSnapshot.totalSales > 0);
  assert.ok(enSnapshot.valuationCost.sharePrice > 0);
  assert.ok(enSnapshot.valuationSell.sharePrice >= enSnapshot.valuationMidpoint.sharePrice);
  assert.ok(enSnapshot.valuationMidpoint.sharePrice >= enSnapshot.valuationCost.sharePrice);

  console.log('FINANCIAL_CYCLE_SUMMARY=' + JSON.stringify(enSnapshot));

  // Restore default runtime locale
  setActiveRuntimeLocale({
    language: 'ar',
    numeralSystem: 'latn',
    calendarType: 'gregorian',
  });
});

test('currency, numerals, dates, and valuation method labels format accurately in AR and EN', () => {
  const sampleDate = '2026-06-15T10:30:00.000Z';

  setActiveRuntimeLocale({
    language: 'ar',
    numeralSystem: 'arab',
    calendarType: 'hijri',
  });
  const arCurr = formatCurrency(1250.5, 'ج.م');
  const arNum = formatNumber(42);
  const arDate = formatDateArabic(sampleDate);
  const tAr = (key: string, vars?: Record<string, string | number>) =>
    translateKey(key, vars, 'ar', ar, ar);
  const arCost = formatValuationMethodLabel(tAr, 'cost');
  const arSell = formatValuationMethodLabel(tAr, 'sell');
  const arMid = formatValuationMethodLabel(tAr, 'midpoint', 50);

  assert.ok(arCurr.includes('ج.م'), `Expected ج.م in ${arCurr}`);
  assert.match(arCurr, /[٠-٩]/);
  assert.match(arNum, /[٠-٩]/);
  assert.ok(arDate.length > 4);
  assert.equal(arCost, 'بسعر التكلفة');
  assert.equal(arSell, 'بسعر البيع');
  assert.ok(arMid.includes('٥٠'), `Expected Arabic numeral 50 in ${arMid}`);

  setActiveRuntimeLocale({
    language: 'en',
    numeralSystem: 'latn',
    calendarType: 'gregorian',
  });
  const enCurr = formatCurrency(1250.5, 'ج.م');
  const enNum = formatNumber(42);
  const enDate = formatDateArabic(sampleDate);
  const tEn = (key: string, vars?: Record<string, string | number>) =>
    translateKey(key, vars, 'en', en, ar);
  const enCost = formatValuationMethodLabel(tEn, 'cost');
  const enSell = formatValuationMethodLabel(tEn, 'sell');
  const enMid = formatValuationMethodLabel(tEn, 'midpoint', 50);

  assert.ok(enCurr.includes('EGP'), `Expected EGP in ${enCurr}`);
  assert.match(enCurr, /1,250\.50/);
  assert.equal(enNum, '42');
  assert.ok(enDate.includes('2026'), `Expected 2026 in ${enDate}`);
  assert.notEqual(arDate, enDate);
  assert.equal(enCost, 'At Cost Price');
  assert.equal(enSell, 'At Selling Price');
  assert.ok(enMid.includes('50'), `Expected Latin numeral 50 in ${enMid}`);

  // Restore default
  setActiveRuntimeLocale({
    language: 'ar',
    numeralSystem: 'latn',
    calendarType: 'gregorian',
  });
});

test('every literal t() key across all 30 B1+B3 files exists in both AR and EN dictionaries', () => {
  const snapshotPath = path.resolve('src/i18n/auditSnapshot.json');
  const snapshot = JSON.parse(fs.readFileSync(snapshotPath, 'utf8')) as {
    entries: Array<{ file: string; scope: string }>;
  };

  const inScopeFiles = snapshot.entries.filter(
    (entry) => entry.scope === 'B1' || entry.scope === 'B3'
  );
  assert.equal(inScopeFiles.length, 30, `Expected 30 B1+B3 files, got ${inScopeFiles.length}`);

  const keyRegex = /\bt\(\s*(['"])([A-Za-z0-9_.-]+)\1/g;
  const missingInAr: string[] = [];
  const missingInEn: string[] = [];
  let checkedCalls = 0;

  for (const entry of inScopeFiles) {
    const content = fs.readFileSync(path.resolve(entry.file), 'utf8');
    let match: RegExpExecArray | null;
    while ((match = keyRegex.exec(content)) !== null) {
      const key = match[2];
      // Skip keys that intentionally use plural base lookup when _other exists
      const arDirect = getNestedString(ar, key);
      const arPlural = getNestedString(ar, `${key}_other`);
      const enDirect = getNestedString(en, key);
      const enPlural = getNestedString(en, `${key}_other`);

      checkedCalls += 1;
      if (arDirect === undefined && arPlural === undefined) {
        missingInAr.push(`${entry.file}: ${key}`);
      }
      if (enDirect === undefined && enPlural === undefined) {
        missingInEn.push(`${entry.file}: ${key}`);
      }
    }
  }

  assert.ok(checkedCalls > 2000, `Expected >2000 literal t() calls, got ${checkedCalls}`);
  assert.deepEqual(missingInAr, [], `Missing keys in AR:\n${missingInAr.join('\n')}`);
  assert.deepEqual(missingInEn, [], `Missing keys in EN:\n${missingInEn.join('\n')}`);
});
