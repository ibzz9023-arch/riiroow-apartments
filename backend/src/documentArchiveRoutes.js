import express from 'express';
import crypto from 'node:crypto';
import multer from 'multer';
import { requireRoles } from './authSession.js';
import { supabaseServiceRole } from './supabaseClient.js';
import {
  DOCUMENT_ARCHIVE_BUCKET,
  DOCUMENT_ARCHIVE_CATEGORIES,
  DOCUMENT_ARCHIVE_MAX_SIZE,
  archiveFileExtensionMatches,
  cleanArchiveFileName,
  detectArchiveFileFormat,
  normalizeArchiveTags,
} from './documentArchiveHelpers.js';

export const documentArchiveRouter = express.Router();

const allowedMimeTypes = new Set(['application/pdf', 'image/jpeg', 'image/png']);
const multipart = multer({
  storage: multer.memoryStorage(),
  limits: { files: 1, fileSize: DOCUMENT_ARCHIVE_MAX_SIZE, fields: 8, fieldSize: 16 * 1024 },
  fileFilter: (_req, file, callback) => {
    const mimeType = String(file.mimetype || '').split(';')[0].trim().toLowerCase();
    if (!allowedMimeTypes.has(mimeType)) {
      return callback(Object.assign(new Error('Only PDF, JPG, and PNG files are supported.'), { statusCode: 400 }));
    }
    callback(null, true);
  },
}).single('document');

const parseMultipart = (req, res, next) => multipart(req, res, (error) => {
  if (!error) return next();
  if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: 'Each document must not exceed 10 MB.' });
  }
  return res.status(error.statusCode || 400).json({ error: error.message || 'Invalid document upload.' });
});

const requireStorage = (res) => {
  if (supabaseServiceRole) return true;
  res.status(503).json({ error: 'Private document storage is not configured. Configure the server service-role key and apply the document archive migration.' });
  return false;
};

// Riiroow currently operates one named property. Resolve its database ID server-side;
// never accept a property ID supplied by the browser as an authorization boundary.
const getPropertyId = async () => {
  const { data, error } = await supabaseServiceRole
    .from('properties')
    .select('id')
    .eq('name', 'Riiroow Apartments')
    .maybeSingle();
  if (error) throw error;
  return data?.id || null;
};

const recordActivity = async (propertyId, groupId, req, action, details = {}) => {
  const { error } = await supabaseServiceRole.from('property_document_activity').insert([{
    property_id: propertyId,
    document_group_id: groupId,
    actor_id: req.auth.sub,
    actor_role: req.auth.role,
    action,
    details,
  }]);
  if (error) throw error;
};

const serializeDocument = (row, versions) => ({
  id: row.document_group_id,
  latestVersionId: row.id,
  title: row.title,
  category: row.category,
  description: row.description || '',
  tags: Array.isArray(row.tags) ? row.tags : [],
  relatedUnitNumber: row.related_unit_number || '',
  relatedTenantName: row.related_tenant_name || '',
  originalName: row.original_name,
  mimeType: row.mime_type,
  fileSize: Number(row.file_size),
  version: Number(row.version_number),
  versionCount: versions.length,
  archived: Boolean(row.archived_at),
  archivedAt: row.archived_at,
  uploadedAt: row.created_at,
});

const getGroupRows = async (propertyId, groupId) => {
  const { data, error } = await supabaseServiceRole
    .from('property_documents')
    .select('id, document_group_id, version_number, title, category, description, tags, related_unit_number, original_name, storage_path, mime_type, file_size, uploaded_by, archived_at, created_at')
    .eq('property_id', propertyId)
    .eq('document_group_id', groupId)
    .order('version_number', { ascending: false });
  if (error) throw error;
  return data || [];
};

documentArchiveRouter.use(requireRoles('Admin', 'Manager'));

documentArchiveRouter.get('/', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    if (!requireStorage(res)) return;
    const propertyId = await getPropertyId();
    if (!propertyId) return res.status(503).json({ error: 'Riiroow Apartments property record was not found.' });
    const search = String(req.query.search || '').trim().toLocaleLowerCase().slice(0, 120);
    const category = String(req.query.category || '').trim();
    const includeArchived = req.query.includeArchived === 'true';
    const { data, error } = await supabaseServiceRole
      .from('property_documents')
      .select('id, document_group_id, version_number, title, category, description, tags, related_unit_number, related_tenant_name, original_name, mime_type, file_size, archived_at, created_at')
      .eq('property_id', propertyId)
      .order('created_at', { ascending: false })
      .limit(2000);
    if (error) throw error;

    const groups = new Map();
    for (const row of data || []) {
      const existing = groups.get(row.document_group_id) || [];
      existing.push(row);
      groups.set(row.document_group_id, existing);
    }
    const archiveStats = { activeDocuments: 0, archivedDocuments: 0, olderVersions: 0 };
    for (const versions of groups.values()) {
      versions.sort((a, b) => Number(b.version_number) - Number(a.version_number));
      if (versions[0].archived_at) archiveStats.archivedDocuments += 1;
      else archiveStats.activeDocuments += 1;
      archiveStats.olderVersions += Math.max(0, versions.length - 1);
    }
    const documents = [];
    for (const versions of groups.values()) {
      versions.sort((a, b) => Number(b.version_number) - Number(a.version_number));
      const latest = versions[0];
      if (!includeArchived && latest.archived_at) continue;
      if (category && latest.category !== category) continue;
      const haystack = [latest.title, latest.original_name, latest.description, latest.related_unit_number, latest.related_tenant_name, ...(latest.tags || [])]
        .join(' ').toLocaleLowerCase();
      if (search && !haystack.includes(search)) continue;
      documents.push(serializeDocument(latest, versions));
    }
    documents.sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime());
    return res.json({ documents, categories: DOCUMENT_ARCHIVE_CATEGORIES, stats: archiveStats });
  } catch (error) {
    console.error('Document archive list failed:', error?.message || error);
    return res.status(500).json({ error: 'Unable to load the document archive.' });
  }
});

