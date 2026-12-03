-- Additive digital signing for generated property handover documents.
BEGIN;

CREATE TABLE IF NOT EXISTS public.property_handover_signing_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES public.properties(id) ON DELETE RESTRICT,
  handover_id uuid NOT NULL REFERENCES public.property_handovers(id) ON DELETE RESTRICT,
  handover_snapshot jsonb NOT NULL CHECK (jsonb_typeof(handover_snapshot) = 'object'),
  handover_hash text NOT NULL CHECK (handover_hash ~ '^[a-f0-9]{64}$'),
  status text NOT NULL DEFAULT 'awaiting_signatures'
    CHECK (status IN ('awaiting_signatures', 'signed', 'voided')),
  tenant_signature_path text,
  tenant_signed_at timestamptz,
  tenant_name text NOT NULL,
  manager_signature_path text,
  manager_signed_at timestamptz,
  manager_signed_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  manager_name text,
  signed_document_evidence_id uuid REFERENCES public.property_handover_evidence(id) ON DELETE SET NULL,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (handover_id)
);

CREATE INDEX IF NOT EXISTS idx_handover_signing_property
  ON public.property_handover_signing_sessions (property_id, created_at DESC);

ALTER TABLE public.property_handover_signing_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.property_handover_signing_sessions FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.property_handover_signing_sessions TO service_role;

COMMIT;
