-- Scribe Stage B: Save and run pipelines.
-- The browser computes the plan with deterministic code (src/shared/pipelines); this RPC writes it atomically.
-- Vet saves are clinic_verified (verified_by stamped by trigger); staff saves are clinic_draft (awaiting vet).

alter table public.visits
  add column if not exists soap jsonb,
  add column if not exists transcript jsonb,
  add column if not exists scribe_session_id uuid references public.scribe_sessions on delete set null,
  add column if not exists verification text not null default 'verified' check (verification in ('verified', 'awaiting_vet')),
  add column if not exists verified_by uuid references auth.users,
  add column if not exists verified_at timestamptz;

alter table public.scribe_sessions add column if not exists saved_visit_id uuid references public.visits on delete set null;

create table if not exists public.test_orders (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets on delete cascade,
  visit_id uuid references public.visits on delete set null,
  clinic_id uuid not null references public.clinics on delete cascade,
  name text not null,
  notes text,
  status text not null default 'ordered' check (status in ('ordered', 'resulted', 'cancelled')),
  provenance text not null default 'clinic_draft' check (provenance in ('clinic_verified', 'clinic_draft')),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists test_orders_pet_idx on public.test_orders (pet_id, created_at desc);
alter table public.test_orders enable row level security;
create policy test_orders_read on public.test_orders for select to authenticated
  using (is_pet_member(pet_id) or is_clinic_member(clinic_id));
create policy test_orders_update on public.test_orders for update to authenticated
  using (is_clinic_member(clinic_id)) with check (is_clinic_member(clinic_id));

-- p = { session_id, pet_id?, new_pet?: {name, species, owner_name?, owner_phone?}, visit_id?, day,
--       plan: { purpose, weight_kg?, medicines[], vaccines[], tests[], allergies_add[], follow_up_on?,
--               summary: {en, ur, home_care_en[], home_care_ur[]}, soap, transcript } }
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
    insert into care_items (pet_id, visit_id, type, title, dose, instructions, rule, provenance)
    values (v_pet, v.id, 'medicine', m ->> 'name', m ->> 'dose', m ->> 'instructions',
            coalesce(m -> 'rule', '{"kind":"instruction"}'::jsonb), v_prov)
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

-- A vet confirms a staff draft: everything from that visit becomes clinic-verified.
create or replace function public.verify_visit(p_visit uuid)
returns public.visits
language plpgsql security definer set search_path = public as $$
declare v visits;
begin
  select * into v from visits where id = p_visit;
  if v.id is null or not exists (
      select 1 from clinic_members where clinic_id = v.clinic_id and user_id = auth.uid() and role = 'vet') then
    raise exception 'only a vet can verify';
  end if;
  update care_items set provenance = 'clinic_verified' where visit_id = p_visit and provenance = 'clinic_draft';
  update health_entries set provenance = 'clinic_verified' where visit_id = p_visit and provenance = 'clinic_draft';
  update test_orders set provenance = 'clinic_verified' where visit_id = p_visit and provenance = 'clinic_draft';
  update visits set verification = 'verified', verified_by = auth.uid(), verified_at = now()
  where id = p_visit returning * into v;
  return v;
end $$;

grant execute on function public.save_scribe_visit(jsonb), public.verify_visit(uuid) to authenticated;

-- Make the new functions visible to the API right away (otherwise: "could not find the function in the schema cache").
notify pgrst, 'reload schema';
