import crypto from 'node:crypto';
import argon2 from 'argon2';
import { supabase, hasSupabase } from './supabaseClient.js';
import { loadData, saveData, seedState, summarizeDashboard, calculatePaymentStatus, normalizePaymentRecord, summarizeCollections, findLocalUserById, readLocalUsers } from './store.js';

const propertyName = 'Riiroow Apartments';
const validUuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const localAuthenticationEnabled = () =>
  process.env.RIIROOW_LOCAL_AUTH === 'true' &&
  process.env.NODE_ENV !== 'production' &&
  !process.env.RAILWAY_ENVIRONMENT;
const normalizeRoleValue = (value) => String(value || '').trim();
const normalizeTenantName = (value) =>
  String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (char) => char.toUpperCase());
const assignmentError = (message) => Object.assign(new Error(message), { code: 'TENANT_ASSIGNMENT_VALIDATION' });
const hashPassword = (value) =>
  crypto.pbkdf2Sync(String(value ?? ''), 'riiroow-apartments-v1', 100000, 64, 'sha512').toString('hex');
const passwordMatches = async (storedPassword, candidatePassword) => {
  const stored = String(storedPassword ?? '');
  const candidate = String(candidatePassword ?? '');

  if (!stored || !candidate) {
    return false;
  }

  if (stored.startsWith('$argon2')) {
    try {
      return await argon2.verify(stored, candidate);
    } catch {
      return false;
    }
  }

  return stored === candidate || stored === hashPassword(candidate) || hashPassword(stored) === hashPassword(candidate);
};

const createUuidIfNeeded = (value) => {
  if (!value || validUuidPattern.test(String(value))) {
    return value || crypto.randomUUID();
  }

  const seed = Array.from(String(value)).reduce((acc, char) => acc + char.charCodeAt(0), 0);
  return crypto.randomUUID().replace(/^[0-9a-f]{8}/, seed.toString(16).padStart(8, '0').slice(0, 8));
};

const toLegacyUnit = (row = {}) => ({
  id: row.id,
  unitNumber: row.unit_number ?? row.unitNumber,
  propertyId: row.property_id ?? row.propertyId ?? null,
  floor: row.floor ?? 1,
  bedrooms: row.bedrooms ?? 1,
  rent: Number(row.rent ?? 0),
  status: row.status ?? 'vacant',
  tenantId: row.tenant_id ?? row.tenantId ?? null,
  leaseId: row.lease_id ?? row.leaseId ?? null,
  lastPaymentDate: row.last_payment_date ?? row.lastPaymentDate ?? null,
  occupancy: row.occupancy ?? (row.status === 'occupied' ? 'Occupied' : 'Vacant'),
});

const toLegacyTenant = (row = {}) => ({
  id: row.id,
  tenantNumber: row.tenant_number ?? row.tenantNumber ?? null,
  name: row.name,
  unitId: row.unit_id ?? row.unitId ?? null,
  unitNumber: row.unit_number ?? row.unitNumber,
  email: row.email,
  phone: row.phone,
  moveInDate: row.move_in_date ?? row.moveInDate,
  status: row.status ?? 'Active',
  photoStoragePath: row.photo_storage_path ?? row.photoStoragePath ?? null,
});

const toLegacyLease = (row = {}) => ({
  id: row.id,
  tenantId: row.tenant_id ?? row.tenantId,
  unitId: row.unit_id ?? row.unitId ?? null,
  propertyId: row.property_id ?? row.propertyId ?? null,
  unitNumber: row.unit_number ?? row.unitNumber,
  startDate: row.start_date ?? row.startDate,
  endDate: row.end_date ?? row.endDate,
  monthlyRent: Number(row.monthly_rent ?? row.monthlyRent ?? 0),
  securityDeposit: Number(row.security_deposit ?? row.securityDeposit ?? 0),
  status: row.status ?? 'Active',
  notes: row.notes ?? '',
  agreementClauses: row.agreement_clauses ?? row.agreementClauses ?? null,
  notesTranslations: row.notes_translations ?? row.notesTranslations ?? {},
  documentLanguage: ['en', 'so', 'ar'].includes(row.document_language ?? row.documentLanguage) ? (row.document_language ?? row.documentLanguage) : 'en',
});

const toLegacyPayment = (row = {}) => {
  const normalized = normalizePaymentRecord(row);

  return {
    id: normalized.id,
    tenantId: normalized.tenant_id ?? normalized.tenantId,
    unitId: normalized.unit_id ?? normalized.unitId ?? null,
    unitNumber: normalized.unit_number ?? normalized.unitNumber,
    amount: Number(normalized.amount ?? 0),
    paidAmount: Number(normalized.paidAmount ?? 0),
    remainingAmount: Number(normalized.remainingAmount ?? 0),
    dueDate: normalized.due_date ?? normalized.dueDate,
    paidDate: normalized.paid_date ?? normalized.paidDate ?? null,
    status: normalized.status,
    method: normalized.method ?? 'Unknown',
    notes: normalized.notes ?? '',
  };
};

const toLegacyMaintenance = (row = {}) => ({
  id: row.id,
  unitNumber: row.unit_number ?? row.unitNumber,
  title: row.title,
  description: row.description,
  status: row.status ?? 'Pending',
  priority: row.priority ?? 'Medium',
  assignedTechnician: row.assigned_technician ?? row.assignedTechnician ?? '',
  requestDate: row.request_date ?? row.requestDate ?? (row.created_at ? new Date(row.created_at).toISOString().slice(0, 10) : null),
  dueDate: row.due_date ?? row.dueDate ?? null,
  completionDate: row.completion_date ?? row.completionDate ?? null,
  reminderAt: row.reminder_at ?? row.reminderAt ?? null,
  notes: row.notes ?? '',
  createdAt: row.created_at ? new Date(row.created_at).toISOString().slice(0, 10) : null,
});

const summarizeTenantPayments = (payments) => {
  const normalizedPayments = (payments || []).map((payment) => normalizePaymentRecord(payment));

  return normalizedPayments.reduce((totals, payment) => {
    const amount = Number(payment.amount || 0);
    const paidAmount = Number(payment.paidAmount || 0);
    const remainingAmount = Number(payment.remainingAmount || 0);

    totals.totalRentDue += amount;
    totals.totalPaid += paidAmount;
    totals.totalRemaining += remainingAmount;

    if (payment.status === 'Paid') {
      totals.totalPaid += 0;
    }
    if (payment.status === 'Outstanding') totals.totalOutstanding += remainingAmount;
    if (payment.status === 'Overdue') totals.totalOverdue += remainingAmount;

    return totals;
  }, {
    totalRentDue: 0,
    totalPaid: 0,
    totalRemaining: 0,
    totalOutstanding: 0,
    totalOverdue: 0,
  });
};

export const toLegacyUser = (row = {}) => ({
  id: row.id,
  name: row.name,
  email: row.email,
  password: row.password,
  role: normalizeRoleValue(row.role),
  permissions: Array.isArray(row.permissions) ? row.permissions : [],
});

