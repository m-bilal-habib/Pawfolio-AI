-- Visit request lifecycle and in-app notifications.
--
-- Request flow:  owner asks (status 'requested' = pending)  ->  clinic confirms, suggests another time, or declines with a
-- reason  ->  the owner is told.  Every step is stored, so both apps show the same state and nothing depends on a screen.
--
--  * visits gets: suggested_for, decision_reason, decided_by, decided_at.
--  * notifications: one row per recipient per event. Written only by database triggers (never by a client), readable only
--    by the recipient, who may only mark them read. A unique key per recipient and event makes repeats harmless.
--  * clinic_decline_visit / clinic_suggest_visit_time / owner_accept_suggestion: the narrow, audited ways to make a decision.
--  * Guards: the same pet cannot hold two open requests for the same time, and a clinic cannot confirm two visits for the
--    same minute.
-- Run after 0013. Copy this file into the repo/branch you run `supabase db push` from (feat/scribe-soap-pipelines).

alter table public.visits
  add column if not exists suggested_for timestamptz,
  add column if not exists decision_reason text,
  add column if not exists decided_by uuid references auth.users,
  add column if not exists decided_at timestamptz;

-- ---------------------------------------------------------------------------
-- Notifications
-- ---------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  kind text not null,
  title text not null,
  body text not null default '',
  pet_id uuid references public.pets on delete cascade,
  visit_id uuid references public.visits on delete cascade,
  dedupe_key text not null,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, dedupe_key)
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);

alter table public.notifications enable row level security;
drop policy if exists notifications_read on public.notifications;
drop policy if exists notifications_mark_read on public.notifications;
create policy notifications_read on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notifications_mark_read on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Clients may read their own rows and set read_at. Nothing else.
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

create or replace function public.push_notification(
  p_user uuid, p_kind text, p_title text, p_body text, p_pet uuid, p_visit uuid, p_key text
) returns void
language sql security definer set search_path = public as $$
  insert into notifications (user_id, kind, title, body, pet_id, visit_id, dedupe_key)
  values (p_user, p_kind, p_title, p_body, p_pet, p_visit, p_key)
  on conflict (user_id, dedupe_key) do nothing
