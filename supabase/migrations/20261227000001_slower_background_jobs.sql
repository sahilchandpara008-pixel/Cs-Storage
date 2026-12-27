-- Disk IO budget warning (Supabase, 27 Dec 2026): each pg_cron run is a fresh
-- database connection that costs ~1-2 s on the Micro instance. Two jobs ran
-- every minute:
--   push-tick      -> every 2 minutes (scheduled/manual messages go out up to
--                     1 minute later; automatic messages are checked every
--                     4 minutes instead of 5, and still straight away after a
--                     payment is approved or fails)
--   meta-dispatch  -> every 10 minutes (Meta accepts events up to 7 days late;
--                     ~11 events per 10 minutes vs 50 per run)

create or replace function public.push_tick()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  m public.push_messages;
  v_n int;
  v_url text;
  v_quiet boolean := public.push_is_quiet();
begin
  -- Only one run at a time; the next run picks up the rest.
  if not pg_try_advisory_xact_lock(hashtext('public.push_tick')) then return; end if;

  -- Automatic messages: every 4 minutes (they are hours or days apart; this
  -- job runs at even minutes), and on the next run after a payment is approved
  -- or fails, so those two messages arrive within 2 minutes. Each run starts a
  -- fresh database connection that has to plan every check again.
  if extract(minute from now())::int % 4 = 0
     or exists (select 1 from public.payment_orders o
                 where o.updated_at > now() - interval '3 minutes'
                   and o.status in ('approved', 'failed')) then
    begin
      perform public.push_auto_tick();
    exception when others then
      raise warning 'push auto: %', sqlerrm;
    end;
  end if;
  begin
    perform public.push_nonbuyer_tick();
  exception when others then
    raise warning 'push nonbuyer: %', sqlerrm;
  end;

  if not v_quiet then
    update public.push_messages pm
       set status = 'cancelled'
     where pm.status = 'scheduled' and pm.kind <> 'manual'
       and pm.kind in ('payment_reminder', 'payment_reminder_2', 'payment_failed', 'plan_ending',
                       'plan_ended', 'plan_ended_2', 'nonbuyer')
       and pm.scheduled_at < now() - interval '2 minutes'
       and exists (select 1 from public.payment_orders o
                    where o.status = 'approved' and o.verified_at > pm.created_at
                      and o.user_id = coalesce(pm.target_user,
                                               (select t.user_id from public.push_tokens t
                                                 where t.install_id = pm.target_install)));
    update public.push_messages pm
       set status = 'cancelled'
     where pm.status = 'scheduled' and pm.kind <> 'manual'
       and (pm.target_user is not null or pm.target_install is not null)
       and pm.scheduled_at < now() - interval '2 minutes'
       and exists (select 1 from public.push_messages n
                    where n.status = 'scheduled' and n.kind <> 'manual' and n.id <> pm.id
                      and n.created_at > pm.created_at
                      and ((pm.target_user is not null and n.target_user = pm.target_user)
                           or (pm.target_install is not null and n.target_install = pm.target_install)));
  end if;

  for m in select * from public.push_messages
            where status = 'scheduled' and scheduled_at <= now()
              and (kind = 'manual' or not v_quiet)
            order by scheduled_at
            limit 500
            for update skip locked
  loop
    insert into public.push_deliveries (message_id, install_id, token)
    select m.id, a.install_id, a.token from public.push_targets(m) a
    on conflict do nothing;
    get diagnostics v_n = row_count;
    update public.push_messages
       set status = case when v_n = 0 then 'sent' else 'sending' end,
           recipients = v_n,
           sent_at = case when v_n = 0 then now() end
     where id = m.id;
  end loop;

  update public.push_deliveries
     set status = case when attempts < 3 then 'queued' else 'failed' end,
         error = case when attempts < 3 then error else 'no answer from the sender' end
   where status = 'sending' and claimed_at < now() - interval '5 minutes';
  update public.push_messages pm
     set status = 'sent', sent_at = now()
   where pm.status = 'sending'
     and not exists (select 1 from public.push_deliveries d
                      where d.message_id = pm.id and d.status in ('queued', 'sending'));

  if not exists (select 1 from public.push_deliveries where status = 'queued') then return; end if;
  select function_url into v_url from public.push_settings where id = 1;
  if v_url is null or to_regclass('net.http_request_queue') is null then return; end if;
  execute 'select net.http_post(url := $1, body := ''{}''::jsonb, headers := ''{"Content-Type": "application/json"}''::jsonb)'
    using v_url;
end $$;
revoke execute on function public.push_tick() from public, anon, authenticated;

do $$
begin
  perform cron.schedule('push-tick', '*/2 * * * *', 'select public.push_tick()');
  perform cron.schedule('meta-dispatch', '*/10 * * * *', 'select public.meta_dispatch()');
exception when others then
  raise notice 'background jobs not rescheduled: %', sqlerrm;
end $$;
