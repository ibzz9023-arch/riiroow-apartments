import { Router } from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import PDFDocument from 'pdfkit';
import { requireRoles } from './authSession.js';
import { requireTenantQrSession } from './tenantQrAuth.js';
import { supabaseServiceRole } from './supabaseClient.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BUCKET = 'property-handover-evidence';
const HANDOVER_TYPES = ['Move-in', 'Move-out'];
const HANDOVER_STATUSES = ['Draft', 'Completed', 'Voided'];
const ENTRY_TYPES = ['Lease Compliance', 'Documented Dispute', 'Communication', 'Other'];
const RESOLUTION = ['Open', 'Resolved', 'Not Applicable'];
const MAX_EVIDENCE = 10 * 1024 * 1024;

const clean = (value, max = 4000) => String(value ?? '').trim().slice(0, max);
const validDate = (value) => {
  const date = clean(value, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const parsed = new Date(`${date}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date ? date : null;
};
const fail = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const propertyIdFor = async (client) => {
  if (!client) throw fail('Property records are unavailable.', 503);
  const { data, error } = await client.from('properties').select('id').eq('name', 'Riiroow Apartments').maybeSingle();
  if (error) throw error;
  return data?.id || null;
};
const cleanItems = (items, keys) => items.map((item) => Object.fromEntries(
  keys.map((key) => [key, clean(item?.[key], key === 'notes' ? 500 : 160)])
)).filter((item) => Object.values(item).some(Boolean));
const validMeterReadings = (value) => value && typeof value === 'object' && !Array.isArray(value)
  && ['water', 'electricity'].every((key) => value[key] === null || value[key] === undefined
    || (typeof value[key] === 'number' && Number.isFinite(value[key]) && value[key] >= 0));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 8, fileSize: MAX_EVIDENCE },
  fileFilter: (_req, file, callback) => {
    const mime = String(file.mimetype || '').toLowerCase();
    if (!['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(mime)) {
      return callback(fail('Only JPG, PNG, WebP and PDF evidence is accepted.'));
    }
    callback(null, true);
  },
});

const parseEvidenceUpload = (req, res, next) => {
  upload.array('files', 8)(req, res, (error) => {
    if (!error) return next();
    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'Each handover evidence file must not exceed 10 MB.' });
    }
    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_COUNT') {
      return res.status(400).json({ error: 'Upload no more than eight evidence files at a time.' });
    }
    return res.status(400).json({ error: error.message || 'Invalid handover evidence upload.' });
  });
};

const fileExtension = (mime) => ({
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf',
}[mime] || 'bin');

const hasValidSignature = (buffer, mime) => {
  if (mime === 'image/jpeg') return buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (mime === 'image/png') return buffer.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  if (mime === 'image/webp') return buffer.length > 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP';
  if (mime === 'application/pdf') return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  return false;
};

const signedEvidence = async (client, rows) => Promise.all((rows || []).map(async (row) => {
  const bucket = client.storage.from(BUCKET);
  const [preview, download] = await Promise.all([
    bucket.createSignedUrl(row.storage_path, 600),
    bucket.createSignedUrl(row.storage_path, 600, { download: row.original_name }),
  ]);
  if (preview.error) throw preview.error;
  if (download.error) throw download.error;
  const { storage_path, ...safeRow } = row;
  return { ...safeRow, url: preview.data.signedUrl, downloadUrl: download.data.signedUrl };
}));

const pdfBufferForHandover = (handover, tenantName, unitNumber) => new Promise((resolve, reject) => {
  const doc = new PDFDocument({ size: 'A4', margins: { top: 48, bottom: 48, left: 52, right: 52 }, info: { Title: 'Riiroow Digital Handover', Author: 'Riiroow Apartments Management' } });
  const chunks = [];
  doc.on('data', (chunk) => chunks.push(chunk));
  doc.on('end', () => resolve(Buffer.concat(chunks)));
  doc.on('error', reject);
  const line = (label, value) => { doc.font('Helvetica-Bold').text(label + ': ', { continued: true }); doc.font('Helvetica').text(String(value ?? '—')); };
  const section = (heading) => { doc.moveDown(0.7).font('Helvetica-Bold').fontSize(12).text(heading); doc.moveDown(0.45).font('Helvetica').fontSize(10); };
  const items = (rows, keys) => {
    if (!Array.isArray(rows) || !rows.length) { doc.text('No items recorded.'); return; }
    rows.forEach((item, index) => {
      const value = keys.map((key) => item?.[key]).filter((part) => part !== null && part !== undefined && String(part).trim()).join(' | ');
      doc.text(String(index + 1) + '. ' + (value || '—'), { indent: 8 });
    });
  };
  doc.font('Helvetica-Bold').fontSize(20).text('RIIROOW APARTMENTS', { align: 'center' });
  doc.moveDown(0.25).fontSize(15).text('DIGITAL HANDOVER REPORT', { align: 'center' });
  doc.moveDown(0.8).fontSize(10).font('Helvetica');
  line('Handover type', handover.handover_type);
  line('Handover date', handover.handover_date);
  line('Apartment', unitNumber ? 'Unit ' + unitNumber : '—');
  line('Tenant', tenantName || '—');
  line('Status', handover.status);
  line('Manager acknowledgement', handover.manager_acknowledged_at || 'Not acknowledged');
  line('Tenant acknowledgement', handover.tenant_acknowledged_at || 'Not acknowledged');
  section('ROOM CONDITION'); items(handover.room_conditions, ['room', 'condition', 'notes']);
  section('INVENTORY'); items(handover.inventory, ['item', 'condition', 'notes']);
  section('METER READINGS');
  line('Water', handover.meter_readings?.water ?? 'Not recorded');
  line('Electricity', handover.meter_readings?.electricity ?? 'Not recorded');
  section('KEYS AND ACCESS ITEMS'); items(handover.keys_and_access_items, ['item', 'quantity', 'notes']);
  section('ADDITIONAL NOTES'); doc.text(handover.notes || 'No additional notes recorded.');
  doc.moveDown(1.5).fontSize(8).fillColor('#555555').text('This report reflects the handover information recorded in Riiroow Apartments at the time of generation. Edited copies should be uploaded as separate document versions.');
  doc.end();
});

const parseSinglePdfUpload = (req, res, next) => {
  upload.single('file')(req, res, (error) => {
    if (!error) return next();
    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'The edited PDF must not exceed 10 MB.' });
    return res.status(400).json({ error: error.message || 'Invalid PDF upload.' });
  });
};

export const createHandoverRouter = ({
  client = supabaseServiceRole,
  authorize = requireRoles,
  tenantSession = requireTenantQrSession,
} = {}) => {
  const router = Router();
  const staff = authorize('Admin', 'Manager');

  router.get('/', staff, async (_req, res) => {
    try {
      const propertyId = await propertyIdFor(client);
      if (!propertyId) return res.status(503).json({ error: 'Riiroow Apartments property record was not found.' });
      const [handoverResult, unitsResult, tenantsResult, leasesResult] = await Promise.all([
        client.from('property_handovers').select('*').eq('property_id', propertyId).order('handover_date', { ascending: false }).order('created_at', { ascending: false }),
        client.from('units').select('id, unit_number').eq('property_id', propertyId).order('unit_number'),
        client.from('tenants').select('id, name, unit_number').eq('property_id', propertyId).order('name'),
        client.from('leases').select('id, tenant_id, unit_id, unit_number, start_date, end_date, status').eq('property_id', propertyId).order('start_date', { ascending: false }),
      ]);
      for (const result of [handoverResult, unitsResult, tenantsResult, leasesResult]) if (result.error) throw result.error;
      const tenantNames = new Map((tenantsResult.data || []).map((item) => [item.id, item.name]));
      return res.json({
        handovers: (handoverResult.data || []).map((item) => ({ ...item, tenant_name: tenantNames.get(item.tenant_id) || 'Tenant record unavailable' })),
        units: unitsResult.data || [],
        tenants: tenantsResult.data || [],
        leases: leasesResult.data || [],
      });
    } catch (error) {
      console.error('Handover list failed:', error?.message || error);
      return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Unable to load handover records.' });
    }
  });

  router.post('/', staff, async (req, res) => {
    try {
      const body = req.body || {};
      const handoverType = clean(body.handoverType, 20);
      const handoverDate = validDate(body.handoverDate);
      if (!HANDOVER_TYPES.includes(handoverType) || !handoverDate) throw fail('Choose a valid handover type and date.');
      if (!UUID.test(String(body.leaseId || '')) || !UUID.test(String(body.tenantId || ''))) {
        throw fail('Choose a valid lease and tenant.');
      }
      if (!Array.isArray(body.roomConditions) || body.roomConditions.length > 100
        || !Array.isArray(body.inventory) || body.inventory.length > 100
        || !Array.isArray(body.keysAndAccessItems) || body.keysAndAccessItems.length > 100
        || !validMeterReadings(body.meterReadings)) {
        throw fail('Checklists or meter readings are invalid.');
      }
      const propertyId = await propertyIdFor(client);
      if (!propertyId) throw fail('Riiroow Apartments property record was not found.', 503);
      const { data: lease, error: leaseError } = await client.from('leases')
        .select('id, property_id, tenant_id, unit_id, unit_number')
        .eq('id', body.leaseId).eq('property_id', propertyId).maybeSingle();
      if (leaseError) throw leaseError;
      if (!lease || !lease.unit_id || String(lease.tenant_id) !== String(body.tenantId)
        || (body.unitId && String(lease.unit_id) !== String(body.unitId))) {
        throw fail('The selected tenant, apartment and lease do not match.');
      }
      const { data, error } = await client.from('property_handovers').insert([{
        property_id: propertyId,
        unit_id: lease.unit_id,
        lease_id: lease.id,
        tenant_id: lease.tenant_id,
        handover_type: handoverType,
        handover_date: handoverDate,
        room_conditions: cleanItems(body.roomConditions, ['room', 'condition', 'notes']),
        inventory: cleanItems(body.inventory, ['item', 'condition', 'notes']),
        meter_readings: { water: body.meterReadings.water ?? null, electricity: body.meterReadings.electricity ?? null },
        keys_and_access_items: cleanItems(body.keysAndAccessItems, ['item', 'quantity', 'notes']),
        notes: clean(body.notes, 5000),
        created_by: req.auth.sub,
        updated_by: req.auth.sub,
      }]).select('*').single();
      if (error) throw error;
      return res.status(201).json(data);
    } catch (error) {
      console.error('Handover create failed:', error?.message || error);
      return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Unable to create handover.' });
    }
  });

  router.patch('/:handoverId', staff, async (req, res) => {
    try {
      if (!UUID.test(String(req.params.handoverId || ''))) throw fail('Invalid handover reference.');
      const propertyId = await propertyIdFor(client);
      const body = req.body || {};
      const updates = {};
      if ('roomConditions' in body) {
        if (!Array.isArray(body.roomConditions) || body.roomConditions.length > 100) throw fail('Room condition checklist is invalid.');
        updates.room_conditions = cleanItems(body.roomConditions, ['room', 'condition', 'notes']);
      }
      if ('inventory' in body) {
        if (!Array.isArray(body.inventory) || body.inventory.length > 100) throw fail('Inventory checklist is invalid.');
        updates.inventory = cleanItems(body.inventory, ['item', 'condition', 'notes']);
      }
      if ('meterReadings' in body) {
        if (!validMeterReadings(body.meterReadings)) throw fail('Meter readings are invalid.');
        updates.meter_readings = { water: body.meterReadings.water ?? null, electricity: body.meterReadings.electricity ?? null };
      }
      if ('keysAndAccessItems' in body) {
        if (!Array.isArray(body.keysAndAccessItems) || body.keysAndAccessItems.length > 100) throw fail('Keys and access checklist is invalid.');
        updates.keys_and_access_items = cleanItems(body.keysAndAccessItems, ['item', 'quantity', 'notes']);
      }
      if ('notes' in body) updates.notes = clean(body.notes, 5000);
      if ('status' in body) {
        const status = clean(body.status, 20);
        if (!HANDOVER_STATUSES.includes(status)) throw fail('Invalid handover status.');
        if (status === 'Completed') updates.manager_acknowledged_at = new Date().toISOString();
        updates.status = status;
      }
      if (!Object.keys(updates).length) throw fail('No handover changes were supplied.');
      updates.updated_by = req.auth.sub;
      updates.updated_at = new Date().toISOString();
      const { data, error } = await client.from('property_handovers').update(updates)
        .eq('id', req.params.handoverId).eq('property_id', propertyId).eq('status', 'Draft')
        .select('*').maybeSingle();
      if (error) throw error;
      if (!data) return res.status(409).json({ error: 'Only a draft handover can be changed. Create a new record for later corrections.' });
      return res.json(data);
    } catch (error) {
      console.error('Handover update failed:', error?.message || error);
      return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Unable to update handover.' });
    }
  });

  router.post('/:handoverId/evidence', staff, parseEvidenceUpload, async (req, res) => {
    const storedPaths = [];
    try {
      if (!UUID.test(String(req.params.handoverId || ''))) throw fail('Invalid handover reference.');
      const propertyId = await propertyIdFor(client);
      const { data: handover, error: handoverError } = await client.from('property_handovers')
        .select('id, property_id, status').eq('id', req.params.handoverId)
        .eq('property_id', propertyId).maybeSingle();
      if (handoverError) throw handoverError;
      if (!handover) return res.status(404).json({ error: 'Handover not found.' });
      if (handover.status !== 'Draft') return res.status(409).json({ error: 'Evidence can only be added while a handover is a draft.' });
      const files = req.files || [];
      if (!files.length) throw fail('Choose at least one evidence file.');
      const rows = [];
      for (const file of files) {
        const mime = String(file.mimetype || '').toLowerCase();
        if (!hasValidSignature(file.buffer, mime)) throw fail(`The file "${clean(file.originalname, 100)}" does not match its declared file type.`);
        const path = `${req.params.handoverId}/${crypto.randomUUID()}.${fileExtension(mime)}`;
        const { error: storageError } = await client.storage.from(BUCKET).upload(path, file.buffer, { contentType: mime, upsert: false });
        if (storageError) throw storageError;
        storedPaths.push(path);
        rows.push({
          property_id: propertyId,
          handover_id: req.params.handoverId,
          storage_path: path,
          original_name: clean(file.originalname, 255) || 'evidence',
          mime_type: mime,
          file_size: file.size,
          caption: clean(req.body?.caption, 500),
          uploaded_by: req.auth.sub,
        });
      }
      const { data, error } = await client.from('property_handover_evidence').insert(rows)
        .select('id, handover_id, original_name, mime_type, file_size, caption, created_at');
      if (error) throw error;
      return res.status(201).json({ evidence: data || [] });
    } catch (error) {
      if (storedPaths.length) {
        const { error: cleanupError } = await client.storage.from(BUCKET).remove(storedPaths);
        if (cleanupError) console.error('Handover evidence cleanup failed:', cleanupError.message);
      }
      console.error('Handover evidence upload failed:', error?.message || error);
      return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Unable to upload handover evidence.' });
    }
  });

  router.post('/:handoverId/pdf', staff, async (req, res) => {
    let storagePath = '';
    try {
      if (!UUID.test(String(req.params.handoverId || ''))) throw fail('Invalid handover reference.');
      const propertyId = await propertyIdFor(client);
      const { data: handover, error: handoverError } = await client.from('property_handovers')
        .select('*').eq('id', req.params.handoverId).eq('property_id', propertyId).maybeSingle();
      if (handoverError) throw handoverError;
      if (!handover || handover.status === 'Voided') return res.status(404).json({ error: 'A valid handover record was not found.' });
      const [tenantResult, unitResult] = await Promise.all([
        client.from('tenants').select('name').eq('id', handover.tenant_id).maybeSingle(),
        client.from('units').select('unit_number').eq('id', handover.unit_id).maybeSingle(),
      ]);
      if (tenantResult.error) throw tenantResult.error;
      if (unitResult.error) throw unitResult.error;
      const buffer = await pdfBufferForHandover(handover, tenantResult.data?.name, unitResult.data?.unit_number);
      const safeDate = String(handover.handover_date || 'handover').replace(/[^0-9-]/g, '');
      const unitLabel = String(unitResult.data?.unit_number || 'unit').replace(/[^a-zA-Z0-9-]/g, '');
      const originalName = 'unit-' + unitLabel + '-' + handover.handover_type.toLowerCase() + '-' + safeDate + '-handover.pdf';
      storagePath = req.params.handoverId + '/generated-' + crypto.randomUUID() + '.pdf';
      const { error: storageError } = await client.storage.from(BUCKET).upload(storagePath, buffer, { contentType: 'application/pdf', upsert: false });
      if (storageError) throw storageError;
      const { data: row, error: insertError } = await client.from('property_handover_evidence').insert([{
        property_id: propertyId, handover_id: req.params.handoverId, storage_path: storagePath,
        original_name: originalName, mime_type: 'application/pdf', file_size: buffer.length,
        caption: 'Generated Digital Handover PDF', uploaded_by: req.auth.sub,
      }]).select('id, handover_id, original_name, mime_type, file_size, caption, created_at').single();
      if (insertError) throw insertError;
      const [signed] = await signedEvidence(client, [{ ...row, storage_path: storagePath }]);
      return res.status(201).json({ evidence: signed });
    } catch (error) {
      if (storagePath) await client.storage.from(BUCKET).remove([storagePath]);
      console.error('Handover PDF generation failed:', error?.message || error);
      return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Unable to generate the handover PDF.' });
    }
  });

  router.post('/:handoverId/edited-pdf', staff, parseSinglePdfUpload, async (req, res) => {
    let storagePath = '';
    try {
      if (!UUID.test(String(req.params.handoverId || ''))) throw fail('Invalid handover reference.');
      const file = req.file;
      if (!file) throw fail('Choose the edited PDF file to upload.');
      if (String(file.mimetype || '').toLowerCase() !== 'application/pdf' || !hasValidSignature(file.buffer, 'application/pdf')) {
        throw fail('The uploaded file must be a valid PDF document.');
      }
      const propertyId = await propertyIdFor(client);
      const { data: handover, error: handoverError } = await client.from('property_handovers')
        .select('id, status').eq('id', req.params.handoverId).eq('property_id', propertyId).maybeSingle();
      if (handoverError) throw handoverError;
      if (!handover || handover.status === 'Voided') return res.status(404).json({ error: 'A valid handover record was not found.' });
      const originalName = clean(file.originalname, 255).replace(/[\/\\]/g, '_') || 'edited-handover.pdf';
      storagePath = req.params.handoverId + '/edited-' + crypto.randomUUID() + '.pdf';
      const { error: storageError } = await client.storage.from(BUCKET).upload(storagePath, file.buffer, { contentType: 'application/pdf', upsert: false });
      if (storageError) throw storageError;
      const { data: row, error: insertError } = await client.from('property_handover_evidence').insert([{
        property_id: propertyId, handover_id: req.params.handoverId, storage_path: storagePath,
        original_name: originalName, mime_type: 'application/pdf', file_size: file.size,
        caption: 'Edited Digital Handover PDF', uploaded_by: req.auth.sub,
      }]).select('id, handover_id, original_name, mime_type, file_size, caption, created_at').single();
      if (insertError) throw insertError;
      const [signed] = await signedEvidence(client, [{ ...row, storage_path: storagePath }]);
      return res.status(201).json({ evidence: signed });
    } catch (error) {
      if (storagePath) await client.storage.from(BUCKET).remove([storagePath]);
      console.error('Edited handover PDF upload failed:', error?.message || error);
      return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Unable to upload the edited handover PDF.' });
    }
  });

  router.get('/:handoverId/evidence', staff, async (req, res) => {
    try {
      if (!UUID.test(String(req.params.handoverId || ''))) throw fail('Invalid handover reference.');
      const propertyId = await propertyIdFor(client);
      const { data: rows, error } = await client.from('property_handover_evidence')
        .select('id, handover_id, original_name, mime_type, file_size, caption, storage_path, created_at')
        .eq('property_id', propertyId).eq('handover_id', req.params.handoverId).order('created_at');
      if (error) throw error;
      return res.json({ evidence: await signedEvidence(client, rows) });
    } catch (error) {
      console.error('Handover evidence list failed:', error?.message || error);
      return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Unable to load handover evidence.' });
    }
  });

  router.get('/tenant/:unitNumber/current', tenantSession, async (req, res) => {
    try {
      const access = req.tenantQrAccess;
      const { data, error } = await client.from('property_handovers')
        .select('id, handover_type, handover_date, status, room_conditions, inventory, meter_readings, keys_and_access_items, notes, tenant_acknowledged_at, manager_acknowledged_at')
        .eq('property_id', access.propertyId).eq('tenant_id', access.tenantId)
        .order('created_at', { ascending: false }).limit(100);
      if (error) throw error;
      const ids = (data || []).map((item) => item.id);
      let evidence = [];
      if (ids.length) {
        const evidenceResult = await client.from('property_handover_evidence')
          .select('id, handover_id, original_name, mime_type, file_size, caption, storage_path, created_at')
          .in('handover_id', ids).order('created_at');
        if (evidenceResult.error) throw evidenceResult.error;
        evidence = await signedEvidence(client, evidenceResult.data);
      }
      const byHandover = new Map();
      for (const item of evidence) {
        const list = byHandover.get(item.handover_id) || [];
        list.push(item);
        byHandover.set(item.handover_id, list);
      }
      return res.json({ handovers: (data || []).map((item) => ({ ...item, evidence: byHandover.get(item.id) || [] })) });
    } catch (error) {
      console.error('Tenant handover read failed:', error?.message || error);
      return res.status(500).json({ error: 'Unable to load your handover records.' });
    }
  });

  router.post('/tenant/:unitNumber/:handoverId/acknowledge', tenantSession, async (req, res) => {
    try {
      const access = req.tenantQrAccess;
      if (!UUID.test(String(req.params.handoverId || ''))) throw fail('Invalid handover reference.');
      const { data, error } = await client.from('property_handovers')
        .update({ tenant_acknowledged_at: new Date().toISOString() })
        .eq('id', req.params.handoverId).eq('property_id', access.propertyId)
        .eq('tenant_id', access.tenantId).eq('status', 'Completed')
        .is('tenant_acknowledged_at', null)
        .select('id, tenant_acknowledged_at').maybeSingle();
      if (error) throw error;
      if (!data) return res.status(404).json({ error: 'A completed, not-yet-acknowledged handover for this tenant was not found.' });
      return res.json({ success: true, handover: data });
    } catch (error) {
      console.error('Tenant handover acknowledgement failed:', error?.message || error);
      return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Unable to acknowledge this handover.' });
    }
  });

  return router;
};

export const createTenantHistoryRouter = ({
  client = supabaseServiceRole,
  authorize = requireRoles,
  tenantSession = requireTenantQrSession,
} = {}) => {
  const router = Router();
  const staff = authorize('Admin', 'Manager');

  router.get('/', staff, async (_req, res) => {
    try {
      const propertyId = await propertyIdFor(client);
      if (!propertyId) return res.status(503).json({ error: 'Riiroow Apartments property record was not found.' });
      const [entriesResult, tenantsResult, correctionsResult, paymentsResult] = await Promise.all([
        client.from('tenant_history_entries').select('*').eq('property_id', propertyId).order('event_date', { ascending: false }).limit(1000),
        client.from('tenants').select('id, name, unit_number').eq('property_id', propertyId).order('name'),
        client.from('tenant_history_correction_requests').select('*').eq('property_id', propertyId).eq('status', 'Pending Review').order('submitted_at', { ascending: false }),
        client.from('payments').select('tenant_id, due_date, paid_date, status, verification_status').eq('property_id', propertyId).eq('status', 'Paid').order('due_date', { ascending: false }).limit(5000),
      ]);
      for (const result of [entriesResult, tenantsResult, correctionsResult, paymentsResult]) if (result.error) throw result.error;
      const names = new Map((tenantsResult.data || []).map((tenant) => [tenant.id, tenant.name]));
      const paymentHistory = (paymentsResult.data || []).map((payment) => ({
        ...payment,
        punctuality: payment.paid_date ? (payment.paid_date <= payment.due_date ? 'Paid on or before due date' : 'Paid after due date') : 'No paid date recorded',
        recordBasis: payment.verification_status || 'Existing paid ledger record',
      }));
      return res.json({
        entries: (entriesResult.data || []).map((entry) => ({ ...entry, tenant_name: names.get(entry.tenant_id) || 'Tenant record unavailable' })),
        tenants: tenantsResult.data || [],
        correctionRequests: (correctionsResult.data || []).map((item) => ({ ...item, tenant_name: names.get(item.tenant_id) || 'Tenant record unavailable' })),
        paymentHistory,
      });
    } catch (error) {
      console.error('Tenant history list failed:', error?.message || error);
      return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Unable to load tenant history.' });
    }
  });

  router.post('/', staff, async (req, res) => {
    try {
      const body = req.body || {};
      const type = clean(body.entryType, 40);
      const summary = clean(body.summary, 200);
      const eventDate = validDate(body.eventDate);
      if (!ENTRY_TYPES.includes(type) || !summary || !eventDate) throw fail('Choose a valid entry type, summary and date.');
      if (!UUID.test(String(body.tenantId || ''))) throw fail('Choose a valid tenant.');
      const propertyId = await propertyIdFor(client);
      if (!propertyId) throw fail('Riiroow Apartments property record was not found.', 503);
      const { data: tenant, error: tenantError } = await client.from('tenants')
        .select('id, property_id').eq('id', body.tenantId).eq('property_id', propertyId).maybeSingle();
      if (tenantError) throw tenantError;
      if (!tenant) throw fail('The selected tenant was not found.');
      let leaseId = null;
      if (body.leaseId) {
        if (!UUID.test(String(body.leaseId))) throw fail('Invalid lease reference.');
        const { data: lease, error: leaseError } = await client.from('leases').select('id, tenant_id')
          .eq('id', body.leaseId).eq('property_id', propertyId).maybeSingle();
        if (leaseError) throw leaseError;
        if (!lease || String(lease.tenant_id) !== String(tenant.id)) throw fail('The selected lease does not belong to this tenant.');
        leaseId = lease.id;
      }
      const { data, error } = await client.from('tenant_history_entries').insert([{
        property_id: propertyId, tenant_id: tenant.id, lease_id: leaseId,
        entry_type: type, event_date: eventDate, summary,
        details: clean(body.details, 4000),
        resolution_status: RESOLUTION.includes(body.resolutionStatus) ? body.resolutionStatus : 'Open',
        resolution_notes: clean(body.resolutionNotes, 2000),
        source_reference: clean(body.sourceReference, 200),
        created_by: req.auth.sub,
      }]).select('*').single();
      if (error) throw error;
      return res.status(201).json(data);
    } catch (error) {
      console.error('Tenant history create failed:', error?.message || error);
      return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Unable to record tenant history.' });
    }
  });

  router.patch('/:entryId', staff, async (req, res) => {
    try {
      if (!UUID.test(String(req.params.entryId || ''))) throw fail('Invalid tenant history reference.');
      const propertyId = await propertyIdFor(client);
      const body = req.body || {};
      const updates = {};
      if ('resolutionStatus' in body) {
        if (!RESOLUTION.includes(body.resolutionStatus)) throw fail('Invalid resolution status.');
        updates.resolution_status = body.resolutionStatus;
      }
      if ('resolutionNotes' in body) updates.resolution_notes = clean(body.resolutionNotes, 2000);
      if (!Object.keys(updates).length) throw fail('No history changes were supplied.');
      updates.updated_by = req.auth.sub;
      updates.updated_at = new Date().toISOString();
      const { data, error } = await client.from('tenant_history_entries').update(updates)
        .eq('id', req.params.entryId).eq('property_id', propertyId).select('*').maybeSingle();
      if (error) throw error;
      if (!data) return res.status(404).json({ error: 'Tenant history entry not found.' });
      return res.json(data);
    } catch (error) {
      console.error('Tenant history update failed:', error?.message || error);
      return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Unable to update tenant history.' });
    }
  });

  router.patch('/corrections/:requestId', staff, async (req, res) => {
    try {
      if (!UUID.test(String(req.params.requestId || ''))) throw fail('Invalid correction request.');
      const propertyId = await propertyIdFor(client);
      const status = clean(req.body?.status, 30);
      const reviewerNote = clean(req.body?.reviewerNote, 2000);
      if (!['Accepted', 'Rejected'].includes(status)) throw fail('Choose Accepted or Rejected.');
      if (status === 'Accepted' && !reviewerNote) throw fail('Describe the correction made before accepting this request.');
      const { data, error } = await client.from('tenant_history_correction_requests').update({
        status, reviewer_note: reviewerNote,
        reviewed_at: new Date().toISOString(), reviewed_by: req.auth.sub,
      }).eq('id', req.params.requestId).eq('property_id', propertyId).eq('status', 'Pending Review').select('*').maybeSingle();
      if (error) throw error;
      if (!data) return res.status(404).json({ error: 'Pending correction request not found.' });
      return res.json(data);
    } catch (error) {
      console.error('Tenant history correction review failed:', error?.message || error);
      return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Unable to review correction request.' });
    }
  });

  router.get('/tenant/:unitNumber', tenantSession, async (req, res) => {
    try {
      const access = req.tenantQrAccess;
      const { data, error } = await client.from('tenant_history_entries')
        .select('id, entry_type, event_date, summary, details, resolution_status, resolution_notes')
        .eq('property_id', access.propertyId).eq('tenant_id', access.tenantId)
        .order('event_date', { ascending: false }).limit(200);
      if (error) throw error;
      return res.json({ entries: data || [] });
    } catch (error) {
      console.error('Tenant self-history read failed:', error?.message || error);
      return res.status(500).json({ error: 'Unable to load your documented history.' });
    }
  });

  router.post('/tenant/:unitNumber/corrections', tenantSession, async (req, res) => {
    try {
      const access = req.tenantQrAccess;
      if (!UUID.test(String(req.body?.historyEntryId || ''))) throw fail('Select a valid history entry.');
      const requestedCorrection = clean(req.body?.requestedCorrection, 2000);
      if (!requestedCorrection) throw fail('Describe what you believe should be corrected.');
      const { data: entry, error: entryError } = await client.from('tenant_history_entries')
        .select('id, property_id, tenant_id, lease_id').eq('id', req.body.historyEntryId)
        .eq('property_id', access.propertyId).eq('tenant_id', access.tenantId).maybeSingle();
      if (entryError) throw entryError;
      if (!entry) {
        throw fail('That history entry is not available in this tenant session.', 404);
      }
      const { data, error } = await client.from('tenant_history_correction_requests').insert([{
        property_id: entry.property_id,
        history_entry_id: entry.id,
        tenant_id: access.tenantId,
        lease_id: entry.lease_id,
        requested_correction: requestedCorrection,
      }]).select('id, status, submitted_at').single();
      if (error) throw error;
      return res.status(201).json({ success: true, request: data });
    } catch (error) {
      console.error('Tenant correction submission failed:', error?.message || error);
      return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Unable to submit correction request.' });
    }
  });

  return router;
};

export const handoverRouter = createHandoverRouter();
export const tenantHistoryRouter = createTenantHistoryRouter();