const ensureProperty = async () => {
  if (!supabase) return null;

  const { data: existingProperty, error: propertyError } = await supabase
    .from('properties')
    .select('id')
    .eq('name', propertyName)
    .maybeSingle();

  if (propertyError) {
    throw propertyError;
  }

  if (existingProperty) {
    return existingProperty.id;
  }

  const { data: createdProperty, error: createError } = await supabase
    .from('properties')
    .insert([
      {
        name: propertyName,
        address: '1250 North Residence Blvd',
        city: 'Dallas',
        state: 'TX',
        zip_code: '75204',
        floors: 5,
      },
    ])
    .select('id')
    .single();

  if (createError) {
    throw createError;
  }

  return createdProperty.id;
};

const upsertSeedData = async () => {
  if (!supabase) return;

  const propertyId = await ensureProperty();
  if (!propertyId) return;

  const seeded = seedState();
  const seededUnitIds = Object.fromEntries(seeded.units.map((unit, index) => [unit.unitNumber, crypto.randomUUID()]));
  const seededTenantIds = Object.fromEntries(seeded.tenants.map((tenant) => [tenant.unitNumber, crypto.randomUUID()]));
  const seededLeaseIds = Object.fromEntries(seeded.leases.map((lease) => [lease.unitNumber, crypto.randomUUID()]));
  const seededPaymentIds = Object.fromEntries(seeded.payments.map((payment) => [payment.unitNumber, crypto.randomUUID()]));
  const seededMaintenanceIds = Object.fromEntries(seeded.maintenance.map((entry) => [entry.unitNumber, crypto.randomUUID()]));

  const unitRows = seeded.units.map((unit) => ({
    id: seededUnitIds[unit.unitNumber],
    property_id: propertyId,
    unit_number: Number(unit.unitNumber),
    floor: Number(unit.floor),
    bedrooms: Number(unit.bedrooms),
    bathrooms: 2,
    rent: Number(unit.rent),
    status: unit.status,
    occupancy: unit.occupancy,
    last_payment_date: unit.lastPaymentDate,
  }));

  const tenantRows = seeded.tenants.map((tenant) => ({
    id: seededTenantIds[tenant.unitNumber],
    property_id: propertyId,
    name: tenant.name,
    email: tenant.email,
    phone: tenant.phone,
    unit_number: Number(tenant.unitNumber),
    move_in_date: tenant.moveInDate,
    status: tenant.status,
  }));

  const leaseRows = seeded.leases.map((lease) => ({
    id: seededLeaseIds[lease.unitNumber],
    property_id: propertyId,
    tenant_id: seededTenantIds[lease.unitNumber],
    unit_id: seededUnitIds[lease.unitNumber],
    unit_number: Number(lease.unitNumber),
    start_date: lease.startDate,
    end_date: lease.endDate,
    monthly_rent: Number(lease.monthlyRent),
    status: lease.status,
  }));

  const paymentRows = seeded.payments.map((payment) => ({
    id: seededPaymentIds[payment.unitNumber],
    property_id: propertyId,
    tenant_id: seededTenantIds[payment.unitNumber],
    unit_id: seededUnitIds[payment.unitNumber],
    unit_number: Number(payment.unitNumber),
    amount: Number(payment.amount),
    due_date: payment.dueDate,
    paid_date: payment.paidDate,
    status: payment.status,
    method: payment.method,
  }));

  const maintenanceRows = seeded.maintenance.map((entry) => ({
    id: seededMaintenanceIds[entry.unitNumber],
    property_id: propertyId,
    tenant_id: seededTenantIds[entry.unitNumber],
    unit_id: seededUnitIds[entry.unitNumber],
    unit_number: Number(entry.unitNumber),
    title: entry.title,
    description: entry.description,
    priority: entry.priority,
    status: entry.status,
  }));

  const userRows = seeded.users.map((user) => ({
    id: crypto.randomUUID(),
    name: user.name,
    email: user.email,
    password: user.password,
    role: user.role,
    permissions: user.permissions,
    is_active: true,
  }));

  await supabase.from('units').upsert(unitRows, { onConflict: 'id' });
  await supabase.from('tenants').upsert(tenantRows, { onConflict: 'id' });
  await supabase.from('leases').upsert(leaseRows, { onConflict: 'id' });
  await supabase.from('payments').upsert(paymentRows, { onConflict: 'id' });
  await supabase.from('maintenance_requests').upsert(maintenanceRows, { onConflict: 'id' });
  await supabase.from('users').upsert(userRows, { onConflict: 'email' });
};

const ensureSupabaseDataExists = async () => {
  if (!supabase) return;

  const [{ data: units }, { data: tenants }, { data: users }] = await Promise.all([
    supabase.from('units').select('id').limit(1),
    supabase.from('tenants').select('id').limit(1),
    supabase.from('users').select('id').limit(1),
  ]);

  if ((!units || units.length === 0) || (!tenants || tenants.length === 0) || (!users || users.length === 0)) {
    // Automatic demo seeding disabled to protect existing database data.
  }
};

export const getDashboard = async () => {
  if (supabase) {
    try {
      const [unitsResult, tenantsResult, leasesResult, paymentsResult, maintenanceResult] = await Promise.all([
        supabase.from('units').select('*').order('unit_number', { ascending: true }),
        supabase.from('tenants').select('*').order('name', { ascending: true }),
        supabase.from('leases').select('*').order('start_date', { ascending: false }),
        supabase.from('payments').select('*').order('due_date', { ascending: false }),
        supabase.from('maintenance_requests').select('*').order('created_at', { ascending: false }),
      ]);

      const units = (unitsResult.data || []).map(toLegacyUnit);
      const tenants = (tenantsResult.data || []).map(toLegacyTenant);
      const leases = (leasesResult.data || []).map(toLegacyLease);
      const payments = (paymentsResult.data || []).map(toLegacyPayment);
      const maintenance = (maintenanceResult.data || []).map(toLegacyMaintenance);

      const totalUnits = units.length;
      const occupiedUnits = units.filter((unit) => unit.status === 'occupied').length;
      const vacantUnits = totalUnits - occupiedUnits;
      const totalMonthlyRent = units.reduce((sum, unit) => sum + Number(unit.rent || 0), 0);
      const totalPaid = payments.reduce((sum, payment) => sum + Number(payment.paidAmount || 0), 0);
      const collectionStats = summarizeCollections(payments);
      const totalOutstanding = payments.filter((payment) => payment.status === 'Outstanding').reduce((sum, payment) => sum + Number(payment.remainingAmount || 0), 0);
      const totalOverdue = payments.filter((payment) => payment.status === 'Overdue').reduce((sum, payment) => sum + Number(payment.remainingAmount || 0), 0);
      const openMaintenance = maintenance.filter((item) => item.status !== 'Resolved').length;

      return {
        stats: {
          totalUnits,
          occupiedUnits,
          vacantUnits,
          totalMonthlyRent,
          paidPayments: totalPaid,
          ...collectionStats,
          totalOutstanding,
          totalOverdue,
          overduePayments: totalOutstanding + totalOverdue,
          openMaintenance,
          occupancyRate: totalUnits ? Math.round((occupiedUnits / totalUnits) * 100) : 0,
        },
        units,
        tenants,
        leases,
        payments,
        maintenance,
      };
    } catch (error) {
      console.warn('Supabase dashboard query failed, using local fallback data.', error?.message || error);
    }
  }

  const state = loadData();
  return {
    ...summarizeDashboard(state),
    units: state.units.map(toLegacyUnit),
  };
};

