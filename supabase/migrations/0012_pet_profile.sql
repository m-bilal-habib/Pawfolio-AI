-- Living Patient Hub: richer pet identity, a safety guard on allergies, identity that fills itself in
-- from the scribe without ever overwriting, and a claimable passport link for clinic-held pets.

alter table public.pets
  add column if not exists neutered boolean,
  add column if not exists color_markings text,
  add column if not exists conditions text[] not null default '{}',
  add column if not exists owner_whatsapp text,
  add column if not exists dob_is_approx boolean not null default false,
  add column if not exists allergies_reviewed_at timestamptz,
  add column if not exists identity_source text;

alter table public.pets drop constraint if exists pets_identity_source_check;
alter table public.pets add constraint pets_identity_source_check
  check (identity_source is null or identity_source in ('scribe', 'quick_visit', 'slip', 'walk_in', 'owner'));

-- More species than dog and cat.
alter table public.pets drop constraint if exists pets_species_check;
alter table public.pets add constraint pets_species_check check (species in ('dog', 'cat', 'bird', 'rabbit', 'other'));

-- Only a vet (for clinic patients) or the owner may change allergies or chronic conditions.
create or replace function public.guard_pet_safety() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.allergies is distinct from old.allergies
      or new.conditions is distinct from old.conditions
      or new.allergies_reviewed_at is distinct from old.allergies_reviewed_at)
     and not (is_vet_for_pet(old.id) or is_pet_owner(old.id)) then
    raise exception 'only a vet or the owner can change allergies or conditions';
  end if;
  return new;
end $$;
drop trigger if exists pets_safety_guard on public.pets;
create trigger pets_safety_guard before update on public.pets for each row execute function public.guard_pet_safety();

-- Identity edits are auditable like visits and care items.
drop trigger if exists audit_pets on public.pets;
create trigger audit_pets after insert or update or delete on public.pets for each row execute function public.audit_row();

-- Fill blanks only: what the scribe hears can add to a profile but never overwrites what is already there.
-- p_identity = { breed, sex, birth_date, dob_is_approx, neutered, color_markings, owner_name, owner_phone,
--                owner_whatsapp, microchip, source }
create or replace function public.apply_pet_identity(p_pet uuid, p_identity jsonb)
returns public.pets
language plpgsql security definer set search_path = public as $$
declare r pets;
begin
  if not clinic_can_see_pet(p_pet) then raise exception 'not allowed'; end if;
  update pets set
    breed = coalesce(nullif(breed, ''), nullif(p_identity ->> 'breed', '')),
    sex = coalesce(sex, case when lower(p_identity ->> 'sex') in ('male', 'female') then lower(p_identity ->> 'sex') end),
    dob_is_approx = case when birth_date is null and nullif(p_identity ->> 'birth_date', '') is not null
                         then coalesce((p_identity ->> 'dob_is_approx')::boolean, true) else dob_is_approx end,
    birth_date = coalesce(birth_date, nullif(p_identity ->> 'birth_date', '')::date),
    neutered = coalesce(neutered, (p_identity ->> 'neutered')::boolean),
    color_markings = coalesce(nullif(color_markings, ''), nullif(p_identity ->> 'color_markings', '')),
    owner_name = coalesce(nullif(owner_name, ''), nullif(p_identity ->> 'owner_name', '')),
    owner_phone = coalesce(nullif(owner_phone, ''), nullif(p_identity ->> 'owner_phone', '')),
    owner_whatsapp = coalesce(nullif(owner_whatsapp, ''), nullif(p_identity ->> 'owner_whatsapp', '')),
    microchip = coalesce(nullif(microchip, ''), nullif(p_identity ->> 'microchip', '')),
    identity_source = coalesce(identity_source, nullif(p_identity ->> 'source', ''))
  where id = p_pet
  returning * into r;
  return r;
end $$;

-- One-tap passport for a clinic-held pet: the owner opens the link, signs in, and the profile is theirs. No retyping.
create or replace function public.create_passport(p_pet uuid) returns text
language plpgsql security definer set search_path = public as $$
declare t text;
begin
  if not clinic_can_see_pet(p_pet) then raise exception 'not allowed'; end if;
  insert into share_links (pet_id, kind, claimable, expires_at, created_by)
  values (p_pet, 'handoff', true, now() + interval '90 days', auth.uid())
  returning token into t;
  return t;
end $$;

grant execute on function public.apply_pet_identity(uuid, jsonb), public.create_passport(uuid) to authenticated;

notify pgrst, 'reload schema';
