-- 0019: hardening.
--  1. Visit requests: an owner may request a visit only at a clinic the pet is linked to or has visited, or at a
--     clinic that accepts new patients (so a brand-new owner can still book the default clinic). A clinic may only
--     create visits for its own patients (before, any clinic member could insert a visit for any pet and the
--     access trigger would then grant that clinic the pet's whole record). Visits cannot be moved to another pet
--     or clinic afterwards.
--  2. Owner delete / revoke: pets (only while the clinic holds no records; otherwise the owner leaves the pet),
--     documents (uploader only, the file is removed after the record), owner-added health entries and medicines,
--     and share links. Clinic records stay protected: owners can neither delete nor edit them.
--  3. Deleting a visit retires the reminders it created (0017).
-- Safe to run more than once.

-- ------------------------------------------------------------------ 1. visit requests
alter table public.clinics add column if not exists accepts_new_patients boolean not null default false;
comment on column public.clinics.accepts_new_patients is
  'Owners whose pet is not yet linked to this clinic may request a visit here (the owner app''s default clinic must have this on).';
-- Existing real clinics keep accepting requests; the demo clinics only take their own demo patients.
update public.clinics set accepts_new_patients = true
where id::text not like '00000000-de30-4000-8000-%' and not accepts_new_patients;

create or replace function public.clinic_has_pet(p_pet uuid, p_clinic uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from pet_clinic_access where pet_id = p_pet and clinic_id = p_clinic and revoked_at is null)
      or exists (select 1 from pets where id = p_pet and clinic_id = p_clinic)
$$;

create or replace function public.owner_can_book(p_pet uuid, p_clinic uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from clinics where id = p_clinic) and (
       clinic_has_pet(p_pet, p_clinic)
    or exists (select 1 from visits where pet_id = p_pet and clinic_id = p_clinic)
    or exists (select 1 from clinics where id = p_clinic and accepts_new_patients))
$$;

drop policy if exists visits_insert on public.visits;
create policy visits_insert on public.visits for insert to authenticated with check (
  (is_pet_member(pet_id) and status = 'requested' and created_by = auth.uid() and owner_can_book(pet_id, clinic_id))
  or (is_clinic_member(clinic_id) and clinic_has_pet(pet_id, clinic_id))
);

create or replace function public.visits_keep_owner() returns trigger
language plpgsql as $$
begin
  if new.pet_id is distinct from old.pet_id or new.clinic_id is distinct from old.clinic_id then
    raise exception 'A visit cannot be moved to another pet or clinic.';
  end if;
  return new;
end $$;
drop trigger if exists visits_keep_owner on public.visits;
create trigger visits_keep_owner before update of pet_id, clinic_id on public.visits
  for each row execute function public.visits_keep_owner();

-- ------------------------------------------------------------------ 3. deleted visit -> its reminders retire
create or replace function public.visits_retire_reminders() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update care_items set active = false, stopped_on = current_date
  where visit_id = old.id and type in ('vaccine_due', 'follow_up') and active;
  return old;
end $$;
drop trigger if exists visits_retire_reminders on public.visits;
create trigger visits_retire_reminders before delete on public.visits
  for each row execute function public.visits_retire_reminders();

-- ------------------------------------------------------------------ 2a. clinic records are the clinic's
-- Owners could already not change provenance (stamp_verification); now they cannot edit clinic rows at all.
create or replace function public.protect_clinic_rows() returns trigger
language plpgsql as $$
begin
  if old.provenance in ('clinic_verified', 'clinic_draft') and auth.uid() is not null and not clinic_can_see_pet(old.pet_id) then
    raise exception 'This record was written by the clinic. Please ask the clinic to change it.';
  end if;
  return new;
end $$;
drop trigger if exists health_entries_protect_clinic on public.health_entries;
create trigger health_entries_protect_clinic before update on public.health_entries
  for each row execute function public.protect_clinic_rows();
drop trigger if exists care_items_protect_clinic on public.care_items;
create trigger care_items_protect_clinic before update on public.care_items
  for each row execute function public.protect_clinic_rows();

-- ------------------------------------------------------------------ 2b. owner-added entries and medicines
drop policy if exists health_entries_delete on public.health_entries;
create policy health_entries_delete on public.health_entries for delete to authenticated
  using (is_pet_member(pet_id) and provenance in ('owner_added', 'from_document'));
drop policy if exists care_items_delete on public.care_items;
create policy care_items_delete on public.care_items for delete to authenticated
  using (is_pet_member(pet_id) and provenance in ('owner_added', 'from_document'));

-- ------------------------------------------------------------------ 2c. share links
-- The pet's owner can revoke any link to the pet's records; a household member can revoke the links they made.
drop policy if exists share_links_delete on public.share_links;
create policy share_links_delete on public.share_links for delete to authenticated
  using (is_pet_owner(pet_id) or (created_by = auth.uid() and is_pet_member(pet_id)));

-- ------------------------------------------------------------------ 2d. documents
-- Uploads made before 0017 have no uploader recorded: take it from Storage (who uploaded the file).
update public.documents d set created_by = o.owner_id::uuid
from storage.objects o
where d.created_by is null and o.bucket_id = 'documents' and o.name = d.storage_path
  and o.owner_id ~ '^[0-9a-f-]{36}$' and exists (select 1 from auth.users u where u.id = o.owner_id::uuid);

drop policy if exists documents_delete on public.documents;
create policy documents_delete on public.documents for delete to authenticated using (
  created_by = auth.uid() and (
    (uploaded_by = 'owner' and is_pet_member(pet_id)) or (uploaded_by = 'clinic' and clinic_can_see_pet(pet_id)))
);

-- Remove an upload and what points at it. Returns the Storage path; the app then removes the file itself
-- (Storage files can only be deleted through the Storage API).
create or replace function public.delete_document(p_doc uuid) returns text
language plpgsql security definer set search_path = public as $$
declare d documents;
begin
  select * into d from documents where id = p_doc;
  if d.id is null or d.created_by is distinct from auth.uid() or not (
       (d.uploaded_by = 'owner' and is_pet_member(d.pet_id)) or (d.uploaded_by = 'clinic' and clinic_can_see_pet(d.pet_id))) then
    raise exception 'Only the person who uploaded this document can delete it.';
  end if;
  if d.uploaded_by = 'owner' and exists (
       select 1 from health_entries where document_id = p_doc and provenance in ('clinic_verified', 'clinic_draft')) then
    raise exception 'The clinic has added this document to the medical record. Please ask the clinic to remove it.';
  end if;
  update test_orders set result_document_id = null, status = 'ordered', resulted_at = null where result_document_id = p_doc;
  delete from health_entries where document_id = p_doc;
  delete from documents where id = p_doc;
  return d.storage_path;
end $$;
revoke all on function public.delete_document(uuid) from public, anon;
grant execute on function public.delete_document(uuid) to authenticated;

-- The file itself: only its uploader, and only once no document record points at it any more.
drop policy if exists documents_objects_delete on storage.objects;
create policy documents_objects_delete on storage.objects for delete to authenticated using (
  bucket_id = 'documents' and owner_id = auth.uid()::text
  and not exists (select 1 from public.documents d where d.storage_path = storage.objects.name)
);

-- ------------------------------------------------------------------ 2e. pets
-- A pet can be deleted by its owner only while the clinic holds no records for it (medical records are kept).
create or replace function public.pet_has_clinic_records(p_pet uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from pets where id = p_pet and clinic_id is not null)
      or exists (select 1 from visits where pet_id = p_pet and status in ('checked_in', 'in_room', 'done'))
      or exists (select 1 from health_entries where pet_id = p_pet and provenance in ('clinic_verified', 'clinic_draft'))
      or exists (select 1 from care_items where pet_id = p_pet and provenance in ('clinic_verified', 'clinic_draft'))
      or exists (select 1 from documents where pet_id = p_pet and uploaded_by = 'clinic')
      or exists (select 1 from test_orders where pet_id = p_pet)
      or exists (select 1 from scribe_sessions where pet_id = p_pet)
$$;

drop policy if exists pets_delete on public.pets;
create policy pets_delete on public.pets for delete to authenticated
  using (is_pet_owner(id) and not pet_has_clinic_records(id));

-- What "Remove pet" does in the owner app: delete it when allowed, otherwise leave it (the clinic keeps its record).
-- Returns {"result": "deleted" | "left", "paths": [files the app should remove from Storage]}.
create or replace function public.owner_remove_pet(p_pet uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_paths jsonb;
begin
  if not is_pet_member(p_pet) then raise exception 'not allowed'; end if;
  if is_pet_owner(p_pet) and not pet_has_clinic_records(p_pet) then
    select coalesce(jsonb_agg(storage_path), '[]'::jsonb) into v_paths from documents where pet_id = p_pet and created_by = auth.uid();
    delete from pets where id = p_pet;
    return jsonb_build_object('result', 'deleted', 'paths', v_paths);
  end if;
  delete from pet_members where pet_id = p_pet and user_id = auth.uid();
  return jsonb_build_object('result', 'left', 'paths', '[]'::jsonb);
end $$;
revoke all on function public.owner_remove_pet(uuid) from public, anon;
grant execute on function public.owner_remove_pet(uuid) to authenticated;
