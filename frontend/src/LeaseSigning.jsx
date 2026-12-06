import React, { useEffect, useRef, useState } from 'react';

const canvasWidth = 1400;
const canvasHeight = 420;

export default function LeaseSigning({ lease, requestJson, onCompleted, tenantAccessToken = '', unitNumber = '' }) {
  const [open, setOpen] = useState(Boolean(tenantAccessToken));
  const [session, setSession] = useState(null);
  const [tenantLease, setTenantLease] = useState(null);
  const [sourceDocument, setSourceDocument] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [documentLoading, setDocumentLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [hasInk, setHasInk] = useState(false);
  const canvasRef = useRef(null);
  const strokesRef = useRef([]);
  const activeStrokeRef = useRef(null);
  const drawingRef = useRef(false);
  const activePointerIdRef = useRef(null);

  const isTenantFlow = Boolean(tenantAccessToken);
  const displayLease = lease || tenantLease || {};
  const signerType = isTenantFlow ? 'tenant' : 'manager';
  const signerName = signerType === 'tenant' ? session?.tenantName : 'Authorized manager';

  useEffect(() => {
    if (!open || (!tenantAccessToken && !lease?.id)) return;
    let active = true;
    setLoading(true);
    setError('');
    const endpoint = isTenantFlow
      ? `/api/public/qr/${encodeURIComponent(unitNumber)}/lease-signing`
      : `/api/leases/${encodeURIComponent(lease.id)}/signing/start`;
    requestJson(endpoint, {
      method: isTenantFlow ? 'GET' : 'POST',
      body: isTenantFlow ? undefined : {},
      headers: isTenantFlow ? { Authorization: `Bearer ${tenantAccessToken}` } : {},
    })
      .then((data) => {
        if (active) {
          setSession(data.session || null);
          if (data.lease) setTenantLease(data.lease);
          setSourceDocument(data.sourceDocument || null);
        }
      })
      .catch((loadError) => {
        if (active) setError(loadError.message || 'Unable to start lease signing.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [open, lease?.id, tenantAccessToken, unitNumber]);

  const refreshSigningStatus = async () => {
    setLoading(true);
    setError('');
    try {
      const endpoint = isTenantFlow
        ? `/api/public/qr/${encodeURIComponent(unitNumber)}/lease-signing`
        : `/api/leases/${encodeURIComponent(lease.id)}/signing`;
      const data = await requestJson(endpoint, {
        method: 'GET',
        headers: isTenantFlow ? { Authorization: `Bearer ${tenantAccessToken}` } : {},
      });
      setSession(data.session || null);
      if (data.lease) setTenantLease(data.lease);
      setSourceDocument(data.sourceDocument || null);
    } catch (refreshError) {
      setError(refreshError.message || 'Unable to refresh signing status.');
    } finally {
      setLoading(false);
    }
  };

  const openSignedLease = async (download = false) => {
    if (!session?.id || !isTenantFlow) return;
    const newWindow = window.open('about:blank', '_blank');
    setDocumentLoading(true);
    setError('');
    try {
      const endpoint = `/api/public/qr/${encodeURIComponent(unitNumber)}/lease-signing/${encodeURIComponent(session.id)}/final-document${download ? '?download=1' : ''}`;
      const data = await requestJson(endpoint, {
        method: 'GET',
        headers: { Authorization: `Bearer ${tenantAccessToken}` },
      });
      if (!data.url) throw new Error('The signed lease link was not returned.');
      if (newWindow) {
        newWindow.opener = null;
        newWindow.location.href = data.url;
      } else {
        throw new Error('Please allow pop-ups to open or download your signed lease.');
      }
    } catch (documentError) {
      newWindow?.close();
      setError(documentError.message || 'Unable to open the signed lease PDF.');
    } finally {
      setDocumentLoading(false);
    }
  };

  const pointFromEvent = (event) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  };

  const drawStrokes = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext('2d');
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.lineWidth = 5;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.strokeStyle = '#171717';
    strokesRef.current.forEach((stroke) => {
      if (!stroke.length) return;
      context.beginPath();
      if (stroke.length === 1) {
        context.arc(stroke[0].x, stroke[0].y, 2.5, 0, Math.PI * 2);
        context.fill();
        return;
      }
      context.moveTo(stroke[0].x, stroke[0].y);
      stroke.slice(1).forEach((point) => context.lineTo(point.x, point.y));
      context.stroke();
    });
  };

  const startStroke = (event) => {
    if (saving || drawingRef.current) return;
    event.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture?.(event.pointerId);
    drawingRef.current = true;
    activePointerIdRef.current = event.pointerId;
    activeStrokeRef.current = [pointFromEvent(event)];
    const context = canvas.getContext('2d');
    const point = activeStrokeRef.current[0];
    // Render a dot immediately so a deliberate tap is still a visible mark.
    context.beginPath();
    context.arc(point.x, point.y, 2.5, 0, Math.PI * 2);
    context.fillStyle = '#171717';
    context.fill();
    context.beginPath();
    context.moveTo(point.x, point.y);
    context.lineWidth = 5;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.strokeStyle = '#171717';
  };

  const continueStroke = (event) => {
    if (!drawingRef.current || !activeStrokeRef.current || event.pointerId !== activePointerIdRef.current) return;
    event.preventDefault();
    const point = pointFromEvent(event);
    activeStrokeRef.current.push(point);
    const context = canvasRef.current.getContext('2d');
    context.lineTo(point.x, point.y);
    context.stroke();
  };

  const finishStroke = (event) => {
    if (!drawingRef.current || !activeStrokeRef.current || event.pointerId !== activePointerIdRef.current) return;
    event.preventDefault();
    strokesRef.current.push(activeStrokeRef.current);
    activeStrokeRef.current = null;
    drawingRef.current = false;
    activePointerIdRef.current = null;
    setHasInk(true);
  };

  const clearSignature = () => {
    strokesRef.current = [];
    activeStrokeRef.current = null;
    drawingRef.current = false;
    activePointerIdRef.current = null;
    setHasInk(false);
    drawStrokes();
  };

  const undoStroke = () => {
    strokesRef.current.pop();
    setHasInk(strokesRef.current.length > 0);
    drawStrokes();
  };

  const saveSignature = async () => {
    if (!canvasRef.current || !strokesRef.current.length || !session?.id) {
      setError('Please write the signature before continuing.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const signatureDataUrl = canvasRef.current.toDataURL('image/png');
      const signatureEndpoint = isTenantFlow
        ? `/api/public/qr/${encodeURIComponent(unitNumber)}/lease-signing/${encodeURIComponent(session.id)}/signature`
        : `/api/leases/${encodeURIComponent(lease.id)}/signing/${encodeURIComponent(session.id)}/signature`;
      const data = await requestJson(signatureEndpoint, {
        method: 'POST',
        headers: isTenantFlow ? { Authorization: `Bearer ${tenantAccessToken}` } : {},
        body: { signerType, signatureDataUrl, confirmed: true },
      });
      setSession(data.session || null);
      clearSignature();
      setConfirmed(false);
      if (data.session?.status === 'signed') onCompleted?.();
    } catch (saveError) {
      setError(saveError.message || 'Unable to save this signature.');
    } finally {
      setSaving(false);
    }
  };

  const retryFinalDocument = async () => {
    if (!session?.id) return;
    setSaving(true);
    setError('');
    try {
      const data = await requestJson(
        `/api/leases/${encodeURIComponent(displayLease.id)}/signing/${encodeURIComponent(session.id)}/finalize`,
        { method: 'POST', body: {} }
      );
      setSession(data.session || null);
      if (data.session?.status === 'signed') onCompleted?.();
    } catch (retryError) {
      setError(retryError.message || 'Unable to generate the signed lease PDF.');
    } finally {
      setSaving(false);
    }
  };
  const regenerateSignedPdf = async () => {
    if (isTenantFlow || !session?.id || !displayLease.id) return;
    setSaving(true);
    setError('');
    setSuccessMessage('');
    try {
      const data = await requestJson(
        `/api/leases/${encodeURIComponent(displayLease.id)}/signing/${encodeURIComponent(session.id)}/regenerate-pdf`,
        { method: 'POST', body: {} }
      );
      setSuccessMessage(data.message || 'A corrected signed-lease copy was added to the lease documents.');
      onCompleted?.();
    } catch (regenerateError) {
      setError(regenerateError.message || 'Unable to regenerate the signed lease PDF.');
    } finally {
      setSaving(false);
    }
  };

  if (!open) {
    return (
      <div className="panel" style={{ marginTop: '14px' }}>
        <div className="panel-header">
          <div>
            <h4>Smart Lease Signing</h4>
            <p className="muted">Tenant signs through the PIN-verified unit QR portal; management signs separately using the manager account.</p>
          </div>
          <button className="primary-btn" type="button" onClick={() => setOpen(true)}>
            {isTenantFlow ? 'Review and sign lease' : 'Continue manager signing'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <section className="panel" style={{ marginTop: '14px' }}>
      <div className="panel-header">
        <div>
          <h4>Smart Lease Signing</h4>
          <p className="muted">Handwrite directly on the screen. The server records each signer’s date and time independently.</p>
        </div>
        <button className="small-btn" type="button" onClick={() => { clearSignature(); setConfirmed(false); setOpen(false); }} disabled={saving}>Close</button>
      </div>

      {loading ? <p role="status">Preparing signing session…</p> : null}
      {error ? <p className="error-text" role="alert">{error}</p> : null}
      {successMessage ? <p className="success-text" role="status">{successMessage}</p> : null}

      {!loading && session?.documentReady ? (
        <div className="empty-state" role="status">
          <h4>Lease signed and archived</h4>
          <p>Both signatures have been saved. You can now view or download your signed lease below.</p>
          {isTenantFlow ? (
            <div className="form-actions">
              <button className="small-btn" type="button" onClick={() => openSignedLease(false)} disabled={documentLoading}>
                {documentLoading ? 'Preparing PDF…' : 'View Signed Lease'}
              </button>
              <button className="small-btn" type="button" onClick={() => openSignedLease(true)} disabled={documentLoading}>
                {documentLoading ? 'Preparing PDF…' : 'Download Signed Lease'}
              </button>
            </div>
          ) : null}
          <p className="muted">Tenant: {session.tenantSignedAt ? new Date(session.tenantSignedAt).toLocaleString() : '—'}</p>
          <p className="muted">Manager: {session.managerSignedAt ? new Date(session.managerSignedAt).toLocaleString() : '—'}</p>
          {!isTenantFlow && session.canRegeneratePdf ? (
            <div className="form-actions">
              <button className="small-btn" type="button" onClick={regenerateSignedPdf} disabled={saving}>
                {saving ? 'Preparing corrected copy…' : 'Create corrected PDF copy'}
              </button>
            </div>
          ) : null}
          {!isTenantFlow && !session.canRegeneratePdf ? (
            <p className="muted">This lease was signed before secure signature retention was added. Its original signed PDF is preserved, but the original signature files are unavailable for safe regeneration.</p>
          ) : null}
        </div>
      ) : null}

      {!loading && !session && isTenantFlow ? (
        <div role="status" className="empty-state">
          <p>Management has not prepared this lease for signing yet. Please contact the property manager.</p>
          <button className="small-btn" type="button" onClick={refreshSigningStatus} disabled={loading}>Check again</button>
        </div>
      ) : null}
      {!loading && isTenantFlow && session?.tenantSignedAt && !session?.managerSignedAt ? (
        <div role="status" className="empty-state">
          <h4>Tenant signature received</h4>
          <p>Your handwritten signature has been securely recorded. Management can sign independently when ready.</p>
          <p className="muted">Tenant signed: {new Date(session.tenantSignedAt).toLocaleString()}</p>
          <button className="small-btn" type="button" onClick={refreshSigningStatus} disabled={loading}>Refresh signing status</button>
        </div>
      ) : null}
      {!loading && !isTenantFlow && session?.managerSignedAt && !session?.tenantSignedAt ? (
        <div role="status" className="empty-state">
          <h4>Management signature received</h4>
          <p>The manager has signed this lease. The tenant can review and sign independently through the PIN-verified unit QR portal.</p>
          <p className="muted">Manager signed: {new Date(session.managerSignedAt).toLocaleString()}</p>
          <button className="small-btn" type="button" onClick={refreshSigningStatus} disabled={loading}>Refresh signing status</button>
        </div>
      ) : null}

      {!loading && isTenantFlow && session?.tenantSignedAt && session?.managerSignedAt && !session?.documentReady ? (
        <div role="status" className="empty-state">
          <h4>Both signatures received</h4>
          <p>Your signature and the manager’s signature have been saved. Management is completing the final PDF archive.</p>
        </div>
      ) : null}
      {!loading && !isTenantFlow && session?.tenantSignedAt && session?.managerSignedAt && !session?.documentReady ? (
        <div>
          <p>Both signatures are saved. The final PDF still needs to be generated or uploaded.</p>
          <div className="form-actions">
            <button className="primary-btn" type="button" onClick={retryFinalDocument} disabled={saving}>
              {saving ? 'Retrying…' : 'Retry PDF generation'}
            </button>
          </div>
        </div>
      ) : null}

      {!loading && isTenantFlow && sourceDocument ? (
        <div className="panel qr-lease-source-panel" style={{ marginBottom: '12px' }}>
          <strong>Review the complete lease before signing</strong>
          <p className="muted">{sourceDocument.name}</p>
          {sourceDocument.mimeType === 'application/pdf' ? (
            <iframe className="qr-lease-source-preview" title="Lease agreement preview" src={sourceDocument.previewUrl} />
          ) : sourceDocument.mimeType?.startsWith('image/') ? (
            <img className="qr-lease-source-image" src={sourceDocument.previewUrl} alt="Lease agreement preview" />
          ) : (
            <p className="muted">This lease file cannot be previewed in the browser. Download it to review the complete agreement before signing.</p>
          )}
          <div className="form-actions">
            <a className="small-btn" href={sourceDocument.previewUrl} target="_blank" rel="noopener noreferrer">Open Lease</a>
            <a className="small-btn" href={sourceDocument.downloadUrl}>Download Lease</a>
          </div>
        </div>
      ) : null}
      {!loading && isTenantFlow && !sourceDocument ? (
        <div className="empty-state" role="status">
          <p>Management has not uploaded a lease document for review yet. Please contact the property manager before signing.</p>
        </div>
      ) : null}

      {!loading && session && session.status !== 'signed' && session.status !== 'document_pending' && (isTenantFlow ? !session.tenantSignedAt : !session.managerSignedAt) ? (
        <div>
          <div className="panel" style={{ marginBottom: '12px' }}>
            <strong>Review lease before signing</strong>
            <div className="form-grid" style={{ marginTop: '10px' }}>
              <div><span className="muted">Tenant</span><p>{displayLease.tenantName || displayLease.tenant_name || session.tenantName || '—'}</p></div>
              <div><span className="muted">Unit</span><p>{displayLease.unitNumber ?? displayLease.unit_number ?? '—'}</p></div>
              <div><span className="muted">Lease starts</span><p>{displayLease.startDate || displayLease.start_date || '—'}</p></div>
              <div><span className="muted">Lease ends</span><p>{displayLease.endDate || displayLease.end_date || '—'}</p></div>
              <div><span className="muted">Monthly rent</span><p>{displayLease.monthlyRent ?? displayLease.monthly_rent ?? '—'}</p></div>
              <div><span className="muted">Security deposit</span><p>{displayLease.securityDeposit ?? displayLease.security_deposit ?? '—'}</p></div>
            </div>
            {displayLease.notes ? <p className="muted">{displayLease.notes}</p> : null}
          </div>
          <div className="panel" style={{ background: 'var(--panel-alt)', marginBottom: '12px' }}>
            <strong>{signerType === 'tenant' ? (session.managerSignedAt ? 'Tenant signature — management has already signed' : 'Tenant signature') : (session.tenantSignedAt ? 'Management signature — tenant has already signed' : 'Management signature')}</strong>
            <p className="muted" style={{ marginBottom: 0 }}>
              {signerType === 'tenant'
                ? `Tenant signing: ${signerName}. Review the complete lease and sign when ready.`
                : 'The authorized manager can review and sign this lease independently, before or after the tenant.'}
            </p>
            {session.tenantSignedAt ? <p className="muted">Tenant signed: {new Date(session.tenantSignedAt).toLocaleString()}</p> : null}
          </div>

          <label style={{ display: 'block', marginBottom: '8px' }}>
            {signerType === 'tenant' ? 'Tenant signature' : 'Manager handwritten signature'}
          </label>
          <div style={{
            border: '1px solid var(--border)',
            borderRadius: '12px',
            background: '#ffffff',
            overflow: 'hidden',
            touchAction: 'none',
          }}>
            <canvas
              ref={canvasRef}
              width={canvasWidth}
              height={canvasHeight}
              aria-label={`${signerType} handwritten signature area`}
              onPointerDown={startStroke}
              onPointerMove={continueStroke}
              onPointerUp={finishStroke}
              onPointerCancel={finishStroke}
              style={{ display: 'block', width: '100%', height: '210px', touchAction: 'none', cursor: 'crosshair' }}
            />
          </div>
          <p className="muted">Use Apple Pencil or your finger to write naturally. Your signature is captured as handwritten pen strokes.</p>
          <div className="form-actions">
            <button className="small-btn" type="button" onClick={undoStroke} disabled={!hasInk || saving}>Undo</button>
            <button className="small-btn" type="button" onClick={clearSignature} disabled={saving}>Clear</button>
          </div>
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: '9px', margin: '12px 0' }}>
            <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
            <span>
              {signerType === 'tenant'
                ? 'The tenant confirms that they reviewed this lease and are signing it voluntarily.'
                : 'I confirm that I am the authorized manager and approve this lease for signing.'}
            </span>
          </label>
          <button className="primary-btn" type="button" onClick={saveSignature} disabled={!confirmed || saving || !hasInk}>
            {saving ? 'Saving signature…' : signerType === 'tenant' ? 'Confirm tenant signature' : 'Confirm manager signature'}
          </button>
        </div>
      ) : null}
    </section>
  );
}
