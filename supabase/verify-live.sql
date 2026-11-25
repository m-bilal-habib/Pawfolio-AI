-- Paste into the Supabase SQL editor (read-only). Confirms what is actually live.

-- 1) Tables and whether RLS is on (expect rls = true everywhere)
select c.relname as table_name, c.relrowsecurity as rls
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r' order by 1;

-- 2) Functions / RPCs
select p.proname as function_name
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' order by 1;

-- 3) Policies per table
select tablename, count(*) as policies from pg_policies where schemaname in ('public', 'storage') group by 1 order by 1;

-- 4) Storage buckets
select id, public from storage.buckets;

-- 5) Realtime publication
select tablename from pg_publication_tables where pubname = 'supabase_realtime';

-- 6) Migrations the CLI recorded
select version from supabase_migrations.schema_migrations order by 1;
