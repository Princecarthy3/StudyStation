-- Video Studio: AI-generated educational videos via Gemini + Remotion

create table if not exists public.video_generations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid references public.courses(id) on delete set null,
  lecture_id uuid references public.lectures(id) on delete set null,
  title text not null check (char_length(trim(title)) between 1 and 200),
  description text,
  subject text,
  source_type text not null check (source_type in ('topic', 'document', 'lecture')),
  source_content text,
  source_file_name text,
  source_file_path text,
  instructions text,
  selected_duration text not null default 'short' check (selected_duration in ('short', 'medium', 'detailed')),
  actual_duration_seconds integer,
  generation_status text not null default 'queued' check (
    generation_status in (
      'queued',
      'analyzing',
      'creating_lesson',
      'preparing_scenes',
      'generating_narration',
      'rendering',
      'saving',
      'completed',
      'failed'
    )
  ),
  render_progress integer not null default 0 check (render_progress between 0 and 100),
  storyboard jsonb,
  audio_manifest jsonb,
  video_storage_path text,
  thumbnail_storage_path text,
  request_hash text,
  worker_id text,
  model text,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists video_generations_user_created_idx
  on public.video_generations (user_id, created_at desc);

create index if not exists video_generations_status_created_idx
  on public.video_generations (generation_status, created_at asc);

create index if not exists video_generations_user_hash_idx
  on public.video_generations (user_id, request_hash);

alter table public.video_generations enable row level security;

-- Keep status, storyboard, and storage path writes behind authenticated server routes & worker (service_role).
revoke insert, update, delete on public.video_generations from public, anon, authenticated;
grant select on public.video_generations to authenticated;
grant all on public.video_generations to service_role;

drop policy if exists video_generations_select_own on public.video_generations;
create policy video_generations_select_own on public.video_generations
  for select to authenticated
  using (user_id = (select auth.uid()));

-- Private Supabase Storage bucket for rendered MP4 videos, thumbnails, and source files
insert into storage.buckets (id, name, public)
values ('video-studio', 'video-studio', false)
on conflict (id) do update set public = false;

drop policy if exists video_studio_read_owner on storage.objects;
create policy video_studio_read_owner on storage.objects
  for select to authenticated
  using (bucket_id = 'video-studio' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists video_studio_insert_owner on storage.objects;
create policy video_studio_insert_owner on storage.objects
  for insert to authenticated
  with check (bucket_id = 'video-studio' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists video_studio_update_owner on storage.objects;
create policy video_studio_update_owner on storage.objects
  for update to authenticated
  using (bucket_id = 'video-studio' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'video-studio' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists video_studio_delete_owner on storage.objects;
create policy video_studio_delete_owner on storage.objects
  for delete to authenticated
  using (bucket_id = 'video-studio' and (storage.foldername(name))[1] = (select auth.uid())::text);
