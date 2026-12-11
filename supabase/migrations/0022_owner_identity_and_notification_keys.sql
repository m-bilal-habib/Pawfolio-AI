-- 0022: keep owner-account pets and clinic walk-ins apart, and stop one account's two roles swallowing a notification.
--
-- 1. apply_pet_identity() filled blank owner fields from whatever was heard in a consultation. When the vet linked
--    a consultation to a pet that an owner added in the owner app (owner_linked, blank owner_name/phone on the clinic
--    side), another person's name and phone were written onto that owner's pet ("Bruno" / "Saleem").
--    For owner-linked pets the owner's account is the identity: owner name, phone and WhatsApp are never filled
--    from a consultation. The clinic can still edit them on purpose in the patient form.
--
-- 2. Notifications are unique per (user, dedupe_key), and the owner's and the clinic's notice for the same visit
--    event used the same key. An account that is both the pet's owner and a member of the clinic (a vet testing,
--    or a vet booking their own pet) silently lost the clinic notice. The key now includes the kind.

create or replace function public.apply_pet_identity(p_pet uuid, p_identity jsonb)
returns public.pets
language plpgsql security definer set search_path = public as $$
declare
  r pets;
  v_linked boolean;
begin
  if not clinic_can_see_pet(p_pet) then raise exception 'not allowed'; end if;
  select owner_linked into v_linked from pets where id = p_pet;
  update pets set
    breed = coalesce(nullif(breed, ''), nullif(p_identity ->> 'breed', '')),
    sex = coalesce(sex, case when lower(p_identity ->> 'sex') in ('male', 'female') then lower(p_identity ->> 'sex') end),
    dob_is_approx = case when birth_date is null and nullif(p_identity ->> 'birth_date', '') is not null
                         then coalesce((p_identity ->> 'dob_is_approx')::boolean, true) else dob_is_approx end,
    birth_date = coalesce(birth_date, nullif(p_identity ->> 'birth_date', '')::date),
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

create or replace function public.push_notification(
  p_user uuid, p_kind text, p_title text, p_body text, p_pet uuid, p_visit uuid, p_key text
) returns void language sql security definer set search_path = public as $$
  insert into notifications (user_id, kind, title, body, pet_id, visit_id, dedupe_key)
  values (p_user, p_kind, p_title, p_body, p_pet, p_visit, p_kind || ':' || p_key)
  on conflict (user_id, dedupe_key) do nothing;
$$;
revoke all on function public.push_notification(uuid, text, text, text, uuid, uuid, text) from public, anon, authenticated;

notify pgrst, 'reload schema';