documentArchiveRouter.get('/linked-records', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    if (!requireStorage(res)) return;
    const propertyId = await getPropertyId();
    if (!propertyId) return res.status(503).json({ error: 'Riiroow Apartments property record was not found.' });
    const term = String(req.query.search || '').trim().replace(/\s+/g, ' ').slice(0, 100);
    if (term.length < 2) return res.json({ tenants: [], expenses: [] });
    const normalized = term.toLocaleLowerCase();
    const numericUnit = /^\d{1,6}$/.test(term) ? Number(term) : null;

    const { data: tenantRows, error: tenantError } = await supabaseServiceRole
      .from('tenants').select('id, name, unit_number, status, phone')
      .eq('property_id', propertyId).order('name').limit(2000);
    if (tenantError) throw tenantError;
    const tenants = (tenantRows || []).filter((tenant) =>
      [tenant.name, tenant.phone, tenant.unit_number, tenant.status].some((value) =>
        String(value ?? '').toLocaleLowerCase().includes(normalized)
      ) || (numericUnit !== null && Number(tenant.unit_number) === numericUnit)
    ).slice(0, 100);
    const tenantIds = tenants.map((tenant) => tenant.id);
    const canSeeFinancialRecords = req.auth.role === 'Admin';

    const relatedQuery = (table, select) => {
      let query = supabaseServiceRole.from(table).select(select).eq('property_id', propertyId);
      if (tenantIds.length) query = query.in('tenant_id', tenantIds);
      else if (numericUnit !== null && ['leases', 'payments', 'maintenance_requests', 'property_inspections'].includes(table)) query = query.eq('unit_number', numericUnit);
      else return Promise.resolve({ data: [], error: null });
      return query.order('created_at', { ascending: false }).limit(500);
    };
    const [leasesResult, paymentsResult, maintenanceResult, inspectionsResult, handoversResult, expensesResult] = await Promise.all([
      relatedQuery('leases', 'id, tenant_id, unit_number, start_date, end_date, status, monthly_rent, created_at'),
      canSeeFinancialRecords
        ? relatedQuery('payments', 'id, tenant_id, unit_number, amount, paid_amount, due_date, paid_date, status, verification_status, method, lease_id, created_at')
        : Promise.resolve({ data: [], error: null }),
      relatedQuery('maintenance_requests', 'id, tenant_id, unit_number, title, description, priority, status, request_date, completion_date, created_at'),
      relatedQuery('property_inspections', 'id, tenant_id, unit_number, inspection_type, inspection_date, status, summary, created_at'),
      tenantIds.length
        ? supabaseServiceRole.from('property_handovers').select('id, tenant_id, handover_type, handover_date, status, notes, created_at').eq('property_id', propertyId).in('tenant_id', tenantIds).order('created_at', { ascending: false }).limit(500)
        : Promise.resolve({ data: [], error: null }),
      canSeeFinancialRecords
        ? supabaseServiceRole.from('financial_expenses').select('id, description, amount, currency, expense_on, paid_on, status, transaction_reference, receipt_storage_path, created_at')
          .eq('property_id', propertyId).ilike('description', '%' + term.replace(/[%_,]/g, ' ') + '%').order('created_at', { ascending: false }).limit(100)
        : Promise.resolve({ data: [], error: null }),
    ]);
    for (const result of [leasesResult, paymentsResult, maintenanceResult, inspectionsResult, handoversResult, expensesResult]) {
      if (result.error) throw result.error;
    }

    const recordsByTenant = new Map(tenantIds.map((id) => [id, []]));
    const addRecord = (tenantId, record) => {
      if (!tenantId || !recordsByTenant.has(tenantId)) return;
      recordsByTenant.get(tenantId).push(record);
    };
    for (const item of leasesResult.data || []) addRecord(item.tenant_id, {
      id: item.id, type: 'Lease', title: 'Lease · Unit ' + (item.unit_number ?? '—'),
      date: item.start_date || item.created_at, status: item.status,
      details: 'Term: ' + (item.start_date || '—') + ' to ' + (item.end_date || '—') + ' · Monthly rent: 
  res.set('Cache-Control', 'no-store');
  try {
    if (!requireStorage(res)) return;
    const propertyId = await getPropertyId();
    if (!propertyId) return res.status(503).json({ error: 'Riiroow Apartments property record was not found.' });
    const { data: leases, error: leasesError } = await supabaseServiceRole
      .from('leases').select('id, unit_number, tenant_id').eq('property_id', propertyId);
    if (leasesError) throw leasesError;
    const leaseRows = leases || [];
    if (!leaseRows.length) return res.json({ documents: [] });
    const leaseIds = leaseRows.map((lease) => lease.id);
    const tenantIds = [...new Set(leaseRows.map((lease) => lease.tenant_id).filter(Boolean))];
    const [{ data: docs, error: docsError }, { data: tenants, error: tenantsError }] = await Promise.all([
      supabaseServiceRole.from('lease_documents')
        .select('id, lease_id, original_name, mime_type, file_size, created_at')
        .in('lease_id', leaseIds).order('created_at', { ascending: false }).limit(1000),
      tenantIds.length
        ? supabaseServiceRole.from('tenants').select('id, name').in('id', tenantIds)
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (docsError) throw docsError;
    if (tenantsError) throw tenantsError;
    const leaseById = new Map(leaseRows.map((lease) => [lease.id, lease]));
    const tenantById = new Map((tenants || []).map((tenant) => [tenant.id, tenant.name]));
    return res.json({ documents: (docs || []).map((document) => {
      const lease = leaseById.get(document.lease_id);
      return {
        id: document.id,
        leaseId: document.lease_id,
        title: document.original_name,
        category: 'Lease document',
        mimeType: document.mime_type,
        fileSize: Number(document.file_size),
        unitNumber: lease?.unit_number ?? '',
        tenantName: tenantById.get(lease?.tenant_id) || '',
        uploadedAt: document.created_at,
      };
    }) });
  } catch (error) {
    console.error('Linked lease documents list failed:', error?.message || error);
    return res.status(500).json({ error: 'Unable to load existing lease documents.' });
  }
});

documentArchiveRouter.post('/', parseMultipart, async (req, res) => {
  let storagePath = '';
  try {
    if (!requireStorage(res)) return;
    if (!req.file) return res.status(400).json({ error: 'Choose a PDF, JPG, or PNG document.' });
    const propertyId = await getPropertyId();
    if (!propertyId) return res.status(503).json({ error: 'Riiroow Apartments property record was not found.' });

    const detected = detectArchiveFileFormat(req.file.buffer);
    const claimedMime = String(req.file.mimetype || '').split(';')[0].trim().toLowerCase();
    const originalName = cleanArchiveFileName(req.file.originalname);
    if (!detected || detected.mimeType !== claimedMime || !archiveFileExtensionMatches(detected.mimeType, originalName)) {
      return res.status(400).json({ error: 'The file content, MIME type, and filename extension must match a valid PDF, JPG, or PNG.' });
    }

    const versionOf = String(req.body.versionOf || '').trim();
    let groupId = crypto.randomUUID();
    let versionNumber = 1;
    let inherited = {};
    if (versionOf) {
      const previous = await getGroupRows(propertyId, versionOf);
      if (!previous.length) return res.status(404).json({ error: 'The document to version was not found.' });
      if (previous[0].archived_at) return res.status(409).json({ error: 'Restore this document before adding a new version.' });
      groupId = versionOf;
      versionNumber = Math.max(...previous.map((row) => Number(row.version_number))) + 1;
      inherited = previous[0];
    }

    const title = String(req.body.title || inherited.title || '').trim().slice(0, 160);
    const category = String(req.body.category || inherited.category || '').trim();
    const description = String(req.body.description ?? inherited.description ?? '').trim().slice(0, 2000);
    const relatedUnitNumber = String(req.body.relatedUnitNumber ?? inherited.related_unit_number ?? '').trim().slice(0, 40);
    const relatedTenantName = String(req.body.relatedTenantName ?? inherited.related_tenant_name ?? '').trim().slice(0, 160);
    const tags = normalizeArchiveTags(req.body.tags || inherited.tags || []);
    if (!title) return res.status(400).json({ error: 'Enter a document title.' });
    if (!DOCUMENT_ARCHIVE_CATEGORIES.includes(category)) return res.status(400).json({ error: 'Choose a valid document category.' });

    storagePath = `${propertyId}/${groupId}/v${versionNumber}-${crypto.randomUUID()}.${detected.extension}`;
    const { error: uploadError } = await supabaseServiceRole.storage.from(DOCUMENT_ARCHIVE_BUCKET).upload(storagePath, req.file.buffer, {
      contentType: detected.mimeType,
      upsert: false,
    });
    if (uploadError) throw uploadError;

    const row = {
      property_id: propertyId,
      document_group_id: groupId,
      version_number: versionNumber,
      title,
      category,
      description,
      tags,
      related_unit_number: relatedUnitNumber || null,
      related_tenant_name: relatedTenantName || null,
      original_name: originalName,
      storage_path: storagePath,
      mime_type: detected.mimeType,
      file_size: req.file.size,
      uploaded_by: req.auth.sub,
    };
    const { data: saved, error: insertError } = await supabaseServiceRole
      .from('property_documents').insert([row])
      .select('id, document_group_id, version_number, title, category, description, tags, related_unit_number, related_tenant_name, original_name, mime_type, file_size, archived_at, created_at')
      .single();
    if (insertError) throw insertError;

    try {
      await recordActivity(propertyId, groupId, req, versionNumber === 1 ? 'uploaded' : 'new_version', {
        documentId: saved.id, version: versionNumber, fileName: originalName,
      });
    } catch (activityError) {
      await supabaseServiceRole.from('property_documents').delete().eq('id', saved.id);
      throw activityError;
    }
    storagePath = '';
    const versions = await getGroupRows(propertyId, groupId);
    return res.status(201).json({ document: serializeDocument(saved, versions) });
  } catch (error) {
    if (storagePath) {
      const { error: cleanupError } = await supabaseServiceRole.storage.from(DOCUMENT_ARCHIVE_BUCKET).remove([storagePath]);
      if (cleanupError) console.warn('Document archive upload cleanup failed:', cleanupError.message || cleanupError);
    }
    console.error('Document archive upload failed:', error?.message || error);
    return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Unable to save this document.' });
  }
});

documentArchiveRouter.get('/:groupId/versions', async (req, res) => {
  try {
    if (!requireStorage(res)) return;
    const propertyId = await getPropertyId();
    if (!propertyId) return res.status(503).json({ error: 'Riiroow Apartments property record was not found.' });
    const rows = await getGroupRows(propertyId, req.params.groupId);
    if (!rows.length) return res.status(404).json({ error: 'Document not found.' });
    await recordActivity(propertyId, req.params.groupId, req, 'viewed_versions');
    return res.json({ versions: rows.map((row) => ({
      id: row.id, version: Number(row.version_number), originalName: row.original_name,
      fileSize: Number(row.file_size), uploadedAt: row.created_at, mimeType: row.mime_type,
    })) });
  } catch (error) {
    console.error('Document version history failed:', error?.message || error);
    return res.status(500).json({ error: 'Unable to load document version history.' });
  }
});

documentArchiveRouter.get('/:groupId/activity', async (req, res) => {
  try {
    if (!requireStorage(res)) return;
    const propertyId = await getPropertyId();
    if (!propertyId) return res.status(503).json({ error: 'Riiroow Apartments property record was not found.' });
    const rows = await getGroupRows(propertyId, req.params.groupId);
    if (!rows.length) return res.status(404).json({ error: 'Document not found.' });
    const { data, error } = await supabaseServiceRole.from('property_document_activity')
      .select('id, actor_id, actor_role, action, details, created_at')
      .eq('property_id', propertyId)
      .eq('document_group_id', req.params.groupId)
      .order('created_at', { ascending: false }).limit(100);
    if (error) throw error;
    const actorIds = [...new Set((data || []).map((item) => item.actor_id).filter(Boolean))];
    const { data: actors, error: actorsError } = actorIds.length
      ? await supabaseServiceRole.from('users').select('id, name').in('id', actorIds)
      : { data: [], error: null };
    if (actorsError) throw actorsError;
    const actorNames = new Map((actors || []).map((actor) => [actor.id, actor.name]));
    return res.json({ activity: (data || []).map((item) => ({
      ...item, actor_name: actorNames.get(item.actor_id) || item.actor_role,
    })) });
  } catch (error) {
    console.error('Document activity history failed:', error?.message || error);
    return res.status(500).json({ error: 'Unable to load document activity history.' });
  }
});

documentArchiveRouter.get('/:groupId/download', async (req, res) => {
  try {
    if (!requireStorage(res)) return;
    const propertyId = await getPropertyId();
    if (!propertyId) return res.status(503).json({ error: 'Riiroow Apartments property record was not found.' });
    const rows = await getGroupRows(propertyId, req.params.groupId);
    if (!rows.length) return res.status(404).json({ error: 'Document not found.' });
    const requestedVersion = Number(req.query.version || rows[0].version_number);
    const document = rows.find((row) => Number(row.version_number) === requestedVersion);
    if (!document) return res.status(404).json({ error: 'Document version not found.' });
    const { data: blob, error: downloadError } = await supabaseServiceRole.storage.from(DOCUMENT_ARCHIVE_BUCKET).download(document.storage_path);
    if (downloadError) throw downloadError;
    const bytes = Buffer.from(await blob.arrayBuffer());
    const safeName = document.original_name.replace(/[\r\n"]/g, '_').slice(0, 200);
    await recordActivity(propertyId, req.params.groupId, req, 'downloaded', {
      documentId: document.id, version: requestedVersion, fileName: safeName,
    }).catch((activityError) => console.warn('Document download activity could not be recorded:', activityError.message || activityError));
    res.set({
      'Cache-Control': 'private, no-store, max-age=0',
      'X-Content-Type-Options': 'nosniff',
      'Content-Type': document.mime_type,
      'Content-Disposition': `attachment; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(safeName)}`,
      'Content-Length': String(bytes.length),
    });
    return res.status(200).send(bytes);
  } catch (error) {
    console.error('Document download failed:', error?.message || error);
    return res.status(500).json({ error: 'Unable to download this document.' });
  }
});

const updateArchiveState = (archived) => async (req, res) => {
  try {
    if (!requireStorage(res)) return;
    const propertyId = await getPropertyId();
    if (!propertyId) return res.status(503).json({ error: 'Riiroow Apartments property record was not found.' });
    const rows = await getGroupRows(propertyId, req.params.groupId);
    if (!rows.length) return res.status(404).json({ error: 'Document not found.' });
    const archivedAt = archived ? new Date().toISOString() : null;
    const { error } = await supabaseServiceRole.from('property_documents')
      .update({ archived_at: archivedAt })
      .eq('property_id', propertyId)
      .eq('document_group_id', req.params.groupId);
    if (error) throw error;
    await recordActivity(propertyId, req.params.groupId, req, archived ? 'archived' : 'restored');
    return res.json({ success: true, archived });
  } catch (error) {
    console.error('Document archive state change failed:', error?.message || error);
    return res.status(500).json({ error: 'Unable to update this document.' });
  }
};

documentArchiveRouter.post('/:groupId/archive', updateArchiveState(true));
documentArchiveRouter.post('/:groupId/restore', updateArchiveState(false));

// Permanent deletion is deliberately restricted to Admin. It removes every version
// from the archive bucket and metadata table, while retaining a deletion audit event.
documentArchiveRouter.delete('/:groupId', requireRoles('Admin'), async (req, res) => {
  try {
    if (!requireStorage(res)) return;
    const propertyId = await getPropertyId();
    if (!propertyId) return res.status(503).json({ error: 'Riiroow Apartments property record was not found.' });
    const rows = await getGroupRows(propertyId, req.params.groupId);
    if (!rows.length) return res.status(404).json({ error: 'Document not found.' });

    const storagePaths = rows.map((row) => row.storage_path).filter(Boolean);
    const { error: storageError } = await supabaseServiceRole.storage
      .from(DOCUMENT_ARCHIVE_BUCKET).remove(storagePaths);
    if (storageError) throw storageError;

    const { data: deletedRows, error: deleteError } = await supabaseServiceRole
      .from('property_documents')
      .delete()
      .eq('property_id', propertyId)
      .eq('document_group_id', req.params.groupId)
      .select('id');
    if (deleteError) throw deleteError;
    if ((deletedRows || []).length !== rows.length) {
      throw new Error('The document version records could not all be deleted.');
    }

    await recordActivity(propertyId, req.params.groupId, req, 'deleted', {
      title: rows[0].title,
      versionCount: rows.length,
      deletedVersions: rows.map((row) => ({
        documentId: row.id,
        version: Number(row.version_number),
        fileName: row.original_name,
      })),
    });
    return res.json({ success: true, deletedVersions: rows.length });
  } catch (error) {
    console.error('Document archive permanent deletion failed:', error?.message || error);
    return res.status(500).json({ error: 'Unable to permanently delete this document.' });
  }
});
 + Number(item.monthly_rent || 0).toLocaleString('en-US'),
    });
    for (const item of paymentsResult.data || []) addRecord(item.tenant_id, {
      id: item.id, type: 'Payment', title: 'Payment · Unit ' + (item.unit_number ?? '—'),
      date: item.paid_date || item.due_date || item.created_at,
      status: item.verification_status || item.status,
      details: 'Paid: 
  res.set('Cache-Control', 'no-store');
  try {
    if (!requireStorage(res)) return;
    const propertyId = await getPropertyId();
    if (!propertyId) return res.status(503).json({ error: 'Riiroow Apartments property record was not found.' });
    const { data: leases, error: leasesError } = await supabaseServiceRole
      .from('leases').select('id, unit_number, tenant_id').eq('property_id', propertyId);
    if (leasesError) throw leasesError;
    const leaseRows = leases || [];
    if (!leaseRows.length) return res.json({ documents: [] });
    const leaseIds = leaseRows.map((lease) => lease.id);
    const tenantIds = [...new Set(leaseRows.map((lease) => lease.tenant_id).filter(Boolean))];
    const [{ data: docs, error: docsError }, { data: tenants, error: tenantsError }] = await Promise.all([
      supabaseServiceRole.from('lease_documents')
        .select('id, lease_id, original_name, mime_type, file_size, created_at')
        .in('lease_id', leaseIds).order('created_at', { ascending: false }).limit(1000),
      tenantIds.length
        ? supabaseServiceRole.from('tenants').select('id, name').in('id', tenantIds)
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (docsError) throw docsError;
    if (tenantsError) throw tenantsError;
    const leaseById = new Map(leaseRows.map((lease) => [lease.id, lease]));
    const tenantById = new Map((tenants || []).map((tenant) => [tenant.id, tenant.name]));
    return res.json({ documents: (docs || []).map((document) => {
      const lease = leaseById.get(document.lease_id);
      return {
        id: document.id,
        leaseId: document.lease_id,
        title: document.original_name,
        category: 'Lease document',
        mimeType: document.mime_type,
        fileSize: Number(document.file_size),
        unitNumber: lease?.unit_number ?? '',
        tenantName: tenantById.get(lease?.tenant_id) || '',
        uploadedAt: document.created_at,
      };
    }) });
  } catch (error) {
    console.error('Linked lease documents list failed:', error?.message || error);
    return res.status(500).json({ error: 'Unable to load existing lease documents.' });
  }
});

documentArchiveRouter.post('/', parseMultipart, async (req, res) => {
  let storagePath = '';
  try {
    if (!requireStorage(res)) return;
    if (!req.file) return res.status(400).json({ error: 'Choose a PDF, JPG, or PNG document.' });
    const propertyId = await getPropertyId();
    if (!propertyId) return res.status(503).json({ error: 'Riiroow Apartments property record was not found.' });

    const detected = detectArchiveFileFormat(req.file.buffer);
    const claimedMime = String(req.file.mimetype || '').split(';')[0].trim().toLowerCase();
    const originalName = cleanArchiveFileName(req.file.originalname);
    if (!detected || detected.mimeType !== claimedMime || !archiveFileExtensionMatches(detected.mimeType, originalName)) {
      return res.status(400).json({ error: 'The file content, MIME type, and filename extension must match a valid PDF, JPG, or PNG.' });
    }

    const versionOf = String(req.body.versionOf || '').trim();
    let groupId = crypto.randomUUID();
    let versionNumber = 1;
    let inherited = {};
    if (versionOf) {
      const previous = await getGroupRows(propertyId, versionOf);
      if (!previous.length) return res.status(404).json({ error: 'The document to version was not found.' });
      if (previous[0].archived_at) return res.status(409).json({ error: 'Restore this document before adding a new version.' });
      groupId = versionOf;
      versionNumber = Math.max(...previous.map((row) => Number(row.version_number))) + 1;
      inherited = previous[0];
    }

    const title = String(req.body.title || inherited.title || '').trim().slice(0, 160);
    const category = String(req.body.category || inherited.category || '').trim();
    const description = String(req.body.description ?? inherited.description ?? '').trim().slice(0, 2000);
    const relatedUnitNumber = String(req.body.relatedUnitNumber ?? inherited.related_unit_number ?? '').trim().slice(0, 40);
    const relatedTenantName = String(req.body.relatedTenantName ?? inherited.related_tenant_name ?? '').trim().slice(0, 160);
    const tags = normalizeArchiveTags(req.body.tags || inherited.tags || []);
    if (!title) return res.status(400).json({ error: 'Enter a document title.' });
    if (!DOCUMENT_ARCHIVE_CATEGORIES.includes(category)) return res.status(400).json({ error: 'Choose a valid document category.' });

    storagePath = `${propertyId}/${groupId}/v${versionNumber}-${crypto.randomUUID()}.${detected.extension}`;
    const { error: uploadError } = await supabaseServiceRole.storage.from(DOCUMENT_ARCHIVE_BUCKET).upload(storagePath, req.file.buffer, {
      contentType: detected.mimeType,
      upsert: false,
    });
    if (uploadError) throw uploadError;

    const row = {
      property_id: propertyId,
      document_group_id: groupId,
      version_number: versionNumber,
      title,
      category,
      description,
      tags,
      related_unit_number: relatedUnitNumber || null,
      related_tenant_name: relatedTenantName || null,
      original_name: originalName,
      storage_path: storagePath,
      mime_type: detected.mimeType,
      file_size: req.file.size,
      uploaded_by: req.auth.sub,
    };
    const { data: saved, error: insertError } = await supabaseServiceRole
      .from('property_documents').insert([row])
      .select('id, document_group_id, version_number, title, category, description, tags, related_unit_number, related_tenant_name, original_name, mime_type, file_size, archived_at, created_at')
      .single();
    if (insertError) throw insertError;

    try {
      await recordActivity(propertyId, groupId, req, versionNumber === 1 ? 'uploaded' : 'new_version', {
        documentId: saved.id, version: versionNumber, fileName: originalName,
      });
    } catch (activityError) {
      await supabaseServiceRole.from('property_documents').delete().eq('id', saved.id);
      throw activityError;
    }
    storagePath = '';
    const versions = await getGroupRows(propertyId, groupId);
    return res.status(201).json({ document: serializeDocument(saved, versions) });
  } catch (error) {
    if (storagePath) {
      const { error: cleanupError } = await supabaseServiceRole.storage.from(DOCUMENT_ARCHIVE_BUCKET).remove([storagePath]);
      if (cleanupError) console.warn('Document archive upload cleanup failed:', cleanupError.message || cleanupError);
    }
    console.error('Document archive upload failed:', error?.message || error);
    return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Unable to save this document.' });
  }
});

documentArchiveRouter.get('/:groupId/versions', async (req, res) => {
  try {
    if (!requireStorage(res)) return;
    const propertyId = await getPropertyId();
    if (!propertyId) return res.status(503).json({ error: 'Riiroow Apartments property record was not found.' });
    const rows = await getGroupRows(propertyId, req.params.groupId);
    if (!rows.length) return res.status(404).json({ error: 'Document not found.' });
    await recordActivity(propertyId, req.params.groupId, req, 'viewed_versions');
    return res.json({ versions: rows.map((row) => ({
      id: row.id, version: Number(row.version_number), originalName: row.original_name,
      fileSize: Number(row.file_size), uploadedAt: row.created_at, mimeType: row.mime_type,
    })) });
  } catch (error) {
    console.error('Document version history failed:', error?.message || error);
    return res.status(500).json({ error: 'Unable to load document version history.' });
  }
});

documentArchiveRouter.get('/:groupId/activity', async (req, res) => {
  try {
    if (!requireStorage(res)) return;
    const propertyId = await getPropertyId();
    if (!propertyId) return res.status(503).json({ error: 'Riiroow Apartments property record was not found.' });
    const rows = await getGroupRows(propertyId, req.params.groupId);
    if (!rows.length) return res.status(404).json({ error: 'Document not found.' });
    const { data, error } = await supabaseServiceRole.from('property_document_activity')
      .select('id, actor_id, actor_role, action, details, created_at')
      .eq('property_id', propertyId)
      .eq('document_group_id', req.params.groupId)
      .order('created_at', { ascending: false }).limit(100);
    if (error) throw error;
    const actorIds = [...new Set((data || []).map((item) => item.actor_id).filter(Boolean))];
    const { data: actors, error: actorsError } = actorIds.length
      ? await supabaseServiceRole.from('users').select('id, name').in('id', actorIds)
      : { data: [], error: null };
    if (actorsError) throw actorsError;
    const actorNames = new Map((actors || []).map((actor) => [actor.id, actor.name]));
    return res.json({ activity: (data || []).map((item) => ({
      ...item, actor_name: actorNames.get(item.actor_id) || item.actor_role,
    })) });
  } catch (error) {
    console.error('Document activity history failed:', error?.message || error);
    return res.status(500).json({ error: 'Unable to load document activity history.' });
  }
});

documentArchiveRouter.get('/:groupId/download', async (req, res) => {
  try {
    if (!requireStorage(res)) return;
    const propertyId = await getPropertyId();
    if (!propertyId) return res.status(503).json({ error: 'Riiroow Apartments property record was not found.' });
    const rows = await getGroupRows(propertyId, req.params.groupId);
    if (!rows.length) return res.status(404).json({ error: 'Document not found.' });
    const requestedVersion = Number(req.query.version || rows[0].version_number);
    const document = rows.find((row) => Number(row.version_number) === requestedVersion);
    if (!document) return res.status(404).json({ error: 'Document version not found.' });
    const { data: blob, error: downloadError } = await supabaseServiceRole.storage.from(DOCUMENT_ARCHIVE_BUCKET).download(document.storage_path);
    if (downloadError) throw downloadError;
    const bytes = Buffer.from(await blob.arrayBuffer());
    const safeName = document.original_name.replace(/[\r\n"]/g, '_').slice(0, 200);
    await recordActivity(propertyId, req.params.groupId, req, 'downloaded', {
      documentId: document.id, version: requestedVersion, fileName: safeName,
    }).catch((activityError) => console.warn('Document download activity could not be recorded:', activityError.message || activityError));
    res.set({
      'Cache-Control': 'private, no-store, max-age=0',
      'X-Content-Type-Options': 'nosniff',
      'Content-Type': document.mime_type,
      'Content-Disposition': `attachment; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(safeName)}`,
      'Content-Length': String(bytes.length),
    });
    return res.status(200).send(bytes);
  } catch (error) {
    console.error('Document download failed:', error?.message || error);
    return res.status(500).json({ error: 'Unable to download this document.' });
  }
});

const updateArchiveState = (archived) => async (req, res) => {
  try {
    if (!requireStorage(res)) return;
    const propertyId = await getPropertyId();
    if (!propertyId) return res.status(503).json({ error: 'Riiroow Apartments property record was not found.' });
    const rows = await getGroupRows(propertyId, req.params.groupId);
    if (!rows.length) return res.status(404).json({ error: 'Document not found.' });
    const archivedAt = archived ? new Date().toISOString() : null;
    const { error } = await supabaseServiceRole.from('property_documents')
      .update({ archived_at: archivedAt })
      .eq('property_id', propertyId)
      .eq('document_group_id', req.params.groupId);
    if (error) throw error;
    await recordActivity(propertyId, req.params.groupId, req, archived ? 'archived' : 'restored');
    return res.json({ success: true, archived });
  } catch (error) {
    console.error('Document archive state change failed:', error?.message || error);
    return res.status(500).json({ error: 'Unable to update this document.' });
  }
};

documentArchiveRouter.post('/:groupId/archive', updateArchiveState(true));
documentArchiveRouter.post('/:groupId/restore', updateArchiveState(false));

// Permanent deletion is deliberately restricted to Admin. It removes every version
// from the archive bucket and metadata table, while retaining a deletion audit event.
documentArchiveRouter.delete('/:groupId', requireRoles('Admin'), async (req, res) => {
  try {
    if (!requireStorage(res)) return;
    const propertyId = await getPropertyId();
    if (!propertyId) return res.status(503).json({ error: 'Riiroow Apartments property record was not found.' });
    const rows = await getGroupRows(propertyId, req.params.groupId);
    if (!rows.length) return res.status(404).json({ error: 'Document not found.' });

    const storagePaths = rows.map((row) => row.storage_path).filter(Boolean);
    const { error: storageError } = await supabaseServiceRole.storage
      .from(DOCUMENT_ARCHIVE_BUCKET).remove(storagePaths);
    if (storageError) throw storageError;

    const { data: deletedRows, error: deleteError } = await supabaseServiceRole
      .from('property_documents')
      .delete()
      .eq('property_id', propertyId)
      .eq('document_group_id', req.params.groupId)
      .select('id');
    if (deleteError) throw deleteError;
    if ((deletedRows || []).length !== rows.length) {
      throw new Error('The document version records could not all be deleted.');
    }

    await recordActivity(propertyId, req.params.groupId, req, 'deleted', {
      title: rows[0].title,
      versionCount: rows.length,
      deletedVersions: rows.map((row) => ({
        documentId: row.id,
        version: Number(row.version_number),
        fileName: row.original_name,
      })),
    });
    return res.json({ success: true, deletedVersions: rows.length });
  } catch (error) {
    console.error('Document archive permanent deletion failed:', error?.message || error);
    return res.status(500).json({ error: 'Unable to permanently delete this document.' });
  }
});
 + Number(item.paid_amount ?? item.amount ?? 0).toLocaleString('en-US') + ' · Method: ' + (item.method || '—') + ' · Due: ' + (item.due_date || '—'),
      reference: item.id,
    });
    for (const item of maintenanceResult.data || []) addRecord(item.tenant_id, {
      id: item.id, type: 'Maintenance', title: item.title || 'Maintenance request',
      date: item.request_date || item.created_at, status: item.status,
      details: (item.priority || 'Normal') + ' priority · ' + String(item.description || '').slice(0, 180),
      reference: item.id,
    });
    for (const item of inspectionsResult.data || []) addRecord(item.tenant_id, {
      id: item.id, type: 'Inspection', title: (item.inspection_type || 'Property') + ' inspection · Unit ' + (item.unit_number ?? '—'),
      date: item.inspection_date || item.created_at, status: item.status,
      details: String(item.summary || '').slice(0, 180), reference: item.id,
    });
    for (const item of handoversResult.data || []) addRecord(item.tenant_id, {
      id: item.id, type: 'Handover', title: (item.handover_type || 'Property') + ' handover',
      date: item.handover_date || item.created_at, status: item.status,
      details: String(item.notes || '').slice(0, 180), reference: item.id,
    });

    const matchedTenants = tenants.map((tenant) => ({
      id: tenant.id, name: tenant.name, unitNumber: tenant.unit_number,
      status: tenant.status, phone: tenant.phone || '',
      records: (recordsByTenant.get(tenant.id) || []).sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))),
    }));
    const expenses = (expensesResult.data || []).map((item) => ({
      id: item.id, type: 'Expense', title: item.description || 'Property expense',
      date: item.paid_on || item.expense_on || item.created_at, status: item.status,
      details: (item.currency || 'USD') + ' ' + Number(item.amount || 0).toLocaleString('en-US') + ' · ' + (item.transaction_reference || 'No reference') + ' · Receipt ' + (item.receipt_storage_path ? 'attached' : 'not attached'),
      receiptAvailable: Boolean(item.receipt_storage_path),
    }));
    return res.json({ tenants: matchedTenants, expenses });
  } catch (error) {
    console.error('Document archive linked-record search failed:', error?.message || error);
    return res.status(500).json({ error: 'Unable to search existing property records.' });
  }
});

