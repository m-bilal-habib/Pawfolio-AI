-- 0025: clinic profile for reports, onboarding and settings.
--
-- Adds the clinic's address, city, email, opening hours, website and registration number. Only new nullable
-- columns: nothing is deleted or rewritten, and the rollback is at the bottom. clinics still has no UPDATE policy for
-- app users, so writes go through two checked functions:
--   create_clinic(...)          the signed-in person starts a clinic with a complete profile and becomes its admin vet;
--   update_clinic_profile(...)  a clinic admin edits the profile (Clinic settings, "Complete your clinic profile").
-- profile_missing is computed by the database from the same rules, so the app and the server always agree on what a
-- complete profile is (required: name, address, city, phone, email).
-- clinics stays readable by every signed-in user (owners choose where to book), like name and phone already were.
-- Safe to run more than once.

alter table public.clinics
  add column if not exists address_line text,
  add column if not exists city text,
  add column if not exists email text,
  add column if not exists hours text,
  add column if not exists website text,
  add column if not exists registration_no text;

-- Defence in depth: the functions below check the same limits with friendly messages.
alter table public.clinics drop constraint if exists clinics_profile_lengths;
alter table public.clinics add constraint clinics_profile_lengths check (
  char_length(coalesce(address_line, '')) <= 200
  and char_length(coalesce(city, '')) <= 80
  and char_length(coalesce(email, '')) <= 120
  and char_length(coalesce(hours, '')) <= 120
  and char_length(coalesce(website, '')) <= 200
  and char_length(coalesce(registration_no, '')) <= 60
);

create or replace function public.email_is_valid(p text) returns boolean
language sql immutable as $$
  select p ~* '^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$' and char_length(p) <= 120
$$;

-- Which required fields are still empty or invalid, in form order. Empty array = complete.
alter table public.clinics drop column if exists profile_missing;
alter table public.clinics add column profile_missing text[] generated always as (
  array_remove(array[
    case when char_length(btrim(coalesce(name, ''))) < 2 then 'name' end,
    case when char_length(btrim(coalesce(address_line, ''))) < 5 then 'address' end,
    case when char_length(btrim(coalesce(city, ''))) < 2 then 'city' end,
    case when phone is null or not public.phone_is_valid(phone) then 'phone' end,
    case when email is null or not public.email_is_valid(email) then 'email' end
  ], null)
) stored;
comment on column public.clinics.profile_missing is
  'Required clinic profile fields that are empty or invalid (name, address, city, phone, email). Empty = complete.';

-- One space between words, trimmed, empty -> null.
create or replace function public.clean_text(p text) returns text
language sql immutable as $$
  select nullif(btrim(regexp_replace(coalesce(p, ''), '\s+', ' ', 'g')), '')
$$;

-- "greenpaws.pk" -> "https://greenpaws.pk"; empty -> null.
create or replace function public.normalize_website(p text) returns text
language sql immutable as $$
  select case
    when public.clean_text(p) is null then null
    when public.clean_text(p) ~* '^https?://' then public.clean_text(p)
    else 'https://' || public.clean_text(p)
  end
$$;

-- Raises a readable message for the first invalid field. Values are already cleaned.
create or replace function public.check_clinic_profile(
  p_name text, p_address text, p_city text, p_phone text, p_email text,
  p_whatsapp text, p_hours text, p_website text, p_registration text
) returns void
language plpgsql immutable as $$
begin
  if char_length(coalesce(p_name, '')) not between 2 and 120 then
    raise exception 'Enter the clinic name (2 to 120 characters).' using errcode = '22023';
  end if;
  if char_length(coalesce(p_address, '')) not between 5 and 200 then
    raise exception 'Enter the clinic address (street and area, 5 to 200 characters).' using errcode = '22023';
  end if;
  if char_length(coalesce(p_city, '')) not between 2 and 80 then
    raise exception 'Enter the city (2 to 80 characters).' using errcode = '22023';
  end if;
  if p_phone is null or not phone_is_valid(p_phone) then
    raise exception 'Enter the clinic phone number (7 to 15 digits).' using errcode = '22023';
  end if;
  if p_email is null or not email_is_valid(p_email) then
    raise exception 'Enter a valid clinic email address.' using errcode = '22023';
  end if;
  if p_whatsapp is not null and not phone_is_valid(p_whatsapp) then
    raise exception 'Enter a WhatsApp number with 7 to 15 digits, or leave it empty.' using errcode = '22023';
  end if;
  if char_length(coalesce(p_hours, '')) > 120 then
    raise exception 'Keep the opening hours under 120 characters.' using errcode = '22023';
  end if;
  if p_website is not null and (char_length(p_website) > 200 or p_website !~* '^https?://[a-z0-9\-]+(\.[a-z0-9\-]+)+(:[0-9]+)?(/\S*)?$') then
    raise exception 'Enter a website like greenpaws.pk, or leave it empty.' using errcode = '22023';
  end if;
  if char_length(coalesce(p_registration, '')) > 60 then
    raise exception 'Keep the registration number under 60 characters.' using errcode = '22023';
  end if;
end $$;
revoke all on function public.check_clinic_profile(text, text, text, text, text, text, text, text, text) from public, anon;

