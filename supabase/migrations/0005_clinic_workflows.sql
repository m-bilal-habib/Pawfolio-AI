-- Slice 0 gap migration: explicit clinic access, profiles, vet-only verification with a staff draft state,
-- AI run log/cache, and Realtime for the live queue. Additive and re-runnable where practical.

-- ---------------------------------------------------------------------------
-- profiles (display name + phone for every signed-in user)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text,
  phone text,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy profiles_self on public.profiles for all to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, split_part(coalesce(new.email, ''), '@', 1))
  on conflict do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

insert into public.profiles (id, display_name)
select id, split_part(coalesce(email, ''), '@', 1) from auth.users
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- pet_clinic_access: which clinic may see which pet. Owners can revoke.
-- ---------------------------------------------------------------------------
create table if not exists public.pet_clinic_access (
  pet_id uuid not null references public.pets on delete cascade,
  clinic_id uuid not null references public.clinics on delete cascade,
  source text not null check (source in ('clinic_created', 'owner_share', 'visit')),
  granted_by uuid default auth.uid(),
  granted_at timestamptz not null default now(),
  revoked_at timestamptz,
  primary key (pet_id, clinic_id)
);
alter table public.pet_clinic_access enable row level security;

insert into public.pet_clinic_access (pet_id, clinic_id, source)
select id, clinic_id, 'clinic_created' from public.pets where clinic_id is not null
on conflict do nothing;
insert into public.pet_clinic_access (pet_id, clinic_id, source)
select distinct pet_id, clinic_id, 'visit' from public.visits
on conflict do nothing;

create policy pca_read on public.pet_clinic_access for select to authenticated
  using (is_pet_member(pet_id) or is_clinic_member(clinic_id));
-- Only owners change access directly (revoke). Grants happen in triggers and add_pet_to_clinic().
create policy pca_owner_update on public.pet_clinic_access for update to authenticated
  using (is_pet_owner(pet_id)) with check (is_pet_owner(pet_id));

create or replace function public.grant_clinic_access() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'pets' then
    if new.clinic_id is not null then
      insert into pet_clinic_access (pet_id, clinic_id, source) values (new.id, new.clinic_id, 'clinic_created')
      on conflict do nothing;
    end if;
  else
    -- An owner booking a visit grants that clinic access (re-grants after a revoke).
    insert into pet_clinic_access (pet_id, clinic_id, source) values (new.pet_id, new.clinic_id, 'visit')
    on conflict (pet_id, clinic_id) do update set revoked_at = null;
  end if;
  return new;
end $$;
create trigger pets_grant_access after insert on public.pets for each row execute function public.grant_clinic_access();
create trigger visits_grant_access after insert on public.visits for each row execute function public.grant_clinic_access();

