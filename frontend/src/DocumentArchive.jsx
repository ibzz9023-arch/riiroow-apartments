import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './DocumentArchive.css';

const formatSize = (value) => {
  const size = Number(value || 0);
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
};
const formatDate = (value) => value ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : '—';

export default function DocumentArchive({ requestJson, token, role }) {
  const [documents, setDocuments] = useState([]);
  const [leaseDocuments, setLeaseDocuments] = useState([]);
  const [linkedRecords, setLinkedRecords] = useState({ tenants: [], expenses: [] });
  const [propertyRecords, setPropertyRecords] = useState([]);
  const [evidenceFiles, setEvidenceFiles] = useState([]);
  const [archiveStats, setArchiveStats] = useState({ activeDocuments: 0, archivedDocuments: 0, olderVersions: 0 });
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState('');
  const [unitNumber, setUnitNumber] = useState('');
  const [tenantName, setTenantName] = useState('');
  const [uploadCategory, setUploadCategory] = useState('Other');
  const [versionOf, setVersionOf] = useState('');
  const [finalizingGenerated, setFinalizingGenerated] = useState(false);
  const [history, setHistory] = useState(null);
  const [activity, setActivity] = useState(null);
  const [historyTitle, setHistoryTitle] = useState('');
  const [historyDocumentId, setHistoryDocumentId] = useState('');
  const [aiAnalysis, setAiAnalysis] = useState(null);
  const [aiBusy, setAiBusy] = useState('');
  const requestJsonRef = useRef(requestJson);
  useEffect(() => { requestJsonRef.current = requestJson; }, [requestJson]);

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      const unitSearch = /^\d{1,6}$/.test(search.trim());
      if (category && !unitSearch) params.set('category', category);
      if (includeArchived) params.set('includeArchived', 'true');
      const linkedRecordsRequest = search.trim().length >= 2
        ? requestJsonRef.current(`/api/document-archive/linked-records?search=${encodeURIComponent(search.trim())}`)
        : Promise.resolve({ tenants: [], expenses: [] });
      const propertyRecordsRequest = unitSearch
        ? requestJsonRef.current('/api/document-archive/generated-records/')
        : Promise.resolve({ files: [] });
      const evidenceFilesRequest = unitSearch
        ? requestJsonRef.current('/api/document-archive/all-files')
        : Promise.resolve({ files: [] });
      const [data, linked, records, generated, evidence] = await Promise.all([
        requestJsonRef.current(`/api/document-archive?${params.toString()}`),
        requestJsonRef.current('/api/document-archive/linked-leases'),
        linkedRecordsRequest,
        propertyRecordsRequest,
        evidenceFilesRequest,
      ]);
      setDocuments(Array.isArray(data.documents) ? data.documents : []);
      setLeaseDocuments(Array.isArray(linked.documents) ? linked.documents : []);
      setLinkedRecords({
        tenants: Array.isArray(records.tenants) ? records.tenants : [],
        expenses: Array.isArray(records.expenses) ? records.expenses : [],
      });
      const term = search.trim().toLocaleLowerCase();
      const isUnitSearch = /^\d{1,6}$/.test(term);
      setPropertyRecords((Array.isArray(generated.files) ? generated.files : []).filter((item) =>
        isUnitSearch && String(item.unitNumber ?? '') === String(Number(term))
      ));
      setEvidenceFiles((Array.isArray(evidence.files) ? evidence.files : []).filter((item) =>
        isUnitSearch && String(item.unitNumber ?? '') === String(Number(term)) && !['archive', 'lease'].includes(item.source)
      ));
      setArchiveStats(data.stats || { activeDocuments: 0, archivedDocuments: 0, olderVersions: 0 });
      setCategories(Array.isArray(data.categories) ? data.categories : []);
    } catch (loadError) {
      setError(loadError.message || 'Unable to load the document archive.');
    } finally {
      setLoading(false);
    }
  }, [search, category, includeArchived]);

  useEffect(() => {
    const timer = window.setTimeout(() => loadDocuments(), 300);
    return () => window.clearTimeout(timer);
  }, [loadDocuments]);

  const stats = useMemo(() => ({
    total: archiveStats.activeDocuments,
    archived: archiveStats.archivedDocuments,
    versions: archiveStats.olderVersions,
  }), [archiveStats]);

  const resetForm = () => {
    setSelectedFile(null); setTitle(''); setDescription(''); setTags(''); setUnitNumber(''); setTenantName('');
    setUploadCategory('Other'); setVersionOf(''); setFinalizingGenerated(false);
    const input = document.getElementById('archive-document-file');
    if (input) input.value = '';
  };

  const submitUpload = async (event) => {
    event.preventDefault();
    if (!selectedFile || !title.trim()) {
      setError('Choose a document and enter its title.');
      return;
    }
    const payload = new FormData();
    payload.append('document', selectedFile);
    payload.append('title', title.trim());
    payload.append('category', uploadCategory);
    payload.append('description', description.trim());
    payload.append('tags', tags);
    payload.append('relatedUnitNumber', unitNumber.trim());
    payload.append('relatedTenantName', tenantName.trim());
    if (versionOf) payload.append('versionOf', versionOf);
    if (finalizingGenerated) payload.append('finalizeGenerated', 'true');
    const isNewVersion = Boolean(versionOf);
    setBusy(true); setError(''); setNotice('');
    try {
      await requestJson('/api/document-archive', { method: 'POST', body: payload });
      resetForm();
      setNotice(finalizingGenerated ? 'Final signed lease uploaded. It is now the active archive version and the tenant QR lease-review page will show this manually uploaded PDF. The earlier generated draft remains in version history.' : isNewVersion ? 'New document version saved. Previous versions remain available.' : 'Document uploaded to the private archive.');
      await loadDocuments();
    } catch (uploadError) {
      setError(uploadError.message || 'Unable to upload this document.');
    } finally {
      setBusy(false);
    }
  };

  const download = async (document, version = document.version) => {
    setError(''); setNotice('');
    try {
      const apiBaseUrl = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
      const response = await fetch(`${apiBaseUrl}/api/document-archive/${encodeURIComponent(document.id)}/download?version=${encodeURIComponent(version)}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || 'Unable to download this document.');
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = window.document.createElement('a');
      link.href = url;
      link.download = version === document.version ? document.originalName : `${document.title}-v${version}`;
      window.document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (downloadError) {
      setError(downloadError.message || 'Unable to download this document.');
    }
  };

  const downloadGeneratedRecord = async (record) => {
    setError('');
    try {
      const apiBaseUrl = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
      const response = await fetch(`${apiBaseUrl}${record.generatedUrl}?download=1`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || 'Unable to download this property record.');
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = window.document.createElement('a');
      link.href = url;
      link.download = record.originalName || 'Riiroow-property-record.pdf';
      window.document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (downloadError) {
      setError(downloadError.message || 'Unable to download this property record.');
    }
  };

  const downloadLeaseDocument = async (document) => {
    setError('');
    try {
      const apiBaseUrl = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
      const response = await fetch(`${apiBaseUrl}/api/leases/${encodeURIComponent(document.leaseId)}/documents/${encodeURIComponent(document.id)}/download`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || 'Unable to download this lease document.');
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = window.document.createElement('a');
      link.href = url;
      link.download = document.title;
      window.document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (downloadError) {
      setError(downloadError.message || 'Unable to download this lease document.');
    }
  };

  const permanentlyDeleteLeaseDocument = async (document) => {
    if (!window.confirm(
      `Permanently delete "${document.title}" from Unit ${document.unitNumber || '—'}? The stored file and its lease_documents record will be removed. This cannot be undone. Other lease records and signing history will remain unchanged.`
    )) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await requestJson(`/api/leases/${encodeURIComponent(document.leaseId)}/documents/${encodeURIComponent(document.id)}/file`, { method: 'DELETE' });
      setNotice(`"${document.title}" was permanently deleted from Existing lease documents.`);
      await loadDocuments();
    } catch (deleteError) {
      setError(deleteError.message || 'Unable to permanently delete this lease document.');
    } finally {
      setBusy(false);
    }
  };

  const openHistory = async (document) => {
    setHistoryTitle(document.title);
    setHistoryDocumentId(document.id);
    setHistory(null); setActivity(null); setError('');
    try {
      const [versions, events] = await Promise.all([
        requestJson(`/api/document-archive/${encodeURIComponent(document.id)}/versions`),
        requestJson(`/api/document-archive/${encodeURIComponent(document.id)}/activity`),
      ]);
      setHistory(versions.versions || []);
      setActivity(events.activity || []);
    } catch (historyError) {
      setError(historyError.message || 'Unable to load document history.');
    }
  };

  const analyzeDocument = async (document, source) => {
    const key = source + ':' + document.id;
    setAiBusy(key); setAiAnalysis(null); setError(''); setNotice('');
    try {
      const result = await requestJson('/api/document-archive/ai-analyze', {
        method: 'POST',
        body: { source, id: document.id, ...(source === 'archive' ? { version: document.version } : {}) },
      });
      setAiAnalysis(result);
    } catch (analysisError) {
      setError(analysisError.message || 'Unable to analyze this document.');
    } finally {
      setAiBusy('');
    }
  };

  const changeArchiveState = async (document) => {
    const action = document.archived ? 'restore' : 'archive';
    if (!window.confirm(document.archived
      ? `Restore "${document.title}" to the active archive?`
      : `Archive "${document.title}"? Its files will be retained and can be restored later.`)) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await requestJson(`/api/document-archive/${encodeURIComponent(document.id)}/${action}`, { method: 'POST', body: {} });
      setNotice(document.archived ? 'Document restored.' : 'Document archived. No file versions were deleted.');
      await loadDocuments();
    } catch (stateError) {
      setError(stateError.message || 'Unable to update this document.');
    } finally {
      setBusy(false);
    }
  };

  const permanentlyDelete = async (document) => {
    const versionCount = Number(document.versionCount || 1);
    if (!window.confirm(
      `Permanently delete "${document.title}" and all ${versionCount} stored version${versionCount === 1 ? '' : 's'}? This cannot be undone. Existing lease documents are not affected.`
    )) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await requestJson(`/api/document-archive/${encodeURIComponent(document.id)}`, { method: 'DELETE' });
      if (historyDocumentId === document.id) {
        setHistory(null); setActivity(null); setHistoryDocumentId('');
      }
      setNotice(`Document permanently deleted, including ${result.deletedVersions || versionCount} version${(result.deletedVersions || versionCount) === 1 ? '' : 's'}.`);
      await loadDocuments();
    } catch (deleteError) {
      setError(deleteError.message || 'Unable to permanently delete this document.');
    } finally {
      setBusy(false);
    }
  };

  const startNewVersion = (document) => {
    setVersionOf(document.id);
    setTitle(document.title);
    setDescription(document.description || '');
    setTags((document.tags || []).join(', '));
    setUnitNumber(document.relatedUnitNumber || '');
    setTenantName(document.relatedTenantName || '');
    setUploadCategory(document.category);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const startFinalReplacement = (document) => {
    setVersionOf(document.id);
    setFinalizingGenerated(true);
    setTitle(document.title);
    setDescription('Final manually uploaded signed lease. Supersedes the generated draft for tenant review.');
    setTags((document.tags || []).filter((tag) => tag !== 'draft').concat(['manually-uploaded-final', 'signed-final']).join(', '));
    setUnitNumber(document.relatedUnitNumber || '');
    setTenantName(document.relatedTenantName || '');
    setUploadCategory(document.category);
    setError(''); setNotice('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="document-archive-page">
      <section className="panel document-archive-intro">
        <div>
          <p className="eyebrow">Records & governance</p>
          <h2>Document & Records Management</h2>
          <p>One searchable, private archive for leases, tenant records, invoices, receipts, contracts, and property documents.</p>
        </div>
        <div className="document-archive-stats">
          <div><span>Active documents</span><strong>{stats.total}</strong></div>
          <div><span>Archived</span><strong>{stats.archived}</strong></div>
          <div><span>Older versions</span><strong>{stats.versions}</strong></div>
        </div>
      </section>


      <section className="panel">
        <div className="panel-header">
          <div><h3>{finalizingGenerated ? 'Upload final signed lease' : versionOf ? 'Upload a new version' : 'Add a document'}</h3><p>Private storage · PDF, JPG, or PNG · Maximum 10 MB per file{finalizingGenerated ? ' · Final lease must be PDF' : ''}</p></div>
          {versionOf ? <button type="button" className="secondary-btn" onClick={resetForm}>Cancel upload</button> : null}
        </div>
        <form className="document-archive-form" onSubmit={submitUpload}>
          <label>Document title<input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={160} required placeholder="e.g. Unit 204 signed lease" /></label>
          <label>Category<select value={uploadCategory} onChange={(event) => setUploadCategory(event.target.value)}>{categories.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
          <label>Related apartment / unit (optional)<input value={unitNumber} onChange={(event) => setUnitNumber(event.target.value)} maxLength={40} placeholder="e.g. 204" /></label>
          <label>Related tenant (optional)<input value={tenantName} onChange={(event) => setTenantName(event.target.value)} maxLength={160} placeholder="Tenant name" /></label>
          <label>Tags (comma separated)<input value={tags} onChange={(event) => setTags(event.target.value)} maxLength={500} placeholder="renewal, 2026, signed" /></label>
          <label className="document-archive-wide">Description (optional)<textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={2000} rows={3} placeholder="Add useful context for future searches." /></label>
          <label className="document-archive-wide">Select file<input id="archive-document-file" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={(event) => setSelectedFile(event.target.files?.[0] || null)} required /></label>
          {selectedFile ? <p className="document-archive-file-note">{selectedFile.name} · {formatSize(selectedFile.size)}</p> : null}
          <div className="document-archive-wide document-archive-actions"><button type="submit" className="primary-btn" disabled={busy}>{busy ? 'Saving…' : finalizingGenerated ? 'Publish final lease' : versionOf ? 'Save new version' : 'Upload document'}</button></div>
        </form>
      </section>

      <section className="panel">
        <div className="panel-header document-archive-toolbar">
          <div><h3>Archive & universal search</h3><p>Search documents and linked property records by tenant name, unit number, document title, filename, lease date, or record reference. Results remain subject to your role permissions.</p></div>
          <button type="button" className="secondary-btn" onClick={loadDocuments} disabled={loading}>Refresh</button>
        </div>
        <div className="document-archive-filters">
          <input aria-label="Search all property records" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search tenant, unit, document, lease date, or reference…" />
          <select aria-label="Filter by category" value={category} onChange={(event) => setCategory(event.target.value)}><option value="">All categories</option>{categories.map((item) => <option key={item} value={item}>{item}</option>)}</select>
          <label className="document-archive-check"><input type="checkbox" checked={includeArchived} onChange={(event) => setIncludeArchived(event.target.checked)} /> Include archived</label>
        </div>
        {error ? <p className="error-text" role="alert">{error}</p> : null}
        {notice ? <p className="document-archive-notice" role="status">{notice}</p> : null}
        {loading ? <p>Loading archive…</p> : documents.length ? (
          <div className="document-archive-list">
            {documents.map((document) => (
              <article className="document-archive-item" key={document.id}>
                <div className="document-archive-file-icon" aria-hidden="true">▤</div>
                <div className="document-archive-details">
                  <div className="document-archive-title-row"><h4>{document.title}</h4>{document.archived ? <span className="document-archive-badge">Archived</span> : null}</div>
                  <p>{document.category}{document.relatedUnitNumber ? ` · Unit ${document.relatedUnitNumber}` : ''}{document.relatedTenantName ? ` · ${document.relatedTenantName}` : ''} · v{document.version} · {formatSize(document.fileSize)}</p>
                  <p>{document.originalName} · Uploaded {formatDate(document.uploadedAt)}</p>
                  {document.description ? <p>{document.description}</p> : null}
                  {document.tags?.length ? <div className="document-archive-tags">{document.tags.map((tag) => <span key={tag}>{tag}</span>)}</div> : null}
                </div>
                <div className="document-archive-item-actions">
                  <button type="button" className="small-btn" onClick={() => download(document)}>{document.tags?.includes('generated-template') ? 'Download to edit' : 'Download'}</button>
                  <button type="button" className="small-btn" onClick={() => openHistory(document)}>History</button>
                  {!(role === 'manager' && ['Invoice', 'Receipt', 'Financial Record', 'Security Deposit'].includes(document.category)) ? <button type="button" className="small-btn" onClick={() => analyzeDocument(document, 'archive')} disabled={Boolean(aiBusy)}>{aiBusy === 'archive:' + document.id ? 'Analyzing…' : 'AI analysis'}</button> : null}
                  {!document.archived ? <button type="button" className="small-btn" onClick={() => startNewVersion(document)}>New version</button> : null}
                  {!document.archived && document.tags?.includes('generated-template') && document.category === 'Lease' && document.relatedUnitNumber && document.relatedTenantName ? (
                    <button type="button" className="small-btn" onClick={() => startFinalReplacement(document)}>Upload final signed lease</button>
                  ) : null}
                  <button type="button" className="small-btn" onClick={() => changeArchiveState(document)} disabled={busy}>{document.archived ? 'Restore' : 'Archive'}</button>
                  {(role === 'admin' || (role === 'manager' && document.tags?.includes('generated-template'))) ? (
                    <button type="button" className="small-btn danger" onClick={() => permanentlyDelete(document)} disabled={busy}>Delete</button>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        ) : <p className="document-archive-empty">No documents match these filters yet.</p>}
      </section>

      {search.trim().length >= 2 ? (
        <section className="panel">
          <div className="panel-header">
            <div><h3>Search existing Riiroow records</h3><p>Search results are read directly from their original modules. Former-tenant history is included where it remains linked to a tenant record; this search never copies or changes source records.</p>{role === 'manager' ? <p>Payment ledger and financial expense details remain restricted to Admin.</p> : null}</div>
            <span className="document-archive-badge">{linkedRecords.tenants.length} tenant matches</span>
          </div>
          {propertyRecords.length ? (
            <div className="document-archive-linked-records">
              <h4>All property record categories ({propertyRecords.length})</h4>
              {propertyRecords.map((record) => (
                <div className="document-archive-linked-record" key={record.generatedUrl}>
                  <div>
                    <strong>{record.title}</strong>
                    <p>{record.category} · Unit {record.unitNumber || '—'}{record.tenantName ? ' · ' + record.tenantName : ''} · {formatDate(record.uploadedAt)}</p>
                  </div>
                  <button type="button" className="small-btn" onClick={() => downloadGeneratedRecord(record)}>Download PDF</button>
                </div>
              ))}
            </div>
          ) : null}
          {evidenceFiles.length ? (
            <div className="document-archive-linked-records">
              <h4>Stored files & supporting evidence ({evidenceFiles.length})</h4>
              {evidenceFiles.map((file) => (
                <div className="document-archive-linked-record" key={file.source + ':' + file.id}>
                  <div>
                    <strong>{file.title}</strong>
                    <p>{file.category} · {file.mimeType} · {formatSize(file.fileSize)} · {formatDate(file.uploadedAt)}</p>
                    {file.tenantName ? <p>{file.tenantName}</p> : null}
                  </div>
                  <a className="small-btn" href={file.downloadUrl} target="_blank" rel="noreferrer">Download file</a>
                </div>
              ))}
            </div>
          ) : null}
          {linkedRecords.tenants.length ? linkedRecords.tenants.map((tenant) => (
            <article className="document-archive-linked-tenant" key={tenant.id}>
              <div className="document-archive-title-row">
                <h4>{tenant.name}</h4>
                <span className="document-archive-badge">Unit {tenant.unitNumber || '—'}</span>
                {tenant.status ? <span className="document-archive-badge">{tenant.status}</span> : null}
              </div>
              {tenant.phone ? <p className="document-archive-linked-meta">Phone: {tenant.phone}</p> : null}
              {tenant.records.length ? (
                <div className="document-archive-linked-records">
                  {tenant.records.map((record) => (
                    <div className="document-archive-linked-record" key={record.type + record.id}>
                      <div>
                        <strong>{record.title}</strong>
                        <p>{record.type} · {formatDate(record.date)}{record.status ? ' · ' + record.status : ''}</p>
                        {record.details ? <p>{record.details}</p> : null}
                      </div>
                      <span className="document-archive-badge">Linked record</span>
                    </div>
                  ))}
                </div>
              ) : <p className="document-archive-empty">No linked leases, payments, maintenance, inspections or handovers were found for this tenant.</p>}
            </article>
          )) : <p className="document-archive-empty">No tenant or unit matches. Try a tenant name or unit number.</p>}
          {linkedRecords.expenses.length ? (
            <div className="document-archive-linked-records">
              <h4>Matching property expenses</h4>
              {linkedRecords.expenses.map((expense) => (
                <div className="document-archive-linked-record" key={expense.id}>
                  <div><strong>{expense.title}</strong><p>{formatDate(expense.date)}{expense.status ? ' · ' + expense.status : ''}</p><p>{expense.details}</p></div>
                  <span className="document-archive-badge">Financial record</span>
                </div>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      <section className="panel">
        <div className="panel-header">
          <div><h3>Existing lease documents</h3><p>Documents already attached to leases appear here automatically. They remain stored in the original lease archive.</p></div>
          <span className="document-archive-badge">{leaseDocuments.length} files</span>
        </div>
        {leaseDocuments.length ? (
          <div className="document-archive-list">
            {leaseDocuments
              .filter((item) => {
                const term = search.trim().toLocaleLowerCase();
                if (!term) return true;
                return [item.title, item.tenantName, item.unitNumber, item.category].join(' ').toLocaleLowerCase().includes(term);
              })
              .map((item) => (
                <article className="document-archive-item" key={item.id}>
                  <div className="document-archive-file-icon" aria-hidden="true">▤</div>
                  <div className="document-archive-details">
                    <div className="document-archive-title-row"><h4>{item.title}</h4><span className="document-archive-badge">Existing lease file</span></div>
                    <p>{item.category} · Unit {item.unitNumber || '—'}{item.tenantName ? ` · ${item.tenantName}` : ''} · {formatSize(item.fileSize)}</p>
                    <p>Uploaded {formatDate(item.uploadedAt)}</p>
                  </div>
                  <div className="document-archive-item-actions">
                    <button type="button" className="small-btn" onClick={() => downloadLeaseDocument(item)}>Download</button>
                    <button type="button" className="small-btn" onClick={() => analyzeDocument(item, 'lease')} disabled={Boolean(aiBusy)}>{aiBusy === 'lease:' + item.id ? 'Analyzing…' : 'AI analysis'}</button>
                    {['admin', 'manager'].includes(role) && !(role === 'manager' && item.documentType === 'signed_lease') ? (
                      <button type="button" className="small-btn danger" onClick={() => permanentlyDeleteLeaseDocument(item)} disabled={busy}>Delete</button>
                    ) : null}
                  </div>
                </article>
              ))}
          </div>
        ) : <p className="document-archive-empty">No lease documents have been uploaded yet.</p>}
      </section>

      {aiAnalysis ? (
        <section className="panel document-archive-ai-result" aria-live="polite">
          <div className="panel-header">
            <div><p className="eyebrow">OpenAI · Private document review</p><h3>{aiAnalysis.document?.title || 'Document analysis'}</h3><p>Processed {formatDate(aiAnalysis.processedAt)} · Confidence: {aiAnalysis.analysis?.confidence || 'Not stated'}</p></div>
            <button type="button" className="secondary-btn" onClick={() => setAiAnalysis(null)}>Close</button>
          </div>
          <p className="document-archive-ai-summary">{aiAnalysis.analysis?.summary || 'No summary was returned.'}</p>
          <div className="document-archive-ai-grid">
            {['documentType', 'parties', 'unit', 'dates', 'amounts', 'keyTerms', 'obligations', 'potentialIssues', 'missingInformation'].map((field) => {
              const value = aiAnalysis.analysis?.[field];
              if (value === undefined || value === null || value === '' || (Array.isArray(value) && !value.length)) return null;
              const label = field.replace(/[A-Z]/g, (letter) => ' ' + letter).replace(/^./, (letter) => letter.toUpperCase());
              return <div className="document-archive-ai-field" key={field}><h4>{label}</h4>{Array.isArray(value) ? <ul>{value.map((item, index) => <li key={index}>{typeof item === 'string' ? item : JSON.stringify(item)}</li>)}</ul> : <p>{typeof value === 'string' ? value : JSON.stringify(value)}</p>}</div>;
            })}
          </div>
          {aiAnalysis.analysis?.disclaimer ? <p className="document-archive-ai-disclaimer">{aiAnalysis.analysis.disclaimer}</p> : null}
          <p className="document-archive-ai-disclaimer">AI output may contain errors. Verify all names, dates, amounts, and legal terms against the original document. Analysis is temporary and is not saved to Riiroow records.</p>
        </section>
      ) : null}

      {history !== null ? (
        <section className="panel document-archive-history">
          <div className="panel-header"><div><h3>History: {historyTitle}</h3><p>Previous versions and recorded management activity.</p></div><button type="button" className="secondary-btn" onClick={() => { setHistory(null); setActivity(null); setHistoryDocumentId(''); }}>Close</button></div>
          <h4>Versions</h4>
          {history.length ? history.map((item) => <div className="document-archive-history-row" key={item.id}><span>Version {item.version} · {item.originalName} · {formatSize(item.fileSize)} · {formatDate(item.uploadedAt)}</span><button type="button" className="small-btn" onClick={() => download({ id: historyDocumentId, title: historyTitle, originalName: item.originalName, version: item.version })}>Download</button></div>) : <p>No version history.</p>}
          <h4>Activity</h4>
          {activity?.length ? activity.map((item) => <div className="document-archive-history-row" key={item.id}><span>{item.action.replaceAll('_', ' ')} · {item.actor_name || item.actor_role} ({item.actor_role}) · {formatDate(item.created_at)}</span></div>) : <p>No activity recorded.</p>}
        </section>
      ) : null}
    </div>
  );
}
