import express from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import PDFDocument from 'pdfkit';
import { drawRiiroowDocumentBranding } from './riiroowDocumentStamp.js';
import { readFile } from 'node:fs/promises';
import { supabaseServiceRole } from './supabaseClient.js';
import { requireRoles } from './authSession.js';

const router = express.Router();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BUCKET = 'property-inspection-evidence';
const MAX_EVIDENCE_FILES = 8;
const TYPES = new Set(['Routine', 'Move-in', 'Move-out', 'Maintenance follow-up', 'Emergency']);
const MODES = new Set(['Quick', 'Room-by-room']);
const STATUSES = new Set(['Good', 'Needs Attention', 'Damaged', 'Not Applicable']);
const SEVERITIES = new Set(['Low', 'Medium', 'High', 'Critical']);
const clean = (v, max=3000) => String(v ?? '').trim().slice(0,max);
const validDate = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v||'')) && !Number.isNaN(new Date(String(v)+'T00:00:00Z').getTime());
const fail = (message,statusCode=400)=>Object.assign(new Error(message),{statusCode});
const upload = multer({storage:multer.memoryStorage(),limits:{files:1,fileSize:10*1024*1024},fileFilter:(_r,f,cb)=>['image/jpeg','image/png','image/webp','application/pdf'].includes(String(f.mimetype).toLowerCase())?cb(null,true):cb(fail('Only JPG, PNG, WebP and PDF evidence is accepted.'))});
const parseUpload=(req,res,next)=>upload.single('file')(req,res,e=>{if(!e)return next();res.status(e.code==='LIMIT_FILE_SIZE'?413:400).json({error:e.code==='LIMIT_FILE_SIZE'?'Evidence files must not exceed 10 MB.':e.message||'Invalid evidence upload.'});});
const getPropertyId=async()=>{const {data,error}=await supabaseServiceRole.from('properties').select('id').eq('name','Riiroow Apartments').maybeSingle();if(error)throw error;return data?.id||null;};
const loadInspection=async id=>{const {data,error}=await supabaseServiceRole.from('property_inspections').select('*').eq('id',id).maybeSingle();if(error)throw error;return data;};
const signedEvidence=async rows=>Promise.all((rows||[]).map(async row=>{const {data,error}=await supabaseServiceRole.storage.from(BUCKET).createSignedUrl(row.storage_path,600);if(error)throw error;const {storage_path,...safe}=row;return {...safe,url:data.signedUrl};}));
router.use(requireRoles('Admin','Manager'));

router.get('/',async(req,res)=>{try{
 if(!supabaseServiceRole)return res.status(503).json({error:'Inspection storage is not configured.'});
 const propertyId=await getPropertyId();if(!propertyId)return res.status(503).json({error:'Riiroow Apartments property record was not found.'});
 const [i,u,t,l]=await Promise.all([
  supabaseServiceRole.from('property_inspections').select('*').eq('property_id',propertyId).order('inspection_date',{ascending:false}).order('created_at',{ascending:false}).limit(500),
  supabaseServiceRole.from('units').select('id,unit_number,floor').eq('property_id',propertyId).order('unit_number'),
  supabaseServiceRole.from('tenants').select('id,name,unit_number,status').eq('property_id',propertyId).order('name'),
  supabaseServiceRole.from('leases').select('id,tenant_id,unit_id,unit_number,start_date,end_date,status').eq('property_id',propertyId).order('start_date',{ascending:false})
 ]);
 for(const r of [i,u,t,l])if(r.error)throw r.error;
 const names=new Map((t.data||[]).map(x=>[x.id,x.name]));
 res.json({inspections:(i.data||[]).map(x=>({...x,tenant_name:names.get(x.tenant_id)||''})),units:u.data||[],tenants:t.data||[],leases:l.data||[]});
}catch(e){console.error('Inspection list failed:',e);res.status(e.statusCode||500).json({error:e.statusCode?e.message:'Unable to load property inspections.'});}});

