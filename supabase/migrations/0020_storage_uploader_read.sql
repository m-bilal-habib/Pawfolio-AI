-- 0020: an uploader can always see (and therefore remove, 0019) the files they uploaded to `documents`.
-- Storage only deletes what the caller can read. Reading normally needs access to the pet (folder), so after
-- "Remove pet" deleted the pet, its owner could no longer clean up their own uploaded files (orphans).
-- Only the uploader's own files are covered; nobody gains access to anyone else's files.
drop policy if exists documents_objects_uploader_read on storage.objects;
create policy documents_objects_uploader_read on storage.objects for select to authenticated
  using (bucket_id = 'documents' and owner_id = auth.uid()::text);
