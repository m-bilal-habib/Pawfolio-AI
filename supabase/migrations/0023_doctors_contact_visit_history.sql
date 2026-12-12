-- 0023: doctor profiles under one clinic login, owner contact details, and the pet's "last visit" summary.
--
--  1. clinic_doctors: the doctors who work at a clinic (Dr. Salim, Dr. Ali...). One clinic login is shared; whoever is
--     examining picks their profile. Names are matched without "Dr."/case/spacing, so "dr salim" and "Dr. Salim" are
--     the same doctor. Only members of that clinic can see or add its doctors.
--  2. visits and scribe_sessions get doctor_id + examined_by_name. The name is always taken from the doctor profile
--     (so it cannot be spoofed), and a doctor of another clinic is refused. A visit saved from a Scribe session takes
--     the session's doctor when the visit has none.
--  3. pets get last_visit_on and last_doctor_name, kept current by a trigger whenever a visit is completed.
--  4. profiles get whatsapp, address and contact_confirmed_at. save_owner_contact() checks the input, saves it and copies
--     the owner's name, phone and WhatsApp onto every pet they own; pets they add or claim later get it too.
--  5. The "another time suggested" message now points to the one-tap accept in the owner app.

-- ---------------------------------------------------------------------------
-- 1. Doctor profiles
-- ---------------------------------------------------------------------------
create or replace function public.doctor_name_key(p_name text) returns text
language sql immutable as $$
  select nullif(
    regexp_replace(
      regexp_replace(lower(btrim(coalesce(p_name, ''))), '^(dr\.?|doctor)\s*', ''),
      '[^a-z0-9؀-ۿ]+', '', 'g'),
    '')
$$;

create table if not exists public.clinic_doctors (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 60),
  name_key text generated always as (public.doctor_name_key(name)) stored,
  active boolean not null default true,
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now(),
  unique (clinic_id, name_key)
);
create index if not exists clinic_doctors_clinic_idx on public.clinic_doctors (clinic_id, name);

alter table public.clinic_doctors enable row level security;
drop policy if exists clinic_doctors_read on public.clinic_doctors;
drop policy if exists clinic_doctors_insert on public.clinic_doctors;
drop policy if exists clinic_doctors_update on public.clinic_doctors;
create policy clinic_doctors_read on public.clinic_doctors for select to authenticated using (is_clinic_member(clinic_id));
create policy clinic_doctors_insert on public.clinic_doctors for insert to authenticated with check (is_clinic_member(clinic_id));
create policy clinic_doctors_update on public.clinic_doctors for update to authenticated
  using (is_clinic_member(clinic_id)) with check (is_clinic_member(clinic_id));
-- No delete: a doctor is archived (active = false), so old visits keep their doctor.
revoke delete on public.clinic_doctors from authenticated;

-- Finds the clinic's doctor by name (ignoring "Dr.", case and spacing) or adds them. Archived doctors come back.
create or replace function public.ensure_clinic_doctor(p_clinic uuid, p_name text)
returns public.clinic_doctors
language plpgsql security definer set search_path = public as $$
declare
  d clinic_doctors;
  v_name text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  if p_clinic is null or not is_clinic_member(p_clinic) then raise exception 'not allowed'; end if;
  if doctor_name_key(v_name) is null or char_length(v_name) < 2 or char_length(v_name) > 60 then
    raise exception 'enter the doctor''s name (2 to 60 characters)';
  end if;
  -- "salim" -> "Dr. Salim"; "Dr salim" -> "Dr. salim" keeps what was typed after the title.
  v_name := 'Dr. ' || btrim(regexp_replace(v_name, '^(dr\.?|doctor)\s*', '', 'i'));
  if char_length(v_name) > 60 then v_name := left(v_name, 60); end if;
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

-- ---------------------------------------------------------------------------
-- 2. Who examined: visits and scribe sessions
-- ---------------------------------------------------------------------------
alter table public.visits
  add column if not exists doctor_id uuid references public.clinic_doctors on delete set null,
  add column if not exists examined_by_name text;
