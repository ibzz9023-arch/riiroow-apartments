import React, { useEffect, useState } from 'react';

const DEFAULTS = { widthInches: '0.75', heightInches: '0.75', maintainAspectRatio: true, stampUrl: null };

export default function ManagerStampSettings({ requestJson }) {
  const [settings, setSettings] = useState(DEFAULTS);
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    requestJson('/api/manager/document-stamp').then((data) => {
      if (active) setSettings({ widthInches: String(data.widthInches ?? 0.75), heightInches: String(data.heightInches ?? 0.75), maintainAspectRatio: data.maintainAspectRatio !== false, stampUrl: data.stampUrl || null });
    }).catch((e) => { if (active) setError(e.message || 'Unable to load company stamp settings.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [requestJson]);

  useEffect(() => {
    if (!file) { setPreviewUrl(null); return undefined; }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const save = async (event) => {
    event.preventDefault(); setSaving(true); setError(''); setMessage('');
    try {
      const body = new FormData();
      if (file) body.append('stamp', file);
      body.append('widthInches', settings.widthInches);
      body.append('heightInches', settings.heightInches);
      body.append('maintainAspectRatio', String(settings.maintainAspectRatio));
      const saved = await requestJson('/api/manager/document-stamp', { method: 'PUT', body });
      setSettings({ widthInches: String(saved.widthInches), heightInches: String(saved.heightInches), maintainAspectRatio: saved.maintainAspectRatio !== false, stampUrl: saved.stampUrl || null });
      setFile(null); setMessage('Company stamp saved. It will appear on the last page of newly generated PDFs.');
    } catch (e) { setError(e.message || 'Unable to save company stamp.'); }
    finally { setSaving(false); }
  };

  const deleteSavedStamp = async () => {
    if (!settings.stampUrl || !window.confirm('Delete the saved Manager company stamp?')) return;
    setDeleting(true); setError(''); setMessage('');
    try {
      const updated = await requestJson('/api/manager/document-stamp', { method: 'DELETE' });
      setSettings((current) => ({ ...current, stampUrl: updated.stampUrl || null }));
      setFile(null);
      setMessage('Saved company stamp deleted. It will no longer appear on newly generated PDFs.');
    } catch (deleteError) {
      setError(deleteError.message || 'Unable to delete the saved company stamp.');
    } finally {
      setDeleting(false);
    }
  };

  const preview = previewUrl || settings.stampUrl;
  return <section className="panel">
    <div className="panel-header"><div><p className="eyebrow">Manager settings</p><h2>Company Document Stamp</h2>
      <p className="muted">Upload your management company's official stamp. It will appear on the final page of newly generated PDFs.</p></div></div>
    {error ? <div className="notice error" role="alert">{error}</div> : null}
    {message ? <div className="notice success" role="status">{message}</div> : null}
    {loading ? <p>Loading company stamp settings...</p> : <form className="crud-form" onSubmit={save}>
      <div className="form-grid">
        <label className="field"><span>Upload or replace stamp (PNG, JPG, WebP · max 2 MB)</span>
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setFile(e.target.files?.[0] || null)} /></label>
        <label className="field"><span>Width (inches)</span><input type="number" min="0.1" max="3.5" step="0.05" required value={settings.widthInches} onChange={(e) => setSettings((s) => ({ ...s, widthInches: e.target.value }))} /></label>
        <label className="field"><span>Height (inches)</span><input type="number" min="0.1" max="3.5" step="0.05" required value={settings.heightInches} onChange={(e) => setSettings((s) => ({ ...s, heightInches: e.target.value }))} /></label>
      </div>
      <label className="checkbox-row"><input type="checkbox" checked={settings.maintainAspectRatio} onChange={(e) => setSettings((s) => ({ ...s, maintainAspectRatio: e.target.checked }))} />Keep original image proportions (recommended)</label>
      <div className="panel" style={{ marginTop: 16, background: 'var(--panel-alt)' }}>
        <p className="eyebrow">Stamp preview · final PDF page</p>
        <div style={{ minHeight: 150, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          {preview ? <img src={preview} alt="Manager company stamp preview" style={{ width: `min(100%, ${Math.max(10, Math.min(350, Number(settings.widthInches) * 96))}px)`, maxHeight: `${Math.max(10, Math.min(350, Number(settings.heightInches) * 96))}px`, objectFit: settings.maintainAspectRatio ? 'contain' : 'fill' }} /> : <p className="muted">Upload a company stamp to preview it here.</p>}
        </div>
        <p className="muted">The Riiroow property stamp remains on page one, and the faint Riiroow logo watermark remains on every page.</p>
      </div>
      <div className="form-actions">
        <button type="submit" disabled={saving || deleting}>{saving ? 'Saving...' : 'Save Company Stamp'}</button>
        {settings.stampUrl ? <button type="button" className="secondary-button" disabled={saving || deleting} onClick={deleteSavedStamp}>{deleting ? 'Deleting...' : 'Delete Saved Stamp'}</button> : null}
      </div>
    </form>}
  </section>;
}
