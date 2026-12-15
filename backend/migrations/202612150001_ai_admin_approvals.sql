-- Delegated Riiroow AI Admin for Manager approval requests.
-- The human Admin who enables the feature remains the authorizing account;
-- AI actions are separately attributed in reviewer_type and ai_confidence.
BEGIN;

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS ai_approvals_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS ai_approvals_updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS ai_approvals_updated_at TIMESTAMPTZ;

ALTER TABLE public.approval_requests
  ADD COLUMN IF NOT EXISTS reviewer_type TEXT NOT NULL DEFAULT 'human'
    CHECK (reviewer_type IN ('human', 'ai')),
  ADD COLUMN IF NOT EXISTS ai_confidence NUMERIC(4,3)
    CHECK (ai_confidence IS NULL OR ai_confidence BETWEEN 0 AND 1);

CREATE OR REPLACE FUNCTION public.review_approval_request_by_ai(
    p_request_id UUID,
    p_action TEXT,
    p_authorizing_admin_id UUID,
    p_review_reason TEXT,
    p_ai_confidence NUMERIC
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
    v_result JSONB;
    v_request public.approval_requests%ROWTYPE;
BEGIN
    IF p_ai_confidence IS NULL OR p_ai_confidence < 0 OR p_ai_confidence > 1 THEN
        RAISE EXCEPTION 'AI confidence must be between 0 and 1.'
            USING ERRCODE = '22023';
    END IF;

    -- Reuse the existing atomic business operation and its active-Admin check.
    v_result := public.review_approval_request(
        p_request_id,
        p_action,
        p_authorizing_admin_id,
        p_review_reason
    );

    UPDATE public.approval_requests
       SET reviewer_type = 'ai',
           ai_confidence = ROUND(p_ai_confidence, 3)
     WHERE id = p_request_id
       AND reviewer_id = p_authorizing_admin_id
    RETURNING * INTO v_request;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'AI approval audit attribution could not be saved.';
    END IF;

    RETURN TO_JSONB(v_request);
END;
$function$;

REVOKE ALL ON FUNCTION public.review_approval_request_by_ai(UUID, TEXT, UUID, TEXT, NUMERIC)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.review_approval_request_by_ai(UUID, TEXT, UUID, TEXT, NUMERIC)
    TO service_role;

COMMIT;
