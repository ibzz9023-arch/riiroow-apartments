import test, { mock } from 'node:test';
import assert from 'node:assert/strict';

const scenario = {
  rpcName: null,
  rpcArgs: null,
  rpcResult: { data: true, error: null },
};

const fakeSupabase = {
  rpc(name, args) {
    scenario.rpcName = name;
    scenario.rpcArgs = args;
    return Promise.resolve(scenario.rpcResult);
  },
};

mock.module(new URL('../src/supabaseClient.js', import.meta.url).href, {
  exports: {
    supabase: fakeSupabase,
    hasSupabase: true,
  },
});

const { deleteEntity } = await import('../src/dataService.js');

const resetScenario = () => {
  scenario.rpcName = null;
  scenario.rpcArgs = null;
  scenario.rpcResult = { data: true, error: null };
};

test('Supabase tenant permanent deletion calls the transactional history cleanup RPC', async () => {
  resetScenario();

  assert.equal(await deleteEntity('tenants', 'tenant-1'), true);
  assert.equal(scenario.rpcName, 'admin_delete_tenant_history');
  assert.deepEqual(scenario.rpcArgs, { p_tenant_id: 'tenant-1' });
});

test('Supabase tenant deletion is blocked while any lease is not terminated', async () => {
  resetScenario();
  scenario.rpcResult = {
    data: null,
    error: { message: 'Terminate all tenant leases before permanently deleting the tenant' },
  };

  await assert.rejects(
    deleteEntity('tenants', 'tenant-2'),
    (error) => {
      assert.equal(error.code, 'TENANT_HAS_ACTIVE_LEASE');
      assert.match(error.message, /terminate all tenant leases/i);
      return true;
    },
  );
  assert.equal(scenario.rpcName, 'admin_delete_tenant_history');
});

test('Supabase tenant deletion reports a missing tenant cleanly', async () => {
  resetScenario();
  scenario.rpcResult = { data: null, error: { message: 'Tenant not found' } };

  await assert.rejects(deleteEntity('tenants', 'missing-tenant'), /Tenant record not found/);
});

test('Supabase tenant deletion does not report success when RPC returns false', async () => {
  resetScenario();
  scenario.rpcResult = { data: false, error: null };

  await assert.rejects(deleteEntity('tenants', 'tenant-3'), /Tenant record was not deleted/);
});

test('Supabase tenant deletion propagates unexpected database errors', async () => {
  resetScenario();
  const databaseError = { message: 'Database unavailable', code: 'TEST_DATABASE_ERROR' };
  scenario.rpcResult = { data: null, error: databaseError };

  await assert.rejects(
    deleteEntity('tenants', 'tenant-4'),
    (error) => error.code === 'TEST_DATABASE_ERROR' && error.message === 'Database unavailable',
  );
});
