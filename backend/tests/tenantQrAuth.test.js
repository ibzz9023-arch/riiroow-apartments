import assert from 'node:assert/strict';
import test, { mock } from 'node:test';

mock.module(new URL('../src/supabaseClient.js', import.meta.url).href, {
  exports: { supabaseServiceRole: null },
});
mock.module(new URL('../src/dataService.js', import.meta.url).href, {
  exports: { getLeases: async () => [] },
});

const { formatTenantId, normalizeTenantId } = await import('../src/tenantQrAuth.js');

const tenantUuid = '550e8400-e29b-41d4-a716-446655440000';

test('formats the existing tenant UUID as a stable human-readable Tenant ID', () => {
  assert.equal(formatTenantId(tenantUuid), `TN-${tenantUuid.toUpperCase()}`);
});

test('normalizes a formatted Tenant ID to the original database UUID', () => {
  assert.equal(normalizeTenantId(`TN-${tenantUuid.toUpperCase()}`), tenantUuid);
});

test('normalizes a raw UUID for backwards-compatible internal callers', () => {
  assert.equal(normalizeTenantId(tenantUuid), tenantUuid);
});

test('rejects malformed or incomplete Tenant IDs', () => {
  assert.equal(formatTenantId('101'), '');
  assert.equal(normalizeTenantId('TN-101'), '');
  assert.equal(normalizeTenantId(''), '');
});
