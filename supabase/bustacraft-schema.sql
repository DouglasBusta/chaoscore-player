-- BustaCraft store + Busta Hub licences. Run once in Supabase > SQL Editor.
-- Only the server (service role, Vercel API) reads and writes these tables: no public access.

create table if not exists public.bc_licenses (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,                 -- what the customer types in Busta Hub (BC-XXXX-XXXX-XXXX-XXXX)
  product text not null,                     -- plugin id, or "total"
  email text not null,                       -- buyer / receiver (the account it gets attached to)
  user_id uuid references auth.users (id) on delete set null,  -- set at first activation
  source text not null default 'purchase',   -- purchase | gift (approved request) | owner
  order_ref text,                            -- Stripe session / PayPal order / request id
  max_machines integer not null default 3,
  revoked boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists bc_licenses_user on public.bc_licenses (user_id);
create index if not exists bc_licenses_email on public.bc_licenses (lower(email));

-- Every computer that activated a licence: a licence works on at most max_machines computers.
create table if not exists public.bc_activations (
  id uuid primary key default gen_random_uuid(),
  license_id uuid not null references public.bc_licenses (id) on delete cascade,
  machine_id text not null,
  machine_name text,
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  unique (license_id, machine_id)
);

-- "Unlock it for free": the user asks, the owner approves from the admin panel.
create table if not exists public.bc_unlock_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  email text not null,
  product text not null,
  message text,
  status text not null default 'pending',    -- pending | approved | rejected
  license_code text,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);

-- Orders already turned into licences (Stripe/PayPal retries never create two).
create table if not exists public.bc_orders (
  order_ref text primary key,
  email text not null,
  products text[] not null,
  amount_cents integer,
  provider text not null,
  created_at timestamptz not null default now()
);

alter table public.bc_licenses enable row level security;
alter table public.bc_activations enable row level security;
alter table public.bc_unlock_requests enable row level security;
alter table public.bc_orders enable row level security;
-- Database grants mirror RLS: browser roles have no direct access; the API uses service_role.
revoke all on table public.bc_licenses, public.bc_activations, public.bc_unlock_requests, public.bc_orders
  from public, anon, authenticated;
