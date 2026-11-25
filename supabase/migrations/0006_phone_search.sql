-- Slice 1: phone lookup that ignores spaces, dashes and the country code.
-- owner_phone_digits keeps digits only; the app searches it with a normalized key (see src/lib/phone.ts).
alter table public.pets
  add column if not exists owner_phone_digits text
  generated always as (regexp_replace(coalesce(owner_phone, ''), '\D', '', 'g')) stored;

create index if not exists pets_owner_phone_digits_idx on public.pets (owner_phone_digits);
create index if not exists pets_name_lower_idx on public.pets (lower(name));