export const getUnits = async () => {
  if (supabase) {
    try {
      const { data, error } = await supabase.from('units').select('*').order('unit_number', { ascending: true });
      if (error) throw error;
      return (data || []).map(toLegacyUnit);
    } catch (error) {
      console.warn('Supabase units query failed, using local fallback data.', error?.message || error);
    }
  }

  return loadData().units.map(toLegacyUnit);
};

export const getTenants = async () => {
  if (supabase) {
    try {
      const { data, error } = await supabase.from('tenants').select('*').order('name', { ascending: true });
      if (error) throw error;
      return (data || []).map(toLegacyTenant);
    } catch (error) {
      console.warn('Supabase tenants query failed, using local fallback data.', error?.message || error);
    }
  }

  return loadData().tenants.map(toLegacyTenant);
};

export const getTenantPhotoRecord = async (tenantId) => {
  if (!supabase) {
    throw Object.assign(new Error('Tenant photo database storage is unavailable.'), { code: 'TENANT_PHOTO_STORAGE_UNAVAILABLE' });
  }

  const propertyId = await ensureProperty();
  if (!propertyId) {
    throw Object.assign(new Error('Riiroow property could not be identified.'), { code: 'TENANT_PROPERTY_UNAVAILABLE' });
  }

  const { data, error } = await supabase
    .from('tenants')
    .select('id, photo_storage_path')
    .eq('id', tenantId)
    .eq('property_id', propertyId)
    .maybeSingle();

  if (error) throw error;
  return data;
};

export const updateTenantPhotoStoragePath = async (tenantId, storagePath) => {
  if (!supabase) {
    throw Object.assign(new Error('Tenant photo database storage is unavailable.'), { code: 'TENANT_PHOTO_STORAGE_UNAVAILABLE' });
  }

  const propertyId = await ensureProperty();
  if (!propertyId) {
    throw Object.assign(new Error('Riiroow property could not be identified.'), { code: 'TENANT_PROPERTY_UNAVAILABLE' });
  }

  const { data, error } = await supabase
    .from('tenants')
    .update({ photo_storage_path: storagePath })
    .eq('id', tenantId)
    .eq('property_id', propertyId)
    .select('id, photo_storage_path')
    .maybeSingle();

  if (error) throw error;
  return data;
};
export const getTenantPayments = async (tenantId) => {
  if (supabase) {
    try {
      const propertyId = await ensureProperty();
      const { data: tenant, error: tenantError } = await supabase
        .from('tenants')
        .select('id, name')
        .eq('id', tenantId)
        .eq('property_id', propertyId)
        .maybeSingle();
      if (tenantError) throw tenantError;
      if (!tenant) return null;

      const { data, error } = await supabase
        .from('payments')
        .select('*')
        .eq('tenant_id', tenantId)
        .eq('property_id', propertyId)
        .order('due_date', { ascending: false });
      if (error) throw error;
      const payments = (data || []).map(toLegacyPayment);
      return { tenant, payments, totals: summarizeTenantPayments(payments) };
    } catch (error) {
      console.warn('Supabase tenant payments query failed, using local fallback data.', error?.message || error);
    }
  }

  const state = loadData();
  const tenant = (state.tenants || []).find((entry) => String(entry.id) === String(tenantId));
  if (!tenant) return null;
  const payments = (state.payments || [])
    .filter((entry) => String(entry.tenant_id ?? entry.tenantId) === String(tenantId))
    .map(toLegacyPayment)
    .sort((first, second) => String(second.dueDate || '').localeCompare(String(first.dueDate || '')));
  return { tenant: toLegacyTenant(tenant), payments, totals: summarizeTenantPayments(payments) };
};

export const createLease = async (payload = {}) => {
  const unitId = payload.unit_id ?? payload.unitId ?? null;
  const tenantId = payload.tenant_id ?? payload.tenantId ?? null;
  const unitNumber = Number(payload.unit_number ?? payload.unitNumber);

  const leasePayload = {
    tenant_id: tenantId,
    unit_id: unitId,
    unit_number: unitNumber,
    start_date: payload.start_date ?? payload.startDate,
    end_date: payload.end_date ?? payload.endDate,
    monthly_rent: Number(payload.monthly_rent ?? payload.monthlyRent ?? 0),
    security_deposit: Number(payload.security_deposit ?? payload.securityDeposit ?? 0),
    status: payload.status ?? 'Active',
    notes: payload.notes ?? '',
    agreement_clauses: Array.isArray(payload.agreementClauses) ? payload.agreementClauses : null,
    notes_translations: payload.notesTranslations && typeof payload.notesTranslations === 'object' ? payload.notesTranslations : {},
    document_language: ['en', 'so', 'ar'].includes(payload.documentLanguage ?? payload.document_language) ? (payload.documentLanguage ?? payload.document_language) : 'en',
  };

  const usesLegacyIds =
    (unitId && !validUuidPattern.test(String(unitId))) ||
    (tenantId && !validUuidPattern.test(String(tenantId)));

  const leases = usesLegacyIds
    ? (loadData().leases || []).map(toLegacyLease).map(applyLeaseRuntimeStatus)
    : await getLeases();

  const conflictingLease = leases.find((lease) => {
    const sameUnit =
      (unitId && String(lease.unitId ?? '') === String(unitId)) ||
      (Number.isFinite(unitNumber) && Number(lease.unitNumber) === unitNumber);

    return sameUnit && String(lease.status || '').toLowerCase() === 'active';
  });

  if (conflictingLease) {
    throw Object.assign(
      new Error('The unit already has an active lease.'),
      { code: 'LEASE_VALIDATION' }
    );
  }

  if (usesLegacyIds) {
    const state = loadData();
    const next = {
      id: crypto.randomUUID(),
      ...leasePayload,
    };

    state.leases = state.leases || [];
    state.leases.push(next);
    saveData(state);

    return toLegacyLease(next);
  }

  const result = await createEntity('leases', leasePayload);
  return toLegacyLease(result);
};

export const updateLease = async (id, payload = {}) => {
  const updatePayload = {
    tenant_id: payload.tenant_id ?? payload.tenantId,
    unit_id: payload.unit_id ?? payload.unitId,
    unit_number: Number(payload.unit_number ?? payload.unitNumber),
    start_date: payload.start_date ?? payload.startDate,
    end_date: payload.end_date ?? payload.endDate,
    monthly_rent: Number(payload.monthly_rent ?? payload.monthlyRent ?? 0),
    security_deposit: Number(payload.security_deposit ?? payload.securityDeposit ?? 0),
    status: payload.status ?? 'Active',
    notes: payload.notes ?? '',
    agreement_clauses: Array.isArray(payload.agreementClauses) ? payload.agreementClauses : null,
    notes_translations: payload.notesTranslations && typeof payload.notesTranslations === 'object' ? payload.notesTranslations : {},
    document_language: ['en', 'so', 'ar'].includes(payload.documentLanguage ?? payload.document_language) ? (payload.documentLanguage ?? payload.document_language) : 'en',
  };

  if (!validUuidPattern.test(String(id))) {
    const state = loadData();
    const leases = state.leases || [];
    const index = leases.findIndex((entry) => String(entry.id) === String(id));

    if (index === -1) {
      throw new Error('Record not found.');
    }

    leases[index] = {
      ...leases[index],
      ...updatePayload,
    };

    saveData(state);
    return toLegacyLease(leases[index]);
  }

  const result = await updateEntity('leases', id, updatePayload);
  return toLegacyLease(result);
};

