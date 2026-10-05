ALTER TABLE public.bot_users ADD COLUMN IF NOT EXISTS last_bin text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS bin text;