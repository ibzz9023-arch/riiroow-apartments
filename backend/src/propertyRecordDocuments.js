import express from 'express';
import PDFDocument from 'pdfkit';
import { drawRiiroowDocumentBranding } from './riiroowDocumentStamp.js';
import { supabaseServiceRole } from './supabaseClient.js';
import { requireRoles } from './authSession.js';

export const propertyRecordDocumentsRouter = express.Router();
propertyRecordDocumentsRouter.use(requireRoles('Admin', 'Manager'));

const TABLES = {
  property: { table: 'properties', category: 'Property records', title: row => row.name || 'Property profile', date: row => row.updated_at || row.created_at },
  unit: { table: 'units', category: 'Unit records', title: row => 'Unit ' + row.unit_number + ' · Unit profile', date: row => row.updated_at || row.created_at },
  tenant: { table: 'tenants', category: 'Tenant records', title: row => 'Tenant record · ' + (row.name || 'Tenant'), date: row => row.updated_at || row.created_at },
  lease: { table: 'leases', category: 'Lease records', title: row => 'Lease record · Unit ' + (row.unit_number ?? '—'), date: row => row.updated_at || row.created_at },
  payment: { table: 'payments', category: 'Payment records', title: row => 'Payment record · Unit ' + (row.unit_number ?? '—'), date: row => row.paid_date || row.due_date || row.created_at, adminOnly: true },
  receipt: { table: 'rent_receipts', category: 'Rent receipts', title: row => (row.status === 'voided' ? 'VOIDED · ' : '') + 'Rent receipt · Unit ' + (row.unit_number ?? '—'), date: row => row.received_on || row.recorded_at, adminOnly: true },
  deposit: { table: 'security_deposit_transactions', category: 'Security deposits', title: row => (row.transaction_type || 'Transaction') + ' · Security deposit · Unit ' + (row.unit_number ?? '—'), date: row => row.transaction_date, adminOnly: true },
  maintenance: { table: 'maintenance_requests', category: 'Maintenance records', title: row => row.title || 'Maintenance record', date: row => row.request_date || row.created_at },
  inspection: { table: 'property_inspections', category: 'Inspection reports', title: row => 'Inspection report · Unit ' + (row.unit_number ?? '—'), date: row => row.inspection_date || row.created_at },
  handover: { table: 'property_handovers', category: 'Handover records', title: row => (row.handover_type || 'Property') + ' handover · Unit ' + (row.unit_number ?? '—'), date: row => row.handover_date || row.created_at },
  history: { table: 'tenant_history_entries', category: 'Tenant history', title: row => 'Tenant history · ' + (row.entry_type || 'Entry'), date: row => row.event_date || row.created_at },
  expense: { table: 'financial_expenses', category: 'Financial records', title: row => 'Expense record · ' + (row.description || 'Expense'), date: row => row.paid_on || row.expense_on || row.created_at, adminOnly: true },
  asset: { table: 'property_assets', category: 'Equipment & asset register', title: row => 'Asset · ' + (row.asset_name || 'Registered equipment'), date: row => row.updated_at || row.created_at },
  assetEvent: { table: 'property_passport_events', category: 'Property & equipment history', title: row => (row.event_type || 'Property') + ' · ' + (row.title || 'History record'), date: row => row.event_date || row.created_at },
};

