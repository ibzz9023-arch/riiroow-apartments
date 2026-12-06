import express from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import { supabaseServiceRole as db } from './supabaseClient.js';
import { hashLeaseDocumentToken, LEASE_DOCUMENT_TOKEN_PATTERN } from './leaseDocumentTokens.js';
import { requireRoles } from './authSession.js';

export const formerTenantPortalRouter = express.Router();
const bucket = 'former-tenant-evidence';
const allowedTypes = new Set(['application/pdf','image/jpeg','image/png','image/webp']);
const requestTypes = new Set(['Security Deposit Inquiry','Payment or Balance Dispute','Missing Document Request','Move-out Handover Dispute','Historical Record Correction','Other']);
const upload = multer({
 storage: multer.memoryStorage(),
 limits: { files: 5, fileSize: 10 * 1024 * 1024, fields: 3, fieldSize: 16 * 1024 },
 fileFilter: (_req,file,cb) => allowedTypes.has(String(file.mimetype).split(';')[0].trim().toLowerCase()) ? cb(null,true) : cb(Object.assign(new Error('Only PDF, JPG, PNG and WEBP attachments are allowed.'),{statusCode:400})),
}).array('attachments',5);
const parseFiles = (req,res,next) => upload(req,res,(err) => {
 if (!err) return next();
 if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({error:'Each attachment must be 10 MB or smaller.'});
 return res.status(err.statusCode || 400).json({error:err.message || 'Invalid attachments.'});
});
const resolveAccess = async (token) => {
 if (!db || !LEASE_DOCUMENT_TOKEN_PATTERN.test(String(token || ''))) return null;
 const {data:access,error:aErr}=await db.from('lease_document_access').select('lease_id').eq('token_hash',hashLeaseDocumentToken(token)).is('revoked_at',null).maybeSingle();
 if(aErr) throw aErr; if(!access) return null;
 const {data:lease,error:lErr}=await db.from('leases').select('id,tenant_id,unit_id,property_id,unit_number,start_date,end_date,status,monthly_rent,security_deposit').eq('id',access.lease_id).maybeSingle();
 if(lErr) throw lErr; if(!lease) return null;
 const {data:tenant,error:tErr}=await db.from('tenants').select('id,name').eq('id',lease.tenant_id).maybeSingle();
 if(tErr) throw tErr;
 return {lease,tenant};
};
const safeName=(name)=>Array.from(String(name||'attachment')).map(ch=>{const n=ch.charCodeAt(0);return ch==='/'||n===92||n<32||n===127?'_':ch;}).join('').replace(/[^a-zA-Z0-9._() -]/g,'_').slice(0,160)||'attachment';
const signEvidence=async(files=[])=>Promise.all(files.map(async f=>{
 const {data,error}=await db.storage.from(bucket).createSignedUrl(f.storage_path,600); if(error) throw error;
 return {id:f.id,originalName:f.original_name,url:data.signedUrl};
}));

formerTenantPortalRouter.get('/access/:token',async(req,res)=>{
 res.set({'Cache-Control':'no-store, max-age=0','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow'});
 try {
  const a=await resolveAccess(req.params.token); if(!a) return res.status(404).json({error:'This lease link is invalid, expired, or revoked.'});
  const leaseId=a.lease.id;
  const [docs,payments,receipts]=await Promise.all([
   db.from('lease_documents').select('id,original_name,mime_type,file_size,document_type,created_at').eq('lease_id',leaseId).order('created_at',{ascending:false}),
   db.from('payments').select('amount,paid_amount,due_date,paid_date,status,verification_status,method').eq('lease_id',leaseId).order('due_date',{ascending:false}),
   db.from('rent_receipts').select('amount,received_on,payment_method,transaction_reference,status').eq('lease_id',leaseId).is('voided_at',null).order('received_on',{ascending:false}),
  ]);
  if(docs.error) throw docs.error; if(payments.error) throw payments.error; if(receipts.error) throw receipts.error;
  const token=req.params.token;
  return res.json({
   tenantName:a.tenant?.name||'Former tenant',unitNumber:a.lease.unit_number,
   lease:{id:leaseId,startDate:a.lease.start_date,endDate:a.lease.end_date,status:a.lease.status,monthlyRent:a.lease.monthly_rent,securityDeposit:a.lease.security_deposit},
   documents:(docs.data||[]).map(d=>({id:d.id,originalName:d.original_name,mimeType:d.mime_type,fileSize:Number(d.file_size||0),documentType:d.document_type||'manual',createdAt:d.created_at,previewUrl:`/api/public/lease-documents/${encodeURIComponent(token)}/${encodeURIComponent(d.id)}/file`,downloadUrl:`/api/public/lease-documents/${encodeURIComponent(token)}/${encodeURIComponent(d.id)}/download`})),
   paymentHistory:payments.data||[],receipts:receipts.data||[],
  });
 } catch(e){ console.error('Former tenant portal load failed:',e?.message||e); return res.status(500).json({error:'Unable to load the previous tenancy records.'});}
});

