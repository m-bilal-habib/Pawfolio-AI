-- Row Level Security. Three helper families keep the policies short.
-- Helpers are SECURITY DEFINER so they read membership tables without recursive policy checks.

create or replace function public.is_pet_member(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from pet_members where pet_id = p and user_id = auth.uid())
$$;

create or replace function public.is_pet_owner(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from pet_members where pet_id = p and user_id = auth.uid() and role = 'owner')
$$;

create or replace function public.is_clinic_member(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from clinic_members where clinic_id = c and user_id = auth.uid())
$$;

-- A clinic sees a pet once it has a visit for it or registered it.
create or replace function public.clinic_can_see_pet(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from clinic_members cm
    where cm.user_id = auth.uid()
      and (exists (select 1 from visits v where v.pet_id = p and v.clinic_id = cm.clinic_id)
        or exists (select 1 from pets x where x.id = p and x.clinic_id = cm.clinic_id))
  )
$$;

create or replace function public.is_vet_for_pet(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from clinic_members cm
    where cm.user_id = auth.uid() and cm.role = 'vet'
      and (exists (select 1 from visits v where v.pet_id = p and v.clinic_id = cm.clinic_id)
        or exists (select 1 from pets x where x.id = p and x.clinic_id = cm.clinic_id))
  )
$$;

alter table public.clinics enable row level security;
alter table public.clinic_members enable row level security;
alter table public.pets enable row level security;
alter table public.pet_members enable row level security;
alter table public.visits enable row level security;
alter table public.care_items enable row level security;
alter table public.dose_logs enable row level security;
alter table public.documents enable row level security;
alter table public.health_entries enable row level security;
alter table public.weights enable row level security;
alter table public.share_links enable row level security;
alter table public.audit_log enable row level security; -- no policies: service role only

-- clinics: a directory any signed-in user can read (owners pick where to book)
create policy clinics_read on public.clinics for select to authenticated using (true);
create policy clinic_members_read on public.clinic_members for select to authenticated using (user_id = auth.uid());

-- pets
create policy pets_read on public.pets for select to authenticated
  using (is_pet_member(id) or clinic_can_see_pet(id) or created_by = auth.uid());
create policy pets_insert on public.pets for insert to authenticated with check (created_by = auth.uid());
create policy pets_update on public.pets for update to authenticated
  using (is_pet_member(id) or clinic_can_see_pet(id));

create policy pet_members_read on public.pet_members for select to authenticated
  using (user_id = auth.uid() or is_pet_member(pet_id));
create policy pet_members_insert on public.pet_members for insert to authenticated
  with check (
    (user_id = auth.uid() and exists (select 1 from pets where id = pet_id and created_by = auth.uid()))
    or is_pet_owner(pet_id)
  );
create policy pet_members_delete on public.pet_members for delete to authenticated using (is_pet_owner(pet_id));

-- visits: owners can only request; the clinic runs the status flow
create policy visits_read on public.visits for select to authenticated
  using (is_pet_member(pet_id) or is_clinic_member(clinic_id));
create policy visits_insert on public.visits for insert to authenticated
  with check (
    (is_pet_member(pet_id) and status = 'requested' and created_by = auth.uid())
    or is_clinic_member(clinic_id)
  );
create policy visits_update on public.visits for update to authenticated
  using (is_clinic_member(clinic_id)) with check (is_clinic_member(clinic_id));

-- care_items and health_entries: owners write owner_added / from_document; vets write clinic_verified
create policy care_items_read on public.care_items for select to authenticated
  using (is_pet_member(pet_id) or clinic_can_see_pet(pet_id));
create policy care_items_insert on public.care_items for insert to authenticated
  with check ((is_pet_member(pet_id) and provenance <> 'clinic_verified') or is_vet_for_pet(pet_id));
create policy care_items_update on public.care_items for update to authenticated
  using (is_pet_member(pet_id) or is_vet_for_pet(pet_id));

create policy health_entries_read on public.health_entries for select to authenticated
  using (is_pet_member(pet_id) or clinic_can_see_pet(pet_id));
create policy health_entries_insert on public.health_entries for insert to authenticated
  with check ((is_pet_member(pet_id) and provenance <> 'clinic_verified') or is_vet_for_pet(pet_id));
create policy health_entries_update on public.health_entries for update to authenticated
  using (is_pet_member(pet_id) or is_vet_for_pet(pet_id));

-- only a vet may change provenance (owner edits never upgrade a record to clinic-verified)
create or replace function public.guard_provenance() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.provenance is distinct from old.provenance and not is_vet_for_pet(new.pet_id) then
    raise exception 'only a vet can change provenance';
  end if;
  return new;
end $$;
create trigger care_items_guard before update on public.care_items for each row execute function public.guard_provenance();
create trigger health_entries_guard before update on public.health_entries for each row execute function public.guard_provenance();

create policy weights_read on public.weights for select to authenticated
  using (is_pet_member(pet_id) or clinic_can_see_pet(pet_id));
create policy weights_insert on public.weights for insert to authenticated
  with check (is_pet_member(pet_id) or is_vet_for_pet(pet_id));

create policy documents_read on public.documents for select to authenticated
  using (is_pet_member(pet_id) or clinic_can_see_pet(pet_id));
create policy documents_insert on public.documents for insert to authenticated
  with check (
    (uploaded_by = 'owner' and is_pet_member(pet_id))
    or (uploaded_by = 'clinic' and clinic_can_see_pet(pet_id))
  );

-- dose logs are written only through log_dose() (idempotent, attributed)
create policy dose_logs_read on public.dose_logs for select to authenticated
  using (exists (select 1 from care_items c
                 where c.id = care_item_id and (is_pet_member(c.pet_id) or clinic_can_see_pet(c.pet_id))));

create policy share_links_read on public.share_links for select to authenticated using (is_pet_member(pet_id));
create policy share_links_insert on public.share_links for insert to authenticated
  with check (is_pet_member(pet_id) and kind in ('share', 'calendar') and claimable = false and created_by = auth.uid());
