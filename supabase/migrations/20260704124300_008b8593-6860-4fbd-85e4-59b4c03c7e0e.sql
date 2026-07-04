
-- Enums
create type public.app_role as enum ('admin');
create type public.order_status as enum ('pending','fulfilled','cancelled');
create type public.deposit_status as enum ('pending','approved','rejected');
create type public.bot_user_state as enum ('idle','awaiting_tx','awaiting_contact');
create type public.stock_status as enum ('available','reserved','delivered');

-- user_roles
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;

create policy "Users read own roles" on public.user_roles
  for select to authenticated using (auth.uid() = user_id);
create policy "Admins read all roles" on public.user_roles
  for select to authenticated using (public.has_role(auth.uid(),'admin'));

-- categories
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  sort_order int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.categories to authenticated;
grant all on public.categories to service_role;
alter table public.categories enable row level security;
create policy "Admins manage categories" on public.categories
  for all to authenticated
  using (public.has_role(auth.uid(),'admin'))
  with check (public.has_role(auth.uid(),'admin'));

-- products
create table public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories(id) on delete cascade,
  name text not null,
  description text,
  price_usd numeric(12,2) not null check (price_usd >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.products to authenticated;
grant all on public.products to service_role;
alter table public.products enable row level security;
create policy "Admins manage products" on public.products
  for all to authenticated
  using (public.has_role(auth.uid(),'admin'))
  with check (public.has_role(auth.uid(),'admin'));

-- gift_card_codes (kept for future; used for stock counts)
create table public.gift_card_codes (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  code text not null,
  status public.stock_status not null default 'available',
  order_id uuid,
  delivered_at timestamptz,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.gift_card_codes to authenticated;
grant all on public.gift_card_codes to service_role;
alter table public.gift_card_codes enable row level security;
create policy "Admins manage stock" on public.gift_card_codes
  for all to authenticated
  using (public.has_role(auth.uid(),'admin'))
  with check (public.has_role(auth.uid(),'admin'));

-- bot_users
create table public.bot_users (
  id uuid primary key default gen_random_uuid(),
  telegram_id bigint not null unique,
  username text,
  first_name text,
  balance_usd numeric(12,2) not null default 0 check (balance_usd >= 0),
  state public.bot_user_state not null default 'idle',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.bot_users to authenticated;
grant all on public.bot_users to service_role;
alter table public.bot_users enable row level security;
create policy "Admins read bot users" on public.bot_users
  for select to authenticated using (public.has_role(auth.uid(),'admin'));
create policy "Admins update bot users" on public.bot_users
  for update to authenticated using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));

-- orders
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.bot_users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  price_usd numeric(12,2) not null,
  status public.order_status not null default 'pending',
  delivered_code text,
  created_at timestamptz not null default now(),
  fulfilled_at timestamptz
);
grant select, insert, update, delete on public.orders to authenticated;
grant all on public.orders to service_role;
alter table public.orders enable row level security;
create policy "Admins manage orders" on public.orders
  for all to authenticated
  using (public.has_role(auth.uid(),'admin'))
  with check (public.has_role(auth.uid(),'admin'));

-- deposits
create table public.deposits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.bot_users(id) on delete cascade,
  tx_hash text not null,
  amount_btc numeric(18,8),
  amount_usd numeric(12,2),
  status public.deposit_status not null default 'pending',
  created_at timestamptz not null default now(),
  approved_at timestamptz,
  note text
);
grant select, insert, update, delete on public.deposits to authenticated;
grant all on public.deposits to service_role;
alter table public.deposits enable row level security;
create policy "Admins manage deposits" on public.deposits
  for all to authenticated
  using (public.has_role(auth.uid(),'admin'))
  with check (public.has_role(auth.uid(),'admin'));

-- contact messages
create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.bot_users(id) on delete cascade,
  message text not null,
  forwarded boolean not null default false,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.contact_messages to authenticated;
grant all on public.contact_messages to service_role;
alter table public.contact_messages enable row level security;
create policy "Admins manage contact messages" on public.contact_messages
  for all to authenticated
  using (public.has_role(auth.uid(),'admin'))
  with check (public.has_role(auth.uid(),'admin'));

-- admin_settings singleton
create table public.admin_settings (
  id boolean primary key default true check (id = true),
  btc_address text not null default '',
  admin_chat_id text not null default '',
  welcome_message text not null default 'Welcome! Use the menu below.',
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.admin_settings to authenticated;
grant all on public.admin_settings to service_role;
alter table public.admin_settings enable row level security;
create policy "Admins manage settings" on public.admin_settings
  for all to authenticated
  using (public.has_role(auth.uid(),'admin'))
  with check (public.has_role(auth.uid(),'admin'));

insert into public.admin_settings (id) values (true) on conflict do nothing;

-- updated_at trigger for bot_users
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create trigger bot_users_touch before update on public.bot_users
  for each row execute function public.touch_updated_at();
