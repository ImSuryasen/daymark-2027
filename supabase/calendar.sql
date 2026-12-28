begin;
create schema if not exists daymark_private;
revoke all on schema daymark_private from public, anon, authenticated;

create table if not exists daymark_private.calendar_links (
  owner uuid primary key references auth.users(id) on delete cascade,
  calendar_id text not null,
  secret_id uuid references vault.secrets(id),
  events jsonb not null default '{}'::jsonb
);
alter table daymark_private.calendar_links enable row level security;
revoke all on daymark_private.calendar_links from public, anon, authenticated;

create or replace function daymark_private.remove_calendar_token()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from vault.secrets where id = old.secret_id;
  return null;
end;
$$;
revoke all on function daymark_private.remove_calendar_token() from public, anon, authenticated;
create or replace trigger calendar_token_cleanup
after delete or update of secret_id on daymark_private.calendar_links
for each row execute function daymark_private.remove_calendar_token();
commit;
