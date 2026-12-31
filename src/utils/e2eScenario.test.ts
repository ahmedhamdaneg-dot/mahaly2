import assert from 'node:assert/strict';
import test from 'node:test';
import { computeCompanyValuation } from './valuation';
import { runFullLifecycleScenario } from './scenarioSimulator';

test('end-to-end accounting lifecycle: شراء ← بيع ← مرتجع ← قبض ← جرد ← دخول شريك ← توزيع أرباح', () => {
  const result = runFullLifecycleScenario();
  assert.equal(result.steps.length, 7);

  // Every step keeps a balanced double-entry trial balance
  result.steps.forEach((step) => {
    assert.equal(
      step.trialBalanced,
      true,
      `Step ${step.stepNumber} (${step.title}) trial balance drifted!`
    );
  });

  // Step 1: Purchase 40,000 (15,000 cash, 25,000 credit)
  assert.equal(result.steps[0].inventoryCost, 90000);
  assert.equal(result.steps[0].treasuryBalance, 35000);
  assert.equal(result.steps[0].payables, 25000);
  assert.equal(result.steps[0].companyEquity, 100000);
  assert.equal(result.steps[0].sharePrice, 100);

  // Step 2: Sale 27,000 (COGS 20,000, cash 7,000, AR 20,000) -> +7,000 profit
  assert.equal(result.steps[1].inventoryCost, 70000);
  assert.equal(result.steps[1].treasuryBalance, 42000);
  assert.equal(result.steps[1].receivables, 20000);
  assert.equal(result.steps[1].companyEquity, 107000);
  assert.equal(result.steps[1].sharePrice, 107);

  // Step 3: Sales Return 2,600 (cost 2,000, AR -2,600) -> -600 profit
  assert.equal(result.steps[2].inventoryCost, 72000);
  assert.equal(result.steps[2].receivables, 17400);
  assert.equal(result.steps[2].companyEquity, 106400);
  assert.equal(result.steps[2].sharePrice, 106.4);

  // Step 4: Receipt 12,400 from customer -> Treasury +12,400, AR -12,400
  assert.equal(result.steps[3].treasuryBalance, 54400);
  assert.equal(result.steps[3].receivables, 5000);
  assert.equal(result.steps[3].companyEquity, 106400);

  // Step 5: Stocktake shortage (-500 cost) -> Inventory 71,500, Share price 105.90
  assert.equal(result.steps[4].inventoryCost, 71500);
  assert.equal(result.steps[4].companyEquity, 105900);
  assert.equal(result.steps[4].sharePrice, 105.9);

  // Step 6: Partner entry 26,475 cash -> +250 shares (total 1,250), Share price remains 105.90
  assert.equal(result.steps[5].treasuryBalance, 80875);
  assert.equal(result.steps[5].totalShares, 1250);
  assert.equal(result.steps[5].companyEquity, 132375);
  assert.equal(result.steps[5].sharePrice, 105.9);

  // Step 7: Distribute 5,000 profits -> Treasury 75,875, Equity 127,375, Share price 101.90
  assert.equal(result.steps[6].treasuryBalance, 75875);
  assert.equal(result.steps[6].companyEquity, 127375);
  assert.equal(result.steps[6].sharePrice, 101.9);

  assert.equal(result.netOperatingProfit, 5900);
  assert.equal(result.integrityReport.overallHealthy, true);
  assert.equal(result.passed, true);

  const finalVal = computeCompanyValuation(result.finalState);
  assert.equal(finalVal.sharePrice, 101.9);
});
