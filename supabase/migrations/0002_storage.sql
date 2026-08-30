-- Storage bucket for vehicle photos.
-- Files are stored under <user_id>/<image_id>.jpg; policies restrict all
-- writes to the owner's own folder. The bucket is public-read so image URLs
-- work in <img> tags — paths contain unguessable UUIDs. If you prefer fully
-- private images, set public to false and switch the app to signed URLs.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'vehicle-images',
  'vehicle-images',
  true,
  5242880, -- 5 MB per file (images are compressed client-side well below this)
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

create policy "vehicle_images_read"
  on storage.objects for select
  using (bucket_id = 'vehicle-images');

create policy "vehicle_images_insert_own"
  on storage.objects for insert
  with check (
    bucket_id = 'vehicle-images'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "vehicle_images_update_own"
  on storage.objects for update
  using (
    bucket_id = 'vehicle-images'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "vehicle_images_delete_own"
  on storage.objects for delete
  using (
    bucket_id = 'vehicle-images'
    and auth.uid()::text = (storage.foldername(name))[1]
  );