router.post('/',async(req,res)=>{try{
 const propertyId=await getPropertyId();if(!propertyId)return res.status(503).json({error:'Riiroow Apartments property record was not found.'});
 const b=req.body||{},unitId=clean(b.unitId,64),type=clean(b.inspectionType,40),mode=clean(b.mode,30),date=clean(b.inspectionDate,10);
 if(!UUID.test(unitId)||!TYPES.has(type)||!MODES.has(mode)||!validDate(date))return res.status(400).json({error:'Choose a unit, inspection type, mode and valid date.'});
 const {data:unit,error:unitError}=await supabaseServiceRole.from('units').select('id,unit_number').eq('id',unitId).eq('property_id',propertyId).maybeSingle();
 if(unitError)throw unitError;if(!unit)return res.status(404).json({error:'Selected unit was not found.'});
 if(b.tenantId&&!UUID.test(String(b.tenantId)))return res.status(400).json({error:'Choose a valid tenant.'});
 if(b.leaseId&&!UUID.test(String(b.leaseId)))return res.status(400).json({error:'Choose a valid lease.'});
 const tenantId=b.tenantId||null;
 const leaseId=b.leaseId||null;
 if(tenantId){const {data,error}=await supabaseServiceRole.from('tenants').select('id').eq('id',tenantId).eq('property_id',propertyId).maybeSingle();if(error)throw error;if(!data)return res.status(400).json({error:'Selected tenant does not belong to this property.'});}
 if(leaseId){const {data,error}=await supabaseServiceRole.from('leases').select('id,unit_id,tenant_id').eq('id',leaseId).eq('property_id',propertyId).maybeSingle();if(error)throw error;if(!data||String(data.unit_id)!==unitId||(tenantId&&String(data.tenant_id)!==String(tenantId)))return res.status(400).json({error:'Selected lease must belong to the selected unit and tenant.'});}
 const payload={property_id:propertyId,unit_id:unitId,unit_number:unit.unit_number,tenant_id:tenantId,lease_id:leaseId,inspection_type:type,inspection_mode:mode,inspection_date:date,status:'Draft',summary:clean(b.summary,3000),manager_id:req.auth.sub,created_by:req.auth.sub,updated_by:req.auth.sub};
 const {data,error}=await supabaseServiceRole.from('property_inspections').insert(payload).select('*').single();if(error)throw error;
 res.status(201).json({inspection:data});
}catch(e){console.error('Create inspection failed:',e);res.status(e.statusCode||500).json({error:e.statusCode?e.message:'Unable to create inspection.'});}});

router.get('/:id',async(req,res)=>{try{
 if(!UUID.test(req.params.id))return res.status(400).json({error:'Invalid inspection ID.'});
 const inspection=await loadInspection(req.params.id);if(!inspection)return res.status(404).json({error:'Inspection not found.'});
 const [{data:items,error:ie},{data:evidence,error:ee},{data:history,error:he}]=await Promise.all([
  supabaseServiceRole.from('property_inspection_items').select('*').eq('inspection_id',inspection.id).order('sort_order'),
  supabaseServiceRole.from('property_inspection_evidence').select('id,inspection_id,item_id,file_name,mime_type,file_size,caption,storage_path,created_at').eq('inspection_id',inspection.id).order('created_at'),
  supabaseServiceRole.from('property_inspections').select('id,inspection_type,inspection_date,status,summary,created_at').eq('property_id',inspection.property_id).eq('unit_id',inspection.unit_id).order('inspection_date',{ascending:false}).limit(100)
 ]);
 for(const e of [ie,ee,he])if(e)throw e;
 res.json({inspection,items:items||[],evidence:await signedEvidence(evidence||[]),history:history||[]});
}catch(e){console.error('Inspection detail failed:',e);res.status(e.statusCode||500).json({error:e.statusCode?e.message:'Unable to load inspection details.'});}});

