-- Run once in the Supabase SQL editor to create your clinic and make yourself its vet.
-- 1) Sign in once through the app so your auth user exists.
-- 2) Replace the email below, then run this script.
-- 3) Copy the printed clinic id into VITE_DEFAULT_CLINIC_ID.

with c as (
  insert into public.clinics (name, phone, whatsapp)
  values ('My Clinic', '', '')
  returning id
), m as (
  insert into public.clinic_members (clinic_id, user_id, role, is_admin)
  select c.id, u.id, 'vet', true
  from c, auth.users u
  where u.email = 'you@example.com'
  returning clinic_id
)
select clinic_id as clinic_id_for_env from m;
