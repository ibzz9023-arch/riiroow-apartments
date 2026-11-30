import { Router } from 'express';
import { requireRoles } from './authSession.js';
import { supabaseServiceRole } from './supabaseClient.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ASSET_CATEGORIES = [
  'HVAC', 'Plumbing', 'Electrical', 'Generator', 'Pump', 'Elevator',
  'CCTV', 'Intercom', 'Fire Safety', 'Security', 'Appliance', 'Other',
];
const ASSET_STATUSES = ['Operational', 'Needs Attention', 'Out of Service', 'Retired'];
const EVENT_TYPES = ['Inspection', 'Repair', 'Renovation', 'Condition Record', 'Equipment', 'Other'];

const textValue = (value, max = 4000) => String(value ?? '').trim().slice(0, max);
const optionalDate = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const candidate = String(value).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(candidate) ? candidate : undefined;
};
const optionalCost = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 ? amount : undefined;
};

const getPropertyId = async (client) => {
  const { data, error } = await client.from('properties')
    .select('id').eq('name', 'Riiroow Apartments').maybeSingle();
  if (error) throw error;
  return data?.id || null;
};

const ensureUnit = async (client, propertyId, unitId) => {
  if (!unitId) return null;
  if (!UUID_PATTERN.test(String(unitId))) {
    throw Object.assign(new Error('Choose a valid apartment.'), { statusCode: 400 });
  }
  const { data, error } = await client.from('units')
    .select('id, unit_number').eq('id', unitId).eq('property_id', propertyId).maybeSingle();
  if (error) throw error;
  if (!data) throw Object.assign(new Error('The selected apartment was not found.'), { statusCode: 400 });
  return data;
};

const getAssetForProperty = async (client, propertyId, assetId) => {
  if (!assetId) return null;
  if (!UUID_PATTERN.test(String(assetId))) {
    throw Object.assign(new Error('Choose a valid registered asset.'), { statusCode: 400 });
  }
  const { data, error } = await client.from('property_assets')
    .select('id, unit_id').eq('id', assetId).eq('property_id', propertyId).maybeSingle();
  if (error) throw error;
  if (!data) throw Object.assign(new Error('The selected asset was not found.'), { statusCode: 400 });
  return data;
};

