-- Keep the DDL event-trigger function private to database administration.
REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM anon;
REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM authenticated;

-- These trigger functions use only catalog built-ins and row/trigger context.
-- Pin their search paths to prevent object-shadowing attacks.
ALTER FUNCTION public.update_updated_at_column()
  SET search_path = pg_catalog;

ALTER FUNCTION public.prevent_finalized_financial_snapshot_mutation()
  SET search_path = pg_catalog;
