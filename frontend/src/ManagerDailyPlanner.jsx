import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './ManagerDailyPlanner.css';

const todayInSomalia = () => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Mogadishu', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
};
const dateLabel = (value) => {
  if (!value) return 'No due date';
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime()) ? 'No due date' : new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium' }).format(date);
};
const isOpen = (task) => !['Completed', 'Cancelled'].includes(task.status);
const somaliaDate = (value) => value ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Mogadishu', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(value)) : '';
const blankForm = { title: '', description: '', dueDate: todayInSomalia(), priority: 'Medium', assignedTo: '' };

export default function ManagerDailyPlanner({ requestJson, dashboard, user }) {
  const [tasks, setTasks] = useState([]);
  const [assignees, setAssignees] = useState([]);
  const [filter, setFilter] = useState('Today');
  const [form, setForm] = useState(blankForm);
  const [editingId, setEditingId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const requestRef = useRef(requestJson);
  useEffect(() => { requestRef.current = requestJson; }, [requestJson]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await requestRef.current('/api/manager/tasks');
      setTasks(Array.isArray(data.tasks) ? data.tasks : []);
      setAssignees(Array.isArray(data.assignees) ? data.assignees : []);
    } catch (loadError) {
      setError(loadError.message || 'Unable to load your tasks.');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const today = todayInSomalia();
  const suggestions = useMemo(() => {
    const items = [];
    (dashboard?.payments || []).forEach((payment) => {
      const due = String(payment.dueDate || '').slice(0, 10);
      const remaining = Number(payment.remainingAmount ?? (Number(payment.amount || 0) - Number(payment.paidAmount || 0)));
      if (remaining > 0 && due && due < today && !['Paid', 'Verified'].includes(String(payment.status || ''))) {
        items.push({
          key: `rent-${payment.id}`,
          title: `Follow up overdue rent — Unit ${payment.unitNumber || '—'}`,
          description: `Outstanding balance: $${remaining.toFixed(2)}. Check the payment ledger before contacting the tenant.`,
          dueDate: today,
          priority: 'High',
        });
      }
    });
    (dashboard?.leases || []).forEach((lease) => {
      const end = String(lease.endDate || '').slice(0, 10);
      const days = end ? Math.ceil((new Date(`${end}T12:00:00`) - new Date(`${today}T12:00:00`)) / 86400000) : null;
      if (String(lease.status || '').toLowerCase() === 'active' && days !== null && days <= 30) {
        items.push({
          key: `lease-${lease.id}`,
          title: `Contact tenant about lease expiry — Unit ${lease.unitNumber || '—'}`,
          description: `Lease end date: ${end}. Discuss renewal or move-out planning; do not change the lease automatically.`,
          dueDate: today,
          priority: days <= 7 ? 'High' : 'Medium',
        });
      }
    });
    (dashboard?.maintenance || []).forEach((item) => {
      if (isOpen({ status: item.status })) {
        const priority = ['Emergency', 'High'].includes(item.priority) ? 'High' : 'Medium';
        items.push({
          key: `maintenance-${item.id}`,
          title: `Follow up maintenance — Unit ${item.unitNumber || '—'}`,
          description: `${item.title || 'Maintenance request'}: ${item.description || 'Check status and coordinate next steps.'}`,
          dueDate: item.dueDate && String(item.dueDate).slice(0, 10) >= today ? String(item.dueDate).slice(0, 10) : today,
          priority,
        });
      }
    });
    const existing = new Set(tasks.filter(isOpen).map((task) => String(task.title || '').toLowerCase()));
    return items.filter((item) => !existing.has(item.title.toLowerCase()));
  }, [dashboard, tasks, today]);

  const activeTasks = tasks.filter(isOpen);
  const overdueTasks = activeTasks.filter((task) => task.due_date && task.due_date < today);
  const todayTasks = activeTasks.filter((task) => !task.due_date || task.due_date === today);
  const upcomingTasks = activeTasks.filter((task) => task.due_date && task.due_date > today);
  const completedToday = tasks.filter((task) => task.status === 'Completed' && somaliaDate(task.completed_at) === today).length;
  const visibleTasks = tasks.filter((task) => {
    if (filter === 'Today') return isOpen(task) && (!task.due_date || task.due_date === today);
    if (filter === 'Upcoming') return isOpen(task) && task.due_date && task.due_date > today;
    if (filter === 'Overdue') return isOpen(task) && task.due_date && task.due_date < today;
    return true;
  }).sort((a, b) => {
    const aDue = a.due_date || '9999-12-31';
    const bDue = b.due_date || '9999-12-31';
    return aDue.localeCompare(bDue) || String(b.created_at || '').localeCompare(String(a.created_at || ''));
  });

  const resetForm = () => { setForm({ ...blankForm, dueDate: todayInSomalia() }); setEditingId(''); };
  const saveTask = async (event) => {
    event.preventDefault();
    if (form.title.trim().length < 3) { setError('Enter a task title of at least 3 characters.'); return; }
    setSaving(true); setError(''); setNotice('');
    try {
      const payload = {
        title: form.title,
        description: form.description,
        dueDate: form.dueDate,
        priority: form.priority,
        ...(user?.role === 'Admin' ? { assignedTo: form.assignedTo || user?.id || '' } : {}),
      };
      const saved = await requestRef.current(editingId ? `/api/manager/tasks/${encodeURIComponent(editingId)}` : '/api/manager/tasks', {
        method: editingId ? 'PATCH' : 'POST', body: payload,
      });
      setNotice(editingId ? 'Task updated.' : 'Task created and assigned.');
      resetForm();
      await load();
    } catch (saveError) {
      setError(saveError.message || 'Unable to save the task.');
    } finally { setSaving(false); }
  };
  const editTask = (task) => {
    setEditingId(task.id);
    setForm({
      title: task.title || '',
      description: task.description || '',
      dueDate: task.due_date || '',
      priority: task.priority || 'Medium',
      assignedTo: task.assigned_to || '',
    });
    setNotice('');
    setError('');
  };
  const changeStatus = async (task, status) => {
    setSaving(true); setError(''); setNotice('');
    try {
      await requestRef.current(`/api/manager/tasks/${encodeURIComponent(task.id)}`, { method: 'PATCH', body: { status } });
      setNotice(status === 'Completed' ? 'Task marked completed.' : `Task moved to ${status.toLowerCase()}.`);
      await load();
    } catch (statusError) { setError(statusError.message || 'Unable to update task status.'); }
    finally { setSaving(false); }
  };
  const deleteTask = async (task) => {
    if (!window.confirm(`Delete task “${task.title}”? This does not affect tenant, lease, payment or maintenance records.`)) return;
    setSaving(true); setError(''); setNotice('');
    try {
      await requestRef.current(`/api/manager/tasks/${encodeURIComponent(task.id)}`, { method: 'DELETE' });
      setNotice('Task deleted.');
      if (editingId === task.id) resetForm();
      await load();
    } catch (deleteError) { setError(deleteError.message || 'Unable to delete task.'); }
    finally { setSaving(false); }
  };
  const createFromSuggestion = async (item) => {
    setSaving(true); setError(''); setNotice('');
    try {
      await requestRef.current('/api/manager/tasks', {
        method: 'POST',
        body: { title: item.title, description: item.description, dueDate: item.dueDate, priority: item.priority, assignedTo: user?.id },
      });
      setNotice('Suggested follow-up added to your task list.');
      await load();
    } catch (suggestionError) { setError(suggestionError.message || 'Unable to add this follow-up.'); }
    finally { setSaving(false); }
  };

  return (
    <div className="manager-planner">
      <section className="planner-intro">
        <div>
          <p className="eyebrow">Manager Workspace</p>
          <h2>Daily Operations Planner</h2>
          <p className="muted">A single place to see today's priorities, plan follow-ups and track work across Riiroow.</p>
        </div>
        <div className="planner-date">
          <strong>{dateLabel(today)}</strong>
          <span>{user?.name || user?.email || 'Management'}</span>
        </div>
      </section>

      {error ? <div className="notice error" role="alert">{error}</div> : null}
      {notice ? <div className="notice success" role="status">{notice}</div> : null}

      <section className="planner-stats">
        <article><span>Due today</span><strong>{todayTasks.length}</strong></article>
        <article className="is-overdue"><span>Overdue</span><strong>{overdueTasks.length}</strong></article>
        <article><span>Upcoming</span><strong>{upcomingTasks.length}</strong></article>
        <article className="is-complete"><span>Completed today</span><strong>{completedToday}</strong></article>
      </section>

      <section className="panel planner-create">
        <div className="panel-header">
          <div><h3>{editingId ? 'Edit task' : 'Create a task'}</h3><p className="muted">Tasks are saved centrally and remain available after you sign in again.</p></div>
          {editingId ? <button type="button" className="secondary-btn" onClick={resetForm}>Cancel edit</button> : null}
        </div>
        <form onSubmit={saveTask}>
          <div className="form-grid">
            <label>Task title<input value={form.title} maxLength={160} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} placeholder="e.g. Follow up with Unit 302" required /></label>
            <label>Due date<input type="date" value={form.dueDate} onChange={(event) => setForm((current) => ({ ...current, dueDate: event.target.value }))} /></label>
            <label>Priority<select value={form.priority} onChange={(event) => setForm((current) => ({ ...current, priority: event.target.value }))}><option>Low</option><option>Medium</option><option>High</option><option>Urgent</option></select></label>
            {user?.role === 'Admin' ? <label>Assign to<select value={form.assignedTo || user.id} onChange={(event) => setForm((current) => ({ ...current, assignedTo: event.target.value }))}><option value={user.id}>Myself</option>{assignees.map((person) => <option key={person.id} value={person.id}>{person.name || person.email}</option>)}</select></label> : null}
          </div>
          <label className="planner-description">Details<textarea rows="3" maxLength={3000} value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} placeholder="Add context or the next action…" /></label>
          <div className="form-actions"><button type="submit" className="primary-btn" disabled={saving}>{saving ? 'Saving…' : editingId ? 'Save changes' : 'Create task'}</button></div>
        </form>
      </section>

      <section className="panel">
        <div className="panel-header planner-list-header"><div><h3>My work queue</h3><p className="muted">Open tasks are grouped by due date. Complete tasks to keep your daily summary accurate.</p></div><button type="button" className="secondary-btn" onClick={() => void load()} disabled={loading}>Refresh</button></div>
        <div className="planner-filters">
          {['Today', 'Upcoming', 'Overdue', 'All'].map((item) => <button key={item} type="button" className={filter === item ? 'planner-filter active' : 'planner-filter'} onClick={() => setFilter(item)}>{item}</button>)}
        </div>
        {loading ? <p className="muted">Loading tasks…</p> : visibleTasks.length ? (
          <div className="planner-task-list">
            {visibleTasks.map((task) => (
              <article className={`planner-task priority-${String(task.priority || 'Medium').toLowerCase()}`} key={task.id}>
                <div className="planner-task-main">
                  <div className="planner-task-heading"><h4>{task.title}</h4><span className={`tag ${String(task.status || '').toLowerCase().replace(/\s+/g, '-')}`}>{task.status}</span></div>
                  {task.description ? <p>{task.description}</p> : null}
                  <div className="planner-task-meta"><span>Due: {dateLabel(task.due_date)}</span><span>Priority: {task.priority}</span><span>{task.assigned_to === user?.id ? 'Assigned to you' : 'Assigned to another manager'}</span></div>
                </div>
                <div className="planner-task-actions">
                  {task.status !== 'Completed' && task.status !== 'Cancelled' ? <button type="button" className="small-btn" disabled={saving} onClick={() => void changeStatus(task, 'In Progress')}>Start</button> : null}
                  {task.status !== 'Completed' && task.status !== 'Cancelled' ? <button type="button" className="small-btn primary" disabled={saving} onClick={() => void changeStatus(task, 'Completed')}>Complete</button> : <button type="button" className="small-btn" disabled={saving} onClick={() => void changeStatus(task, 'Open')}>Reopen</button>}
                  <button type="button" className="small-btn" disabled={saving} onClick={() => editTask(task)}>Edit</button>
                  {(user?.role === 'Admin' || task.created_by === user?.id) ? <button type="button" className="small-btn danger" disabled={saving} onClick={() => void deleteTask(task)}>Delete</button> : null}
                </div>
              </article>
            ))}
          </div>
        ) : <div className="empty-state"><h4>No tasks in this view</h4><p>Create a task or switch to another filter to review your work.</p></div>}
      </section>

      <section className="panel">
        <div className="panel-header"><div><h3>Suggested follow-ups</h3><p className="muted">These are reminders derived from current Riiroow records. Nothing is changed until you add a task.</p></div></div>
        {suggestions.length ? <div className="planner-suggestions">{suggestions.slice(0, 12).map((item) => <article key={item.key}><div><strong>{item.title}</strong><p>{item.description}</p><span>Suggested due: {dateLabel(item.dueDate)} · {item.priority} priority</span></div><button type="button" className="small-btn" disabled={saving} onClick={() => void createFromSuggestion(item)}>Add task</button></article>)}</div> : <div className="empty-state"><h4>No suggested follow-ups</h4><p>There are no overdue rent, near-expiry lease or open maintenance reminders based on the currently loaded records.</p></div>}
      </section>
    </div>
  );
}
