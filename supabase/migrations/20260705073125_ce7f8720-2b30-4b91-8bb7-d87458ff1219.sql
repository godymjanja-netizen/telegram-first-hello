
-- Multi-coin deposits: track which coin the user sent
ALTER TABLE public.deposits ADD COLUMN IF NOT EXISTS coin text NOT NULL DEFAULT 'BTC';

-- USDT / LTC addresses in settings
ALTER TABLE public.admin_settings ADD COLUMN IF NOT EXISTS usdt_address text;
ALTER TABLE public.admin_settings ADD COLUMN IF NOT EXISTS usdt_network text DEFAULT 'TRC20';
ALTER TABLE public.admin_settings ADD COLUMN IF NOT EXISTS ltc_address text;

-- BIN column on products; default price constant $20 handled in code
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS bin text;
CREATE INDEX IF NOT EXISTS idx_products_bin ON public.products(bin);

-- Remember which coin the user picked when submitting tx
ALTER TABLE public.bot_users ADD COLUMN IF NOT EXISTS pending_coin text;

-- Cart
CREATE TABLE IF NOT EXISTS public.cart_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.bot_users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  quantity int not null default 1 check (quantity > 0),
  created_at timestamptz not null default now(),
  unique (user_id, product_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.cart_items TO authenticated;
GRANT ALL ON public.cart_items TO service_role;

ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admins manage cart_items"
  ON public.cart_items FOR ALL
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
