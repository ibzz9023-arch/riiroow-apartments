import React, { useRef, useState } from 'react';

const WIDTH = 1200;
const HEIGHT = 320;

export default function HandoverSignaturePad({ requestJson, endpoint, signerType, label, headers = {}, onCompleted }) {
  const canvasRef = useRef(null);
  const strokes = useRef([]);
  const active = useRef(null);
  const drawing = useRef(false);
  const pointer = useRef(null);
  const [hasInk, setHasInk] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const point = (event) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return { x: (event.clientX - rect.left) * WIDTH / rect.width, y: (event.clientY - rect.top) * HEIGHT / rect.height };
  };
  const draw = () => {
    const canvas = canvasRef.current;
    const context = canvas.getContext('2d');
    context.clearRect(0, 0, WIDTH, HEIGHT);
    context.lineWidth = 5; context.lineCap = 'round'; context.lineJoin = 'round'; context.strokeStyle = '#171717';
    strokes.current.forEach((stroke) => {
      if (!stroke.length) return;
      context.beginPath(); context.moveTo(stroke[0].x, stroke[0].y);
      stroke.slice(1).forEach((p) => context.lineTo(p.x, p.y));
      if (stroke.length === 1) { context.arc(stroke[0].x, stroke[0].y, 2.5, 0, Math.PI * 2); context.fill(); }
      else context.stroke();
    });
  };
  const start = (event) => {
    if (busy || drawing.current) return;
    event.preventDefault(); canvasRef.current.setPointerCapture?.(event.pointerId);
    drawing.current = true; pointer.current = event.pointerId; active.current = [point(event)];
  };
  const move = (event) => {
    if (!drawing.current || pointer.current !== event.pointerId) return;
    event.preventDefault(); active.current.push(point(event)); drawPreview();
  };
  const drawPreview = () => {
    const canvas = canvasRef.current; const context = canvas.getContext('2d'); const p = active.current.at(-1);
    context.clearRect(0, 0, WIDTH, HEIGHT); context.lineWidth = 5; context.lineCap = 'round'; context.lineJoin = 'round'; context.strokeStyle = '#171717';
    [...strokes.current, active.current].forEach((stroke) => {
      if (!stroke?.length) return; context.beginPath(); context.moveTo(stroke[0].x, stroke[0].y);
      stroke.slice(1).forEach((v) => context.lineTo(v.x, v.y)); if (stroke.length === 1) context.arc(stroke[0].x, stroke[0].y, 2.5, 0, Math.PI * 2); context.stroke();
    });
  };
  const finish = (event) => {
    if (!drawing.current || pointer.current !== event.pointerId) return;
    event.preventDefault(); strokes.current.push(active.current); active.current = null; drawing.current = false; pointer.current = null; setHasInk(true); draw();
  };
  const clear = () => { strokes.current = []; active.current = null; drawing.current = false; pointer.current = null; setHasInk(false); draw(); };
  const save = async () => {
    if (!hasInk || !canvasRef.current) return;
    setBusy(true); setError('');
    try {
      const result = await requestJson(endpoint, { method: 'POST', headers, body: { signerType, confirmed: true, signatureDataUrl: canvasRef.current.toDataURL('image/png') } });
      clear(); setConfirmed(false); onCompleted?.(result);
    } catch (e) { setError(e.message || 'Unable to save signature.'); }
    finally { setBusy(false); }
  };

  return <section className="panel" style={{ marginTop: 12 }}>
    <h4>{label}</h4>
    <p className="muted">Sign by hand using your finger or Apple Pencil. Your signature and signing time are stored securely.</p>
    {error ? <p className="error-text" role="alert">{error}</p> : null}
    <div style={{ border: '1px solid var(--border)', borderRadius: 10, background: '#fff', overflow: 'hidden', touchAction: 'none' }}>
      <canvas ref={canvasRef} width={WIDTH} height={HEIGHT} onPointerDown={start} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish} aria-label={label} style={{ display: 'block', width: '100%', height: 160, touchAction: 'none', cursor: 'crosshair' }} />
    </div>
    <div className="form-actions"><button type="button" className="small-btn" disabled={!hasInk || busy} onClick={clear}>Clear signature</button></div>
    <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', margin: '10px 0' }}>
      <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
      <span>{signerType === 'tenant' ? 'I have reviewed this handover record and confirm that this is my handwritten signature.' : 'I confirm that I am authorized to sign this property handover on behalf of management.'}</span>
    </label>
    <button type="button" className="primary-btn" disabled={!confirmed || !hasInk || busy} onClick={save}>{busy ? 'Saving signature…' : 'Confirm handwritten signature'}</button>
  </section>;
}
