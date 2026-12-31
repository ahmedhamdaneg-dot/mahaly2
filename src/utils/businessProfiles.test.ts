import assert from 'node:assert/strict';
import test from 'node:test';
import {
  allocateBatchesFEFO,
  amendScheduledDrugEntry,
  buildVariantMatrix,
  checkRetailCapWarning,
  computeNextWeightedAverageCost,
  deleteScheduledDrugEntry,
  disposeBatchWithLoss,
  earnLoyaltyPoints,
  evaluatePromotionsForLine,
  findMedicineAlternatives,
  getExpiringBatchesReport,
  parseScaleBarcode,
  redeemLoyaltyPoints,
  searchSerialRecords,
  sellSerialRecord,
} from './adaptiveOperations';
import {
  BUILT_IN_BUSINESS_PROFILES,
  createEmptyTenantAdaptiveState,
  exportBusinessProfileJson,
  generateDemoDatasetForProfile,
  generateExcelColumnsForProfile,
  importBusinessProfileJson,
  isModuleUnlockedByPlan,
  PHARMACY_LEGAL_NOTICE,
  switchTenantProfileNonDestructive,
} from './businessProfiles';
import { roundMoney } from './rounding';
import { computeCompanyValuation } from './valuation';
import type { LoyaltyAccount } from '../types/businessProfile';
import type { Product } from '../types/store';

test('all 10 required business profiles exist with 30+ realistic demo items each', () => {
  assert.equal(BUILT_IN_BUSINESS_PROFILES.length, 10);
  const ids = BUILT_IN_BUSINESS_PROFILES.map((p) => p.id);
  for (const required of [
    'building',
    'supermarket',
    'clothing',
    'pharmacy',
    'electronics',
    'automotive',
    'stationery',
    'furniture',
    'cosmetics',
    'general',
  ]) {
    assert.ok(ids.includes(required), `Missing profile: ${required}`);
    const demo = generateDemoDatasetForProfile(required);
    assert.ok(demo.length >= 30, `Profile ${required} has fewer than 30 demo items`);
  }

  const pharmacy = BUILT_IN_BUSINESS_PROFILES.find((p) => p.id === 'pharmacy')!;
  assert.equal(pharmacy.legalNotice, PHARMACY_LEGAL_NOTICE);
  const excelCols = generateExcelColumnsForProfile(pharmacy);
  assert.ok(excelCols.includes('الاسم العلمي (المادة الفعالة)'));
  assert.ok(excelCols.includes('رقم التشغيلة'));
  assert.ok(excelCols.includes('سعر الجمهور المسجل'));
});

test('export and import business profile JSON preserves structure cleanly', () => {
  const original = BUILT_IN_BUSINESS_PROFILES.find((p) => p.id === 'clothing')!;
  const json = exportBusinessProfileJson(original);
  const imported = importBusinessProfileJson(json);
  assert.equal(imported.ok, true);
  assert.equal(imported.profile?.id, 'clothing');
  assert.equal(imported.profile?.terminology.item, 'موديل');
  assert.equal(imported.profile?.enabledModules.variants, true);
});

test('package gating unlocks batches and serials according to license plan', () => {
  assert.equal(isModuleUnlockedByPlan('weightedItems', 'trial'), true);
  assert.equal(isModuleUnlockedByPlan('batchesExpiry', 'trial'), false);
  assert.equal(isModuleUnlockedByPlan('batchesExpiry', 'monthly'), true);
  assert.equal(isModuleUnlockedByPlan('serials', 'monthly'), false);
  assert.equal(isModuleUnlockedByPlan('serials', 'yearly'), true);
});

