-- Leave calendar: requests, opening balances and public holidays.

create table if not exists public.holidays (
  date date primary key,
  name text not null,
  created_at timestamptz not null default now()
);

-- Opening balance per person for the first month they are tracked (default 1 Jan 2027).
create table if not exists public.leave_opening_balances (
  user_id uuid primary key references public.users (id) on delete cascade,
  as_of date not null default '2027-01-01',
  earned numeric(6, 2) not null default 0,
  sick numeric(6, 2),
  updated_by uuid references public.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  user_name text not null default '',
  leave_type text not null check (leave_type in ('earned', 'sick', 'maternity')),
  start_date date not null,
  end_date date not null,
  half_day boolean not null default false,
  days numeric(6, 2) not null default 0,
  paid_days numeric(6, 2) not null default 0,
  unpaid_days numeric(6, 2) not null default 0,
  reason text not null default '',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  approver_id uuid references public.users (id) on delete set null,
  reviewed_by uuid references public.users (id) on delete set null,
  reviewed_at timestamptz,
  comment text not null default '',
  created_at timestamptz not null default now(),
  check (end_date >= start_date)
);

create index if not exists leave_requests_user_idx on public.leave_requests (user_id, start_date);
create index if not exists leave_requests_approver_idx on public.leave_requests (approver_id, status);
create index if not exists leave_requests_dates_idx on public.leave_requests (start_date, end_date);

-- Timesheet days filled automatically from an approved leave point back to it.
alter table public.timesheets
  add column if not exists leave_request_id uuid references public.leave_requests (id) on delete set null;

alter table public.holidays enable row level security;
alter table public.leave_opening_balances enable row level security;
alter table public.leave_requests enable row level security;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on table public.holidays, public.leave_opening_balances, public.leave_requests from anon, authenticated';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant all on table public.holidays, public.leave_opening_balances, public.leave_requests to service_role';
  end if;
end $$;

-- 2027 gazetted holidays for Central Government offices in Delhi / New Delhi
-- (DoPT OM F.No. 12/2/2023-JCA dated 16 July 2026). Moon-dependent dates can shift; admin can edit the list.
insert into public.holidays (date, name) values
  ('2027-01-26', 'Republic Day'),
  ('2027-03-10', 'Id-ul-Fitr'),
  ('2027-03-23', 'Holi'),
  ('2027-03-26', 'Good Friday'),
  ('2027-04-15', 'Ram Navami'),
  ('2027-04-19', 'Mahavir Jayanti'),
  ('2027-05-17', 'Id-ul-Zuha (Bakrid)'),
  ('2027-05-20', 'Buddha Purnima'),
  ('2027-06-16', 'Muharram'),
  ('2027-08-15', 'Independence Day / Milad-un-Nabi'),
  ('2027-08-25', 'Janmashtami'),
  ('2027-10-02', 'Mahatma Gandhi''s Birthday'),
  ('2027-10-09', 'Dussehra'),
  ('2027-10-29', 'Diwali'),
  ('2027-11-14', 'Guru Nanak''s Birthday'),
  ('2027-12-25', 'Christmas Day')
on conflict (date) do nothing;
