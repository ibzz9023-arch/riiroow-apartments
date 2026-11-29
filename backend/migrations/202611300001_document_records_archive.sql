-- Central private document archive for Admin and Manager.
-- Additive only: this migration does not alter leases, tenants, payments, or existing lease documents.
BEGIN;

CREATE TABLE IF NOT EXISTS public.property_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES public.properties(id) ON DELETE RESTRICT,
  document_group_id uuid NOT NULL,
  version_number integer NOT NULL CHECK (version_number >= 1),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 160),
  category text NOT NULL CHECK (category IN (
    'Lease', 'Tenant Record', 'Invoice', 'Receipt', 'Financial Record',
    'Contract', 'Property Record', 'Official Document', 'Other'
  )),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 2000),
  tags text[] NOT NULL DEFAULT '{}'::text[],
  related_unit_number text,
  related_tenant_name text CHECK (char_length(related_tenant_name) <= 160),
  original_name text NOT NULL CHECK (char_length(original_name) BETWEEN 1 AND 255),
  storage_path text NOT NULL UNIQUE,
  mime_type text NOT NULL CHECK (mime_type IN ('application/pdf', 'image/jpeg', 'image/png')),
  file_size bigint NOT NULL CHECK (file_size BETWEEN 1 AND 10485760),
  uploaded_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (document_group_id, version_number)
);

CREATE INDEX IF NOT EXISTS idx_property_documents_property_created
  ON public.property_documents (property_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_property_documents_group_version
  ON public.property_documents (document_group_id, version_number DESC);
CREATE INDEX IF NOT EXISTS idx_property_documents_category
  ON public.property_documents (property_id, category);

CREATE TABLE IF NOT EXISTS public.property_document_activity (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES public.properties(id) ON DELETE RESTRICT,
  document_group_id uuid NOT NULL,
  actor_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  actor_role text NOT NULL CHECK (actor_role IN ('Admin', 'Manager')),
  action text NOT NULL CHECK (action IN (
    'uploaded', 'new_version', 'downloaded', 'viewed_versions', 'archived', 'restored'
  )),
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_property_document_activity_group_created
  ON public.property_document_activity (property_id, document_group_id, created_at DESC);

ALTER TABLE public.property_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.property_document_activity ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.property_documents FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.property_document_activity FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.property_documents TO service_role;
GRANT ALL ON TABLE public.property_document_activity TO service_role;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'property-document-archive',
  'property-document-archive',
  false,
  10485760,
  ARRAY['application/pdf', 'image/jpeg', 'image/png']::text[]
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

COMMIT;
