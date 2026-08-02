CREATE TABLE public.available_bins (
  id uuid primary key default gen_random_uuid(),
  bin text not null unique,
  brand text,
  card_type text,
  level text,
  bank text,
  country text,
  price_usd numeric not null default 20,
  notes text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.available_bins TO authenticated;
GRANT ALL ON public.available_bins TO service_role;

ALTER TABLE public.available_bins ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage available bins" ON public.available_bins
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER touch_available_bins BEFORE UPDATE ON public.available_bins
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

ALTER TABLE public.admin_settings ADD COLUMN IF NOT EXISTS website_link text;
ALTER TABLE public.admin_settings ADD COLUMN IF NOT EXISTS browse_label text NOT NULL DEFAULT 'Browse Gift Cards';