documentArchiveRouter.get('/linked-leases', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    if (!requireStorage(res)) return;
    const propertyId = await getPropertyId();
    if (!propertyId) return res.status(503).json({ error: 'Riiroow Apartments property record was not found.' });
    const { data: leases, error: leasesError } = await supabaseServiceRole
      .from('leases').select('id, unit_number, tenant_id').eq('property_id', propertyId);
    if (leasesError) throw leasesError;
    const leaseRows = leases || [];
    if (!leaseRows.length) return res.json({ documents: [] });
    const leaseIds = leaseRows.map((lease) => lease.id);
    const tenantIds = [...new Set(leaseRows.map((lease) => lease.tenant_id).filter(Boolean))];
    const [{ data: docs, error: docsError }, { data: tenants, error: tenantsError }] = await Promise.all([
      supabaseServiceRole.from('lease_documents')
        .select('id, lease_id, original_name, mime_type, file_size, created_at')
        .in('lease_id', leaseIds).order('created_at', { ascending: false }).limit(1000),
      tenantIds.length
        ? supabaseServiceRole.from('tenants').select('id, name').in('id', tenantIds)
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (docsError) throw docsError;
    if (tenantsError) throw tenantsError;
    const leaseById = new Map(leaseRows.map((lease) => [lease.id, lease]));
    const tenantById = new Map((tenants || []).map((tenant) => [tenant.id, tenant.name]));
    return res.json({ documents: (docs || []).map((document) => {
      const lease = leaseById.get(document.lease_id);
      return {
        id: document.id,
        leaseId: document.lease_id,
        title: document.original_name,
        category: 'Lease document',
        mimeType: document.mime_type,
        fileSize: Number(document.file_size),
        unitNumber: lease?.unit_number ?? '',
        tenantName: tenantById.get(lease?.tenant_id) || '',
        uploadedAt: document.created_at,
      };
    }) });
  } catch (error) {
    console.error('Linked lease documents list failed:', error?.message || error);
    return res.status(500).json({ error: 'Unable to load existing lease documents.' });
  }
});

