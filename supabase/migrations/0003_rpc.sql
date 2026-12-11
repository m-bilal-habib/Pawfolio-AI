-- RPCs. Dose schedules come from code (care-engine); the database only stores rules and logs.

-- Idempotent, attributed dose log: a second tap returns the existing row.
create or replace function public.log_dose(p_care_item uuid, p_scheduled timestamptz, p_status text)
returns public.dose_logs
language plpgsql security definer set search_path = public as $$
declare v_pet uuid; v_name text; r dose_logs;
begin
  if p_status not in ('given', 'skipped') then raise exception 'bad status'; end if;
  select pet_id into v_pet from care_items where id = p_care_item;
  if v_pet is null or not (is_pet_member(v_pet) or clinic_can_see_pet(v_pet)) then
    raise exception 'not allowed';
  end if;
  select display_name into v_name from pet_members where pet_id = v_pet and user_id = auth.uid();
  insert into dose_logs (care_item_id, scheduled_for, status, logged_by, logged_by_name)
  values (p_care_item, p_scheduled, p_status, auth.uid(), coalesce(v_name, 'Clinic'))
  on conflict (care_item_id, scheduled_for) do nothing;
  select * into r from dose_logs where care_item_id = p_care_item and scheduled_for = p_scheduled;
  return r;
end $$;

-- Clinic status flow. Tokens are per clinic per day, assigned on first confirm.
create or replace function public.set_visit_status(p_visit uuid, p_status text)
returns public.visits
language plpgsql security definer set search_path = public as $$
declare v visits;
begin
  select * into v from visits where id = p_visit;
  if v.id is null or not is_clinic_member(v.clinic_id) then raise exception 'not allowed'; end if;
  if p_status not in ('requested', 'confirmed', 'checked_in', 'in_room', 'done', 'cancelled') then
    raise exception 'bad status';
  end if;
  if p_status = 'confirmed' and v.token is null then
    update visits set token = (select coalesce(max(token), 0) + 1 from visits
                               where clinic_id = v.clinic_id and token_day = current_date),
                      token_day = current_date
    where id = p_visit;
  end if;
  update visits set status = p_status where id = p_visit returning * into v;
  return v;
end $$;

-- Owner's place in the clinic queue (other owners' visits stay hidden by RLS).
create or replace function public.queue_position(p_visit uuid) returns integer
language plpgsql stable security definer set search_path = public as $$
declare v visits;
begin
  select * into v from visits where id = p_visit;
  if v.id is null or not (is_pet_member(v.pet_id) or is_clinic_member(v.clinic_id)) then return null; end if;
  if v.token is null or v.status not in ('confirmed', 'checked_in', 'in_room') then return null; end if;
  return (select count(*) from visits
          where clinic_id = v.clinic_id and token_day = v.token_day
            and status in ('confirmed', 'checked_in', 'in_room') and token <= v.token);
end $$;

-- Save & Send: one call writes everything for a visit. Vets only.
-- p = { pet_id, clinic_id, visit_id?, day, draft: { whatHappened, homeCare[], medicines[{name,dose,frequency,durationDays,rule}],
--       vaccines[{name,dueOn}], weightKg, nextVisitOn } }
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
    insert into care_items (pet_id, visit_id, type, title, dose, rule, provenance)
    values (v_pet, v_visit.id, 'medicine', m ->> 'name', m ->> 'dose',
            coalesce(m -> 'rule', '{"kind":"instruction"}'::jsonb), 'clinic_verified')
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

-- Account-free WhatsApp handoff: returns a token for /share/<token>. Claimable by the owner later.
create or replace function public.create_handoff(p_visit uuid) returns text
language plpgsql security definer set search_path = public as $$
declare v visits; t text;
begin
  select * into v from visits where id = p_visit;
  if v.id is null or not is_clinic_member(v.clinic_id) then raise exception 'not allowed'; end if;
  insert into share_links (pet_id, visit_id, kind, claimable, expires_at, created_by)
  values (v.pet_id, v.id, 'handoff', true, now() + interval '30 days', auth.uid())
  returning token into t;
  return t;
end $$;

-- Read-only view behind a share or handoff link. Works without an account.
create or replace function public.shared_pet_view(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare l share_links;
begin
  select * into l from share_links where token = p_token and kind in ('share', 'handoff') and expires_at > now();
  if l.id is null then return null; end if;
  return jsonb_build_object(
    'kind', l.kind,
    'claimable', l.claimable,
    'expiresAt', l.expires_at,
    'pet', (select to_jsonb(p) - 'created_by' - 'clinic_id' from pets p where p.id = l.pet_id),
    'visit', (select to_jsonb(v) - 'created_by' from visits v where v.id = l.visit_id),
    'entries', (select coalesce(jsonb_agg(to_jsonb(e) - 'created_by' order by e.occurred_on desc), '[]'::jsonb)
                from health_entries e where e.pet_id = l.pet_id),
    'care', (select coalesce(jsonb_agg(to_jsonb(c) - 'created_by'), '[]'::jsonb)
             from care_items c where c.pet_id = l.pet_id and c.active),
    'weights', (select coalesce(jsonb_agg(to_jsonb(w) - 'id' order by w.date), '[]'::jsonb)
                from weights w where w.pet_id = l.pet_id)
  );
end $$;

-- Owner opens a handoff link, signs in, and keeps the pet.
create or replace function public.claim_pet_by_token(p_token text) returns uuid
language plpgsql security definer set search_path = public as $$
declare l share_links; v_name text;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  select * into l from share_links where token = p_token and claimable and expires_at > now();
  if l.id is null then raise exception 'link expired or not claimable'; end if;
  select coalesce(split_part(email, '@', 1), 'Owner') into v_name from auth.users where id = auth.uid();
  insert into pet_members (pet_id, user_id, role, display_name)
  values (l.pet_id, auth.uid(), 'owner', coalesce(v_name, 'Owner'))
  on conflict do nothing;
  return l.pet_id;
end $$;

-- Calendar feed (ICS) data for a private token. The Edge Function turns it into events.
create or replace function public.calendar_feed(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare l share_links;
begin
  select * into l from share_links where token = p_token and kind = 'calendar' and expires_at > now();
  if l.id is null then return null; end if;
  return jsonb_build_object(
    'petName', (select name from pets where id = l.pet_id),
    'care', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'title', c.title, 'dose', c.dose,
                       'rule', c.rule, 'active', c.active, 'remind', c.remind, 'stoppedOn', c.stopped_on)), '[]'::jsonb)
             from care_items c where c.pet_id = l.pet_id and c.active and c.remind),
    'visits', (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'reason', v.reason,
                       'confirmedFor', v.confirmed_for, 'nextVisitOn', v.summary ->> 'nextVisitOn')), '[]'::jsonb)
               from visits v where v.pet_id = l.pet_id and v.status <> 'cancelled'),
    'vaccines', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'title', e.title, 'dueOn', e.due_on)), '[]'::jsonb)
                 from health_entries e where e.pet_id = l.pet_id and e.kind = 'vaccine' and e.due_on is not null)
  );
end $$;

revoke all on function public.shared_pet_view(text), public.calendar_feed(text) from public;
grant execute on function public.shared_pet_view(text), public.calendar_feed(text) to anon, authenticated;
grant execute on function public.log_dose(uuid, timestamptz, text), public.set_visit_status(uuid, text),
  public.queue_position(uuid), public.save_visit(jsonb), public.create_handoff(uuid),
  public.claim_pet_by_token(text) to authenticated;
