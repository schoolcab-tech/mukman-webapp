-- Let an approved timesheet be reopened (overridden) when it was approved by mistake.
alter table public.timesheets drop constraint if exists timesheets_approval_status_check;
alter table public.timesheets
  add constraint timesheets_approval_status_check
  check (approval_status in ('pending', 'approved', 'rejected', 'reopened'));

-- One row per override: who reopened which day, why, and what the entry looked like before.
create table if not exists public.timesheet_overrides (
  id uuid primary key default gen_random_uuid(),
  timesheet_id uuid not null references public.timesheets (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  date date not null,
  overridden_by uuid references public.users (id) on delete set null,
  reason text not null,
  previous jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists timesheet_overrides_timesheet_idx on public.timesheet_overrides (timesheet_id);
create index if not exists timesheet_overrides_user_idx on public.timesheet_overrides (user_id, date);

alter table public.timesheet_overrides enable row level security;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on table public.timesheet_overrides from anon, authenticated';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant all on table public.timesheet_overrides to service_role';
  end if;
end $$;
