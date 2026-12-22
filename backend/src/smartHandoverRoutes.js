import { Router } from 'express';
import PDFDocument from 'pdfkit';
import { drawRiiroowDocumentBranding } from './riiroowDocumentStamp.js';
import { configureArabicPdfText } from './arabicPdfText.js';
import { requireRoles } from './authSession.js';
import { supabaseServiceRole } from './supabaseClient.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BUCKET = 'property-handover-evidence';
const fail = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const clean = (value, max = 500) => String(value ?? '').trim().slice(0, max);
const stableJson = (value) => {
  if (Array.isArray(value)) return '[' + value.map(stableJson).join(',') + ']';
  if (value && typeof value === 'object') return '{' + Object.keys(value).sort().map((key) => JSON.stringify(key) + ':' + stableJson(value[key])).join(',') + '}';
  return JSON.stringify(value);
};
const translations = {
  en: { unavailable: 'Unavailable', notRecorded: 'Not recorded',area:'Area', item:'Item', attachment:'(document attachment)', imageUnavailable:'Image unavailable for embedding; stored evidence remains preserved.', photoLimit:'Full-resolution photo is preserved in the private handover evidence gallery; omitted from this PDF to keep the report within the secure document size limit.', imageUnsupported:'Image format could not be embedded; stored evidence remains preserved.', draft:'Draft', completed:'Completed', voided:'Voided',  moveInType: 'Move-in', moveOutType: 'Move-out', title: 'PROPERTY HANDOVER AND CONDITION REPORT', tenant: 'Tenant', unit: 'Unit', lease: 'Lease reference', inspection: 'Inspection', status: 'Status', signoff: 'MANUAL SIGN-OFF (COMPLETE AFTER PRINTING)', noSignature: 'No handwritten signature is required. This report is saved in the Riiroow digital system.', tenantSign: 'Tenant signature / name / date', managerSign: 'Riiroow manager signature / name / date', utility: 'Utility meter readings', water: 'Water', electricity: 'Electricity', rooms: 'Room condition checklist', inventory: 'Inventory', keys: 'Keys and access devices', damage: 'Damage assessment', pre: 'Pre-existing', new: 'New damage', notes: 'Assessment notes', proposed: 'Proposed deduction (review only)', deposit: 'Linked security deposit record', settlement: 'Settlement evidence status', disclaimer: 'This report is supporting evidence only. No deposit or financial record is changed.', moveIn: 'Original move-in photos and evidence', moveOut: 'Move-out photos and evidence', comparison: 'Move-in and move-out comparison', originalDate: 'Original move-in date', moveOutDate: 'Move-out date', originalCount: 'Move-in condition items', exitCount: 'Move-out condition items', compareNote: 'Compare the photos and checklists above side by side to assess changes. Responsibility for damage is not determined automatically.' },
  so: { unavailable: 'Lama heli karo', notRecorded: 'Lama diiwaangelin',area:'Aag', item:'Shay', attachment:'(dukumenti lifaaq ah)', imageUnavailable:'Sawirka laguma darin PDF-ga; caddaynta kaydsan weli waa la ilaalinayaa.', photoLimit:'Sawirka tayada buuxda leh waxaa lagu kaydiyaa galka gaarka ah ee caddaynta wareejinta, lagumana darin PDF-ga si loo ilaaliyo xadka cabbirka dukumentiga.', imageUnsupported:'Qaabka sawirka laguma dari karin; caddaynta kaydsan weli waa la ilaalinayaa.', draft:'Qabyo', completed:'Dhammaystiran', voided:'La buriyey',  moveInType: 'Gelitaan', moveOutType: 'Bixitaan', title: 'WARBIXINTA XALKA GURIGA IYO Xaaladda', tenant: 'Kiraystaha', unit: 'Qaybta', lease: 'Tixraaca heshiiska', inspection: 'Kormeerka', status: 'Xaaladda', signoff: 'SAXIIXA GACANTA (DHAMMEE MARKA LA DAABACO)', noSignature: 'Saxiix gacan ah looma baahna. Warbixintan waxaa lagu kaydiyey nidaamka dijitaalka ah ee Riiroow.', tenantSign: 'Saxiixa kiraystaha / magaca / taariikhda', managerSign: 'Saxiixa maamulaha Riiroow / magaca / taariikhda', utility: 'Akhriska mitirrada', water: 'Biyaha', electricity: 'Korontada', rooms: 'Liiska xaaladda qolalka', inventory: 'Alaabta', keys: 'Furayaasha iyo agabka gelitaanka', damage: 'Qiimaynta dhaawaca', pre: 'Dhaawac hore u jiray', new: 'Dhaawac cusub', notes: 'Faallooyinka qiimaynta', proposed: 'Jaritaan la soo jeediyey (dib-u-eegis)', deposit: 'Diiwaanka deebaajiga ku xiran', settlement: 'Xaaladda caddaynta heshiiska', disclaimer: 'Warbixintani waa caddayn taageero ah. Wax deebaaji ama diiwaan maaliyadeed ah lagama beddelayo.', moveIn: 'Sawirrada iyo caddaynta gelitaanka', moveOut: 'Sawirrada iyo caddaynta bixitaanka', comparison: 'Isbarbardhigga gelitaanka iyo bixitaanka', originalDate: 'Taariikhda gelitaanka', moveOutDate: 'Taariikhda bixitaanka', originalCount: 'Tirada xaaladaha gelitaanka', exitCount: 'Tirada xaaladaha bixitaanka', compareNote: 'Is barbar dhig sawirrada iyo liisaska kor ku xusan si aad u qiimayso isbeddellada. Masuuliyad dhaawac si toos ah looma go’aaminayo.' },
  ar: { unavailable: 'غير متاح', notRecorded: 'غير مسجل',area:'المنطقة', item:'الغرض', attachment:'(مرفق مستند)', imageUnavailable:'تعذر إدراج الصورة في ملف PDF؛ ولا تزال الأدلة المحفوظة متاحة.', photoLimit:'تم الاحتفاظ بالصورة الأصلية عالية الدقة في معرض أدلة التسليم الخاص، ولم تُدرج في ملف PDF للحفاظ على حد حجم المستند.', imageUnsupported:'تعذر إدراج تنسيق الصورة؛ ولا تزال الأدلة المحفوظة متاحة.', draft:'مسودة', completed:'مكتمل', voided:'ملغى',  moveInType: 'استلام', moveOutType: 'مغادرة', title: 'تقرير تسليم العقار وحالته', tenant: 'المستأجر', unit: 'الوحدة', lease: 'مرجع عقد الإيجار', inspection: 'الفحص', status: 'الحالة', signoff: 'التوقيع اليدوي (يُستكمل بعد الطباعة)', noSignature: 'لا يلزم توقيع بخط اليد. تم حفظ هذا التقرير في نظام ريروو الرقمي.', tenantSign: 'توقيع المستأجر / الاسم / التاريخ', managerSign: 'توقيع مدير ريروو / الاسم / التاريخ', utility: 'قراءات العدادات', water: 'المياه', electricity: 'الكهرباء', rooms: 'قائمة حالة الغرف', inventory: 'الموجودات', keys: 'المفاتيح وأدوات الدخول', damage: 'تقييم الأضرار', pre: 'ضرر سابق', new: 'ضرر جديد', notes: 'ملاحظات التقييم', proposed: 'خصم مقترح (للمراجعة فقط)', deposit: 'معاملة التأمين المرتبطة', settlement: 'حالة مستندات التسوية', disclaimer: 'هذا التقرير دليل داعم فقط ولا يغيّر أي مبلغ تأمين أو سجل مالي.', moveIn: 'صور وأدلة الاستلام الأصلي', moveOut: 'صور وأدلة المغادرة', comparison: 'مقارنة الاستلام والمغادرة', originalDate: 'تاريخ الاستلام الأصلي', moveOutDate: 'تاريخ المغادرة', originalCount: 'عدد بنود حالة الاستلام', exitCount: 'عدد بنود حالة المغادرة', compareNote: 'راجع الصور وقوائم الفحص أعلاه جنبًا إلى جنب لتقييم التغييرات. لا يتم افتراض المسؤولية تلقائيًا.' }
};
const propertyIdFor = async (client) => {
  const { data, error } = await client.from('properties').select('id').eq('name', 'Riiroow Apartments').maybeSingle();
  if (error) throw error;
  return data?.id || null;
};
const signedRows = async (client, rows = []) => Promise.all(rows.map(async (row) => {
  const { data, error } = await client.storage.from(BUCKET).createSignedUrl(row.storage_path, 600);
  if (error) throw error;
  return { id: row.id, handover_id: row.handover_id, original_name: row.original_name, mime_type: row.mime_type,
    file_size: row.file_size, caption: row.caption, created_at: row.created_at, url: data.signedUrl };
}));

