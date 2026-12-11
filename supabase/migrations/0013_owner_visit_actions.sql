-- Owners can cancel or move their own visit request. Row Level Security only lets the clinic update visits,
-- so these two functions are the narrow, audited way for an owner to do it (the audit trigger on visits still fires).
-- Run after 0012. Copy this file into the repo/branch you run `supabase db push` from (feat/scribe-soap-pipelines).

-- Cancel: only before the owner has arrived (requested or confirmed).
create or replace function public.owner_cancel_visit(p_visit uuid)
returns public.visits
language plpgsql security definer set search_path = public as $$
declare v visits;
begin
  select * into v from visits where id = p_visit;
  if v.id is null or not is_pet_member(v.pet_id) then raise exception 'not allowed'; end if;
  if v.status = 'cancelled' then return v; end if;
  if v.status not in ('requested', 'confirmed') then
    raise exception 'this visit can no longer be cancelled here. Please call the clinic';
  end if;
  update visits set status = 'cancelled' where id = p_visit returning * into v;
  return v;
end $$;

-- Reschedule: goes back to "requested" for the new time so the clinic confirms it again (tokens are per day).
create or replace function public.owner_reschedule_visit(p_visit uuid, p_requested_for timestamptz)
returns public.visits
language plpgsql security definer set search_path = public as $$
declare v visits;
begin
  select * into v from visits where id = p_visit;
  if v.id is null or not is_pet_member(v.pet_id) then raise exception 'not allowed'; end if;
  if v.status not in ('requested', 'confirmed') then
    raise exception 'this visit can no longer be moved here. Please call the clinic';
  end if;
  if p_requested_for is null or p_requested_for < now() then raise exception 'pick a time in the future'; end if;
  update visits
     set status = 'requested', requested_for = p_requested_for,
         confirmed_for = null, token = null, token_day = null
   where id = p_visit returning * into v;
  return v;
end $$;

grant execute on function public.owner_cancel_visit(uuid), public.owner_reschedule_visit(uuid, timestamptz) to authenticated;

notify pgrst, 'reload schema';