export const terminateLease = async (id, note = '') => {
  const terminationNote = String(note || '').trim();

  if (!validUuidPattern.test(String(id))) {
    const state = loadData();
    const leases = state.leases || [];
    const index = leases.findIndex((entry) => String(entry.id) === String(id));

    if (index === -1) {
      throw new Error('Record not found.');
    }

    const existing = toLegacyLease(leases[index]);
    const existingNotes = String(existing.notes || '').trim();
    const notes = terminationNote && !existingNotes.includes(terminationNote)
      ? [existingNotes, terminationNote].filter(Boolean).join(' ')
      : existingNotes;

    leases[index] = { ...leases[index], status: 'Terminated', notes };
    saveData(state);
    return toLegacyLease(leases[index]);
  }

  if (supabase) {
    // This is an approval-controlled financial/lease action: never fall back
    // to process-local storage if the production database update fails.
    const { data: current, error: readError } = await supabase
      .from('leases')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (readError) throw readError;
    if (!current) throw new Error('Record not found.');

    const existing = toLegacyLease(current);
    const existingNotes = String(existing.notes || '').trim();
    const notes = terminationNote && !existingNotes.includes(terminationNote)
      ? [existingNotes, terminationNote].filter(Boolean).join(' ')
      : existingNotes;

    if (String(existing.status || '').toLowerCase() === 'terminated') {
      return existing;
    }

    const { data, error } = await supabase
      .from('leases')
      .update({ status: 'Terminated', notes })
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return toLegacyLease(data);
  }

  const state = loadData();
  const leases = state.leases || [];
  const index = leases.findIndex((entry) => String(entry.id) === String(id));
  if (index === -1) throw new Error('Record not found.');

  const existing = toLegacyLease(leases[index]);
  const existingNotes = String(existing.notes || '').trim();
  const notes = terminationNote && !existingNotes.includes(terminationNote)
    ? [existingNotes, terminationNote].filter(Boolean).join(' ')
    : existingNotes;
  leases[index] = { ...leases[index], status: 'Terminated', notes };
  saveData(state);
  return toLegacyLease(leases[index]);
};

export const deleteTerminatedLease = async (id) => {
  if (supabase) {
    const { data, error } = await supabase.rpc('admin_delete_terminated_lease_history', {
      p_lease_id: id,
    });
    if (error) {
      if (/only terminated leases/i.test(String(error.message || ''))) {
        throw Object.assign(new Error('Only terminated leases can be permanently deleted.'), { code: 'LEASE_NOT_TERMINATED' });
      }
      if (/lease not found/i.test(String(error.message || ''))) {
        throw new Error('Lease record not found.');
      }
      throw error;
    }
    if (!data) throw new Error('Lease record was not deleted.');
    return true;
  }

  const state = loadData();
  const leases = state.leases || [];
  const index = leases.findIndex((entry) => String(entry.id) === String(id));
  if (index === -1) throw new Error('Lease record not found.');
  if (String(leases[index].status || '').toLowerCase() !== 'terminated') {
    throw Object.assign(new Error('Only terminated leases can be permanently deleted.'), { code: 'LEASE_NOT_TERMINATED' });
  }
  const lease = leases[index];
  const tenantId = String(lease.tenant_id ?? lease.tenantId ?? '');
  state.leases = leases.filter((entry) => String(entry.id) !== String(id));
  for (const key of ['payments','rentReceipts','securityDepositTransactions','propertyInspections','propertyHandovers','tenantHistoryEntries','tenantHistoryCorrectionRequests','formerTenantRequests','leaseDocuments','leaseDocumentAccess','leaseSigningSessions','leaseSigningEvents','tenantQrAccess','tenantQrSessions']) {
    state[key] = (state[key] || []).filter((entry) => String(entry.lease_id ?? entry.leaseId ?? '') !== String(id));
  }
  saveData(state);
  return true;
};

const applyLeaseRuntimeStatus = (lease) => {
  const normalizedStatus = String(lease.status || '').trim().toLowerCase();

  if (
    normalizedStatus === 'active' &&
    lease.endDate &&
    String(lease.endDate).slice(0, 10) < new Date().toISOString().slice(0, 10)
  ) {
    return {
      ...lease,
      status: 'Expired',
    };
  }

  return lease;
};

export const getLeases = async () => {
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('leases')
        .select('*')
        .order('start_date', { ascending: false });

      if (error) throw error;

      return (data || [])
        .map(toLegacyLease)
        .map(applyLeaseRuntimeStatus);
    } catch (error) {
      console.warn('Supabase leases query failed, using local fallback data.', error?.message || error);
    }
  }

  return (loadData().leases || [])
    .map(toLegacyLease)
    .map(applyLeaseRuntimeStatus);
};

export const getPayments = async () => {
  if (supabase) {
    try {
      const { data, error } = await supabase.from('payments').select('*').order('due_date', { ascending: false });
      if (error) throw error;
      return (data || []).map(toLegacyPayment);
    } catch (error) {
      console.warn('Supabase payments query failed, using local fallback data.', error?.message || error);
    }
  }

  return (loadData().payments || []).map(toLegacyPayment);
};

export const getMaintenance = async () => {
  if (supabase) {
    try {
      const { data, error } = await supabase.from('maintenance_requests').select('*').order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []).map(toLegacyMaintenance);
    } catch (error) {
      console.warn('Supabase maintenance query failed, using local fallback data.', error?.message || error);
    }
  }

  return loadData().maintenance;
};

export const getUsers = async () => {
  if (supabase) {
    try {
      const { data, error } = await supabase.from('users').select('*');
      if (error) throw error;
      return (data || []).map(toLegacyUser);
    } catch (error) {
      console.warn('Supabase users query failed, using local fallback data.', error?.message || error);
    }
  }

  return loadData().users;
};

export const updateUserPassword = async (userId, password) => {
  const passwordHash = await argon2.hash(String(password), {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });

  if (supabase) {
    const { data, error } = await supabase
      .from('users')
      .update({ password: passwordHash })
      .eq('id', userId)
      .select('id, email, role')
      .maybeSingle();
    if (error) throw error;
    if (!data) throw new Error('User not found or password could not be updated.');
    return data;
  }

  if (!localAuthenticationEnabled()) {
    throw new Error('Local authentication is disabled; configure the user database.');
  }
  const state = loadData();
  const target = (state.users || []).find((entry) => String(entry.id) === String(userId));
  if (!target) throw new Error('User not found.');
  target.password = passwordHash;
  saveData(state);
  return { id: target.id, email: target.email, role: target.role };
};

export const getAuthenticatedUserById = async (id) => {
  if (supabase) {
    const { data, error } = await supabase
      .from('users')
      .select('id, role, is_active')
      .eq('id', id)
      .maybeSingle();

    if (error) throw error;
    return data;
  }

  if (!localAuthenticationEnabled()) {
    throw new Error('Local authentication is disabled; configure the user database or explicitly enable local development auth.');
  }

  return findLocalUserById(id);
};

