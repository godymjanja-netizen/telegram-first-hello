CREATE TABLE public.prospect_events (
  id uuid not null default gen_random_uuid() primary key,
  user_id uuid not null references public.bot_users(id),
  event text not null,
  detail text not null default ''::text,
  created_at timestamp with time zone not null default now()
);
GRANT SELECT, INSERT, DELETE ON public.prospect_events TO authenticated;
GRANT ALL ON public.prospect_events TO service_role;
ALTER TABLE public.prospect_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage prospect events" ON public.prospect_events FOR ALL TO authenticated USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));