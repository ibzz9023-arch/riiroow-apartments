BEGIN;

ALTER TABLE public.document_branding_settings
  ADD COLUMN IF NOT EXISTS stamp_page text NOT NULL DEFAULT 'first' CHECK (stamp_page IN ('first', 'last', 'all')),
  ADD COLUMN IF NOT EXISTS stamp_horizontal_position text NOT NULL DEFAULT 'right' CHECK (stamp_horizontal_position IN ('left', 'center', 'right')),
  ADD COLUMN IF NOT EXISTS stamp_vertical_position text NOT NULL DEFAULT 'bottom' CHECK (stamp_vertical_position IN ('top', 'center', 'bottom')),
  ADD COLUMN IF NOT EXISTS manager_stamp_page text NOT NULL DEFAULT 'last' CHECK (manager_stamp_page IN ('first', 'last', 'all')),
  ADD COLUMN IF NOT EXISTS manager_stamp_horizontal_position text NOT NULL DEFAULT 'center' CHECK (manager_stamp_horizontal_position IN ('left', 'center', 'right')),
  ADD COLUMN IF NOT EXISTS manager_stamp_vertical_position text NOT NULL DEFAULT 'center' CHECK (manager_stamp_vertical_position IN ('top', 'center', 'bottom'));

COMMIT;