export const createPropertyPassportRouter = ({
  client = supabaseServiceRole,
  authorize = requireRoles,
} = {}) => {
  const router = Router();
  const canRead = authorize('Admin', 'Manager', 'Maintenance');
  const canManageAssets = authorize('Admin', 'Manager');
  const canRecordEvents = authorize('Admin', 'Manager', 'Maintenance');

  router.get('/', canRead, async (_req, res) => {
    try {
      if (!client) return res.status(503).json({ error: 'Property records are not configured.' });
      const propertyId = await getPropertyId(client);
      if (!propertyId) return res.status(503).json({ error: 'Riiroow Apartments property record was not found.' });

      const [assetsResult, eventsResult, unitsResult, leasesResult, tenantsResult, maintenanceResult] = await Promise.all([
        client.from('property_assets').select('*').eq('property_id', propertyId).order('asset_name', { ascending: true }),
        client.from('property_passport_events').select('*').eq('property_id', propertyId).order('event_date', { ascending: false }).order('created_at', { ascending: false }).limit(1000),
        client.from('units').select('id, unit_number, floor, status').eq('property_id', propertyId).order('unit_number', { ascending: true }),
        client.from('leases').select('id, tenant_id, unit_id, unit_number, start_date, end_date, status').eq('property_id', propertyId).order('start_date', { ascending: false }),
        client.from('tenants').select('id, name').eq('property_id', propertyId),
        client.from('maintenance_requests').select('id, unit_id, unit_number, title, description, priority, status, request_date, due_date, completion_date, assigned_technician, created_at').eq('property_id', propertyId).order('created_at', { ascending: false }).limit(1000),
      ]);
      for (const result of [assetsResult, eventsResult, unitsResult, leasesResult, tenantsResult, maintenanceResult]) {
        if (result.error) throw result.error;
      }
      const tenantNames = new Map((tenantsResult.data || []).map((tenant) => [tenant.id, tenant.name]));
      const occupancyHistory = (leasesResult.data || []).map((lease) => ({
        ...lease,
        tenant_name: tenantNames.get(lease.tenant_id) || 'Former tenant / unavailable',
      }));
      return res.json({
        assets: assetsResult.data || [],
        events: eventsResult.data || [],
        units: unitsResult.data || [],
        occupancyHistory,
        maintenanceHistory: maintenanceResult.data || [],
      });
    } catch (error) {
      console.error('Property passport load failed:', error?.message || error);
      return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Unable to load property records.' });
    }
  });

  router.post('/assets', canManageAssets, async (req, res) => {
    try {
      if (!client) return res.status(503).json({ error: 'Property records are not configured.' });
      const propertyId = await getPropertyId(client);
      if (!propertyId) return res.status(503).json({ error: 'Riiroow Apartments property record was not found.' });
      const assetName = textValue(req.body?.assetName, 160);
      const category = textValue(req.body?.category, 40);
      const status = textValue(req.body?.status || 'Operational', 40);
      const installedOn = optionalDate(req.body?.installedOn);
      const warrantyExpiresOn = optionalDate(req.body?.warrantyExpiresOn);
      if (!assetName || !ASSET_CATEGORIES.includes(category) || !ASSET_STATUSES.includes(status)) {
        return res.status(400).json({ error: 'Enter an asset name and choose a valid category and status.' });
      }
      if (installedOn === undefined || warrantyExpiresOn === undefined) {
        return res.status(400).json({ error: 'Enter valid installation and warranty dates.' });
      }
      const unit = await ensureUnit(client, propertyId, req.body?.unitId || null);
      const payload = {
        property_id: propertyId,
        unit_id: unit?.id || null,
        asset_name: assetName,
        category,
        description: textValue(req.body?.description, 2000),
        manufacturer: textValue(req.body?.manufacturer, 120),
        model_number: textValue(req.body?.modelNumber, 120),
        serial_number: textValue(req.body?.serialNumber, 160),
        location: textValue(req.body?.location, 160),
        installed_on: installedOn,
        warranty_expires_on: warrantyExpiresOn,
        status,
        notes: textValue(req.body?.notes, 4000),
        created_by: req.auth.sub,
        updated_by: req.auth.sub,
      };
      const { data, error } = await client.from('property_assets').insert([payload]).select('*').single();
      if (error) throw error;
      return res.status(201).json(data);
    } catch (error) {
      console.error('Property asset create failed:', error?.message || error);
      return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Unable to save this asset.' });
    }
  });

  router.patch('/assets/:assetId', canManageAssets, async (req, res) => {
    try {
      if (!client) return res.status(503).json({ error: 'Property records are not configured.' });
      if (!UUID_PATTERN.test(String(req.params.assetId || ''))) return res.status(400).json({ error: 'Invalid asset reference.' });
      const propertyId = await getPropertyId(client);
      if (!propertyId) return res.status(503).json({ error: 'Riiroow Apartments property record was not found.' });
      const updates = {};
      const body = req.body || {};
      if ('assetName' in body) updates.asset_name = textValue(body.assetName, 160);
      if ('category' in body) updates.category = textValue(body.category, 40);
      if ('description' in body) updates.description = textValue(body.description, 2000);
      if ('manufacturer' in body) updates.manufacturer = textValue(body.manufacturer, 120);
      if ('modelNumber' in body) updates.model_number = textValue(body.modelNumber, 120);
      if ('serialNumber' in body) updates.serial_number = textValue(body.serialNumber, 160);
      if ('location' in body) updates.location = textValue(body.location, 160);
      if ('notes' in body) updates.notes = textValue(body.notes, 4000);
      if ('status' in body) updates.status = textValue(body.status, 40);
      if ('installedOn' in body) updates.installed_on = optionalDate(body.installedOn);
      if ('warrantyExpiresOn' in body) updates.warranty_expires_on = optionalDate(body.warrantyExpiresOn);
      if ('unitId' in body) updates.unit_id = (await ensureUnit(client, propertyId, body.unitId || null))?.id || null;
      if (!Object.keys(updates).length) return res.status(400).json({ error: 'No asset changes were supplied.' });
      if ((Object.prototype.hasOwnProperty.call(updates, 'asset_name') && !updates.asset_name) ||
          (Object.prototype.hasOwnProperty.call(updates, 'category') && !ASSET_CATEGORIES.includes(updates.category)) ||
          (Object.prototype.hasOwnProperty.call(updates, 'status') && !ASSET_STATUSES.includes(updates.status)) ||
          (Object.prototype.hasOwnProperty.call(updates, 'installed_on') && updates.installed_on === undefined) ||
          (Object.prototype.hasOwnProperty.call(updates, 'warranty_expires_on') && updates.warranty_expires_on === undefined)) {
        return res.status(400).json({ error: 'One or more asset fields are invalid.' });
      }
      updates.updated_by = req.auth.sub;
      updates.updated_at = new Date().toISOString();
      const { data, error } = await client.from('property_assets').update(updates)
        .eq('id', req.params.assetId).eq('property_id', propertyId).select('*').maybeSingle();
      if (error) throw error;
      if (!data) return res.status(404).json({ error: 'Asset not found.' });
      return res.json(data);
    } catch (error) {
      console.error('Property asset update failed:', error?.message || error);
      return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Unable to update this asset.' });
    }
  });

  router.post('/events', canRecordEvents, async (req, res) => {
    try {
      if (!client) return res.status(503).json({ error: 'Property records are not configured.' });
      const propertyId = await getPropertyId(client);
      if (!propertyId) return res.status(503).json({ error: 'Riiroow Apartments property record was not found.' });
      const body = req.body || {};
      const eventType = textValue(body.eventType, 40);
      const title = textValue(body.title, 160);
      const eventDate = optionalDate(body.eventDate);
      const cost = optionalCost(body.cost);
      if (!EVENT_TYPES.includes(eventType) || !title || eventDate === undefined || !eventDate || cost === undefined) {
        return res.status(400).json({ error: 'Enter a title, valid event type and date, and a non-negative cost.' });
      }
      const unit = await ensureUnit(client, propertyId, body.unitId || null);
      const asset = await getAssetForProperty(client, propertyId, body.assetId || null);
      if (asset?.unit_id && unit?.id && asset.unit_id !== unit.id) {
        return res.status(400).json({ error: 'The selected asset belongs to a different apartment.' });
      }
      const payload = {
        property_id: propertyId,
        unit_id: unit?.id || asset?.unit_id || null,
        asset_id: asset?.id || null,
        event_type: eventType,
        title,
        description: textValue(body.description, 4000),
        event_date: eventDate,
        condition_before: textValue(body.conditionBefore, 80),
        condition_after: textValue(body.conditionAfter, 80),
        performed_by: textValue(body.performedBy, 160),
        vendor_name: textValue(body.vendorName, 160),
        cost,
        notes: textValue(body.notes, 4000),
        created_by: req.auth.sub,
        actor_role: req.auth.role,
      };
      const { data, error } = await client.from('property_passport_events').insert([payload]).select('*').single();
      if (error) throw error;
      return res.status(201).json(data);
    } catch (error) {
      console.error('Property passport event create failed:', error?.message || error);
      return res.status(error.statusCode || 500).json({ error: error.statusCode ? error.message : 'Unable to save this property history entry.' });
    }
  });

  return router;
};

export const propertyPassportRouter = createPropertyPassportRouter();
