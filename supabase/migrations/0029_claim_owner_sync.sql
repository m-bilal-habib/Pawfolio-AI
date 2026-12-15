-- 0029: a reliable "keep this record in my Pawfolio app" claim from the clinic's WhatsApp link.
--
-- Before this, claim_pet_by_token added the caller as an owner of any pet whose link they had, even when another
-- account already owned it, left the link usable after the claim, and copied none of the owner details the clinic had
-- already recorded, so a new owner typed them again. This migration:
--   1. claim_preview(token): the pet's name and the clinic's name for the sign-in page's banner, without signing in.
--      Nothing else about the pet is returned.
--   2. claim_pet_by_token(token), same signature:
--        - the pet's existing owner claiming again gets the pet back (idempotent), even after the link was used;
--        - an expired, unknown or already used link is refused with a plain message;
--        - a pet another account already owns is refused (the clinic re-links it if the family needs it);
--        - on success the caller becomes the pet's owner, the link is used up, and the owner name, phone and WhatsApp
--          the clinic recorded fill the caller's empty profile. The profile is not marked confirmed: the owner app
--          shows those details pre-filled once, to confirm with one tap. A profile the owner already confirmed is
--          never overwritten.
-- The pet's owner_linked flag (clinic "Claimed by owner") is set by the existing pet_members trigger, and pets is in the
-- realtime publication, so the clinic sees the change live.

create or replace function public.claim_preview(p_token text)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'petName', p.name,
    'clinicName', c.name,
    'claimable', l.claimable and l.expires_at > now()
  )
  from share_links l
  join pets p on p.id = l.pet_id
  left join clinics c on c.id = p.clinic_id
  where l.token = p_token and l.kind in ('share', 'handoff') and char_length(coalesce(p_token, '')) between 8 and 200
$$;
revoke all on function public.claim_preview(text) from public;
grant execute on function public.claim_preview(text) to anon, authenticated;

create or replace function public.claim_pet_by_token(p_token text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  l share_links;
  p pets;
  pr profiles;
  v_email_name text;
  v_name text;
  v_phone text;
  v_wa text;
begin
  if me is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  if char_length(coalesce(p_token, '')) not between 8 and 200 then
    raise exception 'This link has expired or is not valid. Ask the clinic to send a new one.' using errcode = 'P0002';
  end if;

  select * into l from share_links where token = p_token and kind in ('share', 'handoff') for update;
  if l.id is null then
    raise exception 'This link has expired or is not valid. Ask the clinic to send a new one.' using errcode = 'P0002';
  end if;

  -- Already this account's pet: nothing to do (a second tap, or the link opened again after signing in).
  if exists (select 1 from pet_members where pet_id = l.pet_id and user_id = me and role = 'owner') then
    return l.pet_id;
  end if;

  if not l.claimable or l.expires_at <= now() then
    raise exception 'This link has expired or was already used. Ask the clinic to send a new one.' using errcode = 'P0002';
  end if;
  if exists (select 1 from pet_members where pet_id = l.pet_id and role = 'owner') then
    raise exception 'This pet is already linked to another Pawfolio account. Ask the clinic to help you link it.' using errcode = '42501';
  end if;

  select * into p from pets where id = l.pet_id for update;
  select split_part(coalesce(email, ''), '@', 1) into v_email_name from auth.users where id = me;

  -- The owner details the clinic recorded, only when they pass the same checks the owner's own form uses.
  v_name := regexp_replace(btrim(coalesce(p.owner_name, '')), '\s+', ' ', 'g');
  if char_length(v_name) not between 2 and 80 then v_name := null; end if;
  v_phone := case when phone_is_valid(btrim(coalesce(p.owner_phone, ''))) then btrim(p.owner_phone) end;
  v_wa := case when phone_is_valid(btrim(coalesce(p.owner_whatsapp, ''))) then btrim(p.owner_whatsapp) end;
  if v_wa is not distinct from v_phone then v_wa := null; end if; -- "same as phone" is stored as empty

  insert into profiles (id, display_name) values (me, coalesce(v_name, nullif(v_email_name, ''), 'Owner'))
  on conflict (id) do nothing;
  select * into pr from profiles where id = me for update;
  if pr.contact_confirmed_at is null then
    update profiles set
      -- The sign-up default is the email's first part: the clinic's full name is better.
      display_name = case
        when v_name is not null and (nullif(btrim(coalesce(pr.display_name, '')), '') is null or pr.display_name = v_email_name)
          then v_name else pr.display_name end,
      phone = coalesce(nullif(btrim(coalesce(pr.phone, '')), ''), v_phone),
      whatsapp = coalesce(nullif(btrim(coalesce(pr.whatsapp, '')), ''), v_wa)
    where id = me
    returning * into pr;
  end if;

  insert into pet_members (pet_id, user_id, role, display_name)
  values (l.pet_id, me, 'owner', coalesce(nullif(pr.display_name, ''), v_name, 'Owner'))
  on conflict do nothing;

  update share_links set claimable = false where id = l.id;
  return l.pet_id;
end $$;
revoke all on function public.claim_pet_by_token(text) from public, anon;
grant execute on function public.claim_pet_by_token(text) to authenticated;
