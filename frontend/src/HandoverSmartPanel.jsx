import React, { useEffect, useMemo, useState } from 'react';

const lines = (value) => String(value || '').split('\n').map((line) => line.trim()).filter(Boolean).map((line) => {
  const [area, ...rest] = line.split('|');
  return { area: area.trim(), description: rest.join('|').trim() };
});
const asLines = (items) => (items || []).map((item) => [item.area, item.description].filter(Boolean).join(' | ')).join('\n');

export default function HandoverSmartPanel({ requestJson, handovers, selectedHandover, onSelectedHandoverChange }) {
  const [comparison, setComparison] = useState(null);
  const [preExistingText, setPreExistingText] = useState('');
  const [newDamageText, setNewDamageText] = useState('');
  const [assessmentNotes, setAssessmentNotes] = useState('');
  const [proposedDeduction, setProposedDeduction] = useState('');
  const [settlementReference, setSettlementReference] = useState('');
  const [settlementStatus, setSettlementStatus] = useState('Evidence only');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const current = handovers.find((item) => String(item.id) === String(selectedHandover));
  const moveInOptions = useMemo(() => handovers.filter((item) => item.handover_type === 'Move-in'
    && String(item.lease_id) === String(current?.lease_id)), [handovers, current?.lease_id]);

  const load = async () => {
    if (!selectedHandover || current?.handover_type !== 'Move-out') { setComparison(null); return; }
    setError('');
    try {
      const result = await requestJson('/api/handovers/' + encodeURIComponent(selectedHandover) + '/comparison');
      setComparison(result);
      setPreExistingText(asLines(result.assessment?.pre_existing_damage));
      setNewDamageText(asLines(result.assessment?.new_damage));
      setAssessmentNotes(result.assessment?.assessment_notes || '');
      setProposedDeduction(result.assessment?.proposed_deduction ?? '');
      setSettlementReference(result.assessment?.settlement_reference || '');
      setSettlementStatus(result.assessment?.settlement_status || 'Evidence only');
    } catch (e) { setError(e.message || 'Unable to load the move-in comparison.'); }
  };
  useEffect(() => { void load(); }, [selectedHandover, current?.handover_type]);

  const linkMoveIn = async (event) => {
    const moveInHandoverId = event.target.value;
    if (!moveInHandoverId) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await requestJson('/api/handovers/' + encodeURIComponent(selectedHandover) + '/comparison', { method: 'PATCH', body: { moveInHandoverId } });
      await load();
      setNotice('Original move-in inspection linked. Its evidence remains unchanged.');
    } catch (e) { setError(e.message || 'Unable to link the original inspection.'); }
    finally { setBusy(false); }
  };
  const saveAssessment = async () => {
    setBusy(true); setError(''); setNotice('');
    try {
      const preExistingDamage = lines(preExistingText).map((item) => ({ ...item, classification: 'Pre-existing' }));
      const newDamage = lines(newDamageText).map((item) => ({ ...item, classification: 'New damage' }));
      const language = current?.document_language || 'en';
      const source = { preExistingDamage, newDamage, assessmentNotes };
      const contentTranslations = {};
      if (language !== 'en') {
        const texts = [];
        const slots = [];
        const add = (value, setter) => { if (String(value || '').trim()) { texts.push(value); slots.push(setter); } };
        preExistingDamage.forEach((item, index) => {
          add(item.area, (value) => { translated.preExistingDamage[index].area = value; });
          add(item.description, (value) => { translated.preExistingDamage[index].description = value; });
        });
        newDamage.forEach((item, index) => {
          add(item.area, (value) => { translated.newDamage[index].area = value; });
          add(item.description, (value) => { translated.newDamage[index].description = value; });
        });
        add(assessmentNotes, (value) => { translated.assessmentNotes = value; });
        let translated = { preExistingDamage: preExistingDamage.map((item) => ({ ...item })), newDamage: newDamage.map((item) => ({ ...item })), assessmentNotes };
        if (texts.length) {
          setNotice('Translating damage assessment before saving…');
          const response = await requestJson('/api/document-translation/translate', { method: 'POST', body: { texts, targetLanguage: language } });
          if (!Array.isArray(response.translations) || response.translations.length !== texts.length || response.translations.some((value) => typeof value !== 'string' || !value.trim())) {
            throw new Error('Damage-assessment translation was incomplete. Nothing was saved.');
          }
          response.translations.forEach((value, index) => slots[index](value));
        }
        contentTranslations[language] = { source, translated };
      }
      const result = await requestJson('/api/handovers/' + encodeURIComponent(selectedHandover) + '/damage-assessment', {
        method: 'PUT',
        body: { preExistingDamage, newDamage, assessmentNotes, contentTranslations, proposedDeduction, settlementReference, settlementStatus },
      });
      setNotice(result.financialRecordsChanged ? 'Assessment saved.' : 'Damage evidence saved. No financial records or deposit balances were changed.');
      await load();
    } catch (e) { setError(e.message || 'Unable to save damage assessment.'); }
    finally { setBusy(false); }
  };
  const generateReport = async () => {
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await requestJson('/api/handovers/' + encodeURIComponent(selectedHandover) + '/report');
      if (!result.report?.url) throw new Error('The report link was not returned.');
      window.open(result.report.url, '_blank', 'noopener,noreferrer');
      setNotice('Smart Handover report generated with available inspection photographs and signature status.');
    } catch (e) { setError(e.message || 'Unable to generate the report.'); }
    finally { setBusy(false); }
  };

  const moveOutOptions = handovers.filter((item) => item.handover_type === 'Move-out');
  const moveInPhotos = (comparison?.evidence || []).filter((item) => item.handover_id === comparison?.moveIn?.id && item.mime_type?.startsWith('image/'));
  const moveOutPhotos = (comparison?.evidence || []).filter((item) => item.handover_id === current?.id && item.mime_type?.startsWith('image/'));
  return <section className="panel smart-handover-panel">
    <div className="panel-header"><div><p className="eyebrow">Smart Handover</p><h3>Move-in vs. move-out comparison</h3>
      <p>Compare preserved original evidence with the departure inspection. A comparison is supporting information, not an automatic finding of tenant liability.</p></div></div>
    <div className="form-grid">
      <label>Move-out handover<select value={selectedHandover || ''} onChange={(e) => onSelectedHandoverChange(e.target.value)}><option value="">Choose move-out record</option>{moveOutOptions.map((item) => <option key={item.id} value={item.id}>Unit {item.unit_number || item.unit_id} — {item.handover_date}</option>)}</select></label>
      <label>Original move-in inspection
        <select value={comparison?.moveIn?.id || ''} disabled={busy || !moveInOptions.length}
          onChange={linkMoveIn}>
          <option value="">Choose original move-in record</option>
          {moveInOptions.map((item) => <option key={item.id} value={item.id}>{item.handover_date} — {item.status}</option>)}
        </select>
      </label>
      <div><strong>Move-out date</strong><p>{current?.handover_date || '—'}</p></div>
    </div>
    {!current || current.handover_type !== 'Move-out' ? <p className="muted">Choose a move-out handover to compare its photos and record damage.</p> : <>
    {error ? <p className="error-text" role="alert">{error}</p> : null}
    {notice ? <p className="success-text" role="status">{notice}</p> : null}
    <div className="smart-handover-photo-grid">
      <div><h4>Before — move-in photos</h4>{moveInPhotos.length ? <div className="smart-handover-photos">{moveInPhotos.map((photo) => <a key={photo.id} href={photo.url} target="_blank" rel="noreferrer"><img src={photo.url} alt={photo.caption || photo.original_name}/><span>{photo.caption || photo.original_name}</span></a>)}</div> : <p className="muted">No original move-in photos found. Upload photos to the original move-in handover.</p>}</div>
      <div><h4>After — move-out photos</h4>{moveOutPhotos.length ? <div className="smart-handover-photos">{moveOutPhotos.map((photo) => <a key={photo.id} href={photo.url} target="_blank" rel="noreferrer"><img src={photo.url} alt={photo.caption || photo.original_name}/><span>{photo.caption || photo.original_name}</span></a>)}</div> : <p className="muted">No move-out photos found. Upload photos to this move-out handover.</p>}</div>
    </div>
    {!comparison?.moveIn ? <p className="muted">Link the original move-in inspection to enable a full before-and-after comparison.</p> : <p className="muted">Original move-in checklist: {(comparison.moveIn.room_conditions || []).length} areas. Move-out checklist: {(current.room_conditions || []).length} areas. Review the preserved photos and room notes; Riiroow does not infer damage automatically.</p>}
    <div className="form-grid">
      <label className="full-span">Pre-existing damage (one item per line: Area | Description)
        <textarea rows="3" value={preExistingText} onChange={(e) => setPreExistingText(e.target.value)} placeholder="Bedroom wall | Existing paint mark recorded at move-in"/>
      </label>
      <label className="full-span">New damage observed at move-out (one item per line: Area | Description)
        <textarea rows="3" value={newDamageText} onChange={(e) => setNewDamageText(e.target.value)} placeholder="Kitchen counter | New chip photographed at move-out"/>
      </label>
      <label className="full-span">Assessment notes<textarea rows="2" value={assessmentNotes} onChange={(e) => setAssessmentNotes(e.target.value)}/></label>
      <label>Proposed deposit deduction (USD, review only)<input type="number" min="0" step="0.01" value={proposedDeduction} onChange={(e) => setProposedDeduction(e.target.value)}/></label>
      <label>Settlement evidence status<select value={settlementStatus} onChange={(e) => setSettlementStatus(e.target.value)}><option>Evidence only</option><option>Pending manager review</option><option>Accepted</option><option>Rejected</option></select></label>
      <label className="full-span">Link to an existing security-deposit transaction<select value={settlementReference} onChange={(e) => setSettlementReference(e.target.value)}><option value="">No transaction linked — evidence only</option>{(comparison?.depositTransactions || []).map((item) => <option key={item.id} value={item.id}>{item.transaction_type} · ${Number(item.amount).toFixed(2)} · {item.transaction_date} · {item.id.slice(0, 8)}</option>)}</select></label>
    </div>
    <p className="muted">Any proposed amount is evidence for manual review only. Saving this assessment never deducts money or updates the financial ledger.</p>
    <div className="form-actions">
      <button type="button" className="primary-btn" disabled={busy} onClick={() => void saveAssessment()}>Save damage assessment</button>
      <button type="button" className="secondary-btn" disabled={busy} onClick={() => void generateReport()}>Generate photo evidence PDF</button>
    </div>
    </>}
  </section>;
}
