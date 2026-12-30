-- Per-user Video Studio access flag (disabled by default; granted per user from Admin Dashboard).
alter table public.profiles
  add column if not exists video_studio_enabled boolean not null default false;
