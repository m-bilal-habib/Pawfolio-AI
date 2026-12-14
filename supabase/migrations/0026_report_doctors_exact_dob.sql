-- 0026: the clinical visit report, doctor profiles managed by the clinic admin, exact dates of birth only.
--
-- 1. clinics: a letterhead tagline, the clinic's own ID / registration code, and whether reports include the Urdu
--    summary. update_clinic_profile() takes the two new letterhead fields; update_clinic_report_settings() the switch.
-- 2. clinic_doctors: Urdu name and line, qualifications, specialization, designation and PVMC registration number.
--    Doctors are managed by clinic admins only (server-enforced): save, merge (one transaction moves every visit and
--    Scribe session to the kept doctor, then removes the duplicate), delete (only a doctor with no visits is removed;
--    one with visits leaves the active roster and keeps their name on past visits), restore.
-- 3. A vet or admin can set or correct the doctor of a past visit (set_visit_doctor).
-- 4. care_items: route ("Oral", "Topical (right eye)") and indication ("Upper respiratory infection") per medicine,
--    written by both save paths (save_visit, save_scribe_visit).
-- 5. Exact dates of birth only: a spoken or typed age never becomes a birth date. The database refuses a new
--    estimated birth date and apply_pet_identity() only fills a birth date that was given as a full date.
--    Estimated birth dates saved before this migration stay in the table; the apps show them as "Not recorded".
-- 6. visit_report_header(): the clinic letterhead and the examining doctor's profile for one visit, for the clinic
--    and for the pet's owner (owners cannot read clinic_doctors directly).
--
-- Everything is additive (new columns, functions and policies). Rollback notes at the end.

-- ---------------------------------------------------------------------------
-- 0. Helpers
-- ---------------------------------------------------------------------------
create or replace function public.is_clinic_admin(p_clinic uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from clinic_members where clinic_id = p_clinic and user_id = auth.uid() and is_admin)
$$;
revoke all on function public.is_clinic_admin(uuid) from public, anon;
grant execute on function public.is_clinic_admin(uuid) to authenticated;

-- Signed in, not a demo account, and an admin of the clinic. Raises a plain message otherwise.
create or replace function public.require_clinic_admin(p_clinic uuid, p_what text) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'Please sign in again.' using errcode = '42501';
  end if;
  if coalesce(auth.jwt() -> 'app_metadata' ->> 'demo', '') = 'true' then
    raise exception 'Demo clinics cannot change %.', p_what using errcode = '42501';
  end if;
  if p_clinic is null or not is_clinic_admin(p_clinic) then
    raise exception 'Only a clinic admin can change %.', p_what using errcode = '42501';
  end if;
end $$;
revoke all on function public.require_clinic_admin(uuid, text) from public, anon;

-- ---------------------------------------------------------------------------
-- 1. Clinic letterhead and report settings
-- ---------------------------------------------------------------------------
alter table public.clinics
  add column if not exists tagline text,
  add column if not exists clinic_code text,
  add column if not exists report_urdu boolean not null default true;
alter table public.clinics drop constraint if exists clinics_tagline_len;
alter table public.clinics add constraint clinics_tagline_len check (tagline is null or char_length(tagline) <= 120);
alter table public.clinics drop constraint if exists clinics_code_len;
alter table public.clinics add constraint clinics_code_len check (clinic_code is null or char_length(clinic_code) <= 40);

-- Same as 0025, plus the tagline and clinic ID. A null tagline / clinic ID leaves the saved value as it is (older
-- app versions do not send them); an empty string clears it.
drop function if exists public.update_clinic_profile(uuid, text, text, text, text, text, text, text, text, text, text);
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
  p_doctor text default null,
  p_tagline text default null,
  p_clinic_code text default null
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
  v_tagline text := clean_text(p_tagline);
  v_code text := clean_text(p_clinic_code);
  c clinics;
begin
  perform require_clinic_admin(p_clinic, 'the clinic profile');
  perform check_clinic_profile(v_name, v_address, v_city, v_phone, v_email, v_wa, v_hours, v_site, v_reg);
  if char_length(coalesce(v_tagline, '')) > 120 then
    raise exception 'Keep the tagline under 120 characters.' using errcode = '22023';
  end if;
  if char_length(coalesce(v_code, '')) > 40 then
    raise exception 'Keep the clinic ID under 40 characters.' using errcode = '22023';
  end if;

  update clinics set
    name = v_name, address_line = v_address, city = v_city, phone = v_phone, email = v_email,
    whatsapp = v_wa, hours = v_hours, website = v_site, registration_no = v_reg,
    tagline = case when p_tagline is null then tagline else v_tagline end,
    clinic_code = case when p_clinic_code is null then clinic_code else v_code end
  where id = p_clinic
  returning * into c;

  if clean_text(p_doctor) is not null then
    perform ensure_clinic_doctor(p_clinic, p_doctor);
  end if;
  return c;
