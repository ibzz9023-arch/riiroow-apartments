import { Router } from 'express';
import PDFDocument from 'pdfkit';
import { PDFDocument as EditablePdfDocument } from 'pdf-lib';
import { drawRiiroowDocumentBranding } from './riiroowDocumentStamp.js';
import { configureArabicPdfText } from './arabicPdfText.js';
import multer from 'multer';
import crypto from 'node:crypto';
import { requireRoles } from './authSession.js';
import { requireTenantQrSession } from './tenantQrAuth.js';
import { supabaseServiceRole } from './supabaseClient.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BUCKET = 'property-handover-evidence';
const HANDOVER_TYPES = ['Move-in', 'Move-out'];
const HANDOVER_STATUSES = ['Draft', 'Completed', 'Voided'];
const HANDOVER_PDF_TEXT = {
 en:{agreement:t('agreement'),subtitle:t('subtitle'),parties:'1. Parties and Property Details',purpose:'2. Purpose and Condition of Premises',rooms:'3. Room-by-Room Condition Inspection',inventory:'4. Furniture and Inventory',keys:'5. Keys and Access Items Delivered',utility:'6. Utility Meter Readings',remarks:'7. Existing Damage, Defects and Additional Remarks',declaration:'8. Handover Declaration',handoverRef:'Handover reference',handoverType:'Handover type',handoverDate:'Handover date',property:'Property',unit:'Apartment / Unit',tenant:'Tenant',recordStatus:'Record status',roomArea:'Room / Area',condition:'Condition',damageRemarks:'Damage / Remarks',item:'Item',remarksLabel:'Remarks',keyAccess:'Key / Access Item',quantity:'Quantity',waterMeter:'Water meter reading',electricityMeter:'Electricity meter reading',purposeBody:'This agreement records the condition of the apartment and the items, access devices and meter readings handed over on the date stated above.',moveInDeclaration:'The tenant acknowledges receipt of the apartment and the items listed in this agreement, subject to the conditions and remarks recorded above.',moveOutDeclaration:'The tenant and management acknowledge that the apartment and the items listed above have been inspected and recorded at handover.',acknowledgement:'The acknowledgements below confirm review of this handover record. Any separate tenant QR acknowledgement remains recorded in the Riiroow digital system.',tenantRole:t('tenantRole'),managerRole:t('managerRole'),signature:'Signature:',name:'Name:',date:'Date:',notRecorded:t('notRecorded'),noDetails:t('noDetails'),moveInType:'Move-in',moveOutType:'Move-out',draft:'Draft',completed:'Completed',voided:'Voided',unitPrefix:'Unit '},
 so:{agreement:'HESHIISKA GUDDOONKA IYO WAREEJINTA GURIGA',subtitle:'KORMEERKA GELITAANKA / BIXITAANKA IYO XAQIIJINTA',parties:'1. Dhinacyada iyo Macluumaadka Guriga',purpose:'2. Ujeeddada iyo Xaaladda Guriga',rooms:'3. Kormeerka Xaaladda Qol kasta',inventory:'4. Alaabta iyo Agabka Guriga',keys:'5. Furayaasha iyo Agabka Gelitaanka',utility:'6. Akhriska Mitirrada Adeegyada',remarks:'7. Dhaawac Hore, Cilado iyo Faallooyin Dheeraad ah',declaration:'8. Bayaanka Wareejinta',handoverRef:'Tixraaca wareejinta',handoverType:'Nooca wareejinta',handoverDate:'Taariikhda wareejinta',property:'Guriga',unit:'Guri / Qayb',tenant:'Kiraystaha',recordStatus:'Xaaladda diiwaanka',roomArea:'Qolka / Aagga',condition:'Xaaladda',damageRemarks:'Dhaawac / Faallooyin',item:'Shayga',remarksLabel:'Faallooyin',keyAccess:'Fure / Agabka Gelitaanka',quantity:'Tirada',waterMeter:'Akhriska mitirka biyaha',electricityMeter:'Akhriska mitirka korontada',purposeBody:'Heshiiskani wuxuu diiwaangelinayaa xaaladda guriga, alaabta, agabka gelitaanka iyo akhriska mitirrada ee la wareejiyey taariikhda kor ku xusan.',moveInDeclaration:'Kiraystuhu wuxuu xaqiijinayaa inuu la wareegay guriga iyo alaabta ku qoran heshiiskan, iyadoo la raacayo xaaladaha iyo faallooyinka kor lagu diiwaangeliyey.',moveOutDeclaration:'Kiraystaha iyo maamulka waxay xaqiijinayaan in guriga iyo alaabta kor ku xusan la kormeeray laguna diiwaangeliyey wareejinta.',acknowledgement:'Xaqiijinnada hoose waxay caddeynayaan in dib loo eegay diiwaanka wareejintan. Xaqiijinta QR waxaa lagu kaydiyaa nidaamka dijitaalka ah ee Riiroow.',tenantRole:'KIRAYSTE',managerRole:'MAAMULKA RIIROOW APARTMENTS',signature:'Saxiix:',name:'Magac:',date:'Taariikh:',notRecorded:'Lama diiwaangelin',noDetails:'Faahfaahin lama diiwaangelin.',moveInType:'Gelitaan',moveOutType:'Bixitaan',draft:'Qabyo',completed:'Dhammaystiran',voided:'La buriyey',unitPrefix:'Qaybta '},
 ar:{agreement:'اتفاقية استلام وتسليم العقار',subtitle:'فحص الاستلام / المغادرة والإقرار',parties:'١. الأطراف وتفاصيل العقار',purpose:'٢. الغرض وحالة العقار',rooms:'٣. فحص حالة كل غرفة',inventory:'٤. الأثاث والموجودات',keys:'٥. المفاتيح وأدوات الدخول المسلّمة',utility:'٦. قراءات عدادات الخدمات',remarks:'٧. الأضرار والعيوب السابقة والملاحظات الإضافية',declaration:'٨. إقرار التسليم',handoverRef:'مرجع التسليم',handoverType:'نوع التسليم',handoverDate:'تاريخ التسليم',property:'العقار',unit:'الشقة / الوحدة',tenant:'المستأجر',recordStatus:'حالة السجل',roomArea:'الغرفة / المنطقة',condition:'الحالة',damageRemarks:'الأضرار / الملاحظات',item:'الغرض',remarksLabel:'ملاحظات',keyAccess:'المفتاح / أداة الدخول',quantity:'الكمية',waterMeter:'قراءة عداد المياه',electricityMeter:'قراءة عداد الكهرباء',purposeBody:'تسجل هذه الاتفاقية حالة الشقة والأغراض وأجهزة الدخول وقراءات العدادات التي تم تسليمها في التاريخ المذكور أعلاه.',moveInDeclaration:'يقر المستأجر باستلام الشقة والأغراض المدرجة في هذه الاتفاقية، مع مراعاة الحالات والملاحظات المسجلة أعلاه.',moveOutDeclaration:'يقر المستأجر والإدارة بأنه تم فحص الشقة والأغراض المذكورة أعلاه وتوثيقها عند التسليم.',acknowledgement:'تؤكد الإقرارات أدناه مراجعة سجل التسليم هذا. ويظل أي إقرار عبر رمز QR محفوظاً في نظام ريروو الرقمي.',tenantRole:'المستأجر',managerRole:'إدارة شقق ريروو',signature:'التوقيع:',name:'الاسم:',date:'التاريخ:',notRecorded:'غير مسجل',noDetails:'لم يتم تسجيل تفاصيل.',moveInType:'استلام',moveOutType:'مغادرة',draft:'مسودة',completed:'مكتمل',voided:'ملغى',unitPrefix:'الوحدة '}
};
const handoverPdfText=(h,k)=>{const lang=['en','so','ar'].includes(h?.document_language)?h.document_language:'en';return HANDOVER_PDF_TEXT[lang][k]||HANDOVER_PDF_TEXT.en[k]||k;};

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
  const { data, error } = await client.storage.from(BUCKET).createSignedUrl(row.storage_path, 600);
  if (error) throw error;
  const { storage_path, ...safeRow } = row;
  return { ...safeRow, url: data.signedUrl };
}));

