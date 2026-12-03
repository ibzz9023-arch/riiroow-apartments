import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createHandoverRouter, createTenantHistoryRouter } from '../src/handoverRoutes.js';

const PROPERTY_ID = '11111111-1111-1111-1111-111111111111';
const UNIT_ID = '22222222-2222-2222-2222-222222222222';
const TENANT_ID = '33333333-3333-3333-3333-333333333333';
const LEASE_ID = '44444444-4444-4444-4444-444444444444';
const USER_ID = '55555555-5555-5555-5555-555555555555';
const HANDOVER_ID = '66666666-6666-6666-6666-666666666666';
const ENTRY_ID = '77777777-7777-7777-7777-777777777777';

const createMockClient = (seed = {}) => {
  const rows = {
    properties: [{ id: PROPERTY_ID, name: 'Riiroow Apartments' }],
    units: [{ id: UNIT_ID, unit_number: 101 }],
    tenants: [{ id: TENANT_ID, property_id: PROPERTY_ID, name: 'Tenant One', unit_number: 101 }],
    leases: [{ id: LEASE_ID, property_id: PROPERTY_ID, tenant_id: TENANT_ID, unit_id: UNIT_ID, unit_number: 101, status: 'Active', start_date: '2026-01-01' }],
    property_handovers: [],
    property_handover_evidence: [],
    tenant_history_entries: [],
    tenant_history_correction_requests: [],
    payments: [],
    ...seed,
  };

  const matches = (row, filters) => filters.every((filter) => {
    if (filter.type === 'eq') return String(row[filter.key]) === String(filter.value);
    if (filter.type === 'is') return row[filter.key] === filter.value;
    if (filter.type === 'in') return filter.value.map(String).includes(String(row[filter.key]));
    return true;
  });

  return {
    rows,
    from(table) {
      const filters = [];
      let insertRows = null;
      let updateValues = null;
      let deleteRows = false;
      let maxRows = null;
      const builder = {
        select() { return this; },
        eq(key, value) { filters.push({ type: 'eq', key, value }); return this; },
        is(key, value) { filters.push({ type: 'is', key, value }); return this; },
        in(key, value) { filters.push({ type: 'in', key, value }); return this; },
        or() { return this; },
        order() { return this; },
        limit(value) { maxRows = value; return this; },
        insert(value) { insertRows = Array.isArray(value) ? value : [value]; return this; },
        update(value) { updateValues = value; return this; },
        delete() { deleteRows = true; return this; },
        execute(single = false) {
          const tableRows = rows[table] || (rows[table] = []);
          let selected;
          if (insertRows) {
            selected = insertRows.map((item, index) => {
              const defaults = table === 'property_handovers'
                ? { status: 'Draft', room_conditions: [], inventory: [], meter_readings: {}, keys_and_access_items: [], notes: '' }
                : table === 'tenant_history_correction_requests' ? { status: 'Pending Review', reviewer_note: '' } : {};
              const row = { id: item.id || `new-${table}-${tableRows.length + index + 1}`, created_at: new Date().toISOString(), ...defaults, ...item };
              tableRows.push(row);
              return row;
            });
          } else {
            selected = tableRows.filter((row) => matches(row, filters));
            if (updateValues) selected.forEach((row) => Object.assign(row, updateValues));
            if (deleteRows) {
              for (const row of selected) tableRows.splice(tableRows.indexOf(row), 1);
            }
          }
          if (maxRows !== null) selected = selected.slice(0, maxRows);
          return Promise.resolve({ data: single ? selected[0] || null : selected, error: null });
        },
        maybeSingle() { return this.execute(true); },
        single() { return this.execute(true); },
        then(resolve, reject) { return this.execute(false).then(resolve, reject); },
      };
      return builder;
    },
    storage: {
      from() {
        return {
          async upload() { return { data: {}, error: null }; },
          async remove() { return { data: [], error: null }; },
          async createSignedUrl(path) { return { data: { signedUrl: `https://private.example/${encodeURIComponent(path)}` }, error: null }; },
        };
      },
    },
  };
};

