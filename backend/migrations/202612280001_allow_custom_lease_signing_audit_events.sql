-- Allow audit events emitted by custom lease-document selection/upload.
-- Existing rows and signing state are untouched; only the accepted event vocabulary changes.
BEGIN;

ALTER TABLE public.lease_signing_events
  DROP CONSTRAINT IF EXISTS lease_signing_events_event_type_check;

ALTER TABLE public.lease_signing_events
  ADD CONSTRAINT lease_signing_events_event_type_check
  CHECK (event_type IN (
    'session_created',
    'tenant_signed',
    'manager_signed',
    'signed_pdf_generated',
    'signed_pdf_generation_failed',
    'lease_terms_changed',
    'signing_document_selected',
    'custom_signing_document_uploaded'
  ));

COMMIT;
