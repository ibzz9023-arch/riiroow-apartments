-- Pin the exact lease document selected for a signing session.
-- The original generated Riiroow lease remains the default; custom uploads are
-- immutable lease_documents rows whose SHA-256 is checked before each signature.
BEGIN;

ALTER TABLE public.lease_signing_sessions
  ADD COLUMN IF NOT EXISTS source_document_mode text NOT NULL DEFAULT 'generated',
  ADD COLUMN IF NOT EXISTS source_document_id uuid REFERENCES public.lease_documents(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS source_document_sha256 text;

ALTER TABLE public.lease_signing_sessions
  DROP CONSTRAINT IF EXISTS lease_signing_sessions_source_document_check;

ALTER TABLE public.lease_signing_sessions
  ADD CONSTRAINT lease_signing_sessions_source_document_check
  CHECK (
    (source_document_mode = 'generated' AND source_document_id IS NULL AND source_document_sha256 IS NULL)
    OR
    (source_document_mode = 'custom' AND source_document_id IS NOT NULL AND source_document_sha256 ~ '^[0-9a-f]{64}$')
  );

CREATE INDEX IF NOT EXISTS idx_lease_signing_sessions_source_document
  ON public.lease_signing_sessions (source_document_id)
  WHERE source_document_id IS NOT NULL;

COMMIT;
