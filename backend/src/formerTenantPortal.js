import express from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import { supabaseServiceRole as supabase } from './supabaseClient.js';
import { hashLeaseDocumentToken, LEASE_DOCUMENT_TOKEN_PATTERN } from './leaseDocumentTokens.js';
import { requireRoles } from './authSession.js';

export const formerTenantPortalRouter = express.Router();
const BUCKET = 'former-tenant-evidence';
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);
const REQUEST_TYPES = new Set([
  'Security Deposit Inquiry',
  'Payment or Balance Dispute',
  'Missing Document Request',
  'Move-out Handover Dispute',
  'Historical Record Correction',
  'Other',
]);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 5, fileSize: MAX_FILE_SIZE, fields: 3, fieldSize: 16 * 1024 },
  fileFilter: (_req, file, callback) => {
    const mime = String(file.mimetype || '').split(';')[0].trim().toLowerCase();
    if (!ALLOWED_TYPES.has(mime)) return callback(Object.assign(new Error('Only PDF, JPG, PNG, and WEBP attachments are allowed.'), { statusCode: 400 }));
    callback(null, true);
  },
}).array('attachments', 5);

const parseAttachments = (req, res, next) => upload(req, res, (error) => {
  if (!error) return next();
  if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'Each attachment must be 10 MB or smaller.' });
  if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_COUNT') return res.status(400).json({ error: 'Attach no more than five files.' });
  return res.status(error.statusCode || 400).json({ error: error.message || 'Invalid attachments.' });
});

const resolveLeaseAccess = async (token) => {
  if (!supabase || !LEASE_DOCUMENT_TOKEN_PATTERN.test(String(token || ''))) return null;
  const tokenHash = hashLeaseDocumentToken(token);
  const { data: access, error: accessError } = await supabase
    .from('lease_document_access')
    .select('lease_id')
    .eq('token_hash', tokenHash)
    .is('revoked_at', null)
    .maybeSingle();
  if (accessError) throw accessError;
  if (!access) return null;
  const { data: lease, error: leaseError } = await supabase
    .from('leases')
    .select('id,tenant_id,unit_id,property_id,unit_number,start_date,end_date,status,monthly_rent,security_deposit')
    .eq('id', access.lease_id)
    .maybeSingle();
  if (leaseError) throw leaseError;
  if (!lease) return null;
  const { data: tenant, error: tenantError } = await supabase
    .from('tenants')
    .select('id,name')
    .eq('id', lease.tenant_id)
    .maybeSingle();
  if (tenantError) throw tenantError;
  return { lease, tenant };
};

const safeFileName = (name) => String(name || 'attachment')
  .replace(/[\\/\\x00-\\x1f\\x7f]/g, '_')
  .replace(/[^a-zA-Z0-9._() -]/g, '_')
  .slice(0, 160) || 'attachment';

