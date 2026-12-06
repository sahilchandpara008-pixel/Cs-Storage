-- Google Ads app tracking (App campaigns), via Google's App Conversion
-- Tracking and Remarketing API v1.1 (server to server).
--
--   * The app (1.11.13+) sends its device details once (record_device_info):
--     app version, Android version, model, build, locale. Google requires them.
--   * Each new install gets a "first_open" event; Google answers whether the
--     install came from one of our Google ads. If it did, the install is marked
--     google_status = 'attributed' and the user gets ads content (ads_verified),
--     like a verified Meta install. Nothing is unlocked on a referrer alone.
--   * Approved payments are sent as "ecommerce_purchase" with the real amount,
--     so Google can optimise for buyers.
--   * The edge function google-ads-send does the HTTP calls; it reads the
--     developer token and link ID from Edge Function secrets.
--   * Everything stays off (and nothing is queued) until the owner switches it
--     on, so no backlog of old installs is sent when the token arrives.

-- ------------------------------------------------------------------ settings
create table if not exists public.google_ads_settings (
  id           int primary key default 1 check (id = 1),
  enabled      boolean not null default false,
  enabled_at   timestamptz,
  function_url text,
  updated_at   timestamptz not null default now()
);
insert into public.google_ads_settings (id) values (1) on conflict do nothing;
alter table public.google_ads_settings enable row level security;
create policy google_ads_settings_owner on public.google_ads_settings for select using (public.is_owner());

-- ------------------------------------------------------------- install data
alter table public.installs
  add column if not exists app_version          text,
  add column if not exists os_version           text,
  add column if not exists device_model         text,
  add column if not exists os_build             text,
  add column if not exists device_locale        text,
  add column if not exists google_status        text
    check (google_status in ('attributed', 'not_attributed', 'error')),
  add column if not exists google_campaign_type text,
  add column if not exists google_campaign_id   text,
  add column if not exists google_campaign_name text,
  add column if not exists google_checked_at    timestamptz;
create index if not exists installs_google_attributed on public.installs (install_id)
  where google_status = 'attributed';

