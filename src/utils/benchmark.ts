import { CategoryId, Invoice, Product } from '../types/store';
import { roundMoney } from './rounding';
import {
  InvoiceSearchIndex,
  ProductSearchIndex,
  paginateSlice,
} from './searchIndex';

export interface BenchmarkResult {
  productCount: number;
  invoiceCount: number;
  datasetGenMs: number;
  productIndexBuildMs: number;
  invoiceIndexBuildMs: number;
  barcodeExactLookupMs: number;
  productSearchMs: number;
  invoiceSearchMs: number;
  paginationSliceMs: number;
  valuationScanMs: number;
  totalInventoryCost: number;
  totalSalesRevenue: number;
  passed: boolean;
}

const SAMPLE_CATEGORIES: CategoryId[] = [
  'plumbing',
  'electrical',
  'painting',
  'hardware',
  'carpentry',
  'tools',
];

const SAMPLE_NAMES = [
  'ماسورة PVC ضغط عالي',
  'كابل كهرباء نحاس',
  'جالون دهان أكريليك',
  'محبس نحاس إيطالي',
  'مفتاح تشغيل مزدوج',
  'صندوق مسامير صلب',
  'لوح خشب زان مجفف',
  'شنيور كهربائي دقاق',
];

export function generateSyntheticDataset(
  productCount = 10000,
  invoiceCount = 50000
): { products: Product[]; invoices: Invoice[] } {
  const products: Product[] = new Array(productCount);
  for (let i = 0; i < productCount; i++) {
    const cost = 20 + (i % 180);
    const sell = roundMoney(cost * 1.25);
    products[i] = {
      id: `bench-p-${i}`,
      barcode: `62200${String(10000000 + i)}`,
      name: `${SAMPLE_NAMES[i % SAMPLE_NAMES.length]} موديل ${i + 1}`,
      category: SAMPLE_CATEGORIES[i % SAMPLE_CATEGORIES.length],
      subCategory: `فئة فرعية ${(i % 24) + 1}`,
      unit: i % 3 === 0 ? 'متر' : 'قطعة',
      purchasePrice: cost,
      sellPrice: sell,
      wholesalePrice: roundMoney(cost * 1.15),
      contractorPrice: roundMoney(cost * 1.18),
      stock: 5 + (i % 95),
      minStock: 10,
      artwork: 'pvc_pipe',
    };
  }

  const invoices: Invoice[] = new Array(invoiceCount);
  const baseDate = Date.now();
  for (let j = 0; j < invoiceCount; j++) {
    const p = products[j % productCount];
    const qty = (j % 4) + 1;
    const subtotal = roundMoney(p.sellPrice * qty);
    const taxAmount = roundMoney(subtotal * 0.14);
    const total = roundMoney(subtotal + taxAmount);
    const isCash = j % 4 !== 0;

    invoices[j] = {
      id: `bench-inv-${j}`,
      invoiceNumber: 10000 + j,
      createdAt: new Date(baseDate - j * 60000).toISOString(),
      customerId: isCash ? null : `bench-c-${j % 500}`,
      customerName: isCash ? 'عميل نقدي' : `مقاول رقم ${(j % 500) + 1}`,
      items: [
        {
          productId: p.id,
          barcode: p.barcode,
          name: p.name,
          unit: p.unit,
          sellPrice: p.sellPrice,
          purchasePrice: p.purchasePrice,
          quantity: qty,
          artwork: p.artwork,
        },
      ],
      subtotal,
      discount: 0,
      taxRate: 14,
      taxAmount,
      total,
      paymentMethod: isCash ? 'cash' : 'credit',
      paidAmount: isCash ? total : 0,
      remainingAmount: isCash ? 0 : total,
      cashierName: 'كاشير الاختبار',
      branchId: j % 2 === 0 ? 'br-main' : 'br-industrial',
    };
  }

  return { products, invoices };
}

export function runScalePerformanceBenchmark(
  productCount = 10000,
  invoiceCount = 50000
): BenchmarkResult {
  const t0 = performance.now();
  const { products, invoices } = generateSyntheticDataset(
    productCount,
    invoiceCount
  );
  const t1 = performance.now();

  const pIdx = new ProductSearchIndex(products);
  const t2 = performance.now();

  const iIdx = new InvoiceSearchIndex(invoices);
  const t3 = performance.now();

  const targetBarcode = products[Math.floor(productCount * 0.85)].barcode;
  const barcodeHit = pIdx.findByBarcodeExact(targetBarcode);
  const t4 = performance.now();

  const textHits = pIdx.search('ماسوره');
  const t5 = performance.now();

  const invHits = iIdx.search('مقاول رقم 42');
  const t6 = performance.now();

  const pageSlice = paginateSlice(textHits, 3, 25);
  const invSlice = paginateSlice(invHits, 2, 25);
  const t7 = performance.now();

  let totalInventoryCost = 0;
  for (let i = 0; i < products.length; i++) {
    totalInventoryCost += products[i].stock * products[i].purchasePrice;
  }
  totalInventoryCost = roundMoney(totalInventoryCost);

  let totalSalesRevenue = 0;
  for (let j = 0; j < invoices.length; j++) {
    totalSalesRevenue += invoices[j].total;
  }
  totalSalesRevenue = roundMoney(totalSalesRevenue);
  const t8 = performance.now();

  const passed =
    Boolean(barcodeHit) &&
    barcodeHit?.barcode === targetBarcode &&
    textHits.length > 0 &&
    invHits.length > 0 &&
    pageSlice.rows.length > 0 &&
    invSlice.rows.length > 0 &&
    t8 - t1 < 2500;

  return {
    productCount,
    invoiceCount,
    datasetGenMs: roundMoney(t1 - t0),
    productIndexBuildMs: roundMoney(t2 - t1),
    invoiceIndexBuildMs: roundMoney(t3 - t2),
    barcodeExactLookupMs: roundMoney(t4 - t3),
    productSearchMs: roundMoney(t5 - t4),
    invoiceSearchMs: roundMoney(t6 - t5),
    paginationSliceMs: roundMoney(t7 - t6),
    valuationScanMs: roundMoney(t8 - t7),
    totalInventoryCost,
    totalSalesRevenue,
    passed,
  };
}
