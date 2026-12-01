-- Occupancy & Vacancy Management: persist manager-confirmed actual move-out dates.
-- Source migration only. Do not apply to production without explicit approval.

ALTER TABLE public.move_out_requests
  ADD COLUMN IF NOT EXISTS actual_move_out_date date,
  ADD COLUMN IF NOT EXISTS confirmed_at timestamptz,
  ADD COLUMN IF NOT EXISTS confirmed_by text;

ALTER TABLE public.move_out_requests
  DROP CONSTRAINT IF EXISTS move_out_requests_status_check;

ALTER TABLE public.move_out_requests
  ADD CONSTRAINT move_out_requests_status_check
  CHECK (status IN ('Pending Review', 'Approved', 'Rejected', 'Move-out Confirmed'));

ALTER TABLE public.move_out_requests
  ADD CONSTRAINT move_out_requests_confirmation_fields_check
  CHECK (status <> 'Move-out Confirmed' OR (actual_move_out_date IS NOT NULL AND confirmed_at IS NOT NULL));

CREATE INDEX IF NOT EXISTS idx_move_out_requests_confirmed_unit_date
  ON public.move_out_requests (unit_id, actual_move_out_date DESC)
  WHERE status = 'Move-out Confirmed';
