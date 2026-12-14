import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './PropertyDocumentVault.css';

const dateLabel = (value) => value ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium' }).format(new Date(value)) : '—';
const sizeLabel = (value) => { const n = Number(value || 0); return n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB'; };

export default function PropertyDocumentVault({ requestJson, token, role }) {
  const requestJsonRef = useRef(requestJson);
  requestJsonRef.current = requestJson;
  const [documents, setDocuments] = useState([]);
  const [leaseDocuments, setLeaseDocuments] = useState([]);
  const [moduleFiles, setModuleFiles] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selectedPath, setSelectedPath] = useState(['All files']);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Other');
  const [unit, setUnit] = useState('');
  const [tenant, setTenant] = useState('');
  const [description, setDescription] = useState('');
  const [preview, setPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [allFiles, generatedRecords] = await Promise.all([
        requestJsonRef.current('/api/document-archive/all-files'),
        requestJsonRef.current('/api/document-archive/generated-records'),
      ]);
      setDocuments([]);
      setLeaseDocuments([]);
      setCategories(Array.isArray(allFiles.categories) ? allFiles.categories : []);
      setModuleFiles([
        ...(Array.isArray(allFiles.files) ? allFiles.files : []),
        ...(Array.isArray(generatedRecords.files) ? generatedRecords.files : []),
      ]);
    } catch (e) { setError(e.message || 'Unable to load Property Document Vault.'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => () => { if (preview?.url) URL.revokeObjectURL(preview.url); }, [preview]);

  const folders = useMemo(() => {
    const result = new Map();
    for (const name of categories) result.set(name, new Map());
    for (const doc of documents) {
      const cat = doc.category || 'Other';
      if (!result.has(cat)) result.set(cat, new Map());
      const unitName = doc.relatedUnitNumber ? 'Unit ' + doc.relatedUnitNumber : 'General';
      const tenantName = doc.relatedTenantName || '';
      if (!result.get(cat).has(unitName)) result.get(cat).set(unitName, new Set());
      if (tenantName) result.get(cat).get(unitName).add(tenantName);
    }
    if (!result.has('Lease documents')) result.set('Lease documents', new Map());
    for (const doc of moduleFiles) {
      const cat = doc.category || 'Other files';
      if (!result.has(cat)) result.set(cat, new Map());
      const unitName = doc.unitNumber ? 'Unit ' + doc.unitNumber : 'General';
      if (!result.get(cat).has(unitName)) result.get(cat).set(unitName, new Set());
      if (doc.tenantName) result.get(cat).get(unitName).add(doc.tenantName);
    }
    for (const doc of leaseDocuments) {
      const unitName = doc.unitNumber ? 'Unit ' + doc.unitNumber : 'General';
      if (!result.get('Lease documents').has(unitName)) result.get('Lease documents').set(unitName, new Set());
      if (doc.tenantName) result.get('Lease documents').get(unitName).add(doc.tenantName);
    }
    return result;
  }, [categories, documents, leaseDocuments, moduleFiles]);

  const visibleFiles = useMemo(() => {
    const [folder, unitFolder, tenantFolder] = selectedPath;
    const term = search.trim().toLowerCase();
    const matches = (item) => !term || [item.title, item.originalName, item.category, item.relatedTenantName, item.relatedUnitNumber, item.tenantName, item.unitNumber].join(' ').toLowerCase().includes(term);
    const archivedFiles = documents.filter((d) => {
      if (!matches(d)) return false;
      if (folder !== 'All files' && d.category !== folder) return false;
      if (unitFolder && ('Unit ' + (d.relatedUnitNumber || 'General')) !== unitFolder) return false;
      if (tenantFolder && (d.relatedTenantName || '') !== tenantFolder) return false;
      return true;
    }).map((d) => ({ ...d, source: 'archive' }));
    const linkedModuleFiles = moduleFiles.filter((d) => {
      if (!matches(d)) return false;
      if (folder !== 'All files' && folder !== d.category) return false;
      if (unitFolder && ('Unit ' + (d.unitNumber || 'General')) !== unitFolder) return false;
      if (tenantFolder && (d.tenantName || '') !== tenantFolder) return false;
      return true;
    }).map((d) => ({ ...d, source: d.source || 'module' }));
    const leaseFiles = leaseDocuments.filter((d) => {
      if (!matches(d)) return false;
      if (folder !== 'All files' && folder !== 'Lease documents') return false;
      if (unitFolder && ('Unit ' + (d.unitNumber || 'General')) !== unitFolder) return false;
      if (tenantFolder && (d.tenantName || '') !== tenantFolder) return false;
      return true;
    }).map((d) => ({ ...d, source: 'lease' }));
    return [...archivedFiles, ...leaseFiles, ...linkedModuleFiles].sort((a, b) => new Date(b.uploadedAt || 0) - new Date(a.uploadedAt || 0));
  }, [documents, leaseDocuments, moduleFiles, selectedPath, search]);

  const getFileResponse = async (item, action) => {
    if (item.previewUrl || item.downloadUrl) return (await fetch(action === 'preview' ? item.previewUrl : item.downloadUrl)).blob();
    const api = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
    if (item.generatedUrl) {
      const response = await fetch(api + item.generatedUrl + (action === 'download' ? '?download=1' : ''), { headers: token ? { Authorization: 'Bearer ' + token } : {} });
      if (!response.ok) { const data = await response.json().catch(() => ({})); throw new Error(data.error || 'Unable to generate this record PDF.'); }
      return response.blob();
    }
    const path = item.source === 'lease'
      ? `/api/leases/${encodeURIComponent(item.leaseId)}/documents/${encodeURIComponent(item.id)}/${action === 'preview' ? 'file' : 'download'}`
      : `/api/document-archive/${encodeURIComponent(item.documentGroupId || item.id)}/download?version=${encodeURIComponent(item.version)}${action === 'preview' ? '&inline=true' : ''}`;
    const response = await fetch(api + path, { headers: token ? { Authorization: 'Bearer ' + token } : {} });
    if (!response.ok) { const data = await response.json().catch(() => ({})); throw new Error(data.error || (action === 'preview' ? 'Preview failed.' : 'Download failed.')); }
    return response.blob();
  };

  const download = async (item) => {
    try {
      if (item.downloadUrl) {
        const anchor = document.createElement('a'); anchor.href = item.downloadUrl; anchor.target = '_blank'; anchor.rel = 'noopener';
        document.body.appendChild(anchor); anchor.click(); anchor.remove(); return;
      }
      const url = URL.createObjectURL(await getFileResponse(item, 'download'));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = item.originalName || item.title;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) { setError(e.message || 'Unable to download file.'); }
  };

  const openPreview = async (item) => {
    setPreviewLoading(true);
    setError('');
    const mime = String(item.mimeType || '').toLowerCase();
    const kind = mime.startsWith('image/') ? 'image' : mime.startsWith('video/') ? 'video' : mime.startsWith('audio/') ? 'audio' : 'pdf';
    try {
      if (item.previewUrl) {
        setPreview({ url: item.previewUrl, title: item.title || item.originalName || (kind === 'audio' ? 'Voice recording' : kind + ' preview'), kind, external: true });
      } else {
        const blob = await getFileResponse(item, 'preview');
        const actualKind = blob.type.startsWith('image/') ? 'image' : blob.type.startsWith('video/') ? 'video' : blob.type.startsWith('audio/') ? 'audio' : blob.type === 'application/pdf' ? 'pdf' : 'unknown';
        if (actualKind !== kind) throw new Error('The file type does not match the stored attachment information.');
        setPreview({ url: URL.createObjectURL(blob), title: item.title || item.originalName || (kind === 'audio' ? 'Voice recording' : kind + ' preview'), kind });
      }
    } catch (e) { setError(e.message || 'Unable to open file preview.'); }
    finally { setPreviewLoading(false); }
  };

  const deleteFile = async (item) => {
    if (item.generated) {
      setError('Generated record PDFs cannot be deleted from the Vault; the underlying record is retained.');
      return;
    }
    const label = item.title || item.originalName || 'this file';
    setBusy(true); setError('');
    try {
      if (item.source !== 'archive' || !item.documentGroupId) {
        setError('This file is managed by its original property module and cannot be deleted from the Vault.');
        return;
      }
      await requestJsonRef.current('/api/document-archive/' + encodeURIComponent(item.documentGroupId), { method: 'DELETE' });
      if (preview?.title === label) setPreview(null);
      await load();
    } catch (e) {
      setError(e.message || 'Unable to delete this file.');
    } finally {
      setBusy(false);
    }
  };

  const upload = async (event) => {
    event.preventDefault();
    if (!file || !title.trim()) return;
    const body = new FormData();
    body.append('document', file); body.append('title', title.trim()); body.append('category', category);
    body.append('relatedUnitNumber', unit.trim()); body.append('relatedTenantName', tenant.trim()); body.append('description', description.trim());
    setBusy(true); setError('');
    try {
      await requestJsonRef.current('/api/document-archive', { method: 'POST', body });
      setFile(null); setTitle(''); setUnit(''); setTenant(''); setDescription('');
      event.target.reset(); await load();
    } catch (e) { setError(e.message || 'Upload failed.'); }
    finally { setBusy(false); }
  };

  return <div className="property-vault">
    <section className="panel">
      <div className="panel-header"><div><p className="eyebrow">Property files</p><h2>Property Document Vault</h2><p>Browse all stored property files, including every archive version and attachments from leases, tenants, maintenance, inspections and handovers. Files remain in their original private storage locations.</p></div><button className="secondary-btn" onClick={() => void load()} disabled={loading}>Refresh</button></div>
      <div className="property-vault-toolbar"><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search files, tenants, units…" aria-label="Search vault" /><span>{visibleFiles.length} files</span></div>
      {error ? <p className="error-text" role="alert">{error}</p> : null}
      <div className="property-vault-layout">
        <aside className="property-vault-folders">
          <button className={selectedPath[0] === 'All files' ? 'active' : ''} onClick={() => setSelectedPath(['All files'])}>▣ All files</button>
          {[...folders.entries()].map(([folder, units]) => <div key={folder}>
            <button className={selectedPath[0] === folder && !selectedPath[1] ? 'active' : ''} onClick={() => setSelectedPath([folder])}>📁 {folder}</button>
            {[...units.entries()].map(([unitName, tenants]) => <div className="property-vault-subfolder" key={folder + unitName}>
              <button className={selectedPath[0] === folder && selectedPath[1] === unitName && !selectedPath[2] ? 'active' : ''} onClick={() => setSelectedPath([folder, unitName])}>📂 {unitName}</button>
              {[...tenants].sort().map((name) => <button className={'property-vault-tenant ' + (selectedPath[0] === folder && selectedPath[1] === unitName && selectedPath[2] === name ? 'active' : '')} key={name} onClick={() => setSelectedPath([folder, unitName, name])}>👤 {name}</button>)}
            </div>)}
          </div>)}
        </aside>
        <section className="property-vault-files">
          <div className="property-vault-breadcrumb">{selectedPath.join(' / ')}</div>
          {loading ? <p>Loading files…</p> : visibleFiles.length ? visibleFiles.map((item) => <article className="property-vault-file" key={item.source + item.id}>
            <span className="property-vault-file-icon">{item.mimeType === 'application/pdf' ? '📕' : String(item.mimeType || '').startsWith('video/') ? '🎞️' : String(item.mimeType || '').startsWith('audio/') ? '🎙️' : '🖼️'}</span>
            <div><strong>{item.title || item.originalName}</strong><p>{item.category || 'Lease document'} · {item.originalName || item.title} · {item.generated ? 'Generated from saved records' : Number(item.fileSize) === 0 ? 'Empty original file (0 B)' : sizeLabel(item.fileSize)} · {dateLabel(item.uploadedAt)}{item.archived ? ' · Archived' : ''}</p></div>
            {['application/pdf'].includes(item.mimeType) || String(item.mimeType || '').startsWith('image/') || String(item.mimeType || '').startsWith('video/') || String(item.mimeType || '').startsWith('audio/') ? <button className="small-btn" onClick={() => void openPreview(item)} disabled={previewLoading}>{previewLoading ? 'Opening…' : String(item.mimeType || '').startsWith('video/') ? 'Open video' : String(item.mimeType || '').startsWith('audio/') ? 'Play voice' : String(item.mimeType || '').startsWith('image/') ? 'Open image' : 'Open PDF'}</button> : null}
            <button className="small-btn" onClick={() => void download(item)}>Download</button>
            {!item.generated && item.source === 'archive' && (String(role || '').toLowerCase() === 'admin') ? <button className="small-btn property-vault-delete-btn" onClick={() => { if (window.confirm(`Permanently delete "${item.title || item.originalName}" and every saved version? This cannot be undone.`)) void deleteFile(item); }} disabled={busy || loading}>Delete</button> : null}
          </article>) : <p className="document-archive-empty">This folder is empty.</p>}
        </section>
      </div>
    </section>
    {preview ? <div className="property-vault-preview-backdrop" role="presentation" onClick={() => setPreview(null)}>
      <section className="property-vault-preview" role="dialog" aria-modal="true" aria-label={preview.title} onClick={(event) => event.stopPropagation()}>
        <header><strong>{preview.title}</strong><button type="button" className="secondary-btn" onClick={() => setPreview(null)}>Close</button></header>
        {preview.kind === 'image' ? <div className="property-vault-image-preview"><img src={preview.url} alt={preview.title} /></div> : preview.kind === 'video' ? <div className="property-vault-image-preview"><video src={preview.url} controls playsInline /></div> : preview.kind === 'audio' ? <div className="property-vault-audio-preview"><audio src={preview.url} controls /></div> : <iframe title={preview.title} src={preview.url} />}
      </section>
    </div> : null}
    {role === 'admin' || role === 'manager' ? <section className="panel">
      <h3>Upload a file</h3><p className="muted">The folder location is generated from the selected category, unit and tenant metadata. PDF, JPG and PNG files up to 10 MB are supported.</p>
      <form className="document-archive-form" onSubmit={upload}>
        <label>File title<input value={title} onChange={(e) => setTitle(e.target.value)} required /></label>
        <label>Folder / category<select value={category} onChange={(e) => setCategory(e.target.value)}>{categories.map((name) => <option key={name}>{name}</option>)}</select></label>
        <label>Unit subfolder<input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="e.g. 101" /></label>
        <label>Tenant subfolder<input value={tenant} onChange={(e) => setTenant(e.target.value)} placeholder="Tenant name (optional)" /></label>
        <label className="document-archive-wide">Description<input value={description} onChange={(e) => setDescription(e.target.value)} /></label>
        <label className="document-archive-wide">Choose file<input type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={(e) => setFile(e.target.files?.[0] || null)} required /></label>
        <div className="document-archive-wide"><button className="primary-btn" disabled={busy}>{busy ? 'Uploading…' : 'Upload to Vault'}</button></div>
      </form>
    </section> : null}
  </div>;
}
