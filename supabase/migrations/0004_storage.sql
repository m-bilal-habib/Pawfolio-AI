-- Private bucket for uploaded slips, reports and vaccine cards. Object path: <pet_id>/<file>.
-- Originals are always kept; AI only reads them to draft entries.

insert into storage.buckets (id, name, public, file_size_limit)
values ('documents', 'documents', false, 10485760)
on conflict (id) do nothing;

create policy documents_objects_read on storage.objects for select to authenticated
  using (
    bucket_id = 'documents'
    and (is_pet_member(((storage.foldername(name))[1])::uuid)
         or clinic_can_see_pet(((storage.foldername(name))[1])::uuid))
  );

create policy documents_objects_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'documents'
    and (is_pet_member(((storage.foldername(name))[1])::uuid)
         or clinic_can_see_pet(((storage.foldername(name))[1])::uuid))
  );
