create table if not exists public.planners (
  owner uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  revision integer not null default 1 check (revision > 0),
  data jsonb not null check (jsonb_typeof(data->'rows') = 'array')
);
alter table public.planners enable row level security;
revoke all on public.planners from public, anon, authenticated;
grant select, insert, update (revision, data) on public.planners to authenticated;
drop policy if exists own_planner on public.planners;
create policy own_planner on public.planners for all to authenticated
  using ((select auth.uid()) = owner)
  with check ((select auth.uid()) = owner);
