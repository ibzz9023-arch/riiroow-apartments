-- Smart Handover comparison, damage assessment and evidence report.
-- Additive only: existing handovers, evidence, signatures and financial records remain unchanged.
BEGIN;
ALTER TABLE public.property_handovers
  ADD COLUMN IF NOT EXISTS move_in_handover_id uuid REFERENCES public.property_handovers(id) ON DELETE RESTRICT;
CREATE INDEX IF NOT EXISTS idx_property_handovers_move_in_reference
  ON public.property_handovers (move_in_handover_id)
  WHERE move_in_handover_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS public.property_handover_damage_assessments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES public.properties(id) ON DELETE RESTRICT,
  handover_id uuid NOT NULL UNIQUE REFERENCES public.property_handovers(id) ON DELETE RESTRICT,
  security_deposit_transaction_id uuid REFERENCES public.security_deposit_transactions(id) ON DELETE SET NULL,
  pre_existing_damage jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(pre_existing_damage) = 'array'),
  new_damage jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(new_damage) = 'array'),
  assessment_notes text NOT NULL DEFAULT '' CHECK (char_length(assessment_notes) <= 5000),
  proposed_deduction numeric(12,2) CHECK (proposed_deduction IS NULL OR proposed_deduction >= 0),
  settlement_reference text NOT NULL DEFAULT '' CHECK (char_length(settlement_reference) <= 200),
  settlement_status text NOT NULL DEFAULT 'Evidence only' CHECK (settlement_status IN ('Evidence only','Pending manager review','Accepted','Rejected')),
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_handover_damage_property ON public.property_handover_damage_assessments(property_id, updated_at DESC);
ALTER TABLE public.property_handover_damage_assessments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.property_handover_damage_assessments FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.property_handover_damage_assessments TO service_role;
COMMIT;
