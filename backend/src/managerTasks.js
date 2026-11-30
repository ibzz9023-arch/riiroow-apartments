import express from 'express';
import { supabaseServiceRole } from './supabaseClient.js';
import { requireRoles } from './authSession.js';

const router = express.Router();
const allowedPriorities = new Set(['Low', 'Medium', 'High', 'Urgent']);
const allowedStatuses = new Set(['Open', 'In Progress', 'Completed', 'Cancelled']);
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const cleanText = (value) => String(value ?? '').trim();
const isDateOnly = (value) => {
  if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(String(value || ''))) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

const validateAssignee = async (userId) => {
  if (!userId) return null;
  if (!uuidPattern.test(String(userId))) {
    const error = new Error('Choose a valid manager to assign this task.');
    error.statusCode = 400;
    throw error;
  }
  const { data, error } = await supabaseServiceRole
    .from('users')
    .select('id, role, is_active')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  if (!data || data.is_active !== true || !['Manager', 'Admin'].includes(String(data.role || ''))) {
    const invalid = new Error('Tasks can only be assigned to an active Manager or Admin account.');
    invalid.statusCode = 400;
    throw invalid;
  }
  return data.id;
};

const loadTask = async (taskId) => {
  const { data, error } = await supabaseServiceRole
    .from('manager_tasks')
    .select('*')
    .eq('id', taskId)
    .maybeSingle();
  if (error) throw error;
  return data;
};

router.use(requireRoles('Admin', 'Manager'));

router.get('/', async (req, res) => {
  try {
    if (!supabaseServiceRole) return res.status(503).json({ error: 'Task storage is not configured.' });
    let query = supabaseServiceRole
      .from('manager_tasks')
      .select('*')
      .order('due_date', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: false });
    if (req.auth.role === 'Manager') {
      query = query.or(`created_by.eq.${req.auth.sub},assigned_to.eq.${req.auth.sub}`);
    }
    const [{ data: tasks, error }, assigneeResult] = await Promise.all([
      query,
      req.auth.role === 'Admin'
        ? supabaseServiceRole.from('users').select('id, name, email, role').eq('is_active', true).eq('role', 'Manager').order('name')
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (error) throw error;
    if (assigneeResult.error) throw assigneeResult.error;
    return res.json({ tasks: tasks || [], assignees: assigneeResult.data || [] });
  } catch (error) {
    console.error('Load manager tasks error:', error);
    return res.status(500).json({ error: 'Unable to load manager tasks.' });
  }
});

router.post('/', async (req, res) => {
  try {
    if (!supabaseServiceRole) return res.status(503).json({ error: 'Task storage is not configured.' });
    const title = cleanText(req.body?.title);
    const description = cleanText(req.body?.description);
    const dueDate = req.body?.dueDate ? String(req.body.dueDate) : null;
    const priority = allowedPriorities.has(req.body?.priority) ? req.body.priority : 'Medium';
    if (title.length < 3 || title.length > 160) return res.status(400).json({ error: 'Task title must be between 3 and 160 characters.' });
    if (description.length > 3000) return res.status(400).json({ error: 'Task description must be 3,000 characters or fewer.' });
    if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return res.status(400).json({ error: 'Enter a valid due date.' });
    const assignedTo = req.auth.role === 'Admin'
      ? (await validateAssignee(req.body?.assignedTo || req.auth.sub) || req.auth.sub)
      : req.auth.sub;
    const payload = {
      title,
      description,
      due_date: dueDate,
      priority,
      status: 'Open',
      assigned_to: assignedTo,
      created_by: req.auth.sub,
      updated_by: req.auth.sub,
    };
    const { data, error } = await supabaseServiceRole.from('manager_tasks').insert(payload).select('*').single();
    if (error) throw error;
    return res.status(201).json(data);
  } catch (error) {
    console.error('Create manager task error:', error);
    return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Unable to create the task.' });
  }
});

router.patch('/:id', async (req, res) => {
  try {
    if (!supabaseServiceRole) return res.status(503).json({ error: 'Task storage is not configured.' });
    if (!uuidPattern.test(String(req.params.id || ''))) return res.status(400).json({ error: 'Invalid task ID.' });
    const current = await loadTask(req.params.id);
    if (!current) return res.status(404).json({ error: 'Task not found.' });
    const isAdmin = req.auth.role === 'Admin';
    if (!isAdmin && current.created_by !== req.auth.sub && current.assigned_to !== req.auth.sub) {
      return res.status(403).json({ error: 'You cannot update this task.' });
    }
    const updates = { updated_by: req.auth.sub, updated_at: new Date().toISOString() };
    if (req.body?.title !== undefined) {
      const title = cleanText(req.body.title);
      if (title.length < 3 || title.length > 160) return res.status(400).json({ error: 'Task title must be between 3 and 160 characters.' });
      updates.title = title;
    }
    if (req.body?.description !== undefined) {
      const description = cleanText(req.body.description);
      if (description.length > 3000) return res.status(400).json({ error: 'Task description must be 3,000 characters or fewer.' });
      updates.description = description;
    }
    if (req.body?.dueDate !== undefined) {
      const dueDate = req.body.dueDate ? String(req.body.dueDate) : null;
      if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return res.status(400).json({ error: 'Enter a valid due date.' });
      updates.due_date = dueDate;
    }
    if (req.body?.priority !== undefined) {
      if (!allowedPriorities.has(req.body.priority)) return res.status(400).json({ error: 'Choose a valid task priority.' });
      updates.priority = req.body.priority;
    }
    if (req.body?.status !== undefined) {
      if (!allowedStatuses.has(req.body.status)) return res.status(400).json({ error: 'Choose a valid task status.' });
      updates.status = req.body.status;
      updates.completed_at = req.body.status === 'Completed' ? (current.completed_at || new Date().toISOString()) : null;
    }
    if (req.body?.assignedTo !== undefined) {
      if (!isAdmin) return res.status(403).json({ error: 'Only Admin can reassign a task.' });
      updates.assigned_to = await validateAssignee(req.body.assignedTo);
    }
    const { data, error } = await supabaseServiceRole.from('manager_tasks').update(updates).eq('id', current.id).select('*').single();
    if (error) throw error;
    return res.json(data);
  } catch (error) {
    console.error('Update manager task error:', error);
    return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Unable to update the task.' });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    if (!supabaseServiceRole) return res.status(503).json({ error: 'Task storage is not configured.' });
    if (!uuidPattern.test(String(req.params.id || ''))) return res.status(400).json({ error: 'Invalid task ID.' });
    const current = await loadTask(req.params.id);
    if (!current) return res.status(404).json({ error: 'Task not found.' });
    if (req.auth.role !== 'Admin' && current.created_by !== req.auth.sub) {
      return res.status(403).json({ error: 'Only Admin or the task creator can delete this task.' });
    }
    const { error } = await supabaseServiceRole.from('manager_tasks').delete().eq('id', current.id);
    if (error) throw error;
    return res.json({ success: true });
  } catch (error) {
    console.error('Delete manager task error:', error);
    return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Unable to delete the task.' });
  }
});

export const managerTasksRouter = router;