export const loginUser = async ({ email, password }) => {
  if (supabase) {
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .eq('email', String(email).toLowerCase())
      .limit(20);

    if (error) throw error;

    let matchingUser = null;
    for (const entry of data || []) {
      if (entry.is_active === true && await passwordMatches(entry.password, password)) {
        matchingUser = entry;
        break;
      }
    }

    if (!matchingUser) {
      return null;
    }

    if (
      String(matchingUser.role || '').trim().toLowerCase() === 'manager' &&
      !String(matchingUser.password || '').startsWith('$argon2')
    ) {
      const upgradedHash = await argon2.hash(String(password), {
        type: argon2.argon2id,
        memoryCost: 65536,
        timeCost: 3,
        parallelism: 1,
      });
      const { data: updatedUser, error: updateError } = await supabase
        .from('users')
        .update({ password: upgradedHash })
        .eq('id', matchingUser.id)
        .select('id')
        .maybeSingle();

      if (updateError) throw updateError;
      if (!updatedUser) {
        throw new Error('Manager password security upgrade could not be saved.');
      }
      matchingUser.password = upgradedHash;
    }

    const user = toLegacyUser(matchingUser);
    const { password: _password, ...safeUser } = user;
    return {
      user: safeUser,
      permissions: safeUser.permissions,
    };
  }

  if (!localAuthenticationEnabled()) {
    throw new Error('Local authentication is disabled; configure the user database or explicitly enable local development auth.');
  }

  let user = null;
  for (const entry of readLocalUsers()) {
    if (
      entry.is_active === true &&
      entry.email.toLowerCase() === String(email || '').toLowerCase()
      && await passwordMatches(entry.password, password)
    ) {
      user = entry;
      break;
    }
  }

  if (!user) {
    return null;
  }

  if (
    String(user.role || '').trim().toLowerCase() === 'manager' &&
    !String(user.password || '').startsWith('$argon2')
  ) {
    const upgradedHash = await argon2.hash(String(password), {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 1,
    });
    const state = loadData();
    const storedUser = (state.users || []).find((entry) => String(entry.id) === String(user.id));
    if (!storedUser) {
      throw new Error('Manager password security upgrade could not be saved.');
    }
    storedUser.password = upgradedHash;
    saveData(state);
    user.password = upgradedHash;
  }

  const { password: _password, ...safeUser } = user;
  return {
    user: safeUser,
    permissions: safeUser.permissions,
  };
};

const resolveLocalUnit = (state, unitId, unitNumber) => {
  const normalizedUnitNumber = Number(unitNumber);
  const unit = (state.units || []).find((entry) => (
    (unitId && String(entry.id) === String(unitId))
    || (!unitId && Number(entry.unit_number ?? entry.unitNumber) === normalizedUnitNumber)
  ));

  if (!unit) {
    throw assignmentError('Selected unit does not exist.');
  }

  return unit;
};

const hasOtherActiveLocalTenant = (state, unit, tenantId) => (state.tenants || []).some((tenant) => (
  tenant.id !== tenantId
  && tenant.status === 'Active'
  && ((tenant.unit_id && String(tenant.unit_id) === String(unit.id))
    || (!tenant.unit_id && Number(tenant.unit_number ?? tenant.unitNumber) === Number(unit.unit_number ?? unit.unitNumber)))
));

const synchronizeLocalUnit = (unit, tenantId, isActive) => {
  unit.status = isActive ? 'occupied' : 'vacant';
  unit.occupancy = isActive ? 'Occupied' : 'Vacant';
  unit.tenant_id = isActive ? tenantId : null;
};

const getSupabaseUnit = async (propertyId, unitId, unitNumber) => {
  let query = supabase.from('units').select('*').eq('property_id', propertyId);
  query = unitId ? query.eq('id', unitId) : query.eq('unit_number', Number(unitNumber));
  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  if (!data) throw assignmentError('Selected unit does not exist.');
  return data;
};

const assertSupabaseUnitAvailable = async (propertyId, unit, tenantId) => {
  let query = supabase
    .from('tenants')
    .select('id')
    .eq('property_id', propertyId)
    .eq('unit_id', unit.id)
    .eq('status', 'Active');
  if (tenantId) query = query.neq('id', tenantId);
  const { data, error } = await query.limit(1);

  if (error) throw error;
  if (data?.length) throw assignmentError('This unit is already assigned to an active tenant.');
};

export const createTenant = async (payload) => {
  payload = { ...payload, name: normalizeTenantName(payload.name) };
  if (supabase) {
    try {
      const propertyId = await ensureProperty();
      const unit = await getSupabaseUnit(propertyId, payload.unit_id, payload.unit_number);
      if (payload.status === 'Active') {
        await assertSupabaseUnitAvailable(propertyId, unit);
      }

      const { data, error } = await supabase.from('tenants').insert([{
        ...payload,
        property_id: propertyId,
        unit_id: unit.id,
        unit_number: unit.unit_number,
      }]).select().single();
      if (error) throw error;

      const { error: unitError } = await supabase.from('units').update({
        status: payload.status === 'Active' ? 'occupied' : 'vacant',
        occupancy: payload.status === 'Active' ? 'Occupied' : 'Vacant',
      }).eq('id', unit.id).eq('property_id', propertyId);
      if (unitError) throw unitError;
      return data;
    } catch (error) {
      if (error.code === 'TENANT_ASSIGNMENT_VALIDATION') throw error;
      console.warn('Supabase tenant create failed, writing to local fallback store.', error?.message || error);
    }
  }

  const state = loadData();
  const unit = resolveLocalUnit(state, payload.unit_id, payload.unit_number);
  if (payload.status === 'Active' && hasOtherActiveLocalTenant(state, unit)) {
    throw assignmentError('This unit is already assigned to an active tenant.');
  }

  const tenant = {
    id: crypto.randomUUID(),
    ...payload,
    unit_id: unit.id,
    unit_number: Number(unit.unit_number ?? unit.unitNumber),
  };
  state.tenants = state.tenants || [];
  state.tenants.push(tenant);
  synchronizeLocalUnit(unit, tenant.id, tenant.status === 'Active');
  saveData(state);
  return tenant;
};

