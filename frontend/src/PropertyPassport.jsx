import React, { useCallback, useEffect, useRef, useState } from 'react';
import './PropertyPassport.css';

const assetCategories = ['HVAC', 'Plumbing', 'Electrical', 'Generator', 'Pump', 'Elevator', 'CCTV', 'Intercom', 'Fire Safety', 'Security', 'Appliance', 'Other'];
const assetStatuses = ['Operational', 'Needs Attention', 'Out of Service', 'Retired'];
const eventTypes = ['Inspection', 'Repair', 'Renovation', 'Condition Record', 'Equipment', 'Other'];
const today = () => new Date().toISOString().slice(0, 10);
const emptyAsset = {
  assetName: '', category: 'Other', unitId: '', description: '', manufacturer: '',
  modelNumber: '', serialNumber: '', location: '', installedOn: '',
  warrantyExpiresOn: '', status: 'Operational', notes: '',
};
const emptyEvent = {
  eventType: 'Inspection', title: '', unitId: '', assetId: '', eventDate: today(),
  description: '', conditionBefore: '', conditionAfter: '', performedBy: '',
  vendorName: '', cost: '', notes: '',
};
const dateLabel = (value) => value ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium' }).format(new Date(value)) : '—';
const moneyLabel = (value) => value === null || value === undefined || value === '' ? '—' : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(value));

