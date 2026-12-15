-- Delegated Riiroow AI Admin for manager approval requests.
BEGIN;

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS is_service_account BOOLEAN NOT NULL DEFAULT FALSE;

-- A database-only Admin identity. Its random credential is never returned or
-- used for login; the backend uses it only as the reviewer for atomic approvals.
INSERT INTO public.users (
  id, name, email, password, role, is_active, permissions, is_service_account
)
VALUES (
  'f6a4d3e2-7b91-4c08-9a62-1d5e8f0b3c71',
  'Riiroow AI Admin',
  'riiroow-ai-admin@system.riiroow.internal',
  encode(gen_random_bytes(48), 'hex'),
  'Admin',
  TRUE,
  '[]'::jsonb,
  TRUE
)
ON CONFLICT (email) DO UPDATE
  SET name = EXCLUDED.name,
      role = 'Admin',
      is_active = TRUE,
      is_service_account = TRUE,
      updated_at = NOW();

ALTER TABLE public.approval_requests
  ADD COLUMN IF NOT EXISTS reviewer_type TEXT NOT NULL DEFAULT 'human'
    CHECK (reviewer_type IN ('human', 'ai')),
  ADD COLUMN IF NOT EXISTS ai_confidence NUMERIC(4,3)
    CHECK (ai_confidence IS NULL OR ai_confidence BETWEEN 0 AND 1);

CREATE OR REPLACE FUNCTION public.set_approval_reviewer_type()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF NEW.reviewer_id IS NULL THEN
    NEW.reviewer_type := 'human';
    NEW.ai_confidence := NULL;
  ELSE
    SELECT CASE WHEN COALESCE(is_service_account, FALSE) THEN 'ai' ELSE 'human' END
      INTO NEW.reviewer_type
      FROM public.users
     WHERE id = NEW.reviewer_id;
    IF NEW.reviewer_type IS NULL THEN
      RAISE EXCEPTION 'Approval reviewer account was not found.';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS approval_requests_reviewer_type ON public.approval_requests;
CREATE TRIGGER approval_requests_reviewer_type
BEFORE INSERT OR UPDATE OF reviewer_id, status ON public.approval_requests
FOR EACH ROW EXECUTE FUNCTION public.set_approval_reviewer_type();

CREATE TABLE IF NOT EXISTS public.approval_ai_settings (
  id SMALLINT PRIMARY KEY CHECK (id = 1),
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
INSERT INTO public.approval_ai_settings (id, enabled)
VALUES (1, FALSE)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.approval_ai_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.approval_ai_settings FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.approval_ai_settings TO service_role;

COMMIT;