export const updateTenant = async (id, payload) => {
  payload = { ...payload, name: normalizeTenantName(payload.name) };
  if (supabase) {
    try {
      const propertyId = await ensureProperty();
      const unit = await getSupabaseUnit(propertyId, payload.unit_id, payload.unit_number);
      if (payload.status === 'Active') {
        await assertSupabaseUnitAvailable(propertyId, unit, id);
      }

      const { data: currentTenant, error: currentError } = await supabase
        .from('tenants')
        .select('unit_id')
        .eq('id', id)
        .eq('property_id', propertyId)
        .single();
      if (currentError) throw currentError;

      const { data, error } = await supabase.from('tenants').update({
        ...payload,
        unit_id: unit.id,
        unit_number: unit.unit_number,
      }).eq('id', id).eq('property_id', propertyId).select().single();
      if (error) throw error;

      if (currentTenant.unit_id && currentTenant.unit_id !== unit.id) {
        await supabase.from('units').update({ status: 'vacant', occupancy: 'Vacant' })
          .eq('id', currentTenant.unit_id).eq('property_id', propertyId);
      }
      const { error: unitError } = await supabase.from('units').update({
        status: payload.status === 'Active' ? 'occupied' : 'vacant',
        occupancy: payload.status === 'Active' ? 'Occupied' : 'Vacant',
      }).eq('id', unit.id).eq('property_id', propertyId);
      if (unitError) throw unitError;
      return data;
    } catch (error) {
      if (error.code === 'TENANT_ASSIGNMENT_VALIDATION') throw error;
      console.warn('Supabase tenant update failed, writing to local fallback store.', error?.message || error);
    }
  }

  const state = loadData();
  const tenants = state.tenants || [];
  const tenantIndex = tenants.findIndex((entry) => String(entry.id) === String(id));
  if (tenantIndex === -1) throw new Error('Record not found.');

  const currentTenant = tenants[tenantIndex];
  const unit = resolveLocalUnit(state, payload.unit_id, payload.unit_number);
  if (payload.status === 'Active' && hasOtherActiveLocalTenant(state, unit, id)) {
    throw assignmentError('This unit is already assigned to an active tenant.');
  }

  const previousUnit = resolveLocalUnit(state, currentTenant.unit_id, currentTenant.unit_number);
  tenants[tenantIndex] = {
    ...currentTenant,
    ...payload,
    unit_id: unit.id,
    unit_number: Number(unit.unit_number ?? unit.unitNumber),
  };
  if (String(previousUnit.id) !== String(unit.id)) {
    synchronizeLocalUnit(previousUnit, null, false);
  }
  synchronizeLocalUnit(unit, id, payload.status === 'Active');
  saveData(state);
  return tenants[tenantIndex];
};

const validatePaymentPayload = (payload) => {
  const amount = Number(payload.amount ?? 0);
  const paidAmount = Number(payload.paidAmount ?? payload.paid_amount ?? 0);

  const dueDate = payload.due_date ?? payload.dueDate ?? null;
  if (!dueDate || String(dueDate).trim() === '') {
    throw Object.assign(new Error('Due date is required.'), { code: 'PAYMENT_VALIDATION' });
  }
  if (Number.isNaN(new Date(dueDate).getTime())) {
    throw Object.assign(new Error('Due date must be a valid date.'), { code: 'PAYMENT_VALIDATION' });
  }

  const tenantId = payload.tenant_id ?? payload.tenantId ?? null;
  if (!tenantId || String(tenantId).trim() === '') {
    throw Object.assign(new Error('Tenant is required.'), { code: 'PAYMENT_VALIDATION' });
  }

  if (amount < 0) {
    throw Object.assign(new Error('Amount must be greater than or equal to 0.'), { code: 'PAYMENT_VALIDATION' });
  }

  if (paidAmount < 0) {
    throw Object.assign(new Error('Paid amount must be greater than or equal to 0.'), { code: 'PAYMENT_VALIDATION' });
  }

  if (paidAmount > amount) {
    throw Object.assign(new Error('Paid amount cannot exceed the total amount due.'), { code: 'PAYMENT_VALIDATION' });
  }
};

const normalizePaymentSchemaPayload = (payload = {}) => {
  const amount = Number(payload.amount ?? 0);
  const paidAmount = Number(payload.paidAmount ?? payload.paid_amount ?? 0);

  return {
    ...payload,
    amount,
    paidAmount,
    paid_amount: paidAmount,
    due_date: payload.dueDate ?? payload.due_date ?? null,
    paid_date: payload.paidDate ?? payload.paid_date ?? null,
    status: calculatePaymentStatus({
      ...payload,
      amount,
      paidAmount,
      dueDate: payload.dueDate ?? payload.due_date ?? null,
      paidDate: payload.paidDate ?? payload.paid_date ?? null,
    }),
  };
};

const getLocalPaymentContext = (state, payload) => {
  const tenant = (state.tenants || []).find((entry) => String(entry.id) === String(payload.tenant_id));
  if (!tenant) throw assignmentError('Selected tenant does not exist.');

  const tenantUnitNumber = Number(tenant.unit_number ?? tenant.unitNumber);
  const unit = (state.units || []).find((entry) => (
    (payload.unit_id && String(entry.id) === String(payload.unit_id))
    || (!payload.unit_id && tenant.unit_id && String(entry.id) === String(tenant.unit_id))
    || (!payload.unit_id && !tenant.unit_id && Number(entry.unit_number ?? entry.unitNumber) === tenantUnitNumber)
  ));
  if (!unit) throw assignmentError('Selected unit does not exist.');

  const unitNumber = Number(unit.unit_number ?? unit.unitNumber);
  if (unitNumber !== Number(payload.unit_number)
    || (tenant.unit_id && String(tenant.unit_id) !== String(unit.id))
    || (!tenant.unit_id && tenantUnitNumber !== unitNumber)) {
    throw assignmentError('Selected unit does not match the selected tenant.');
  }

  return { unit, unitNumber };
};

const getSupabasePaymentContext = async (propertyId, payload) => {
  const tenantId = payload.tenant_id ?? payload.tenantId;
  const unitId = payload.unit_id ?? payload.unitId;
  const unitNumber = payload.unit_number ?? payload.unitNumber;

  const { data: tenant, error: tenantError } = await supabase
    .from('tenants')
    .select('id, unit_id, unit_number')
    .eq('id', tenantId)
    .eq('property_id', propertyId)
    .maybeSingle();
  if (tenantError) throw tenantError;
  if (!tenant) throw assignmentError('Selected tenant does not exist.');

  const unit = await getSupabaseUnit(propertyId, unitId, unitNumber);
  if ((tenant.unit_id && String(tenant.unit_id) !== String(unit.id))
    || (!tenant.unit_id && Number(tenant.unit_number) !== Number(unit.unit_number))) {
    throw assignmentError('Selected unit does not match the selected tenant.');
  }

  return { unit };
};

export const createPayment = async (payload) => {
  validatePaymentPayload(payload);
  if (Number(payload.paidAmount ?? payload.paid_amount ?? 0) > 0) {
    throw Object.assign(
      new Error('Rent receipts must be recorded through the financial receipts workflow with an actual receipt date.'),
      { code: 'PAYMENT_VALIDATION' }
    );
  }
  if (payload.paidDate ?? payload.paid_date) {
    throw Object.assign(
      new Error('Receipt dates must be recorded through the financial receipts workflow.'),
      { code: 'PAYMENT_VALIDATION' }
    );
  }

  if (supabase) {
    try {
      const propertyId = await ensureProperty();
      const { unit } = await getSupabasePaymentContext(propertyId, payload);
      const normalizedPayment = normalizePaymentSchemaPayload({
        ...payload,
        unit_id: unit.id,
        unit_number: unit.unit_number,
      });

      const paymentPayload = {
        property_id: propertyId,
        tenant_id: normalizedPayment.tenant_id ?? normalizedPayment.tenantId ?? payload.tenant_id ?? payload.tenantId ?? null,
        unit_id: normalizedPayment.unit_id,
        unit_number: normalizedPayment.unit_number,
        amount: normalizedPayment.amount,
        paid_amount: normalizedPayment.paid_amount ?? normalizedPayment.paidAmount ?? 0,
        due_date: normalizedPayment.due_date ?? normalizedPayment.dueDate ?? null,
        paid_date: normalizedPayment.paid_date ?? normalizedPayment.paidDate ?? null,
        status: normalizedPayment.status,
        method: normalizedPayment.method ?? null,
        notes: normalizedPayment.notes ?? '',
      };

      const { data, error } = await supabase.from('payments').insert([paymentPayload]).select().single();
      if (error) throw error;
      return normalizePaymentRecord({ ...data, paidAmount: data.paid_amount ?? data.paidAmount ?? 0 });
    } catch (error) {
      if (error.code === 'TENANT_ASSIGNMENT_VALIDATION' || error.code === 'PAYMENT_VALIDATION') throw error;
      console.warn('Supabase payment create failed, writing to local fallback store.', error?.message || error);
    }
  }

  const state = loadData();
  const { unit, unitNumber } = getLocalPaymentContext(state, payload);
  const payment = normalizePaymentRecord({
    id: crypto.randomUUID(),
    ...normalizePaymentSchemaPayload({
      ...payload,
      unit_id: unit.id,
      unit_number: unitNumber,
    }),
  });
  state.payments = state.payments || [];
  state.payments.push(payment);
  saveData(state);
  return payment;
};