const authorize = () => (req, _res, next) => {
  req.auth = { sub: USER_ID, role: 'Admin' };
  next();
};
const tenantSession = (req, _res, next) => {
  req.tenantQrAccess = { propertyId: PROPERTY_ID, leaseId: LEASE_ID, tenantId: TENANT_ID, unitId: UNIT_ID, unitNumber: 101 };
  next();
};
const makeApp = (client) => {
  const app = express();
  app.use(express.json());
  app.use('/api/handovers', createHandoverRouter({ client, authorize, tenantSession }));
  app.use('/api/tenant-history', createTenantHistoryRouter({ client, authorize, tenantSession }));
  return app;
};
const withServer = async (t, app, callback) => {
  const server = app.listen(0);
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const address = server.address();
  await callback(`http://127.0.0.1:${address.port}`);
};

test('staff can create a draft handover linked to a matching lease and tenant', async (t) => {
  const client = createMockClient();
  await withServer(t, makeApp(client), async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/handovers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        handoverType: 'Move-in',
        handoverDate: '2026-11-30',
        leaseId: LEASE_ID,
        tenantId: TENANT_ID,
        unitId: UNIT_ID,
        roomConditions: [{ room: 'Bedroom', condition: 'Good', notes: '' }],
        inventory: [{ item: 'Air conditioner', condition: 'Working', notes: '' }],
        meterReadings: { water: 12.5, electricity: 90 },
        keysAndAccessItems: [{ item: 'Main door key', quantity: '2', notes: '' }],
        notes: 'Initial inspection.',
      }),
    });
    const body = await response.json();
    assert.equal(response.status, 201);
    assert.equal(body.status, 'Draft');
    assert.equal(body.tenant_id, TENANT_ID);
    assert.equal(body.manager_acknowledged_at, undefined);
    assert.equal(client.rows.property_handovers.length, 1);
  });
});

test('manager cannot sign a handover until its generated draft PDF exists', async (t) => {
  const client = createMockClient({
    property_handovers: [{
      id: HANDOVER_ID, property_id: PROPERTY_ID, lease_id: LEASE_ID, tenant_id: TENANT_ID,
      unit_id: UNIT_ID, handover_type: 'Move-in', handover_date: '2026-11-30',
      status: 'Draft', manager_signed_at: null, tenant_signed_at: null,
    }],
  });
  await withServer(t, makeApp(client), async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/handovers/${HANDOVER_ID}/signing/manager`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ signerType: 'manager', confirmed: true, signatureDataUrl: 'not-a-signature' }),
    });
    const body = await response.json();
    assert.equal(response.status, 409);
    assert.match(body.error, /Generate and review the original handover draft PDF/);
    assert.equal(client.rows.property_handovers[0].manager_signed_at, null);
  });
});

test('manager cannot retry signed PDF generation until both handover signatures exist', async (t) => {
  const client = createMockClient({
    property_handovers: [{
      id: HANDOVER_ID, property_id: PROPERTY_ID, lease_id: LEASE_ID, tenant_id: TENANT_ID,
      unit_id: UNIT_ID, handover_type: 'Move-in', handover_date: '2026-11-30',
      status: 'Completed', manager_signed_at: '2026-11-30T10:00:00Z',
      manager_signature_path: 'manager-signature.png', tenant_signed_at: null, tenant_signature_path: null,
    }],
  });
  await withServer(t, makeApp(client), async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/handovers/${HANDOVER_ID}/signing/finalize`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}),
    });
    const body = await response.json();
    assert.equal(response.status, 409);
    assert.match(body.error, /Both the manager and tenant must sign/);
    assert.equal(client.rows.property_handover_evidence.length, 0);
  });
});

