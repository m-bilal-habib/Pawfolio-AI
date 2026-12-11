-- 0016: clinics can sign themselves up.
--
-- clinics and clinic_members have no INSERT policy for app users, and that stays so: the only way in is
-- create_clinic(), which creates the clinic and makes the caller its admin vet in one transaction.
-- Guards: signed in, a real name, sane lengths, and at most 5 clinics administered per account (abuse brake).
-- Safe to run more than once.

create or replace function public.create_clinic(
  p_name text,
  p_phone text default null,
  p_whatsapp text default null,
  p_timezone text default null
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_name text := btrim(coalesce(p_name, ''));
  v_tz text := nullif(btrim(coalesce(p_timezone, '')), '');
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  if length(v_name) < 2 or length(v_name) > 120 then
    raise exception 'Enter the clinic name (2 to 120 characters).' using errcode = '22023';
  end if;
  if length(coalesce(p_phone, '')) > 40 or length(coalesce(p_whatsapp, '')) > 40 then
    raise exception 'That phone number is too long.' using errcode = '22023';
  end if;
  if v_tz is not null and not exists (select 1 from pg_timezone_names where name = v_tz) then
    raise exception 'Unknown time zone: %', v_tz using errcode = '22023';
  end if;
  if (select count(*) from clinic_members where user_id = v_uid and is_admin) >= 5 then
    raise exception 'This account already runs 5 clinics. Contact Pawfolio support to add more.' using errcode = '54000';
  end if;

  insert into clinics (name, phone, whatsapp, timezone)
  values (v_name, nullif(btrim(coalesce(p_phone, '')), ''), nullif(btrim(coalesce(p_whatsapp, '')), ''), coalesce(v_tz, 'Asia/Karachi'))
  returning id into v_id;

  insert into clinic_members (clinic_id, user_id, role, is_admin) values (v_id, v_uid, 'vet', true);
  return v_id;
end;
$$;

revoke all on function public.create_clinic(text, text, text, text) from public, anon;
grant execute on function public.create_clinic(text, text, text, text) to authenticated;