-- The app reports its device details (once, and again if they change).
create or replace function public.record_device_info(
  p_install_id uuid, p_app_version text, p_os_version text, p_model text, p_build text, p_locale text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  clean text := '^[A-Za-z0-9 ._()+/-]{1,64}$';
begin
  if auth.uid() is null then return; end if;
  update public.installs
     set app_version   = case when p_app_version ~ clean then p_app_version else app_version end,
         os_version    = case when p_os_version ~ clean then p_os_version else os_version end,
         device_model  = case when p_model ~ clean then p_model else device_model end,
         os_build      = case when p_build ~ clean then p_build else os_build end,
         device_locale = case when p_locale ~ '^[a-z]{2,3}(_[A-Z]{2})?$' then p_locale else device_locale end,
         updated_at    = now()
   where install_id = p_install_id
     and (first_user_id is null or first_user_id = auth.uid()
          or exists (select 1 from public.user_attribution ua
                      where ua.user_id = auth.uid()
                        and p_install_id in (ua.first_touch_install_id, ua.last_touch_install_id)));
end $$;
revoke execute on function public.record_device_info(uuid, text, text, text, text, text) from public, anon;
grant execute on function public.record_device_info(uuid, text, text, text, text, text) to authenticated;

-- -------------------------------------------------------------------- queue
create table if not exists public.google_ads_events (
  id          bigint generated always as identity primary key,
  event_type  text not null check (event_type in ('first_open', 'ecommerce_purchase')),
  event_key   text not null unique,
  install_id  uuid not null,
  user_id     uuid,
  value       numeric,
  currency    text,
  event_time  timestamptz not null default now(),
  status      text not null default 'queued'
              check (status in ('queued', 'sending', 'ok', 'failed', 'skipped')),
  attempts    int not null default 0,
  claimed_at  timestamptz,
  response    text,
  created_at  timestamptz not null default now(),
  sent_at     timestamptz
);
create index if not exists google_ads_events_queued on public.google_ads_events (created_at) where status = 'queued';
alter table public.google_ads_events enable row level security;
create policy google_ads_events_owner on public.google_ads_events for select using (public.is_owner());

create or replace function public.google_ads_on()
returns boolean language sql stable security definer set search_path = ''
as $$ select coalesce((select enabled from public.google_ads_settings where id = 1), false) $$;

-- First open: every new install while tracking is on.
create or replace function public.google_ads_install_trigger()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  begin
    if public.google_ads_on() then
      insert into public.google_ads_events (event_type, event_key, install_id, event_time)
      values ('first_open', 'first_open:' || new.install_id, new.install_id, new.created_at)
      on conflict (event_key) do nothing;
    end if;
  exception when others then
    null; -- tracking must never break an install
  end;
  return new;
end $$;
drop trigger if exists google_ads_install on public.installs;
create trigger google_ads_install after insert on public.installs
  for each row execute function public.google_ads_install_trigger();

-- Purchase: an approved payment, for the buyer's install that Google knows.
create or replace function public.google_ads_payment_trigger()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_install uuid;
begin
  begin
    if new.status = 'approved' and old.status is distinct from 'approved'
       and public.google_ads_on() and not public.is_admin_user(new.user_id) then
      select i.install_id into v_install
        from public.user_attribution ua
        join public.installs i on i.install_id in (ua.last_touch_install_id, ua.first_touch_install_id)
        join public.google_ads_events f on f.event_key = 'first_open:' || i.install_id and f.status = 'ok'
       where ua.user_id = new.user_id
       order by (i.install_id = ua.last_touch_install_id) desc
       limit 1;
      if v_install is not null then
        insert into public.google_ads_events (event_type, event_key, install_id, user_id, value, currency)
        values ('ecommerce_purchase', 'purchase:' || new.id, v_install, new.user_id,
                round(new.amount_paise / 100.0, 2), 'INR')
        on conflict (event_key) do nothing;
      end if;
    end if;
  exception when others then
    null; -- tracking must never break a payment
  end;
  return new;
end $$;
drop trigger if exists google_ads_payment on public.payment_orders;
create trigger google_ads_payment after update of status on public.payment_orders
  for each row execute function public.google_ads_payment_trigger();

-- ----------------------------------------------- sender (edge function) API
-- Claims due events with everything the request needs. A first_open waits up
-- to 10 minutes for the app's device details and advertising ID; installs
-- that never send device details (older app versions) are skipped.
create or replace function public.google_ads_claim(p_limit int default 50)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v jsonb;
begin
  update public.google_ads_events e
     set status = 'skipped', response = 'no device details from the app (older app version)'
   where e.status = 'queued' and e.created_at < now() - interval '30 minutes'
     and exists (select 1 from public.installs i where i.install_id = e.install_id and i.app_version is null);
  update public.google_ads_events
     set status = 'queued'
   where status = 'sending' and claimed_at < now() - interval '10 minutes' and attempts < 5;
  update public.google_ads_events
     set status = 'failed', response = coalesce(response, 'no answer')
   where status = 'sending' and claimed_at < now() - interval '10 minutes' and attempts >= 5;

  with due as (
    select e.id from public.google_ads_events e
      join public.installs i on i.install_id = e.install_id
     where e.status = 'queued'
       and i.app_version is not null
       and (e.event_type <> 'first_open' or i.ad_id is not null or e.created_at < now() - interval '10 minutes')
     order by e.id
     limit least(greatest(p_limit, 1), 200)
     for update of e skip locked
  ), claimed as (
    update public.google_ads_events e
       set status = 'sending', claimed_at = now(), attempts = attempts + 1
      from due where e.id = due.id
    returning e.*
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', c.id, 'event_type', c.event_type, 'event_time', extract(epoch from c.event_time),
           'value', c.value, 'currency', c.currency,
           'first_open_time', extract(epoch from i.created_at),
           'ad_id', i.ad_id, 'ip', i.client_ip,
           'gclid', case when i.source is distinct from public.ad_source()
                         then nullif(public.referrer_param(i.raw_referrer, 'gclid'), '') end,
           'meta_install', public.is_meta_ad_referrer(i.referrer_status, i.raw_referrer),
           'app_version', i.app_version, 'os_version', i.os_version, 'model', i.device_model,
           'build', i.os_build, 'locale', coalesce(i.device_locale, 'en_IN'))), '[]'::jsonb)
    into v
    from claimed c join public.installs i on i.install_id = c.install_id;
  return v;
