import { Router } from 'express';
import PDFDocument from 'pdfkit';
import { drawRiiroowDocumentBranding } from './riiroowDocumentStamp.js';
import { requireRoles } from './authSession.js';
import { supabaseServiceRole } from './supabaseClient.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BUCKET = 'property-handover-evidence';
const fail = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const clean = (value, max = 500) => String(value ?? '').trim().slice(0, max);
const translations = {
  en: { title: 'PROPERTY HANDOVER AND CONDITION REPORT', tenant: 'Tenant', unit: 'Unit', lease: 'Lease reference', inspection: 'Inspection', status: 'Status', signoff: 'MANUAL SIGN-OFF (COMPLETE AFTER PRINTING)', tenantSign: 'Tenant signature / name / date', managerSign: 'Riiroow manager signature / name / date', utility: 'Utility meter readings', water: 'Water', electricity: 'Electricity', rooms: 'Room condition checklist', inventory: 'Inventory', keys: 'Keys and access devices', damage: 'Damage assessment', pre: 'Pre-existing', new: 'New damage', notes: 'Assessment notes', proposed: 'Proposed deduction (review only)', deposit: 'Linked security deposit record', settlement: 'Settlement evidence status', disclaimer: 'This report is supporting evidence only. No deposit or financial record is changed.', moveIn: 'Original move-in photos and evidence', moveOut: 'Move-out photos and evidence', comparison: 'Move-in and move-out comparison', originalDate: 'Original move-in date', moveOutDate: 'Move-out date', originalCount: 'Move-in condition items', exitCount: 'Move-out condition items', compareNote: 'Compare the photos and checklists above side by side to assess changes. Responsibility for damage is not determined automatically.' },
  so: { title: 'WARBIXINTA XALKA GURIGA IYO Xaaladda', tenant: 'Kiraystaha', unit: 'Qaybta', lease: 'Tixraaca heshiiska', inspection: 'Kormeerka', status: 'Xaaladda', signoff: 'SAXIIXA GACANTA (DHAMMEE MARKA LA DAABACO)', tenantSign: 'Saxiixa kiraystaha / magaca / taariikhda', managerSign: 'Saxiixa maamulaha Riiroow / magaca / taariikhda', utility: 'Akhriska mitirrada', water: 'Biyaha', electricity: 'Korontada', rooms: 'Liiska xaaladda qolalka', inventory: 'Alaabta', keys: 'Furayaasha iyo agabka gelitaanka', damage: 'Qiimaynta dhaawaca', pre: 'Dhaawac hore u jiray', new: 'Dhaawac cusub', notes: 'Faallooyinka qiimaynta', proposed: 'Jaritaan la soo jeediyey (dib-u-eegis)', deposit: 'Diiwaanka deebaajiga ku xiran', settlement: 'Xaaladda caddaynta heshiiska', disclaimer: 'Warbixintani waa caddayn taageero ah. Wax deebaaji ama diiwaan maaliyadeed ah lagama beddelayo.', moveIn: 'Sawirrada iyo caddaynta gelitaanka', moveOut: 'Sawirrada iyo caddaynta bixitaanka', comparison: 'Isbarbardhigga gelitaanka iyo bixitaanka', originalDate: 'Taariikhda gelitaanka', moveOutDate: 'Taariikhda bixitaanka', originalCount: 'Tirada xaaladaha gelitaanka', exitCount: 'Tirada xaaladaha bixitaanka', compareNote: 'Is barbar dhig sawirrada iyo liisaska kor ku xusan si aad u qiimayso isbeddellada. Masuuliyad dhaawac si toos ah looma go’aaminayo.' },
  ar: { title: 'تقرير تسليم العقار وحالته', tenant: 'المستأجر', unit: 'الوحدة', lease: 'مرجع عقد الإيجار', inspection: 'الفحص', status: 'الحالة', signoff: 'التوقيع اليدوي (يُستكمل بعد الطباعة)', tenantSign: 'توقيع المستأجر / الاسم / التاريخ', managerSign: 'توقيع مدير ريروو / الاسم / التاريخ', utility: 'قراءات العدادات', water: 'المياه', electricity: 'الكهرباء', rooms: 'قائمة حالة الغرف', inventory: 'الموجودات', keys: 'المفاتيح وأدوات الدخول', damage: 'تقييم الأضرار', pre: 'ضرر سابق', new: 'ضرر جديد', notes: 'ملاحظات التقييم', proposed: 'خصم مقترح (للمراجعة فقط)', deposit: 'معاملة التأمين المرتبطة', settlement: 'حالة مستندات التسوية', disclaimer: 'هذا التقرير دليل داعم فقط ولا يغيّر أي مبلغ تأمين أو سجل مالي.', moveIn: 'صور وأدلة الاستلام الأصلي', moveOut: 'صور وأدلة المغادرة', comparison: 'مقارنة الاستلام والمغادرة', originalDate: 'تاريخ الاستلام الأصلي', moveOutDate: 'تاريخ المغادرة', originalCount: 'عدد بنود حالة الاستلام', exitCount: 'عدد بنود حالة المغادرة', compareNote: 'راجع الصور وقوائم الفحص أعلاه جنبًا إلى جنب لتقييم التغييرات. لا يتم افتراض المسؤولية تلقائيًا.' }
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
        .select('id,handover_type,lease_id').eq('id', req.params.handoverId).eq('property_id', propertyId).maybeSingle();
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
      const payload = { property_id: propertyId, handover_id: handover.id, pre_existing_damage: preExisting,
        new_damage: newDamage.map((item) => ({ ...item, classification: 'New damage' })),
        assessment_notes: clean(req.body?.assessmentNotes, 5000), proposed_deduction: amount,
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
      const chunks = [];
      const pdf = new PDFDocument({ size: 'A4', bufferPages: true, margins: { top: 42, bottom: 42, left: 48, right: 48 },
        info: { Title: 'Riiroow Smart Handover Evidence Report', Author: 'Riiroow Apartments Management' } });
      drawRiiroowDocumentBranding(pdf);
      pdf.on('data', chunk => chunks.push(chunk));
      const finished = new Promise((resolve, reject) => { pdf.on('end', () => resolve(Buffer.concat(chunks))); pdf.on('error', reject); });
      const line = (label, value) => { pdf.font('Helvetica-Bold').fontSize(9).text(label + ': ', { continued: true }); pdf.font('Helvetica').text(value == null || value === '' ? 'Not recorded' : String(value)); };
      pdf.font('Helvetica-Bold').fontSize(17).text('RIIROOW APARTMENTS');
      pdf.font('Helvetica-Bold').fontSize(13).text('SMART HANDOVER & CONDITION REPORT');
      pdf.moveDown(0.6);
      line('Tenant', tenant?.name || 'Unavailable'); line('Unit', unit?.unit_number || 'Unavailable');
      line('Lease reference', current.lease_id); line('Inspection', current.handover_type + ' — ' + current.handover_date);
      line('Status', current.status);
      pdf.moveDown(1.5);
      pdf.font('Helvetica-Bold').fontSize(10).text('MANUAL SIGN-OFF (COMPLETE AFTER PRINTING)');
      pdf.moveDown(1);
      const signY = pdf.y;
      const signW = 220;
      pdf.moveTo(48, signY + 28).lineTo(48 + signW, signY + 28).stroke();
      pdf.moveTo(325, signY + 28).lineTo(325 + signW, signY + 28).stroke();
      pdf.font('Helvetica').fontSize(8).text('Tenant signature / name / date', 48, signY + 34, { width: signW });
      pdf.text('Riiroow manager signature / name / date', 325, signY + 34, { width: signW });
      pdf.moveDown(0.5); pdf.font('Helvetica-Bold').fontSize(11).text('Utility readings');
      line('Water', current.meter_readings?.water); line('Electricity', current.meter_readings?.electricity);
      pdf.moveDown(0.5); pdf.font('Helvetica-Bold').fontSize(11).text('Room condition checklist');
      for (const item of current.room_conditions || []) line(item.room || 'Area', [item.condition, item.notes].filter(Boolean).join(' — '));
      pdf.moveDown(0.4); pdf.font('Helvetica-Bold').fontSize(11).text('Inventory');
      for (const item of current.inventory || []) line(item.item || 'Item', [item.condition, item.notes].filter(Boolean).join(' — '));
      pdf.moveDown(0.4); pdf.font('Helvetica-Bold').fontSize(11).text('Keys and access items');
      for (const item of current.keys_and_access_items || []) line(item.item || 'Item', [item.quantity, item.notes].filter(Boolean).join(' — '));
      if (assessmentResult.data) {
        const a = assessmentResult.data;
        pdf.moveDown(0.5); pdf.font('Helvetica-Bold').fontSize(11).text('Damage assessment');
        for (const item of a.pre_existing_damage || []) line(t('pre') + ' — ' + item.area, item.description);
        for (const item of a.new_damage || []) line(t('new') + ' — ' + item.area, item.description);
        line('Assessment notes', a.assessment_notes); line('Proposed deduction (review only)', a.proposed_deduction);
        line('Linked deposit transaction', a.security_deposit_transaction_id || a.settlement_reference); line('Settlement evidence status', a.settlement_status);
        pdf.font('Helvetica-Oblique').fontSize(8).text('This is supporting evidence only. No deposit or financial ledger entry is changed by this report.');
      }
      let embeddedImageBytes = 0;
      const addEvidence = async (rows, heading) => {
        for (const row of rows) {
          pdf.addPage(); pdf.font('Helvetica-Bold').fontSize(12).text(heading);
          pdf.moveDown(0.4); pdf.font('Helvetica').fontSize(9).text(row.caption || row.original_name);
          if (!row.mime_type.startsWith('image/')) { pdf.text(row.original_name + ' (document attachment)'); continue; }
          const { data: file, error: downloadError } = await client.storage.from(BUCKET).download(row.storage_path);
          if (downloadError) { pdf.text('Image unavailable for embedding; stored evidence remains preserved.'); continue; }
          const buffer = Buffer.from(await file.arrayBuffer());
          if (embeddedImageBytes + buffer.length > 8 * 1024 * 1024) {
            pdf.text('Full-resolution photo is preserved in the private handover evidence gallery; omitted from this PDF to keep the report within the secure document size limit.');
            continue;
          }
          try { pdf.image(buffer, { fit: [480, 560], align: 'center' }); embeddedImageBytes += buffer.length; }
          catch { pdf.text('Image format could not be embedded; stored evidence remains preserved.'); }
        }
      };
      const moveInEvidence = (evidenceResult.data || []).filter(row => row.handover_id === moveIn?.id);
      const moveOutEvidence = (evidenceResult.data || []).filter(row => row.handover_id === current.id);
      if (moveInEvidence.length) await addEvidence(moveInEvidence, 'Original move-in photographs and evidence');
      if (moveOutEvidence.length) await addEvidence(moveOutEvidence, 'Move-out photographs and evidence');
      if (moveIn) {
        pdf.addPage(); pdf.font('Helvetica-Bold').fontSize(12).text('Move-in vs move-out record comparison');
        line('Original move-in date', moveIn.handover_date);
        line('Move-out date', current.handover_date);
        line('Original condition entries', (moveIn.room_conditions || []).length);
        line('Move-out condition entries', (current.room_conditions || []).length);
        pdf.font('Helvetica').fontSize(9).text('Review the preserved photographs and checklists above side by side when assessing changes. No automatic damage liability is inferred.');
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