export const updatePayment = async (id, payload) => {
  validatePaymentPayload(payload);

  if (supabase) {
    try {
      const propertyId = await ensureProperty();
      const { data: existingPayment, error: existingPaymentError } = await supabase
        .from('payments')
        .select('paid_amount, paid_date, method')
        .eq('id', id)
        .eq('property_id', propertyId)
        .maybeSingle();
      if (existingPaymentError) throw existingPaymentError;
      if (!existingPayment) throw new Error('Record not found.');
      const existingPaidAmount = Number(existingPayment.paid_amount ?? 0);
      const requestedPaidAmount = payload.paidAmount ?? payload.paid_amount;
      if (requestedPaidAmount !== undefined && Number(requestedPaidAmount) !== existingPaidAmount) {
        throw Object.assign(
          new Error('Rent receipts must be recorded through the financial receipts workflow with an actual receipt date.'),
          { code: 'PAYMENT_VALIDATION' }
        );
      }
      const { unit } = await getSupabasePaymentContext(propertyId, payload);

      const normalizedPayment = normalizePaymentSchemaPayload({
        ...payload,
        unit_id: unit.id,
        unit_number: unit.unit_number,
        paidAmount: existingPaidAmount,
        paid_date: existingPayment.paid_date,
      });

      const paymentPayload = {
          tenant_id: normalizedPayment.tenant_id ?? normalizedPayment.tenantId ?? payload.tenant_id ?? payload.tenantId ?? null,
        unit_id: normalizedPayment.unit_id,
        unit_number: normalizedPayment.unit_number,
        amount: normalizedPayment.amount,
        due_date: normalizedPayment.due_date ?? normalizedPayment.dueDate ?? null,
        status: normalizedPayment.status,
        notes: normalizedPayment.notes ?? '',
      };

      const { data, error } = await supabase
        .from('payments')
        .update(paymentPayload)
        .eq('id', id)
        .eq('property_id', propertyId)
        .select()
        .single();

      if (error) throw error;

      return normalizePaymentRecord({
        ...data,
        paidAmount: data.paid_amount ?? data.paidAmount ?? 0,
      });
    } catch (error) {
      if (error.code === 'TENANT_ASSIGNMENT_VALIDATION' || error.code === 'PAYMENT_VALIDATION') throw error;
      console.warn('Supabase payment update failed, writing to local fallback store.', error?.message || error);
    }
  }

  const state = loadData();
  const payments = state.payments || [];
  const paymentIndex = payments.findIndex((entry) => String(entry.id) === String(id));
  if (paymentIndex === -1) throw new Error('Record not found.');
  const existingPayment = payments[paymentIndex];
  const existingPaidAmount = Number(existingPayment.paid_amount ?? existingPayment.paidAmount ?? 0);
  const requestedPaidAmount = payload.paidAmount ?? payload.paid_amount;
  if (requestedPaidAmount !== undefined && Number(requestedPaidAmount) !== existingPaidAmount) {
    throw Object.assign(
      new Error('Rent receipts must be recorded through the financial receipts workflow with an actual receipt date.'),
      { code: 'PAYMENT_VALIDATION' }
    );
  }
  const { unit, unitNumber } = getLocalPaymentContext(state, payload);
  payments[paymentIndex] = normalizePaymentRecord({
    ...existingPayment,
    ...normalizePaymentSchemaPayload({
      ...payload,
      unit_id: unit.id,
      unit_number: unitNumber,
      paidAmount: existingPaidAmount,
      paid_date: existingPayment.paid_date ?? existingPayment.paidDate ?? null,
      method: existingPayment.method,
    }),
    paid_amount: existingPaidAmount,
    paid_date: existingPayment.paid_date ?? existingPayment.paidDate ?? null,
    method: existingPayment.method,
  });
  saveData(state);
  return payments[paymentIndex];
};

export const createEntity = async (entityName, payload) => {
  if (supabase) {
    try {
      const propertyId = await ensureProperty();
      const insertPayload = {
        ...payload,
        property_id: propertyId,
        id: payload.id || crypto.randomUUID(),
      };

      const { data, error } = await supabase.from(entityName).insert([insertPayload]).select().single();
      if (error) throw error;
      return data;
    } catch (error) {
      console.warn('Supabase create failed, writing to local fallback store.', error?.message || error);
    }
  }

  const state = loadData();
  const next = { id: crypto.randomUUID(), ...payload };
  state[entityName] = state[entityName] || [];
  state[entityName].push(next);
  saveData(state);
  return next;
};

export const updateEntity = async (entityName, id, payload) => {
  if (supabase) {
    try {
      const { data, error } = await supabase.from(entityName).update(payload).eq('id', id).select().single();
      if (error) throw error;
      return data;
    } catch (error) {
      console.warn('Supabase update failed, writing to local fallback store.', error?.message || error);
    }
  }

  const state = loadData();
  const list = state[entityName] || [];
  const index = list.findIndex((entry) => entry.id === id);
  if (index === -1) {
    throw new Error('Record not found.');
  }
  list[index] = { ...list[index], ...payload };
  saveData(state);
  return list[index];
};

export const deleteEntity = async (entityName, id) => {
  if (supabase) {
    if (entityName === 'tenants') {
      const { data, error } = await supabase.rpc('admin_delete_tenant_history', {
        p_tenant_id: id,
      });
      if (error) {
        if (/terminate all tenant leases/i.test(String(error.message || ''))) {
          throw Object.assign(new Error('Terminate all tenant leases before permanently deleting the tenant.'), { code: 'TENANT_HAS_ACTIVE_LEASE' });
        }
        if (/tenant not found/i.test(String(error.message || ''))) throw new Error('Tenant record not found.');
        throw error;
      }
      if (!data) throw new Error('Tenant record was not deleted.');
      return true;
    }

    try {
      const { error } = await supabase.from(entityName).delete().eq('id', id);
      if (error) throw error;
      return true;
    } catch (error) {
      console.error('Supabase delete failed; deletion was not completed.', error?.message || error);
      throw error;
    }
  }

  const state = loadData();

  if (entityName === 'tenants') {
    const tenantId = String(id);
    const hasRelatedRecord = (entries = []) =>
      (entries || []).some(
        (entry) => String(entry.tenant_id ?? entry.tenantId ?? '') === tenantId,
      );

    if (hasRelatedRecord(state.leases) || hasRelatedRecord(state.payments)) {
      throw Object.assign(
        new Error('Tenants with historical records cannot be deleted. Terminate the lease instead to preserve records.'),
        { code: 'TENANT_HAS_HISTORY' },
      );
    }
  }

  const list = state[entityName] || [];
  state[entityName] = list.filter((entry) => entry.id !== id);
  saveData(state);
  return true;
};