-- ------------------------------------------------------------------ create_clinic, now with the full profile
-- The old 4-argument version is replaced (one function, so named calls never become ambiguous). The extra arguments
-- have defaults, so an old app still reaches it and gets a clear message for the missing address.
drop function if exists public.create_clinic(text, text, text, text);
create or replace function public.create_clinic(
  p_name text,
  p_phone text default null,
  p_whatsapp text default null,
  p_timezone text default null,
  p_address text default null,
  p_city text default null,
  p_email text default null,
  p_hours text default null,
  p_website text default null,
  p_registration text default null,
  p_doctor text default null
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_name text := clean_text(p_name);
  v_phone text := clean_text(p_phone);
  v_wa text := clean_text(p_whatsapp);
  v_address text := clean_text(p_address);
  v_city text := clean_text(p_city);
  v_email text := lower(clean_text(p_email));
  v_hours text := clean_text(p_hours);
  v_site text := normalize_website(p_website);
  v_reg text := clean_text(p_registration);
  v_tz text := clean_text(p_timezone);
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  perform check_clinic_profile(v_name, v_address, v_city, v_phone, v_email, v_wa, v_hours, v_site, v_reg);
  if v_tz is not null and not exists (select 1 from pg_timezone_names where name = v_tz) then
    raise exception 'Unknown time zone: %', v_tz using errcode = '22023';
  end if;
  if (select count(*) from clinic_members where user_id = v_uid and is_admin) >= 5 then
    raise exception 'This account already runs 5 clinics. Contact Pawfolio support to add more.' using errcode = '54000';
  end if;

  insert into clinics (name, phone, whatsapp, timezone, address_line, city, email, hours, website, registration_no)
  values (v_name, v_phone, v_wa, coalesce(v_tz, 'Asia/Karachi'), v_address, v_city, v_email, v_hours, v_site, v_reg)
  returning id into v_id;

  insert into clinic_members (clinic_id, user_id, role, is_admin) values (v_id, v_uid, 'vet', true);

  -- The optional attending vet becomes the clinic's first doctor profile (same rules as "Add Doctor Profile").
  if clean_text(p_doctor) is not null then
    perform ensure_clinic_doctor(v_id, p_doctor);
  end if;
  return v_id;
end;
$$;
revoke all on function public.create_clinic(text, text, text, text, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.create_clinic(text, text, text, text, text, text, text, text, text, text, text) to authenticated;

-- ------------------------------------------------------------------ update_clinic_profile (admins only)
create or replace function public.update_clinic_profile(
  p_clinic uuid,
  p_name text,
  p_address text,
  p_city text,
  p_phone text,
  p_email text,
  p_whatsapp text default null,
  p_hours text default null,
  p_website text default null,
  p_registration text default null,
  p_doctor text default null
) returns public.clinics
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := clean_text(p_name);
  v_phone text := clean_text(p_phone);
  v_wa text := clean_text(p_whatsapp);
  v_address text := clean_text(p_address);
  v_city text := clean_text(p_city);
  v_email text := lower(clean_text(p_email));
  v_hours text := clean_text(p_hours);
  v_site text := normalize_website(p_website);
  v_reg text := clean_text(p_registration);
  c clinics;
begin
  if auth.uid() is null then
    raise exception 'Please sign in again.' using errcode = '42501';
  end if;
  if coalesce(auth.jwt() -> 'app_metadata' ->> 'demo', '') = 'true' then
    raise exception 'Demo clinics cannot change their profile.' using errcode = '42501';
  end if;
  if p_clinic is null or not exists (select 1 from clinic_members where clinic_id = p_clinic and user_id = auth.uid() and is_admin) then
    raise exception 'Only a clinic admin can change the clinic profile.' using errcode = '42501';
  end if;
  perform check_clinic_profile(v_name, v_address, v_city, v_phone, v_email, v_wa, v_hours, v_site, v_reg);

  update clinics set
    name = v_name, address_line = v_address, city = v_city, phone = v_phone, email = v_email,
    whatsapp = v_wa, hours = v_hours, website = v_site, registration_no = v_reg
  where id = p_clinic
  returning * into c;

  if clean_text(p_doctor) is not null then
    perform ensure_clinic_doctor(p_clinic, p_doctor);
  end if;
  return c;
end;
$$;
revoke all on function public.update_clinic_profile(uuid, text, text, text, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.update_clinic_profile(uuid, text, text, text, text, text, text, text, text, text, text) to authenticated;

notify pgrst, 'reload schema';

-- ------------------------------------------------------------------ rollback (run by hand if ever needed)
-- drop function if exists public.update_clinic_profile(uuid, text, text, text, text, text, text, text, text, text, text);
-- drop function if exists public.create_clinic(text, text, text, text, text, text, text, text, text, text, text);
-- then re-run the create_clinic definition from 0016_clinic_onboarding.sql;
-- drop function if exists public.check_clinic_profile(text, text, text, text, text, text, text, text, text);
-- drop function if exists public.normalize_website(text);
-- drop function if exists public.clean_text(text);
-- alter table public.clinics drop column if exists profile_missing;
-- drop function if exists public.email_is_valid(text);
-- alter table public.clinics drop constraint if exists clinics_profile_lengths;
-- alter table public.clinics drop column if exists address_line, drop column if exists city, drop column if exists email,
--   drop column if exists hours, drop column if exists website, drop column if exists registration_no;
