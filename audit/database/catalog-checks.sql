-- Read-only catalog checks run on a throwaway Postgres after all migrations are
-- applied (see scripts/run-db-local.sh). Prints one JSON document.
with
pub_tables as (
  select c.oid, c.relname, c.relrowsecurity as rls, c.relforcerowsecurity as force_rls
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p')
),
pol as (select * from pg_policies where schemaname = 'public'),
fk_unindexed as (
  select c.conrelid::regclass::text as tbl, c.conname,
         (select string_agg(a.attname, ', ') from pg_attribute a
           where a.attrelid = c.conrelid and a.attnum = any (c.conkey)) as cols
  from pg_constraint c join pg_namespace n on n.oid = (select relnamespace from pg_class where oid = c.conrelid)
  where c.contype = 'f' and n.nspname = 'public'
    and not exists (
      select 1 from pg_index i
      where i.indrelid = c.conrelid
        and (i.indkey::int2[])[0:cardinality(c.conkey) - 1] @> c.conkey
        and (i.indkey::int2[])[0:cardinality(c.conkey) - 1] <@ c.conkey)
),
secdef as (
  select p.oid, p.proname, pg_get_function_identity_arguments(p.oid) as args,
         coalesce(array_to_string(p.proconfig, ','), '') as config,
         has_function_privilege('anon', p.oid, 'EXECUTE') as anon_exec,
         has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_exec
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef
)
select json_build_object(
  'tables', (select count(*) from pub_tables),
  'tables_without_rls', coalesce((select json_agg(json_build_object(
      'table', relname,
      'anon_select', has_table_privilege('anon', oid, 'SELECT'),
      'auth_select', has_table_privilege('authenticated', oid, 'SELECT'),
      'anon_write', has_table_privilege('anon', oid, 'INSERT') or has_table_privilege('anon', oid, 'UPDATE') or has_table_privilege('anon', oid, 'DELETE')))
    from pub_tables where not rls), '[]'),
  'rls_without_policies', coalesce((select json_agg(relname order by relname)
    from pub_tables t where rls and not exists (select 1 from pol where pol.tablename = t.relname)), '[]'),
  'permissive_true_policies', coalesce((select json_agg(json_build_object(
      'table', tablename, 'policy', policyname, 'cmd', cmd, 'roles', roles, 'using', qual, 'with_check', with_check))
    from pol where permissive = 'PERMISSIVE'
      and (coalesce(qual, 'true') = 'true' and (cmd in ('SELECT', 'DELETE', 'UPDATE', 'ALL'))
           or coalesce(with_check, qual, 'true') = 'true' and cmd in ('INSERT', 'UPDATE', 'ALL'))
      and (roles && array['public', 'anon', 'authenticated']::name[])), '[]'),
  'secdef_without_search_path', coalesce((select json_agg(proname || '(' || args || ')' order by proname)
    from secdef where config not like '%search_path=%'), '[]'),
  'secdef_anon_executable', coalesce((select json_agg(proname || '(' || args || ')' order by proname)
    from secdef where anon_exec), '[]'),
  'secdef_count', (select count(*) from secdef),
  'views_without_security_invoker', coalesce((select json_agg(c.relname order by c.relname)
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('v', 'm')
      and not coalesce(c.reloptions::text[] @> array['security_invoker=true'], false)
      and (has_table_privilege('anon', c.oid, 'SELECT') or has_table_privilege('authenticated', c.oid, 'SELECT'))), '[]'),
  'unindexed_foreign_keys', coalesce((select json_agg(json_build_object('table', tbl, 'constraint', conname, 'columns', cols)) from fk_unindexed), '[]'),
  'tables_without_primary_key', coalesce((select json_agg(relname order by relname) from pub_tables t
    where not exists (select 1 from pg_constraint c where c.conrelid = t.oid and c.contype = 'p')), '[]'),
  'public_storage_buckets', coalesce((select json_agg(id) from storage.buckets where public), '[]')
);
