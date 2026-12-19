import React, { useEffect, useState } from 'react';

const DEFAULT_SETTINGS = { widthInches: '0.75', heightInches: '0.75', maintainAspectRatio: true, page: 'first', horizontalPosition: 'right', verticalPosition: 'bottom', stampUrl: null };
const placementOptions = {
  page: [['first', 'First page'], ['last', 'Last page'], ['all', 'Every page']],
  horizontalPosition: [['left', 'Left'], ['center', 'Center'], ['right', 'Right']],
  verticalPosition: [['top', 'Top'], ['center', 'Center'], ['bottom', 'Bottom']],
};
export default function DocumentBrandingSettings({ requestJson }) {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS), [file, setFile] = useState(null), [previewUrl, setPreviewUrl] = useState(null);
  const [loading, setLoading] = useState(true), [saving, setSaving] = useState(false), [deleting, setDeleting] = useState(false), [error, setError] = useState(''), [message, setMessage] = useState('');
  useEffect(() => {
    let active = true;
    requestJson('/api/admin/document-branding').then((data) => { if (active) setSettings({ ...DEFAULT_SETTINGS, ...data, widthInches: String(data.widthInches ?? 0.75), heightInches: String(data.heightInches ?? 0.75), stampUrl: data.stampUrl || null }); })
      .catch((e) => { if (active) setError(e.message || 'Unable to load stamp settings.'); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [requestJson]);
  useEffect(() => { if (!file) { setPreviewUrl(null); return undefined; } const url = URL.createObjectURL(file); setPreviewUrl(url); return () => URL.revokeObjectURL(url); }, [file]);
  const save = async (event) => {
    event.preventDefault(); setSaving(true); setError(''); setMessage('');
    try {
      const body = new FormData(); if (file) body.append('stamp', file);
      ['widthInches', 'heightInches', 'maintainAspectRatio', 'page', 'horizontalPosition', 'verticalPosition'].forEach((key) => body.append(key, String(settings[key])));
      const saved = await requestJson('/api/admin/document-branding', { method: 'PUT', body });
      setSettings({ ...DEFAULT_SETTINGS, ...saved, widthInches: String(saved.widthInches), heightInches: String(saved.heightInches), stampUrl: saved.stampUrl || null });
      setFile(null); setMessage('Admin stamp settings saved. Newly generated PDFs will use this placement.');
    } catch (e) { setError(e.message || 'Unable to save stamp settings.'); } finally { setSaving(false); }
  };
  const deleteSavedStamp = async () => { if (!settings.stampUrl || !window.confirm('Delete the saved Riiroow property stamp? Newly generated PDFs will use the bundled default stamp.')) return; setDeleting(true); setError(''); setMessage(''); try { const updated = await requestJson('/api/admin/document-branding', { method: 'DELETE' }); setSettings((current) => ({ ...current, stampUrl: updated.stampUrl || null })); setFile(null); setMessage('Saved property stamp deleted. The bundled default Riiroow stamp will be used on new PDFs.'); } catch (e) { setError(e.message || 'Unable to delete the saved property stamp.'); } finally { setDeleting(false); } };
  const preview = previewUrl || settings.stampUrl;
  return <section className="panel">
    <div className="panel-header"><div><p className="eyebrow">Administration</p><h2>Document Branding</h2><p className="muted">Customize the property seal's size, page, and position on generated PDFs.</p></div></div>
    {error ? <div className="notice error" role="alert">{error}</div> : null}{message ? <div className="notice success" role="status">{message}</div> : null}
    {loading ? <p>Loading stamp settings...</p> : <form className="crud-form" onSubmit={save}>
      <div className="form-grid">
        <label className="field"><span>Upload or replace stamp (PNG, JPG, WebP · max 2 MB)</span><input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setFile(e.target.files?.[0] || null)} /></label>
        <label className="field"><span>Width (inches)</span><input type="number" min="0.1" max="3.5" step="0.05" required value={settings.widthInches} onChange={(e) => setSettings((s) => ({ ...s, widthInches: e.target.value }))} /></label>
        <label className="field"><span>Height (inches)</span><input type="number" min="0.1" max="3.5" step="0.05" required value={settings.heightInches} onChange={(e) => setSettings((s) => ({ ...s, heightInches: e.target.value }))} /></label>
        {Object.entries(placementOptions).map(([key, options]) => <label className="field" key={key}><span>{key === 'page' ? 'Apply stamp to' : key === 'horizontalPosition' ? 'Horizontal position' : 'Vertical position'}</span><select value={settings[key]} onChange={(e) => setSettings((s) => ({ ...s, [key]: e.target.value }))}>{options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>)}
      </div>
      <label className="checkbox-row"><input type="checkbox" checked={settings.maintainAspectRatio} onChange={(e) => setSettings((s) => ({ ...s, maintainAspectRatio: e.target.checked }))} />Keep original image proportions (recommended)</label>
      <div className="panel" style={{ marginTop: 16, background: 'var(--panel-alt)' }}><p className="eyebrow">Property seal preview</p><div style={{ minHeight: 150, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>{preview ? <img src={preview} alt="Property stamp preview" style={{ width: `min(100%, ${Math.max(10, Math.min(350, Number(settings.widthInches) * 96))}px)`, maxHeight: `${Math.max(10, Math.min(350, Number(settings.heightInches) * 96))}px`, objectFit: settings.maintainAspectRatio ? 'contain' : 'fill' }} /> : <p className="muted">Current stamp preview appears after settings load.</p>}</div><p className="muted">The faint Riiroow logo watermark remains separate and continues on every PDF page.</p></div>
      <div className="form-actions"><button type="submit" disabled={saving || deleting}>{saving ? 'Saving...' : 'Save Stamp Settings'}</button>{settings.stampUrl ? <button type="button" className="secondary-button" disabled={saving || deleting} onClick={deleteSavedStamp}>{deleting ? 'Deleting...' : 'Delete Saved Stamp'}</button> : null}</div>
    </form>}
  </section>;
}
