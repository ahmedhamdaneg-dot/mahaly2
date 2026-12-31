import assert from 'node:assert/strict';
import test from 'node:test';
import { INITIAL_STORE_STATE } from '../data/seedData';
import { repairDataIntegrity, runDataIntegrityAudit } from './integrity';

test('data integrity audit passes cleanly on initial seed state', () => {
  const report = runDataIntegrityAudit(INITIAL_STORE_STATE);
  assert.equal(
    report.overallHealthy,
    true,
    `Expected clean seed state, got discrepancies: ${JSON.stringify(report.discrepancies)}`
  );
  assert.equal(report.scorePercent, 100);
});

test('data integrity audit detects stock, party, and negative corruptions and repairs them automatically', () => {
  const corrupted = {
    ...INITIAL_STORE_STATE,
    products: INITIAL_STORE_STATE.products.map((p, idx) =>
      idx === 0 ? { ...p, stock: -15, sellPrice: -99 } : p
    ),
    customers: INITIAL_STORE_STATE.customers.map((c, idx) =>
      idx === 0 ? { ...c, balance: 999999 } : c
    ),
    journalEntries: [],
  };

  const before = runDataIntegrityAudit(corrupted);
  assert.equal(before.overallHealthy, false);
  assert.ok(before.discrepancies.length >= 3);

  const repaired = repairDataIntegrity(corrupted, 'اختبار الإصلاح');
  assert.ok(repaired.fixedCount >= 3);

  const after = runDataIntegrityAudit(repaired.nextState);
  assert.equal(
    after.overallHealthy,
    true,
    `Remaining discrepancies after repair: ${JSON.stringify(after.discrepancies)}`
  );
  assert.equal(after.scorePercent, 100);
});