const OMIT_KEYS = /(^id$|_id$|password|secret|token|storage_path|signature_path|photo_storage_path|pin_hash|nonce|hash$|ip_address|user_agent)/i;
const humanize = key => String(key).replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
const cleanValue = value => {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (Array.isArray(value)) return value.length ? value.map((entry, index) => {
    if (entry && typeof entry === 'object') return (index + 1) + '. ' + Object.entries(entry).filter(([key]) => !OMIT_KEYS.test(key)).map(([key, val]) => humanize(key) + ': ' + cleanValue(val)).join(' · ');
    return String(entry);
  }).join('\n') : 'None recorded';
  if (typeof value === 'object') return Object.entries(value).filter(([key]) => !OMIT_KEYS.test(key)).map(([key, val]) => humanize(key) + ': ' + cleanValue(val)).join('\n') || '—';
  return String(value);
};
const safeFields = row => Object.entries(row || {}).filter(([key, value]) => !OMIT_KEYS.test(key) && value !== null && value !== undefined && value !== '');
const getPropertyId = async () => {
  const { data, error } = await supabaseServiceRole.from('properties').select('id').eq('name', 'Riiroow Apartments').maybeSingle();
  if (error) throw error;
  return data?.id || null;
};
const loadRecords = async (propertyId, role) => {
  const types = Object.entries(TABLES).filter(([, config]) => !config.adminOnly || role === 'Admin');
  const results = await Promise.all(types.map(async ([type, config]) => {
    if (type === 'deposit' || type === 'receipt') {
      const { data: leases, error: leaseError } = await supabaseServiceRole.from('leases')
        .select('id, tenant_id, unit_id, unit_number').eq('property_id', propertyId);
      if (leaseError) throw leaseError;
      if (!leases?.length) return [type, []];
      const leaseById = new Map(leases.map(lease => [lease.id, lease]));
      let query = supabaseServiceRole.from(config.table).select('*');
      if (type === 'deposit') query = query.in('lease_id', leases.map(lease => lease.id)).order('transaction_date', { ascending: false });
      else query = query.eq('property_id', propertyId).order('received_on', { ascending: false });
      const { data, error } = await query.limit(1000);
      if (error) throw error;
      return [type, (data || []).map(row => ({ ...row, tenant_id: row.tenant_id || leaseById.get(row.lease_id)?.tenant_id, unit_id: leaseById.get(row.lease_id)?.unit_id, unit_number: leaseById.get(row.lease_id)?.unit_number }))];
    }
    let query = supabaseServiceRole.from(config.table).select('*');
    if (type === 'property') query = query.eq('id', propertyId);
    else query = query.eq('property_id', propertyId);
    const orderColumn = type === 'expense' ? 'recorded_at' : 'created_at';
    const { data, error } = await query.order(orderColumn, { ascending: false }).limit(1000);
    if (error) throw error;
    return [type, data || []];
  }));
  return new Map(results);
};
const relatedName = (row, tenants) => tenants.get(row.tenant_id)?.name || '';
const unitFor = (row, units) => row.unit_number ?? units.get(row.unit_id)?.unit_number ?? '';
const fileEntry = (type, row, config, tenants, units) => ({
  id: row.id,
  source: 'generated-record',
  generated: true,
  title: config.title(row),
  originalName: config.title(row).replace(/[^a-z0-9._-]+/gi, '_') + '.pdf',
  mimeType: 'application/pdf',
  fileSize: 0,
  category: config.category,
  unitNumber: unitFor(row, units),
  tenantName: relatedName(row, tenants),
  uploadedAt: config.date(row) || null,
  generatedUrl: '/api/document-archive/generated-records/' + type + '/' + encodeURIComponent(row.id) + '.pdf',
});

propertyRecordDocumentsRouter.get('/', async (req, res) => {
  res.set('Cache-Control', 'private, no-store, max-age=0');
  try {
    if (!supabaseServiceRole) return res.status(503).json({ error: 'Property record storage is not configured.' });
    const propertyId = await getPropertyId();
    if (!propertyId) return res.status(503).json({ error: 'Riiroow Apartments property record was not found.' });
    const records = await loadRecords(propertyId, req.auth.role);
    const tenants = new Map((records.get('tenant') || []).map(row => [row.id, row]));
    const units = new Map((records.get('unit') || []).map(row => [row.id, row]));
    const files = [];
    for (const [type, rows] of records) {
      const config = TABLES[type];
      for (const row of rows) files.push(fileEntry(type, row, config, tenants, units));
    }
    return res.json({ files, source: 'live_property_tables' });
  } catch (error) {
    console.error('Generated property record index failed:', error?.message || error);
    return res.status(500).json({ error: 'Unable to generate the property record index.' });
  }
});

