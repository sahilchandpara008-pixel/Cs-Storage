-- New notification audience "never_bought": phones that allow notifications
-- and whose user has never had an approved payment (guests included).
-- Admins are left out. Used for "buy a plan" campaigns sent by the owner.

alter table public.push_messages drop constraint if exists push_messages_audience_check;
alter table public.push_messages add constraint push_messages_audience_check
  check (audience in ('all', 'members', 'channels', 'premium', 'not_premium', 'ads', 'organic',
                      'guests', 'logged_in', 'test', 'never_bought'));

create or replace function public.push_audience(p_audience text, p_channel_ids uuid[], p_owner uuid)
returns table (install_id uuid, token text)
language sql stable security definer set search_path = ''
as $$
  select t.install_id, t.token
    from public.push_tokens t
    join public.installs i on i.install_id = t.install_id
    left join public.profiles p on p.id = t.user_id
   where (p_audience = 'test' and t.user_id = p_owner)
      or (p_audience <> 'test' and i.notif_status = 'allowed' and case p_audience
            when 'all' then true
            when 'members' then exists (select 1 from public.channel_members cm where cm.user_id = t.user_id)
            when 'channels' then exists (select 1 from public.channel_members cm
                                          where cm.user_id = t.user_id and cm.channel_id = any (p_channel_ids))
            when 'premium' then exists (select 1 from public.subscriptions s
                                         where s.user_id = t.user_id and now() between s.starts_at and s.ends_at)
            when 'not_premium' then not exists (select 1 from public.subscriptions s
                                                 where s.user_id = t.user_id and now() between s.starts_at and s.ends_at)
            when 'ads' then i.source = public.ad_source()
            when 'organic' then i.source is distinct from public.ad_source()
            when 'guests' then coalesce(p.is_guest, true)
            when 'logged_in' then p.is_guest = false
            when 'never_bought' then
              (t.user_id is null
               or (not exists (select 1 from public.payment_orders o
                                where o.user_id = t.user_id and o.status = 'approved')
                   and not exists (select 1 from public.subscriptions s where s.user_id = t.user_id)
                   and not public.is_admin_user(t.user_id)))
            else false
          end)
$$;
revoke execute on function public.push_audience(text, uuid[], uuid) from public, anon, authenticated;
