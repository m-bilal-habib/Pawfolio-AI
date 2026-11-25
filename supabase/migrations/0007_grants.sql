-- This project does not auto-grant table access to the API roles, so signed-in users got
-- "permission denied" before RLS even ran. Grant privileges; Row Level Security still decides which rows.

grant usage on schema public to anon, authenticated;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;

-- The audit log is service-role only.
revoke all on public.audit_log from authenticated;

-- Same for tables and functions created by future migrations.
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;
alter default privileges in schema public grant execute on functions to authenticated;
