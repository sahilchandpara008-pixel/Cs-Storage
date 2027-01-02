-- Gujarat / Maharashtra block (sticky, linked installs) and owner approval of
-- a user for ads content. Runs after rls_test.sql (uses its t.* helpers and
-- the geo ranges it inserts: 192.0.2.0/25 = GJ, 2001:db8::/112 = MH).
\set ON_ERROR_STOP on
\set QUIET on
set client_min_messages = notice;

-- Passes when the statement fails with this SQLSTATE.
create function t.fails_with(sql text, code text, msg text) returns void language plpgsql as $$
begin
  begin
    execute sql;
  exception when others then
    if sqlstate = code then
      raise notice 'ok - % (%)', msg, sqlstate;
      return;
    end if;
    raise exception 'FAIL: % (got % %, want %)', msg, sqlstate, sqlerrm, code;
  end;
  raise exception 'FAIL: expected error %: %', code, msg;
end $$;
grant execute on function t.fails_with(text, text, text) to authenticated;

-- Paid mode (rls_test.sql ends in free mode, where ads users get premium free).
update public.app_mode set free_mode = false;

insert into t.ids values
  ('mh_later',   '00000000-0000-0000-0000-0000000000a1'),
  ('gj_later',   '00000000-0000-0000-0000-0000000000a2'),
  ('mh_linked',  '00000000-0000-0000-0000-0000000000a3'),
  ('approve_me', '00000000-0000-0000-0000-0000000000a4'),
  ('plain_user', '00000000-0000-0000-0000-0000000000a5');
insert into auth.users (id, email, is_anonymous) values
  (t.id('mh_later'),   'mh@example.com', false),
  (t.id('gj_later'),   'gjlater@example.com', false),
  (t.id('mh_linked'),  null, true),
  (t.id('approve_me'), 'approve@example.com', false),
  (t.id('plain_user'), 'plain@example.com', false);
select t.ok(not exists (select 1 from public.ads_approved_emails), 'nobody is approved by default');

set role authenticated;

-- Verified Meta ad installs from another state: ads content.
select set_config('request.headers', '{"cf-connecting-ip": "198.51.100.40"}', false);
select t.act_as('mh_later');
select public.record_install('30000000-0000-0000-0000-0000000000a1', 'ok', 'utm_source=apps.facebook.com&utm_campaign=fb4a&utm_content=%7B%22app%22%3A1790101855436439%2C%22t%22%3A1795090000%2C%22source%22%3A%7B%22data%22%3A%22ab%22%2C%22nonce%22%3A%22cd%22%7D%7D');
select t.ok(public.has_ads_access(), 'ads install outside GJ/MH: ads access');
select t.act_as('gj_later');
select public.record_install('30000000-0000-0000-0000-0000000000a2', 'ok', 'utm_source=apps.facebook.com&utm_campaign=fb4a&utm_content=%7B%22app%22%3A1790101855436439%2C%22t%22%3A1795090000%2C%22source%22%3A%7B%22data%22%3A%22ab%22%2C%22nonce%22%3A%22cd%22%7D%7D');
select t.ok(public.has_ads_access(), 'second ads install outside GJ/MH: ads access');
select t.act_as('mh_linked');
select public.record_install('30000000-0000-0000-0000-0000000000a3', 'apk', 'utm_source=meta&utm_medium=paid_social&utm_campaign=apk_download');
select t.ok(public.has_ads_access(), 'ads APK install outside GJ/MH: ads access');

-- A video link made by an edge function from Mumbai (MH IP) does not block.
select set_config('request.headers', '{"cf-connecting-ip": "2001:db8::77"}', false);
select t.act_as('mh_later');
select t.ok(public.has_ads_access() and public.can_see('ads'),
            'a request from an MH IP alone (edge function) does not block');

-- Opening the app in Maharashtra blocks, and it sticks.
select public.log_event('30000000-0000-0000-0000-0000000000a1', 'app_open');
select t.ok(not public.has_ads_access() and not public.can_see('ads') and public.can_see('organic'),
            'MH: opening the app on a Maharashtra network blocks ads content');
select set_config('request.headers', '{"cf-connecting-ip": "198.51.100.40"}', false);
select t.ok(not public.has_ads_access(), 'MH block stays after changing network');
select t.ok(public.my_status()->>'source' = 'organic', 'app sees the MH user as organic');
select t.ok(public.user_source() = 'ads', 'attribution unchanged (reports and Meta stay correct)');

