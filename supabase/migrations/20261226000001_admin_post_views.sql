-- Admin: view numbers per post (read only; nothing in the app changes).
--   full views = posts.view_count (full video played, as before)
--   previews   = trailer / preview plays (analytics_events 'preview_view')
--   viewers    = different phones that played the full video or a preview
--   last 7 days = full + preview plays in the last 7 days
-- Admins see only the posts of channels they may manage (owner: all).

-- Lets the counts be read straight from the index (no table reads): the
-- posts list went from ~0.9 s to ~0.05 s on live data. (Created live with
-- CREATE INDEX CONCURRENTLY; this line is for fresh databases.)
create index if not exists analytics_events_content_views
  on public.analytics_events (content_id) include (event, install_id, created_at)
  where content_id is not null and event in ('content_view', 'preview_view');

create or replace function public.admin_post_view_stats(p_ids uuid[])
returns table (post_id uuid, previews bigint, viewers bigint, last7 bigint)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'only admins can see view numbers'; end if;
  return query
  with allowed as (   -- permission checked once per post, not per view
    select array_agg(p.id) as ids from public.posts p
     where p.id = any (p_ids[1:500]) and public.can_manage_channel(p.channel_id)
  )
  select e.content_id,
         count(*) filter (where e.event = 'preview_view'),
         count(distinct e.install_id),
         count(*) filter (where e.created_at > now() - interval '7 days')
    from public.analytics_events e
   where e.content_id = any ((select a.ids from allowed a)::uuid[])
     and e.event in ('content_view', 'preview_view')
   group by e.content_id;
end $$;
revoke execute on function public.admin_post_view_stats(uuid[]) from public, anon;
grant execute on function public.admin_post_view_stats(uuid[]) to authenticated;

-- One post: totals, ads / organic viewers and views per day (India time) for
-- the last 30 days, both kinds.
create or replace function public.admin_post_views(p_post_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_post public.posts;
  r jsonb;
begin
  if not public.is_admin() then raise exception 'only admins can see view numbers'; end if;
  select * into v_post from public.posts where id = p_post_id;
  if not found or not public.can_manage_channel(v_post.channel_id) then
    raise exception 'post not found';
  end if;
  with ev as (
    select e.event, e.install_id, e.created_at
      from public.analytics_events e
     where e.content_id = p_post_id and e.event in ('content_view', 'preview_view')
  ), viewers as (
    select distinct ev.install_id from ev where ev.install_id is not null
  ), days as (
    select d::date as dt
      from generate_series((now() at time zone 'Asia/Kolkata')::date - 29,
                           (now() at time zone 'Asia/Kolkata')::date, interval '1 day') d
  )
  select jsonb_build_object(
    'full_views', v_post.view_count,
    'previews', (select count(*) from ev where ev.event = 'preview_view'),
    'viewers', (select count(*) from viewers),
    'ads_viewers', (select count(*) from viewers v join public.installs i on i.install_id = v.install_id
                     where i.source = public.ad_source()),
    'last7', (select count(*) from ev where ev.created_at > now() - interval '7 days'),
    'daily', (select jsonb_agg(jsonb_build_object('day', d.dt, 'full', coalesce(c.f, 0), 'previews', coalesce(c.pv, 0))
                               order by d.dt)
                from days d
                left join (select (ev.created_at at time zone 'Asia/Kolkata')::date as dt,
                                  count(*) filter (where ev.event = 'content_view') as f,
                                  count(*) filter (where ev.event = 'preview_view') as pv
                             from ev
                            where ev.created_at > now() - interval '31 days'
                            group by 1) c on c.dt = d.dt))
    into r;
  return r;
end $$;
revoke execute on function public.admin_post_views(uuid) from public, anon;
grant execute on function public.admin_post_views(uuid) to authenticated;