router.put('/:id',async(req,res)=>{try{
 if(!UUID.test(req.params.id))return res.status(400).json({error:'Invalid inspection ID.'});
 const current=await loadInspection(req.params.id);if(!current)return res.status(404).json({error:'Inspection not found.'});
 if(current.status!=='Draft')return res.status(409).json({error:'Only draft inspections can be edited.'});
 const rows=Array.isArray(req.body?.items)?req.body.items:[];
 if(rows.length>100)return res.status(400).json({error:'An inspection can contain no more than 100 checklist items.'});
 const {data:existingRows,error:existingError}=await supabaseServiceRole.from('property_inspection_items').select('id').eq('inspection_id',current.id);if(existingError)throw existingError;
 const existingIds=new Set((existingRows||[]).map(x=>x.id));
 const cleanRows=rows.map((x,index)=>({...(UUID.test(String(x.id||''))&&existingIds.has(x.id)?{id:x.id}:{}),inspection_id:current.id,area:clean(x.area,80),item_name:clean(x.itemName,160),status:STATUSES.has(x.status)?x.status:'Not Applicable',notes:clean(x.notes,1500),severity:SEVERITIES.has(x.severity)?x.severity:'Low',recommended_action:clean(x.recommendedAction,1000),sort_order:index})).filter(x=>x.area&&x.item_name);
 const updates={summary:clean(req.body?.summary,3000),updated_by:req.auth.sub,updated_at:new Date().toISOString()};
 if(cleanRows.length){const {error}=await supabaseServiceRole.from('property_inspection_items').upsert(cleanRows,{onConflict:'id'});if(error)throw error;}
 const retainedIds=cleanRows.map(x=>x.id).filter(Boolean);const staleIds=[...existingIds].filter(id=>!retainedIds.includes(id));if(staleIds.length){const {error}=await supabaseServiceRole.from('property_inspection_items').delete().in('id',staleIds);if(error)throw error;}
 if(req.body?.complete===true){if(!cleanRows.length)return res.status(400).json({error:'Add at least one checklist item before completing the inspection.'});updates.status='Completed';updates.completed_at=new Date().toISOString();}
 const {data,error}=await supabaseServiceRole.from('property_inspections').update(updates).eq('id',current.id).eq('status','Draft').select('*').single();if(error)throw error;
 res.json({inspection:data,items:cleanRows});
}catch(e){console.error('Save inspection failed:',e);res.status(e.statusCode||500).json({error:e.statusCode?e.message:'Unable to save inspection.'});}});

router.delete('/:id',async(req,res)=>{try{
 if(!UUID.test(req.params.id))return res.status(400).json({error:'Invalid inspection ID.'});
 const current=await loadInspection(req.params.id);if(!current)return res.status(404).json({error:'Inspection not found.'});
 if(current.status!=='Draft')return res.status(409).json({error:'Only draft inspections can be deleted.'});
 const {data:evidence,error:evidenceError}=await supabaseServiceRole.from('property_inspection_evidence').select('storage_path').eq('inspection_id',current.id);if(evidenceError)throw evidenceError;
 const paths=(evidence||[]).map(x=>x.storage_path).filter(Boolean);
 if(paths.length){const {error:storageError}=await supabaseServiceRole.storage.from(BUCKET).remove(paths);if(storageError)throw storageError;}
 const {error}=await supabaseServiceRole.from('property_inspections').delete().eq('id',current.id).eq('status','Draft');if(error)throw error;
 res.json({success:true});
}catch(e){console.error('Delete inspection draft failed:',e);res.status(e.statusCode||500).json({error:e.statusCode?e.message:'Unable to delete inspection draft.'});}});
 
router.post('/:id/evidence',parseUpload,async(req,res)=>{let storedPath='';try{
 if(!UUID.test(req.params.id)||!req.file)return res.status(400).json({error:'Choose an evidence file.'});
 const inspection=await loadInspection(req.params.id);if(!inspection)return res.status(404).json({error:'Inspection not found.'});
 if(inspection.status!=='Draft')return res.status(409).json({error:'Evidence can only be added to a draft inspection.'});
 const {count:existingEvidenceCount,error:countError}=await supabaseServiceRole.from('property_inspection_evidence').select('id',{count:'exact',head:true}).eq('inspection_id',inspection.id);if(countError)throw countError;if(existingEvidenceCount>=MAX_EVIDENCE_FILES)return res.status(400).json({error:'An inspection can have no more than eight evidence files.'});
 const mime=req.file.mimetype.toLowerCase(),buf=req.file.buffer;
 const valid=mime==='image/jpeg'?buf[0]===255&&buf[1]===216&&buf[2]===255:mime==='image/png'?buf.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):mime==='image/webp'?buf.toString('ascii',0,4)==='RIFF'&&buf.toString('ascii',8,12)==='WEBP':buf.subarray(0,5).toString('ascii')==='%PDF-';
 if(!valid)return res.status(400).json({error:'The file contents do not match the selected file type.'});
 const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','application/pdf':'pdf'}[mime];
 const path=`${inspection.property_id}/${inspection.unit_id}/${inspection.id}/${crypto.randomUUID()}.${ext}`;
 const {error:upError}=await supabaseServiceRole.storage.from(BUCKET).upload(path,buf,{contentType:mime,upsert:false});if(upError)throw upError;storedPath=path;
 const {data,error}=await supabaseServiceRole.from('property_inspection_evidence').insert({inspection_id:inspection.id,item_id:req.body?.itemId&&UUID.test(req.body.itemId)?req.body.itemId:null,storage_path:path,file_name:clean(req.file.originalname,255)||`evidence.${ext}`,mime_type:mime,file_size:buf.length,caption:clean(req.body?.caption,500),uploaded_by:req.auth.sub}).select('id,inspection_id,item_id,file_name,mime_type,file_size,caption,storage_path,created_at').single();if(error)throw error;
 res.status(201).json({evidence:(await signedEvidence([data]))[0]});
}catch(e){if(storedPath)await supabaseServiceRole.storage.from(BUCKET).remove([storedPath]).catch(()=>{});console.error('Inspection evidence upload failed:',e);res.status(e.statusCode||500).json({error:e.statusCode?e.message:'Unable to upload inspection evidence.'});}});

