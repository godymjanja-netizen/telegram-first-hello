-- Reusable API connector: providers (base URL + credential) and endpoints (bot commands).
CREATE TABLE public.api_providers (
  id uuid not null default gen_random_uuid() primary key,
  name text not null,
  base_url text not null,
  auth_type text not null default 'none',
  auth_header_name text,
  auth_query_param text,
  secret_value text,
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);

CREATE TABLE public.api_endpoints (
  id uuid not null default gen_random_uuid() primary key,
  provider_id uuid not null references public.api_providers(id) on delete cascade,
  name text not null,
  command_name text not null unique,
  path text not null,
  method text not null default 'GET' check (method in ('GET','POST')),
  description text not null default ''::text,
  param_names text not null default ''::text,
  cost_per_request numeric not null default 0,
  requires_membership boolean not null default false,
  enabled boolean not null default false,
  created_at timestamptz not null default now()
);

CREATE TABLE public.api_request_logs (
  id uuid not null default gen_random_uuid() primary key,
  user_id uuid not null references public.bot_users(id),
  endpoint_id uuid not null references public.api_endpoints(id) on delete cascade,
  params jsonb not null default '{}'::jsonb,
  dedupe_key text not null,
  dedupe_day date not null default current_date,
  status_code int,
  ok boolean not null default false,
  error text,
  response_excerpt text,
  cost_usd numeric not null default 0,
  charged_usd numeric not null default 0,
  used_trial boolean not null default false,
  duration_ms int,
  created_at timestamptz not null default now()
);
CREATE UNIQUE INDEX api_request_logs_dedupe ON public.api_request_logs (dedupe_key, dedupe_day);
CREATE INDEX api_request_logs_user_idx ON public.api_request_logs (user_id, created_at DESC);
CREATE INDEX api_request_logs_endpoint_idx ON public.api_request_logs (endpoint_id, created_at DESC);

CREATE TABLE public.endpoint_usage (
  user_id uuid not null references public.bot_users(id) on delete cascade,
  endpoint_id uuid not null references public.api_endpoints(id) on delete cascade,
  requests int not null default 0,
  trials_used int not null default 0,
  total_cost numeric not null default 0,
  last_used_at timestamptz,
  primary key (user_id, endpoint_id)
);

GRANT ALL ON public.api_providers TO service_role;
GRANT ALL ON public.api_endpoints TO service_role;
GRANT ALL ON public.api_request_logs TO service_role;
GRANT ALL ON public.endpoint_usage TO service_role;

ALTER TABLE public.api_providers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.api_endpoints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.api_request_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.endpoint_usage ENABLE ROW LEVEL SECURITY;

-- Settings for free trials and the membership-check channel.
ALTER TABLE public.admin_settings ADD COLUMN IF NOT EXISTS free_trial_requests int NOT NULL DEFAULT 1;
ALTER TABLE public.admin_settings ADD COLUMN IF NOT EXISTS required_channel_id text;

-- Pending dynamic-command input capture.
ALTER TABLE public.bot_users ADD COLUMN IF NOT EXISTS pending_endpoint_id uuid;
ALTER TYPE public.bot_user_state ADD VALUE IF NOT EXISTS 'awaiting_endpoint';

-- Atomic quota consumption: trials first, then balance charge, with duplicate protection.
CREATE OR REPLACE FUNCTION public.consume_endpoint_request(
  p_user uuid, p_endpoint uuid, p_dedupe_key text, p_cost numeric, p_trial_limit int
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_trials int := 0;
  v_balance numeric;
  v_used_trial boolean := false;
  v_charged numeric := 0;
  v_log_id uuid;
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.api_request_logs
    WHERE dedupe_key = p_dedupe_key AND dedupe_day = current_date
  ) THEN
    RETURN jsonb_build_object('decision','duplicate');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.api_endpoints WHERE id = p_endpoint AND enabled) THEN
    RETURN jsonb_build_object('decision','error','error','This command is not available');
  END IF;

  INSERT INTO public.endpoint_usage (user_id, endpoint_id)
  VALUES (p_user, p_endpoint)
  ON CONFLICT (user_id, endpoint_id) DO NOTHING;

  SELECT trials_used INTO v_trials
  FROM public.endpoint_usage
  WHERE user_id = p_user AND endpoint_id = p_endpoint
  FOR UPDATE;

  IF v_trials < greatest(0, coalesce(p_trial_limit, 0)) THEN
    v_used_trial := true;
  ELSE
    IF p_cost > 0 THEN
      SELECT balance_usd INTO v_balance FROM public.bot_users WHERE id = p_user FOR UPDATE;
      IF v_balance IS NULL OR v_balance < p_cost THEN
        RETURN jsonb_build_object('decision','insufficient','balance', coalesce(v_balance, 0));
      END IF;
      UPDATE public.bot_users SET balance_usd = balance_usd - p_cost WHERE id = p_user;
      v_charged := p_cost;
    END IF;
  END IF;

  -- Reserve the dedupe slot; the row is finalised (or released) by the caller.
  INSERT INTO public.api_request_logs (user_id, endpoint_id, dedupe_key, ok, error, used_trial, charged_usd)
  VALUES (p_user, p_endpoint, p_dedupe_key, false, 'in-flight', v_used_trial, v_charged)
  RETURNING id INTO v_log_id;

  UPDATE public.endpoint_usage
  SET requests = requests + 1,
      trials_used = trials_used + CASE WHEN v_used_trial THEN 1 ELSE 0 END,
      total_cost = total_cost + v_charged,
      last_used_at = now()
  WHERE user_id = p_user AND endpoint_id = p_endpoint;

  RETURN jsonb_build_object(
    'decision','ok',
    'used_trial', v_used_trial,
    'charged', v_charged,
    'log_id', v_log_id,
    'balance', coalesce(v_balance, NULL)
  );
END $$;

-- Undo a reserved request when the provider call failed (refund/refill + free the dedupe slot).
CREATE OR REPLACE FUNCTION public.release_endpoint_request(p_log_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  r public.api_request_logs%ROWTYPE;
BEGIN
  SELECT * INTO r FROM public.api_request_logs WHERE id = p_log_id;
  IF NOT FOUND THEN RETURN; END IF;

  IF r.used_trial THEN
    UPDATE public.endpoint_usage
    SET trials_used = greatest(trials_used - 1, 0), requests = greatest(requests - 1, 0)
    WHERE user_id = r.user_id AND endpoint_id = r.endpoint_id;
  ELSIF r.charged_usd > 0 THEN
    UPDATE public.bot_users SET balance_usd = balance_usd + r.charged_usd WHERE id = r.user_id;
    UPDATE public.endpoint_usage
    SET total_cost = total_cost - r.charged_usd, requests = greatest(requests - 1, 0)
    WHERE user_id = r.user_id AND endpoint_id = r.endpoint_id;
  ELSE
    UPDATE public.endpoint_usage SET requests = greatest(requests - 1, 0)
    WHERE user_id = r.user_id AND endpoint_id = r.endpoint_id;
  END IF;

  DELETE FROM public.api_request_logs WHERE id = p_log_id;
END $$;