$$;
revoke all on function public.push_notification(uuid, text, text, text, uuid, uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Guards (run before every insert/update on visits)
-- ---------------------------------------------------------------------------
create or replace function public.visits_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- The same pet cannot hold two open requests for the same time (double taps, retries from another device).
  if new.status in ('requested', 'confirmed') and new.requested_for is not null
     and (tg_op = 'INSERT' or new.requested_for is distinct from old.requested_for or old.status not in ('requested', 'confirmed'))
     and exists (
       select 1 from visits x
       where x.pet_id = new.pet_id and x.id <> new.id and x.requested_for = new.requested_for
         and x.status in ('requested', 'confirmed'))
  then
    raise exception 'There is already a visit request for this pet at that time' using errcode = '23505';
  end if;

  if new.status = 'confirmed' and (tg_op = 'INSERT' or old.status is distinct from 'confirmed') then
    -- A decision was made: the suggestion (if any) is used up and the decision is stamped.
    new.suggested_for := null;
    new.decision_reason := null;
    new.decided_by := coalesce(auth.uid(), new.decided_by);
    new.decided_at := now();
  end if;

  -- One confirmed visit per clinic per minute.
  if new.status = 'confirmed' and new.confirmed_for is not null
     and (tg_op = 'INSERT' or old.status is distinct from 'confirmed' or old.confirmed_for is distinct from new.confirmed_for)
     and exists (
       select 1 from visits x
       where x.clinic_id = new.clinic_id and x.id <> new.id
         and x.status in ('confirmed', 'checked_in', 'in_room')
         and date_trunc('minute', x.confirmed_for) = date_trunc('minute', new.confirmed_for))
  then
    raise exception 'Another visit is already confirmed at that time. Pick a different time.' using errcode = '23505';
  end if;
  return new;
end $$;
drop trigger if exists visits_guard on public.visits;
create trigger visits_guard before insert or update on public.visits for each row execute function public.visits_guard();

-- ---------------------------------------------------------------------------
-- Events -> notifications (after every insert/update on visits)
-- ---------------------------------------------------------------------------
create or replace function public.visit_events() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  pet_name text; clinic_name text; tz text; stamp text; who uuid;
  by_clinic boolean := coalesce(is_clinic_member(new.clinic_id), false);
  tokentxt text;
begin
  select name into pet_name from pets where id = new.pet_id;
  select name, coalesce(timezone, 'Asia/Karachi') into clinic_name, tz from clinics where id = new.clinic_id;
  clinic_name := coalesce(clinic_name, 'The clinic');
  pet_name := coalesce(pet_name, 'your pet');

  if tg_op = 'INSERT' then
    if new.status = 'requested' then
      for who in select user_id from pet_members where pet_id = new.pet_id loop
        perform push_notification(who, 'visit_requested', 'Visit request sent',
          'Your request for ' || pet_name || ' was sent to ' || clinic_name || '. It is not confirmed yet. The clinic will confirm it, suggest another time or let you know if it cannot be done.',
          new.pet_id, new.id, 'visit:' || new.id || ':requested');
      end loop;
      for who in select user_id from clinic_members where clinic_id = new.clinic_id loop
        perform push_notification(who, 'visit_request_in', 'New visit request',
          pet_name || coalesce(': ' || nullif(new.reason, ''), ''), new.pet_id, new.id, 'visit:' || new.id || ':requested');
      end loop;
    end if;
    return new;
  end if;

  -- Moved by the owner (a pending request or a confirmed visit goes back to "requested" for the new time).
  if new.status = 'requested' and new.requested_for is distinct from old.requested_for then
    stamp := to_char(new.requested_for at time zone tz, 'Dy DD Mon, HH12:MI AM');
    for who in select user_id from pet_members where pet_id = new.pet_id loop
      perform push_notification(who, 'visit_requested', 'New time requested',
        'You asked for ' || stamp || ' for ' || pet_name || '. It is not confirmed yet.',
        new.pet_id, new.id, 'visit:' || new.id || ':requested:' || extract(epoch from new.requested_for)::bigint);
    end loop;
    for who in select user_id from clinic_members where clinic_id = new.clinic_id loop
      perform push_notification(who, 'visit_request_in', 'Visit moved: needs confirming',
        pet_name || ' now asks for ' || stamp, new.pet_id, new.id, 'visit:' || new.id || ':requested:' || extract(epoch from new.requested_for)::bigint);
    end loop;
  end if;

  -- The clinic suggested another time.
  if new.status = 'requested' and new.suggested_for is not null and new.suggested_for is distinct from old.suggested_for then
    stamp := to_char(new.suggested_for at time zone tz, 'Dy DD Mon, HH12:MI AM');
    for who in select user_id from pet_members where pet_id = new.pet_id loop
      perform push_notification(who, 'visit_suggested', 'Another time suggested',
        clinic_name || ' suggests ' || stamp || ' for ' || pet_name || '.'
          || coalesce(' Note: ' || nullif(new.decision_reason, ''), '')
          || ' To accept, open Visits, choose Reschedule and pick that same time.',
        new.pet_id, new.id, 'visit:' || new.id || ':suggested:' || extract(epoch from new.suggested_for)::bigint);
    end loop;
  end if;

  if new.status is distinct from old.status then
    if new.status = 'confirmed' then
      stamp := to_char(new.confirmed_for at time zone tz, 'Dy DD Mon, HH12:MI AM');
      tokentxt := case when new.token is not null then ' Token A-' || lpad(new.token::text, 2, '0') || '.' else '' end;
      for who in select user_id from pet_members where pet_id = new.pet_id loop
        perform push_notification(who, 'visit_confirmed', 'Visit confirmed',
          pet_name || ' is booked at ' || clinic_name || ' on ' || stamp || '.' || tokentxt,
          new.pet_id, new.id, 'visit:' || new.id || ':confirmed:' || coalesce(extract(epoch from new.confirmed_for)::bigint::text, '0'));
      end loop;
    elsif new.status = 'cancelled' and old.status in ('requested', 'confirmed') then
      if by_clinic then
        for who in select user_id from pet_members where pet_id = new.pet_id loop
          perform push_notification(who,
            case when old.status = 'requested' then 'visit_declined' else 'visit_cancelled' end,
            case when old.status = 'requested' then 'Visit request declined' else 'Visit cancelled by the clinic' end,
            clinic_name || ' could not take the visit for ' || pet_name || '.' || coalesce(' Reason: ' || nullif(new.decision_reason, ''), '') || ' Please call the clinic or pick another time.',
            new.pet_id, new.id, 'visit:' || new.id || ':cancelled');
        end loop;
      else
        for who in select user_id from clinic_members where clinic_id = new.clinic_id loop
          perform push_notification(who, 'visit_cancelled_by_owner', 'Visit cancelled by the owner',
            pet_name || ' (' || coalesce(nullif(new.reason, ''), 'visit') || ')', new.pet_id, new.id, 'visit:' || new.id || ':cancelled');
        end loop;
      end if;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists visits_events on public.visits;
create trigger visits_events after insert or update on public.visits for each row execute function public.visit_events();

-- ---------------------------------------------------------------------------
-- Decisions
-- ---------------------------------------------------------------------------
create or replace function public.clinic_decline_visit(p_visit uuid, p_reason text)
returns public.visits
language plpgsql security definer set search_path = public as $$
declare v visits;
begin
  select * into v from visits where id = p_visit for update;
  if v.id is null or not is_clinic_member(v.clinic_id) then raise exception 'not allowed'; end if;
  if v.status = 'cancelled' then return v; end if;
  if v.status <> 'requested' then raise exception 'only a pending request can be declined'; end if;
  if coalesce(btrim(p_reason), '') = '' then raise exception 'please give the owner a short reason'; end if;
  update visits
     set status = 'cancelled', suggested_for = null,
         decision_reason = left(btrim(p_reason), 300), decided_by = auth.uid(), decided_at = now()
   where id = p_visit returning * into v;
  return v;
end $$;

create or replace function public.clinic_suggest_visit_time(p_visit uuid, p_time timestamptz, p_note text default null)
returns public.visits
language plpgsql security definer set search_path = public as $$
declare v visits;
begin
  select * into v from visits where id = p_visit for update;
  if v.id is null or not is_clinic_member(v.clinic_id) then raise exception 'not allowed'; end if;
  if v.status <> 'requested' then raise exception 'only a pending request can get a suggested time'; end if;
  if p_time is null or p_time < now() then raise exception 'pick a time in the future'; end if;
  if exists (
    select 1 from visits x
    where x.clinic_id = v.clinic_id and x.id <> v.id and x.status in ('confirmed', 'checked_in', 'in_room')
      and date_trunc('minute', x.confirmed_for) = date_trunc('minute', p_time)
  ) then raise exception 'Another visit is already confirmed at that time. Pick a different time.'; end if;
  update visits
     set suggested_for = p_time, decision_reason = nullif(left(btrim(coalesce(p_note, '')), 300), ''),
         decided_by = auth.uid(), decided_at = now()
   where id = p_visit returning * into v;
  return v;
end $$;

-- The owner accepts the time the clinic suggested. This confirms the visit (token included) in one step.
create or replace function public.owner_accept_suggestion(p_visit uuid)
returns public.visits
language plpgsql security definer set search_path = public as $$
declare v visits; tz text; today date;
begin
  select * into v from visits where id = p_visit for update;
  if v.id is null or not is_pet_member(v.pet_id) then raise exception 'not allowed'; end if;
  if v.status = 'confirmed' then return v; end if;
  if v.status <> 'requested' or v.suggested_for is null then raise exception 'there is no suggested time to accept'; end if;
  if v.suggested_for < now() then raise exception 'that suggested time has passed. Please ask for a new time'; end if;
  perform pg_advisory_xact_lock(hashtext(v.clinic_id::text));
  select coalesce(timezone, 'Asia/Karachi') into tz from clinics where id = v.clinic_id;
  today := (now() at time zone tz)::date;
  update visits set
    token = coalesce(token, (select coalesce(max(x.token), 0) + 1 from visits x where x.clinic_id = v.clinic_id and x.token_day = today)),
    token_day = coalesce(token_day, today),
    confirmed_for = v.suggested_for
  where id = p_visit;
  update visits set status = 'confirmed' where id = p_visit returning * into v;
  return v;
end $$;

-- Moving a visit to exactly the time the clinic suggested is the same as accepting it.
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
  if v.status = 'requested' and v.suggested_for is not null
     and date_trunc('minute', p_requested_for) = date_trunc('minute', v.suggested_for) then
    return public.owner_accept_suggestion(p_visit);
  end if;
  update visits
     set status = 'requested', requested_for = p_requested_for, suggested_for = null, decision_reason = null,
         confirmed_for = null, token = null, token_day = null
   where id = p_visit returning * into v;
  return v;
end $$;

grant execute on function
  public.clinic_decline_visit(uuid, text),
  public.clinic_suggest_visit_time(uuid, timestamptz, text),
  public.owner_accept_suggestion(uuid),
  public.owner_reschedule_visit(uuid, timestamptz)
to authenticated;

-- Live delivery of notifications (Row Level Security still limits each person to their own rows).
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

notify pgrst, 'reload schema';