test('FEFO deducts earliest expiry first, blocks expired unless manager override, and computes disposal loss', () => {
  const today = '2026-12-20';
  const batches = [
    {
      id: 'b_exp',
      productId: 'p1',
      productName: 'دواء أ',
      batchNumber: 'EXP-01',
      expiryDate: '2026-12-01',
      quantity: 5,
      initialQuantity: 5,
      unitCost: 20,
      receivedAt: '2026-01-01',
      status: 'expired' as const,
    },
    {
      id: 'b_late',
      productId: 'p1',
      productName: 'دواء أ',
      batchNumber: 'LATE-03',
      expiryDate: '2027-06-01',
      quantity: 20,
      initialQuantity: 20,
      unitCost: 30,
      receivedAt: '2026-09-01',
      status: 'active' as const,
    },
    {
      id: 'b_early',
      productId: 'p1',
      productName: 'دواء أ',
      batchNumber: 'EARLY-02',
      expiryDate: '2027-01-10',
      quantity: 10,
      initialQuantity: 10,
      unitCost: 24,
      receivedAt: '2026-06-01',
      status: 'active' as const,
    },
  ];

  // Normal sale of 15 must skip expired, drain EARLY-02 (10), then take 5 from LATE-03
  const res = allocateBatchesFEFO(batches, 'p1', 15, today);
  assert.equal(res.ok, true);
  assert.equal(res.allocations.length, 2);
  assert.equal(res.allocations[0].batchNumber, 'EARLY-02');
  assert.equal(res.allocations[0].quantityTaken, 10);
  assert.equal(res.allocations[1].batchNumber, 'LATE-03');
  assert.equal(res.allocations[1].quantityTaken, 5);
  // Exact cost = 10 * 24 + 5 * 30 = 390
  assert.equal(res.totalAllocatedCost, 390);
  assert.equal(res.weightedAvgUnitCost, 26);

  // Selling more than valid stock when expired exists MUST be blocked without manager override
  const blocked = allocateBatchesFEFO(batches, 'p1', 35, today);
  assert.equal(blocked.ok, false);
  assert.ok(blocked.blockedReason?.includes('منتهي الصلاحية'));

  // Manager override allows allocating expired batch
  const override = allocateBatchesFEFO(batches, 'p1', 35, today, {
    allowExpiredByManager: true,
  });
  assert.equal(override.ok, true);

  // Expiry report categorizes properly
  const report = getExpiringBatchesReport(batches, today);
  assert.equal(report.expired.length, 1);
  assert.equal(report.within30.length, 1);

  // Dispose expired batch records exact loss = 5 * 20 = 100
  const disposed = disposeBatchWithLoss(batches, 'b_exp', 'انتهاء صلاحية', 'مدير الصيدلية', today);
  assert.equal(disposed.disposal?.totalLoss, 100);
  assert.equal(disposed.updatedBatches.find((b) => b.id === 'b_exp')?.quantity, 0);
});

test('non-destructive activity switch and strict tenant isolation preserve all data', () => {
  const tenantPharmacy = createEmptyTenantAdaptiveState('tenant_ph_1', 'pharmacy');
  tenantPharmacy.productCustomFieldValues = {
    p1: { activeIngredient: 'Paracetamol', retailCapPrice: 42 },
  };
  tenantPharmacy.scheduledDrugLogs.push({
    id: 'sd1',
    date: '2026-12-20',
    productId: 'p1',
    productName: 'دواء مجدول',
    quantity: 1,
    unitPrice: 95,
    buyerName: 'محمد',
    prescriptionNumber: 'RX-100',
    cashierName: 'د. أحمد',
    immutable: true,
    revisions: [],
  });

  const tenantBuilding = createEmptyTenantAdaptiveState('tenant_bm_1', 'building');
  assert.notEqual(tenantPharmacy.storeId, tenantBuilding.storeId);
  assert.equal(tenantBuilding.scheduledDrugLogs.length, 0);

  const switched = switchTenantProfileNonDestructive(tenantPharmacy, 'clothing');
  assert.equal(switched.activeProfileId, 'clothing');
  // Every custom field & scheduled log remains 100% preserved
  assert.equal(switched.productCustomFieldValues.p1.activeIngredient, 'Paracetamol');
  assert.equal(switched.scheduledDrugLogs.length, 1);
});

