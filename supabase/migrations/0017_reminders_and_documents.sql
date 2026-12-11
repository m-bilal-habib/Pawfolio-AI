-- 0017: clinic reminders for owners, clinic test reports, and owner data that follows the account.
--
-- 1. Reminders. A vaccine with a due date and a follow-up date ("nextVisitOn") saved by the clinic become care_items
--    rows the owner sees (type 'vaccine_due' / 'follow_up', with due_on). They are kept in step by triggers, so every
--    path that writes them (save_visit, save_scribe_visit, verify_visit, later edits) is covered:
--      * one reminder per visit + vaccine name, and one follow-up per visit (unique key, never duplicated);
--      * re-saving a visit with a new due date / follow-up date UPDATES that reminder (no stale copy is left);
--      * clearing the date retires the reminder (active = false).
--    Provenance follows the source: a vet-verified record gives a verified reminder; a staff draft gives a draft that
--    the owner does not see until a vet verifies the visit (verify_visit already promotes drafts of that visit).
-- 2. Test reports. Clinic uploads were already allowed for pets linked to the clinic (storage + documents policies);
--    documents now record who uploaded them, and a test order can point at its result document.
-- 3. owner_data: the owner app's own lists (routine, notes, schedule, household, settings...) stored per account, so
--    the web app and Expo Go show the same thing. Only the account itself can read or write its rows. Live updates on.
-- Safe to run more than once.

-- ------------------------------------------------------------------ 1. reminders
alter table public.care_items add column if not exists due_on date;
alter table public.care_items add column if not exists source_key text;

alter table public.care_items drop constraint if exists care_items_type_check;
alter table public.care_items add constraint care_items_type_check
  check (type in ('medicine', 'vaccine', 'instruction', 'recheck', 'vaccine_due', 'follow_up'));

create unique index if not exists care_items_reminder_key
  on public.care_items (visit_id, type, source_key) where source_key is not null;