router.post('/:id/findings/:itemId/maintenance',async(req,res)=>{try{
 if(!UUID.test(req.params.id)||!UUID.test(req.params.itemId))return res.status(400).json({error:'Invalid inspection or checklist item.'});
 const inspection=await loadInspection(req.params.id);if(!inspection)return res.status(404).json({error:'Inspection not found.'});
 const {data:item,error:itemError}=await supabaseServiceRole.from('property_inspection_items').select('*').eq('id',req.params.itemId).eq('inspection_id',inspection.id).maybeSingle();if(itemError)throw itemError;if(!item)return res.status(404).json({error:'Inspection finding not found.'});
 if(inspection.status!=='Completed')return res.status(409).json({error:'Complete the inspection before creating a maintenance request from a finding.'});
 if(!['Needs Attention','Damaged'].includes(item.status))return res.status(400).json({error:'Only findings marked Needs Attention or Damaged can become maintenance requests.'});
 if(item.maintenance_request_id)return res.status(409).json({error:'A maintenance request has already been created for this finding.'});
 const priority=item.severity==='Critical'?'Emergency':item.severity==='High'?'High':item.severity==='Medium'?'Medium':'Low';
 const {data:maintenance,error}=await supabaseServiceRole.from('maintenance_requests').insert({property_id:inspection.property_id,unit_id:inspection.unit_id,unit_number:inspection.unit_number,tenant_id:inspection.tenant_id,title:`Inspection: ${item.area} — ${item.item_name}`.slice(0,160),description:[item.notes,item.recommended_action].filter(Boolean).join('\nRecommended action: '),priority,status:'Pending',request_date:new Date().toISOString().slice(0,10),notes:`Created from property inspection ${inspection.id}`}).select('id').single();if(error)throw error;
 const {error:updateError}=await supabaseServiceRole.from('property_inspection_items').update({maintenance_request_id:maintenance.id}).eq('id',item.id);if(updateError)throw updateError;
 res.status(201).json({success:true,maintenanceRequestId:maintenance.id});
}catch(e){console.error('Inspection maintenance conversion failed:',e);res.status(e.statusCode||500).json({error:e.statusCode?e.message:'Unable to create maintenance request.'});}});

