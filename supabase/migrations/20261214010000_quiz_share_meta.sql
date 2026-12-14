-- Topic/course labels for shared quiz link previews
alter table public.quiz_share_links
  add column if not exists topic_label text,
  add column if not exists course_label text,
  add column if not exists question_count integer;

update public.quiz_share_links
set question_count = coalesce(question_count, jsonb_array_length(questions))
where question_count is null;
