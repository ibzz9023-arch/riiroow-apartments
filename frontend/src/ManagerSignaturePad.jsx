import React, { useMemo, useState } from 'react';
import LeaseSigning from './LeaseSigning.jsx';

/**
 * Dedicated manager touchpad workspace. It deliberately reuses the existing
 * authenticated lease-signing API and session records; it never creates a
 * second signature store or bypasses the normal manager authorization.
 */
export default function ManagerSignaturePad({ leases = [], requestJson, onCompleted }) {
  const signingLeases = useMemo(
    () => [...leases].sort((a, b) => String(b.startDate || b.start_date || '').localeCompare(String(a.startDate || a.start_date || ''))),
    [leases],
  );
  const [leaseId, setLeaseId] = useState('');
  const selectedLease = signingLeases.find((lease) => String(lease.id) === String(leaseId)) || null;

  return (
    <div className="stacked-sections manager-signature-pad">
      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Riiroow · Manager Workspace</p>
            <h2>Manager Signature Pad</h2>
          </div>
          <span className="tag">Touch · Stylus · Mouse</span>
        </div>
        <p className="muted">Choose a lease, review the full document, then sign directly on this screen. The signature is saved to the existing secure Smart Lease Signing session and is timestamped by the server.</p>
        <label className="crud-form">
          Select lease
          <select value={leaseId} onChange={(event) => setLeaseId(event.target.value)}>
            <option value="">Choose a tenant and lease…</option>
            {signingLeases.map((lease) => (
              <option key={lease.id} value={lease.id}>
                Unit {lease.unitNumber ?? lease.unit_number ?? '—'} · {lease.tenantName ?? lease.tenant_name ?? 'Tenant'} · {lease.status || 'Lease'}
              </option>
            ))}
          </select>
        </label>
        {selectedLease ? (
          <div className="form-grid" style={{ marginTop: 16 }}>
            <div><span className="muted">Tenant</span><p>{selectedLease.tenantName ?? selectedLease.tenant_name ?? '—'}</p></div>
            <div><span className="muted">Unit</span><p>{selectedLease.unitNumber ?? selectedLease.unit_number ?? '—'}</p></div>
            <div><span className="muted">Lease status</span><p>{selectedLease.status || '—'}</p></div>
          </div>
        ) : (
          <p className="empty-state">Select a lease above to open the secure manager signing canvas.</p>
        )}
      </section>
      {selectedLease ? (
        <LeaseSigning
          lease={selectedLease}
          requestJson={requestJson}
          onCompleted={() => onCompleted?.(selectedLease.id)}
        />
      ) : null}
    </div>
  );
}