// Security deposit accounting. Deposit transactions never use the rent payments table.
const normalizeDepositMoney = (value) => {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) {
    throw Object.assign(new Error('Amount must be a valid non-negative number.'), { code: 'DEPOSIT_VALIDATION' });
  }
  return Math.round((amount + Number.EPSILON) * 100) / 100;
};

const summarizeSecurityDeposit = (lease, transactions) => {
  const agreedDeposit = normalizeDepositMoney(
    lease.security_deposit ?? lease.securityDeposit ?? 0
  );

  const depositReceived = transactions
    .filter((item) => item.transaction_type === 'payment')
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);

  const totalDeductions = transactions
    .filter((item) => item.transaction_type === 'deduction')
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);

  const totalRefunded = transactions
    .filter((item) => item.transaction_type === 'refund')
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);

  return {
    leaseId: lease.id,
    agreedDeposit,
    depositReceived: Math.round(depositReceived * 100) / 100,
    outstandingDeposit: Math.round(Math.max(0, agreedDeposit - depositReceived) * 100) / 100,
    totalDeductions: Math.round(totalDeductions * 100) / 100,
    totalRefunded: Math.round(totalRefunded * 100) / 100,
    availableDeposit: Math.round((depositReceived - totalDeductions - totalRefunded) * 100) / 100,
    transactions,
  };
};

export const getSecurityDepositSummary = async (leaseId) => {
  if (supabase) {
    const { data: lease, error: leaseError } = await supabase
      .from('leases')
      .select('id, security_deposit')
      .eq('id', leaseId)
      .maybeSingle();

    if (leaseError) throw leaseError;
    if (!lease) {
      throw Object.assign(new Error('Lease not found.'), { code: 'NOT_FOUND' });
    }

    const { data: transactions, error: transactionError } = await supabase
      .from('security_deposit_transactions')
      .select('*')
      .eq('lease_id', leaseId)
      .order('transaction_date', { ascending: false })
      .order('created_at', { ascending: false });

    if (transactionError) throw transactionError;

    return summarizeSecurityDeposit(lease, transactions || []);
  }

  const state = loadData();
  const lease = (state.leases || []).find(
    (item) => String(item.id) === String(leaseId)
  );

  if (!lease) {
    throw Object.assign(new Error('Lease not found.'), { code: 'NOT_FOUND' });
  }

  const transactions = (state.securityDepositTransactions || [])
    .filter((item) => String(item.lease_id) === String(leaseId))
    .sort((a, b) => String(b.transaction_date).localeCompare(String(a.transaction_date)));

  return summarizeSecurityDeposit(lease, transactions);
};

export const recordSecurityDepositTransaction = async (leaseId, payload = {}, recordedBy = null) => {
  const type = String(payload.transactionType ?? payload.transaction_type ?? '').trim().toLowerCase();

  if (!['payment', 'deduction', 'refund'].includes(type)) {
    throw Object.assign(new Error('Transaction type must be payment, deduction, or refund.'), { code: 'DEPOSIT_VALIDATION' });
  }

  const amount = Number(payload.amount);
  const roundedAmount = Math.round((amount + Number.EPSILON) * 100) / 100;

  if (
    !Number.isFinite(amount) ||
    amount <= 0 ||
    amount > 1000000000 ||
    amount !== roundedAmount
  ) {
    throw Object.assign(
      new Error('Enter a valid transaction amount with no more than two decimal places.'),
      { code: 'DEPOSIT_VALIDATION' }
    );
  }
  if (roundedAmount <= 0) {
    throw Object.assign(new Error('Transaction amount must be at least 0.01.'), { code: 'DEPOSIT_VALIDATION' });
  }

  const notes = String(payload.notes ?? '').trim();
  if (notes.length > 1000) {
    throw Object.assign(new Error('Notes cannot exceed 1000 characters.'), { code: 'DEPOSIT_VALIDATION' });
  }

  const dateInput = payload.transactionDate ?? payload.transaction_date ?? new Date().toISOString();
  const transactionDate = new Date(dateInput);

  if (!dateInput || Number.isNaN(transactionDate.getTime())) {
    throw Object.assign(new Error('Enter a valid transaction date.'), { code: 'DEPOSIT_VALIDATION' });
  }

  if (supabase) {
    // Do not fall back to local storage on a financial database error.
    // The SQL function locks the lease and validates the balance atomically.
    const { data, error } = await supabase.rpc('record_security_deposit_transaction', {
      p_lease_id: leaseId,
      p_transaction_type: type,
      p_amount: roundedAmount,
      p_transaction_date: transactionDate.toISOString(),
      p_notes: notes,
      p_recorded_by: recordedBy ? String(recordedBy).slice(0, 200) : null,
    });

    if (error) {
      const message = String(error.message || '');
      if (/lease not found/i.test(message)) {
        throw Object.assign(new Error('Lease not found.'), { code: 'NOT_FOUND' });
      }
      if (/invalid|exceeds|must be positive|transaction type/i.test(message)) {
        throw Object.assign(new Error(message), { code: 'DEPOSIT_VALIDATION' });
      }
      throw error;
    }

    return data;
  }

  // Local fallback is supported for development. It does not provide
  // cross-process database locking and must not be used for concurrent production accounting.
  const state = loadData();
  const lease = (state.leases || []).find(
    (item) => String(item.id) === String(leaseId)
  );

  if (!lease) {
    throw Object.assign(new Error('Lease not found.'), { code: 'NOT_FOUND' });
  }

  const transactions = state.securityDepositTransactions || [];
  const summary = summarizeSecurityDeposit(
    lease,
    transactions.filter((item) => String(item.lease_id) === String(leaseId))
  );

  if (type === 'payment' && summary.depositReceived + roundedAmount > summary.agreedDeposit) {
    throw Object.assign(new Error('Payment exceeds the remaining agreed deposit.'), { code: 'DEPOSIT_VALIDATION' });
  }

  if (['deduction', 'refund'].includes(type) && roundedAmount > summary.availableDeposit) {
    throw Object.assign(new Error('Transaction exceeds the available deposit.'), { code: 'DEPOSIT_VALIDATION' });
  }

  const transaction = {
    id: crypto.randomUUID(),
    lease_id: leaseId,
    transaction_type: type,
    amount: roundedAmount,
    transaction_date: transactionDate.toISOString(),
    notes,
    recorded_by: recordedBy ? String(recordedBy).slice(0, 200) : null,
    created_at: new Date().toISOString(),
  };

  state.securityDepositTransactions = [...transactions, transaction];
  saveData(state);
  return transaction;
};
