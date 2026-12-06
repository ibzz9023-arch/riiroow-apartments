create table if not exists public.former_tenant_requests (
 id uuid primary key default gen_random_uuid(),
 property_id uuid references public.properties(id) on delete restrict,
 lease_id uuid not null references public.leases(id) on delete restrict,
 tenant_id uuid not null references public.tenants(id) on delete restrict,
 unit_id uuid references public.units(id) on delete set null,
 request_type text not null check (request_type in ('Security Deposit Inquiry','Payment or Balance Dispute','Missing Document Request','Move-out Handover Dispute','Historical Record Correction','Other')),
 subject text not null check (char_length(subject) between 3 and 200),
 message text not null check (char_length(message) between 3 and 5000),
 status text not null default 'Pending' check (status in ('Pending','Under Review','Awaiting Information','Resolved','Rejected')),
 manager_response text not null default '',
 reviewed_by uuid references public.users(id) on delete set null,
 reviewed_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists former_tenant_requests_status_created_idx on public.former_tenant_requests(status,created_at desc);
create index if not exists former_tenant_requests_lease_created_idx on public.former_tenant_requests(lease_id,created_at desc);
create table if not exists public.former_tenant_request_evidence (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null references public.former_tenant_requests(id) on delete cascade,
 storage_path text not null unique,
 original_name text not null,
 mime_type text not null,
 file_size bigint not null check (file_size > 0 and file_size <= 10485760),
 created_at timestamptz not null default now()
);
create index if not exists former_tenant_request_evidence_request_idx on public.former_tenant_request_evidence(request_id,created_at);
alter table public.former_tenant_requests enable row level security;
alter table public.former_tenant_request_evidence enable row level security;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('former-tenant-evidence','former-tenant-evidence',false,10485760,array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=false,file_size_limit=10485760,allowed_mime_types=array['application/pdf','image/jpeg','image/png','image/webp'];