documentArchiveRouter.post('/', parseMultipart, async (req, res) => {
  let storagePath = '';
  try {
    if (!requireStorage(res)) return;
    if (!req.file) return res.status(400).json({ error: 'Choose a PDF, JPG, or PNG document.' });
    const propertyId = await getPropertyId();
    if (!propertyId) return res.status(503).json({ error: 'Riiroow Apartments property record was not found.' });

    const detected = detectArchiveFileFormat(req.file.buffer);
    const claimedMime = String(req.file.mimetype || '').split(';')[0].trim().toLowerCase();
    const originalName = cleanArchiveFileName(req.file.originalname);
    if (!detected || detected.mimeType !== claimedMime || !archiveFileExtensionMatches(detected.mimeType, originalName)) {
      return res.status(400).json({ error: 'The file content, MIME type, and filename extension must match a valid PDF, JPG, or PNG.' });
    }

    const versionOf = String(req.body.versionOf || '').trim();
    let groupId = crypto.randomUUID();
    let versionNumber = 1;
    let inherited = {};
    if (versionOf) {
      const previous = await getGroupRows(propertyId, versionOf);
      if (!previous.length) return res.status(404).json({ error: 'The document to version was not found.' });
      if (previous[0].archived_at) return res.status(409).json({ error: 'Restore this document before adding a new version.' });
      groupId = versionOf;
      versionNumber = Math.max(...previous.map((row) => Number(row.version_number))) + 1;
      inherited = previous[0];
    }

    const title = String(req.body.title || inherited.title || '').trim().slice(0, 160);
    const category = String(req.body.category || inherited.category || '').trim();
    const description = String(req.body.description ?? inherited.description ?? '').trim().slice(0, 2000);
    const relatedUnitNumber = String(req.body.relatedUnitNumber ?? inherited.related_unit_number ?? '').trim().slice(0, 40);
    const relatedTenantName = String(req.body.relatedTenantName ?? inherited.related_tenant_name ?? '').trim().slice(0, 160);
    const tags = normalizeArchiveTags(req.body.tags || inherited.tags || []);
    if (!title) return res.status(400).json({ error: 'Enter a document title.' });
    if (!DOCUMENT_ARCHIVE_CATEGORIES.includes(category)) return res.status(400).json({ error: 'Choose a valid document category.' });

    storagePath = `${propertyId}/${groupId}/v${versionNumber}-${crypto.randomUUID()}.${detected.extension}`;
    const { error: uploadError } = await supabaseServiceRole.storage.from(DOCUMENT_ARCHIVE_BUCKET).upload(storagePath, req.file.buffer, {
      contentType: detected.mimeType,
      upsert: false,
    });
    if (uploadError) throw uploadError;

    const row = {
      property_id: propertyId,
      document_group_id: groupId,
      version_number: versionNumber,
      title,
      category,
      description,
      tags,
      related_unit_number: relatedUnitNumber || null,
      related_tenant_name: relatedTenantName || null,
      original_name: originalName,
      storage_path: storagePath,
      mime_type: detected.mimeType,
      file_size: req.file.size,
      uploaded_by: req.auth.sub,
    };
    const { data: saved, error: insertError } = await supabaseServiceRole
      .from('property_documents').insert([row])
      .select('id, document_group_id, version_number, title, category, description, tags, related_unit_number, related_tenant_name, original_name, mime_type, file_size, archived_at, created_at')
      .single();
    if (insertError) throw insertError;

    try {
      await recordActivity(propertyId, groupId, req, versionNumber === 1 ? 'uploaded' : 'new_version', {
        documentId: saved.id, version: versionNumber, fileName: originalName,
      });
    } catch (activityError) {
      await supabaseServiceRole.from('property_documents').delete().eq('id', saved.id);
      throw activityError;
    }
    storagePath = '';
    const versions = await getGroupRows(propertyId, groupId);
    return res.status(201).json({ document: serializeDocument(saved, versions) });
  } catch (error) {
    if (storagePath) {
      const { error: cleanupError } = await supabaseServiceRole.storage.from(DOCUMENT_ARCHIVE_BUCKET).remove([storagePath]);
      if (cleanupError) console.warn('Document archive upload cleanup failed:', cleanupError.message || cleanupError);
    }
    console.error('Document archive upload failed:', error?.message || error);
    return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Unable to save this document.' });
  }
});