formerTenantPortalRouter.post('/requests/:token',parseFiles,async(req,res)=>{
 const paths=[]; let requestId=null;
 try{
  const a=await resolveAccess(req.params.token); if(!a) return res.status(404).json({error:'This lease link is invalid, expired, or revoked.'});
  const type=String(req.body?.requestType||'').trim(),subject=String(req.body?.subject||'').trim(),message=String(req.body?.message||'').trim();
  if(!requestTypes.has(type)) return res.status(400).json({error:'Choose a valid request category.'});
  if(subject.length<3||subject.length>200) return res.status(400).json({error:'Subject must be between 3 and 200 characters.'});
  if(message.length<3||message.length>5000) return res.status(400).json({error:'Message must be between 3 and 5,000 characters.'});
  const {data:row,error}=await db.from('former_tenant_requests').insert([{property_id:a.lease.property_id,lease_id:a.lease.id,tenant_id:a.lease.tenant_id,unit_id:a.lease.unit_id,request_type:type,subject,message}]).select('id').single();
  if(error) throw error; requestId=row.id;
  const evidence=[];
  for(const file of req.files||[]){
   const mime=String(file.mimetype).split(';')[0].trim().toLowerCase();
   const ext=mime==='application/pdf'?'pdf':mime==='image/jpeg'?'jpg':mime==='image/png'?'png':'webp';
   const storagePath=`${requestId}/${crypto.randomUUID()}.${ext}`;
   const {error:upErr}=await db.storage.from(bucket).upload(storagePath,file.buffer,{contentType:mime,upsert:false}); if(upErr) throw upErr;
   paths.push(storagePath); evidence.push({request_id:requestId,storage_path:storagePath,original_name:safeName(file.originalname),mime_type:mime,file_size:file.size});
  }
  if(evidence.length){const {error:eErr}=await db.from('former_tenant_request_evidence').insert(evidence);if(eErr)throw eErr;}
  return res.status(201).json({success:true,requestId,status:'Pending'});
 }catch(e){
  if(paths.length) await db.storage.from(bucket).remove(paths).catch(()=>{});
  if(requestId) await db.from('former_tenant_requests').delete().eq('id',requestId).catch(()=>{});
  console.error('Former tenant request submit failed:',e?.message||e);return res.status(500).json({error:'Unable to submit your request. Please try again.'});
 }
});

formerTenantPortalRouter.get('/requests/:token',async(req,res)=>{
 res.set('Cache-Control','no-store, max-age=0');
 try{
  const a=await resolveAccess(req.params.token);if(!a)return res.status(404).json({error:'This lease link is invalid, expired, or revoked.'});
  const {data,error}=await db.from('former_tenant_requests').select('id,request_type,subject,message,status,manager_response,created_at,reviewed_at,former_tenant_request_evidence(*)').eq('lease_id',a.lease.id).order('created_at',{ascending:false});
  if(error)throw error;
  return res.json(await Promise.all((data||[]).map(async r=>({...r,evidence:await signEvidence(r.former_tenant_request_evidence||[])}))));
 }catch(e){console.error('Former tenant request history failed:',e?.message||e);return res.status(500).json({error:'Unable to load your previous requests.'});}
});

formerTenantPortalRouter.get('/manager/requests',requireRoles('Admin','Manager'),async(_req,res)=>{
 try{
  const {data,error}=await db.from('former_tenant_requests').select('*,tenants(name,email),leases(unit_number,start_date,end_date,status),former_tenant_request_evidence(*)').order('created_at',{ascending:false});
  if(error)throw error;
  return res.json(await Promise.all((data||[]).map(async r=>({...r,evidence:await signEvidence(r.former_tenant_request_evidence||[])}))));
 }catch(e){console.error('Former tenant manager list failed:',e?.message||e);return res.status(500).json({error:'Unable to load former-tenant requests.'});}
});

formerTenantPortalRouter.patch('/manager/requests/:id',requireRoles('Admin','Manager'),async(req,res)=>{
 try{
  const status=String(req.body?.status||'').trim();
  if(!['Under Review','Awaiting Information','Resolved','Rejected'].includes(status))return res.status(400).json({error:'Choose a valid review status.'});
  const {data,error}=await db.from('former_tenant_requests').update({status,manager_response:String(req.body?.managerResponse||'').trim().slice(0,5000),reviewed_by:req.auth.sub,reviewed_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq('id',req.params.id).select('id,status,manager_response,reviewed_at').maybeSingle();
  if(error)throw error;if(!data)return res.status(404).json({error:'Former-tenant request not found.'});return res.json(data);
 }catch(e){console.error('Former tenant review failed:',e?.message||e);return res.status(500).json({error:'Unable to update this request.'});}
});
