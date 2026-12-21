-- Work SLAs for each person, edited by their manager or skip manager.
create table if not exists public.slas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  title text not null,
  description text not null default '',
  target text not null default '',
  review_period text not null default 'monthly'
    check (review_period in ('daily', 'weekly', 'monthly', 'quarterly', 'yearly')),
  active boolean not null default true,
  created_by uuid references public.users (id) on delete set null,
  updated_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists slas_user_idx on public.slas (user_id, active);

-- Every change to an SLA: who made it and what it looked like before and after.
create table if not exists public.sla_history (
  id uuid primary key default gen_random_uuid(),
  sla_id uuid not null references public.slas (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  action text not null check (action in ('created', 'updated', 'removed')),
  changed_by uuid references public.users (id) on delete set null,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);

create index if not exists sla_history_user_idx on public.sla_history (user_id, created_at desc);

alter table public.slas enable row level security;
alter table public.sla_history enable row level security;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on table public.slas, public.sla_history from anon, authenticated';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant all on table public.slas, public.sla_history to service_role';
  end if;
end $$;