documentArchiveRouter.get('/:groupId/versions', async (req, res) => {
  try {
    if (!requireStorage(res)) return;
    const propertyId = await getPropertyId();
    if (!propertyId) return res.status(503).json({ error: 'Riiroow Apartments property record was not found.' });
    const rows = await getGroupRows(propertyId, req.params.groupId);
    if (!rows.length) return res.status(404).json({ error: 'Document not found.' });
    await recordActivity(propertyId, req.params.groupId, req, 'viewed_versions');
    return res.json({ versions: rows.map((row) => ({
      id: row.id, version: Number(row.version_number), originalName: row.original_name,
      fileSize: Number(row.file_size), uploadedAt: row.created_at, mimeType: row.mime_type,
    })) });
  } catch (error) {
    console.error('Document version history failed:', error?.message || error);
    return res.status(500).json({ error: 'Unable to load document version history.' });
  }
});

documentArchiveRouter.get('/:groupId/activity', async (req, res) => {
  try {
    if (!requireStorage(res)) return;
    const propertyId = await getPropertyId();
    if (!propertyId) return res.status(503).json({ error: 'Riiroow Apartments property record was not found.' });
    const rows = await getGroupRows(propertyId, req.params.groupId);
    if (!rows.length) return res.status(404).json({ error: 'Document not found.' });
    const { data, error } = await supabaseServiceRole.from('property_document_activity')
      .select('id, actor_id, actor_role, action, details, created_at')
      .eq('property_id', propertyId)
      .eq('document_group_id', req.params.groupId)
      .order('created_at', { ascending: false }).limit(100);
    if (error) throw error;
    const actorIds = [...new Set((data || []).map((item) => item.actor_id).filter(Boolean))];
    const { data: actors, error: actorsError } = actorIds.length
      ? await supabaseServiceRole.from('users').select('id, name').in('id', actorIds)
      : { data: [], error: null };
    if (actorsError) throw actorsError;
    const actorNames = new Map((actors || []).map((actor) => [actor.id, actor.name]));
    return res.json({ activity: (data || []).map((item) => ({
      ...item, actor_name: actorNames.get(item.actor_id) || item.actor_role,
    })) });
  } catch (error) {
    console.error('Document activity history failed:', error?.message || error);
    return res.status(500).json({ error: 'Unable to load document activity history.' });
  }
});

