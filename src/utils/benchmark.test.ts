import assert from 'node:assert/strict';
import test from 'node:test';
import { runScalePerformanceBenchmark } from './benchmark';
import { paginateSlice } from './searchIndex';

test('performance benchmark: 10,000 products and 50,000 invoices index, search, and paginate rapidly', () => {
  const result = runScalePerformanceBenchmark(10000, 50000);
  assert.equal(result.productCount, 10000);
  assert.equal(result.invoiceCount, 50000);
  assert.equal(result.passed, true, `Benchmark failed timing/checks: ${JSON.stringify(result)}`);
  assert.ok(result.totalInventoryCost > 0);
  assert.ok(result.totalSalesRevenue > 0);
});

test('sliding window pagination bounds rendered page numbers cleanly for 10,000 rows', () => {
  const dummy = Array.from({ length: 10000 }, (_, i) => i);
  const { rows, meta } = paginateSlice(dummy, 250, 25);
  assert.equal(rows.length, 25);
  assert.equal(meta.totalPages, 400);
  assert.equal(meta.pages.length, 5);
  assert.deepEqual(meta.pages, [248, 249, 250, 251, 252]);
});
