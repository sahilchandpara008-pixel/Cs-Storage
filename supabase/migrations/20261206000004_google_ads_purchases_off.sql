-- Google Ads: only first_open for now. Purchase events stay off until the
-- owner turns them on (google_ads_settings.send_purchases = true).
alter table public.google_ads_settings add column if not exists send_purchases boolean not null default false;

create or replace function public.google_ads_payment_trigger()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_install uuid;
begin
  begin
    if new.status = 'approved' and old.status is distinct from 'approved'
       and public.google_ads_on()
       and coalesce((select send_purchases from public.google_ads_settings where id = 1), false)
       and not public.is_admin_user(new.user_id) then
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
