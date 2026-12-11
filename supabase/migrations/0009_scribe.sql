-- Scribe, Stage A: recorded consultations become reviewable drafts.
-- Audio goes to Storage first; an Edge Function turns it into a draft; nothing touches patient records until a vet saves.

-- 3-10 minute consultations as 16 kHz WAV are about 2 MB per minute.
update storage.buckets set file_size_limit = 52428800 where id = 'documents';

-- Scribe audio lives under <clinic_id>/scribe/... (the pet may not be known yet).
create policy documents_clinic_objects_read on storage.objects for select to authenticated
  using (bucket_id = 'documents' and is_clinic_member(((storage.foldername(name))[1])::uuid));
create policy documents_clinic_objects_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and is_clinic_member(((storage.foldername(name))[1])::uuid));

create table public.scribe_sessions (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics on delete cascade,
  pet_id uuid references public.pets on delete set null,
  visit_id uuid references public.visits on delete set null,
  created_by uuid not null default auth.uid() references auth.users,
  status text not null default 'uploaded' check (status in ('uploaded', 'processing', 'ready', 'failed', 'saved')),
  audio_path text not null,
  mime_type text not null default 'audio/wav',
  duration_sec integer,
  visit_date date not null default current_date,
  draft jsonb,         -- exactly what the AI returned
  draft_edited jsonb,  -- the vet's edits (what Stage B saves)
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index scribe_sessions_clinic_idx on public.scribe_sessions (clinic_id, created_at desc);

alter table public.scribe_sessions enable row level security;
create policy scribe_read on public.scribe_sessions for select to authenticated using (is_clinic_member(clinic_id));
create policy scribe_insert on public.scribe_sessions for insert to authenticated
  with check (is_clinic_member(clinic_id) and created_by = auth.uid());
create policy scribe_update on public.scribe_sessions for update to authenticated
  using (is_clinic_member(clinic_id)) with check (is_clinic_member(clinic_id));

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger scribe_sessions_touch before update on public.scribe_sessions
  for each row execute function public.touch_updated_at();

-- ai_runs: scribe calls are clinic-scoped and may have no pet yet.
alter table public.ai_runs drop constraint if exists ai_runs_kind_check;
alter table public.ai_runs add constraint ai_runs_kind_check check (kind in ('capture', 'ask', 'summary', 'scribe'));
alter table public.ai_runs add column if not exists clinic_id uuid references public.clinics on delete cascade;
create policy ai_runs_clinic_read on public.ai_runs for select to authenticated
  using (clinic_id is not null and is_clinic_member(clinic_id));
create policy ai_runs_clinic_insert on public.ai_runs for insert to authenticated
  with check (clinic_id is not null and user_id = auth.uid() and is_clinic_member(clinic_id));

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'scribe_sessions') then
    alter publication supabase_realtime add table public.scribe_sessions;
  end if;
end $$;
