-- 0015: live updates for every table the owner app and the clinic app read.
--
-- 0014 and earlier already publish: pets, visits, care_items, dose_logs, health_entries, weights, scribe_sessions,
-- test_orders, notifications. This adds the rest:
--   documents          clinic uploads (test reports, files) appear in the owner app at once
--   pet_clinic_access  a pet shared with / removed from a clinic updates the clinic's patient list
--   pet_members        a claimed or newly shared pet shows up on the owner's other devices
--   share_links        links made on one device show on the owner's other devices
--
-- Row Level Security is unchanged and still decides who receives what: Realtime checks each change against the
-- SELECT policies of the subscribing user. (Postgres DELETE events carry only the row id; the apps treat every
-- event as "something changed, refetch", so no row data leaks through them.)
-- Safe to run more than once.

do $$
declare
  t text;
begin
  foreach t in array array['documents', 'pet_clinic_access', 'pet_members', 'share_links'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
