grant delete on public.community_posts to authenticated;

drop policy if exists posts_author_delete on public.community_posts;
create policy posts_author_delete on public.community_posts
  for delete to authenticated
  using (author_id = auth.uid() and status = 'approved');
