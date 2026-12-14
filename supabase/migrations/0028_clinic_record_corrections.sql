-- 0028: vets can correct the clinic's own records; staff cannot rewrite what a vet verified.
--
-- Before this, any member of a clinic that can see a pet (staff included) could rewrite a vet-verified medicine or
-- record (dose, title, dates) without re-verification, and a record's pet could be changed. Records the clinic wrote
-- could not be stopped or removed from the clinic app at all. This migration:
--   1. guard_clinic_records: a record never moves to another pet; on a vet-verified record, a clinic member who is not
--      a vet may change only the reminder switch. Updates made by other triggers (reminder sync) are not affected.
--   2. stop_clinic_medicine: a vet stops a medicine from a given day (it stays in the history as "stopped").
--   3. remove_clinic_record: a vet removes a record the clinic entered by mistake (medicine, vaccine, weight entry).
--      The audit trigger keeps a copy; a medicine the owner already logged doses for is stopped, not removed.
-- Additive only: no table, column or existing policy changes.

create or replace function public.guard_clinic_records()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_old jsonb;
  v_new jsonb;
begin
  -- Updates issued by other triggers (reminder sync on visit save) and by the service role are trusted.
  if auth.uid() is null or pg_trigger_depth() > 1 then
    return new;
  end if;
  if new.pet_id is distinct from old.pet_id then
    raise exception 'A record cannot be moved to another pet.' using errcode = '42501';
  end if;
  if old.provenance = 'clinic_verified' and not is_vet_for_pet(old.pet_id) and not is_pet_member(old.pet_id) then
    v_old := to_jsonb(old) - 'remind';
    v_new := to_jsonb(new) - 'remind';
    if v_new is distinct from v_old then
      raise exception 'Only a vet can change a record a vet verified.' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists care_items_guard_clinic on public.care_items;
create trigger care_items_guard_clinic before update on public.care_items
  for each row execute function public.guard_clinic_records();
drop trigger if exists health_entries_guard_clinic on public.health_entries;
create trigger health_entries_guard_clinic before update on public.health_entries
  for each row execute function public.guard_clinic_records();

-- A vet stops a medicine the clinic prescribed. It stays on the record as stopped from that day.
create or replace function public.stop_clinic_medicine(p_item uuid, p_on date default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  c care_items;
  v_on date := coalesce(p_on, current_date);
begin
  select * into c from care_items where id = p_item for update;
  if c.id is null or not clinic_can_see_pet(c.pet_id) then
    raise exception 'That medicine is not on a patient of your clinic.' using errcode = 'P0002';
  end if;
  if not is_vet_for_pet(c.pet_id) then
    raise exception 'Only a vet can stop a medicine.' using errcode = '42501';
  end if;
  if c.type <> 'medicine' or c.provenance not in ('clinic_verified', 'clinic_draft') then
    raise exception 'Only a medicine the clinic prescribed can be stopped here.' using errcode = '22023';
  end if;
  if v_on < c.created_at::date - 1 or v_on > current_date + 1 then
    raise exception 'Choose a stop date between the prescription date and today.' using errcode = '22023';
  end if;
  update care_items set active = false, stopped_on = v_on where id = c.id;
  return jsonb_build_object('id', c.id, 'stopped_on', v_on);
end $$;
revoke all on function public.stop_clinic_medicine(uuid, date) from public, anon;
grant execute on function public.stop_clinic_medicine(uuid, date) to authenticated;

-- A vet removes a record the clinic entered by mistake. p_kind: 'care' (a medicine) or 'entry' (vaccine, weight or
-- medicine history entry). Visit notes and documents have their own flows and are not removed here.
create or replace function public.remove_clinic_record(p_kind text, p_id uuid)
returns text
language plpgsql security definer set search_path = public as $$
declare
  c care_items;
  e health_entries;
begin
  if p_kind = 'care' then
    select * into c from care_items where id = p_id for update;
    if c.id is null or not clinic_can_see_pet(c.pet_id) then
      raise exception 'That record is not on a patient of your clinic.' using errcode = 'P0002';
    end if;
    if not is_vet_for_pet(c.pet_id) then
      raise exception 'Only a vet can remove a clinic record.' using errcode = '42501';
    end if;
    if c.type <> 'medicine' or c.provenance not in ('clinic_verified', 'clinic_draft') then
      raise exception 'Only a medicine the clinic prescribed can be removed here.' using errcode = '22023';
    end if;
    if exists (select 1 from dose_logs where care_item_id = c.id) then
      -- Doses were logged against it: keep the history, stop the medicine instead.
      update care_items set active = false, stopped_on = coalesce(stopped_on, current_date) where id = c.id;
      return 'stopped';
    end if;
    delete from care_items where id = c.id;
    return 'removed';
  elsif p_kind = 'entry' then
    select * into e from health_entries where id = p_id for update;
    if e.id is null or not clinic_can_see_pet(e.pet_id) then
      raise exception 'That record is not on a patient of your clinic.' using errcode = 'P0002';
    end if;
    if not is_vet_for_pet(e.pet_id) then
      raise exception 'Only a vet can remove a clinic record.' using errcode = '42501';
    end if;
    if e.kind not in ('vaccine', 'weight', 'medicine') or e.provenance not in ('clinic_verified', 'clinic_draft') then
      raise exception 'Only a vaccine, weight or medicine record the clinic entered can be removed here.' using errcode = '22023';
    end if;
    if e.kind = 'vaccine' and e.visit_id is not null then
      -- Its "vaccine due" reminder goes with it.
      perform upsert_visit_reminder(e.pet_id, e.visit_id, 'vaccine_due', lower(btrim(e.title)), null, null, null);
    end if;
    delete from health_entries where id = e.id;
    return 'removed';
  end if;
  raise exception 'Unknown record kind.' using errcode = '22023';
end $$;
revoke all on function public.remove_clinic_record(text, uuid) from public, anon;
grant execute on function public.remove_clinic_record(text, uuid) to authenticated;
