import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createPropertyPassportRouter } from '../src/propertyPassportRoutes.js';

const PROPERTY_ID = '11111111-1111-1111-1111-111111111111';
const TENANT_ID = '22222222-2222-2222-2222-222222222222';

const createMockClient = () => {
  const rows = {
    properties: { id: PROPERTY_ID },
    property_assets: [{ id: 'asset-1', asset_name: 'Water pump' }],
    property_passport_events: [{ id: 'event-1', title: 'Annual inspection' }],
    units: [{ id: 'unit-1', unit_number: 101, floor: 1, status: 'occupied' }],
    leases: [{
      id: 'lease-1', tenant_id: TENANT_ID, unit_id: 'unit-1',
      unit_number: 101, start_date: '2026-01-01', end_date: null, status: 'Active',
    }],
    tenants: [{ id: TENANT_ID, name: 'Tenant One' }],
    maintenance_requests: [{ id: 'maintenance-1', unit_id: 'unit-1', unit_number: 101, title: 'Tap repair' }],
  };

  return {
    from(table) {
      const result = { data: rows[table] ?? [], error: null };
      const builder = {
        select() { return this; },
        eq() { return this; },
        order() { return this; },
        limit() { return this; },
        insert() { return this; },
        update() { return this; },
        maybeSingle() { return Promise.resolve(result); },
        single() { return Promise.resolve(result); },
        then(resolve, reject) { return Promise.resolve(result).then(resolve, reject); },
      };
      return builder;
    },
  };
};

test('property passport reads asset, event, occupancy and maintenance history', async (t) => {
  const app = express();
  app.use(express.json());
  const authorize = () => (req, _res, next) => {
    req.auth = { sub: TENANT_ID, role: 'Admin' };
    next();
  };
  app.use('/api/property-passport', createPropertyPassportRouter({
    client: createMockClient(),
    authorize,
  }));
  const server = app.listen(0);
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const address = server.address();
  const response = await fetch(`http://127.0.0.1:${address.port}/api/property-passport`);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.assets[0].asset_name, 'Water pump');
  assert.equal(body.events[0].title, 'Annual inspection');
  assert.equal(body.occupancyHistory[0].tenant_name, 'Tenant One');
  assert.equal(body.maintenanceHistory[0].title, 'Tap repair');
  assert.equal(body.units[0].unit_number, 101);
});
