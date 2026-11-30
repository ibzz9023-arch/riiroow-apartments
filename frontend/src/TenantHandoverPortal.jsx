import React, { useCallback, useEffect, useState } from 'react';

const dateLabel = (value) => value ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium' }).format(new Date(value)) : '—';

export default function TenantHandoverPortal({ requestJson, token, unitNumber, backLabel = 'Back to Services' }) {
  const [handovers, setHandovers] = useState([]);
  const [entries, setEntries] = useState([]);
  const [correctionEntryId, setCorrectionEntryId] = useState('');
  const [correctionText, setCorrectionText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const tenantRequest = (path, options = {}) => requestJson(path, {
    ...options,
    headers: { ...(options.headers || {}), Authorization: `Bearer ${token}` },
  });

  const load = useCallback(async () => {
    setError('');
    try {
      const [handoverData, historyData] = await Promise.all([
        tenantRequest(`/api/handovers/tenant/${encodeURIComponent(unitNumber)}/current`),
        tenantRequest(`/api/tenant-history/tenant/${encodeURIComponent(unitNumber)}`),
      ]);
      setHandovers(handoverData.handovers || []);
      setEntries(historyData.entries || []);
    } catch (loadError) {
      setError(loadError.message || 'Unable to load your handover and history records.');
    }
  }, [requestJson, token, unitNumber]);

  useEffect(() => { void load(); }, [load]);

  const submitCorrection = async (event) => {
    event.preventDefault();
    if (!correctionEntryId || !correctionText.trim()) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await tenantRequest(`/api/tenant-history/tenant/${encodeURIComponent(unitNumber)}/corrections`, {
        method: 'POST',
        body: { historyEntryId: correctionEntryId, requestedCorrection: correctionText.trim() },
      });
      setCorrectionEntryId('');
      setCorrectionText('');
      setNotice('Your correction request has been submitted for management review.');
    } catch (submitError) {
      setError(submitError.message || 'Unable to submit correction request.');
    } finally { setBusy(false); }
  };

  const acknowledge = async (handover) => {
    if (!window.confirm('Confirm that you have reviewed this handover record? This records your acknowledgement, not agreement with any separate financial claim.')) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await tenantRequest(`/api/handovers/tenant/${encodeURIComponent(unitNumber)}/${encodeURIComponent(handover.id)}/acknowledge`, { method: 'POST', body: {} });
      setNotice('Your acknowledgement has been recorded.');
      await load();
    } catch (ackError) { setError(ackError.message || 'Unable to record acknowledgement.'); }
    finally { setBusy(false); }
  };

  return (
    <section className="panel qr-form-panel" style={{ marginTop: '16px' }}>
      <div className="panel-header">
        <div><p className="eyebrow">Tenant records</p><h3>Handover & Property History</h3><p>Review your apartment condition records and ask management to correct a factual error.</p></div>
        <button className="small-btn" type="button" onClick={() => window.history.back()}>{backLabel}</button>
      </div>
      {error ? <p className="error-text" role="alert">{error}</p> : null}
      {notice ? <p className="success-text" role="status">{notice}</p> : null}

      <h4>Apartment handovers</h4>
      {handovers.length ? handovers.map((item) => (
        <article key={item.id} style={{ border: '1px solid var(--border-color, #ddd)', borderRadius: 10, padding: 14, marginBottom: 12 }}>
          <strong>{item.handover_type} — {dateLabel(item.handover_date)}</strong>
          <p>Status: {item.status}</p>
          <p>Room condition: {Array.isArray(item.room_conditions) ? item.room_conditions.map((room) => `${room.room}: ${room.condition}`).join('; ') : 'Not recorded'}</p>
          <p>Inventory: {Array.isArray(item.inventory) ? item.inventory.map((entry) => entry.item).filter(Boolean).join(', ') || 'Not recorded' : 'Not recorded'}</p>
          <p>Water meter: {item.meter_readings?.water ?? '—'} · Electricity meter: {item.meter_readings?.electricity ?? '—'}</p>
          <p>Notes: {item.notes || '—'}</p>
          <p>Manager acknowledgement: {item.manager_acknowledged_at ? dateLabel(item.manager_acknowledged_at) : 'Pending'}</p>
          <p>Your acknowledgement: {item.tenant_acknowledged_at ? dateLabel(item.tenant_acknowledged_at) : 'Pending'}</p>
          {item.status === 'Completed' && !item.tenant_acknowledged_at ? <button type="button" className="primary-btn" disabled={busy} onClick={() => void acknowledge(item)}>Acknowledge reviewed handover</button> : null}
        </article>
      )) : <p className="muted">No handover records are currently available for this lease.</p>}

      <h4>Documented tenant history</h4>
      {entries.length ? <div className="table-wrap"><table><thead><tr><th>Date</th><th>Type</th><th>Summary</th><th>Resolution</th></tr></thead><tbody>{entries.map((item) => <tr key={item.id}><td>{dateLabel(item.event_date)}</td><td>{item.entry_type}</td><td><strong>{item.summary}</strong><br />{item.details}</td><td>{item.resolution_status}<br />{item.resolution_notes}</td></tr>)}</tbody></table></div> : <p className="muted">No documented tenant history is available.</p>}

      {entries.length ? <form className="crud-form" onSubmit={submitCorrection} style={{ marginTop: 18 }}>
        <h4>Request a correction</h4>
        <p>If a factual detail is incorrect, identify the record and explain what should be corrected. Management will review your request.</p>
        <label>Record<select required value={correctionEntryId} onChange={(event) => setCorrectionEntryId(event.target.value)}><option value="">Choose a record</option>{entries.map((item) => <option key={item.id} value={item.id}>{dateLabel(item.event_date)} — {item.summary}</option>)}</select></label>
        <label>Requested correction<textarea required rows="3" maxLength={2000} value={correctionText} onChange={(event) => setCorrectionText(event.target.value)} placeholder="Explain which detail is inaccurate and provide the correct information." /></label>
        <div className="form-actions"><button type="submit" className="primary-btn" disabled={busy || !correctionEntryId || !correctionText.trim()}>{busy ? 'Submitting…' : 'Submit correction request'}</button></div>
      </form> : null}
    </section>
  );
}
