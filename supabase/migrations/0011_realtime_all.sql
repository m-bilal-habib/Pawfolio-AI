-- Live sync between the vet dashboard and the owner app for everything that changes during care,
-- not just visits. Row Level Security still decides which changes each person is told about.

do $$
declare t text;
begin
  foreach t in array array['health_entries', 'care_items', 'dose_logs', 'weights', 'pets', 'test_orders'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