export const createSmartHandoverRouter = ({ client = supabaseServiceRole, authorize = requireRoles } = {}) => {
  const router = Router();
  const staff = authorize('Admin', 'Manager');

  router.get('/:handoverId/comparison', staff, async (req, res) => {
    try {
      if (!UUID.test(String(req.params.handoverId || ''))) throw fail('Invalid handover reference.');
      const propertyId = await propertyIdFor(client);
      const { data: current, error } = await client.from('property_handovers').select('*')
        .eq('id', req.params.handoverId).eq('property_id', propertyId).maybeSingle();
      if (error) throw error;
      if (!current) return res.status(404).json({ error: 'Handover not found.' });
      let moveIn = null;
      if (current.handover_type === 'Move-out') {
        if (current.move_in_handover_id) {
          const result = await client.from('property_handovers').select('*').eq('id', current.move_in_handover_id)
            .eq('property_id', propertyId).eq('lease_id', current.lease_id).eq('handover_type', 'Move-in').maybeSingle();
          if (result.error) throw result.error;
          moveIn = result.data;
        } else {
          const result = await client.from('property_handovers').select('*').eq('property_id', propertyId)
            .eq('lease_id', current.lease_id).eq('handover_type', 'Move-in')
            .order('handover_date', { ascending: true }).limit(1).maybeSingle();
          if (result.error) throw result.error;
          moveIn = result.data;
        }
      }
      const ids = [current.id, moveIn?.id].filter(Boolean);
      const evidenceResult = await client.from('property_handover_evidence')
        .select('id,handover_id,storage_path,original_name,mime_type,file_size,caption,created_at')
        .eq('property_id', propertyId).in('handover_id', ids).order('created_at');
      if (evidenceResult.error) throw evidenceResult.error;
      const evidence = await signedRows(client, evidenceResult.data || []);
      const [assessmentResult, depositResult] = await Promise.all([
        client.from('property_handover_damage_assessments').select('*').eq('property_id', propertyId).eq('handover_id', current.id).maybeSingle(),
        client.from('security_deposit_transactions').select('id,transaction_type,amount,transaction_date,notes').eq('lease_id', current.lease_id).order('transaction_date', { ascending: false }),
      ]);
      if (assessmentResult.error) throw assessmentResult.error;
      if (depositResult.error) throw depositResult.error;
      return res.json({ current, moveIn, evidence, assessment: assessmentResult.data || null, depositTransactions: depositResult.data || [] });
    } catch (error) {
      console.error('Smart handover comparison failed:', error?.message || error);
      return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Unable to compare handover records.' });
    }
  });

  router.patch('/:handoverId/comparison', staff, async (req, res) => {
    try {
      if (!UUID.test(String(req.params.handoverId || ''))) throw fail('Invalid handover reference.');
      const propertyId = await propertyIdFor(client);
      const { data: current, error: currentError } = await client.from('property_handovers').select('id,lease_id,handover_type')
        .eq('id', req.params.handoverId).eq('property_id', propertyId).maybeSingle();
      if (currentError) throw currentError;
      if (!current || current.handover_type !== 'Move-out') throw fail('Only a move-out handover can be linked to a move-in inspection.');
      const moveInId = req.body?.moveInHandoverId;
      if (!UUID.test(String(moveInId || ''))) throw fail('Choose a valid original move-in handover.');
      const { data: moveIn, error: moveInError } = await client.from('property_handovers').select('id,lease_id,handover_type')
        .eq('id', moveInId).eq('property_id', propertyId).maybeSingle();
      if (moveInError) throw moveInError;
      if (!moveIn || moveIn.handover_type !== 'Move-in' || String(moveIn.lease_id) !== String(current.lease_id)) {
        throw fail('The original move-in inspection must belong to the same lease.');
      }
      const { data, error } = await client.from('property_handovers').update({ move_in_handover_id: moveIn.id, updated_by: req.auth.sub, updated_at: new Date().toISOString() })
        .eq('id', current.id).eq('property_id', propertyId).select('id,move_in_handover_id').single();
      if (error) throw error;
      return res.json(data);
    } catch (error) {
      return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Unable to link move-in inspection.' });
    }
  });

  router.put('/:handoverId/damage-assessment', staff, async (req, res) => {
    try {
      if (!UUID.test(String(req.params.handoverId || ''))) throw fail('Invalid handover reference.');
      const propertyId = await propertyIdFor(client);
      const { data: handover, error: handoverError } = await client.from('property_handovers')
        .select('id,handover_type,lease_id,document_language').eq('id', req.params.handoverId).eq('property_id', propertyId).maybeSingle();
      if (handoverError) throw handoverError;
      if (!handover || handover.handover_type !== 'Move-out') throw fail('Damage assessment is available for move-out handovers only.');
      const list = (value) => {
        if (!Array.isArray(value) || value.length > 100) throw fail('Damage entries must be a list of up to 100 items.');
        return value.map((item) => ({ area: clean(item?.area, 160), description: clean(item?.description, 1000),
          evidenceReference: clean(item?.evidenceReference, 200), classification: clean(item?.classification, 40) }))
          .filter((item) => item.area || item.description);
      };
      const preExisting = list(req.body?.preExistingDamage || []);
      const newDamage = list(req.body?.newDamage || []);
      if (newDamage.some((item) => item.classification && item.classification !== 'New damage')) throw fail('New damage entries have an invalid classification.');
      const depositTransactionId = clean(req.body?.settlementReference, 80);
      if (depositTransactionId && !UUID.test(depositTransactionId)) throw fail('Choose a valid existing security-deposit transaction.');
      if (depositTransactionId) {
        const { data: depositTransaction, error: depositTransactionError } = await client.from('security_deposit_transactions')
          .select('id,lease_id').eq('id', depositTransactionId).maybeSingle();
        if (depositTransactionError) throw depositTransactionError;
        if (!depositTransaction || String(depositTransaction.lease_id) !== String(handover.lease_id)) throw fail('The selected deposit transaction does not belong to this handover lease.');
      }
      const amount = req.body?.proposedDeduction === '' || req.body?.proposedDeduction == null ? null : Number(req.body.proposedDeduction);
      if (amount !== null && (!Number.isFinite(amount) || amount < 0 || amount > 100000000)) throw fail('Proposed deduction must be a non-negative amount.');
      const assessmentNotes = clean(req.body?.assessmentNotes, 5000);
      const source = { preExistingDamage: preExisting, newDamage: newDamage.map((item) => ({ ...item, classification: 'New damage' })), assessmentNotes };
      const language = ['en', 'so', 'ar'].includes(handover.document_language) ? handover.document_language : 'en';
      const supplied = req.body?.contentTranslations?.[language];
      if (language !== 'en' && (!supplied || stableJson(supplied.source) !== stableJson(source)
        || !Array.isArray(supplied.translated?.preExistingDamage) || supplied.translated.preExistingDamage.length !== preExisting.length
        || !Array.isArray(supplied.translated?.newDamage) || supplied.translated.newDamage.length !== newDamage.length
        || typeof supplied.translated?.assessmentNotes !== 'string')) {
        throw fail('Complete the automatic damage-assessment translation before saving. Nothing was saved.', 409);
      }
      const contentTranslations = language === 'en' ? {} : { [language]: supplied };
      const payload = { property_id: propertyId, handover_id: handover.id, pre_existing_damage: preExisting,
        new_damage: newDamage.map((item) => ({ ...item, classification: 'New damage' })),
        assessment_notes: assessmentNotes, content_translations: contentTranslations, proposed_deduction: amount,
        settlement_reference: depositTransactionId || '', security_deposit_transaction_id: depositTransactionId || null,
        settlement_status: ['Evidence only','Pending manager review','Accepted','Rejected'].includes(req.body?.settlementStatus) ? req.body.settlementStatus : 'Evidence only',
        updated_by: req.auth.sub, updated_at: new Date().toISOString() };
      const { data, error } = await client.from('property_handover_damage_assessments')
        .upsert(payload, { onConflict: 'handover_id' }).select('*').single();
      if (error) throw error;
      return res.json({ assessment: data, financialRecordsChanged: false });
    } catch (error) {
      console.error('Damage assessment save failed:', error?.message || error);
      return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Unable to save damage assessment.' });
    }
  });

  router.get('/:handoverId/report', staff, async (req, res) => {
    try {
      if (!UUID.test(String(req.params.handoverId || ''))) throw fail('Invalid handover reference.');
      const propertyId = await propertyIdFor(client);
      const { data: current, error } = await client.from('property_handovers').select('*')
        .eq('id', req.params.handoverId).eq('property_id', propertyId).maybeSingle();
      if (error) throw error;
      if (!current) return res.status(404).json({ error: 'Handover not found.' });
      let moveIn = null;
      if (current.handover_type === 'Move-out') {
        const result = current.move_in_handover_id
          ? await client.from('property_handovers').select('*').eq('id', current.move_in_handover_id)
            .eq('property_id', propertyId).eq('lease_id', current.lease_id).eq('handover_type', 'Move-in').maybeSingle()
          : await client.from('property_handovers').select('*').eq('property_id', propertyId)
            .eq('lease_id', current.lease_id).eq('handover_type', 'Move-in')
            .order('handover_date', { ascending: true }).limit(1).maybeSingle();
        if (result.error) throw result.error;
        moveIn = result.data;
      }
      const ids = [current.id, moveIn?.id].filter(Boolean);
      const evidenceResult = await client.from('property_handover_evidence')
        .select('id,handover_id,storage_path,original_name,mime_type,caption,file_size,created_at')
        .eq('property_id', propertyId).in('handover_id', ids).order('created_at');
      if (evidenceResult.error) throw evidenceResult.error;
      const assessmentResult = await client.from('property_handover_damage_assessments').select('*')
        .eq('property_id', propertyId).eq('handover_id', current.id).maybeSingle();
      if (assessmentResult.error) throw assessmentResult.error;
      const [{ data: tenant, error: tenantError }, { data: unit, error: unitError }] = await Promise.all([
        client.from('tenants').select('name').eq('id', current.tenant_id).maybeSingle(),
        client.from('units').select('unit_number').eq('id', current.unit_id).maybeSingle(),
      ]);
      if (tenantError) throw tenantError;
      if (unitError) throw unitError;
      const language = ['en', 'so', 'ar'].includes(current.document_language) ? current.document_language : 'en';
      const t = (key) => translations[language][key] || translations.en[key] || key;
      const originalContent = {
        roomConditions: current.room_conditions || [],
        inventory: current.inventory || [],
        keysAndAccessItems: current.keys_and_access_items || [],
        notes: current.notes || '',
      };
      const handoverTranslation = current.content_translations?.[language];
      const handoverTranslationIsCurrent = handoverTranslation
        && stableJson(handoverTranslation.source) === stableJson(originalContent)
        && handoverTranslation.translated;
      if (language !== 'en' && !handoverTranslationIsCurrent) {
        throw fail('The handover translation is missing or out of date. Save the handover again before generating the report.', 409);
      }
      const reportContent = handoverTranslationIsCurrent ? handoverTranslation.translated : originalContent;
      const originalAssessment = assessmentResult.data ? {
        preExistingDamage: assessmentResult.data.pre_existing_damage || [],
        newDamage: assessmentResult.data.new_damage || [],
        assessmentNotes: assessmentResult.data.assessment_notes || '',
      } : null;
      const assessmentTranslation = assessmentResult.data?.content_translations?.[language];
      const assessmentTranslationIsCurrent = assessmentTranslation
        && stableJson(assessmentTranslation.source) === stableJson(originalAssessment)
        && assessmentTranslation.translated;
      if (language !== 'en' && originalAssessment && !assessmentTranslationIsCurrent) {
        throw fail('The damage-assessment translation is missing or out of date. Save the assessment again before generating the report.', 409);
      }
      const reportAssessment = assessmentResult.data ? {
        ...assessmentResult.data,
        preExistingDamage: assessmentTranslationIsCurrent
          ? assessmentTranslation.translated.preExistingDamage : (assessmentResult.data.pre_existing_damage || []),
        newDamage: assessmentTranslationIsCurrent
          ? assessmentTranslation.translated.newDamage : (assessmentResult.data.new_damage || []),
        assessmentNotes: assessmentTranslationIsCurrent
          ? assessmentTranslation.translated.assessmentNotes : (assessmentResult.data.assessment_notes || ''),
      } : null;
      const chunks = [];
      const pdf = new PDFDocument({ size: 'A4', bufferPages: true, margins: { top: 42, bottom: 42, left: 48, right: 48 },
        info: { Title: 'Riiroow Smart Handover Evidence Report', Author: 'Riiroow Apartments Management' } });
      configureArabicPdfText(pdf, language);
      drawRiiroowDocumentBranding(pdf);
      pdf.on('data', chunk => chunks.push(chunk));
      const finished = new Promise((resolve, reject) => { pdf.on('end', () => resolve(Buffer.concat(chunks))); pdf.on('error', reject); });
      const line = (label, value) => { pdf.font('Helvetica-Bold').fontSize(9).text(label + ': ', { continued: true }); pdf.font('Helvetica').text(value == null || value === '' ? t('notRecorded') : String(value)); };
      pdf.font('Helvetica-Bold').fontSize(17).text('RIIROOW APARTMENTS');
      pdf.font('Helvetica-Bold').fontSize(13).text(t('title'));
      pdf.moveDown(0.6);
      line(t('tenant'), tenant?.name || t('unavailable')); line(t('unit'), unit?.unit_number || t('unavailable'));
      line(t('lease'), current.lease_id); line(t('inspection'), (current.handover_type === 'Move-in' ? t('moveInType') : t('moveOutType')) + ' — ' + current.handover_date);
      line(t('status'), t(String(current.status || '').toLowerCase()));
      pdf.moveDown(1.5);
      pdf.font('Helvetica').fontSize(8).text(t('noSignature'));
      pdf.moveDown(0.8);
      pdf.moveDown(0.5); pdf.font('Helvetica-Bold').fontSize(11).text(t('utility'));
      line(t('water'), current.meter_readings?.water); line(t('electricity'), current.meter_readings?.electricity);
      pdf.moveDown(0.5); pdf.font('Helvetica-Bold').fontSize(11).text(t('rooms'));
      for (const item of reportContent.roomConditions || []) line(item.room || t('area'), [item.condition, item.notes].filter(Boolean).join(' — '));
      pdf.moveDown(0.4); pdf.font('Helvetica-Bold').fontSize(11).text(t('inventory'));
      for (const item of reportContent.inventory || []) line(item.item || t('item'), [item.condition, item.notes].filter(Boolean).join(' — '));
      pdf.moveDown(0.4); pdf.font('Helvetica-Bold').fontSize(11).text(t('keys'));
      for (const item of reportContent.keysAndAccessItems || []) line(item.item || 'Item', [item.quantity, item.notes].filter(Boolean).join(' — '));
      if (reportAssessment) {
        const a = reportAssessment;
        pdf.moveDown(0.5); pdf.font('Helvetica-Bold').fontSize(11).text(t('damage'));
        for (const item of a.preExistingDamage || []) line(t('pre') + ' — ' + item.area, item.description);
        for (const item of a.newDamage || []) line(t('new') + ' — ' + item.area, item.description);
        line(t('notes'), a.assessmentNotes); line(t('proposed'), a.proposed_deduction);
        line(t('deposit'), a.security_deposit_transaction_id || a.settlement_reference); line(t('settlement'), a.settlement_status);
        pdf.font('Helvetica-Oblique').fontSize(8).text(t('disclaimer'));
      }
      let embeddedImageBytes = 0;
      const addEvidence = async (rows, heading) => {
        for (const row of rows) {
          pdf.addPage(); pdf.font('Helvetica-Bold').fontSize(12).text(heading);
          pdf.moveDown(0.4); pdf.font('Helvetica').fontSize(9).text(row.caption || row.original_name);
          if (!row.mime_type.startsWith('image/')) { pdf.text(row.original_name + ' ' + t('attachment')); continue; }
          const { data: file, error: downloadError } = await client.storage.from(BUCKET).download(row.storage_path);
          if (downloadError) { pdf.text(t('imageUnavailable')); continue; }
          const buffer = Buffer.from(await file.arrayBuffer());
          if (embeddedImageBytes + buffer.length > 8 * 1024 * 1024) {
            pdf.text(t('photoLimit'));
            continue;
          }
          try { pdf.image(buffer, { fit: [480, 560], align: 'center' }); embeddedImageBytes += buffer.length; }
          catch { pdf.text(t('imageUnsupported')); }
        }
      };
      const moveInEvidence = (evidenceResult.data || []).filter(row => row.handover_id === moveIn?.id);
      const moveOutEvidence = (evidenceResult.data || []).filter(row => row.handover_id === current.id);
      if (moveInEvidence.length) await addEvidence(moveInEvidence, t('moveIn'));
      if (moveOutEvidence.length) await addEvidence(moveOutEvidence, t('moveOut'));
      if (moveIn) {
        pdf.addPage(); pdf.font('Helvetica-Bold').fontSize(12).text(t('comparison'));
        line(t('originalDate'), moveIn.handover_date);
        line(t('moveOutDate'), current.handover_date);
        line(t('originalCount'), (moveIn.room_conditions || []).length);
        line(t('exitCount'), (current.room_conditions || []).length);
        pdf.font('Helvetica').fontSize(9).text(t('compareNote'));
      }
      pdf.end();
      const buffer = await finished;
      const path = current.id + '/smart-handover-report-' + Date.now() + '.pdf';
      const { error: uploadError } = await client.storage.from(BUCKET).upload(path, buffer, { contentType: 'application/pdf', upsert: false });
      if (uploadError) throw uploadError;
      const { data: saved, error: rowError } = await client.from('property_handover_evidence').insert([{
        property_id: propertyId, handover_id: current.id, storage_path: path,
        original_name: 'Smart-Handover-Report.pdf', mime_type: 'application/pdf', file_size: buffer.length,
        caption: 'HANDOVER_DOCUMENT:SMART_REPORT', uploaded_by: req.auth.sub,
      }]).select('id,storage_path').single();
      if (rowError) { await client.storage.from(BUCKET).remove([path]); throw rowError; }
      const { data: signed, error: signedError } = await client.storage.from(BUCKET).createSignedUrl(saved.storage_path, 600);
      if (signedError) throw signedError;
      return res.json({ report: { id: saved.id, url: signed.signedUrl }, financialRecordsChanged: false });
    } catch (error) {
      console.error('Smart handover report failed:', error?.message || error);
      return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Unable to generate smart handover report.' });
    }
  });

  return router;
};
