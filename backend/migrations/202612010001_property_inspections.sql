-- Riiroow Property Inspection System. Additive only; existing tenant, lease and maintenance records are preserved.
CREATE TABLE IF NOT EXISTS public.property_inspections (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE RESTRICT,
 unit_id UUID NOT NULL REFERENCES public.units(id) ON DELETE RESTRICT,
 unit_number INTEGER NOT NULL,
 tenant_id UUID REFERENCES public.tenants(id) ON DELETE SET NULL,
 lease_id UUID REFERENCES public.leases(id) ON DELETE SET NULL,
 inspection_type TEXT NOT NULL CHECK (inspection_type IN ('Routine','Move-in','Move-out','Maintenance follow-up','Emergency')),
 inspection_mode TEXT NOT NULL CHECK (inspection_mode IN ('Quick','Room-by-room')),
 inspection_date DATE NOT NULL,
 status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft','Completed','Voided')),
 summary TEXT NOT NULL DEFAULT '' CHECK (char_length(summary)<=3000),
 manager_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
 created_by UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
 updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
 completed_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS public.property_inspection_items (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 inspection_id UUID NOT NULL REFERENCES public.property_inspections(id) ON DELETE CASCADE,
 area TEXT NOT NULL CHECK (char_length(area) BETWEEN 1 AND 80),
 item_name TEXT NOT NULL CHECK (char_length(item_name) BETWEEN 1 AND 160),
 status TEXT NOT NULL DEFAULT 'Not Applicable' CHECK (status IN ('Good','Needs Attention','Damaged','Not Applicable')),
 notes TEXT NOT NULL DEFAULT '' CHECK (char_length(notes)<=1500),
 severity TEXT NOT NULL DEFAULT 'Low' CHECK (severity IN ('Low','Medium','High','Critical')),
 recommended_action TEXT NOT NULL DEFAULT '' CHECK (char_length(recommended_action)<=1000),
 maintenance_request_id UUID REFERENCES public.maintenance_requests(id) ON DELETE SET NULL,
 sort_order INTEGER NOT NULL DEFAULT 0,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS public.property_inspection_evidence (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 inspection_id UUID NOT NULL REFERENCES public.property_inspections(id) ON DELETE CASCADE,
 item_id UUID REFERENCES public.property_inspection_items(id) ON DELETE SET NULL,
 storage_path TEXT NOT NULL UNIQUE,
 file_name TEXT NOT NULL,
 mime_type TEXT NOT NULL CHECK (mime_type IN ('image/jpeg','image/png','image/webp','application/pdf')),
 file_size INTEGER NOT NULL CHECK (file_size BETWEEN 1 AND 10485760),
 caption TEXT NOT NULL DEFAULT '' CHECK (char_length(caption)<=500),
 uploaded_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS property_inspections_unit_date_idx ON public.property_inspections(unit_id,inspection_date DESC);
CREATE INDEX IF NOT EXISTS property_inspections_property_status_idx ON public.property_inspections(property_id,status,inspection_date DESC);
CREATE INDEX IF NOT EXISTS property_inspection_items_inspection_idx ON public.property_inspection_items(inspection_id,sort_order);
CREATE INDEX IF NOT EXISTS property_inspection_evidence_inspection_idx ON public.property_inspection_evidence(inspection_id,created_at);
ALTER TABLE public.property_inspections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.property_inspection_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.property_inspection_evidence ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.property_inspections,public.property_inspection_items,public.property_inspection_evidence FROM anon,authenticated;
GRANT ALL ON public.property_inspections,public.property_inspection_items,public.property_inspection_evidence TO service_role;
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
VALUES ('property-inspection-evidence','property-inspection-evidence',false,10485760,ARRAY['image/jpeg','image/png','image/webp','application/pdf'])
ON CONFLICT (id) DO UPDATE SET public=false,file_size_limit=10485760,allowed_mime_types=EXCLUDED.allowed_mime_types;
