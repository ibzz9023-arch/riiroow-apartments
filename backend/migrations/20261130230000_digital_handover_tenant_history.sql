-- Riiroow Phase 2: Digital Handover and Tenant History.
-- Additive only: no existing tenant, lease, payment, or property rows are modified.

BEGIN;

CREATE TABLE IF NOT EXISTS public.property_handovers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES public.properties(id) ON DELETE RESTRICT,
  unit_id uuid REFERENCES public.units(id) ON DELETE SET NULL,
  lease_id uuid REFERENCES public.leases(id) ON DELETE SET NULL,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  handover_type text NOT NULL CHECK (handover_type IN ('Move-in', 'Move-out')),
  handover_date date NOT NULL,
  status text NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Completed', 'Voided')),
  room_conditions jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(room_conditions) = 'array'),
  inventory jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(inventory) = 'array'),
  meter_readings jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(meter_readings) = 'object'),
  keys_and_access_items jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(keys_and_access_items) = 'array'),
  notes text NOT NULL DEFAULT '' CHECK (char_length(notes) <= 5000),
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  manager_acknowledged_at timestamptz,
  tenant_acknowledged_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_property_handovers_property_date
  ON public.property_handovers (property_id, handover_date DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_property_handovers_lease
  ON public.property_handovers (lease_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_property_handovers_tenant
  ON public.property_handovers (tenant_id, handover_date DESC);

CREATE TABLE IF NOT EXISTS public.property_handover_evidence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES public.properties(id) ON DELETE RESTRICT,
  handover_id uuid NOT NULL REFERENCES public.property_handovers(id) ON DELETE RESTRICT,
  storage_path text NOT NULL UNIQUE CHECK (char_length(storage_path) BETWEEN 1 AND 500),
  original_name text NOT NULL CHECK (char_length(original_name) BETWEEN 1 AND 255),
  mime_type text NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  file_size bigint NOT NULL CHECK (file_size BETWEEN 1 AND 10485760),
  caption text NOT NULL DEFAULT '' CHECK (char_length(caption) <= 500),
  uploaded_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_property_handover_evidence_handover
  ON public.property_handover_evidence (handover_id, created_at);

CREATE TABLE IF NOT EXISTS public.tenant_history_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES public.properties(id) ON DELETE RESTRICT,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  lease_id uuid REFERENCES public.leases(id) ON DELETE SET NULL,
  entry_type text NOT NULL CHECK (entry_type IN ('Lease Compliance', 'Documented Dispute', 'Communication', 'Other')),
  event_date date NOT NULL,
  summary text NOT NULL CHECK (char_length(trim(summary)) BETWEEN 1 AND 200),
  details text NOT NULL DEFAULT '' CHECK (char_length(details) <= 20000),
  resolution_status text NOT NULL DEFAULT 'Open' CHECK (resolution_status IN ('Open', 'Resolved', 'Not Applicable')),
  resolution_notes text NOT NULL DEFAULT '' CHECK (char_length(resolution_notes) <= 2000),
  source_reference text NOT NULL DEFAULT '' CHECK (char_length(source_reference) <= 200),
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tenant_history_property_date
  ON public.tenant_history_entries (property_id, event_date DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tenant_history_tenant_date
  ON public.tenant_history_entries (tenant_id, event_date DESC);
CREATE INDEX IF NOT EXISTS idx_tenant_history_lease
  ON public.tenant_history_entries (lease_id, event_date DESC);

CREATE TABLE IF NOT EXISTS public.tenant_history_correction_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES public.properties(id) ON DELETE RESTRICT,
  history_entry_id uuid NOT NULL REFERENCES public.tenant_history_entries(id) ON DELETE RESTRICT,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  lease_id uuid REFERENCES public.leases(id) ON DELETE SET NULL,
  requested_correction text NOT NULL CHECK (char_length(trim(requested_correction)) BETWEEN 1 AND 2000),
  status text NOT NULL DEFAULT 'Pending Review' CHECK (status IN ('Pending Review', 'Accepted', 'Rejected')),
  reviewer_note text NOT NULL DEFAULT '' CHECK (char_length(reviewer_note) <= 2000),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  reviewed_by uuid REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_tenant_history_corrections_property_status
  ON public.tenant_history_correction_requests (property_id, status, submitted_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_tenant_history_one_pending_correction
  ON public.tenant_history_correction_requests (history_entry_id)
  WHERE status = 'Pending Review';

CREATE OR REPLACE FUNCTION public.append_accepted_tenant_history_correction()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.status = 'Accepted' AND OLD.status = 'Pending Review' THEN
    UPDATE public.tenant_history_entries
    SET details = left(concat_ws(
      chr(10) || chr(10),
      nullif(details, ''),
      '[Accepted tenant correction ' ||
        to_char(coalesce(NEW.reviewed_at, now()) AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI "UTC"') ||
        ']: ' || NEW.reviewer_note
    ), 20000),
    updated_by = NEW.reviewed_by,
    updated_at = now()
    WHERE id = NEW.history_entry_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_append_accepted_tenant_history_correction
  ON public.tenant_history_correction_requests;
CREATE TRIGGER trg_append_accepted_tenant_history_correction
AFTER UPDATE OF status ON public.tenant_history_correction_requests
FOR EACH ROW
EXECUTE FUNCTION public.append_accepted_tenant_history_correction();

REVOKE ALL ON FUNCTION public.append_accepted_tenant_history_correction() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.append_accepted_tenant_history_correction() TO service_role;

ALTER TABLE public.property_handovers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.property_handover_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_history_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_history_correction_requests ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.property_handovers FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.property_handover_evidence FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.tenant_history_entries FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.tenant_history_correction_requests FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE public.property_handovers TO service_role;
GRANT ALL ON TABLE public.property_handover_evidence TO service_role;
GRANT ALL ON TABLE public.tenant_history_entries TO service_role;
GRANT ALL ON TABLE public.tenant_history_correction_requests TO service_role;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'property-handover-evidence',
  'property-handover-evidence',
  false,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']::text[]
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

COMMIT;