alter table public.scribe_sessions
  add column if not exists doctor_id uuid references public.clinic_doctors on delete set null,
  add column if not exists examined_by_name text;
create index if not exists visits_doctor_idx on public.visits (doctor_id) where doctor_id is not null;

create or replace function public.stamp_examining_doctor() returns trigger
language plpgsql security definer set search_path = public as $$
declare d clinic_doctors;
begin
  -- A visit saved from a Scribe session takes the doctor chosen on that session.
  if tg_table_name = 'visits' and new.doctor_id is null and new.scribe_session_id is not null
     and (tg_op = 'INSERT' or new.scribe_session_id is distinct from old.scribe_session_id) then
    select s.doctor_id into new.doctor_id from scribe_sessions s where s.id = new.scribe_session_id and s.clinic_id = new.clinic_id;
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

drop trigger if exists visits_examining_doctor on public.visits;
create trigger visits_examining_doctor before insert or update of doctor_id, examined_by_name, scribe_session_id on public.visits
  for each row execute function public.stamp_examining_doctor();
drop trigger if exists scribe_sessions_examining_doctor on public.scribe_sessions;
create trigger scribe_sessions_examining_doctor before insert or update of doctor_id, examined_by_name on public.scribe_sessions
  for each row execute function public.stamp_examining_doctor();

-- ---------------------------------------------------------------------------
-- 3. The pet's last visit (shown in the patient header and the owner app)
-- ---------------------------------------------------------------------------
alter table public.pets
  add column if not exists last_visit_on date,
  add column if not exists last_doctor_name text;

create or replace function public.visit_day(v public.visits) returns date
language sql stable security definer set search_path = public as $$
  select (coalesce((v.summary ->> 'savedAt')::timestamptz, v.confirmed_for, v.created_at)
          at time zone coalesce((select timezone from clinics where id = v.clinic_id), 'Asia/Karachi'))::date
$$;

create or replace function public.refresh_pet_last_visit(p_pet uuid) returns void
language sql security definer set search_path = public as $$
  update pets p set
    last_visit_on = x.day,
    last_doctor_name = x.doctor
  from (
    select visit_day(v) as day, v.examined_by_name as doctor
    from visits v where v.pet_id = p_pet and v.status = 'done'
    order by visit_day(v) desc, v.created_at desc limit 1
  ) x
  where p.id = p_pet and (p.last_visit_on is distinct from x.day or p.last_doctor_name is distinct from x.doctor)
$$;
revoke all on function public.refresh_pet_last_visit(uuid) from public, anon, authenticated;

create or replace function public.visits_touch_pet() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'done' or (tg_op = 'UPDATE' and old.status = 'done') then
    perform refresh_pet_last_visit(new.pet_id);
  end if;
  return null;
end $$;
drop trigger if exists visits_touch_pet on public.visits;
create trigger visits_touch_pet after insert or update of status, doctor_id, examined_by_name, verification, summary on public.visits
  for each row execute function public.visits_touch_pet();

-- Existing pets
do $$
declare r record;
begin
  for r in select distinct pet_id from visits where status = 'done' loop
    perform refresh_pet_last_visit(r.pet_id);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 4. Owner contact details
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column if not exists whatsapp text,
  add column if not exists address text,
  add column if not exists contact_confirmed_at timestamptz;

create or replace function public.phone_is_valid(p text) returns boolean
language sql immutable as $$
  select p ~ '^[0-9+()\-\s]{7,24}$' and char_length(regexp_replace(p, '\D', '', 'g')) between 7 and 15
$$;

-- Copies the owner's contact onto their pets. Owner-linked pets take the owner's own details (the owner is the
-- authority for them); nothing is copied until the owner has confirmed their contact details.
create or replace function public.copy_owner_contact(p_user uuid, p_pet uuid default null) returns void
language sql security definer set search_path = public as $$
  update pets p set
    owner_name = pr.display_name,
    owner_phone = pr.phone,
    owner_whatsapp = coalesce(pr.whatsapp, pr.phone)
  from profiles pr
  where pr.id = p_user and pr.contact_confirmed_at is not null
    and p.id in (select pet_id from pet_members where user_id = p_user and role = 'owner')
    and (p_pet is null or p.id = p_pet)
    and (p.owner_name is distinct from pr.display_name or p.owner_phone is distinct from pr.phone
         or p.owner_whatsapp is distinct from coalesce(pr.whatsapp, pr.phone))
