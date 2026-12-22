BEGIN;

-- Keep leases.document_language and embedded legacy clause translation metadata temporarily:
-- three tenant-signing sessions are still awaiting signatures and their hashes include
-- those fields. The PDF renderer ignores them; remove after those sessions finish.

ALTER TABLE public.leases
  DROP COLUMN IF EXISTS notes_translations;

ALTER TABLE public.property_handovers
  DROP COLUMN IF EXISTS document_language,
  DROP COLUMN IF EXISTS content_translations;

ALTER TABLE public.property_handover_damage_assessments
  DROP COLUMN IF EXISTS content_translations;

COMMIT;