formerTenantPortalRouter.get('/access/:token', async (req, res) => {
  res.set({ 'Cache-Control': 'no-store, max-age=0', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex, nofollow' });
  try {
    const access = await resolveLeaseAccess(req.params.token);
    if (!access) return res.status(404).json({ error: 'This former-tenant link is invalid, expired, or revoked.' });
    const leaseId = access.lease.id;
    const [{ data: docs, error: docsError }, { data: payments, error: paymentsError }, { data: receipts, error: receiptsError }] = await Promise.all([
      supabase.from('lease_documents').select('id,original_name,mime_type,file_size,document_type,created_at').eq('lease_id', leaseId).order('created_at', { ascending: false }),
      supabase.from('payments').select('amount,paid_amount,due_date,paid_date,status,verification_status,method').eq('lease_id', leaseId).order('due_date', { ascending: false }),
      supabase.from('rent_receipts').select('amount,received_on,payment_method,transaction_reference,status').eq('lease_id', leaseId).is('voided_at', null).order('received_on', { ascending: false }),
    ]);
    if (docsError) throw docsError;
    if (paymentsError) throw paymentsError;
    if (receiptsError) throw receiptsError;
    const token = req.params.token;
    return res.json({
      tenantName: access.tenant?.name || 'Former tenant',
      unitNumber: access.lease.unit_number,
      lease: {
        id: leaseId,
        startDate: access.lease.start_date,
        endDate: access.lease.end_date,
        status: access.lease.status,
        monthlyRent: access.lease.monthly_rent,
        securityDeposit: access.lease.security_deposit,
      },
      documents: (docs || []).map((doc) => ({
        id: doc.id,
        originalName: doc.original_name,
        mimeType: doc.mime_type,
        fileSize: Number(doc.file_size || 0),
        documentType: doc.document_type || 'manual',
        createdAt: doc.created_at,
        previewUrl: `/api/public/lease-documents/${encodeURIComponent(token)}/${encodeURIComponent(doc.id)}/file`,
        downloadUrl: `/api/public/lease-documents/${encodeURIComponent(token)}/${encodeURIComponent(doc.id)}/download`,
      })),
      paymentHistory: payments || [],
      receipts: receipts || [],
    });
  } catch (error) {
    console.error('Former tenant access load failed:', error?.message || error);
    return res.status(500).json({ error: 'Unable to load the previous tenancy records.' });
  }
});

formerTenantPortalRouter.post('/requests/:token', parseAttachments, async (req, res) => {
  const uploadedPaths = [];
  let requestId = null;
  try {
    const access = await resolveLeaseAccess(req.params.token);
    if (!access) return res.status(404).json({ error: 'This former-tenant link is invalid, expired, or revoked.' });
    const requestType = String(req.body?.requestType || '').trim();
    const subject = String(req.body?.subject || '').trim();
    const message = String(req.body?.message || '').trim();
    if (!REQUEST_TYPES.has(requestType)) return res.status(400).json({ error: 'Choose a valid request category.' });
    if (subject.length < 3 || subject.length > 200) return res.status(400).json({ error: 'Subject must be between 3 and 200 characters.' });
    if (message.length < 3 || message.length > 5000) return res.status(400).json({ error: 'Message must be between 3 and 5,000 characters.' });
    const { data: created, error: createError } = await supabase
      .from('former_tenant_requests')
      .insert([{
        property_id: access.lease.property_id,
        lease_id: access.lease.id,
        tenant_id: access.lease.tenant_id,
        unit_id: access.lease.unit_id,
        request_type: requestType,
        subject,
        message,
      }])
      .select('id')
      .single();
    if (createError) throw createError;
    requestId = created.id;
    const evidenceRows = [];
    for (const file of req.files || []) {
      const mimeType = String(file.mimetype || '').split(';')[0].trim().toLowerCase();
      const extension = mimeType === 'application/pdf' ? 'pdf' : mimeType === 'image/jpeg' ? 'jpg' : mimeType === 'image/png' ? 'png' : 'webp';
      const storagePath = `${requestId}/${crypto.randomUUID()}.${extension}`;
      const { error: uploadError } = await supabase.storage.from(BUCKET).upload(storagePath, file.buffer, { contentType: mimeType, upsert: false });
      if (uploadError) throw uploadError;
      uploadedPaths.push(storagePath);
      evidenceRows.push({
        request_id: requestId,
        storage_path: storagePath,
        original_name: safeFileName(file.originalname),
        mime_type: mimeType,
        file_size: file.size,
      });
    }
    if (evidenceRows.length) {
      const { error: evidenceError } = await supabase.from('former_tenant_request_evidence').insert(evidenceRows);
      if (evidenceError) throw evidenceError;
    }
    return res.status(201).json({ success: true, requestId, status: 'Pending' });
  } catch (error) {
    if (uploadedPaths.length) await supabase.storage.from(BUCKET).remove(uploadedPaths).catch(() => {});
    if (requestId) await supabase.from('former_tenant_requests').delete().eq('id', requestId).catch(() => {});
    console.error('Former tenant request submission failed:', error?.message || error);
    return res.status(500).json({ error: 'Unable to submit your request. Please try again.' });
  }
});

formerTenantPortalRouter.get('/manager/requests', requireRoles('Admin', 'Manager'), async (_req, res) => {
  try {
    const { data, error } = await supabase
      .from('former_tenant_requests')
      .select('*, tenants(name,email), leases(unit_number,start_date,end_date,status), former_tenant_request_evidence(*)')
      .order('created_at', { ascending: false });
    if (error) throw error;
    const requests = await Promise.all((data || []).map(async (item) => {
      const evidence = await Promise.all((item.former_tenant_request_evidence || []).map(async (file) => {
        const { data: signed, error: signedError } = await supabase.storage.from(BUCKET).createSignedUrl(file.storage_path, 600);
        if (signedError) throw signedError;
        return { ...file, url: signed.signedUrl };
      }));
      return { ...item, evidence };
    }));
    return res.json(requests);
  } catch (error) {
    console.error('Former tenant manager list failed:', error?.message || error);
    return res.status(500).json({ error: 'Unable to load former-tenant requests.' });
  }
});

formerTenantPortalRouter.patch('/manager/requests/:id', requireRoles('Admin', 'Manager'), async (req, res) => {
  try {
    const status = String(req.body?.status || '').trim();
    const allowed = new Set(['Under Review', 'Awaiting Information', 'Resolved', 'Rejected']);
    if (!allowed.has(status)) return res.status(400).json({ error: 'Choose a valid review status.' });
    const managerResponse = String(req.body?.managerResponse || '').trim().slice(0, 5000);
    const { data, error } = await supabase
      .from('former_tenant_requests')
      .update({
        status,
        manager_response: managerResponse,
        reviewed_by: req.auth.sub,
        reviewed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', req.params.id)
      .select('id,status,manager_response,reviewed_at')
      .maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'Former-tenant request not found.' });
    return res.json(data);
  } catch (error) {
    console.error('Former tenant request review failed:', error?.message || error);
    return res.status(500).json({ error: 'Unable to update this request.' });
  }
});
