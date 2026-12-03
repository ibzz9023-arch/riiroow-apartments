-- Add handwritten digital signatures to property handovers.
-- Existing handover records remain intact; signature fields are nullable for legacy records.
BEGIN;
ALTER TABLE public.property_handovers
  ADD COLUMN IF NOT EXISTS manager_signature_path text,
  ADD COLUMN IF NOT EXISTS manager_signed_at timestamptz,
  ADD COLUMN IF NOT EXISTS manager_signed_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS manager_signer_name text,
  ADD COLUMN IF NOT EXISTS tenant_signature_path text,
  ADD COLUMN IF NOT EXISTS tenant_signed_at timestamptz;
COMMIT;