test('manager completion acknowledgement is preserved while completed handovers remain editable', async (t) => {
  const client = createMockClient({
    property_handovers: [{
      id: HANDOVER_ID, property_id: PROPERTY_ID, lease_id: LEASE_ID, tenant_id: TENANT_ID,
      unit_id: UNIT_ID, handover_type: 'Move-in', handover_date: '2026-11-30',
      status: 'Draft', room_conditions: [], inventory: [], meter_readings: {},
      keys_and_access_items: [], notes: '',
    }],
  });
  await withServer(t, makeApp(client), async (baseUrl) => {
    const complete = await fetch(`${baseUrl}/api/handovers/${HANDOVER_ID}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Completed' }),
    });
    const completedBody = await complete.json();
    assert.equal(complete.status, 200);
    assert.equal(completedBody.status, 'Completed');
    assert.ok(completedBody.manager_acknowledged_at);

    const edit = await fetch(`${baseUrl}/api/handovers/${HANDOVER_ID}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ notes: 'Corrected handover record.', handoverDate: '2026-12-01', handoverType: 'Move-out', leaseId: LEASE_ID, tenantId: TENANT_ID }),
    });
    assert.equal(edit.status, 200);
    const editedBody = await edit.json();
    assert.equal(editedBody.notes, 'Corrected handover record.');
    assert.equal(editedBody.handover_date, '2026-12-01');
    assert.equal(editedBody.handover_type, 'Move-out');
    assert.equal(editedBody.manager_acknowledged_at, completedBody.manager_acknowledged_at);
  });
});

test('tenant QR session reads tenant handovers and receives temporary evidence links', async (t) => {
  const client = createMockClient({
    property_handovers: [{
      id: HANDOVER_ID, property_id: PROPERTY_ID, lease_id: LEASE_ID, tenant_id: TENANT_ID,
      handover_type: 'Move-in', handover_date: '2026-11-30', status: 'Completed',
      room_conditions: [{ room: 'Bedroom', condition: 'Good' }], inventory: [],
      meter_readings: { water: 12, electricity: 45 }, keys_and_access_items: [],
      notes: '', manager_acknowledged_at: '2026-11-30T10:00:00Z', tenant_acknowledged_at: null,
    }],
    property_handover_evidence: [{
      id: 'evidence-1', property_id: PROPERTY_ID, handover_id: HANDOVER_ID,
      storage_path: `${HANDOVER_ID}/photo.jpg`, original_name: 'bedroom.jpg',
      mime_type: 'image/jpeg', file_size: 1024, caption: '', created_at: '2026-11-30T10:00:00Z',
    }],
  });
  await withServer(t, makeApp(client), async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/handovers/tenant/101/current`);
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.handovers.length, 1);
    assert.equal(body.handovers[0].evidence[0].original_name, 'bedroom.jpg');
    assert.match(body.handovers[0].evidence[0].url, /^https:\/\/private\.example\//);
    assert.equal(body.handovers[0].tenant_acknowledged_at, null);
  });
});

test('tenant correction requests are bound to the verified tenant and property', async (t) => {
  const client = createMockClient({
    tenant_history_entries: [{
      id: ENTRY_ID, property_id: PROPERTY_ID, tenant_id: TENANT_ID, lease_id: '99999999-9999-9999-9999-999999999999',
      entry_type: 'Communication', event_date: '2026-11-30', summary: 'Inspection notice', details: '',
    }],
  });
  await withServer(t, makeApp(client), async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/tenant-history/tenant/101/corrections`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ historyEntryId: ENTRY_ID, requestedCorrection: 'The inspection date should be 1 December.' }),
    });
    const body = await response.json();
    assert.equal(response.status, 201);
    assert.equal(body.request.status, 'Pending Review');
    assert.equal(client.rows.tenant_history_correction_requests[0].property_id, PROPERTY_ID);
    assert.equal(client.rows.tenant_history_correction_requests[0].tenant_id, TENANT_ID);
    assert.equal(client.rows.tenant_history_correction_requests[0].lease_id, '99999999-9999-9999-9999-999999999999');  });
});