-- Create, move or retire one reminder. Internal: called by the triggers below only.
create or replace function public.upsert_visit_reminder(
  p_pet uuid, p_visit uuid, p_type text, p_key text, p_title text, p_due date, p_prov text
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_due is null then
    update care_items set active = false, stopped_on = current_date
    where visit_id = p_visit and type = p_type and source_key = p_key and active;
    return;
  end if;
  insert into care_items (pet_id, visit_id, type, title, rule, provenance, active, remind, due_on, source_key, created_by)
  values (p_pet, p_visit, p_type, p_title, '{"kind":"instruction"}'::jsonb, p_prov, true, true, p_due, p_key, auth.uid())
  on conflict (visit_id, type, source_key) where source_key is not null
  do update set
    due_on = excluded.due_on,
    title = excluded.title,
    active = true,
    stopped_on = null,
    provenance = case when care_items.provenance = 'clinic_verified' then care_items.provenance else excluded.provenance end;
end $$;
revoke all on function public.upsert_visit_reminder(uuid, uuid, text, text, text, date, text) from public, anon, authenticated;

-- Vaccines saved by the clinic (health_entries kind 'vaccine' linked to a visit).
create or replace function public.vaccine_reminder_sync() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_prov text;
begin
  if new.kind <> 'vaccine' or new.visit_id is null then return new; end if;
  if tg_op = 'UPDATE' and old.due_on is not distinct from new.due_on and old.title is not distinct from new.title
     and old.provenance is not distinct from new.provenance then
    return new;
  end if;
  v_prov := case
    when new.provenance = 'clinic_verified' and is_vet_for_pet(new.pet_id) then 'clinic_verified'
    when new.provenance in ('clinic_verified', 'clinic_draft') then 'clinic_draft'
  end;
  if v_prov is null then return new; end if; -- the owner's own vaccine records do not make clinic reminders
  if tg_op = 'UPDATE' and lower(btrim(old.title)) <> lower(btrim(new.title)) then
    perform upsert_visit_reminder(new.pet_id, new.visit_id, 'vaccine_due', lower(btrim(old.title)), null, null, v_prov);
  end if;
  perform upsert_visit_reminder(new.pet_id, new.visit_id, 'vaccine_due', lower(btrim(new.title)),
                                btrim(new.title) || ' vaccine due', new.due_on, v_prov);
  return new;
end $$;
drop trigger if exists health_entries_vaccine_reminder on public.health_entries;
create trigger health_entries_vaccine_reminder after insert or update on public.health_entries
  for each row execute function public.vaccine_reminder_sync();

-- Follow-up date in a visit summary.
create or replace function public.follow_up_reminder_sync() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_raw text := new.summary ->> 'nextVisitOn';
  v_next date := case when v_raw ~ '^\d{4}-\d{2}-\d{2}$' then v_raw::date end;
  v_prov text;
begin
  if tg_op = 'UPDATE' and (old.summary ->> 'nextVisitOn') is not distinct from v_raw
     and old.verification is not distinct from new.verification then
    return new;
  end if;
  if tg_op = 'INSERT' and v_next is null then return new; end if;
  v_prov := case when new.verification = 'verified' and is_vet_for_pet(new.pet_id) then 'clinic_verified' else 'clinic_draft' end;
  perform upsert_visit_reminder(new.pet_id, new.id, 'follow_up', 'follow_up',
                                'Follow-up visit' || coalesce(': ' || nullif(btrim(new.reason), ''), ''), v_next, v_prov);
  return new;
end $$;
drop trigger if exists visits_follow_up_reminder on public.visits;
create trigger visits_follow_up_reminder after insert or update of summary, verification on public.visits
  for each row execute function public.follow_up_reminder_sync();

-- Reminders for what is already in the database. Runs as the migration owner, so the "only a vet can verify" stamp
-- trigger is paused for these inserts only and the verifier is copied from the source record instead.
alter table public.care_items disable trigger care_items_verify;

insert into public.care_items (pet_id, visit_id, type, title, rule, provenance, active, remind, due_on, source_key, created_by, verified_by, verified_at)
select distinct on (h.visit_id, lower(btrim(h.title)))
  h.pet_id, h.visit_id, 'vaccine_due', btrim(h.title) || ' vaccine due', '{"kind":"instruction"}'::jsonb, h.provenance, true, true,
  h.due_on, lower(btrim(h.title)), h.created_by, h.verified_by, h.verified_at
from public.health_entries h
where h.kind = 'vaccine' and h.visit_id is not null and h.due_on is not null and h.provenance in ('clinic_verified', 'clinic_draft')
order by h.visit_id, lower(btrim(h.title)), h.created_at desc
on conflict (visit_id, type, source_key) where source_key is not null do nothing;

insert into public.care_items (pet_id, visit_id, type, title, rule, provenance, active, remind, due_on, source_key, created_by, verified_by, verified_at)
select v.pet_id, v.id, 'follow_up', 'Follow-up visit' || coalesce(': ' || nullif(btrim(v.reason), ''), ''), '{"kind":"instruction"}'::jsonb,
  case when v.verification = 'verified' then 'clinic_verified' else 'clinic_draft' end, true, true,
  (v.summary ->> 'nextVisitOn')::date, 'follow_up', v.created_by, v.verified_by, v.verified_at
from public.visits v
where (v.summary ->> 'nextVisitOn') ~ '^\d{4}-\d{2}-\d{2}$'
on conflict (visit_id, type, source_key) where source_key is not null do nothing;

alter table public.care_items enable trigger care_items_verify;

-- ------------------------------------------------------------------ 2. test reports
alter table public.documents alter column created_by set default auth.uid();
alter table public.test_orders add column if not exists result_document_id uuid references public.documents(id) on delete set null;
alter table public.test_orders add column if not exists resulted_at timestamptz;

-- The uploader is whoever is signed in; a client cannot claim to be someone else.
create or replace function public.stamp_document_uploader() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then new.created_by := auth.uid(); end if;
  return new;
end $$;
drop trigger if exists documents_stamp_uploader on public.documents;
create trigger documents_stamp_uploader before insert on public.documents
  for each row execute function public.stamp_document_uploader();

-- ------------------------------------------------------------------ 3. owner_data
create table if not exists public.owner_data (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  key text not null check (key ~ '^[a-z][a-zA-Z0-9_]{0,39}$'),
  value jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, key),
  constraint owner_data_size check (pg_column_size(value) <= 512000)
);
alter table public.owner_data enable row level security;
drop policy if exists owner_data_own on public.owner_data;
create policy owner_data_own on public.owner_data for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.owner_data from anon;
grant select, insert, update, delete on public.owner_data to authenticated;

create or replace function public.owner_data_touch() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists owner_data_touch on public.owner_data;
create trigger owner_data_touch before update on public.owner_data
  for each row execute function public.owner_data_touch();

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'owner_data') then
    alter publication supabase_realtime add table public.owner_data;
  end if;
end $$;