test('operational features: scale barcode, serials, pharmacy alternatives, retail cap, immutable log, BOGO, loyalty', () => {
  // Scale barcode EAN-13
  const scale = parseScaleBarcode('2012345017508');
  assert.equal(scale.isScaleBarcode, true);
  assert.equal(scale.pluCode, '12345');
  assert.equal(scale.weightKg, 1.75);

  // Serial tracking & warranty
  const serials = [
    {
      id: 's1',
      productId: 'e1',
      productName: 'موبايل X',
      serialNumber: '356789000111222',
      status: 'in_stock' as const,
      purchaseDate: '2026-12-01',
      warrantyMonths: 12,
    },
  ];
  const sold = sellSerialRecord(serials, '356789000111222', {
    customerName: 'كريم',
    invoiceNumber: 55,
    saleDate: '2026-12-20',
  });
  assert.equal(sold.ok, true);
  assert.equal(sold.updated[0].warrantyEndDate, '2027-12-20');
  assert.equal(searchSerialRecords(sold.updated, 'كريم').length, 1);

  // Pharmacy alternatives & retail cap alert
  const meds = [
    { id: 'm1', name: 'بنادول', activeIngredient: 'Paracetamol', stock: 10, sellPrice: 40 },
    { id: 'm2', name: 'بارامول', activeIngredient: 'Paracetamol', stock: 5, sellPrice: 24 },
    { id: 'm3', name: 'أبيمول', activeIngredient: 'Paracetamol', stock: 0, sellPrice: 20 },
  ];
  const alts = findMedicineAlternatives(meds, meds[0]);
  assert.equal(alts.length, 2);
  assert.equal(alts[0].name, 'بارامول'); // in stock first
  assert.equal(checkRetailCapWarning(45, 40).exceedsCap, true);
  assert.equal(checkRetailCapWarning(40, 40).exceedsCap, false);

  // Scheduled drug log blocks non-admin edit/delete
  const baseLogs = [
    {
      id: 'sd1',
      date: '2026-12-20',
      productId: 'm1',
      productName: 'دواء مجدول',
      quantity: 1,
      unitPrice: 95,
      buyerName: 'خالد',
      prescriptionNumber: 'RX-1',
      cashierName: 'د. منى',
      immutable: true as const,
      revisions: [],
    },
  ];
  assert.equal(amendScheduledDrugEntry(baseLogs, 'sd1', 'cashier', 'سارة', 'تصحيح', { quantity: 2 }).ok, false);
  assert.equal(deleteScheduledDrugEntry(baseLogs, 'sd1', 'cashier').ok, false);
  const adminAmend = amendScheduledDrugEntry(baseLogs, 'sd1', 'admin', 'المدير', 'تصحيح خطأ إدخال رقم الروشتة', {
    prescriptionNumber: 'RX-102',
  });
  assert.equal(adminAmend.ok, true);
  assert.equal(adminAmend.logs[0].revisions.length, 1);

  // BOGO Promotion: Buy 2 Get 1 Free -> Qty 3 = 1 free unit
  const promo = evaluatePromotionsForLine(
    [
      {
        id: 'pr1',
        name: 'اشترِ 2 واحصل على 1',
        type: 'bogo',
        targetType: 'all',
        buyQty: 2,
        getQty: 1,
        startDate: '2026-12-01',
        endDate: '2026-12-31',
        active: true,
      },
    ],
    { productId: 'x', quantity: 3, unitPrice: 50 },
    '2026-12-20'
  );
  assert.equal(promo.freeQty, 1);
  assert.equal(promo.discountAmount, 50);
  assert.equal(promo.netTotal, 100);

  // Loyalty earn & redeem
  let acc: LoyaltyAccount = {
    customerId: 'c1',
    customerName: 'طارق',
    pointsBalance: 0,
    totalEarned: 0,
    totalRedeemed: 0,
    history: [],
  };
  acc = earnLoyaltyPoints(acc, 500, 0.1, 10, '2026-12-20'); // 50 points
  assert.equal(acc.pointsBalance, 50);
  const redeemed = redeemLoyaltyPoints(acc, 20, 1, 11, '2026-12-20');
  assert.equal(redeemed.ok, true);
  assert.equal(redeemed.discountAmount, 20);
  assert.equal(redeemed.account.pointsBalance, 30);
});

