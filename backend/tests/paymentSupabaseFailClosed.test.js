import test, { mock } from 'node:test';
import assert from 'node:assert/strict';

let fallbackReads = 0;
const databaseError = Object.assign(new Error('JWT issued at future'), { code: 'PGRST303' });

const failedResult = () => ({ data: null, error: databaseError });
class FailedQuery {
  select() { return this; }
  eq() { return this; }
  order() { return this; }
  insert() { return this; }
  update() { return this; }
  maybeSingle() { return Promise.resolve(failedResult()); }
  single() { return Promise.resolve(failedResult()); }
  then(resolve, reject) { return Promise.resolve(failedResult()).then(resolve, reject); }
}
const fakeSupabase = { from: () => new FailedQuery() };

mock.module(new URL('../src/supabaseClient.js', import.meta.url).href, {
  exports: { supabase: fakeSupabase, hasSupabase: true },
});
mock.module(new URL('../src/store.js', import.meta.url).href, {
  exports: {
    loadData: () => { fallbackReads += 1; return { units: [], tenants: [], leases: [], payments: [], maintenance: [] }; },
    saveData: () => { fallbackReads += 1; },
    seedState: () => ({ units: [], tenants: [], leases: [], payments: [], maintenance: [] }),
    summarizeDashboard: () => ({}),
    calculatePaymentStatus: () => 'Outstanding',
    normalizePaymentRecord: (payment) => payment,
    summarizeCollections: () => ({}),
    findLocalUserById: () => null,
    readLocalUsers: () => [],
  },
});

const { getDashboard, getPayments, getTenantPayments, createPayment, updatePayment } =
  await import('../src/dataService.js');

const paymentPayload = {
  tenantId: 'tenant-test',
  unitId: 'unit-test',
  amount: 400,
  dueDate: '2026-12-01',
};

test('dashboard fails closed when Supabase payment data cannot be read', async () => {
  fallbackReads = 0;
  await assert.rejects(getDashboard(), (error) => error === databaseError);
  assert.equal(fallbackReads, 0);
});

test('payment list fails closed instead of returning stale local payments', async () => {
  fallbackReads = 0;
  await assert.rejects(getPayments(), (error) => error === databaseError);
  assert.equal(fallbackReads, 0);
});

test('tenant payment history fails closed instead of returning stale local records', async () => {
  fallbackReads = 0;
  await assert.rejects(getTenantPayments('tenant-test'), (error) => error === databaseError);
  assert.equal(fallbackReads, 0);
});

test('payment creation never reports success after a Supabase write failure', async () => {
  fallbackReads = 0;
  await assert.rejects(createPayment(paymentPayload), (error) => error === databaseError);
  assert.equal(fallbackReads, 0);
});

test('payment edits never write only to the local fallback after a Supabase failure', async () => {
  fallbackReads = 0;
  await assert.rejects(updatePayment('payment-test', paymentPayload), (error) => error === databaseError);
  assert.equal(fallbackReads, 0);
});
