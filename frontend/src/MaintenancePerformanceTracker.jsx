import React, { useMemo, useState } from 'react';

const terminalStatuses = new Set(['completed', 'resolved', 'closed', 'cancelled', 'canceled']);
const normalizeStatus = (value) => String(value || 'Pending').trim();
const isComplete = (item) => terminalStatuses.has(normalizeStatus(item.status).toLowerCase());
const dayNumber = (value) => {
  if (!value) return null;
  const match = String(value).slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  return Math.floor(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / 86400000);
};
const formatDate = (value) => {
  const day = dayNumber(value);
  if (day === null) return '—';
  const [year, month, date] = String(value).slice(0, 10).split('-');
  return new Date(Date.UTC(Number(year), Number(month) - 1, Number(date))).toLocaleDateString('en-US', { timeZone: 'UTC', dateStyle: 'medium' });
};
const daysBetween = (start, end) => {
  const a = dayNumber(start);
  const b = dayNumber(end);
  return a === null || b === null || b < a ? null : b - a;
};
const monthKey = (value) => String(value || '').slice(0, 7);
const monthLabel = (key) => {
  const [year, month] = key.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' });
};
const csvCell = (value) => '"' + String(value ?? '').replace(/"/g, '""') + '"';

export default function MaintenancePerformanceTracker({ maintenance = [] }) {
  const [selectedMonth, setSelectedMonth] = useState('all');
  const [selectedTechnician, setSelectedTechnician] = useState('all');
  const today = new Date().toISOString().slice(0, 10);
  const todayDay = dayNumber(today);
  const records = Array.isArray(maintenance) ? maintenance : [];

  const months = useMemo(() => [...new Set(records.map((item) => monthKey(item.requestDate || item.createdAt)).filter(Boolean))].sort().reverse(), [records]);
  const technicians = useMemo(() => [...new Set(records.map((item) => String(item.assignedTechnician || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [records]);

  const filtered = useMemo(() => records.filter((item) => {
    const requestMonth = monthKey(item.requestDate || item.createdAt);
    const technician = String(item.assignedTechnician || '').trim();
    return (selectedMonth === 'all' || requestMonth === selectedMonth)
      && (selectedTechnician === 'all' || technician === selectedTechnician);
  }), [records, selectedMonth, selectedTechnician]);

  const openItems = filtered.filter((item) => !isComplete(item));
  const overdueItems = openItems.filter((item) => {
    const due = dayNumber(item.dueDate);
    return due !== null && due < todayDay;
  });
  const completedItems = filtered.filter(isComplete);
  const resolutionDurations = completedItems
    .map((item) => daysBetween(item.requestDate || item.createdAt, item.completionDate))
    .filter((value) => value !== null);
  const averageResolution = resolutionDurations.length
    ? (resolutionDurations.reduce((sum, value) => sum + value, 0) / resolutionDurations.length).toFixed(1)
    : '—';
  const completionRate = filtered.length ? Math.round((completedItems.length / filtered.length) * 100) : 0;

  const technicianRows = technicians.map((name) => {
    const assigned = filtered.filter((item) => String(item.assignedTechnician || '').trim() === name);
    const completed = assigned.filter(isComplete);
    const durations = completed.map((item) => daysBetween(item.requestDate || item.createdAt, item.completionDate)).filter((value) => value !== null);
    return {
      name,
      assigned: assigned.length,
      open: assigned.filter((item) => !isComplete(item)).length,
      completed: completed.length,
      averageDays: durations.length ? (durations.reduce((sum, value) => sum + value, 0) / durations.length).toFixed(1) : '—',
    };
  }).filter((row) => selectedTechnician === 'all' || row.name === selectedTechnician);

  const now = new Date();
  const trendMonths = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (5 - index), 1));
    return date.toISOString().slice(0, 7);
  });
  const monthlyTrend = trendMonths.map((key) => {
    const entries = filtered.filter((item) => monthKey(item.requestDate || item.createdAt) === key);
    return { key, label: monthLabel(key), requests: entries.length, completed: entries.filter(isComplete).length };
  });
  const maxMonthly = Math.max(1, ...monthlyTrend.map((item) => item.requests));

  const exportCsv = () => {
    const rows = [
      ['Unit', 'Title', 'Priority', 'Status', 'Assigned technician', 'Request date', 'Due date', 'Completion date', 'Resolution days'],
      ...filtered.map((item) => [
        item.unitNumber, item.title, item.priority, item.status, item.assignedTechnician,
        item.requestDate || item.createdAt, item.dueDate, item.completionDate,
        daysBetween(item.requestDate || item.createdAt, item.completionDate) ?? '',
      ]),
    ];
    const csv = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'riiroow-maintenance-performance.csv';
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const cardStyle = { background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: 16, minWidth: 0 };
  const muted = { color: '#64748b', fontSize: 13 };
  const tableStyle = { width: '100%', borderCollapse: 'collapse', fontSize: 13 };
  const cellStyle = { padding: '10px 9px', borderBottom: '1px solid #e5e7eb', textAlign: 'left', verticalAlign: 'top' };

  return (
    <div className="stacked-sections">
      <section className="panel">
        <div className="panel-header" style={{ gap: 12, flexWrap: 'wrap' }}>
          <div>
            <h2>Maintenance Performance Tracker</h2>
            <p>Track service requests, overdue work, completion times and technician workload.</p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="small-btn" onClick={exportCsv}>Export CSV</button>
            <button type="button" className="small-btn" onClick={() => window.print()}>Print report</button>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
          <label style={{ minWidth: 180 }}>Request month
            <select value={selectedMonth} onChange={(event) => setSelectedMonth(event.target.value)} style={{ display: 'block', width: '100%', marginTop: 5 }}>
              <option value="all">All months</option>
              {months.map((month) => <option key={month} value={month}>{monthLabel(month)}</option>)}
            </select>
          </label>
          <label style={{ minWidth: 180 }}>Technician
            <select value={selectedTechnician} onChange={(event) => setSelectedTechnician(event.target.value)} style={{ display: 'block', width: '100%', marginTop: 5 }}>
              <option value="all">All technicians</option>
              {technicians.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: 12 }}>
          <div style={cardStyle}><div style={muted}>Total requests</div><strong style={{ fontSize: 26 }}>{filtered.length}</strong></div>
          <div style={cardStyle}><div style={muted}>Open requests</div><strong style={{ fontSize: 26 }}>{openItems.length}</strong></div>
          <div style={cardStyle}><div style={muted}>Overdue open</div><strong style={{ fontSize: 26, color: overdueItems.length ? '#b91c1c' : 'inherit' }}>{overdueItems.length}</strong></div>
          <div style={cardStyle}><div style={muted}>Completed</div><strong style={{ fontSize: 26 }}>{completedItems.length}</strong></div>
          <div style={cardStyle}><div style={muted}>Completion rate</div><strong style={{ fontSize: 26 }}>{completionRate}%</strong></div>
          <div style={cardStyle}><div style={muted}>Avg. resolution time</div><strong style={{ fontSize: 26 }}>{averageResolution}{averageResolution === '—' ? '' : ' days'}</strong></div>
        </div>
        <p style={{ ...muted, marginTop: 12 }}>Resolution time is calculated from request date to completion date in calendar days. First-response time is not shown because the current maintenance records do not store a first-response timestamp.</p>
      </section>

      <section className="panel">
        <div className="panel-header"><div><h3>Monthly request trend</h3><p>Last six calendar months, based on request date.</p></div></div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 10, alignItems: 'end', minHeight: 150 }}>
          {monthlyTrend.map((month) => (
            <div key={month.key} style={{ textAlign: 'center', minWidth: 0 }}>
              <div style={{ height: 104, display: 'flex', alignItems: 'end', justifyContent: 'center', gap: 4 }}>
                <div title={month.requests + ' requests'} style={{ width: '38%', height: Math.max(month.requests ? 5 : 0, (month.requests / maxMonthly) * 100) + '%', background: '#64748b', borderRadius: '5px 5px 0 0' }} />
                <div title={month.completed + ' completed'} style={{ width: '38%', height: Math.max(month.completed ? 5 : 0, (month.completed / maxMonthly) * 100) + '%', background: '#16a34a', borderRadius: '5px 5px 0 0' }} />
              </div>
              <strong style={{ display: 'block', fontSize: 13 }}>{month.requests}</strong>
              <span style={muted}>{month.label}</span>
            </div>
          ))}
        </div>
        <p style={{ ...muted, marginTop: 8 }}>Grey: requests · Green: completed. The month filter applies to the KPI and technician table; the trend always shows the latest six months.</p>
      </section>

      <section className="panel">
        <div className="panel-header"><div><h3>Technician performance</h3><p>Workload and completion figures for assigned technicians.</p></div></div>
        {technicianRows.length ? (
          <div style={{ overflowX: 'auto' }}>
            <table style={tableStyle}>
              <thead><tr>{['Technician', 'Assigned', 'Open', 'Completed', 'Avg. resolution'].map((heading) => <th key={heading} style={cellStyle}>{heading}</th>)}</tr></thead>
              <tbody>{technicianRows.map((row) => <tr key={row.name}>
                <td style={cellStyle}><strong>{row.name}</strong></td><td style={cellStyle}>{row.assigned}</td><td style={cellStyle}>{row.open}</td><td style={cellStyle}>{row.completed}</td><td style={cellStyle}>{row.averageDays === '—' ? '—' : row.averageDays + ' days'}</td>
              </tr>)}</tbody>
            </table>
          </div>
        ) : <p style={muted}>No technician assignments match this filter.</p>}
        <p style={{ ...muted, marginTop: 10 }}>Unassigned requests are included in overall totals but are not attributed to a technician.</p>
      </section>

      <section className="panel">
        <div className="panel-header"><div><h3>Overdue maintenance</h3><p>Open requests with a due date earlier than today ({formatDate(today)}).</p></div></div>
        {overdueItems.length ? (
          <div style={{ overflowX: 'auto' }}><table style={tableStyle}>
            <thead><tr>{['Unit', 'Request', 'Priority', 'Technician', 'Due date', 'Status'].map((heading) => <th key={heading} style={cellStyle}>{heading}</th>)}</tr></thead>
            <tbody>{overdueItems.map((item) => <tr key={item.id}>
              <td style={cellStyle}>{item.unitNumber || '—'}</td><td style={cellStyle}>{item.title || item.description || 'Maintenance request'}</td><td style={cellStyle}>{item.priority || '—'}</td><td style={cellStyle}>{item.assignedTechnician || 'Unassigned'}</td><td style={cellStyle}>{formatDate(item.dueDate)}</td><td style={cellStyle}>{normalizeStatus(item.status)}</td>
            </tr>)}</tbody>
          </table></div>
        ) : <p style={muted}>No overdue open requests in this filter.</p>}
      </section>

      <section className="panel">
        <h3>Maintenance cost reporting</h3>
        <p style={muted}>Cost totals are not displayed in this tracker because maintenance requests do not currently expose a reliable link to paid expense-ledger entries. Financial Management remains the source of truth; this avoids counting or creating expenses twice.</p>
      </section>
    </div>
  );
}