export default function PropertyPassport({ requestJson, role }) {
  const canManage = ['admin', 'manager'].includes(String(role || '').toLowerCase());
  const [data, setData] = useState({ assets: [], events: [], units: [], occupancyHistory: [], maintenanceHistory: [] });
  const [assetForm, setAssetForm] = useState(emptyAsset);
  const [eventForm, setEventForm] = useState(emptyEvent);
  const [editingAssetId, setEditingAssetId] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const requestJsonRef = useRef(requestJson);
  useEffect(() => { requestJsonRef.current = requestJson; }, [requestJson]);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await requestJsonRef.current('/api/property-passport');
      setData({
        assets: Array.isArray(result.assets) ? result.assets : [],
        events: Array.isArray(result.events) ? result.events : [],
        units: Array.isArray(result.units) ? result.units : [],
        occupancyHistory: Array.isArray(result.occupancyHistory) ? result.occupancyHistory : [],
        maintenanceHistory: Array.isArray(result.maintenanceHistory) ? result.maintenanceHistory : [],
      });
    } catch (loadError) {
      setError(loadError.message || 'Unable to load property records.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadRecords(); }, [loadRecords]);

  const unitLabel = (unitId, fallback) => {
    const unit = data.units.find((item) => String(item.id) === String(unitId));
    return unit ? `Unit ${unit.unit_number}` : fallback ? `Unit ${fallback}` : 'Building-wide';
  };

  const updateAssetField = (field, value) => setAssetForm((current) => ({ ...current, [field]: value }));
  const updateEventField = (field, value) => setEventForm((current) => ({ ...current, [field]: value }));

  const resetAssetForm = () => {
    setEditingAssetId('');
    setAssetForm(emptyAsset);
  };

  const editAsset = (asset) => {
    setEditingAssetId(asset.id);
    setAssetForm({
      assetName: asset.asset_name || '', category: asset.category || 'Other',
      unitId: asset.unit_id || '', description: asset.description || '',
      manufacturer: asset.manufacturer || '', modelNumber: asset.model_number || '',
      serialNumber: asset.serial_number || '', location: asset.location || '',
      installedOn: asset.installed_on || '', warrantyExpiresOn: asset.warranty_expires_on || '',
      status: asset.status || 'Operational', notes: asset.notes || '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const submitAsset = async (event) => {
    event.preventDefault();
    setBusy(true); setError(''); setNotice('');
    try {
      await requestJson(
        editingAssetId ? `/api/property-passport/assets/${encodeURIComponent(editingAssetId)}` : '/api/property-passport/assets',
        { method: editingAssetId ? 'PATCH' : 'POST', body: assetForm }
      );
      resetAssetForm();
      setNotice(editingAssetId ? 'Asset details updated.' : 'Asset added to the register.');
      await loadRecords();
    } catch (saveError) {
      setError(saveError.message || 'Unable to save this asset.');
    } finally {
      setBusy(false);
    }
  };

  const submitEvent = async (event) => {
    event.preventDefault();
    setBusy(true); setError(''); setNotice('');
    try {
      await requestJson('/api/property-passport/events', {
        method: 'POST',
        body: { ...eventForm, cost: eventForm.cost === '' ? null : Number(eventForm.cost) },
      });
      setEventForm({ ...emptyEvent, eventDate: today() });
      setNotice('Property history entry recorded.');
      await loadRecords();
    } catch (saveError) {
      setError(saveError.message || 'Unable to save this history entry.');
    } finally {
      setBusy(false);
    }
  };

  const changeAssetStatus = async (asset, status) => {
    setBusy(true); setError(''); setNotice('');
    try {
      await requestJson(`/api/property-passport/assets/${encodeURIComponent(asset.id)}`, {
        method: 'PATCH', body: { status },
      });
      setNotice(`${asset.asset_name} status updated.`);
      await loadRecords();
    } catch (saveError) {
      setError(saveError.message || 'Unable to update asset status.');
    } finally {
      setBusy(false);
    }
  };

  const needsAttention = data.assets.filter((asset) => ['Needs Attention', 'Out of Service'].includes(asset.status)).length;

  return (
    <div className="property-passport">
      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Building records</p>
            <h2>Digital Property Passport</h2>
            <p>A dated record of inspections, repairs, renovations, condition changes, equipment and occupancy.</p>
          </div>
          <button className="secondary-btn" type="button" onClick={() => void loadRecords()} disabled={loading || busy}>Refresh</button>
        </div>
        {error ? <p className="error-text" role="alert">{error}</p> : null}
        {notice ? <p className="success-text" role="status">{notice}</p> : null}
        <div className="stats-grid passport-stats">
          <div className="stat-card"><span>Registered assets</span><strong>{data.assets.length}</strong></div>
          <div className="stat-card"><span>Need attention</span><strong>{needsAttention}</strong></div>
          <div className="stat-card"><span>History entries</span><strong>{data.events.length}</strong></div>
          <div className="stat-card"><span>Lease records</span><strong>{data.occupancyHistory.length}</strong></div>
        </div>
      </section>

      {canManage ? (
        <section className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Equipment inventory</p>
              <h3>{editingAssetId ? 'Update registered asset' : 'Register a new asset'}</h3>
            </div>
          </div>
          <form className="crud-form" onSubmit={submitAsset}>
            <div className="form-grid">
              <label>Asset name<input value={assetForm.assetName} onChange={(event) => updateAssetField('assetName', event.target.value)} maxLength={160} required /></label>
              <label>Category<select value={assetForm.category} onChange={(event) => updateAssetField('category', event.target.value)}>{assetCategories.map((item) => <option key={item}>{item}</option>)}</select></label>
              <label>Apartment (optional)<select value={assetForm.unitId} onChange={(event) => updateAssetField('unitId', event.target.value)}><option value="">Building-wide / shared</option>{data.units.map((unit) => <option key={unit.id} value={unit.id}>Unit {unit.unit_number}</option>)}</select></label>
              <label>Location<input value={assetForm.location} onChange={(event) => updateAssetField('location', event.target.value)} placeholder="e.g. Rooftop pump room" maxLength={160} /></label>
              <label>Manufacturer<input value={assetForm.manufacturer} onChange={(event) => updateAssetField('manufacturer', event.target.value)} maxLength={120} /></label>
              <label>Model number<input value={assetForm.modelNumber} onChange={(event) => updateAssetField('modelNumber', event.target.value)} maxLength={120} /></label>
              <label>Serial number<input value={assetForm.serialNumber} onChange={(event) => updateAssetField('serialNumber', event.target.value)} maxLength={160} /></label>
              <label>Installation date<input type="date" value={assetForm.installedOn} onChange={(event) => updateAssetField('installedOn', event.target.value)} /></label>
              <label>Warranty expiry<input type="date" value={assetForm.warrantyExpiresOn} onChange={(event) => updateAssetField('warrantyExpiresOn', event.target.value)} /></label>
              <label>Status<select value={assetForm.status} onChange={(event) => updateAssetField('status', event.target.value)}>{assetStatuses.map((item) => <option key={item}>{item}</option>)}</select></label>
              <label className="full-span">Description<input value={assetForm.description} onChange={(event) => updateAssetField('description', event.target.value)} maxLength={2000} /></label>
              <label className="full-span">Notes<textarea rows="2" value={assetForm.notes} onChange={(event) => updateAssetField('notes', event.target.value)} maxLength={4000} /></label>
            </div>
            <div className="form-actions">
              <button className="primary-btn" type="submit" disabled={busy}>{busy ? 'Saving…' : editingAssetId ? 'Save asset changes' : 'Add asset'}</button>
              {editingAssetId ? <button className="secondary-btn" type="button" onClick={resetAssetForm} disabled={busy}>Cancel</button> : null}
            </div>
          </form>
        </section>
      ) : null}

      <section className="panel">
        <div className="panel-header"><div><p className="eyebrow">Equipment and systems</p><h3>Asset Register</h3></div></div>
        {loading ? <p>Loading asset records…</p> : data.assets.length ? (
          <div className="table-wrap"><table><thead><tr><th>Asset</th><th>Category</th><th>Location</th><th>Unit</th><th>Model / Serial</th><th>Warranty</th><th>Status</th>{canManage ? <th>Actions</th> : null}</tr></thead>
            <tbody>{data.assets.map((asset) => <tr key={asset.id}>
              <td><strong>{asset.asset_name}</strong><br /><span className="muted">{asset.manufacturer || 'Manufacturer not recorded'}</span></td>
              <td>{asset.category}</td><td>{asset.location || '—'}</td><td>{unitLabel(asset.unit_id)}</td>
              <td>{asset.model_number || '—'}<br /><span className="muted">{asset.serial_number || 'No serial recorded'}</span></td>
              <td>{dateLabel(asset.warranty_expires_on)}</td>
              <td><span className="tag">{asset.status}</span></td>
              {canManage ? <td className="action-cell"><button className="small-btn" type="button" onClick={() => editAsset(asset)}>Edit</button><select aria-label={`Change status for ${asset.asset_name}`} value={asset.status} disabled={busy} onChange={(event) => void changeAssetStatus(asset, event.target.value)}>{assetStatuses.map((status) => <option key={status}>{status}</option>)}</select></td> : null}
            </tr>)}</tbody></table></div>
        ) : <div className="empty-state"><strong>No assets registered yet</strong><p>Add shared building equipment and apartment equipment to start the inventory.</p></div>}
        <p className="muted passport-footnote">Assets are not permanently deleted. Mark equipment as Retired to preserve its history.</p>
      </section>

      <section className="panel">
        <div className="panel-header"><div><p className="eyebrow">Permanent history</p><h3>Record a property event</h3></div></div>
        <form className="crud-form" onSubmit={submitEvent}>
          <div className="form-grid">
            <label>Event type<select value={eventForm.eventType} onChange={(event) => updateEventField('eventType', event.target.value)}>{eventTypes.map((item) => <option key={item}>{item}</option>)}</select></label>
            <label>Date<input type="date" value={eventForm.eventDate} onChange={(event) => updateEventField('eventDate', event.target.value)} required /></label>
            <label>Title<input value={eventForm.title} onChange={(event) => updateEventField('title', event.target.value)} maxLength={160} required /></label>
            <label>Apartment (optional)<select value={eventForm.unitId} onChange={(event) => updateEventField('unitId', event.target.value)}><option value="">Building-wide</option>{data.units.map((unit) => <option key={unit.id} value={unit.id}>Unit {unit.unit_number}</option>)}</select></label>
            <label>Related asset (optional)<select value={eventForm.assetId} onChange={(event) => updateEventField('assetId', event.target.value)}><option value="">No linked asset</option>{data.assets.map((asset) => <option key={asset.id} value={asset.id}>{asset.asset_name}</option>)}</select></label>
            <label>Performed by<input value={eventForm.performedBy} onChange={(event) => updateEventField('performedBy', event.target.value)} maxLength={160} /></label>
            <label>Vendor / contractor<input value={eventForm.vendorName} onChange={(event) => updateEventField('vendorName', event.target.value)} maxLength={160} /></label>
            <label>Cost (USD)<input type="number" min="0" step="0.01" value={eventForm.cost} onChange={(event) => updateEventField('cost', event.target.value)} /></label>
            <label>Condition before<input value={eventForm.conditionBefore} onChange={(event) => updateEventField('conditionBefore', event.target.value)} maxLength={80} placeholder="e.g. Damaged" /></label>
            <label>Condition after<input value={eventForm.conditionAfter} onChange={(event) => updateEventField('conditionAfter', event.target.value)} maxLength={80} placeholder="e.g. Repaired" /></label>
            <label className="full-span">Description<textarea rows="3" value={eventForm.description} onChange={(event) => updateEventField('description', event.target.value)} maxLength={4000} /></label>
            <label className="full-span">Notes<textarea rows="2" value={eventForm.notes} onChange={(event) => updateEventField('notes', event.target.value)} maxLength={4000} /></label>
          </div>
          <div className="form-actions"><button className="primary-btn" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Record history entry'}</button></div>
        </form>
      </section>

      <section className="panel">
        <div className="panel-header"><div><p className="eyebrow">Chronological record</p><h3>Property History</h3></div></div>
        {loading ? <p>Loading history…</p> : data.events.length ? (
          <div className="table-wrap"><table><thead><tr><th>Date</th><th>Type</th><th>Title</th><th>Location</th><th>Condition</th><th>Performed by</th><th>Cost</th></tr></thead>
            <tbody>{data.events.map((item) => <tr key={item.id}><td>{dateLabel(item.event_date)}</td><td>{item.event_type}</td><td><strong>{item.title}</strong><br /><span className="muted">{item.description}</span></td><td>{unitLabel(item.unit_id)}</td><td>{item.condition_before || '—'}{item.condition_after ? ` → ${item.condition_after}` : ''}</td><td>{item.performed_by || item.vendor_name || '—'}</td><td>{moneyLabel(item.cost)}</td></tr>)}</tbody></table></div>
        ) : <div className="empty-state"><strong>No property history entries yet</strong><p>Record inspections, repairs, renovations and condition changes as they happen.</p></div>}
      </section>

      <section className="panel">
        <div className="panel-header"><div><p className="eyebrow">Existing system records</p><h3>Occupancy and Maintenance History</h3><p>These sections are read from the existing lease and maintenance records.</p></div></div>
        <h4>Lease / occupancy records</h4>
        {data.occupancyHistory.length ? <div className="table-wrap"><table><thead><tr><th>Unit</th><th>Tenant</th><th>Start</th><th>End</th><th>Status</th></tr></thead><tbody>{data.occupancyHistory.map((lease) => <tr key={lease.id}><td>{unitLabel(lease.unit_id, lease.unit_number)}</td><td>{lease.tenant_name}</td><td>{dateLabel(lease.start_date)}</td><td>{dateLabel(lease.end_date)}</td><td>{lease.status}</td></tr>)}</tbody></table></div> : <p className="muted">No lease history is available.</p>}
        <h4>Maintenance records</h4>
        {data.maintenanceHistory.length ? <div className="table-wrap"><table><thead><tr><th>Date</th><th>Unit</th><th>Issue</th><th>Priority</th><th>Status</th><th>Technician</th></tr></thead><tbody>{data.maintenanceHistory.map((item) => <tr key={item.id}><td>{dateLabel(item.request_date || item.created_at)}</td><td>{unitLabel(item.unit_id, item.unit_number)}</td><td>{item.title}</td><td>{item.priority}</td><td>{item.status}</td><td>{item.assigned_technician || '—'}</td></tr>)}</tbody></table></div> : <p className="muted">No maintenance history is available.</p>}
      </section>
    </div>
  );
}
