-- Run once in the Supabase SQL editor (free plan) after creating the project.
-- Row-level security means each signed-in person can only read and change their own rows,
-- and the public form can only add new testimonials, never read them.

create table if not exists public.attempts (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  exam text not null,
  set_id text,
  mode text not null check (mode in ('timed', 'quiz')),
  exam_version text,
  score numeric not null check (score >= 0 and score <= 1),
  correct int not null,
  total int not null,
  seconds int,
  by_domain jsonb not null default '{}'::jsonb,
  answers jsonb not null default '[]'::jsonb,
  finished_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table public.attempts enable row level security;
create policy "own attempts: read" on public.attempts for select to authenticated using (user_id = auth.uid());
create policy "own attempts: add" on public.attempts for insert to authenticated with check (user_id = auth.uid());
create policy "own attempts: change" on public.attempts for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own attempts: delete" on public.attempts for delete to authenticated using (user_id = auth.uid());

create table if not exists public.study (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  ticks jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.study enable row level security;
create policy "own study: read" on public.study for select to authenticated using (user_id = auth.uid());
create policy "own study: add" on public.study for insert to authenticated with check (user_id = auth.uid());
create policy "own study: change" on public.study for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Testimonial intake only. Nothing is shown on the site at launch; the site owner reads submissions
-- in the Supabase dashboard (Table editor > testimonials).
create table if not exists public.testimonials (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 60),
  exam text not null check (exam in ('ccao-f', 'clf-c02')),
  badge_url text check (badge_url is null or (badge_url ~ '^https://' and char_length(badge_url) <= 300)),
  study_time text check (study_time is null or char_length(study_time) <= 60),
  story text not null check (char_length(story) between 20 and 2000),
  consent boolean not null,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);
alter table public.testimonials enable row level security;
create policy "anyone can submit" on public.testimonials for insert to anon, authenticated
  with check (status = 'pending' and consent = true);
-- No select, update or delete policies: the public API cannot read or change submissions.
