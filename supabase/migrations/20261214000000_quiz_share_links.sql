-- Public share links for AI-generated practice quizzes (no login required to take).
create table if not exists public.quiz_share_links (
  id uuid primary key default gen_random_uuid(),
  token text not null unique,
  owner_id uuid not null references auth.users(id) on delete cascade,
  generation_id uuid references public.ai_generations(id) on delete set null,
  title text not null,
  questions jsonb not null,
  is_active boolean not null default true,
  play_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint quiz_share_links_token_len check (char_length(token) >= 12 and char_length(token) <= 64),
  constraint quiz_share_links_play_count_nonneg check (play_count >= 0)
);

create index if not exists quiz_share_links_token_idx on public.quiz_share_links (token);
create index if not exists quiz_share_links_owner_created_idx on public.quiz_share_links (owner_id, created_at desc);
create index if not exists quiz_share_links_generation_idx on public.quiz_share_links (generation_id);

alter table public.quiz_share_links enable row level security;

revoke all on public.quiz_share_links from public, anon, authenticated;
grant select, insert, update on public.quiz_share_links to authenticated;
grant all on public.quiz_share_links to service_role;

drop policy if exists quiz_share_links_select_own on public.quiz_share_links;
create policy quiz_share_links_select_own on public.quiz_share_links
  for select to authenticated
  using (owner_id = auth.uid());

drop policy if exists quiz_share_links_insert_own on public.quiz_share_links;
create policy quiz_share_links_insert_own on public.quiz_share_links
  for insert to authenticated
  with check (owner_id = auth.uid());

drop policy if exists quiz_share_links_update_own on public.quiz_share_links;
create policy quiz_share_links_update_own on public.quiz_share_links
  for update to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());
