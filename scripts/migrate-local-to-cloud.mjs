#!/usr/bin/env node
/**
 * سكريبت التحقق والتهيئة لترحيل البيانات المحلية (JSON / localStorage export) إلى السحابة (Firestore)
 * الاستخدام:
 *   node scripts/migrate-local-to-cloud.mjs <input-backup.json> [output-normalized-cloud.json]
 */
import fs from 'node:fs';
import path from 'node:path';

const inputArg = process.argv[2];
const outputArg = process.argv[3] || 'cloud-migration-ready.json';

if (!inputArg) {
  console.log(
    'الاستخدام: node scripts/migrate-local-to-cloud.mjs <backup.json> [output.json]'
  );
  process.exit(0);
}

const rawText = fs.readFileSync(path.resolve(inputArg), 'utf8');
const parsed = JSON.parse(rawText);

if (!parsed || !Array.isArray(parsed.products)) {
  console.error('ملف النسخة الاحتياطية غير صالح: لا يحتوي على مصفوفة products.');
  process.exit(1);
}

const round2 = (n) => Math.round(((Number(n) || 0) + Number.EPSILON) * 100) / 100;

parsed.products = parsed.products.map((p) => ({
  ...p,
  stock: Math.max(0, Number(p.stock) || 0),
  purchasePrice: Math.max(0, round2(p.purchasePrice)),
  sellPrice: Math.max(0, round2(p.sellPrice)),
  wholesalePrice: Math.max(0, round2(p.wholesalePrice)),
}));

if (!Array.isArray(parsed.branches) || parsed.branches.length === 0) {
  const mainWh = parsed.warehouses?.[0]?.id || 'wh-main';
  parsed.branches = [
    {
      id: 'br-main',
      name: 'الفرع الرئيسي',
      code: 'BR-01',
      warehouseId: mainWh,
      location: parsed.settings?.address || 'المقر الرئيسي',
      phone: parsed.settings?.phone || '',
      managerName: parsed.ownerName || 'المدير',
      treasuryOpeningBalance: round2(parsed.treasuryOpeningBalance || 0),
      userIds: [],
      isMain: true,
      active: true,
    },
  ];
}
parsed.activeBranchId = parsed.activeBranchId || 'all';
parsed.lastSavedAt = new Date().toISOString();

fs.writeFileSync(path.resolve(outputArg), JSON.stringify(parsed, null, 2), 'utf8');
console.log(
  `تم فحص وتجهيز ${parsed.products.length} صنف و${parsed.invoices?.length || 0} فاتورة و${parsed.branches.length} فرع للترحيل في: ${outputArg}`
);