propertyRecordDocumentsRouter.get('/:type/:id.pdf', async (req, res) => {
  try {
    if (!supabaseServiceRole) return res.status(503).json({ error: 'Property record storage is not configured.' });
    const type = String(req.params.type || '');
    const config = TABLES[type];
    if (!config || (config.adminOnly && req.auth.role !== 'Admin')) return res.status(404).json({ error: 'Property record document not found.' });
    const propertyId = await getPropertyId();
    if (!propertyId) return res.status(503).json({ error: 'Riiroow Apartments property record was not found.' });
    let rowQuery = supabaseServiceRole.from(config.table).select('*').eq('id', req.params.id);
    let row;
    let linkedLease = null;
    if (type === 'property') rowQuery = rowQuery.eq('id', propertyId);
    else if (type === 'deposit') {
      const { data: leases, error: leaseError } = await supabaseServiceRole.from('leases')
        .select('id, tenant_id, unit_id, unit_number').eq('property_id', propertyId);
      if (leaseError) throw leaseError;
      const leaseIds = (leases || []).map(lease => lease.id);
      if (!leaseIds.length) return res.status(404).json({ error: 'Property record not found.' });
      const { data: depositRow, error: depositError } = await rowQuery.in('lease_id', leaseIds).maybeSingle();
      if (depositError) throw depositError;
      if (!depositRow) return res.status(404).json({ error: 'Property record not found.' });
      linkedLease = (leases || []).find(lease => lease.id === depositRow.lease_id) || null;
      row = { ...depositRow, tenant_id: linkedLease?.tenant_id, unit_id: linkedLease?.unit_id, unit_number: linkedLease?.unit_number };
    }
    if (type !== 'deposit') {
      rowQuery = rowQuery.eq('property_id', propertyId);
      const { data: foundRow, error } = await rowQuery.maybeSingle();
      if (error) throw error;
      if (!foundRow) return res.status(404).json({ error: 'Property record not found.' });
      row = foundRow;
    }

    if (type === 'receipt' && row.lease_id) {
      const { data: lease, error: leaseError } = await supabaseServiceRole.from('leases')
        .select('unit_id, unit_number').eq('id', row.lease_id).eq('property_id', propertyId).maybeSingle();
      if (leaseError) throw leaseError;
      if (lease) row = { ...row, unit_id: lease.unit_id, unit_number: lease.unit_number };
    }
    const [{ data: tenant }, { data: unit }] = await Promise.all([
      row.tenant_id ? supabaseServiceRole.from('tenants').select('name, phone, email, unit_number').eq('id', row.tenant_id).eq('property_id', propertyId).maybeSingle() : Promise.resolve({ data: null }),
      row.unit_id ? supabaseServiceRole.from('units').select('unit_number, floor, bedrooms, bathrooms').eq('id', row.unit_id).eq('property_id', propertyId).maybeSingle() : Promise.resolve({ data: null }),
    ]);
    const extraSections = [];
    if (type === 'inspection') {
      const { data, error: itemsError } = await supabaseServiceRole.from('property_inspection_items').select('area,item_name,status,notes,severity,recommended_action,sort_order').eq('inspection_id', row.id).order('sort_order');
      if (itemsError) throw itemsError;
      extraSections.push(['Inspection checklist', data || []]);
      const { data: evidence, error: evidenceError } = await supabaseServiceRole.from('property_inspection_evidence').select('file_name,mime_type,file_size,caption,created_at').eq('inspection_id', row.id).order('created_at');
      if (evidenceError) throw evidenceError;
      extraSections.push(['Evidence files (originals remain in secure storage)', evidence || []]);
    }
    if (type === 'handover') {
      const { data: evidence, error: evidenceError } = await supabaseServiceRole.from('property_handover_evidence').select('original_name,mime_type,file_size,caption,created_at').eq('handover_id', row.id).order('created_at');
      if (evidenceError) throw evidenceError;
      extraSections.push(['Evidence files (originals remain in secure storage)', evidence || []]);
    }

    const download = req.query.download === '1';
    const safeName = config.title(row).replace(/[^a-z0-9._-]+/gi, '_').slice(0, 90) + '.pdf';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', (download ? 'attachment' : 'inline') + '; filename="' + safeName + '"');
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    const doc = new PDFDocument({ size: 'A4', margin: 48, bufferPages: true, info: { Title: config.title(row), Author: 'Riiroow Apartments', Subject: 'Generated from saved property table records' } });
    drawRiiroowDocumentBranding(doc);
    doc.pipe(res);
    doc.fontSize(18).fillColor('#172b4d').text('RIIROOW APARTMENTS', { align: 'center' });
    doc.moveDown(0.3);
    doc.fontSize(15).fillColor('#111827').text(config.category.toUpperCase(), { align: 'center' });
    doc.moveDown();
    doc.fontSize(9).fillColor('#6b7280').text('GENERATED FROM SAVED APP RECORDS · NOT AN ORIGINAL UPLOAD OR SIGNED DOCUMENT', { align: 'center' });
    doc.moveDown(1.5);
    doc.fontSize(11).fillColor('#111827').text(config.title(row), { underline: true });
    doc.moveDown(0.6);
    if (tenant) doc.fontSize(10).text('Tenant: ' + (tenant.name || '—') + ' · Phone: ' + (tenant.phone || '—') + ' · Email: ' + (tenant.email || '—'));
    if (unit) doc.fontSize(10).text('Unit: ' + unit.unit_number + ' · Floor: ' + (unit.floor ?? '—') + ' · Bedrooms: ' + (unit.bedrooms ?? '—') + ' · Bathrooms: ' + (unit.bathrooms ?? '—'));
    if (tenant || unit) doc.moveDown();
    const drawField = (label, value) => {
      const text = cleanValue(value);
      if (doc.y > 735) doc.addPage();
      doc.font('Helvetica-Bold').fontSize(9).fillColor('#374151').text(label, { continued: true });
      doc.font('Helvetica').fontSize(9).fillColor('#111827').text('  ' + text, { width: 490 });
      doc.moveDown(0.35);
    };
    for (const [key, value] of safeFields(row)) drawField(humanize(key), value);
    for (const [heading, rows] of extraSections) {
      if (doc.y > 680) doc.addPage();
      doc.moveDown();
      doc.font('Helvetica-Bold').fontSize(12).fillColor('#172b4d').text(heading);
      doc.moveDown(0.4);
      if (!rows.length) doc.font('Helvetica').fontSize(9).fillColor('#6b7280').text('No additional records are linked.');
      for (const item of rows) {
        for (const [key, value] of safeFields(item)) drawField(humanize(key), value);
        doc.moveDown(0.25);
      }
    }
    doc.moveDown(1);
    doc.font('Helvetica').fontSize(8).fillColor('#6b7280').text('Source: live Riiroow property database. This generated summary reflects the saved table values at the time it was opened. It does not replace the original record, uploaded evidence, or signed agreement.');
    if (doc.y > 690) doc.addPage();
    doc.moveDown(2);
    doc.font('Helvetica-Bold').fontSize(10).fillColor('#111827').text('MANUAL SIGN-OFF (COMPLETE AFTER PRINTING)');
    doc.moveDown();
    const signY = doc.y;
    doc.moveTo(48, signY + 28).lineTo(268, signY + 28).stroke();
    doc.moveTo(325, signY + 28).lineTo(547, signY + 28).stroke();
    doc.font('Helvetica').fontSize(8).text('Prepared by / signature / date', 48, signY + 34, { width: 220 });
    doc.text('Property representative / signature / date', 325, signY + 34, { width: 222 });
    doc.end();
  } catch (error) {
    console.error('Generated property record PDF failed:', error?.message || error);
    if (!res.headersSent) return res.status(500).json({ error: 'Unable to generate this property record PDF.' });
    return res.end();
  }
});
