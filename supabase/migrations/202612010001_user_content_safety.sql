create table if not exists public.user_blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

alter table public.user_blocks enable row level security;
revoke all on public.user_blocks from public, anon, authenticated;
grant all on public.user_blocks to service_role;

create or replace function public.is_user_blocked(_viewer uuid, _target uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_blocks block
    where block.blocker_id = _viewer
      and block.blocked_id = _target
  );
$$;

revoke all on function public.is_user_blocked(uuid, uuid) from public;
grant execute on function public.is_user_blocked(uuid, uuid) to authenticated, service_role;

create or replace function public.block_user(_blocked_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in to block a user.';
  end if;
  if _blocked_user_id is null or _blocked_user_id = auth.uid() then
    raise exception 'Choose another user to block.';
  end if;
  if not exists (select 1 from public.profiles where id = _blocked_user_id) then
    raise exception 'That user could not be found.';
  end if;

  insert into public.user_blocks (blocker_id, blocked_id)
  values (auth.uid(), _blocked_user_id)
  on conflict (blocker_id, blocked_id) do nothing;
end;
$$;

create or replace function public.unblock_user(_blocked_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in to unblock a user.';
  end if;

  delete from public.user_blocks
  where blocker_id = auth.uid()
    and blocked_id = _blocked_user_id;
end;
$$;

create or replace function public.get_blocked_users()
returns table (user_id uuid, full_name text, avatar_url text, blocked_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select profile.id,
         coalesce(nullif(profile.full_name, ''), 'Workspace member'),
         profile.avatar_url,
         block.created_at
  from public.user_blocks block
  join public.profiles profile on profile.id = block.blocked_id
  where block.blocker_id = auth.uid()
  order by block.created_at desc;
$$;

revoke all on function public.block_user(uuid) from public, anon;
revoke all on function public.unblock_user(uuid) from public, anon;
revoke all on function public.get_blocked_users() from public, anon;
grant execute on function public.block_user(uuid) to authenticated;
grant execute on function public.unblock_user(uuid) to authenticated;
grant execute on function public.get_blocked_users() to authenticated;

create or replace function public.is_thread_accessible(_user uuid, _thread uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_thread_member(_user, _thread)
    and not exists (
      select 1
      from public.direct_thread_members member
      where member.thread_id = _thread
        and member.profile_id <> _user
        and (
          public.is_user_blocked(_user, member.profile_id)
          or public.is_user_blocked(member.profile_id, _user)
        )
    );
$$;

revoke all on function public.is_thread_accessible(uuid, uuid) from public;
grant execute on function public.is_thread_accessible(uuid, uuid) to authenticated, service_role;

alter table public.channel_messages
  add column if not exists moderation_status text not null default 'visible'
    check (moderation_status in ('visible', 'removed'));
alter table public.direct_messages
  add column if not exists moderation_status text not null default 'visible'
    check (moderation_status in ('visible', 'removed'));

drop policy if exists posts_read_approved on public.community_posts;
create policy posts_read_approved on public.community_posts
  for select to authenticated
  using (
    public.is_global_crm_staff(auth.uid())
    or (
      status = 'approved'
      and not public.is_user_blocked(auth.uid(), author_id)
    )
  );

drop policy if exists msg_visible on public.channel_messages;
create policy msg_visible on public.channel_messages
  for select to authenticated
  using (
    moderation_status = 'visible'
    and public.user_can_see_channel(auth.uid(), channel_id)
    and not public.is_user_blocked(auth.uid(), author_id)
  );
drop policy if exists msg_own on public.channel_messages;
create policy msg_own on public.channel_messages
  for update to authenticated
  using (author_id = auth.uid() and moderation_status = 'visible')
  with check (author_id = auth.uid() and moderation_status = 'visible');

drop policy if exists dt_member on public.direct_threads;
create policy dt_member on public.direct_threads
  for select to authenticated
  using (public.is_thread_accessible(auth.uid(), id));

drop policy if exists dtm_self on public.direct_thread_members;
create policy dtm_self on public.direct_thread_members
  for select to authenticated
  using (public.is_thread_accessible(auth.uid(), thread_id));
revoke insert, update, delete on public.direct_thread_members from authenticated;

drop policy if exists dm_member on public.direct_messages;
create policy dm_member_read on public.direct_messages
  for select to authenticated
  using (
    moderation_status = 'visible'
    and public.is_thread_accessible(auth.uid(), thread_id)
  );
create policy dm_member_insert on public.direct_messages
  for insert to authenticated
  with check (
    author_id = auth.uid()
    and moderation_status = 'visible'
    and public.is_thread_accessible(auth.uid(), thread_id)
  );
create policy dm_member_update on public.direct_messages
  for update to authenticated
  using (
    author_id = auth.uid()
    and moderation_status = 'visible'
    and public.is_thread_accessible(auth.uid(), thread_id)
  )
  with check (
    author_id = auth.uid()
    and moderation_status = 'visible'
    and public.is_thread_accessible(auth.uid(), thread_id)
  );
create policy dm_member_delete on public.direct_messages
  for delete to authenticated
  using (author_id = auth.uid() and public.is_thread_accessible(auth.uid(), thread_id));

create or replace function public.get_messaging_directory(_search text default null)
returns table (id uuid, full_name text, avatar_url text)
language sql
stable
security definer
set search_path = public
as $$
  select profile.id,
         coalesce(nullif(profile.full_name, ''), 'Workspace member'),
         profile.avatar_url
  from public.profiles profile
  where auth.uid() is not null
    and profile.id <> auth.uid()
    and not public.is_user_blocked(auth.uid(), profile.id)
    and not public.is_user_blocked(profile.id, auth.uid())
    and (
      exists (
        select 1
        from public.user_roles assigned
        where assigned.user_id = profile.id
          and assigned.role::text <> 'member'
      )
      or exists (
        select 1
        from public.organization_members membership
        where membership.user_id = profile.id
          and membership.status = 'active'
          and membership.role::text = 'admin'
      )
    )
    and (
      nullif(btrim(_search), '') is null
      or profile.full_name ilike '%' || btrim(_search) || '%'
    )
  order by profile.full_name
  limit 100;
$$;

create or replace function public.create_direct_message(_recipient_id uuid, _body text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sender_id uuid := auth.uid();
  v_thread_id uuid;
  v_body text := btrim(coalesce(_body, ''));
begin
  if v_sender_id is null then
    raise exception 'Sign in to send a direct message.';
  end if;
  if _recipient_id is null or _recipient_id = v_sender_id then
    raise exception 'Choose another workspace member.';
  end if;
  if v_body = '' or length(v_body) > 4000 then
    raise exception 'Messages must contain 1 to 4000 characters.';
  end if;
  if public.is_user_blocked(v_sender_id, _recipient_id)
     or public.is_user_blocked(_recipient_id, v_sender_id) then
    raise exception 'This user is not available for direct messages.';
  end if;
  if not exists (
    select 1
    from public.profiles profile
    where profile.id = _recipient_id
      and (
        exists (
          select 1
          from public.user_roles assigned
          where assigned.user_id = profile.id
            and assigned.role::text <> 'member'
        )
        or exists (
          select 1
          from public.organization_members membership
          where membership.user_id = profile.id
            and membership.status = 'active'
            and membership.role::text = 'admin'
        )
      )
  ) then
    raise exception 'That member is not available for direct messages.';
  end if;

  insert into public.direct_threads (created_by)
  values (v_sender_id)
  returning id into v_thread_id;

  insert into public.direct_thread_members (thread_id, profile_id)
  values (v_thread_id, v_sender_id), (v_thread_id, _recipient_id);

  insert into public.direct_messages (thread_id, author_id, body)
  values (v_thread_id, v_sender_id, v_body);

  return v_thread_id;
end;
$$;

revoke all on function public.get_messaging_directory(text) from public;
grant execute on function public.get_messaging_directory(text) to authenticated;
revoke all on function public.create_direct_message(uuid, text) from public;
grant execute on function public.create_direct_message(uuid, text) to authenticated;

create table if not exists public.user_content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reporter_name text not null,
  target_user_id uuid references public.profiles(id) on delete set null,
  target_user_name text not null,
  source_type text not null check (
    source_type in ('user', 'community_post', 'channel_message', 'direct_message')
  ),
  source_id uuid,
  content_snapshot text,
  reason text not null check (
    reason in ('harassment', 'hate_or_violence', 'sexual_content', 'spam', 'threats', 'other')
  ),
  details text,
  status text not null default 'open' check (status in ('open', 'reviewed', 'dismissed')),
  resolution text check (resolution in ('dismiss', 'remove')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  moderator_note text,
  created_at timestamptz not null default now(),
  check (
    (source_type = 'user' and source_id is null)
    or (source_type <> 'user' and source_id is not null)
  )
);

create unique index if not exists user_content_reports_open_content_unique
  on public.user_content_reports (reporter_id, source_type, source_id)
  where status = 'open' and source_id is not null;
create unique index if not exists user_content_reports_open_user_unique
  on public.user_content_reports (reporter_id, target_user_id)
  where status = 'open' and source_type = 'user';
create index if not exists user_content_reports_open_created_idx
  on public.user_content_reports (created_at desc)
  where status = 'open';

alter table public.user_content_reports enable row level security;
revoke all on public.user_content_reports from public, anon, authenticated;
grant select on public.user_content_reports to authenticated;
grant all on public.user_content_reports to service_role;
drop policy if exists user_content_reports_read on public.user_content_reports;
create policy user_content_reports_read on public.user_content_reports
  for select to authenticated
  using (reporter_id = auth.uid() or public.is_global_crm_staff(auth.uid()));

create or replace function public.report_user_content(
  _target_user_id uuid,
  _source_type text,
  _source_id uuid,
  _reason text,
  _details text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reporter_id uuid := auth.uid();
  v_reporter_name text;
  v_target_user_name text;
  v_actual_target_id uuid;
  v_content_snapshot text;
  v_source_id uuid := _source_id;
  v_report_id uuid;
begin
  if v_reporter_id is null then
    raise exception 'Sign in to submit a safety report.';
  end if;
  if _target_user_id is null or _target_user_id = v_reporter_id then
    raise exception 'Choose another user to report.';
  end if;
  if _reason not in ('harassment', 'hate_or_violence', 'sexual_content', 'spam', 'threats', 'other') then
    raise exception 'Choose a valid report reason.';
  end if;
  if length(coalesce(_details, '')) > 1000 then
    raise exception 'Report details must be 1000 characters or fewer.';
  end if;
  if _source_type not in ('user', 'community_post', 'channel_message', 'direct_message') then
    raise exception 'Choose a valid report type.';
  end if;

  select coalesce(nullif(btrim(profile.full_name), ''), 'Workspace member')
  into v_target_user_name
  from public.profiles profile
  where profile.id = _target_user_id;
  if not found then
    raise exception 'The reported user could not be found.';
  end if;
  select coalesce(nullif(btrim(profile.full_name), ''), 'Workspace member')
  into v_reporter_name
  from public.profiles profile
  where profile.id = v_reporter_id;
  v_reporter_name := coalesce(v_reporter_name, 'Workspace member');

  if _source_type = 'user' then
    if _source_id is not null then
      raise exception 'A user report cannot include a content reference.';
    end if;
  elsif _source_type = 'community_post' then
    select post.author_id, post.body
    into v_actual_target_id, v_content_snapshot
    from public.community_posts post
    where post.id = _source_id
      and post.status = 'approved'
      and not public.is_user_blocked(v_reporter_id, post.author_id);
    if not found then
      raise exception 'The reported post is no longer available.';
    end if;
  elsif _source_type = 'channel_message' then
    select message.author_id, message.body
    into v_actual_target_id, v_content_snapshot
    from public.channel_messages message
    where message.id = _source_id
      and message.moderation_status = 'visible'
      and public.user_can_see_channel(v_reporter_id, message.channel_id)
      and not public.is_user_blocked(v_reporter_id, message.author_id);
    if not found then
      raise exception 'The reported message is no longer available.';
    end if;
  else
    select message.author_id, message.body
    into v_actual_target_id, v_content_snapshot
    from public.direct_messages message
    where message.id = _source_id
      and message.moderation_status = 'visible'
      and public.is_thread_accessible(v_reporter_id, message.thread_id);
    if not found then
      raise exception 'The reported message is no longer available.';
    end if;
  end if;

  if _source_type <> 'user' and (
    v_actual_target_id is distinct from _target_user_id
    or v_actual_target_id = v_reporter_id
  ) then
    raise exception 'The content does not belong to the reported user.';
  end if;

  insert into public.user_content_reports (
    reporter_id, reporter_name, target_user_id, target_user_name,
    source_type, source_id, content_snapshot, reason, details
  ) values (
    v_reporter_id, v_reporter_name, _target_user_id, v_target_user_name,
    _source_type, v_source_id, left(v_content_snapshot, 4000), _reason,
    nullif(btrim(_details), '')
  )
  returning id into v_report_id;

  insert into public.notifications (profile_id, title, body, url)
  select distinct assigned.user_id,
         'New user content report',
         'A safety report is waiting for review.',
         '/messaging'
  from public.user_roles assigned
  where assigned.role::text in ('superadmin', 'group_admin', 'group_ceo', 'crm_manager', 'sales_manager', 'finance')
    and assigned.user_id <> v_reporter_id;

  return v_report_id;
exception
  when unique_violation then
    raise exception 'You have already submitted this report.';
end;
$$;

create or replace function public.resolve_user_content_report(
  _report_id uuid,
  _action text,
  _moderator_note text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_report public.user_content_reports%rowtype;
begin
  if auth.uid() is null or not public.is_global_crm_staff(auth.uid()) then
    raise exception 'You are not authorized to review safety reports.';
  end if;
  if _action not in ('dismiss', 'remove') then
    raise exception 'Choose a valid moderation action.';
  end if;
  if length(coalesce(_moderator_note, '')) > 1000 then
    raise exception 'Moderator notes must be 1000 characters or fewer.';
  end if;

  select *
  into v_report
  from public.user_content_reports
  where id = _report_id
  for update;
  if not found or v_report.status <> 'open' then
    raise exception 'This report is no longer open.';
  end if;
  if _action = 'remove' and v_report.source_type = 'user' then
    raise exception 'A user-only report has no specific content to remove.';
  end if;

  if _action = 'remove' then
    if v_report.source_type = 'community_post' then
      update public.community_posts
      set status = 'archived'
      where id = v_report.source_id
        and author_id = v_report.target_user_id
        and status = 'approved';
    elsif v_report.source_type = 'channel_message' then
      update public.channel_messages
      set moderation_status = 'removed'
      where id = v_report.source_id
        and author_id = v_report.target_user_id
        and moderation_status = 'visible';
    else
      update public.direct_messages
      set moderation_status = 'removed'
      where id = v_report.source_id
        and author_id = v_report.target_user_id
        and moderation_status = 'visible';
    end if;
    if not found then
      raise exception 'The reported content is no longer available to remove.';
    end if;
  end if;

  update public.user_content_reports
  set status = case when _action = 'dismiss' then 'dismissed' else 'reviewed' end,
      resolution = _action,
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      moderator_note = nullif(btrim(_moderator_note), '')
  where id = _report_id;
end;
$$;

revoke all on function public.report_user_content(uuid, text, uuid, text, text) from public, anon;
revoke all on function public.resolve_user_content_report(uuid, text, text) from public, anon;
grant execute on function public.report_user_content(uuid, text, uuid, text, text) to authenticated;
grant execute on function public.resolve_user_content_report(uuid, text, text) to authenticated;

notify pgrst, 'reload schema';
