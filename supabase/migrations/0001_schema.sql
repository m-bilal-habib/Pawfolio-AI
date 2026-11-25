-- Pawfolio AI: core schema. Pets and the people caring for them are the unit (no households).
-- Whole-record context is passed to the AI by default; pgvector is deferred until records get large.


create table public.clinics (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  whatsapp text,
  created_at timestamptz not null default now()
);

-- Two clinic roles plus an admin flag. Only a vet can mark a record clinic-verified.
create table public.clinic_members (
  clinic_id uuid not null references public.clinics on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null check (role in ('vet', 'staff')),
  is_admin boolean not null default false,
  primary key (clinic_id, user_id)
);

create table public.pets (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  species text not null check (species in ('dog', 'cat', 'other')),
  breed text,
  sex text check (sex in ('male', 'female')),
  birth_date date,
  weight_kg numeric,
  allergies text[] not null default '{}',
  microchip text,
  owner_name text,
  owner_phone text,
  owner_linked boolean not null default false,
  clinic_id uuid references public.clinics,
  created_by uuid not null default auth.uid() references auth.users,
  created_at timestamptz not null default now()
);
create index pets_owner_phone_idx on public.pets (owner_phone);

create table public.pet_members (
  pet_id uuid not null references public.pets on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null check (role in ('owner', 'caregiver')),
  display_name text not null,
  primary key (pet_id, user_id)
);

create table public.visits (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets on delete cascade,
  clinic_id uuid not null references public.clinics,
  status text not null default 'requested'
    check (status in ('requested', 'confirmed', 'checked_in', 'in_room', 'done', 'cancelled')),
  reason text,
  notes_for_doctor text,
  requested_for timestamptz,
  confirmed_for timestamptz,
  token integer,
  token_day date,
  summary jsonb,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index visits_pet_idx on public.visits (pet_id);
create index visits_clinic_status_idx on public.visits (clinic_id, status);

-- A care item stores a rule. Doses are computed in code from it, never pre-generated.
create table public.care_items (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets on delete cascade,
  visit_id uuid references public.visits on delete set null,
  type text not null check (type in ('medicine', 'vaccine', 'instruction', 'recheck')),
  title text not null,
  dose text,
  instructions text,
  rule jsonb not null default '{"kind":"instruction"}',
  provenance text not null check (provenance in ('clinic_verified', 'from_document', 'owner_added')),
  active boolean not null default true,
  remind boolean not null default true,
  stopped_on date,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index care_items_pet_idx on public.care_items (pet_id);

-- The unique key makes a double tap harmless.
create table public.dose_logs (
  id uuid primary key default gen_random_uuid(),
  care_item_id uuid not null references public.care_items on delete cascade,
  scheduled_for timestamptz not null,
  status text not null check (status in ('given', 'skipped')),
  logged_by uuid references auth.users,
  logged_by_name text not null,
  logged_at timestamptz not null default now(),
  unique (care_item_id, scheduled_for)
);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets on delete cascade,
  kind text not null default 'other' check (kind in ('test_report', 'prescription', 'vaccine_card', 'other')),
  file_name text not null,
  storage_path text not null,
  uploaded_by text not null check (uploaded_by in ('owner', 'clinic')),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);

create table public.health_entries (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets on delete cascade,
  kind text not null check (kind in ('visit', 'medicine', 'vaccine', 'weight', 'document')),
  title text not null,
  detail text,
  occurred_on date not null,
  due_on date,
  provenance text not null check (provenance in ('clinic_verified', 'from_document', 'owner_added')),
  visit_id uuid references public.visits on delete set null,
  document_id uuid references public.documents on delete set null,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index health_entries_pet_idx on public.health_entries (pet_id, occurred_on desc);

create table public.weights (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets on delete cascade,
  date date not null,
  kg numeric not null check (kg > 0)
);
create index weights_pet_idx on public.weights (pet_id, date);

-- share: owner gives any vet a read-only view. handoff: clinic sends a visit over WhatsApp
-- (claimable). calendar: private ICS feed token.
create table public.share_links (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets on delete cascade,
  visit_id uuid references public.visits on delete cascade,
  kind text not null default 'share' check (kind in ('share', 'handoff', 'calendar')),
  token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  claimable boolean not null default false,
  expires_at timestamptz not null,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  table_name text not null,
  row_id uuid,
  action text not null,
  actor uuid,
  old_row jsonb,
  new_row jsonb,
  changed_at timestamptz not null default now()
);

create or replace function public.audit_row() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.audit_log (table_name, row_id, action, actor, old_row, new_row)
  values (
    tg_table_name,
    coalesce((to_jsonb(new) ->> 'id'), (to_jsonb(old) ->> 'id'))::uuid,
    tg_op,
    auth.uid(),
    case when tg_op <> 'INSERT' then to_jsonb(old) end,
    case when tg_op <> 'DELETE' then to_jsonb(new) end
  );
  return coalesce(new, old);
end $$;

create trigger audit_care_items after insert or update or delete on public.care_items for each row execute function public.audit_row();
create trigger audit_health_entries after insert or update or delete on public.health_entries for each row execute function public.audit_row();
create trigger audit_visits after insert or update or delete on public.visits for each row execute function public.audit_row();
create trigger audit_documents after insert or update or delete on public.documents for each row execute function public.audit_row();

-- Marks the pet as claimed once an owner is attached.
create or replace function public.mark_owner_linked() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.role = 'owner' then
    update public.pets set owner_linked = true where id = new.pet_id;
  end if;
  return new;
end $$;
create trigger pet_members_owner_linked after insert on public.pet_members for each row execute function public.mark_owner_linked();
