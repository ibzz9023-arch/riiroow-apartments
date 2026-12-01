import React, { useCallback, useEffect, useMemo, useState } from 'react';
import './OccupancyVacancyManagement.css';

const todayInMogadishu = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Mogadishu', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const dateLabel = (value) => {
  if (!value) return '—';
  const date = new Date(String(value).slice(0, 10) + 'T12:00:00');
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium' }).format(date);
};
const daysBetween = (from, to) => {
  if (!from || !to) return null;
  const a = Date.parse(String(from).slice(0, 10) + 'T00:00:00Z');
  const b = Date.parse(String(to).slice(0, 10) + 'T00:00:00Z');
  return Number.isFinite(a) && Number.isFinite(b) ? Math.max(0, Math.floor((b - a) / 86400000)) : null;
};
const csvCell = (value) => '"' + String(value ?? '').replace(/"/g, '""') + '"';

export default function OccupancyVacancyManagement({ units = [], tenants = [], leases = [], requestJson, role = 'admin' }) {
  const canReviewMoveOut = String(role).toLowerCase() === 'admin';
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [notes, setNotes] = useState({});
  const [actualDates, setActualDates] = useState({});
  const [statusFilter, setStatusFilter] = useState('All');
  const [floorFilter, setFloorFilter] = useState('All');
  const [search, setSearch] = useState('');
  const today = todayInMogadishu();

  const load = useCallback(async () => {
    if (!canReviewMoveOut) { setLoading(false); return; }
    setLoading(true); setError('');
    try {
      const result = await requestJson('/api/manager/move-out-requests');
      setRequests(Array.isArray(result?.requests) ? result.requests : []);
    } catch (e) { setError(e.message || 'Unable to load move-out records.'); }
    finally { setLoading(false); }
  }, [requestJson, canReviewMoveOut]);
  useEffect(() => { void load(); }, [load]);

  const confirmedByLease = useMemo(() => {
    const map = new Map();
    [...requests].filter(x => x.status === 'Move-out Confirmed' && x.actual_move_out_date)
      .sort((a,b) => String(b.actual_move_out_date).localeCompare(String(a.actual_move_out_date)))
      .forEach(x => { if (!map.has(String(x.lease_id))) map.set(String(x.lease_id), x); });
    return map;
  }, [requests]);
  const confirmedByUnit = useMemo(() => {
    const map = new Map();
    [...requests].filter(x => x.status === 'Move-out Confirmed' && x.actual_move_out_date)
      .sort((a,b) => String(b.actual_move_out_date).localeCompare(String(a.actual_move_out_date)))
      .forEach(x => { if (!map.has(String(x.unit_id))) map.set(String(x.unit_id), x); });
    return map;
  }, [requests]);
  const noticeByLease = useMemo(() => {
    const map = new Map();
    [...requests].filter(x => ['Pending Review','Approved'].includes(x.status))
      .sort((a,b) => String(b.submitted_at).localeCompare(String(a.submitted_at)))
      .forEach(x => { if (!map.has(String(x.lease_id))) map.set(String(x.lease_id), x); });
    return map;
  }, [requests]);

  const rows = useMemo(() => units.map(unit => {
    const id = String(unit.id), number = unit.unitNumber ?? unit.unit_number;
    const unitLeases = leases.filter(item => String(item.unitId ?? item.unit_id) === id);
    const lease = unitLeases.find(item => {
      const status = String(item.status || '').toLowerCase();
      const start = String(item.startDate ?? item.start_date ?? '').slice(0,10);
      const end = String(item.endDate ?? item.end_date ?? '').slice(0,10);
      return status === 'active' && (!start || start <= today) && (!end || end >= today);
    });
    const upcomingLease = unitLeases.filter(item => {
      const status = String(item.status || '').toLowerCase();
      const start = String(item.startDate ?? item.start_date ?? '').slice(0,10);
      const end = String(item.endDate ?? item.end_date ?? '').slice(0,10);
      return status === 'active' && start > today && (!end || end >= start);
    }).sort((a,b) => String(a.startDate ?? a.start_date).localeCompare(String(b.startDate ?? b.start_date)))[0];
    // Match move-out records to their lease so an old tenant's confirmation cannot
    // incorrectly mark a newly re-let apartment as vacant.
    const confirmed = lease ? confirmedByLease.get(String(lease.id)) : (upcomingLease ? null : confirmedByUnit.get(id));
    const moveOut = lease ? noticeByLease.get(String(lease.id)) : null;
    const tenant = tenants.find(item => String(item.id) === String(lease?.tenantId ?? lease?.tenant_id))
      || (unitLeases.length === 0 ? tenants.find(item => Number(item.unitNumber ?? item.unit_number) === Number(number) && String(item.status || '').toLowerCase() === 'active') : null)
      || (upcomingLease ? tenants.find(item => String(item.id) === String(upcomingLease.tenantId ?? upcomingLease.tenant_id)) : null);
    let status = 'Vacant', detail = 'Available for a new lease', vacantSince = '';
    if (confirmed && String(confirmed.actual_move_out_date).slice(0,10) <= today && /maintenance|repair|preparation/i.test(String(unit.status || ''))) {
      status = 'Under Preparation';
      vacantSince = confirmed.actual_move_out_date;
      detail = 'Actual move-out confirmed; unit preparation is still required';
    } else if (confirmed && String(confirmed.actual_move_out_date).slice(0,10) <= today) {
      vacantSince = confirmed.actual_move_out_date;
      detail = 'Actual move-out confirmed by management; lease history is preserved';
    } else if (lease) {
      status = moveOut ? (moveOut.status === 'Approved' ? 'Move-out Approved' : 'Notice Given') : 'Occupied';
      detail = moveOut ? 'Requested move-out: ' + dateLabel(moveOut.requested_move_out_date) : 'Active tenancy';
    } else if (upcomingLease) {
      status = 'Upcoming Occupancy';
      detail = 'Lease begins ' + dateLabel(upcomingLease.startDate ?? upcomingLease.start_date);
    } else if (unitLeases.length === 0 && tenant) {
      status = 'Occupied'; detail = 'Active tenant record';
    } else if (/maintenance|repair|preparation/i.test(String(unit.status || ''))) {
      status = 'Under Preparation'; detail = String(unit.status);
    } else if (/occupied/i.test(String(unit.status || ''))) {
      status = 'Occupied'; detail = 'Unit record is marked occupied; review its lease assignment';
    }
    return {
      id, unitNumber: number, floor: unit.floor ?? '—', rent: Number(unit.rent || 0),
      status, detail, tenantName: tenant?.name || '—', vacantSince,
      vacantDays: vacantSince ? daysBetween(vacantSince, today) : null,
      leaseEnd: lease?.endDate ?? lease?.end_date ?? '',
    };
  }), [units, tenants, leases, confirmedByLease, confirmedByUnit, noticeByLease, today]);

  const total = rows.length;
  const occupied = rows.filter(x => ['Occupied','Notice Given','Move-out Approved'].includes(x.status)).length;
  const vacant = rows.filter(x => x.status === 'Vacant').length;
  const preparing = rows.filter(x => x.status === 'Under Preparation').length;
  const rate = total ? Math.round(occupied / total * 100) : 0;
  const expirations = useMemo(() => leases.map(lease => {
    const end = String(lease.endDate ?? lease.end_date ?? '').slice(0,10);
    const start = String(lease.startDate ?? lease.start_date ?? '').slice(0,10);
    if (String(lease.status || '').toLowerCase() !== 'active' || !end || end < today || (start && start > today)) return null;
    const days = daysBetween(today, end);
    if (days === null || days > 90) return null;
    const tenant = tenants.find(x => String(x.id) === String(lease.tenantId ?? lease.tenant_id));
    return { id: lease.id, unit: lease.unitNumber ?? lease.unit_number ?? '—', tenant: tenant?.name || '—', end, days };
  }).filter(Boolean).sort((a,b) => a.days - b.days), [leases, tenants, today]);
  const floors = [...new Set(rows.map(x => String(x.floor)))].sort((a,b) => Number(a)-Number(b));
  const filtered = rows.filter(x =>
    (statusFilter === 'All' || x.status === statusFilter) &&
    (floorFilter === 'All' || String(x.floor) === floorFilter) &&
    (!search || String(x.unitNumber).toLowerCase().includes(search.toLowerCase()) || x.tenantName.toLowerCase().includes(search.toLowerCase()))
  );

  const review = async (request, action) => {
    const id = String(request.id), confirmMoveOut = action === 'Move-out Confirmed';
    const actualMoveOutDate = actualDates[id] || today;
    if (confirmMoveOut && (!actualMoveOutDate || actualMoveOutDate > today)) {
      setError('The actual move-out date must be today or earlier.'); return;
    }
    const label = action === 'Approved' ? 'approve' : action === 'Rejected' ? 'reject' : 'confirm the actual move-out';
    if (!window.confirm('Are you sure you want to ' + label + ' this request? Confirming the move-out does not terminate the lease.')) return;
    setBusyId(id); setError(''); setNotice('');
    try {
      await requestJson('/api/manager/move-out-requests/' + encodeURIComponent(id), {
        method: 'PATCH',
        body: { action, reviewNote: notes[id] || '', ...(confirmMoveOut ? { actualMoveOutDate } : {}) },
      });
      setNotice(confirmMoveOut ? 'Actual move-out confirmed. The lease record has not been changed.' : 'Move-out request ' + action.toLowerCase() + '.');
      await load();
    } catch (e) { setError(e.message || 'Unable to update the move-out request.'); }
    finally { setBusyId(''); }
  };

  const exportCsv = () => {
    const data = [
      ['Unit','Floor','Status','Tenant','Monthly rent USD','Vacant since','Vacant days','Lease expiry'],
      ...filtered.map(x => [x.unitNumber,x.floor,x.status,x.tenantName,x.rent,x.vacantSince,x.vacantDays ?? '',x.leaseEnd]),
    ];
    const csv = '\uFEFF' + data.map(row => row.map(csvCell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'riiroow-occupancy-' + today + '.csv';
    document.body.appendChild(anchor); anchor.click(); anchor.remove(); URL.revokeObjectURL(url);
  };

  return <div className="occupancy-vacancy">
    <section className="panel">
      <div className="panel-header">
        <div><p className="eyebrow">Property performance</p><h2>Occupancy &amp; Vacancy Management</h2><p>Monitor availability, confirmed move-outs and lease expirations.</p></div>
        <div className="form-actions"><button type="button" className="secondary-btn" onClick={exportCsv}>Export CSV</button>{canReviewMoveOut ? <button type="button" className="secondary-btn" onClick={load} disabled={loading}>Refresh</button> : null}</div>
      </div>
      {error ? <p className="error-text" role="alert">{error}</p> : null}
      {notice ? <p className="success-text" role="status">{notice}</p> : null}
      <div className="stats-grid occupancy-stats">
        <article className="stat-card"><span>Total apartments</span><strong>{total}</strong><small>Registered units</small></article>
        <article className="stat-card"><span>Occupied</span><strong>{occupied}</strong><small>Includes notices before actual move-out</small></article>
        <article className="stat-card"><span>Vacant</span><strong>{vacant}</strong><small>Includes confirmed move-outs</small></article>
        <article className="stat-card"><span>Under preparation</span><strong>{preparing}</strong><small>Not yet ready for a new tenant</small></article>
      </div>
      <div className="occupancy-rate"><div><strong>Occupancy rate</strong><b>{rate}%</b></div><div className="occupancy-track"><span style={{width: rate + '%'}} /></div></div>
    </section>

    <section className="panel">
      <div className="panel-header"><div><h3>Unit availability</h3><p>Calculated from active leases and management-confirmed actual move-outs.</p></div></div>
      <div className="occupancy-filters">
        <label>Search<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Unit or tenant"/></label>
        <label>Floor<select value={floorFilter} onChange={e=>setFloorFilter(e.target.value)}><option value="All">All floors</option>{floors.map(f=><option key={f} value={f}>{f}</option>)}</select></label>
        <label>Status<select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option>All</option>{['Occupied','Notice Given','Move-out Approved','Upcoming Occupancy','Vacant','Under Preparation'].map(s=><option key={s}>{s}</option>)}</select></label>
      </div>
      <div className="table-wrap"><table><thead><tr><th>Unit</th><th>Floor</th><th>Status</th><th>Tenant</th><th>Monthly rent</th><th>Vacant since</th><th>Vacant days</th><th>Lease expiry</th></tr></thead>
        <tbody>{filtered.map(x=><tr key={x.id}><td>{x.unitNumber}</td><td>{x.floor}</td><td><span className={'tag ' + (x.status==='Vacant'?'vacant':x.status.includes('Move-out')||x.status==='Notice Given'?'pending':x.status==='Under Preparation'?'maintenance':x.status==='Upcoming Occupancy'?'scheduled':'occupied')}>{x.status}</span><small className="occupancy-detail">{x.detail}</small></td><td>{x.tenantName}</td><td>{x.rent ? '$'+x.rent.toLocaleString('en-US') : '—'}</td><td>{dateLabel(x.vacantSince)}</td><td>{x.vacantDays ?? '—'}</td><td>{dateLabel(x.leaseEnd)}</td></tr>)}</tbody>
      </table>{!filtered.length ? <p className="muted">No apartments match the selected filters.</p> : null}</div>
    </section>

    {canReviewMoveOut ? <section className="panel">
      <div className="panel-header"><div><h3>Move-out review and confirmation</h3><p>Approval is not a move-out confirmation. The unit becomes vacant only after management records the actual move-out date. Lease termination remains separate.</p></div></div>
      {loading ? <p>Loading move-out requests...</p> : requests.length === 0 ? <p className="muted">No move-out requests have been submitted.</p> :
        <div className="table-wrap"><table><thead><tr><th>Submitted</th><th>Tenant</th><th>Unit</th><th>Requested date</th><th>Status</th><th>Actual date</th><th>Review note</th><th>Actions</th></tr></thead>
          <tbody>{requests.map(request=>{
            const pending=request.status==='Pending Review', approved=request.status==='Approved', busy=busyId===String(request.id);
            return <tr key={request.id}>
              <td>{dateLabel(request.submitted_at)}</td><td>{request.tenant_name||'—'}</td><td>{request.unit_number??'—'}</td><td>{dateLabel(request.requested_move_out_date)}</td>
              <td><span className={'tag '+(request.status==='Rejected'?'overdue':request.status==='Move-out Confirmed'?'vacant':'pending')}>{request.status||'Pending Review'}</span></td>
              <td>{request.status==='Move-out Confirmed'?dateLabel(request.actual_move_out_date):approved?<input type="date" max={today} aria-label={'Actual move-out date for Unit '+request.unit_number} value={actualDates[request.id]||today} onChange={e=>setActualDates(old=>({...old,[request.id]:e.target.value}))}/>:'—'}</td>
              <td>{pending||approved?<textarea rows="2" maxLength="1000" aria-label={'Review note for request '+request.id} value={notes[request.id]||''} onChange={e=>setNotes(old=>({...old,[request.id]:e.target.value}))}/>:request.review_note||'—'}</td>
              <td>{pending?<div className="form-actions"><button className="small-btn" disabled={busy} onClick={()=>review(request,'Approved')}>Approve</button><button className="small-btn danger" disabled={busy} onClick={()=>review(request,'Rejected')}>Reject</button></div>:approved?<button className="small-btn" disabled={busy} onClick={()=>review(request,'Move-out Confirmed')}>Confirm move-out</button>:'Reviewed'}{busy?<small>Saving...</small>:null}</td>
            </tr>;
          })}</tbody></table></div>}
    </section> : <section className="panel"><p className="muted">Move-out requests and vacancy confirmations are restricted to administrators. Managers can view occupancy and lease-expiry information.</p></section>}

    <section className="panel">
      <div className="panel-header"><div><h3>Lease expirations</h3><p>Active leases ending within the next 90 days.</p></div></div>
      {!expirations.length?<p className="muted">No active leases are due to expire in the next 90 days.</p>:
        <div className="table-wrap"><table><thead><tr><th>Unit</th><th>Tenant</th><th>Lease end</th><th>Days remaining</th><th>Renewal planning</th></tr></thead>
          <tbody>{expirations.map(x=><tr key={x.id}><td>{x.unit}</td><td>{x.tenant}</td><td>{dateLabel(x.end)}</td><td>{x.days}</td><td>{x.days<=30?'Urgent follow-up':x.days<=60?'Plan renewal':'Upcoming expiry'}</td></tr>)}</tbody></table></div>}
    </section>
  </div>;
}
