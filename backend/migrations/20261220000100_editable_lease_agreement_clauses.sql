-- Per-lease editable agreement clauses; existing leases continue to use the approved shared default clauses.
ALTER TABLE public.leases
  ADD COLUMN IF NOT EXISTS agreement_clauses jsonb;

ALTER TABLE public.leases
  ADD CONSTRAINT leases_agreement_clauses_array_check
  CHECK (agreement_clauses IS NULL OR jsonb_typeof(agreement_clauses) = 'array');
