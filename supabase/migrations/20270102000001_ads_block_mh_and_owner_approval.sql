-- 1) Gujarat and Maharashtra never see ads content, checked more ways.
-- 2) The owner can approve a specific user (by e-mail) for ads content.
--
-- Until now a user was blocked only when their FIRST install came from a
-- Gujarat (GJ) or Maharashtra (MH) IP. Now a user is blocked when any of
-- these is true:
--   • their first install was flagged (as before);
--   • any install linked to them (first user, first or last touch) was
--     recorded from GJ / MH;
--   • they opened the app or logged in from a GJ / MH IP (geo_seen, written
--     on every app_open / login event). This keeps the block after they
--     change network.
-- The network is read only on app_open / login, which the phone sends
-- straight to the database. It is NOT read on every request: edge functions
-- (video links, uploads) call the database from Amazon's Mumbai servers,
-- whose IPs are in the Maharashtra ranges, so a per-request check would
-- block every ads user whenever a video link is made.
-- The block is checked first, so admin approval, the owner's e-mail approval
-- or buying a plan never unlocks ads content for them. Organic content and
-- premium (with an active plan) work as before.
--
-- Owner approval (ads_approved_emails) is another way to count as an ads
-- user for CONTENT only: it switches the user's feed to the ads pool. It
-- gives no premium (that still needs an active plan in paid mode) and does
-- not touch attribution: source_of(), Meta and Google Ads events keep using
-- the real install source. Nobody is approved by default.

-- ---------------------------------------------------------------------------
-- Sticky record of users seen on a GJ / MH network.
-- ---------------------------------------------------------------------------
create table public.geo_seen (
  user_id       uuid primary key references auth.users (id) on delete cascade,
  state         text not null check (state in ('GJ', 'MH')),
  first_seen_at timestamptz not null default now(),
  last_seen_at  timestamptz not null default now()
);
alter table public.geo_seen enable row level security;
revoke all on public.geo_seen from public, anon, authenticated;

-- Linked installs are looked up by user.
create index if not exists installs_first_user_id_idx on public.installs (first_user_id);

-- Remembers that the current user is on a GJ / MH network right now.
create or replace function public.note_geo()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_state text := public.request_geo_state();
begin
  if v_state in ('GJ', 'MH') and auth.uid() is not null then
    insert into public.geo_seen (user_id, state) values (auth.uid(), v_state)
    on conflict (user_id) do update set last_seen_at = now(), state = excluded.state;
  end if;
exception when others then
  null; -- never break an app open or a login
end $$;
revoke execute on function public.note_geo() from public, anon, authenticated;

-- The app logs app_open on every start and login after logging in.
create or replace function public.note_geo_on_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.note_geo();
  return null;
end $$;
revoke execute on function public.note_geo_on_event() from public, anon, authenticated;

create trigger analytics_events_note_geo
  after insert on public.analytics_events
  for each row when (new.event in ('app_open', 'login'))
  execute function public.note_geo_on_event();

-- Is this user blocked by a stored record (installs or geo_seen)?
create or replace function public.geo_blocked_user(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_user_id is not null and (
    exists (select 1 from public.geo_seen g where g.user_id = p_user_id)
    or exists (select 1 from public.installs i
                where i.first_user_id = p_user_id
                  and (i.geo_blocked or i.geo_state in ('GJ', 'MH')))
    or exists (select 1 from public.user_attribution ua
                 join public.installs i
                   on i.install_id in (ua.first_touch_install_id, ua.last_touch_install_id)
                where ua.user_id = p_user_id
                  and (i.geo_blocked or i.geo_state in ('GJ', 'MH'))))
$$;
revoke execute on function public.geo_blocked_user(uuid) from public, anon, authenticated;

-- The "never ads" check every ads rule asks first. Stored records only (see
-- the note at the top about the request IP).
create or replace function public.geo_blocked()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.geo_blocked_user(auth.uid())
$$;

-- ---------------------------------------------------------------------------
-- Owner approval by e-mail.
-- ---------------------------------------------------------------------------
create table public.ads_approved_emails (
  email      text primary key check (email = lower(email) and position('@' in email) > 1),
  note       text,
  created_at timestamptz not null default now()
);
alter table public.ads_approved_emails enable row level security;
revoke all on public.ads_approved_emails from public, anon, authenticated;

create or replace function public.ads_approved(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.users u
      join public.ads_approved_emails a on a.email = lower(u.email)
     where u.id = p_user_id)
$$;
revoke execute on function public.ads_approved(uuid) from public, anon, authenticated;

-- Same as before (verified Meta ad install or Google-attributed install),
-- plus owner approval; the GJ / MH block comes first.
create or replace function public.ads_verified()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  k text := coalesce(auth.uid()::text, '');
  c text := current_setting('app.ads_verified', true);
  r boolean;
begin
  if c is not null and c <> '' and split_part(c, '|', 1) = k then
    return split_part(c, '|', 2) = 't';
  end if;
  r := not public.geo_blocked() and (
    exists (
      select 1 from public.user_attribution ua
        join public.installs i on i.install_id = ua.first_touch_install_id
       where ua.user_id = auth.uid()
         and ((ua.first_touch_source = public.ad_source()
               and public.is_meta_ad_referrer(i.referrer_status, i.raw_referrer))
              or i.google_status = 'attributed'))
    or public.ads_approved(auth.uid()));
  perform set_config('app.ads_verified', k || '|' || case when r then 't' else 'f' end, true);
  return r;
end $$;

-- Owner only: approve or remove an e-mail.
create or replace function public.admin_set_ads_approved(p_email text, p_on boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
begin
  if not public.is_owner() then
    raise exception 'only the owner can approve ads access' using errcode = '42501';
  end if;
  if position('@' in v_email) < 2 then
    raise exception 'enter an e-mail address';
  end if;
  if p_on then
    insert into public.ads_approved_emails (email) values (v_email) on conflict (email) do nothing;
  else
    delete from public.ads_approved_emails where email = v_email;
  end if;
  insert into public.audit_logs (actor_id, action, target, meta)
  values (auth.uid(), case when p_on then 'ads_approve' else 'ads_unapprove' end, v_email, '{}'::jsonb);
end $$;
revoke execute on function public.admin_set_ads_approved(text, boolean) from public, anon;
grant execute on function public.admin_set_ads_approved(text, boolean) to authenticated;

-- Owner only: the approved e-mails, with the account they belong to (if any)
-- and whether that account is blocked (GJ / MH, stored records).
create or replace function public.admin_ads_approved()
returns table (email text, note text, created_at timestamptz, user_id uuid, blocked boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_owner() then
    raise exception 'only the owner can list ads approvals' using errcode = '42501';
  end if;
  return query
  select a.email, a.note, a.created_at, u.id,
         coalesce(public.geo_blocked_user(u.id), false)
    from public.ads_approved_emails a
    left join auth.users u on lower(u.email) = a.email
   order by a.created_at desc;
end $$;
revoke execute on function public.admin_ads_approved() from public, anon;
grant execute on function public.admin_ads_approved() to authenticated;
