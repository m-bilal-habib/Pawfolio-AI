-- 0021: a clinic admin can switch "Accepting new patients" on or off from the clinic app (no SQL needed).
-- clinics has no UPDATE policy on purpose (name, phone and timezone stay as onboarding set them), so this one
-- setting goes through a small checked function. Demo accounts cannot open a demo clinic to real owners.
create or replace function public.set_clinic_accepts_new_patients(p_clinic uuid, p_on boolean)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Please sign in again.' using errcode = '42501'; end if;
  if coalesce(auth.jwt() -> 'app_metadata' ->> 'demo', '') = 'true' then
    raise exception 'Demo clinics cannot take new patients.' using errcode = '42501';
  end if;
  if not exists (select 1 from clinic_members where clinic_id = p_clinic and user_id = auth.uid() and is_admin) then
    raise exception 'Only a clinic admin can change this.' using errcode = '42501';
  end if;
  update clinics set accepts_new_patients = coalesce(p_on, false) where id = p_clinic;
  return coalesce(p_on, false);
end $$;
revoke all on function public.set_clinic_accepts_new_patients(uuid, boolean) from public, anon;
grant execute on function public.set_clinic_accepts_new_patients(uuid, boolean) to authenticated;
