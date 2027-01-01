begin;
create extension if not exists http with schema extensions;
create extension if not exists pg_cron;
create schema if not exists daymark_private;
revoke all on schema daymark_private from public, anon, authenticated;

-- Pin the recipient once; never choose a new recipient if the original owner is deleted.
create table if not exists daymark_private.signup_settings (
  singleton boolean primary key default true check (singleton),
  owner_id uuid not null,
  enabled_at timestamptz not null default now(),
  users_url text not null default 'https://supabase.com/dashboard/project/_/auth/users'
);
create table if not exists daymark_private.signup_notifications (
  user_id uuid primary key references auth.users(id) on delete cascade,
  attempts integer not null default 0,
  retry_at timestamptz not null default now(),
  accepted_at timestamptz,
  last_status text
);
alter table daymark_private.signup_settings enable row level security;
alter table daymark_private.signup_notifications enable row level security;
revoke all on daymark_private.signup_settings, daymark_private.signup_notifications
  from public, anon, authenticated;

insert into daymark_private.signup_settings (owner_id)
values ((select id from auth.users where email_confirmed_at is not null and deleted_at is null
         order by created_at, id limit 1))
on conflict (singleton) do nothing;

-- Cron runs as the installing database owner. Email delivery never blocks sign-in or verification.
create or replace function daymark_private.notify_signup()
returns void language plpgsql security invoker set search_path = '' as $$
declare
  settings daymark_private.signup_settings%rowtype;
  recipient text;
  api_key text;
  signup record;
  response extensions.http_response;
  outcome text;
begin
  select * into strict settings from daymark_private.signup_settings;
  insert into daymark_private.signup_notifications (user_id)
  select u.id from auth.users u
  where u.created_at >= settings.enabled_at and u.email_confirmed_at is not null
    and u.deleted_at is null and u.email is not null and not u.is_anonymous
    and u.id <> settings.owner_id
    and not exists (select 1 from daymark_private.signup_notifications n where u.id=n.user_id)
  on conflict do nothing;

  select u.email, u.created_at, u.email_confirmed_at, n.user_id into signup
  from daymark_private.signup_notifications n join auth.users u on u.id=n.user_id
  where n.accepted_at is null and n.retry_at <= now() and n.attempts < 8
    and u.email_confirmed_at is not null and u.deleted_at is null
  order by n.retry_at, u.created_at limit 1 for update of n skip locked;
  if not found then return; end if;

  select email into strict recipient from auth.users
    where id=settings.owner_id and email_confirmed_at is not null and deleted_at is null;
  select trim(decrypted_secret) into strict api_key from vault.decrypted_secrets
    where name='daymark_brevo_api_key';
  begin
    response := extensions.http((
      'POST', 'https://api.brevo.com/v3/smtp/email',
      array[extensions.http_header('api-key',api_key)],
      'application/json',
      jsonb_build_object(
        'sender',jsonb_build_object('name','Daymark','email',recipient),
        'to',jsonb_build_array(jsonb_build_object('email',recipient)),
        'headers',jsonb_build_object('idempotencyKey',signup.user_id::text),
        'subject','Daymark: new verified signup',
        'textContent',format(E'A new user has verified their Daymark account.\n\nEmail: %s\nSigned up: %s IST\nVerified: %s IST\n\nKeep the account by doing nothing. To review or remove it, open Supabase Authentication → Users:\n%s',
          signup.email,
          to_char(signup.created_at at time zone 'Asia/Kolkata','DD Mon YYYY HH24:MI'),
          to_char(signup.email_confirmed_at at time zone 'Asia/Kolkata','DD Mon YYYY HH24:MI'),
          settings.users_url)
      )::text
    )::extensions.http_request);
    outcome := 'HTTP ' || response.status;
    if response.status = 400 and response.content::jsonb->>'code'='duplicate_parameter'
       and response.content::jsonb->>'message' ilike '%idempoten%' then
      outcome := 'Already accepted';
    end if;
  exception when external_routine_exception or internal_error or invalid_text_representation then
    outcome := 'Delivery error ' || sqlstate;
  end;
  update daymark_private.signup_notifications set
    attempts=attempts+1, last_status=outcome,
    accepted_at=case when response.status between 200 and 299 or outcome='Already accepted' then now() end,
    retry_at=now()+make_interval(mins=>least(60,1 << attempts))
    where user_id=signup.user_id;
  if not (coalesce(response.status,0) between 200 and 299 or outcome='Already accepted') then
    raise warning 'Daymark signup notification failed: %', outcome;
  end if;
end;
$$;
revoke all on function daymark_private.notify_signup() from public, anon, authenticated;
select cron.schedule('daymark-signup-notifications','* * * * *','select daymark_private.notify_signup()');
commit;
