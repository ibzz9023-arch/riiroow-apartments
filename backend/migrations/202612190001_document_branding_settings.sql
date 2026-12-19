BEGIN;

CREATE TABLE IF NOT EXISTS public.document_branding_settings (
  id smallint PRIMARY KEY CHECK (id = 1),
  stamp_path text,
  stamp_width_inches numeric(4,2) NOT NULL DEFAULT 0.75 CHECK (stamp_width_inches BETWEEN 0.1 AND 3.5),
  stamp_height_inches numeric(4,2) NOT NULL DEFAULT 0.75 CHECK (stamp_height_inches BETWEEN 0.1 AND 3.5),
  maintain_aspect_ratio boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.document_branding_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.document_branding_settings FROM anon, authenticated;
GRANT ALL ON public.document_branding_settings TO service_role;

INSERT INTO public.document_branding_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'document-branding',
  'document-branding',
  false,
  2097152,
  ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 2097152,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

COMMIT;
