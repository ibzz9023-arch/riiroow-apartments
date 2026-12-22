-- Additive translation storage for authored lease and handover text.
-- English source fields remain unchanged; translated copies are stored separately.
BEGIN;
ALTER TABLE public.leases
  ADD COLUMN IF NOT EXISTS notes_translations jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.property_handovers
  ADD COLUMN IF NOT EXISTS content_translations jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.property_handover_damage_assessments
  ADD COLUMN IF NOT EXISTS content_translations jsonb NOT NULL DEFAULT '{}'::jsonb;
COMMIT;
