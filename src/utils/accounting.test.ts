import assert from 'node:assert/strict';
import test from 'node:test';
import { INITIAL_STORE_STATE } from '../data/seedData';
import {
  computeTrialBalance,
  createSaleJournalEntry,
  generateBaselineJournalEntries,
} from './accounting';
import { roundMoney } from './rounding';

test('double-entry accounting: baseline seed data produces a 100% balanced trial balance', () => {
  const res = generateBaselineJournalEntries(INITIAL_STORE_STATE);
  assert.ok(res.entries.length > 0, 'Expected baseline journal entries');
  const tb = computeTrialBalance(res.entries);
  assert.equal(tb.isBalanced, true, `Trial balance must balance, diff=${tb.difference}`);
  assert.equal(roundMoney(tb.totalDebit), roundMoney(tb.totalCredit));
  assert.equal(roundMoney(tb.totalNetDebit), roundMoney(tb.totalNetCredit));
});

test('double-entry accounting: sale with VAT and COGS balances to 2 decimal places', () => {
  const entry = createSaleJournalEntry(
    {
      id: 'inv-test-1',
      invoiceNumber: 9991,
      createdAt: '2026-12-14T10:00:00.000Z',
      customerId: 'c1',
      customerName: 'مؤسسة الاختبار',
      items: [
        {
          productId: 'p1',
          barcode: '123',
          name: 'صنف اختبار',
          unit: 'قطعة',
          sellPrice: 33.33,
          purchasePrice: 20.11,
          quantity: 3,
          artwork: 'pvc_pipe',
        },
      ],
      subtotal: 99.99,
      discount: 0,
      taxRate: 14,
      taxAmount: 14,
      total: 113.99,
      paymentMethod: 'credit',
      paidAmount: 50,
      remainingAmount: 63.99,
      cashierName: 'اختبار',
    },
    1,
    'اختبار'
  );

  assert.equal(entry.totalDebit, entry.totalCredit);
  const tb = computeTrialBalance([entry]);
  assert.equal(tb.isBalanced, true);
});
