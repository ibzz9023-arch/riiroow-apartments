-- Allow permanent archive deletion to be recorded without retaining the document rows.
BEGIN;
ALTER TABLE public.property_document_activity
  DROP CONSTRAINT IF EXISTS property_document_activity_action_check;
ALTER TABLE public.property_document_activity
  ADD CONSTRAINT property_document_activity_action_check
  CHECK (action IN (
    'uploaded', 'new_version', 'downloaded', 'viewed_versions',
    'archived', 'restored', 'deleted'
  ));
COMMIT;
