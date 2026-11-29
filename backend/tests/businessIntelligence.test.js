import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMonthlyBusinessMetrics,
  calculateScheduledRent,
  calculateUnitRentRanking,
  getCurrentReportingMonth,
} from '../../frontend/src/businessIntelligenceMetrics.js';

test('monthly business totals sum integer cents to avoid floating point drift', () => {
  assert.deepEqual(buildMonthlyBusinessMetrics([
    { rentIncomeRecognized: 100.10, paidExpenses: 20.05, netProfit: 80.05, cashCollected: 110.10 },
    { rentIncomeRecognized: 200.20, paidExpenses: 30.10, netProfit: 170.10, cashCollected: 190.20 },
  ]), {
    rentIncome: 300.3,
    paidExpenses: 50.15,
    netProfit: 250.15,
    cashCollected: 300.3,
  });
});

test('scheduled rent prorates active leases across month boundaries', () => {
  assert.equal(calculateScheduledRent([
    { status: 'Active', monthlyRent: 300, startDate: '2026-11-16', endDate: '2026-11-30' },
    { status: 'Active', monthlyRent: 600, startDate: '2026-11-01', endDate: '2026-11-15' },
    { status: 'Terminated', monthlyRent: 900, startDate: '2026-11-01', endDate: '2026-11-30' },
  ], '2026-11'), 450);
});

test('scheduled rent excludes leases outside the selected month', () => {
  assert.equal(calculateScheduledRent([
    { status: 'Active', monthlyRent: 400, startDate: '2026-12-01', endDate: '2027-02-28' },
  ], '2026-11'), 0);
});

test('unit rent ranking uses active lease rent and orders highest first', () => {
  const ranking = calculateUnitRentRanking([
    { id: 'u1', unitNumber: 101, rent: 350 },
    { id: 'u2', unitNumber: 102, rent: 300 },
  ], [
    { unitId: 'u1', unitNumber: 101, monthlyRent: 400, status: 'Active' },
    { unitId: 'u2', unitNumber: 102, monthlyRent: 250, status: 'Active' },
  ]);
  assert.deepEqual(ranking.map((item) => [item.unitNumber, item.monthlyRent]), [
    [101, 400],
    [102, 250],
  ]);
  assert.equal(ranking[0].share, 100);
  assert.equal(ranking[1].share, 62.5);
});

test('reporting month is derived in Mogadishu timezone', () => {
  assert.equal(getCurrentReportingMonth(new Date('2026-11-30T22:30:00.000Z')), '2026-12');
});