-- Gujarat still blocked (login event this time).
select set_config('request.headers', '{"cf-connecting-ip": "192.0.2.50"}', false);
select t.act_as('gj_later');
select public.log_event('30000000-0000-0000-0000-0000000000a2', 'login');
select set_config('request.headers', '', false);
select t.ok(not public.has_ads_access() and public.can_see('organic'), 'GJ: still blocked, and it sticks');

-- A second install on the account from Maharashtra blocks the user.
select set_config('request.headers', '{"cf-connecting-ip": "2001:db8::88"}', false);
select t.act_as('mh_linked');
select public.record_install('30000000-0000-0000-0000-0000000000b3', 'not_available');
select set_config('request.headers', '', false);
select t.ok(not public.has_ads_access(), 'linked install from MH blocks the user');

-- Buying a plan does not unlock ads content for a blocked user.
reset role;
insert into public.subscriptions (user_id, plan_id, source, starts_at, ends_at)
select t.id('mh_later'), id, 'admin_grant', now(), now() + interval '30 days' from public.plans where code = 'gold';
set role authenticated;
select t.act_as('mh_later');
select t.ok(public.is_premium_user() and not public.has_ads_access() and not public.can_see('ads'),
            'blocked user with an active plan: premium, but still no ads content');

-- ---------------------------------------------------------------------------
-- Owner approval.
-- ---------------------------------------------------------------------------
select t.act_as('approve_me');
select public.record_install('30000000-0000-0000-0000-0000000000a4', 'not_available');
select t.ok(not public.has_ads_access(), 'organic user: no ads access before approval');

select t.act_as('plain_user');
select t.fails_with($$select public.admin_set_ads_approved('plain@example.com', true)$$, '42501',
                    'a normal user cannot approve');
select t.fails_with($$select * from public.admin_ads_approved()$$, '42501', 'a normal user cannot list approvals');
select t.act_as('content_admin');
select t.fails_with($$select public.admin_set_ads_approved('plain@example.com', true)$$, '42501',
                    'a content admin cannot approve');
select t.fails($$select count(*) from public.ads_approved_emails$$, 'app users cannot read the approved list');

select t.act_as('owner');
select public.admin_set_ads_approved('  Approve@Example.com ', true);
select public.admin_set_ads_approved('gj@example.com', true);
select public.admin_set_ads_approved('mh@example.com', true);
select t.ok((select count(*) from public.admin_ads_approved()) = 3, 'owner lists the approved e-mails');
select t.ok((select user_id = t.id('approve_me') and not blocked from public.admin_ads_approved()
              where email = 'approve@example.com'), 'e-mail stored lowercase, linked to the account, not blocked');
select t.ok((select bool_and(blocked) from public.admin_ads_approved() where email in ('gj@example.com', 'mh@example.com')),
            'list shows approved GJ/MH users as blocked');
select t.fails($$select public.admin_set_ads_approved('not-an-email', true)$$, 'e-mail is checked');

select t.act_as('approve_me');
select t.ok(public.has_ads_access() and public.can_see('ads'), 'approved organic user gets ads content');
select t.ok(public.my_status()->>'source' = 'ads', 'app switches the approved user to the ads feed');
select t.ok(not public.is_premium_user() and not (public.my_status()->>'is_premium')::boolean,
            'approval gives no premium without a plan');
select t.ok(public.user_source() = 'organic',
            'approval does not change attribution (Meta / Google Ads use the real source)');

select t.act_as('gj_user');
select t.ok(not public.has_ads_access() and not public.can_see('ads'), 'approved Gujarat user stays blocked');
select t.act_as('mh_later');
select t.ok(not public.has_ads_access() and not public.can_see('ads'), 'approved Maharashtra user stays blocked');

select t.act_as('owner');
select public.admin_set_ads_approved('approve@example.com', false);
select t.ok(not exists (select 1 from public.admin_ads_approved() where email = 'approve@example.com'),
            'owner removes an approval');
select t.act_as('approve_me');
select t.ok(not public.has_ads_access(), 'removed approval: back to organic');
reset role;
select t.ok((select count(*) from public.audit_logs where action in ('ads_approve', 'ads_unapprove')) = 4,
            'approvals are written to the audit log');

\echo 'Ads geo / approval tests passed.'
