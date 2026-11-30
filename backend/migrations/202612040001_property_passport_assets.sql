-- Riiroow Phase 1: Digital Property Passport and Asset Register.
-- Additive only. Existing property, unit, lease, tenant, payment, and maintenance rows are untouched.

BEGIN;

CREATE TABLE IF NOT EXISTS public.property_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES public.properties(id) ON DELETE RESTRICT,
  unit_id uuid REFERENCES public.units(id) ON DELETE SET NULL,
  asset_name text NOT NULL CHECK (char_length(trim(asset_name)) BETWEEN 1 AND 160),
  category text NOT NULL CHECK (category IN (
    'HVAC', 'Plumbing', 'Electrical', 'Generator', 'Pump', 'Elevator',
    'CCTV', 'Intercom', 'Fire Safety', 'Security', 'Appliance', 'Other'
  )),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 2000),
  manufacturer text NOT NULL DEFAULT '' CHECK (char_length(manufacturer) <= 120),
  model_number text NOT NULL DEFAULT '' CHECK (char_length(model_number) <= 120),
  serial_number text NOT NULL DEFAULT '' CHECK (char_length(serial_number) <= 160),
  location text NOT NULL DEFAULT '' CHECK (char_length(location) <= 160),
  installed_on date,
  warranty_expires_on date,
  status text NOT NULL DEFAULT 'Operational' CHECK (status IN (
    'Operational', 'Needs Attention', 'Out of Service', 'Retired'
  )),
  notes text NOT NULL DEFAULT '' CHECK (char_length(notes) <= 4000),
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_property_assets_property_category
  ON public.property_assets (property_id, category, asset_name);
CREATE INDEX IF NOT EXISTS idx_property_assets_unit
  ON public.property_assets (unit_id);
CREATE INDEX IF NOT EXISTS idx_property_assets_status
  ON public.property_assets (property_id, status);

CREATE TABLE IF NOT EXISTS public.property_passport_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES public.properties(id) ON DELETE RESTRICT,
  unit_id uuid REFERENCES public.units(id) ON DELETE SET NULL,
  asset_id uuid REFERENCES public.property_assets(id) ON DELETE SET NULL,
  event_type text NOT NULL CHECK (event_type IN (
    'Inspection', 'Repair', 'Renovation', 'Condition Record', 'Equipment', 'Other'
  )),
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 160),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 4000),
  event_date date NOT NULL DEFAULT current_date,
  condition_before text NOT NULL DEFAULT '' CHECK (char_length(condition_before) <= 80),
  condition_after text NOT NULL DEFAULT '' CHECK (char_length(condition_after) <= 80),
  performed_by text NOT NULL DEFAULT '' CHECK (char_length(performed_by) <= 160),
  vendor_name text NOT NULL DEFAULT '' CHECK (char_length(vendor_name) <= 160),
  cost numeric(12,2) CHECK (cost IS NULL OR cost >= 0),
  notes text NOT NULL DEFAULT '' CHECK (char_length(notes) <= 4000),
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  actor_role text NOT NULL CHECK (actor_role IN ('Admin', 'Manager', 'Maintenance')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_property_passport_events_property_date
  ON public.property_passport_events (property_id, event_date DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_property_passport_events_unit_date
  ON public.property_passport_events (unit_id, event_date DESC);
CREATE INDEX IF NOT EXISTS idx_property_passport_events_asset_date
  ON public.property_passport_events (asset_id, event_date DESC);

ALTER TABLE public.property_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.property_passport_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.property_assets FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.property_passport_events FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.property_assets TO service_role;
GRANT ALL ON TABLE public.property_passport_events TO service_role;

COMMIT;