router.get('/:id/report.pdf',async(req,res)=>{try{
 if(!UUID.test(req.params.id))return res.status(400).json({error:'Invalid inspection ID.'});
 const inspection=await loadInspection(req.params.id);if(!inspection)return res.status(404).json({error:'Inspection not found.'});
 const [{data:items,error:ie},{data:evidence,error:ee},{data:tenant,error:te}]=await Promise.all([
  supabaseServiceRole.from('property_inspection_items').select('*').eq('inspection_id',inspection.id).order('sort_order'),
  supabaseServiceRole.from('property_inspection_evidence').select('file_name,caption,mime_type,storage_path,created_at').eq('inspection_id',inspection.id).order('created_at'),
  inspection.tenant_id?supabaseServiceRole.from('tenants').select('name').eq('id',inspection.tenant_id).maybeSingle():Promise.resolve({data:null,error:null})
 ]);
 for(const e of [ie,ee,te])if(e)throw e;
 const photoBuffers=[];for(const file of evidence||[]){if(String(file.mime_type||'').startsWith('image/')){const downloaded=await supabaseServiceRole.storage.from(BUCKET).download(file.storage_path);if(!downloaded.error)photoBuffers.push({file,buffer:Buffer.from(await downloaded.data.arrayBuffer())});}}
 const doc=new PDFDocument({size:'A4',margin:48,info:{Title:`Property Inspection — Unit ${inspection.unit_number}`,Author:'Riiroow Apartments'}});
 drawRiiroowDocumentBranding(doc);
 res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition',`attachment; filename="Riiroow-Inspection-Unit-${inspection.unit_number}-${inspection.inspection_date}.pdf"`);
 const logoPath=new URL('../../frontend/public/riiroow-logo.png',import.meta.url);const logo=await readFile(logoPath);
 doc.pipe(res);doc.image(logo,(595.28-150)/2,30,{fit:[150,65],align:'center',valign:'center'});doc.y=104;doc.fontSize(20).fillColor('#172b4d').text('RIIROOW APARTMENTS',{align:'center'});doc.moveDown(.3);doc.fontSize(16).fillColor('#111827').text('PROPERTY INSPECTION REPORT',{align:'center'});doc.moveDown();
 doc.fontSize(10).fillColor('#374151').text(`Unit: ${inspection.unit_number}     Type: ${inspection.inspection_type}`).text(`Date: ${inspection.inspection_date}     Mode: ${inspection.inspection_mode}`).text(`Tenant: ${tenant?.name||'Not specified'}     Status: ${inspection.status}`).text(`Manager ID: ${inspection.manager_id||'—'}`);doc.moveDown();
 if(inspection.summary){doc.fontSize(11).fillColor('#111827').text('Summary',{underline:true});doc.fontSize(10).text(inspection.summary);doc.moveDown();}
 const counts=(items||[]).reduce((a,x)=>(a[x.status]=(a[x.status]||0)+1,a),{});doc.fontSize(11).text('Inspection summary',{underline:true});doc.fontSize(10).text(`Good: ${counts.Good||0} | Needs attention: ${counts['Needs Attention']||0} | Damaged: ${counts.Damaged||0} | N/A: ${counts['Not Applicable']||0}`);doc.moveDown();
 for(const item of items||[]){if(doc.y>720)doc.addPage();doc.fontSize(11).fillColor('#172b4d').text(`${item.area} — ${item.item_name}`);doc.fontSize(9).fillColor('#111827').text(`Condition: ${item.status} | Severity: ${item.severity}`);if(item.notes)doc.text(`Notes: ${item.notes}`);if(item.recommended_action)doc.text(`Recommended action: ${item.recommended_action}`);doc.moveDown(.4);}
 if((evidence||[]).length){if(doc.y>680)doc.addPage();doc.fontSize(11).text('Attached evidence',{underline:true});for(const file of evidence)doc.fontSize(9).text(`${file.file_name}${file.caption?' — '+file.caption:''}`);}
 for(const photo of photoBuffers){if(doc.y>570)doc.addPage();doc.moveDown(.5);doc.fontSize(9).fillColor('#374151').text(photo.file.caption||photo.file.file_name);try{doc.image(photo.buffer,{fit:[480,300],align:'center'});doc.moveDown(.5);}catch{doc.fontSize(8).text('Image preview could not be embedded; original evidence remains securely stored.');}}
 if(doc.y>690)doc.addPage();doc.moveDown(2);doc.fontSize(9).fillColor('#6b7280').text('This report records the condition observed during this inspection. Photographs and original evidence remain stored securely in Riiroow.');doc.moveDown(2);doc.fontSize(10).fillColor('#111827').text('MANUAL SIGN-OFF (COMPLETE AFTER PRINTING)');doc.moveDown();const signY=doc.y;doc.moveTo(48,signY+28).lineTo(268,signY+28).stroke();doc.moveTo(325,signY+28).lineTo(547,signY+28).stroke();doc.fontSize(8).text('Inspector signature / name / date',48,signY+34,{width:220});doc.text('Property representative signature / name / date',325,signY+34,{width:222});doc.end();
}catch(e){console.error('Inspection PDF failed:',e);if(!res.headersSent)res.status(e.statusCode||500).json({error:e.statusCode?e.message:'Unable to generate inspection report.'});}});

export const propertyInspectionRouter=router;