export const createHandoverRouter = ({
  client = supabaseServiceRole,
  authorize = requireRoles,
  tenantSession = requireTenantQrSession,
} = {}) => {
  const router = Router();
  const staff = authorize('Admin', 'Manager');
  const admin = authorize('Admin');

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
        document_language: ['en', 'so', 'ar'].includes(body.language) ? body.language : 'en',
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
      const { data: signingState, error: signingStateError } = await client.from('property_handovers')
        .select('manager_signed_at, tenant_signed_at').eq('id', req.params.handoverId)
        .eq('property_id', propertyId).maybeSingle();
      if (signingStateError) throw signingStateError;
      if (!signingState) return res.status(404).json({ error: 'Handover not found.' });
      if (signingState.manager_signed_at || signingState.tenant_signed_at) {
        throw fail('A handover cannot be edited after either party signs it. Create a new record for any correction.', 409);
      }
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
      if ('leaseId' in body || 'tenantId' in body) {
        const leaseId = body.leaseId;
        if (!UUID.test(String(leaseId || ''))) throw fail('Choose a valid lease.');
        const { data: lease, error: leaseError } = await client.from('leases')
          .select('id, tenant_id, unit_id').eq('id', leaseId).eq('property_id', propertyId).maybeSingle();
        if (leaseError) throw leaseError;
        if (!lease || (body.tenantId && String(lease.tenant_id) !== String(body.tenantId))) {
          throw fail('The selected lease and tenant do not match.');
        }
        updates.lease_id = lease.id;
        updates.tenant_id = lease.tenant_id;
        updates.unit_id = lease.unit_id;
      }
      if ('handoverType' in body) {
        const handoverType = clean(body.handoverType, 20);
        if (!HANDOVER_TYPES.includes(handoverType)) throw fail('Invalid handover type.');
        updates.handover_type = handoverType;
      }
      if ('handoverDate' in body) {
        const handoverDate = validDate(body.handoverDate);
        if (!handoverDate) throw fail('Invalid handover date.');
        updates.handover_date = handoverDate;
      }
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
        .eq('id', req.params.handoverId).eq('property_id', propertyId)
        .select('*').maybeSingle();      if (error) throw error;      if (!data) return res.status(404).json({ error: 'Handover not found.' });

      // A generated original PDF reflects the saved record at generation time.
      // Remove only that generated original after edits so it can be regenerated;
      // separately uploaded edited PDF versions remain in the archive.
      const { data: originalPdf, error: originalPdfError } = await client.from('property_handover_evidence')
        .select('id, storage_path').eq('property_id', propertyId).eq('handover_id', data.id)
        .eq('caption', 'HANDOVER_DOCUMENT:ORIGINAL').maybeSingle();
      if (originalPdfError) throw originalPdfError;
      if (originalPdf) {
        const { error: removeRowError } = await client.from('property_handover_evidence').delete()
          .eq('id', originalPdf.id).eq('property_id', propertyId);
        if (removeRowError) throw removeRowError;
        if (originalPdf.storage_path) {
          const { error: removeFileError } = await client.storage.from(BUCKET).remove([originalPdf.storage_path]);
          if (removeFileError) console.error('Updated handover original PDF cleanup failed:', removeFileError.message);
        }
      }
      return res.json(data);
    } catch (error) {
      console.error('Handover update failed:', error?.message || error);
      return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Unable to update handover.' });
    }
  });


  router.delete('/:handoverId', admin, async (req, res) => {
    try {
      if (!UUID.test(String(req.params.handoverId || ''))) throw fail('Invalid handover reference.');
      const propertyId = await propertyIdFor(client);      const { data: handover, error: handoverError } = await client.from('property_handovers')
        .select('id, manager_signed_at, tenant_signed_at').eq('id', req.params.handoverId).eq('property_id', propertyId).maybeSingle();
      if (handoverError) throw handoverError;
      if (!handover) return res.status(404).json({ error: 'Handover not found.' });
      if (handover.manager_signed_at || handover.tenant_signed_at) {
        throw fail('A digitally signed handover is protected from deletion. Contact an administrator for a formal correction process.', 409);
      }

      const { data: evidence, error: evidenceError } = await client.from('property_handover_evidence')
        .select('id, storage_path').eq('property_id', propertyId).eq('handover_id', handover.id);
      if (evidenceError) throw evidenceError;

      // Remove database references first so a storage outage never leaves a live
      // handover whose evidence has already been permanently removed. Storage cleanup
      // is best-effort after the record and evidence rows are deleted.
      if ((evidence || []).length) {
        const { error } = await client.from('property_handover_evidence').delete()
          .eq('property_id', propertyId).eq('handover_id', handover.id);
        if (error) throw error;
      }
      const { error: deleteError } = await client.from('property_handovers').delete()
        .eq('id', handover.id).eq('property_id', propertyId);
      if (deleteError) throw deleteError;
      const storagePaths = (evidence || []).map((item) => item.storage_path).filter(Boolean);
      if (storagePaths.length) {
        const { error: storageError } = await client.storage.from(BUCKET).remove(storagePaths);
        if (storageError) console.error('Deleted handover evidence storage cleanup failed:', storageError.message);
      }
      return res.json({ success: true, deletedId: handover.id });
    } catch (error) {
      console.error('Handover delete failed:', error?.message || error);
      return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Unable to delete handover.' });
    }
  });

  // The generated PDF is stored once as the immutable original. Edited PDFs are
  // appended as separately numbered document versions in the existing private evidence bucket.
  router.get('/:handoverId/document', staff, async (req, res) => {
    try {
      if (!UUID.test(String(req.params.handoverId || ''))) throw fail('Invalid handover reference.');
      const propertyId = await propertyIdFor(client);
      const { data: handover, error: handoverError } = await client.from('property_handovers')
        .select('*').eq('id', req.params.handoverId).eq('property_id', propertyId).maybeSingle();
      if (handoverError) throw handoverError;
      if (!handover) return res.status(404).json({ error: 'Handover not found.' });
      const { data: existing, error: existingError } = await client.from('property_handover_evidence')
        .select('id, handover_id, original_name, mime_type, file_size, caption, storage_path, created_at')
        .eq('property_id', propertyId).eq('handover_id', handover.id)
        .eq('caption', 'HANDOVER_DOCUMENT:ORIGINAL').maybeSingle();
      if (existingError) throw existingError;
      if (existing) {
        const [document] = await signedEvidence(client, [existing]);
        return res.json({ document });
      }
      const [{ data: tenant, error: tenantError }, { data: unit, error: unitError }] = await Promise.all([
        client.from('tenants').select('name').eq('id', handover.tenant_id).maybeSingle(),
        client.from('units').select('unit_number').eq('id', handover.unit_id).maybeSingle(),
      ]);
      if (tenantError) throw tenantError;
      if (unitError) throw unitError;
      const t = (key) => handoverPdfText(handover, key);
      const chunks = [];
      const pdf = new PDFDocument({
        size: 'A4',
        margins: { top: 48, bottom: 48, left: 52, right: 52 },
        bufferPages: true,
        info: { Title: 'Riiroow Apartments Property Handover Agreement', Author: 'Riiroow Apartments Management' },
      });
      configureArabicPdfText(pdf, handover.document_language);
      drawRiiroowDocumentBranding(pdf);
      pdf.on('data', (chunk) => chunks.push(chunk));
      const finished = new Promise((resolve, reject) => {
        pdf.on('end', () => resolve(Buffer.concat(chunks)));
        pdf.on('error', reject);
      });

      const page = { left: 52, right: 543, width: 491, bottom: 785 };
      let y = 42;
      const navy = '#17365d';
      const muted = '#5b6573';
      const formatValue = (value) => value === null || value === undefined || value === '' ? 'Not recorded' : String(value);
      const ensureSpace = (height) => {
        if (y + height <= page.bottom) return;
        pdf.addPage();
        y = 48;
      };
      const section = (title) => {
        ensureSpace(38);
        y += 10;
        pdf.font('Helvetica-Bold').fontSize(11).fillColor(navy).text(title.toUpperCase(), page.left, y, { width: page.width });
        y += 19;
        pdf.moveTo(page.left, y).lineTo(page.right, y).strokeColor('#c7d0dc').lineWidth(0.8).stroke();
        y += 8;
      };
      const field = (label, value) => {
        const text = formatValue(value);
        const height = Math.max(16, pdf.font('Helvetica').fontSize(9).heightOfString(text, { width: page.width - 145 }) + 5);
        ensureSpace(height + 3);
        pdf.font('Helvetica-Bold').fontSize(9).fillColor('#222222').text(label, page.left, y, { width: 138 });
        pdf.font('Helvetica').fontSize(9).fillColor('#222222').text(text, page.left + 142, y, { width: page.width - 142 });
        y += height + 3;
      };
      const tableRows = (title, rows, columns) => {
        section(title);
        if (!rows.length) {
          pdf.font('Helvetica').fontSize(9).fillColor(muted).text('No details recorded.', page.left, y);
          y += 17;
          return;
        }
        const widths = columns.map((column) => column.width);
        const headerHeight = 21;
        ensureSpace(headerHeight + 8);
        pdf.rect(page.left, y, page.width, headerHeight).fill(navy);
        let x = page.left;
        columns.forEach((column, index) => {
          pdf.font('Helvetica-Bold').fontSize(8).fillColor('#ffffff')
            .text(column.label, x + 5, y + 6, { width: widths[index] - 10, lineBreak: false });
          x += widths[index];
        });
        y += headerHeight;
        rows.forEach((row) => {
          const values = columns.map((column) => formatValue(column.value(row)));
          const heights = values.map((value, index) => pdf.font('Helvetica').fontSize(8)
            .heightOfString(value, { width: widths[index] - 10 }));
          const rowHeight = Math.max(22, ...heights.map((height) => height + 10));
          ensureSpace(rowHeight);
          if (Math.round(y / rowHeight) % 2 === 0) pdf.rect(page.left, y, page.width, rowHeight).fill('#f4f6f9');
          x = page.left;
          columns.forEach((column, index) => {
            pdf.font('Helvetica').fontSize(8).fillColor('#222222')
              .text(values[index], x + 5, y + 6, { width: widths[index] - 10 });
            x += widths[index];
          });
          pdf.moveTo(page.left, y + rowHeight).lineTo(page.right, y + rowHeight)
            .strokeColor('#dce1e8').lineWidth(0.5).stroke();
          y += rowHeight;
        });
        y += 8;
      };

      // Use the same official Riiroow logo asset as the signed lease PDF.
      const logoPath = new URL('../../frontend/public/riiroow-logo.png', import.meta.url);
      const { readFile } = await import('node:fs/promises');
      const logo = await readFile(logoPath);
      pdf.image(logo, (595.28 - 150) / 2, y, { fit: [150, 65], align: 'center', valign: 'center' });
      y += 70;
      pdf.font('Helvetica-Bold').fontSize(16).fillColor('#222222')
        .text('RIIROOW APARTMENTS', page.left, y, { width: page.width, align: 'center' });
      y += 23;
      pdf.font('Helvetica-Bold').fontSize(13).fillColor(navy)
        .text('PROPERTY HANDOVER AGREEMENT', page.left, y, { width: page.width, align: 'center' });
      y += 19;
      pdf.font('Helvetica').fontSize(8).fillColor(muted)
        .text('MOVE-IN / MOVE-OUT INSPECTION AND ACKNOWLEDGEMENT', page.left, y, { width: page.width, align: 'center' });
      y += 14;
      pdf.moveTo(page.left, y).lineTo(page.right, y).strokeColor(navy).lineWidth(2).stroke();
      y += 14;

      section(t('parties'));
      field(t('handoverRef'), handover.id);
      field(t('handoverType'), handover.handover_type === 'Move-in' ? t('moveInType') : t('moveOutType'));
      field(t('handoverDate'), handover.handover_date);
      field(t('property'), 'Riiroow Apartments');
      field(t('unit'), unit?.unit_number ? t('unitPrefix') + unit.unit_number : handover.unit_id);
      field(t('tenant'), tenant?.name || t('notRecorded'));
      field(t('recordStatus'), t(String(handover.status || '').toLowerCase()));

      section(t('purpose'));
      pdf.font('Helvetica').fontSize(9).fillColor('#222222')
        .text(t('purposeBody'), page.left, y, { width: page.width, lineGap: 3 });
      y += pdf.heightOfString('This agreement records the condition of the apartment and the items, access devices and meter readings handed over on the date stated above. The parties should review the entries below and note any visible damage, missing items or other observations before acknowledging the handover.', { width: page.width, lineGap: 3 }) + 10;

      tableRows(t('rooms'), handover.room_conditions || [], [
        { label: t('roomArea'), width: 120, value: (item) => item.room },
        { label: t('condition'), width: 125, value: (item) => item.condition },
        { label: t('damageRemarks'), width: 246, value: (item) => item.notes },
      ]);
      tableRows(t('inventory'), handover.inventory || [], [
        { label: t('item'), width: 145, value: (item) => item.item },
        { label: 'Condition', width: 125, value: (item) => item.condition },
        { label: t('remarksLabel'), width: 221, value: (item) => item.notes },
      ]);
      tableRows(t('keys'), handover.keys_and_access_items || [], [
        { label: t('keyAccess'), width: 190, value: (item) => item.item },
        { label: t('quantity'), width: 75, value: (item) => item.quantity },
        { label: t('remarksLabel'), width: 226, value: (item) => item.notes },
      ]);

      section(t('utility'));
      field(t('waterMeter'), handover.meter_readings?.water);
      field(t('electricityMeter'), handover.meter_readings?.electricity);

      section(t('remarks'));
      const notes = formatValue(handover.notes);
      ensureSpace(54);
      pdf.rect(page.left, y, page.width, 48).lineWidth(0.8).strokeColor('#c7d0dc').stroke();      pdf.font('Helvetica').fontSize(9).fillColor('#222222')
        .text(notes, page.left + 8, y + 8, { width: page.width - 16, height: 34 });      y += 58;

      section(t('declaration'));
      const declaration = handover.handover_type === 'Move-in'
        ? t('moveInDeclaration')
        : t('moveOutDeclaration');
      pdf.font('Helvetica').fontSize(9).fillColor('#222222')
        .text(declaration, page.left, y, { width: page.width, lineGap: 3 });
      y += pdf.heightOfString(declaration, { width: page.width, lineGap: 3 }) + 12;
      pdf.font('Helvetica').fontSize(8).fillColor(muted)
        .text(t('acknowledgement'), page.left, y, { width: page.width, lineGap: 2 });
      y += 28;

      ensureSpace(132);
      const signatureTop = y;
      const gap = 24;
      const signatureWidth = (page.width - gap) / 2;
      const rightX = page.left + signatureWidth + gap;
      [page.left, rightX].forEach((x) => {
        pdf.moveTo(x, signatureTop + 34).lineTo(x + signatureWidth, signatureTop + 34)
          .strokeColor('#222222').lineWidth(0.8).stroke();
      });
      pdf.font('Helvetica-Bold').fontSize(9).fillColor('#222222')
        .text('TENANT', page.left, signatureTop, { width: signatureWidth });
      pdf.font('Helvetica-Bold').fontSize(9).fillColor('#222222')
        .text('RIIROOW APARTMENTS MANAGEMENT', rightX, signatureTop, { width: signatureWidth });
      pdf.font('Helvetica').fontSize(8).fillColor('#222222')
        .text(t('signature') + ' _________________________________', page.left, signatureTop + 42, { width: signatureWidth });
      pdf.text(t('name') + ' ' + formatValue(tenant?.name), page.left, signatureTop + 62, { width: signatureWidth });
      pdf.text(t('date') + ' _________________________________', page.left, signatureTop + 80, { width: signatureWidth });
      pdf.text(t('signature') + ' _________________________________', rightX, signatureTop + 42, { width: signatureWidth });
      pdf.text(t('name') + ' _________________________________', rightX, signatureTop + 62, { width: signatureWidth });
      pdf.text(t('date') + ' _________________________________', rightX, signatureTop + 80, { width: signatureWidth });
      y = signatureTop + 112;

      ensureSpace(35);
      pdf.font('Helvetica').fontSize(7).fillColor(muted)
        .text('Generated by Riiroow Apartments on ' + new Date().toISOString() + '. This document is a printable representation of the saved Digital Handover record. An externally edited PDF is stored as a separate version and does not alter the original record or its acknowledgements.', page.left, y, { width: page.width, lineGap: 2 });
      pdf.end();
      const buffer = await finished;
      const storagePath = handover.id + '/' + crypto.randomUUID() + '.pdf';
      const { error: storageError } = await client.storage.from(BUCKET).upload(storagePath, buffer, { contentType: 'application/pdf', upsert: false });
      if (storageError) throw storageError;
      const { data: inserted, error: insertError } = await client.from('property_handover_evidence').insert([{
        property_id: propertyId, handover_id: handover.id, storage_path: storagePath,
        original_name: 'Digital-Handover-' + handover.handover_date + '.pdf', mime_type: 'application/pdf',
        file_size: buffer.length, caption: 'HANDOVER_DOCUMENT:ORIGINAL', uploaded_by: req.auth.sub,
      }]).select('id, handover_id, original_name, mime_type, file_size, caption, storage_path, created_at').single();
      if (insertError) {
        await client.storage.from(BUCKET).remove([storagePath]);
        throw insertError;
      }
      const [document] = await signedEvidence(client, [inserted]);
      return res.status(201).json({ document });
    } catch (error) {
      console.error('Handover PDF generation failed:', error?.message || error);
      return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Unable to generate the handover PDF.' });
    }  });

  router.get('/:handoverId/documents', staff, async (req, res) => {
    try {
      if (!UUID.test(String(req.params.handoverId || ''))) throw fail('Invalid handover reference.');
      const propertyId = await propertyIdFor(client);
      const { data, error } = await client.from('property_handover_evidence')
        .select('id, handover_id, original_name, mime_type, file_size, caption, storage_path, created_at')
        .eq('property_id', propertyId).eq('handover_id', req.params.handoverId)
        .like('caption', 'HANDOVER_DOCUMENT:%').order('created_at');
      if (error) throw error;
      return res.json({ documents: await signedEvidence(client, data || []) });
    } catch (error) {
      console.error('Handover documents list failed:', error?.message || error);
      return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Unable to load handover documents.' });
    }
  });

  router.delete('/:handoverId/documents/:documentId', staff, async (req, res) => {
    try {
      if (!UUID.test(String(req.params.handoverId || '')) || !UUID.test(String(req.params.documentId || ''))) throw fail('Invalid handover document reference.');
      const propertyId = await propertyIdFor(client);
      const { data: handover, error: handoverError } = await client.from('property_handovers').select('id').eq('id', req.params.handoverId).eq('property_id', propertyId).maybeSingle();
      if (handoverError) throw handoverError;
      if (!handover) return res.status(404).json({ error: 'Handover not found.' });
      const { data: document, error: documentError } = await client.from('property_handover_evidence').select('id, storage_path, caption').eq('id', req.params.documentId).eq('property_id', propertyId).eq('handover_id', handover.id).like('caption', 'HANDOVER_DOCUMENT:%').maybeSingle();
      if (documentError) throw documentError;
      if (!document) return res.status(404).json({ error: 'Handover PDF not found.' });
      if (document.caption === 'HANDOVER_DOCUMENT:SIGNED') throw fail('The final signed handover PDF is protected. Use the formal correction process instead.', 409);
      const { error: deleteRowError } = await client.from('property_handover_evidence').delete().eq('id', document.id).eq('property_id', propertyId).eq('handover_id', handover.id);
      if (deleteRowError) throw deleteRowError;
      if (document.storage_path) {
        const { error: storageError } = await client.storage.from(BUCKET).remove([document.storage_path]);
        if (storageError) console.error('Deleted handover PDF storage cleanup failed:', storageError.message);
      }
      return res.json({ success: true, deletedDocumentId: document.id });
    } catch (error) {
      console.error('Handover PDF delete failed:', error?.message || error);
      return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Unable to delete handover PDF.' });
    }
  });
  router.post('/:handoverId/documents', staff, parseEvidenceUpload, async (req, res) => {
    let storagePath = '';
    try {
      if (!UUID.test(String(req.params.handoverId || ''))) throw fail('Invalid handover reference.');
      const files = req.files || [];
      if (files.length !== 1 || String(files[0].mimetype).toLowerCase() !== 'application/pdf'
        || !hasValidSignature(files[0].buffer, 'application/pdf')) throw fail('Upload one valid edited PDF file.');
      const propertyId = await propertyIdFor(client);
      const { data: handover, error: handoverError } = await client.from('property_handovers')
        .select('id, property_id').eq('id', req.params.handoverId).eq('property_id', propertyId).maybeSingle();
      if (handoverError) throw handoverError;
      if (!handover) return res.status(404).json({ error: 'Handover not found.' });
      const { data: versions, error: versionsError } = await client.from('property_handover_evidence')
        .select('caption').eq('property_id', propertyId).eq('handover_id', handover.id)
        .like('caption', 'HANDOVER_DOCUMENT:EDITED:%');
      if (versionsError) throw versionsError;
      const version = (versions || []).reduce((max, item) => Math.max(max, Number(String(item.caption).split(':').pop()) || 0), 0) + 1;
      storagePath = handover.id + '/' + crypto.randomUUID() + '.pdf';
      const file = files[0];
      const { error: storageError } = await client.storage.from(BUCKET).upload(storagePath, file.buffer, { contentType: 'application/pdf', upsert: false });
      if (storageError) throw storageError;
      const { data, error } = await client.from('property_handover_evidence').insert([{
        property_id: propertyId, handover_id: handover.id, storage_path: storagePath,
        original_name: clean(file.originalname, 255) || 'Edited-Handover.pdf', mime_type: 'application/pdf',
        file_size: file.size, caption: 'HANDOVER_DOCUMENT:EDITED:' + version, uploaded_by: req.auth.sub,
      }]).select('id, handover_id, original_name, mime_type, file_size, caption, storage_path, created_at').single();
      if (error) throw error;
      const [document] = await signedEvidence(client, [data]);
      return res.status(201).json({ document, version });
    } catch (error) {
      if (storagePath) await client.storage.from(BUCKET).remove([storagePath]);
      console.error('Edited handover PDF upload failed:', error?.message || error);
      return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Unable to upload the edited PDF.' });
    }
  });


  // Manually apply the Manager's saved company stamp to a selected handover PDF.
  // This intentionally does not use or apply the Riiroow property seal.
  router.post('/:handoverId/documents/:documentId/manager-stamp', staff, async (req, res) => {
    let storagePath = '';
    try {
      if (!UUID.test(String(req.params.handoverId || '')) || !UUID.test(String(req.params.documentId || ''))) throw fail('Invalid handover document reference.');
      const propertyId = await propertyIdFor(client);
      const { data: handover, error: handoverError } = await client.from('property_handovers')
        .select('id, property_id').eq('id', req.params.handoverId).eq('property_id', propertyId).maybeSingle();
      if (handoverError) throw handoverError;
      if (!handover) return res.status(404).json({ error: 'Handover not found.' });
      const { data: source, error: sourceError } = await client.from('property_handover_evidence')
        .select('id, storage_path, original_name, file_size, caption')
        .eq('id', req.params.documentId).eq('property_id', propertyId).eq('handover_id', handover.id)
        .like('caption', 'HANDOVER_DOCUMENT:%').maybeSingle();
      if (sourceError) throw sourceError;
      if (!source) return res.status(404).json({ error: 'Handover PDF version not found.' });
      if (source.caption === 'HANDOVER_DOCUMENT:SIGNED') throw fail('Final signed handover PDFs are protected. Stamp an editable version before formal signing.', 409);

      const { data: stampSettings, error: settingsError } = await client.from('document_branding_settings')
        .select('manager_stamp_path, manager_stamp_width_inches, manager_stamp_height_inches, manager_stamp_maintain_aspect_ratio, manager_stamp_page, manager_stamp_horizontal_position, manager_stamp_vertical_position')
        .eq('id', 1).maybeSingle();
      if (settingsError) throw settingsError;
      if (!stampSettings?.manager_stamp_path) throw fail('Upload and save a Manager company stamp in Document Branding before stamping this PDF.', 409);
      const { data: sourceFile, error: sourceDownloadError } = await client.storage.from(BUCKET).download(source.storage_path);
      if (sourceDownloadError) throw sourceDownloadError;
      const { data: stampFile, error: stampDownloadError } = await client.storage.from('document-branding').download(stampSettings.manager_stamp_path);
      if (stampDownloadError) throw stampDownloadError;
      const sourceBytes = Buffer.from(await sourceFile.arrayBuffer());
      const stampBytes = Buffer.from(await stampFile.arrayBuffer());
      const pdf = await EditablePdfDocument.load(sourceBytes, { updateMetadata: false });
      const mime = stampSettings.manager_stamp_path.toLowerCase().endsWith('.jpg') || stampSettings.manager_stamp_path.toLowerCase().endsWith('.jpeg') ? 'jpg' : 'png';
      const stampImage = mime === 'jpg' ? await pdf.embedJpg(stampBytes) : await pdf.embedPng(stampBytes);
      const pages = pdf.getPages();
      const pageSetting = ['first', 'last', 'all'].includes(stampSettings.manager_stamp_page) ? stampSettings.manager_stamp_page : 'last';
      const horizontal = ['left', 'center', 'right'].includes(stampSettings.manager_stamp_horizontal_position) ? stampSettings.manager_stamp_horizontal_position : 'center';
      const vertical = ['top', 'center', 'bottom'].includes(stampSettings.manager_stamp_vertical_position) ? stampSettings.manager_stamp_vertical_position : 'center';
      const width = Math.max(7.2, Math.min(252, Number(stampSettings.manager_stamp_width_inches || 0.75) * 72));
      const height = Math.max(7.2, Math.min(252, Number(stampSettings.manager_stamp_height_inches || 0.75) * 72));
      const drawWidth = stampSettings.manager_stamp_maintain_aspect_ratio ? Math.min(width, height * stampImage.width / stampImage.height) : width;
      const drawHeight = stampSettings.manager_stamp_maintain_aspect_ratio ? Math.min(height, width * stampImage.height / stampImage.width) : height;
      pages.forEach((page, index) => {
        const matches = pageSetting === 'all' || (pageSetting === 'first' && index === 0) || (pageSetting === 'last' && index === pages.length - 1);
        if (!matches) return;
        const pageSize = page.getSize();
        const margin = 36;
        const x = horizontal === 'left' ? margin : horizontal === 'right' ? pageSize.width - margin - drawWidth : (pageSize.width - drawWidth) / 2;
        const y = vertical === 'top' ? pageSize.height - margin - drawHeight : vertical === 'bottom' ? margin : (pageSize.height - drawHeight) / 2;
        page.drawImage(stampImage, { x: Math.max(0, x), y: Math.max(0, y), width: drawWidth, height: drawHeight });
      });
      const stampedBytes = Buffer.from(await pdf.save());
      const { data: versions, error: versionsError } = await client.from('property_handover_evidence')
        .select('caption').eq('property_id', propertyId).eq('handover_id', handover.id)
        .like('caption', 'HANDOVER_DOCUMENT:MANAGER_STAMPED:%');
      if (versionsError) throw versionsError;
      const version = (versions || []).reduce((max, row) => Math.max(max, Number(String(row.caption).split(':').pop()) || 0), 0) + 1;
      storagePath = handover.id + '/' + crypto.randomUUID() + '.pdf';
      const { error: storageError } = await client.storage.from(BUCKET).upload(storagePath, stampedBytes, { contentType: 'application/pdf', upsert: false });
      if (storageError) throw storageError;
      const { data, error } = await client.from('property_handover_evidence').insert([{
        property_id: propertyId, handover_id: handover.id, storage_path: storagePath,
        original_name: 'Manager-stamped-' + clean(source.original_name, 220), mime_type: 'application/pdf',
        file_size: stampedBytes.length, caption: 'HANDOVER_DOCUMENT:MANAGER_STAMPED:' + version, uploaded_by: req.auth.sub,
      }]).select('id, handover_id, original_name, mime_type, file_size, caption, storage_path, created_at').single();
      if (error) throw error;
      const [document] = await signedEvidence(client, [data]);
      return res.status(201).json({ document, version, stampSource: 'manager_saved_company_stamp' });
    } catch (error) {
      if (storagePath) await client.storage.from(BUCKET).remove([storagePath]);
      console.error('Manager handover stamp failed:', error?.message || error);
      return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Unable to apply Manager stamp to handover PDF.' });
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
        .select('id, handover_type, handover_date, status, room_conditions, inventory, meter_readings, keys_and_access_items, notes, tenant_acknowledged_at, manager_acknowledged_at, manager_signed_at, manager_signer_name, tenant_signed_at')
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
      return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Unable to acknowledge this handover.' });    }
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
  const admin = authorize('Admin');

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
      const { data: currentEntry, error: currentEntryError } = await client.from('tenant_history_entries')        .select('id, tenant_id, lease_id').eq('id', req.params.entryId).eq('property_id', propertyId).maybeSingle();
      if (currentEntryError) throw currentEntryError;
      if (!currentEntry) return res.status(404).json({ error: 'Tenant history entry not found.' });
      const updates = {};
      let finalTenantId = currentEntry.tenant_id;
      if ('tenantId' in body) {
        if (!UUID.test(String(body.tenantId || ''))) throw fail('Choose a valid tenant.');
        const { data: tenant, error: tenantError } = await client.from('tenants').select('id')
          .eq('id', body.tenantId).eq('property_id', propertyId).maybeSingle();
        if (tenantError) throw tenantError;
        if (!tenant) throw fail('The selected tenant was not found.');
        finalTenantId = tenant.id;
        updates.tenant_id = tenant.id;
      }
      if ('leaseId' in body) {
        if (body.leaseId === null || body.leaseId === '') updates.lease_id = null;
        else {
          if (!UUID.test(String(body.leaseId))) throw fail('Invalid lease reference.');
          const { data: lease, error: leaseError } = await client.from('leases').select('id, tenant_id')
            .eq('id', body.leaseId).eq('property_id', propertyId).maybeSingle();
          if (leaseError) throw leaseError;
          if (!lease || String(lease.tenant_id) !== String(finalTenantId)) throw fail('The selected lease does not belong to this tenant.');
          updates.lease_id = lease.id;
        }
      } else if ('tenantId' in body && String(finalTenantId) !== String(currentEntry.tenant_id)) {
        // A lease belongs to one tenant. Clear the old lease when the tenant changes
        // unless the request explicitly supplies a matching replacement lease.
        updates.lease_id = null;
      }
      if ('entryType' in body) {
        const type = clean(body.entryType, 40);
        if (!ENTRY_TYPES.includes(type)) throw fail('Invalid tenant history entry type.');
        updates.entry_type = type;
      }
      if ('eventDate' in body) {
        const eventDate = validDate(body.eventDate);
        if (!eventDate) throw fail('Invalid event date.');
        updates.event_date = eventDate;
      }
      if ('summary' in body) {
        const summary = clean(body.summary, 200);
        if (!summary) throw fail('A factual summary is required.');
        updates.summary = summary;
      }
      if ('details' in body) updates.details = clean(body.details, 20000);
      if ('resolutionStatus' in body) {
        if (!RESOLUTION.includes(body.resolutionStatus)) throw fail('Invalid resolution status.');
        updates.resolution_status = body.resolutionStatus;
      }
      if ('resolutionNotes' in body) updates.resolution_notes = clean(body.resolutionNotes, 2000);
      if ('sourceReference' in body) updates.source_reference = clean(body.sourceReference, 200);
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


  router.delete('/:entryId', admin, async (req, res) => {
    try {
      if (!UUID.test(String(req.params.entryId || ''))) throw fail('Invalid tenant history reference.');
      const propertyId = await propertyIdFor(client);
      const { data: entry, error: entryError } = await client.from('tenant_history_entries')
        .select('id').eq('id', req.params.entryId).eq('property_id', propertyId).maybeSingle();
      if (entryError) throw entryError;
      if (!entry) return res.status(404).json({ error: 'Tenant history entry not found.' });

      const { error: requestsError } = await client.from('tenant_history_correction_requests').delete()
        .eq('property_id', propertyId).eq('history_entry_id', entry.id);
      if (requestsError) throw requestsError;
      const { error: deleteError } = await client.from('tenant_history_entries').delete()
        .eq('id', entry.id).eq('property_id', propertyId);
      if (deleteError) throw deleteError;
      return res.json({ success: true, deletedId: entry.id });
    } catch (error) {
      console.error('Tenant history delete failed:', error?.message || error);
      return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Unable to delete tenant history.' });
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
      if (!requestedCorrection) throw fail('Describe what you believe should be corrected.');      const { data: entry, error: entryError } = await client.from('tenant_history_entries')
        .select('id, property_id, tenant_id, lease_id').eq('id', req.body.historyEntryId)
        .eq('property_id', access.propertyId).eq('tenant_id', access.tenantId).maybeSingle();
      if (entryError) throw entryError;      if (!entry) {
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