-- Manager Daily Operations Planner.
-- The API uses the Supabase service role after verifying the user's Riiroow session.
-- No client-side table policies are created; existing property and financial records are untouched.
CREATE TABLE IF NOT EXISTS public.manager_tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id UUID REFERENCES public.properties(id) ON DELETE SET NULL,
    title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 3 AND 160),
    description TEXT NOT NULL DEFAULT '' CHECK (char_length(description) <= 3000),
    due_date DATE,
    priority TEXT NOT NULL DEFAULT 'Medium' CHECK (priority IN ('Low', 'Medium', 'High', 'Urgent')),
    status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'In Progress', 'Completed', 'Cancelled')),
    assigned_to UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_by UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
    updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK ((status = 'Completed' AND completed_at IS NOT NULL) OR (status <> 'Completed' AND completed_at IS NULL))
);

CREATE INDEX IF NOT EXISTS manager_tasks_assignee_due_idx
    ON public.manager_tasks (assigned_to, due_date, status);
CREATE INDEX IF NOT EXISTS manager_tasks_creator_created_idx
    ON public.manager_tasks (created_by, created_at DESC);
CREATE INDEX IF NOT EXISTS manager_tasks_status_due_idx
    ON public.manager_tasks (status, due_date);

ALTER TABLE public.manager_tasks ENABLE ROW LEVEL SECURITY;

-- Only the trusted backend service-role client may access this table directly.
-- End-user access is mediated by the authenticated Manager/Admin API routes.
REVOKE ALL ON TABLE public.manager_tasks FROM anon, authenticated;
GRANT ALL ON TABLE public.manager_tasks TO service_role;
