-- Fix for 0023: stamp_examining_doctor() is shared by visits and scribe_sessions, but its first IF read
-- new.scribe_session_id in one expression with the table check. PL/pgSQL prepares the whole expression, so on
-- scribe_sessions (no such column) every insert failed: "record "new" has no field "scribe_session_id"".
-- The visits-only part is now nested, so it is only prepared for visits.
-- Also: a name typed all in lower case ("dr salim") is saved as "Dr. Salim"; other casing is kept as typed.

create or replace function public.stamp_examining_doctor() returns trigger
language plpgsql security definer set search_path = public as $$
declare d clinic_doctors;
begin
  -- A visit saved from a Scribe session takes the doctor chosen on that session.
  if tg_table_name = 'visits' then
    if new.doctor_id is null and new.scribe_session_id is not null then
      if tg_op = 'INSERT' then
        select s.doctor_id into new.doctor_id from scribe_sessions s where s.id = new.scribe_session_id and s.clinic_id = new.clinic_id;
      elsif new.scribe_session_id is distinct from old.scribe_session_id then
        select s.doctor_id into new.doctor_id from scribe_sessions s where s.id = new.scribe_session_id and s.clinic_id = new.clinic_id;
      end if;
    end if;
  end if;

  if new.doctor_id is not null then
    select * into d from clinic_doctors where id = new.doctor_id;
    if d.id is null or d.clinic_id <> new.clinic_id then
      raise exception 'that doctor does not belong to this clinic';
    end if;
    new.examined_by_name := d.name;
  elsif tg_op = 'UPDATE' and old.doctor_id is not null and new.examined_by_name is not distinct from old.examined_by_name then
    new.examined_by_name := null; -- the doctor was cleared
  else
    new.examined_by_name := nullif(left(btrim(coalesce(new.examined_by_name, '')), 60), '');
  end if;
  return new;
end $$;

create or replace function public.ensure_clinic_doctor(p_clinic uuid, p_name text)
returns public.clinic_doctors
language plpgsql security definer set search_path = public as $$
declare
  d clinic_doctors;
  v_name text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_rest text;
begin
  if p_clinic is null or not is_clinic_member(p_clinic) then raise exception 'not allowed'; end if;
  if doctor_name_key(v_name) is null or char_length(v_name) < 2 or char_length(v_name) > 60 then
    raise exception 'enter the doctor''s name (2 to 60 characters)';
  end if;
  v_rest := btrim(regexp_replace(v_name, '^(dr\.?|doctor)\s*', '', 'i'));
  -- "salim" / "dr salim" -> "Dr. Salim"; "Dr. McKenzie" keeps its own casing.
  if v_rest = lower(v_rest) then v_rest := initcap(v_rest); end if;
  v_name := left('Dr. ' || v_rest, 60);
  select * into d from clinic_doctors where clinic_id = p_clinic and name_key = doctor_name_key(v_name);
  if d.id is null then
    insert into clinic_doctors (clinic_id, name) values (p_clinic, v_name)
    on conflict (clinic_id, name_key) do update set active = true
    returning * into d;
  elsif not d.active then
    update clinic_doctors set active = true where id = d.id returning * into d;
  end if;
  return d;
end $$;
revoke all on function public.ensure_clinic_doctor(uuid, text) from public, anon;
grant execute on function public.ensure_clinic_doctor(uuid, text) to authenticated;

notify pgrst, 'reload schema';
