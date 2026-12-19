-- Admin-only backend RPCs perform permanent cleanup in one transaction.
-- The API route enforces Admin role; these functions are callable only by service_role.
CREATE OR REPLACE FUNCTION public.admin_delete_terminated_lease_history(p_lease_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant_id uuid;
  v_status text;
BEGIN
  SELECT tenant_id, status INTO v_tenant_id, v_status
  FROM public.leases
  WHERE id = p_lease_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Lease not found';
  END IF;
  IF lower(coalesce(v_status, '')) <> 'terminated' THEN
    RAISE EXCEPTION 'Only terminated leases can be permanently deleted';
  END IF;

  -- Remove nested evidence and inspection/handover detail before parent rows.
  DELETE FROM public.former_tenant_request_evidence
    WHERE request_id IN (SELECT id FROM public.former_tenant_requests WHERE lease_id = p_lease_id);
  DELETE FROM public.former_tenant_requests WHERE lease_id = p_lease_id;

  DELETE FROM public.property_inspection_evidence
    WHERE inspection_id IN (SELECT id FROM public.property_inspections WHERE lease_id = p_lease_id);
  DELETE FROM public.property_inspection_items
    WHERE inspection_id IN (SELECT id FROM public.property_inspections WHERE lease_id = p_lease_id);
  DELETE FROM public.property_inspections WHERE lease_id = p_lease_id;

  DELETE FROM public.property_handover_evidence
    WHERE handover_id IN (SELECT id FROM public.property_handovers WHERE lease_id = p_lease_id);
  DELETE FROM public.property_handover_damage_assessments
    WHERE handover_id IN (SELECT id FROM public.property_handovers WHERE lease_id = p_lease_id);
  UPDATE public.property_handovers SET move_in_handover_id = NULL WHERE move_in_handover_id IN (SELECT id FROM public.property_handovers WHERE lease_id = p_lease_id);
  DELETE FROM public.property_handovers WHERE lease_id = p_lease_id;

  DELETE FROM public.tenant_history_correction_requests WHERE lease_id = p_lease_id;
  DELETE FROM public.tenant_history_entries WHERE lease_id = p_lease_id;

  DELETE FROM public.lease_signing_events WHERE lease_id = p_lease_id;
  DELETE FROM public.lease_signing_sessions WHERE lease_id = p_lease_id;
  DELETE FROM public.lease_document_access WHERE lease_id = p_lease_id;
  DELETE FROM public.lease_documents WHERE lease_id = p_lease_id;

  DELETE FROM public.rent_receipt_allocations
    WHERE receipt_id IN (SELECT id FROM public.rent_receipts WHERE lease_id = p_lease_id)
       OR payment_id IN (SELECT id FROM public.payments WHERE lease_id = p_lease_id);
  DELETE FROM public.tenant_credit_transactions
    WHERE source_receipt_id IN (SELECT id FROM public.rent_receipts WHERE lease_id = p_lease_id)
       OR payment_id IN (SELECT id FROM public.payments WHERE lease_id = p_lease_id)
       OR account_id IN (SELECT id FROM public.tenant_credit_accounts WHERE tenant_id = v_tenant_id);
  DELETE FROM public.rent_legacy_balances WHERE payment_id IN (SELECT id FROM public.payments WHERE lease_id = p_lease_id);
  DELETE FROM public.payments WHERE lease_id = p_lease_id;
  DELETE FROM public.rent_receipts WHERE lease_id = p_lease_id;
  DELETE FROM public.security_deposit_transactions WHERE lease_id = p_lease_id;
  DELETE FROM public.tenant_qr_access WHERE lease_id = p_lease_id;
  DELETE FROM public.leases WHERE id = p_lease_id;

  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_tenant_history(p_tenant_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_lease record;
BEGIN
  PERFORM 1 FROM public.tenants WHERE id = p_tenant_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tenant not found';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.leases
    WHERE tenant_id = p_tenant_id
      AND lower(coalesce(status, '')) <> 'terminated'
  ) THEN
    RAISE EXCEPTION 'Terminate all tenant leases before permanently deleting the tenant';
  END IF;

  FOR v_lease IN SELECT id FROM public.leases WHERE tenant_id = p_tenant_id LOOP
    PERFORM public.admin_delete_terminated_lease_history(v_lease.id);
  END LOOP;

  DELETE FROM public.tenant_history_correction_requests WHERE tenant_id = p_tenant_id;
  DELETE FROM public.tenant_history_entries WHERE tenant_id = p_tenant_id;
  DELETE FROM public.former_tenant_request_evidence
    WHERE request_id IN (SELECT id FROM public.former_tenant_requests WHERE tenant_id = p_tenant_id);
  DELETE FROM public.former_tenant_requests WHERE tenant_id = p_tenant_id;
  DELETE FROM public.property_inspection_evidence
    WHERE inspection_id IN (SELECT id FROM public.property_inspections WHERE tenant_id = p_tenant_id);
  DELETE FROM public.property_inspection_items
    WHERE inspection_id IN (SELECT id FROM public.property_inspections WHERE tenant_id = p_tenant_id);
  DELETE FROM public.property_inspections WHERE tenant_id = p_tenant_id;
  DELETE FROM public.property_handover_evidence
    WHERE handover_id IN (SELECT id FROM public.property_handovers WHERE tenant_id = p_tenant_id);
  DELETE FROM public.property_handover_damage_assessments
    WHERE handover_id IN (SELECT id FROM public.property_handovers WHERE tenant_id = p_tenant_id);
  DELETE FROM public.property_handovers WHERE tenant_id = p_tenant_id;
  DELETE FROM public.rent_receipt_allocations
    WHERE receipt_id IN (SELECT id FROM public.rent_receipts WHERE tenant_id = p_tenant_id)
       OR payment_id IN (SELECT id FROM public.payments WHERE tenant_id = p_tenant_id);
  DELETE FROM public.tenant_credit_transactions
    WHERE source_receipt_id IN (SELECT id FROM public.rent_receipts WHERE tenant_id = p_tenant_id)
       OR payment_id IN (SELECT id FROM public.payments WHERE tenant_id = p_tenant_id)
       OR account_id IN (SELECT id FROM public.tenant_credit_accounts WHERE tenant_id = p_tenant_id);
  DELETE FROM public.rent_legacy_balances WHERE tenant_id = p_tenant_id;
  DELETE FROM public.payments WHERE tenant_id = p_tenant_id;
  DELETE FROM public.rent_receipts WHERE tenant_id = p_tenant_id;
  DELETE FROM public.tenant_credit_transactions WHERE account_id IN (SELECT id FROM public.tenant_credit_accounts WHERE tenant_id = p_tenant_id);
  DELETE FROM public.tenant_credit_accounts WHERE tenant_id = p_tenant_id;
  DELETE FROM public.maintenance_requests WHERE tenant_id = p_tenant_id;
  DELETE FROM public.tenants WHERE id = p_tenant_id;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_delete_terminated_lease_history(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_delete_tenant_history(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_terminated_lease_history(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_delete_tenant_history(uuid) TO service_role;