$$;
revoke all on function public.copy_owner_contact(uuid, uuid) from public, anon, authenticated;

create or replace function public.save_owner_contact(p_name text, p_phone text, p_whatsapp text default null, p_address text default null)
returns public.profiles
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  v_name text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_phone text := btrim(coalesce(p_phone, ''));
  v_wa text := nullif(btrim(coalesce(p_whatsapp, '')), '');
  v_addr text := nullif(regexp_replace(btrim(coalesce(p_address, '')), '\s+', ' ', 'g'), '');
  pr profiles;
begin
  if me is null then raise exception 'sign in first'; end if;
  if char_length(v_name) < 2 or char_length(v_name) > 80 then raise exception 'enter your full name (2 to 80 characters)'; end if;
  if not phone_is_valid(v_phone) then raise exception 'enter a phone number with 7 to 15 digits'; end if;
  if v_wa is not null and not phone_is_valid(v_wa) then raise exception 'enter a WhatsApp number with 7 to 15 digits'; end if;
  if v_addr is not null and char_length(v_addr) > 200 then raise exception 'keep the address under 200 characters'; end if;

  insert into profiles (id, display_name, phone, whatsapp, address, contact_confirmed_at)
  values (me, v_name, v_phone, v_wa, v_addr, now())
  on conflict (id) do update set display_name = excluded.display_name, phone = excluded.phone,
    whatsapp = excluded.whatsapp, address = excluded.address, contact_confirmed_at = now()
  returning * into pr;

  perform copy_owner_contact(me);
  return pr;
end $$;
revoke all on function public.save_owner_contact(text, text, text, text) from public, anon;
grant execute on function public.save_owner_contact(text, text, text, text) to authenticated;

-- A pet the owner adds or claims later gets the owner's details straight away.
create or replace function public.pet_members_owner_contact() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.role = 'owner' then perform copy_owner_contact(new.user_id, new.pet_id); end if;
  return null;
end $$;
drop trigger if exists pet_members_owner_contact on public.pet_members;
create trigger pet_members_owner_contact after insert on public.pet_members
  for each row execute function public.pet_members_owner_contact();

-- ---------------------------------------------------------------------------
-- 5. Visit events: the suggestion message points to the one-tap accept
-- ---------------------------------------------------------------------------
create or replace function public.visit_events() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  pet_name text; clinic_name text; tz text; stamp text; who uuid;
  by_clinic boolean := coalesce(is_clinic_member(new.clinic_id), false);
  tokentxt text;
