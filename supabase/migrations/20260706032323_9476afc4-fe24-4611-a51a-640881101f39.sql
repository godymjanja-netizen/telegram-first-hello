
ALTER TABLE public.admin_settings
  ADD COLUMN IF NOT EXISTS broadcast_channel_id text,
  ADD COLUMN IF NOT EXISTS sync_secret text;

ALTER TABLE public.categories
  ADD COLUMN IF NOT EXISTS external_id text;
CREATE UNIQUE INDEX IF NOT EXISTS categories_external_id_key
  ON public.categories(external_id) WHERE external_id IS NOT NULL;

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS external_id text;
CREATE UNIQUE INDEX IF NOT EXISTS products_external_id_key
  ON public.products(external_id) WHERE external_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.subscribers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  telegram_id bigint NOT NULL UNIQUE,
  username text,
  first_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.subscribers TO authenticated;
GRANT ALL ON public.subscribers TO service_role;

ALTER TABLE public.subscribers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view subscribers"
  ON public.subscribers FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
