import React, { useCallback, useEffect, useRef, useState } from 'react';
import './PropertyOperations.css';
import HandoverSmartPanel from './HandoverSmartPanel.jsx';

const today = () => { const now = new Date(); return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-'); };
const dateLabel = (value) => value ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium' }).format(new Date(value)) : '—';
const emptyHandover = { handoverType: 'Move-in', language: 'en', leaseId: '', tenantId: '', unitId: '', handoverDate: today(), roomText: 'Living room | Good |\nKitchen | Good |\nBedroom | Good |\nBathroom | Good |', inventoryText: '', keysText: '', waterReading: '', electricityReading: '', notes: '' };
const emptyHistory = { tenantId: '', leaseId: '', entryType: 'Lease Compliance', eventDate: today(), summary: '', details: '', resolutionStatus: 'Open', resolutionNotes: '', sourceReference: '' };
const linesToItems = (value, fields) => String(value || '').split('\n').map((line) => line.trim()).filter(Boolean).map((line) => {
  const parts = line.split('|').map((part) => part.trim());
  return Object.fromEntries(fields.map((field, index) => [field, parts[index] || '']));
});

export default function PropertyOperations({ requestJson, role = 'manager' }) {
  const [section, setSection] = useState('handovers');
  const [handovers, setHandovers] = useState([]);
  const [units, setUnits] = useState([]);
  const [tenants, setTenants] = useState([]);
  const [leases, setLeases] = useState([]);
  const [history, setHistory] = useState([]);
  const [payments, setPayments] = useState([]);
  const [corrections, setCorrections] = useState([]);
  const [handoverForm, setHandoverForm] = useState(emptyHandover);
  const [historyForm, setHistoryForm] = useState(emptyHistory);
  const [selectedHandover, setSelectedHandover] = useState('');
  const [editingHandoverId, setEditingHandoverId] = useState('');
  const [editingHistoryId, setEditingHistoryId] = useState('');
  const [evidenceFiles, setEvidenceFiles] = useState([]);
  const [evidenceCaption, setEvidenceCaption] = useState('');
  const [handoverEvidence, setHandoverEvidence] = useState([]);
  const [selectedDocumentHandover, setSelectedDocumentHandover] = useState('');
  const [handoverDocuments, setHandoverDocuments] = useState([]);
  const [previewDocument, setPreviewDocument] = useState(null);
  const [documentFile, setDocumentFile] = useState(null);
  const [documentsLoading, setDocumentsLoading] = useState(false);
  const [evidenceLoading, setEvidenceLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const requestRef = useRef(requestJson);
  useEffect(() => { requestRef.current = requestJson; }, [requestJson]);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [handoverData, historyData] = await Promise.all([
        requestRef.current('/api/handovers'),
        requestRef.current('/api/tenant-history'),
      ]);
      setHandovers(handoverData.handovers || []);
      setUnits(handoverData.units || []);
      setTenants(historyData.tenants || handoverData.tenants || []);
      setLeases(handoverData.leases || []);
      setHistory(historyData.entries || []);
      setPayments(historyData.paymentHistory || []);
      setCorrections(historyData.correctionRequests || []);
    } catch (loadError) {
      setError(loadError.message || 'Unable to load property operations.');
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const changeHandover = (field, value) => setHandoverForm((current) => ({ ...current, [field]: value }));

  const loadEvidence = useCallback(async (handoverId) => {
    if (!handoverId) { setHandoverEvidence([]); return; }
    setEvidenceLoading(true);
    try {
      const result = await requestRef.current(`/api/handovers/${encodeURIComponent(handoverId)}/evidence`);
      setHandoverEvidence(result.evidence || []);
    } catch (evidenceError) { setError(evidenceError.message || 'Unable to load handover evidence.'); }
    finally { setEvidenceLoading(false); }
  }, []);
  useEffect(() => { void loadEvidence(selectedHandover); }, [selectedHandover, loadEvidence]);
  const loadDocuments = useCallback(async (handoverId) => {
    if (!handoverId) { setHandoverDocuments([]); return; }
    setDocumentsLoading(true);
    try {
      const result = await requestRef.current(`/api/handovers/${encodeURIComponent(handoverId)}/documents`);
      setHandoverDocuments(result.documents || []);
    } catch (documentsError) { setError(documentsError.message || 'Unable to load handover documents.'); }
    finally { setDocumentsLoading(false); }
  }, []);
  useEffect(() => { void loadDocuments(selectedDocumentHandover); }, [selectedDocumentHandover, loadDocuments]);
  const changeHistory = (field, value) => setHistoryForm((current) => ({ ...current, [field]: value }));
  const selectedLease = leases.find((item) => String(item.id) === String(handoverForm.leaseId));
  const selectedHandoverRecord = handovers.find((item) => String(item.id) === String(selectedHandover));
  const canUploadEvidence = selectedHandoverRecord?.status === 'Draft';
  const selectedHistoryTenant = tenants.find((item) => String(item.id) === String(historyForm.tenantId));
  const availableHistoryLeases = leases.filter((item) => String(item.tenant_id) === String(historyForm.tenantId));

  const chooseLease = (leaseId) => {
    const lease = leases.find((item) => String(item.id) === String(leaseId));
    setHandoverForm((current) => ({ ...current, leaseId, tenantId: lease?.tenant_id || '', unitId: lease?.unit_id || '' }));
  };

  const beginEditHandover = (item) => {
    setEditingHandoverId(item.id);
    setSelectedHandover(item.id);
    setHandoverForm({
      handoverType: item.handover_type,
      language: item.document_language || 'en',
      leaseId: item.lease_id,
      tenantId: item.tenant_id,
      unitId: item.unit_id,
      handoverDate: item.handover_date,
      roomText: (item.room_conditions || []).map((entry) => [entry.room, entry.condition, entry.notes].join(' | ')).join('\n'),
      inventoryText: (item.inventory || []).map((entry) => [entry.item, entry.condition, entry.notes].join(' | ')).join('\n'),
      keysText: (item.keys_and_access_items || []).map((entry) => [entry.item, entry.quantity, entry.notes].join(' | ')).join('\n'),
      waterReading: item.meter_readings?.water ?? '',
      electricityReading: item.meter_readings?.electricity ?? '',
      notes: item.notes || '',
    });
    setSection('handovers');
  };

  const saveHandover = async (event) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      const roomConditions = linesToItems(handoverForm.roomText, ['room', 'condition', 'notes']);
      const inventory = linesToItems(handoverForm.inventoryText, ['item', 'condition', 'notes']);
      const keysAndAccessItems = linesToItems(handoverForm.keysText, ['item', 'quantity', 'notes']);
      const meterReadings = {
        water: handoverForm.waterReading === '' ? null : Number(handoverForm.waterReading),
        electricity: handoverForm.electricityReading === '' ? null : Number(handoverForm.electricityReading),
      };
      const language = handoverForm.language || 'en';
      const payload = { roomConditions, inventory, keysAndAccessItems, meterReadings, notes: handoverForm.notes, handoverType: handoverForm.handoverType, language, handoverDate: handoverForm.handoverDate, leaseId: handoverForm.leaseId, tenantId: handoverForm.tenantId };
      if (language !== 'en') {
        const source = { roomConditions, inventory, keysAndAccessItems, notes: handoverForm.notes };
        const texts = [];
        const slots = [];
        const add = (value, setter) => { if (String(value || '').trim()) { slots.push(setter); texts.push(value); } };
        roomConditions.forEach((item, index) => {
          add(item.room, (value) => { translated.roomConditions[index].room = value; });
          add(item.notes, (value) => { translated.roomConditions[index].notes = value; });
        });
        inventory.forEach((item, index) => {
          add(item.item, (value) => { translated.inventory[index].item = value; });
          add(item.notes, (value) => { translated.inventory[index].notes = value; });
        });
        keysAndAccessItems.forEach((item, index) => {
          add(item.item, (value) => { translated.keysAndAccessItems[index].item = value; });
          add(item.notes, (value) => { translated.keysAndAccessItems[index].notes = value; });
        });
        add(handoverForm.notes, (value) => { translated.notes = value; });
        if (texts.length) {
          setNotice('Translating handover content before saving…');
          const result = await requestJson('/api/document-translation/translate', { method: 'POST', body: { texts, targetLanguage: language } });
          if (!Array.isArray(result.translations) || result.translations.length !== texts.length || result.translations.some((value) => typeof value !== 'string' || !value.trim())) {
            throw new Error('Translation was incomplete. The handover has not been saved.');
          }
          const translated = { roomConditions: roomConditions.map((item) => ({ ...item })), inventory: inventory.map((item) => ({ ...item })), keysAndAccessItems: keysAndAccessItems.map((item) => ({ ...item })), notes: handoverForm.notes };
          result.translations.forEach((value, index) => slots[index](value));
          payload.contentTranslations = { [language]: { source, translated } };
        } else {
          payload.contentTranslations = { [language]: { source, translated: {
            roomConditions: roomConditions.map((item) => ({ ...item })),
            inventory: inventory.map((item) => ({ ...item })),
            keysAndAccessItems: keysAndAccessItems.map((item) => ({ ...item })),
            notes: handoverForm.notes,
          } } };
        }
      } else {
        payload.contentTranslations = {};
      }
      const saved = editingHandoverId
        ? await requestJson(`/api/handovers/${encodeURIComponent(editingHandoverId)}`, { method: 'PATCH', body: payload })
        : await requestJson('/api/handovers', {
            method: 'POST',
            body: {
              ...payload,
              handoverType: handoverForm.handoverType, leaseId: handoverForm.leaseId,
              tenantId: handoverForm.tenantId, unitId: handoverForm.unitId,
              handoverDate: handoverForm.handoverDate,
            },
          });
      setSelectedHandover(saved.id);
      setEditingHandoverId('');
      setHandoverForm(emptyHandover);
      setNotice(editingHandoverId ? 'Handover record updated.' : 'Handover draft saved. Upload evidence and complete it after review.');
      await load();
    } catch (saveError) { setError(saveError.message || 'Unable to save handover.'); }
    finally { setBusy(false); }
  };

  const uploadEvidence = async (event) => {
    event.preventDefault();
    if (!selectedHandover || !evidenceFiles.length) { setError('Select a saved handover and at least one evidence file.'); return; }
    const form = new FormData(); evidenceFiles.forEach((file) => form.append('files', file));
    form.append('caption', evidenceCaption);
    setBusy(true); setError(''); setNotice('');
    try {
      await requestJson(`/api/handovers/${encodeURIComponent(selectedHandover)}/evidence`, { method: 'POST', body: form });
      setEvidenceFiles([]); setEvidenceCaption('');
      const input = document.getElementById('handover-evidence-file'); if (input) input.value = '';
      setNotice('Evidence uploaded to private handover storage.');
      await loadEvidence(selectedHandover);
    } catch (uploadError) { setError(uploadError.message || 'Unable to upload evidence.'); }
    finally { setBusy(false); }
  };

  const downloadHandoverPdf = async () => {
    if (!selectedDocumentHandover) { setError('Choose a handover record first.'); return; }
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await requestJson(`/api/handovers/${encodeURIComponent(selectedDocumentHandover)}/document`);
      if (!result.document?.url) throw new Error('The PDF download link was not returned.');
      setPreviewDocument({ id: result.document.id || 'original', url: result.document.url, label: 'Original generated draft PDF' });
      await loadDocuments(selectedDocumentHandover);
      setNotice('Original handover PDF is ready to preview in your browser.');
    } catch (downloadError) { setError(downloadError.message || 'Unable to generate the handover PDF.'); }
    finally { setBusy(false); }
  };

  const deleteHandoverDocument = async (item, label) => {
    if (!selectedDocumentHandover) return;
    if (!window.confirm('Permanently delete "' + label + '"? The handover record and any signatures will remain unchanged.')) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await requestJson('/api/handovers/' + encodeURIComponent(selectedDocumentHandover) + '/documents/' + encodeURIComponent(item.id), { method: 'DELETE' });
      if (previewDocument?.id === item.id) setPreviewDocument(null);
      await loadDocuments(selectedDocumentHandover);
      setNotice('Handover PDF deleted. The handover record remains intact.');
    } catch (deleteError) {
      setError(deleteError.message || 'Unable to delete handover PDF.');
    } finally { setBusy(false); }
  };

  const uploadEditedHandoverPdf = async (event) => {
    event.preventDefault();
    if (!selectedDocumentHandover || !documentFile) { setError('Choose a handover and an edited PDF file.'); return; }
    const form = new FormData(); form.append('files', documentFile);
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await requestJson(`/api/handovers/${encodeURIComponent(selectedDocumentHandover)}/documents`, { method: 'POST', body: form });
      setDocumentFile(null);
      const input = document.getElementById('handover-edited-pdf'); if (input) input.value = '';
      await loadDocuments(selectedDocumentHandover);
      setNotice(`Edited PDF saved as version ${result.version}. The original and previous versions remain available.`);
    } catch (uploadError) { setError(uploadError.message || 'Unable to upload the edited PDF.'); }
    finally { setBusy(false); }
  };
  const applyManagerStampToHandoverPdf = async (item) => {
    if (!selectedDocumentHandover || !item?.id) return;
    if (!window.confirm('Apply your saved Manager company stamp using its saved page and position settings, and save as a new version? The property stamp will not be used.')) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await requestJson('/api/handovers/' + encodeURIComponent(selectedDocumentHandover) + '/documents/' + encodeURIComponent(item.id) + '/manager-stamp', { method: 'POST' });
      await loadDocuments(selectedDocumentHandover);
      setPreviewDocument({ id: result.document.id, url: result.document.url, label: 'Manager-stamped PDF — version ' + result.version });
      setNotice('Manager saved stamp applied using its saved placement settings. A new PDF version was saved; the source PDF is unchanged.');
    } catch (stampError) { setError(stampError.message || 'Unable to apply Manager stamp.'); }
    finally { setBusy(false); }
  };

  const completeHandover = async (item) => {
    if (!window.confirm('Mark this handover as completed? This records the manager acknowledgement. The tenant can acknowledge it separately through their verified QR session.')) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await requestJson(`/api/handovers/${encodeURIComponent(item.id)}`, { method: 'PATCH', body: { status: 'Completed' } });
      setNotice('Handover completed. Tenant acknowledgement remains separate.');
      await load();
    } catch (saveError) { setError(saveError.message || 'Unable to complete handover.'); }
    finally { setBusy(false); }
  };

  const saveHistory = async (event) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      const payload = {
        tenantId: historyForm.tenantId, leaseId: historyForm.leaseId || null,
        entryType: historyForm.entryType, eventDate: historyForm.eventDate,
        summary: historyForm.summary, details: historyForm.details,
        resolutionStatus: historyForm.resolutionStatus,
        resolutionNotes: historyForm.resolutionNotes, sourceReference: historyForm.sourceReference,
      };
      if (editingHistoryId) {
        await requestJson(`/api/tenant-history/${encodeURIComponent(editingHistoryId)}`, { method: 'PATCH', body: payload });
      } else {
        await requestJson('/api/tenant-history', { method: 'POST', body: payload });
      }
      setHistoryForm(emptyHistory);
      setEditingHistoryId('');
      setNotice(editingHistoryId ? 'Tenant history record updated.' : 'Factual tenant history entry recorded.');
      await load();
    } catch (saveError) { setError(saveError.message || 'Unable to save tenant history.'); }
    finally { setBusy(false); }
  };
  const beginEditHistory = (item) => {
    setEditingHistoryId(item.id);
    setHistoryForm({
      tenantId: item.tenant_id || '',
      leaseId: item.lease_id || '',
      entryType: item.entry_type || 'Other',
      eventDate: item.event_date || today(),
      summary: item.summary || '',
      details: item.details || '',
      resolutionStatus: item.resolution_status || 'Open',
      resolutionNotes: item.resolution_notes || '',
      sourceReference: item.source_reference || '',
    });
    setSection('history');
  };

  const deleteHandover = async (item) => {
    if (role !== 'admin') { setError('Only Admin can delete handover records.'); return; }
    const hasSignatures = Boolean(item.manager_signed_at || item.tenant_signed_at);
    const confirmation = hasSignatures
      ? 'This handover has a digital signature and is protected from full deletion. Delete only the generated draft/edited PDFs instead?'
      : 'Permanently delete this entire handover record, its evidence, generated PDFs and stored files? This cannot be undone.';
    if (!window.confirm(confirmation)) return;
    if (hasSignatures) {
      setSelectedDocumentHandover(item.id);
      setNotice('Signed handovers are protected from full deletion. You can remove the original draft or edited PDFs from Saved PDF versions; the final signed PDF remains protected.');
      return;
    }
    setBusy(true); setError(''); setNotice('');
    try {
      await requestJson(`/api/handovers/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
      if (selectedHandover === item.id) setSelectedHandover('');
      if (selectedDocumentHandover === item.id) setSelectedDocumentHandover('');
      if (editingHandoverId === item.id) { setEditingHandoverId(''); setHandoverForm(emptyHandover); }
      setNotice('Handover record and its associated files deleted.');
      await load();
    } catch (deleteError) { setError(deleteError.message || 'Unable to delete handover.'); }
    finally { setBusy(false); }
  };

  const deleteHistory = async (item) => {
    if (role !== 'admin') { setError('Only Admin can delete tenant history records.'); return; }
    setBusy(true); setError(''); setNotice('');
    try {
      await requestJson(`/api/tenant-history/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
      if (editingHistoryId === item.id) { setEditingHistoryId(''); setHistoryForm(emptyHistory); }
      setNotice('Tenant history record deleted.');
      await load();
    } catch (deleteError) { setError(deleteError.message || 'Unable to delete tenant history.'); }
    finally { setBusy(false); }
  };

  const reviewCorrection = async (item, status) => {
    const reviewerNote = window.prompt(status === 'Accepted' ? 'Add a note describing the correction made to the record:' : 'Explain why the correction request was not accepted:');
    if (reviewerNote === null) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await requestJson(`/api/tenant-history/corrections/${encodeURIComponent(item.id)}`, {
        method: 'PATCH', body: { status, reviewerNote },
      });
      setNotice(`Tenant correction request ${status.toLowerCase()}.`);
      await load();
    } catch (reviewError) { setError(reviewError.message || 'Unable to review correction request.'); }
    finally { setBusy(false); }
  };

  const updateHistoryResolution = async (item, resolutionStatus) => {
    const resolutionNotes = window.prompt('Add a factual resolution note (leave blank if not applicable):', item.resolution_notes || '');
    if (resolutionNotes === null) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await requestJson(`/api/tenant-history/${encodeURIComponent(item.id)}`, {
        method: 'PATCH', body: { resolutionStatus, resolutionNotes },
      });
      setNotice('Tenant history resolution updated.');
      await load();
    } catch (updateError) { setError(updateError.message || 'Unable to update tenant history.'); }
    finally { setBusy(false); }
  };

  const unitName = (id, number) => {
    const unit = units.find((item) => String(item.id) === String(id));
    return unit ? `Unit ${unit.unit_number}` : number ? `Unit ${number}` : '—';
  };
  const paymentLabel = (item) => item.paid_date ? (item.paid_date <= item.due_date ? 'On time / early' : 'Paid late') : 'No paid date recorded';

  return (
    <div className="property-operations">
      <section className="panel">
        <div className="panel-header">
          <div><p className="eyebrow">Property operations</p><h2>Handover & Tenant History</h2><p>Document apartment condition and maintain factual, reviewable tenant records.</p></div>
          <button className="secondary-btn" type="button" onClick={() => void load()} disabled={loading || busy}>Refresh</button>
        </div>
        {error ? <p className="error-text" role="alert">{error}</p> : null}
        {notice ? <p className="success-text" role="status">{notice}</p> : null}
        <div className="operations-tabs">
          <button type="button" className={section === 'handovers' ? 'active' : ''} onClick={() => setSection('handovers')}>Digital Handover</button>
          <button type="button" className={section === 'history' ? 'active' : ''} onClick={() => setSection('history')}>Tenant History</button>
        </div>
      </section>

      {section === 'handovers' ? <>
        <section className="panel">
          <div className="panel-header"><div><p className="eyebrow">Move-in / move-out</p><h3>{editingHandoverId ? 'Edit handover record' : 'Create apartment handover'}</h3><p>Record the actual condition at the handover date. A move-out record does not terminate a lease.</p></div></div>
          <form className="crud-form" onSubmit={saveHandover}>
            <div className="form-grid">
              <label>Handover type<select value={handoverForm.handoverType} onChange={(e) => changeHandover('handoverType', e.target.value)}><option>Move-in</option><option>Move-out</option></select></label>
              <label>Document language<select value={handoverForm.language || 'en'} onChange={(e) => changeHandover('language', e.target.value)}><option value="en">English</option><option value="so">Somali (Soomaali)</option><option value="ar">Arabic (العربية)</option></select></label>
              <label>Date<input type="date" required value={handoverForm.handoverDate} onChange={(e) => changeHandover('handoverDate', e.target.value)} /></label>
              <label className="full-span">Lease<select required value={handoverForm.leaseId} onChange={(e) => chooseLease(e.target.value)}><option value="">Choose a lease</option>{leases.map((lease) => <option key={lease.id} value={lease.id}>Unit {lease.unit_number} — {tenants.find((tenant) => String(tenant.id) === String(lease.tenant_id))?.name || 'Tenant'} ({lease.status})</option>)}</select></label>
              <label>Tenant<input readOnly value={tenants.find((tenant) => String(tenant.id) === String(handoverForm.tenantId))?.name || ''} /></label>
              <label>Apartment<input readOnly value={unitName(handoverForm.unitId, selectedLease?.unit_number)} /></label>
              <label>Water meter reading<input type="number" min="0" step="0.001" value={handoverForm.waterReading} onChange={(e) => changeHandover('waterReading', e.target.value)} /></label>
              <label>Electricity meter reading<input type="number" min="0" step="0.001" value={handoverForm.electricityReading} onChange={(e) => changeHandover('electricityReading', e.target.value)} /></label>
              <label className="full-span">Room condition (one room per line: Room | Condition | Notes)<textarea rows="5" value={handoverForm.roomText} onChange={(e) => changeHandover('roomText', e.target.value)} /></label>
              <label className="full-span">Inventory (one item per line: Item | Condition | Notes)<textarea rows="3" value={handoverForm.inventoryText} onChange={(e) => changeHandover('inventoryText', e.target.value)} /></label>
              <label className="full-span">Keys / access items (one per line: Item | Quantity | Notes)<textarea rows="2" value={handoverForm.keysText} onChange={(e) => changeHandover('keysText', e.target.value)} /></label>
              <label className="full-span">Additional notes<textarea rows="3" maxLength="5000" value={handoverForm.notes} onChange={(e) => changeHandover('notes', e.target.value)} /></label>
            </div>
            <div className="form-actions"><button className="primary-btn" type="submit" disabled={busy || !handoverForm.leaseId}>{busy ? 'Saving…' : editingHandoverId ? 'Save handover changes' : 'Save handover draft'}</button>{editingHandoverId ? <button className="secondary-btn" type="button" disabled={busy} onClick={() => { setEditingHandoverId(''); setHandoverForm(emptyHandover); }}>Cancel edit</button> : null}</div>
          </form>
        </section>

        <section className="panel">
          <div className="panel-header"><div><p className="eyebrow">Private evidence</p><h3>Upload handover photos or documents</h3><p>JPG, PNG, WebP or PDF; maximum 10 MB per file. Links are private and time-limited.</p></div></div>
          <form className="crud-form" onSubmit={uploadEvidence}>
            <div className="form-grid">
              <label>Saved handover<select required value={selectedHandover} onChange={(e) => setSelectedHandover(e.target.value)}><option value="">Choose handover</option>{handovers.filter((item) => item.status === 'Draft').map((item) => <option key={item.id} value={item.id}>{unitName(item.unit_id)} — {item.handover_type} — {dateLabel(item.handover_date)}</option>)}</select></label>
              <label>Evidence file<input id="handover-evidence-file" type="file" disabled={!canUploadEvidence} accept="image/jpeg,image/png,image/webp,application/pdf" multiple onChange={(e) => setEvidenceFiles(Array.from(e.target.files || []))} /></label>
              <label>Photo label / room (optional)<input maxLength="500" disabled={!canUploadEvidence} value={evidenceCaption} onChange={(e) => setEvidenceCaption(e.target.value)} placeholder="e.g. Living room — move-in condition" /></label>
            </div>
            <div className="form-actions"><button className="primary-btn" type="submit" disabled={busy || !canUploadEvidence || !evidenceFiles.length}>Upload private evidence</button></div>
          </form>
          <div className="handover-evidence-list">
            <h4>Evidence for selected handover</h4>
            {!canUploadEvidence ? <p className="muted">Select a draft handover to add evidence. Completed records are locked.</p> : evidenceLoading ? <p>Loading evidence…</p> : handoverEvidence.filter((item) => !String(item.caption || '').startsWith('HANDOVER_DOCUMENT:')).length ? handoverEvidence.filter((item) => !String(item.caption || '').startsWith('HANDOVER_DOCUMENT:')).map((item) => (
              <p key={item.id}><a href={item.url} target="_blank" rel="noreferrer">{item.original_name}</a> <span className="muted">({Math.ceil(item.file_size / 1024)} KB)</span></p>
            )) : <p className="muted">No evidence uploaded for this handover yet.</p>}
          </div>
        </section>

        <section className="panel">
          <div className="panel-header"><div><p className="eyebrow">Handover PDF</p><h3>Download, edit externally, and re-upload</h3><p>Generate the original PDF, edit it in Word, Excel, or another application, export it back to PDF, then upload the edited copy. Riiroow keeps every version separately; uploaded edits do not change the saved handover record.</p></div></div>
          <div className="form-grid">
            <label>Handover record<select value={selectedDocumentHandover} onChange={(e) => setSelectedDocumentHandover(e.target.value)}><option value="">Choose handover</option>{handovers.map((item) => <option key={item.id} value={item.id}>{unitName(item.unit_id)} — {item.handover_type} — {dateLabel(item.handover_date)} ({item.status})</option>)}</select></label>
            <div className="form-actions"><button type="button" className="primary-btn" disabled={busy || !selectedDocumentHandover} onClick={() => void downloadHandoverPdf()}>Generate / preview original PDF</button></div>
          </div>
          <form className="crud-form" onSubmit={uploadEditedHandoverPdf}>
            <div className="form-grid"><label className="full-span">Edited PDF file<input id="handover-edited-pdf" type="file" accept="application/pdf,.pdf" disabled={!selectedDocumentHandover || busy} onChange={(e) => setDocumentFile(e.target.files?.[0] || null)} /></label></div>
            <div className="form-actions"><button className="secondary-btn" type="submit" disabled={busy || !selectedDocumentHandover || !documentFile}>Upload edited PDF as new version</button></div>
          </form>
          <div className="handover-evidence-list"><h4>Saved PDF versions</h4>
            {!selectedDocumentHandover ? <p className="muted">Choose a handover record to see its original and edited PDFs.</p> : documentsLoading ? <p>Loading documents…</p> : handoverDocuments.length ? handoverDocuments.map((item) => {
              const label = item.caption === "HANDOVER_DOCUMENT:ORIGINAL" ? "Original generated draft PDF" : item.caption === "HANDOVER_DOCUMENT:SIGNED" ? "Final signed handover PDF" : item.caption.startsWith("HANDOVER_DOCUMENT:MANAGER_STAMPED:") ? "Manager-stamped PDF — version " + String(item.caption || "").split(":").pop() : "Edited PDF — version " + String(item.caption || "").split(":").pop();
              const protectedSignedPdf = item.caption === 'HANDOVER_DOCUMENT:SIGNED';
              return <p key={item.id}><button type="button" className="small-btn" onClick={() => setPreviewDocument({ id: item.id, url: item.url, label })}>Preview in browser</button> <a href={item.url} target="_blank" rel="noreferrer">{label}</a> <span className="muted">({Math.ceil(item.file_size / 1024)} KB · {dateLabel(item.created_at)})</span> {protectedSignedPdf ? <span className="muted">· Protected</span> : <><button type="button" className="small-btn" disabled={busy} onClick={() => void applyManagerStampToHandoverPdf(item)}>Apply Manager saved stamp</button> <button type="button" className="small-btn danger" disabled={busy} onClick={() => void deleteHandoverDocument(item, label)}>Delete PDF</button></>}</p>;
            }) : <p className="muted">No PDF versions saved yet. Generate the original PDF to begin.</p>}
          </div>
          {previewDocument?.url ? <div className="handover-pdf-preview" style={{ marginTop: 16 }}>
            <div className="form-actions" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <strong>{previewDocument.label}</strong>
              <button type="button" className="small-btn" onClick={() => setPreviewDocument(null)}>Close preview</button>
            </div>
            <iframe title={previewDocument.label} src={previewDocument.url} style={{ width: '100%', height: 'min(75vh, 900px)', border: '1px solid var(--border-color, #ddd)', borderRadius: 8, background: '#fff' }} />
          </div> : null}
        </section>
        <HandoverSmartPanel requestJson={requestJson} handovers={handovers} selectedHandover={selectedHandover} onSelectedHandoverChange={setSelectedHandover} />
        <section className="panel">
          <div className="panel-header"><div><p className="eyebrow">Saved records</p><h3>Handover history</h3></div></div>
          {loading ? <p>Loading handovers…</p> : handovers.length ? <div className="table-wrap"><table><thead><tr><th>Date</th><th>Unit</th><th>Tenant</th><th>Type</th><th>Status</th><th>Tenant acknowledgement</th><th>Action</th></tr></thead><tbody>{handovers.map((item) => <tr key={item.id}><td>{dateLabel(item.handover_date)}</td><td>{unitName(item.unit_id)}</td><td>{item.tenant_name}</td><td>{item.handover_type}</td><td>{item.status}</td><td>{item.tenant_acknowledged_at ? dateLabel(item.tenant_acknowledged_at) : 'Pending'}</td><td>{<div className="action-cell"><button type="button" className="small-btn" disabled={busy} onClick={() => beginEditHandover(item)}>Edit</button>{item.status === 'Draft' ? <button type="button" className="small-btn" disabled={busy} onClick={() => setSelectedHandover(item.id)}>Review / print</button> : null}{role === 'admin' ? <button type="button" className="small-btn danger" disabled={busy} onClick={() => void deleteHandover(item)}>Delete</button> : null}</div>}</td></tr>)}</tbody></table></div> : <div className="empty-state"><strong>No handovers recorded</strong><p>Create a move-in or move-out handover when an apartment changes occupancy.</p></div>}
        </section>
      </> : <>
        <section className="panel">
          <div className="panel-header"><div><p className="eyebrow">Documented events</p><h3>{editingHistoryId ? 'Edit tenant history record' : 'Record factual tenant history'}</h3><p>Do not use subjective scores or unsupported allegations. Keep evidence and resolution notes.</p></div></div>
          <form className="crud-form" onSubmit={saveHistory}>
            <div className="form-grid">
              <label>Tenant<select required value={historyForm.tenantId} onChange={(e) => setHistoryForm((current) => ({ ...current, tenantId: e.target.value, leaseId: '' }))}><option value="">Choose tenant</option>{tenants.map((item) => <option key={item.id} value={item.id}>{item.name} — {unitName(item.unit_id, item.unit_number)}</option>)}</select></label>
              <label>Related lease (optional)<select value={historyForm.leaseId} onChange={(e) => changeHistory('leaseId', e.target.value)}><option value="">No specific lease</option>{availableHistoryLeases.map((item) => <option key={item.id} value={item.id}>Unit {item.unit_number} — {dateLabel(item.start_date)}</option>)}</select></label>
              <label>Entry type<select value={historyForm.entryType} onChange={(e) => changeHistory('entryType', e.target.value)}><option>Lease Compliance</option><option>Documented Dispute</option><option>Communication</option><option>Other</option></select></label>
              <label>Event date<input type="date" required value={historyForm.eventDate} onChange={(e) => changeHistory('eventDate', e.target.value)} /></label>
              <label className="full-span">Factual summary<input required maxLength="200" value={historyForm.summary} onChange={(e) => changeHistory('summary', e.target.value)} /></label>
              <label className="full-span">Details / evidence reference<textarea rows="3" maxLength="4000" value={historyForm.details} onChange={(e) => changeHistory('details', e.target.value)} /></label>
              <label>Resolution status<select value={historyForm.resolutionStatus} onChange={(e) => changeHistory('resolutionStatus', e.target.value)}><option>Open</option><option>Resolved</option><option>Not Applicable</option></select></label>
              <label>Source reference<input maxLength="200" placeholder="e.g. document ID or case reference" value={historyForm.sourceReference} onChange={(e) => changeHistory('sourceReference', e.target.value)} /></label>
              <label className="full-span">Resolution notes<textarea rows="2" maxLength="2000" value={historyForm.resolutionNotes} onChange={(e) => changeHistory('resolutionNotes', e.target.value)} /></label>
            </div>
            <div className="form-actions"><button className="primary-btn" type="submit" disabled={busy || !selectedHistoryTenant}>{busy ? 'Saving…' : editingHistoryId ? 'Save history changes' : 'Record tenant history'}</button>{editingHistoryId ? <button className="secondary-btn" type="button" disabled={busy} onClick={() => { setEditingHistoryId(''); setHistoryForm(emptyHistory); }}>Cancel edit</button> : null}</div>
          </form>
        </section>

        <section className="panel">
          <div className="panel-header"><div><p className="eyebrow">Tenant correction process</p><h3>Correction requests awaiting review</h3></div></div>
          {corrections.length ? <div className="table-wrap"><table><thead><tr><th>Tenant</th><th>Requested correction</th><th>Submitted</th><th>Action</th></tr></thead><tbody>{corrections.map((item) => <tr key={item.id}><td>{item.tenant_name}</td><td>{item.requested_correction}</td><td>{dateLabel(item.submitted_at)}</td><td className="action-cell"><button className="small-btn" disabled={busy} onClick={() => void reviewCorrection(item, 'Accepted')}>Accept</button><button className="small-btn" disabled={busy} onClick={() => void reviewCorrection(item, 'Rejected')}>Reject</button></td></tr>)}</tbody></table></div> : <p className="muted">No correction requests are awaiting review.</p>}
        </section>

        <section className="panel">
          <div className="panel-header"><div><p className="eyebrow">Payment punctuality</p><h3>Payment history (from existing ledger)</h3><p>Derived from existing due dates and paid dates; no payment records are changed and no overall score is calculated.</p></div></div>
          {payments.length ? <div className="table-wrap"><table><thead><tr><th>Tenant</th><th>Due date</th><th>Paid date</th><th>Status</th><th>Verification</th><th>Timing</th></tr></thead><tbody>{payments.map((item, index) => <tr key={`${item.tenant_id}-${item.due_date}-${index}`}><td>{tenants.find((tenant) => String(tenant.id) === String(item.tenant_id))?.name || 'Tenant'}</td><td>{dateLabel(item.due_date)}</td><td>{dateLabel(item.paid_date)}</td><td>{item.status}</td><td>{item.recordBasis}</td><td>{paymentLabel(item)}</td></tr>)}</tbody></table></div> : <p className="muted">No payment timing records available.</p>}
        </section>

        <section className="panel">
          <div className="panel-header"><div><p className="eyebrow">Tenant record</p><h3>Documented history entries</h3></div></div>
          {history.length ? <div className="table-wrap"><table><thead><tr><th>Date</th><th>Tenant</th><th>Type</th><th>Summary</th><th>Resolution</th><th>Actions</th></tr></thead><tbody>{history.map((item) => <tr key={item.id}><td>{dateLabel(item.event_date)}</td><td>{item.tenant_name}</td><td>{item.entry_type}</td><td><strong>{item.summary}</strong><br /><span className="muted">{item.details}</span></td><td><select aria-label={`Resolution for ${item.summary}`} value={item.resolution_status} disabled={busy} onChange={(event) => void updateHistoryResolution(item, event.target.value)}><option>Open</option><option>Resolved</option><option>Not Applicable</option></select><br /><span className="muted">{item.resolution_notes}</span></td><td className="action-cell"><button type="button" className="small-btn" disabled={busy} onClick={() => beginEditHistory(item)}>Edit</button>{role === 'admin' ? <button type="button" className="small-btn danger" disabled={busy} onClick={() => void deleteHistory(item)}>Delete</button> : null}</td></tr>)}</tbody></table></div> : <div className="empty-state"><strong>No documented tenant history</strong><p>Entries appear here when a factual event is recorded.</p></div>}
        </section>
      </>}
    </div>
  );
}