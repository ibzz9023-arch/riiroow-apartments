import test, { mock } from 'node:test';
import assert from 'node:assert/strict';

let fallbackReads = 0;
const databaseError = Object.assign(new Error('Supabase unavailable'), { code: 'PGRST303' });
const failedResult = () => ({ data: null, error: databaseError });

class FailedQuery {
  select() { return this; }
  eq() { return this; }
  order() { return this; }
  insert() { return this; }
  update() { return this; }
  upsert() { return this; }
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
    loadData: () => {
      fallbackReads += 1;
      return { units: [], tenants: [], leases: [], payments: [], maintenance: [], users: [] };
    },
    saveData: () => { fallbackReads += 1; },
    seedState: () => ({ units: [], tenants: [], leases: [], payments: [], maintenance: [], users: [] }),
    summarizeDashboard: () => ({}),
    calculatePaymentStatus: () => 'Outstanding',
    normalizePaymentRecord: (payment) => payment,
    summarizeCollections: () => ({}),
    findLocalUserById: () => null,
    readLocalUsers: () => [],
  },
});

const {
  getUnits, getTenants, getLeases, getMaintenance, getUsers,
  createTenant, updateTenant, createEntity,
} = await import('../src/dataService.js');

for (const [name, read] of [
  ['units', getUnits],
  ['tenants', getTenants],
  ['leases', getLeases],
  ['maintenance requests', getMaintenance],
  ['users', getUsers],
]) {
  test(`Supabase ${name} read fails closed and never loads stale local data`, async () => {
    fallbackReads = 0;
    await assert.rejects(read(), (error) => error === databaseError);
    assert.equal(fallbackReads, 0);
  });
}

for (const [name, write] of [
  ['tenant creation', () => createTenant({ name: 'Test Tenant', unit_number: 101, status: 'Active' })],
  ['tenant update', () => updateTenant('tenant-test', { name: 'Test Tenant', unit_number: 101, status: 'Active' })],
  ['entity creation', () => createEntity('maintenance_requests', { title: 'Test request' })],
]) {
  test(`Supabase ${name} fails instead of silently writing locally`, async () => {
    fallbackReads = 0;
    await assert.rejects(write(), (error) => error === databaseError);
    assert.equal(fallbackReads, 0);
  });
}
