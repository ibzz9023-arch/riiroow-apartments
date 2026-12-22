-- Remove AI-generated free-text translation storage. Original authored text and
-- document language selectors remain intact; PDF templates still render in en/so/ar.
BEGIN;
ALTER TABLE public.leases DROP COLUMN IF EXISTS notes_translations;
ALTER TABLE public.property_handovers DROP COLUMN IF EXISTS content_translations;
ALTER TABLE public.property_handover_damage_assessments DROP COLUMN IF EXISTS content_translations;
COMMIT;
