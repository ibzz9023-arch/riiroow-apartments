import React, { useEffect, useState } from 'react';

const DEFAULT_SETTINGS = {
  widthInches: '0.75',
  heightInches: '0.75',
  maintainAspectRatio: true,
  stampUrl: null,
};

export default function DocumentBrandingSettings({ requestJson }) {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    requestJson('/api/admin/document-branding')
      .then((data) => {
        if (active) setSettings({
          widthInches: String(data.widthInches ?? 0.75),
          heightInches: String(data.heightInches ?? 0.75),
          maintainAspectRatio: data.maintainAspectRatio !== false,
          stampUrl: data.stampUrl || null,
        });
      })
      .catch((loadError) => { if (active) setError(loadError.message || 'Unable to load stamp settings.'); })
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
    event.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const body = new FormData();
      if (file) body.append('stamp', file);
      body.append('widthInches', settings.widthInches);
      body.append('heightInches', settings.heightInches);
      body.append('maintainAspectRatio', String(settings.maintainAspectRatio));
      const saved = await requestJson('/api/admin/document-branding', { method: 'PUT', body });
      setSettings({
        widthInches: String(saved.widthInches),
        heightInches: String(saved.heightInches),
        maintainAspectRatio: saved.maintainAspectRatio !== false,
        stampUrl: saved.stampUrl || null,
      });
      setFile(null);
      setMessage('Property stamp settings saved. Newly generated PDFs will use these settings.');
    } catch (saveError) {
      setError(saveError.message || 'Unable to save stamp settings.');
    } finally {
      setSaving(false);
    }
  };

  const preview = previewUrl || settings.stampUrl;

  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Administration</p>
          <h2>Document Branding</h2>
          <p className="muted">Upload and size the property-identification stamp used on the first page of newly generated PDFs.</p>
        </div>
      </div>
      {error ? <div className="notice error" role="alert">{error}</div> : null}
      {message ? <div className="notice success" role="status">{message}</div> : null}
      {loading ? <p>Loading stamp settings...</p> : (
        <form className="crud-form" onSubmit={save}>
          <div className="form-grid">
            <label className="field">
              <span>Upload or replace stamp (PNG, JPG, WebP · max 2 MB)</span>
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => setFile(event.target.files?.[0] || null)} />
            </label>
            <div className="field">
              <span>Width (inches)</span>
              <input type="number" min="0.1" max="3.5" step="0.05" required value={settings.widthInches} onChange={(event) => setSettings((current) => ({ ...current, widthInches: event.target.value }))} />
            </div>
            <div className="field">
              <span>Height (inches)</span>
              <input type="number" min="0.1" max="3.5" step="0.05" required value={settings.heightInches} onChange={(event) => setSettings((current) => ({ ...current, heightInches: event.target.value }))} />
            </div>
          </div>
          <label className="checkbox-row">
            <input type="checkbox" checked={settings.maintainAspectRatio} onChange={(event) => setSettings((current) => ({ ...current, maintainAspectRatio: event.target.checked }))} />
            Keep the original image proportions (recommended)
          </label>
          <div className="panel" style={{ marginTop: 16, background: 'var(--panel-alt)' }}>
            <p className="eyebrow">Stamp preview · first PDF page only</p>
            <div style={{ minHeight: 150, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
              {preview ? <img src={preview} alt="Property stamp preview" style={{ width: `min(100%, ${Math.max(10, Math.min(350, Number(settings.widthInches) * 96))}px)`, maxHeight: `${Math.max(10, Math.min(350, Number(settings.heightInches) * 96))}px`, objectFit: settings.maintainAspectRatio ? 'contain' : 'fill' }} /> : <p className="muted">Current stamp preview will appear here after settings are loaded.</p>}
            </div>
            <p className="muted">The faint Riiroow logo watermark remains separate and continues on every PDF page.</p>
          </div>
          <div className="form-actions">
            <button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save Stamp Settings'}</button>
          </div>
        </form>
      )}
    </section>
  );
}
