import assert from 'node:assert/strict';
import test, { mock } from 'node:test';

mock.module(new URL('../src/supabaseClient.js', import.meta.url).href, {
  exports: { supabaseServiceRole: null },
});
mock.module(new URL('../src/dataService.js', import.meta.url).href, {
  exports: { getLeases: async () => [], getTenants: async () => [] },
});

const { formatTenantId, normalizeTenantId, findActiveLeaseForTenant } = await import('../src/tenantQrAuth.js');

const tenantNumber = '000100';

test('formats the database tenant number as a six-digit human-readable Tenant ID', () => {
  assert.equal(formatTenantId(tenantNumber), 'TN-000100');
});

test('normalizes a formatted Tenant ID to its six-digit database number', () => {
  assert.equal(normalizeTenantId('TN-000100'), '000100');
});

test('normalizes a raw six-digit number for tenant login', () => {
  assert.equal(normalizeTenantId(tenantNumber), tenantNumber);
});

test('rejects malformed or incomplete Tenant IDs', () => {
  assert.equal(formatTenantId('101'), '');
  assert.equal(normalizeTenantId('TN-101'), '');
  assert.equal(normalizeTenantId('TN-1000000'), '');
  assert.equal(normalizeTenantId(''), '');
});

test('selects only the active lease belonging to the supplied Tenant ID for a shared unit number', () => {
  const formerTenantId = '550e8400-e29b-41d4-a716-446655440000';
  const currentTenantId = '550e8400-e29b-41d4-a716-446655440001';
  const leases = [
    { id: 'lease-old', tenantId: formerTenantId, unitNumber: 101, status: 'Terminated' },
    { id: 'lease-current', tenantId: currentTenantId, unitNumber: 101, status: 'Active' },
  ];

  assert.equal(findActiveLeaseForTenant(leases, 101, formerTenantId), undefined);
  assert.equal(findActiveLeaseForTenant(leases, 101, currentTenantId)?.id, 'lease-current');
});
