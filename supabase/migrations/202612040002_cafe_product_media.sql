insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'cafe-product-media',
  'cafe-product-media',
  true,
  52428800,
  array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists cafe_product_media_public_read on storage.objects;
create policy cafe_product_media_public_read on storage.objects
  for select to public
  using (bucket_id = 'cafe-product-media');

drop policy if exists cafe_product_media_branch_upload on storage.objects;
create policy cafe_product_media_branch_upload on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'cafe-product-media'
    and exists (
      select 1
      from public.branches branch
      where branch.id::text = (storage.foldername(name))[1]
        and public.can_manage_cafe_branch(auth.uid(), branch.id)
    )
  );

drop policy if exists cafe_product_media_branch_delete on storage.objects;
create policy cafe_product_media_branch_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'cafe-product-media'
    and exists (
      select 1
      from public.branches branch
      where branch.id::text = (storage.foldername(name))[1]
        and public.can_manage_cafe_branch(auth.uid(), branch.id)
    )
  );
