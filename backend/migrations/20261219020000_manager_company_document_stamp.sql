alter table public.document_branding_settings
  add column if not exists manager_stamp_path text,
  add column if not exists manager_stamp_width_inches numeric(4,2) not null default 0.75,
  add column if not exists manager_stamp_height_inches numeric(4,2) not null default 0.75,
  add column if not exists manager_stamp_maintain_aspect_ratio boolean not null default true;

alter table public.document_branding_settings
  drop constraint if exists document_branding_settings_manager_stamp_width_check,
  add constraint document_branding_settings_manager_stamp_width_check
    check (manager_stamp_width_inches between 0.1 and 3.5),
  drop constraint if exists document_branding_settings_manager_stamp_height_check,
  add constraint document_branding_settings_manager_stamp_height_check
    check (manager_stamp_height_inches between 0.1 and 3.5);
