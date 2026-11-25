-- Slice 2: queue rules. Visits move forward only, confirming can set an appointment time,
-- tokens are per clinic per local day, and "no_show" is a real state.

alter table public.clinics add column if not exists timezone text not null default 'Asia/Karachi';

alter table public.visits drop constraint if exists visits_status_check;
alter table public.visits add constraint visits_status_check
  check (status in ('requested', 'confirmed', 'checked_in', 'in_room', 'done', 'cancelled', 'no_show'));

create index if not exists visits_clinic_day_idx on public.visits (clinic_id, token_day, token);

drop function if exists public.set_visit_status(uuid, text);

create or replace function public.set_visit_status(p_visit uuid, p_status text, p_confirmed_for timestamptz default null)
returns public.visits
language plpgsql security definer set search_path = public as $$
declare v visits; tz text; today date; allowed text[];
begin
  select * into v from visits where id = p_visit;
  if v.id is null or not is_clinic_member(v.clinic_id) then raise exception 'not allowed'; end if;
  if p_status = v.status then return v; end if;

  allowed := case v.status
    when 'requested'  then array['confirmed', 'cancelled']
    when 'confirmed'  then array['checked_in', 'in_room', 'cancelled', 'no_show']
    when 'checked_in' then array['in_room', 'cancelled', 'no_show']
    when 'in_room'    then array['done', 'cancelled']
    else array[]::text[]
  end;
  if not (p_status = any (allowed)) then
    raise exception 'cannot change a % visit to %', v.status, p_status;
  end if;

  if p_status = 'confirmed' then
    select coalesce(timezone, 'Asia/Karachi') into tz from clinics where id = v.clinic_id;
    today := (now() at time zone tz)::date;
    update visits set
      token = coalesce(token, (select coalesce(max(x.token), 0) + 1 from visits x
                               where x.clinic_id = v.clinic_id and x.token_day = today)),
      token_day = coalesce(token_day, today),
      confirmed_for = coalesce(p_confirmed_for, confirmed_for, requested_for)
    where id = p_visit;
  end if;

  update visits set status = p_status where id = p_visit returning * into v;
  return v;
end $$;

grant execute on function public.set_visit_status(uuid, text, timestamptz) to authenticated;