test('tenant history view is scoped to the verified tenant and lease', async (t) => {
  const client = createMockClient({
    tenant_history_entries: [{
      id: ENTRY_ID, property_id: PROPERTY_ID, tenant_id: TENANT_ID, lease_id: LEASE_ID,
      entry_type: 'Lease Compliance', event_date: '2026-11-30', summary: 'Lease reminder',
      details: 'Reminder delivered.', resolution_status: 'Resolved', resolution_notes: '',
    }, {
      id: '88888888-8888-8888-8888-888888888888', property_id: PROPERTY_ID, tenant_id: TENANT_ID,
      lease_id: '99999999-9999-9999-9999-999999999999', entry_type: 'Communication',
      event_date: '2025-11-30', summary: 'Prior lease message', details: 'Historical record.',
      resolution_status: 'Resolved', resolution_notes: '',
    }],
  });
  await withServer(t, makeApp(client), async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/tenant-history/tenant/101`);
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.entries.length, 2);
    assert.ok(body.entries.some((entry) => entry.id === ENTRY_ID));
    assert.ok(body.entries.some((entry) => entry.summary === 'Prior lease message'));
  });
});


test('staff can delete a completed handover and its evidence rows without touching tenant or lease records', async (t) => {
  const client = createMockClient({
    property_handovers: [{ id: HANDOVER_ID, property_id: PROPERTY_ID, tenant_id: TENANT_ID, lease_id: LEASE_ID, status: 'Completed', tenant_acknowledged_at: '2026-11-30T11:00:00Z' }],
    property_handover_evidence: [{ id: 'evidence-1', property_id: PROPERTY_ID, handover_id: HANDOVER_ID, storage_path: 'handover/photo.jpg' }],
  });
  await withServer(t, makeApp(client), async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/handovers/${HANDOVER_ID}`, { method: 'DELETE' });
    assert.equal(response.status, 200);
    assert.equal(client.rows.property_handovers.length, 0);
    assert.equal(client.rows.property_handover_evidence.length, 0);
    assert.equal(client.rows.tenants.length, 1);
    assert.equal(client.rows.leases.length, 1);
  });
});

test('staff can edit all tenant history fields and delete the entry with its correction requests', async (t) => {
  const client = createMockClient({
    tenant_history_entries: [{ id: ENTRY_ID, property_id: PROPERTY_ID, tenant_id: TENANT_ID, lease_id: LEASE_ID,
      entry_type: 'Communication', event_date: '2026-11-30', summary: 'Old summary', details: 'Old details',
      resolution_status: 'Open', resolution_notes: '', source_reference: '' }],
    tenant_history_correction_requests: [{ id: 'correction-1', property_id: PROPERTY_ID, history_entry_id: ENTRY_ID, tenant_id: TENANT_ID }],
  });
  await withServer(t, makeApp(client), async (baseUrl) => {
    const edit = await fetch(`${baseUrl}/api/tenant-history/${ENTRY_ID}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tenantId: TENANT_ID, leaseId: LEASE_ID, entryType: 'Lease Compliance',
        eventDate: '2026-12-01', summary: 'Updated summary', details: 'Updated details',
        resolutionStatus: 'Resolved', resolutionNotes: 'Completed', sourceReference: 'DOC-1' }),
    });
    assert.equal(edit.status, 200);
    const updated = await edit.json();
    assert.equal(updated.summary, 'Updated summary');
    assert.equal(updated.event_date, '2026-12-01');
    assert.equal(updated.resolution_status, 'Resolved');

    const deleted = await fetch(`${baseUrl}/api/tenant-history/${ENTRY_ID}`, { method: 'DELETE' });
    assert.equal(deleted.status, 200);
    assert.equal(client.rows.tenant_history_entries.length, 0);
    assert.equal(client.rows.tenant_history_correction_requests.length, 0);
    assert.equal(client.rows.tenants.length, 1);
    assert.equal(client.rows.leases.length, 1);
  });
});


test('changing a tenant history entry tenant clears its previous tenant lease link', async (t) => {
  const otherTenantId = '88888888-8888-8888-8888-888888888888';
  const client = createMockClient({
    tenants: [
      { id: TENANT_ID, property_id: PROPERTY_ID, name: 'Tenant One', unit_number: 101 },
      { id: otherTenantId, property_id: PROPERTY_ID, name: 'Tenant Two', unit_number: 102 },
    ],
    tenant_history_entries: [{ id: ENTRY_ID, property_id: PROPERTY_ID, tenant_id: TENANT_ID, lease_id: LEASE_ID,
      entry_type: 'Communication', event_date: '2026-11-30', summary: 'Old summary', details: '',
      resolution_status: 'Open', resolution_notes: '', source_reference: '' }],
  });
  await withServer(t, makeApp(client), async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/tenant-history/${ENTRY_ID}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tenantId: otherTenantId }),
    });
    assert.equal(response.status, 200);
    const updated = await response.json();
    assert.equal(updated.tenant_id, otherTenantId);
    assert.equal(updated.lease_id, null);
  });
});