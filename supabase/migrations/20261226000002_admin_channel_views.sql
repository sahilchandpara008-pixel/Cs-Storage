-- Admin channel page: view numbers for the whole channel and its top posts
-- (read only). Same meaning as admin_post_views:
--   full views = posts.view_count, previews = 'preview_view' plays,
--   viewers = different phones (counted once across the channel),
--   last 7 days = full + preview plays in the last 7 days.
create or replace function public.admin_channel_views(p_channel_id uuid, p_top int default 10)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_ids uuid[];
  r jsonb;
begin
  if not public.is_admin() then raise exception 'only admins can see view numbers'; end if;
  if not exists (select 1 from public.channels where id = p_channel_id)
     or not public.can_manage_channel(p_channel_id) then
    raise exception 'channel not found';
  end if;
  select coalesce(array_agg(id), '{}') into v_ids from public.posts where channel_id = p_channel_id;

  with ev as (
    select e.content_id, e.event, e.install_id, e.created_at
      from public.analytics_events e
     where e.content_id = any (v_ids) and e.event in ('content_view', 'preview_view')
  ), per as (
    select ev.content_id,
           count(*) filter (where ev.event = 'preview_view') as previews,
           count(distinct ev.install_id) as viewers,
           count(*) filter (where ev.created_at > now() - interval '7 days') as last7
      from ev group by ev.content_id
  ), rows as (
    select p.id, p.title, p.status, p.view_count,
           coalesce(per.previews, 0) as previews, coalesce(per.viewers, 0) as viewers, coalesce(per.last7, 0) as last7
      from public.posts p left join per on per.content_id = p.id
     where p.channel_id = p_channel_id
  )
  select jsonb_build_object(
    'posts', (select count(*) from rows),
    'full_views', (select coalesce(sum(view_count), 0) from rows),
    'previews', (select count(*) from ev where ev.event = 'preview_view'),
    'viewers', (select count(distinct ev.install_id) from ev),
    'last7', (select count(*) from ev where ev.created_at > now() - interval '7 days'),
    'top', (select coalesce(jsonb_agg(jsonb_build_object(
                     'id', t.id, 'title', t.title, 'status', t.status, 'full_views', t.view_count,
                     'previews', t.previews, 'viewers', t.viewers, 'last7', t.last7)), '[]'::jsonb)
              from (select * from rows order by view_count + previews desc, title
                     limit least(greatest(coalesce(p_top, 10), 1), 50)) t))
    into r;
  return r;
end $$;
revoke execute on function public.admin_channel_views(uuid, int) from public, anon;
grant execute on function public.admin_channel_views(uuid, int) to authenticated;
