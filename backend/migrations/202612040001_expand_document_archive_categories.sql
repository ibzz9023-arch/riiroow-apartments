-- Keep the document archive category constraint aligned with the
-- complete Riiroow Document & Records category catalogue.
-- Additive constraint update; existing document rows and files are unchanged.
BEGIN;

ALTER TABLE public.property_documents
  DROP CONSTRAINT IF EXISTS property_documents_category_check;

ALTER TABLE public.property_documents
  ADD CONSTRAINT property_documents_category_check
  CHECK (category IN (
    'Lease',
    'Tenant Record',
    'Invoice',
    'Receipt',
    'Financial Record',
    'Security Deposit',
    'Maintenance',
    'Inspection',
    'Handover',
    'Contract',
    'Property Record',
    'Official Document',
    'Other'
  ));

COMMIT;
