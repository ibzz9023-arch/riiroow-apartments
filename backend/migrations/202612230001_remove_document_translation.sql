BEGIN;

-- Remove translation-only metadata and cached translated copies. Canonical lease,
-- handover, inspection, and damage-assessment content remains untouched.
UPDATE public.leases AS l
SET agreement_clauses = (
  SELECT COALESCE(
    jsonb_agg(
      CASE
        WHEN jsonb_typeof(clause) = 'object' THEN clause - 'translations'
        ELSE clause
      END
      ORDER BY ord
    ),
    '[]'::jsonb
  )
  FROM jsonb_array_elements(l.agreement_clauses) WITH ORDINALITY AS clauses(clause, ord)
)
WHERE jsonb_typeof(l.agreement_clauses) = 'array'
  AND EXISTS (
    SELECT 1
    FROM jsonb_array_elements(l.agreement_clauses) AS clauses(clause)
    WHERE jsonb_typeof(clause) = 'object'
      AND clause ? 'translations'
  );

ALTER TABLE public.leases
  DROP COLUMN IF EXISTS document_language,
  DROP COLUMN IF EXISTS notes_translations;

ALTER TABLE public.property_handovers
  DROP COLUMN IF EXISTS document_language,
  DROP COLUMN IF EXISTS content_translations;

ALTER TABLE public.property_handover_damage_assessments
  DROP COLUMN IF EXISTS content_translations;

COMMIT;