begin
  select name into pet_name from pets where id = new.pet_id;
  select name, coalesce(timezone, 'Asia/Karachi') into clinic_name, tz from clinics where id = new.clinic_id;
  clinic_name := coalesce(clinic_name, 'The clinic');
  pet_name := coalesce(pet_name, 'your pet');

  if tg_op = 'INSERT' then
    if new.status = 'requested' then
      for who in select user_id from pet_members where pet_id = new.pet_id loop
        perform push_notification(who, 'visit_requested', 'Visit request sent',
          'Your request for ' || pet_name || ' was sent to ' || clinic_name || '. It is not confirmed yet. The clinic will confirm it, suggest another time or let you know if it cannot be done.',
          new.pet_id, new.id, 'visit:' || new.id || ':requested');
      end loop;
      for who in select user_id from clinic_members where clinic_id = new.clinic_id loop
        perform push_notification(who, 'visit_request_in', 'New visit request',
          pet_name || coalesce(': ' || nullif(new.reason, ''), ''), new.pet_id, new.id, 'visit:' || new.id || ':requested');
      end loop;
    end if;
    return new;
  end if;

  -- Moved by the owner (a pending request or a confirmed visit goes back to "requested" for the new time).
  if new.status = 'requested' and new.requested_for is distinct from old.requested_for then
    stamp := to_char(new.requested_for at time zone tz, 'Dy DD Mon, HH12:MI AM');
    for who in select user_id from pet_members where pet_id = new.pet_id loop
      perform push_notification(who, 'visit_requested', 'New time requested',
        'You asked for ' || stamp || ' for ' || pet_name || '. It is not confirmed yet.',
        new.pet_id, new.id, 'visit:' || new.id || ':requested:' || extract(epoch from new.requested_for)::bigint);
    end loop;
    for who in select user_id from clinic_members where clinic_id = new.clinic_id loop
      perform push_notification(who, 'visit_request_in', 'Visit moved: needs confirming',
        pet_name || ' now asks for ' || stamp, new.pet_id, new.id, 'visit:' || new.id || ':requested:' || extract(epoch from new.requested_for)::bigint);
    end loop;
  end if;

  -- The clinic suggested another time.
  if new.status = 'requested' and new.suggested_for is not null and new.suggested_for is distinct from old.suggested_for then
    stamp := to_char(new.suggested_for at time zone tz, 'Dy DD Mon, HH12:MI AM');
    for who in select user_id from pet_members where pet_id = new.pet_id loop
      perform push_notification(who, 'visit_suggested', 'Another time suggested',
        clinic_name || ' suggests ' || stamp || ' for ' || pet_name || '.'
          || coalesce(' Note: ' || nullif(new.decision_reason, ''), '')
          || ' Open Visits to accept it in one tap or choose another time.',
        new.pet_id, new.id, 'visit:' || new.id || ':suggested:' || extract(epoch from new.suggested_for)::bigint);
    end loop;
  end if;

  if new.status is distinct from old.status then
    if new.status = 'confirmed' then
      stamp := to_char(new.confirmed_for at time zone tz, 'Dy DD Mon, HH12:MI AM');
      tokentxt := case when new.token is not null then ' Token A-' || lpad(new.token::text, 2, '0') || '.' else '' end;
      for who in select user_id from pet_members where pet_id = new.pet_id loop
        perform push_notification(who, 'visit_confirmed', 'Visit confirmed',
          pet_name || ' is booked at ' || clinic_name || ' on ' || stamp || '.' || tokentxt,
          new.pet_id, new.id, 'visit:' || new.id || ':confirmed:' || coalesce(extract(epoch from new.confirmed_for)::bigint::text, '0'));
      end loop;
    elsif new.status = 'cancelled' and old.status in ('requested', 'confirmed') then
      if by_clinic then
        for who in select user_id from pet_members where pet_id = new.pet_id loop
          perform push_notification(who,
            case when old.status = 'requested' then 'visit_declined' else 'visit_cancelled' end,
            case when old.status = 'requested' then 'Visit request declined' else 'Visit cancelled by the clinic' end,
            clinic_name || ' could not take the visit for ' || pet_name || '.' || coalesce(' Reason: ' || nullif(new.decision_reason, ''), '') || ' Please call the clinic or pick another time.',
            new.pet_id, new.id, 'visit:' || new.id || ':cancelled');
        end loop;
      else
        for who in select user_id from clinic_members where clinic_id = new.clinic_id loop
          perform push_notification(who, 'visit_cancelled_by_owner', 'Visit cancelled by the owner',
            pet_name || ' (' || coalesce(nullif(new.reason, ''), 'visit') || ')', new.pet_id, new.id, 'visit:' || new.id || ':cancelled');
        end loop;
      end if;
    end if;
  end if;
  return new;
end $$;
-- (the visits_events trigger from 0014 keeps pointing at this function)

-- Live updates for the doctor list (Row Level Security still limits each clinic to its own doctors).
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'clinic_doctors') then
    alter publication supabase_realtime add table public.clinic_doctors;
  end if;
end $$;

notify pgrst, 'reload schema';