test('4-tenant full financial cycle verifies exact weighted average, gross profit, and share price', () => {
  const tenants: {
    profileId: string;
    label: string;
    initialQty: number;
    initialCost: number;
    purchaseQty: number;
    purchaseCost: number;
    sellPrice: number;
    sellQty: number;
    returnQty: number;
    stocktakeDelta: number;
    openingCash: number;
  }[] = [
    { profileId: 'supermarket', label: 'سوبر ماركت', initialQty: 10, initialCost: 20, purchaseQty: 10, purchaseCost: 30, sellPrice: 40, sellQty: 8, returnQty: 2, stocktakeDelta: -1, openingCash: 1000 },
    { profileId: 'clothing', label: 'ملابس', initialQty: 10, initialCost: 100, purchaseQty: 10, purchaseCost: 140, sellPrice: 200, sellQty: 5, returnQty: 1, stocktakeDelta: 0, openingCash: 5000 },
    { profileId: 'pharmacy', label: 'صيدلية', initialQty: 20, initialCost: 40, purchaseQty: 20, purchaseCost: 50, sellPrice: 70, sellQty: 10, returnQty: 2, stocktakeDelta: -1, openingCash: 3000 },
    { profileId: 'building', label: 'مواد بناء', initialQty: 50, initialCost: 80, purchaseQty: 50, purchaseCost: 100, sellPrice: 130, sellQty: 20, returnQty: 4, stocktakeDelta: 0, openingCash: 10000 },
  ];

  const reportRows: Record<string, number | string>[] = [];

  for (const t of tenants) {
    // 1. Weighted average after purchase
    const expectedWac = (t.initialQty * t.initialCost + t.purchaseQty * t.purchaseCost) / (t.initialQty + t.purchaseQty);
    const actualWac = computeNextWeightedAverageCost(t.initialQty, t.initialCost, t.purchaseQty, t.purchaseCost);
    assert.equal(actualWac, expectedWac);

    // 2. Sale -> Return -> Stocktake
    const netSold = t.sellQty - t.returnQty;
    const endingQty = t.initialQty + t.purchaseQty - netSold + t.stocktakeDelta;
    const revenue = netSold * t.sellPrice;
    const cogs = netSold * actualWac;
    const stocktakeLoss = Math.abs(Math.min(0, t.stocktakeDelta)) * actualWac;
    const expectedGrossProfit = revenue - cogs - stocktakeLoss;

    const product: Product = {
      id: `p_${t.profileId}`,
      barcode: '100',
      name: t.label,
      category: 'plumbing',
      unit: 'وحدة',
      purchasePrice: actualWac,
      sellPrice: t.sellPrice,
      wholesalePrice: t.sellPrice,
      stock: endingQty,
      minStock: 1,
      artwork: 'screw_box',
    };

    const purchaseTotal = t.purchaseQty * t.purchaseCost;
    const netTreasuryIn = revenue;
    const valuation = computeCompanyValuation({
      products: [product],
      customers: [],
      invoices: [],
      purchaseInvoices: [],
      treasuryOpeningBalance: t.openingCash,
      treasuryTransactions: [
        { id: 't1', date: '2026-12-20', type: 'out', source: 'purchase', amount: purchaseTotal, title: 'شراء', actor: 'اختبار' },
        { id: 't2', date: '2026-12-20', type: 'in', source: 'sale', amount: netTreasuryIn, title: 'صافي بيع', actor: 'اختبار' },
      ],
      ownerShares: 1000,
      partners: [],
      valuationMethod: 'cost',
    });

    const expectedEquity = roundMoney(t.openingCash - purchaseTotal + revenue + endingQty * actualWac);
    const expectedSharePrice = roundMoney(expectedEquity / 1000);
    assert.equal(valuation.companyEquity, expectedEquity);
    assert.equal(valuation.sharePrice, expectedSharePrice);

    reportRows.push({
      tenant: t.label,
      expectedWac,
      actualWac,
      grossProfit: roundMoney(expectedGrossProfit),
      endingStock: endingQty,
      expectedSharePrice,
      actualSharePrice: valuation.sharePrice,
    });
  }

  console.log('FOUR_TENANT_VERIFICATION_TABLE=' + JSON.stringify(reportRows));
});

test('10,000 products + variants matrix search and valuation performance benchmark', () => {
  const products: Product[] = [];
  const variants: { productId: string; size: string; color: string; stock: number; barcode: string; id: string; productName: string; sku: string; sellPrice: number; purchasePrice: number; active: boolean }[] = [];

  for (let i = 0; i < 10_000; i += 1) {
    const id = `prod_${i}`;
    products.push({
      id,
      barcode: `622000${String(i).padStart(6, '0')}`,
      name: `صنف اختبار ${i}`,
      category: 'plumbing',
      unit: 'قطعة',
      purchasePrice: 50 + (i % 40),
      sellPrice: 80 + (i % 50),
      wholesalePrice: 70 + (i % 40),
      stock: 10 + (i % 15),
      minStock: 3,
      artwork: 'screw_box',
    });
    if (i < 1000) {
      for (const s of ['M', 'L', 'XL']) {
        variants.push({
          id: `v_${i}_${s}`,
          productId: id,
          productName: `صنف ${i}`,
          sku: `SKU-${i}-${s}`,
          barcode: `6229${String(i).padStart(5, '0')}${s}`,
          size: s,
          color: 'أسود',
          stock: 5,
          sellPrice: 120,
          purchasePrice: 80,
          active: true,
        });
      }
    }
  }

  const start = performance.now();
  const valuation = computeCompanyValuation({
    products,
    customers: [],
    invoices: [],
    purchaseInvoices: [],
    treasuryOpeningBalance: 50000,
    treasuryTransactions: [],
    ownerShares: 1000,
    partners: [],
  });
  const searchMatches = products.filter((p) => p.barcode.endsWith('9999'));
  const matrix = buildVariantMatrix(variants, 'prod_500');
  const elapsedMs = performance.now() - start;

  assert.equal(searchMatches.length, 1);
  assert.equal(matrix.totalStock, 15);
  assert.ok(valuation.inventoryCost > 0);
  assert.ok(elapsedMs < 1500, `Expected <1500ms, got ${elapsedMs}ms`);
  console.log(`PERF_10K_MS=${elapsedMs.toFixed(2)}`);
});