-- "Add to my clinic": a clinic member accepts an owner's share link and keeps access.
create or replace function public.add_pet_to_clinic(p_token text, p_clinic uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare l share_links;
begin
  if not is_clinic_member(p_clinic) then raise exception 'not a member of this clinic'; end if;
  select * into l from share_links where token = p_token and kind = 'share' and expires_at > now();
  if l.id is null then raise exception 'link expired or not valid'; end if;
  insert into pet_clinic_access (pet_id, clinic_id, source) values (l.pet_id, p_clinic, 'owner_share')
  on conflict (pet_id, clinic_id) do update set revoked_at = null;
  return l.pet_id;
end $$;
grant execute on function public.add_pet_to_clinic(text, uuid) to authenticated;

-- Access helpers now read pet_clinic_access (revoked rows do not count).
create or replace function public.clinic_can_see_pet(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from pet_clinic_access a
    join clinic_members cm on cm.clinic_id = a.clinic_id and cm.user_id = auth.uid()
    where a.pet_id = p and a.revoked_at is null)
$$;
create or replace function public.is_vet_for_pet(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from pet_clinic_access a
    join clinic_members cm on cm.clinic_id = a.clinic_id and cm.user_id = auth.uid() and cm.role = 'vet'
    where a.pet_id = p and a.revoked_at is null)
$$;

-- ---------------------------------------------------------------------------
-- Provenance: add "clinic_draft" (Clinic, awaiting vet). Only a vet can write clinic_verified,
-- and verified_by / verified_at are stamped by the database, never by the client.
-- ---------------------------------------------------------------------------
alter table public.care_items drop constraint if exists care_items_provenance_check;
alter table public.health_entries drop constraint if exists health_entries_provenance_check;
alter table public.care_items add constraint care_items_provenance_check
  check (provenance in ('clinic_verified', 'clinic_draft', 'from_document', 'owner_added'));
alter table public.health_entries add constraint health_entries_provenance_check
  check (provenance in ('clinic_verified', 'clinic_draft', 'from_document', 'owner_added'));
alter table public.care_items add column if not exists verified_by uuid references auth.users, add column if not exists verified_at timestamptz;
alter table public.health_entries add column if not exists verified_by uuid references auth.users, add column if not exists verified_at timestamptz;

create or replace function public.stamp_verification() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.provenance = 'clinic_verified' and (tg_op = 'INSERT' or old.provenance is distinct from new.provenance) then
    if not is_vet_for_pet(new.pet_id) then raise exception 'only a vet can verify'; end if;
    new.verified_by := auth.uid();
    new.verified_at := now();
  elsif tg_op = 'UPDATE' and new.provenance is distinct from old.provenance and not is_vet_for_pet(new.pet_id) then
    raise exception 'only a vet can change provenance';
  end if;
  return new;
end $$;
drop trigger if exists care_items_guard on public.care_items;
drop trigger if exists health_entries_guard on public.health_entries;
create trigger care_items_verify before insert or update on public.care_items for each row execute function public.stamp_verification();
create trigger health_entries_verify before insert or update on public.health_entries for each row execute function public.stamp_verification();

-- Staff may prepare clinic_draft rows for patients of their clinic; vets may write anything.
drop policy if exists care_items_insert on public.care_items;
create policy care_items_insert on public.care_items for insert to authenticated
  with check (
    (is_pet_member(pet_id) and provenance in ('owner_added', 'from_document'))
    or (clinic_can_see_pet(pet_id) and provenance = 'clinic_draft')
    or is_vet_for_pet(pet_id));
drop policy if exists health_entries_insert on public.health_entries;
create policy health_entries_insert on public.health_entries for insert to authenticated
  with check (
    (is_pet_member(pet_id) and provenance in ('owner_added', 'from_document'))
    or (clinic_can_see_pet(pet_id) and provenance = 'clinic_draft')
    or is_vet_for_pet(pet_id));
drop policy if exists care_items_update on public.care_items;
create policy care_items_update on public.care_items for update to authenticated
  using (is_pet_member(pet_id) or clinic_can_see_pet(pet_id));
drop policy if exists health_entries_update on public.health_entries;
create policy health_entries_update on public.health_entries for update to authenticated
  using (is_pet_member(pet_id) or clinic_can_see_pet(pet_id));

-- ---------------------------------------------------------------------------
-- ai_runs: every AI call is logged; summaries are cached here per pet.
-- ---------------------------------------------------------------------------
create table if not exists public.ai_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users,
  pet_id uuid references public.pets on delete cascade,
  kind text not null check (kind in ('capture', 'ask', 'summary')),
  model text,
  status text not null check (status in ('ok', 'error')),
  output jsonb,
  error text,
  created_at timestamptz not null default now()
);
create index if not exists ai_runs_pet_kind_idx on public.ai_runs (pet_id, kind, created_at desc);
alter table public.ai_runs enable row level security;
create policy ai_runs_read on public.ai_runs for select to authenticated
  using (pet_id is not null and (is_pet_member(pet_id) or clinic_can_see_pet(pet_id)));
create policy ai_runs_insert on public.ai_runs for insert to authenticated
  with check (user_id = auth.uid() and pet_id is not null and (is_pet_member(pet_id) or clinic_can_see_pet(pet_id)));

-- ---------------------------------------------------------------------------
-- Realtime: the owner's token screen and the clinic queue update live (RLS still applies).
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'visits') then
    alter publication supabase_realtime add table public.visits;
  end if;
end $$;