documentArchiveRouter.get('/:groupId/download', async (req, res) => {
  try {
    if (!requireStorage(res)) return;
    const propertyId = await getPropertyId();
    if (!propertyId) return res.status(503).json({ error: 'Riiroow Apartments property record was not found.' });
    const rows = await getGroupRows(propertyId, req.params.groupId);
    if (!rows.length) return res.status(404).json({ error: 'Document not found.' });
    const requestedVersion = Number(req.query.version || rows[0].version_number);
    const document = rows.find((row) => Number(row.version_number) === requestedVersion);
    if (!document) return res.status(404).json({ error: 'Document version not found.' });
    const { data: blob, error: downloadError } = await supabaseServiceRole.storage.from(DOCUMENT_ARCHIVE_BUCKET).download(document.storage_path);
    if (downloadError) throw downloadError;
    const bytes = Buffer.from(await blob.arrayBuffer());
    const safeName = document.original_name.replace(/[\r\n"]/g, '_').slice(0, 200);
    await recordActivity(propertyId, req.params.groupId, req, 'downloaded', {
      documentId: document.id, version: requestedVersion, fileName: safeName,
    }).catch((activityError) => console.warn('Document download activity could not be recorded:', activityError.message || activityError));
    res.set({
      'Cache-Control': 'private, no-store, max-age=0',
      'X-Content-Type-Options': 'nosniff',
      'Content-Type': document.mime_type,
      'Content-Disposition': `attachment; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(safeName)}`,
      'Content-Length': String(bytes.length),
    });
    return res.status(200).send(bytes);
  } catch (error) {
    console.error('Document download failed:', error?.message || error);
    return res.status(500).json({ error: 'Unable to download this document.' });
  }
});

const updateArchiveState = (archived) => async (req, res) => {
  try {
    if (!requireStorage(res)) return;
    const propertyId = await getPropertyId();
    if (!propertyId) return res.status(503).json({ error: 'Riiroow Apartments property record was not found.' });
    const rows = await getGroupRows(propertyId, req.params.groupId);
    if (!rows.length) return res.status(404).json({ error: 'Document not found.' });
    const archivedAt = archived ? new Date().toISOString() : null;
    const { error } = await supabaseServiceRole.from('property_documents')
      .update({ archived_at: archivedAt })
      .eq('property_id', propertyId)
      .eq('document_group_id', req.params.groupId);
    if (error) throw error;
    await recordActivity(propertyId, req.params.groupId, req, archived ? 'archived' : 'restored');
    return res.json({ success: true, archived });
  } catch (error) {
    console.error('Document archive state change failed:', error?.message || error);
    return res.status(500).json({ error: 'Unable to update this document.' });
  }
};

documentArchiveRouter.post('/:groupId/archive', updateArchiveState(true));
documentArchiveRouter.post('/:groupId/restore', updateArchiveState(false));

// Permanent deletion is deliberately restricted to Admin. It removes every version
// from the archive bucket and metadata table, while retaining a deletion audit event.
documentArchiveRouter.delete('/:groupId', requireRoles('Admin'), async (req, res) => {
  try {
    if (!requireStorage(res)) return;
    const propertyId = await getPropertyId();
    if (!propertyId) return res.status(503).json({ error: 'Riiroow Apartments property record was not found.' });
    const rows = await getGroupRows(propertyId, req.params.groupId);
    if (!rows.length) return res.status(404).json({ error: 'Document not found.' });

    const storagePaths = rows.map((row) => row.storage_path).filter(Boolean);
    const { error: storageError } = await supabaseServiceRole.storage
      .from(DOCUMENT_ARCHIVE_BUCKET).remove(storagePaths);
    if (storageError) throw storageError;

    const { data: deletedRows, error: deleteError } = await supabaseServiceRole
      .from('property_documents')
      .delete()
      .eq('property_id', propertyId)
      .eq('document_group_id', req.params.groupId)
      .select('id');
    if (deleteError) throw deleteError;
    if ((deletedRows || []).length !== rows.length) {
      throw new Error('The document version records could not all be deleted.');
    }

    await recordActivity(propertyId, req.params.groupId, req, 'deleted', {
      title: rows[0].title,
      versionCount: rows.length,
      deletedVersions: rows.map((row) => ({
        documentId: row.id,
        version: Number(row.version_number),
        fileName: row.original_name,
      })),
    });
    return res.json({ success: true, deletedVersions: rows.length });
  } catch (error) {
    console.error('Document archive permanent deletion failed:', error?.message || error);
    return res.status(500).json({ error: 'Unable to permanently delete this document.' });
  }
});