end;
$$;
revoke all on function public.update_clinic_profile(uuid, text, text, text, text, text, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.update_clinic_profile(uuid, text, text, text, text, text, text, text, text, text, text, text, text) to authenticated;

create or replace function public.update_clinic_report_settings(p_clinic uuid, p_report_urdu boolean)
returns public.clinics
language plpgsql security definer set search_path = public as $$
declare c clinics;
begin
  perform require_clinic_admin(p_clinic, 'the report settings');
  if p_report_urdu is null then
    raise exception 'Choose whether reports include the Urdu summary.' using errcode = '22023';
  end if;
  update clinics set report_urdu = p_report_urdu where id = p_clinic returning * into c;
  return c;
end $$;
revoke all on function public.update_clinic_report_settings(uuid, boolean) from public, anon;
grant execute on function public.update_clinic_report_settings(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Doctor profiles, managed by clinic admins
-- ---------------------------------------------------------------------------
alter table public.clinic_doctors
  add column if not exists urdu_name text,
  add column if not exists urdu_details text,
  add column if not exists qualifications text,
  add column if not exists specialization text,
  add column if not exists designation text,
  add column if not exists registration_no text,
  add column if not exists updated_at timestamptz not null default now();
alter table public.clinic_doctors drop constraint if exists clinic_doctors_profile_len;
alter table public.clinic_doctors add constraint clinic_doctors_profile_len check (
  char_length(coalesce(urdu_name, '')) <= 60 and char_length(coalesce(urdu_details, '')) <= 160
  and char_length(coalesce(qualifications, '')) <= 120 and char_length(coalesce(specialization, '')) <= 120
  and char_length(coalesce(designation, '')) <= 80 and char_length(coalesce(registration_no, '')) <= 60);

-- Direct writes: admins only (every app path goes through the functions below).
drop policy if exists clinic_doctors_insert on public.clinic_doctors;
drop policy if exists clinic_doctors_update on public.clinic_doctors;
create policy clinic_doctors_insert on public.clinic_doctors for insert to authenticated with check (is_clinic_admin(clinic_id));
create policy clinic_doctors_update on public.clinic_doctors for update to authenticated
  using (is_clinic_admin(clinic_id)) with check (is_clinic_admin(clinic_id));

-- "salim" -> "Dr. Salim" (same rule as ensure_clinic_doctor in 0023).
create or replace function public.doctor_display_name(p_name text) returns text
language plpgsql immutable as $$
declare v text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  if doctor_name_key(v) is null or char_length(v) < 2 or char_length(v) > 60 then
    raise exception 'Enter the doctor''s name (2 to 60 characters).' using errcode = '22023';
  end if;
  v := 'Dr. ' || btrim(regexp_replace(v, '^(dr\.?|doctor)\s*', '', 'i'));
  return left(v, 60);
end $$;

-- Choosing an existing doctor is open to every member; adding a new one (or bringing back a removed one) is for admins.
create or replace function public.ensure_clinic_doctor(p_clinic uuid, p_name text)
returns public.clinic_doctors
language plpgsql security definer set search_path = public as $$
declare
  d clinic_doctors;
  v_name text;
begin
  if p_clinic is null or not is_clinic_member(p_clinic) then raise exception 'not allowed' using errcode = '42501'; end if;
  v_name := doctor_display_name(p_name);
  select * into d from clinic_doctors where clinic_id = p_clinic and name_key = doctor_name_key(v_name);
  if d.id is not null and d.active then
    return d;
  end if;
  perform require_clinic_admin(p_clinic, 'the doctor list');
  if d.id is null then
    insert into clinic_doctors (clinic_id, name) values (p_clinic, v_name)
    on conflict (clinic_id, name_key) do update set active = true, updated_at = now()
    returning * into d;
  else
    update clinic_doctors set active = true, updated_at = now() where id = d.id returning * into d;
  end if;
  return d;
end $$;
revoke all on function public.ensure_clinic_doctor(uuid, text) from public, anon;
grant execute on function public.ensure_clinic_doctor(uuid, text) to authenticated;

-- Add (p_doctor null) or edit a doctor's profile. A rename also corrects the name on that doctor's visits.
create or replace function public.save_clinic_doctor(
  p_clinic uuid,
  p_doctor uuid,
  p_name text,
  p_urdu_name text default null,
  p_urdu_details text default null,
  p_qualifications text default null,
  p_specialization text default null,
  p_designation text default null,
  p_registration text default null
) returns public.clinic_doctors
language plpgsql security definer set search_path = public as $$
declare
  d clinic_doctors;
  v_name text;
  v_ur text := clean_text(p_urdu_name);
  v_ur_details text := clean_text(p_urdu_details);
  v_qual text := clean_text(p_qualifications);
  v_spec text := clean_text(p_specialization);
  v_desig text := clean_text(p_designation);
  v_reg text := clean_text(p_registration);
  v_other uuid;
begin
  perform require_clinic_admin(p_clinic, 'the doctor list');
  v_name := doctor_display_name(p_name);
  if v_ur is not null and (v_ur !~ '[؀-ۿ]' or char_length(v_ur) > 60) then
    raise exception 'Write the Urdu name in Urdu script (up to 60 characters), or leave it empty.' using errcode = '22023';
  end if;
  if v_ur_details is not null and (v_ur_details !~ '[؀-ۿ]' or char_length(v_ur_details) > 160) then
    raise exception 'Write the Urdu line in Urdu script (up to 160 characters), or leave it empty.' using errcode = '22023';
  end if;
  if char_length(coalesce(v_qual, '')) > 120 then raise exception 'Keep the qualifications under 120 characters.' using errcode = '22023'; end if;
  if char_length(coalesce(v_spec, '')) > 120 then raise exception 'Keep the specialization under 120 characters.' using errcode = '22023'; end if;
  if char_length(coalesce(v_desig, '')) > 80 then raise exception 'Keep the designation under 80 characters.' using errcode = '22023'; end if;
  if char_length(coalesce(v_reg, '')) > 60 then raise exception 'Keep the registration number under 60 characters.' using errcode = '22023'; end if;

  select id into v_other from clinic_doctors
  where clinic_id = p_clinic and name_key = doctor_name_key(v_name) and id is distinct from p_doctor;
  if v_other is not null then
    raise exception '% is already on the doctor list. Edit that profile, or merge the two.', v_name using errcode = '23505';
  end if;

  if p_doctor is null then
    insert into clinic_doctors (clinic_id, name, urdu_name, urdu_details, qualifications, specialization, designation, registration_no)
    values (p_clinic, v_name, v_ur, v_ur_details, v_qual, v_spec, v_desig, v_reg)
    returning * into d;
    return d;
  end if;

  update clinic_doctors set
    name = v_name, urdu_name = v_ur, urdu_details = v_ur_details, qualifications = v_qual,
    specialization = v_spec, designation = v_desig, registration_no = v_reg, updated_at = now()
  where id = p_doctor and clinic_id = p_clinic
  returning * into d;
  if d.id is null then
    raise exception 'That doctor is not on this clinic''s list.' using errcode = 'P0002';
  end if;
  -- The examining-doctor trigger copies the corrected name onto the visits and refreshes each pet's last doctor.
  update visits set examined_by_name = d.name where doctor_id = d.id and examined_by_name is distinct from d.name;
  update scribe_sessions set examined_by_name = d.name where doctor_id = d.id and examined_by_name is distinct from d.name;
  return d;
end $$;
revoke all on function public.save_clinic_doctor(uuid, uuid, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.save_clinic_doctor(uuid, uuid, text, text, text, text, text, text, text) to authenticated;

-- Merge a duplicate ("Dr. Salim") into the doctor to keep ("Dr. Saleem"), in one transaction.
create or replace function public.merge_clinic_doctors(p_clinic uuid, p_from uuid, p_into uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  f clinic_doctors;
  t clinic_doctors;
  n_visits int;
  n_sessions int;
begin
  perform require_clinic_admin(p_clinic, 'the doctor list');
  if p_from is null or p_into is null or p_from = p_into then
    raise exception 'Choose two different doctors to merge.' using errcode = '22023';
  end if;
  select * into f from clinic_doctors where id = p_from and clinic_id = p_clinic for update;
  select * into t from clinic_doctors where id = p_into and clinic_id = p_clinic for update;
  if f.id is null or t.id is null then
    raise exception 'Both doctors must be on this clinic''s list.' using errcode = 'P0002';
  end if;

  -- The kept profile keeps its own details and takes the duplicate's where it has none.
  update clinic_doctors set
    active = true,
    urdu_name = coalesce(urdu_name, f.urdu_name),
    urdu_details = coalesce(urdu_details, f.urdu_details),
    qualifications = coalesce(qualifications, f.qualifications),
    specialization = coalesce(specialization, f.specialization),
    designation = coalesce(designation, f.designation),
    registration_no = coalesce(registration_no, f.registration_no),
    updated_at = now()
  where id = t.id;

  update visits set doctor_id = t.id where doctor_id = f.id;
  get diagnostics n_visits = row_count;
  update scribe_sessions set doctor_id = t.id where doctor_id = f.id;
  get diagnostics n_sessions = row_count;
  delete from clinic_doctors where id = f.id;
  return jsonb_build_object('visits', n_visits, 'sessions', n_sessions, 'kept', t.id, 'removed', f.id);
end $$;
revoke all on function public.merge_clinic_doctors(uuid, uuid, uuid) from public, anon;
grant execute on function public.merge_clinic_doctors(uuid, uuid, uuid) to authenticated;

-- Delete a doctor. With no visits or Scribe sessions the profile is removed ('deleted'); otherwise it only leaves the
-- active roster ('archived'), so past visits keep "examined by" and the profile can be restored or merged later.
create or replace function public.delete_clinic_doctor(p_clinic uuid, p_doctor uuid)
returns text
language plpgsql security definer set search_path = public as $$
declare d clinic_doctors;
begin
  perform require_clinic_admin(p_clinic, 'the doctor list');
  select * into d from clinic_doctors where id = p_doctor and clinic_id = p_clinic for update;
  if d.id is null then
    raise exception 'That doctor is not on this clinic''s list.' using errcode = 'P0002';
  end if;
  if exists (select 1 from visits where doctor_id = d.id) or exists (select 1 from scribe_sessions where doctor_id = d.id) then
    update clinic_doctors set active = false, updated_at = now() where id = d.id;
    return 'archived';
  end if;
  delete from clinic_doctors where id = d.id;
  return 'deleted';
end $$;
revoke all on function public.delete_clinic_doctor(uuid, uuid) from public, anon;
grant execute on function public.delete_clinic_doctor(uuid, uuid) to authenticated;

create or replace function public.restore_clinic_doctor(p_clinic uuid, p_doctor uuid)
returns public.clinic_doctors
language plpgsql security definer set search_path = public as $$
declare d clinic_doctors;
begin
  perform require_clinic_admin(p_clinic, 'the doctor list');
  update clinic_doctors set active = true, updated_at = now() where id = p_doctor and clinic_id = p_clinic returning * into d;
  if d.id is null then
    raise exception 'That doctor is not on this clinic''s list.' using errcode = 'P0002';
  end if;
  return d;
end $$;
revoke all on function public.restore_clinic_doctor(uuid, uuid) from public, anon;
grant execute on function public.restore_clinic_doctor(uuid, uuid) to authenticated;

-- How many visits each doctor examined (for the delete and merge dialogs). Any member of the clinic.
create or replace function public.clinic_doctor_usage(p_clinic uuid)
returns table (doctor_id uuid, visits bigint, last_visit date)
language plpgsql stable security definer set search_path = public as $$
begin
  if p_clinic is null or not is_clinic_member(p_clinic) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    select v.doctor_id, count(*), max(visit_day(v))
    from visits v
    where v.clinic_id = p_clinic and v.doctor_id is not null
    group by v.doctor_id;
end $$;
revoke all on function public.clinic_doctor_usage(uuid) from public, anon;
grant execute on function public.clinic_doctor_usage(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Set or correct the examining doctor of a past visit (vets and admins)
-- ---------------------------------------------------------------------------
create or replace function public.set_visit_doctor(p_visit uuid, p_doctor uuid)
returns public.visits
language plpgsql security definer set search_path = public as $$
declare
  v visits;
  d clinic_doctors;
begin
  select * into v from visits where id = p_visit;
  if v.id is null or auth.uid() is null or not exists (
       select 1 from clinic_members where clinic_id = v.clinic_id and user_id = auth.uid() and (is_admin or role = 'vet')) then
    raise exception 'Only a vet or the clinic admin can change who examined a visit.' using errcode = '42501';
  end if;
  if coalesce(auth.jwt() -> 'app_metadata' ->> 'demo', '') = 'true' then
    raise exception 'Demo clinics cannot change visits.' using errcode = '42501';
  end if;
  select * into d from clinic_doctors where id = p_doctor and clinic_id = v.clinic_id;
  if d.id is null then
    raise exception 'Choose a doctor from this clinic''s list.' using errcode = '22023';
  end if;
  update visits set doctor_id = d.id where id = v.id returning * into v;
  return v;
end $$;
revoke all on function public.set_visit_doctor(uuid, uuid) from public, anon;
grant execute on function public.set_visit_doctor(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Medicine route and indication, written by both save paths
-- ---------------------------------------------------------------------------
alter table public.care_items
  add column if not exists route text,
  add column if not exists indication text;
alter table public.care_items drop constraint if exists care_items_route_len;
alter table public.care_items add constraint care_items_route_len
  check (char_length(coalesce(route, '')) <= 80 and char_length(coalesce(indication, '')) <= 160);

-- Same as 0003, plus route and indication.
create or replace function public.save_visit(p jsonb)
returns public.visits
language plpgsql security definer set search_path = public as $$
declare
  v_pet uuid := (p ->> 'pet_id')::uuid;
  v_clinic uuid := (p ->> 'clinic_id')::uuid;
  v_day date := coalesce((p ->> 'day')::date, current_date);
  d jsonb := p -> 'draft';
  v_visit visits;
  m jsonb;
  vac jsonb;
  v_item uuid;
  v_ids uuid[] := '{}';
begin
  if not exists (select 1 from clinic_members where clinic_id = v_clinic and user_id = auth.uid() and role = 'vet') then
    raise exception 'only a vet can save a visit';
  end if;
  if not exists (select 1 from pets where id = v_pet and (clinic_id = v_clinic or exists (
        select 1 from visits where pet_id = v_pet and clinic_id = v_clinic))) then
    raise exception 'pet is not a patient of this clinic';
  end if;

  if (p ->> 'visit_id') is not null then
    select * into v_visit from visits
    where id = (p ->> 'visit_id')::uuid and clinic_id = v_clinic and pet_id = v_pet;
  end if;
  if v_visit.id is null then
    insert into visits (pet_id, clinic_id, status, created_by) values (v_pet, v_clinic, 'done', auth.uid())
    returning * into v_visit;
  end if;

  for m in select value from jsonb_array_elements(coalesce(d -> 'medicines', '[]'::jsonb)) loop
    continue when coalesce(m ->> 'name', '') = '';
    insert into care_items (pet_id, visit_id, type, title, dose, rule, provenance, route, indication)
    values (v_pet, v_visit.id, 'medicine', m ->> 'name', m ->> 'dose',
            coalesce(m -> 'rule', '{"kind":"instruction"}'::jsonb), 'clinic_verified',
            left(clean_text(m ->> 'route'), 80), left(clean_text(m ->> 'indication'), 160))
    returning id into v_item;
    v_ids := v_ids || v_item;
    insert into health_entries (pet_id, kind, title, detail, occurred_on, provenance, visit_id)
    values (v_pet, 'medicine', m ->> 'name',
            nullif(concat_ws(', ', m ->> 'dose', m ->> 'frequency',
                             case when m ->> 'durationDays' is not null then (m ->> 'durationDays') || ' days' end), ''),
            v_day, 'clinic_verified', v_visit.id);
  end loop;

  for vac in select value from jsonb_array_elements(coalesce(d -> 'vaccines', '[]'::jsonb)) loop
    continue when coalesce(vac ->> 'name', '') = '';
    insert into health_entries (pet_id, kind, title, occurred_on, due_on, provenance, visit_id)
    values (v_pet, 'vaccine', vac ->> 'name', v_day, nullif(vac ->> 'dueOn', '')::date, 'clinic_verified', v_visit.id);
  end loop;

  if (d ->> 'weightKg') is not null then
    insert into weights (pet_id, date, kg) values (v_pet, v_day, (d ->> 'weightKg')::numeric);
    update pets set weight_kg = (d ->> 'weightKg')::numeric where id = v_pet;
  end if;

  insert into health_entries (pet_id, kind, title, detail, occurred_on, provenance, visit_id)
  values (v_pet, 'visit', coalesce(v_visit.reason, 'Visit'), left(d ->> 'whatHappened', 120), v_day, 'clinic_verified', v_visit.id);

  update visits set
    status = 'done',
    summary = jsonb_strip_nulls(jsonb_build_object(
      'whatHappened', jsonb_build_object('en', coalesce(d ->> 'whatHappened', '')),
      'homeCare', coalesce(d -> 'homeCare', '[]'::jsonb),
      'careItemIds', to_jsonb(v_ids),
      'nextVisitOn', nullif(d ->> 'nextVisitOn', ''),
      'savedAt', now()))
  where id = v_visit.id
  returning * into v_visit;
  return v_visit;
end $$;

-- Same as 0010, plus route and indication.
create or replace function public.save_scribe_visit(p jsonb)
returns public.visits
language plpgsql security definer set search_path = public as $$
declare
  s scribe_sessions;
  v visits;
  v_pet uuid;
  v_clinic uuid;
  v_role text;
  v_prov text;
  v_day date := coalesce((p ->> 'day')::date, current_date);
  pl jsonb := p -> 'plan';
  m jsonb;
  vac jsonb;
  t jsonb;
  v_item uuid;
  v_ids uuid[] := '{}';
  v_np jsonb := p -> 'new_pet';
begin
  select * into s from scribe_sessions where id = (p ->> 'session_id')::uuid for update;
  if s.id is null or not is_clinic_member(s.clinic_id) then raise exception 'not allowed'; end if;
  v_clinic := s.clinic_id;

  -- Idempotent: saving the same session twice returns the first result.
  if s.status = 'saved' and s.saved_visit_id is not null then
    select * into v from visits where id = s.saved_visit_id;
    return v;
  end if;

  select role into v_role from clinic_members where clinic_id = v_clinic and user_id = auth.uid();
  v_prov := case when v_role = 'vet' then 'clinic_verified' else 'clinic_draft' end;

  if (p ->> 'pet_id') is not null then
    v_pet := (p ->> 'pet_id')::uuid;
    if not clinic_can_see_pet(v_pet) then raise exception 'pet is not a patient of this clinic'; end if;
  elsif s.pet_id is not null and clinic_can_see_pet(s.pet_id) then
    v_pet := s.pet_id;
  elsif v_np is not null then
    insert into pets (name, species, owner_name, owner_phone, clinic_id, created_by)
    values (v_np ->> 'name', coalesce(v_np ->> 'species', 'other'), v_np ->> 'owner_name', v_np ->> 'owner_phone', v_clinic, auth.uid())
    returning id into v_pet;
  else
    raise exception 'choose a patient or add a new one';
  end if;

  -- A visit started from the queue is completed in place, so its token and history stay together.
  if coalesce(p ->> 'visit_id', s.visit_id::text) is not null then
    select * into v from visits where id = coalesce(p ->> 'visit_id', s.visit_id::text)::uuid and clinic_id = v_clinic and pet_id = v_pet;
  end if;
  if v.id is null then
    insert into visits (pet_id, clinic_id, status, created_by) values (v_pet, v_clinic, 'done', auth.uid()) returning * into v;
  end if;

  for m in select value from jsonb_array_elements(coalesce(pl -> 'medicines', '[]'::jsonb)) loop
    continue when coalesce(m ->> 'name', '') = '';
    insert into care_items (pet_id, visit_id, type, title, dose, instructions, rule, provenance, route, indication)
    values (v_pet, v.id, 'medicine', m ->> 'name', m ->> 'dose', m ->> 'instructions',
            coalesce(m -> 'rule', '{"kind":"instruction"}'::jsonb), v_prov,
            left(clean_text(m ->> 'route'), 80), left(clean_text(m ->> 'indication'), 160))
    returning id into v_item;
    v_ids := v_ids || v_item;
    insert into health_entries (pet_id, kind, title, detail, occurred_on, provenance, visit_id)
    values (v_pet, 'medicine', m ->> 'name', nullif(m ->> 'detail', ''), v_day, v_prov, v.id);
  end loop;

  for vac in select value from jsonb_array_elements(coalesce(pl -> 'vaccines', '[]'::jsonb)) loop
    continue when coalesce(vac ->> 'name', '') = '';
    insert into health_entries (pet_id, kind, title, occurred_on, due_on, provenance, visit_id)
    values (v_pet, 'vaccine', vac ->> 'name', coalesce(nullif(vac ->> 'given_on', '')::date, v_day),
            nullif(vac ->> 'due_on', '')::date, v_prov, v.id);
  end loop;

  for t in select value from jsonb_array_elements(coalesce(pl -> 'tests', '[]'::jsonb)) loop
    continue when coalesce(t ->> 'name', '') = '';
    insert into test_orders (pet_id, visit_id, clinic_id, name, notes, provenance)
    values (v_pet, v.id, v_clinic, t ->> 'name', nullif(t ->> 'notes', ''), v_prov);
  end loop;

  if (pl ->> 'weight_kg') is not null then
    insert into weights (pet_id, date, kg) values (v_pet, v_day, (pl ->> 'weight_kg')::numeric);
    update pets set weight_kg = (pl ->> 'weight_kg')::numeric where id = v_pet;
  end if;

  -- Allergies are safety-relevant, so only a vet changes the pet's allergy list.
  if v_role = 'vet' and jsonb_array_length(coalesce(pl -> 'allergies_add', '[]'::jsonb)) > 0 then
    update pets set allergies = (
      select coalesce(array_agg(distinct a), '{}') from unnest(allergies || array(select jsonb_array_elements_text(pl -> 'allergies_add'))) a
    ) where id = v_pet;
  end if;

  insert into health_entries (pet_id, kind, title, detail, occurred_on, provenance, visit_id)
  values (v_pet, 'visit', coalesce(nullif(pl ->> 'purpose', ''), 'Visit'), left(pl #>> '{summary,en}', 120), v_day, v_prov, v.id);

  update visits set
    status = 'done',
    reason = coalesce(nullif(pl ->> 'purpose', ''), reason),
    soap = pl -> 'soap',
    transcript = pl -> 'transcript',
    scribe_session_id = s.id,
    verification = case when v_prov = 'clinic_verified' then 'verified' else 'awaiting_vet' end,
    verified_by = case when v_prov = 'clinic_verified' then auth.uid() end,
    verified_at = case when v_prov = 'clinic_verified' then now() end,
    summary = jsonb_strip_nulls(jsonb_build_object(
      'whatHappened', jsonb_build_object('en', coalesce(pl #>> '{summary,en}', ''), 'ur', nullif(pl #>> '{summary,ur}', '')),
      'homeCare', coalesce(pl #> '{summary,home_care_en}', '[]'::jsonb),
      'homeCareUr', coalesce(pl #> '{summary,home_care_ur}', '[]'::jsonb),
      'careItemIds', to_jsonb(v_ids),
      'tests', coalesce(pl -> 'test_names', '[]'::jsonb),
      'nextVisitOn', nullif(pl ->> 'follow_up_on', ''),
      'savedAt', now()))
  where id = v.id
  returning * into v;

  update scribe_sessions set status = 'saved', pet_id = v_pet, visit_id = v.id, saved_visit_id = v.id where id = s.id;
  return v;
end $$;

-- ---------------------------------------------------------------------------
-- 5. Exact dates of birth only
-- ---------------------------------------------------------------------------
create or replace function public.pets_exact_birth_date() returns trigger
language plpgsql as $$
begin
  if new.birth_date is not null and (tg_op = 'INSERT' or new.birth_date is distinct from old.birth_date) then
    if coalesce(new.dob_is_approx, false) then
      raise exception 'Enter the exact date of birth (day, month and year), or leave it empty if it is not known.' using errcode = '22023';
    end if;
    if new.birth_date > current_date + 1 then
      raise exception 'The date of birth cannot be in the future.' using errcode = '22023';
    end if;
  end if;
  if new.birth_date is null then
    new.dob_is_approx := false;
  end if;
  return new;
end $$;
drop trigger if exists pets_exact_birth_date on public.pets;
create trigger pets_exact_birth_date before insert or update of birth_date, dob_is_approx on public.pets
  for each row execute function public.pets_exact_birth_date();

-- Same as 0022, but a birth date is only filled when it was given as a full date (dob_is_approx = false).
create or replace function public.apply_pet_identity(p_pet uuid, p_identity jsonb)
returns public.pets
language plpgsql security definer set search_path = public as $$
declare
  r pets;
  v_linked boolean;
  v_birth date;
begin
  if not clinic_can_see_pet(p_pet) then raise exception 'not allowed'; end if;
  select owner_linked into v_linked from pets where id = p_pet;
  if nullif(p_identity ->> 'birth_date', '') is not null and (p_identity ->> 'dob_is_approx') = 'false' then
    v_birth := (p_identity ->> 'birth_date')::date;
  end if;
  update pets set
    breed = coalesce(nullif(breed, ''), nullif(p_identity ->> 'breed', '')),
    sex = coalesce(sex, case when lower(p_identity ->> 'sex') in ('male', 'female') then lower(p_identity ->> 'sex') end),
    dob_is_approx = case when birth_date is null and v_birth is not null then false else dob_is_approx end,
    birth_date = coalesce(birth_date, v_birth),
    neutered = coalesce(neutered, (p_identity ->> 'neutered')::boolean),
    color_markings = coalesce(nullif(color_markings, ''), nullif(p_identity ->> 'color_markings', '')),
    owner_name = case when v_linked then owner_name else coalesce(nullif(owner_name, ''), nullif(p_identity ->> 'owner_name', '')) end,
    owner_phone = case when v_linked then owner_phone else coalesce(nullif(owner_phone, ''), nullif(p_identity ->> 'owner_phone', '')) end,
    owner_whatsapp = case when v_linked then owner_whatsapp else coalesce(nullif(owner_whatsapp, ''), nullif(p_identity ->> 'owner_whatsapp', '')) end,
    microchip = coalesce(nullif(microchip, ''), nullif(p_identity ->> 'microchip', '')),
    identity_source = coalesce(identity_source, nullif(p_identity ->> 'source', ''))
  where id = p_pet
  returning * into r;
  return r;
end $$;

-- ---------------------------------------------------------------------------
-- 6. Letterhead and examining doctor for one visit report
-- ---------------------------------------------------------------------------
create or replace function public.visit_report_header(p_visit uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v visits;
  c clinics;
  d clinic_doctors;
begin
  select * into v from visits where id = p_visit;
  if v.id is null or auth.uid() is null or not (is_pet_member(v.pet_id) or is_clinic_member(v.clinic_id)) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select * into c from clinics where id = v.clinic_id;
  if v.doctor_id is not null then
    select * into d from clinic_doctors where id = v.doctor_id;
  end if;
  return jsonb_build_object(
    'clinic', jsonb_strip_nulls(jsonb_build_object(
      'name', c.name, 'tagline', c.tagline, 'address_line', c.address_line, 'city', c.city, 'phone', c.phone,
      'whatsapp', c.whatsapp, 'email', c.email, 'hours', c.hours, 'website', c.website,
      'registration_no', c.registration_no, 'clinic_code', c.clinic_code, 'report_urdu', c.report_urdu,
      'timezone', c.timezone)),
    'doctor', case when d.id is null then null else jsonb_strip_nulls(jsonb_build_object(
      'name', d.name, 'urdu_name', d.urdu_name, 'urdu_details', d.urdu_details, 'qualifications', d.qualifications,
      'specialization', d.specialization, 'designation', d.designation, 'registration_no', d.registration_no)) end,
    'examined_by_name', v.examined_by_name);
end $$;
revoke all on function public.visit_report_header(uuid) from public, anon;
grant execute on function public.visit_report_header(uuid) to authenticated;

notify pgrst, 'reload schema';

-- ------------------------------------------------------------------ rollback (run by hand if ever needed)
-- drop function if exists public.visit_report_header(uuid);
-- drop trigger if exists pets_exact_birth_date on public.pets; drop function if exists public.pets_exact_birth_date();
-- drop function if exists public.set_visit_doctor(uuid, uuid);
-- drop function if exists public.clinic_doctor_usage(uuid);
-- drop function if exists public.restore_clinic_doctor(uuid, uuid);
-- drop function if exists public.delete_clinic_doctor(uuid, uuid);
-- drop function if exists public.merge_clinic_doctors(uuid, uuid, uuid);
-- drop function if exists public.save_clinic_doctor(uuid, uuid, text, text, text, text, text, text, text);
-- drop function if exists public.update_clinic_report_settings(uuid, boolean);
-- then re-run the 0010, 0003, 0022, 0023 and 0025 definitions of save_scribe_visit, save_visit, apply_pet_identity,
-- ensure_clinic_doctor, update_clinic_profile and the clinic_doctors policies. New columns can stay (nothing reads them).