end $$;
revoke execute on function public.google_ads_claim(int) from public, anon, authenticated;

-- Results from the sender: [{id, ok, skip, retry, response, attributed,
-- campaign_type, campaign_id, campaign_name}]
create or replace function public.google_ads_finish(p_results jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  r jsonb;
  e public.google_ads_events;
begin
  for r in select * from jsonb_array_elements(coalesce(p_results, '[]'::jsonb)) loop
    select * into e from public.google_ads_events where id = (r->>'id')::bigint;
    continue when not found;
    update public.google_ads_events
       set status = case when coalesce((r->>'ok')::boolean, false) then 'ok'
                         when coalesce((r->>'skip')::boolean, false) then 'skipped'
                         when coalesce((r->>'retry')::boolean, false) and attempts < 5 then 'queued'
                         else 'failed' end,
           response = left(r->>'response', 2000),
           sent_at = now()
     where id = e.id;
    if e.event_type = 'first_open' and coalesce((r->>'ok')::boolean, false) then
      update public.installs
         set google_status = case when coalesce((r->>'attributed')::boolean, false) then 'attributed'
                                  else 'not_attributed' end,
             google_campaign_type = r->>'campaign_type',
             google_campaign_id = r->>'campaign_id',
             google_campaign_name = left(r->>'campaign_name', 200),
             google_checked_at = now(),
             updated_at = now()
       where install_id = e.install_id;
    end if;
  end loop;
end $$;
revoke execute on function public.google_ads_finish(jsonb) from public, anon, authenticated;

-- Every 2 minutes: wake the sender only when something is due (cheap check).
create or replace function public.google_ads_tick()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_url text;
begin
  if not pg_try_advisory_xact_lock(hashtext('public.google_ads_tick')) then return; end if;
  select function_url into v_url from public.google_ads_settings where id = 1 and enabled;
  if v_url is null or to_regclass('net.http_request_queue') is null then return; end if;
  if not exists (select 1 from public.google_ads_events where status in ('queued', 'sending')) then return; end if;
  execute 'select net.http_post(url := $1, body := ''{}''::jsonb, headers := ''{"Content-Type": "application/json"}''::jsonb)'
    using v_url;
end $$;
revoke execute on function public.google_ads_tick() from public, anon, authenticated;

-- ------------------------------------------- ads content for Google installs
-- A user whose first install Google confirmed as one of our ads gets ads
-- content, like a verified Meta install (same geo rule). Only Google's own
-- answer counts; a click ID in the referrer alone never does.
create or replace function public.ads_verified()
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  k text := coalesce(auth.uid()::text, '');
  c text := current_setting('app.ads_verified', true);
  r boolean;
begin
  if c is not null and c <> '' and split_part(c, '|', 1) = k then
    return split_part(c, '|', 2) = 't';
  end if;
  r := not public.geo_blocked() and exists (
    select 1 from public.user_attribution ua
      join public.installs i on i.install_id = ua.first_touch_install_id
     where ua.user_id = auth.uid()
       and ((ua.first_touch_source = public.ad_source()
             and public.is_meta_ad_referrer(i.referrer_status, i.raw_referrer))
            or i.google_status = 'attributed'));
  perform set_config('app.ads_verified', k || '|' || case when r then 't' else 'f' end, true);
  return r;
end $$;

-- The sender's address is set per project:
--   update public.google_ads_settings
--      set function_url = 'https://<project>.supabase.co/functions/v1/google-ads-send' where id = 1;
do $$
begin
  perform cron.schedule('google-ads-tick', '*/2 * * * *', 'select public.google_ads_tick()');
exception when others then
  raise notice 'google ads tick not scheduled: %', sqlerrm;
end $$;
