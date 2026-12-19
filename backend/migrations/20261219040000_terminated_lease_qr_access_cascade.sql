-- QR access credentials and sessions are ephemeral authentication state.
-- Removing a lease should revoke only its linked QR access and sessions;
-- financial, inspection, handover, and lease-document history remains protected.
BEGIN;

ALTER TABLE public.tenant_qr_sessions
  DROP CONSTRAINT tenant_qr_sessions_access_id_fkey;

ALTER TABLE public.tenant_qr_sessions
  ADD CONSTRAINT tenant_qr_sessions_access_id_fkey
  FOREIGN KEY (access_id)
  REFERENCES public.tenant_qr_access(id)
  ON DELETE CASCADE;

ALTER TABLE public.tenant_qr_access
  DROP CONSTRAINT tenant_qr_access_lease_id_fkey;

ALTER TABLE public.tenant_qr_access
  ADD CONSTRAINT tenant_qr_access_lease_id_fkey
  FOREIGN KEY (lease_id)
  REFERENCES public.leases(id)
  ON DELETE CASCADE;

COMMIT;
