-- Admin Posts page: view totals for exactly the posts in the list (all posts,
-- or the current filter). Viewers are different phones across those posts.
create or replace function public.admin_posts_view_totals(p_ids uuid[])
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_ids uuid[];
  r jsonb;
begin
  if not public.is_admin() then raise exception 'only admins can see view numbers'; end if;
  select coalesce(array_agg(p.id), '{}') into v_ids
    from public.posts p
   where p.id = any (p_ids[1:500]) and public.can_manage_channel(p.channel_id);
  select jsonb_build_object(
    'posts', cardinality(v_ids),
    'full_views', (select coalesce(sum(p.view_count), 0) from public.posts p where p.id = any (v_ids)),
    'previews', count(*) filter (where e.event = 'preview_view'),
    'viewers', count(distinct e.install_id),
    'last7', count(*) filter (where e.created_at > now() - interval '7 days'))
    into r
    from public.analytics_events e
   where e.content_id = any (v_ids) and e.event in ('content_view', 'preview_view');
  return r;
end $$;
revoke execute on function public.admin_posts_view_totals(uuid[]) from public, anon;
grant execute on function public.admin_posts_view_totals(uuid[]) to authenticated;
