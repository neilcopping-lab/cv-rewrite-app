-- Com’mon People accounts: your career file (Dec 2026).
--
-- Paste this whole file into Supabase: SQL Editor -> New query -> Run.
-- It is safe to run more than once.
--
-- One row per person, only once they've switched it on: the CVs they've given
-- us or written with us, their answers, the lines they've used for each job,
-- skills, values, turning points and what people have said about them, so the
-- next CV can use it all and nobody has to write it twice.
--
-- The row belongs to the signed-in person only: row level security means
-- nobody can read or change anyone else's. They can read it, take things out
-- or empty it from their account, and it goes when the account is deleted.

create table if not exists public.career_files (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb check (pg_column_size(data) <= 1000000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.career_files enable row level security;
drop policy if exists "career_files own row" on public.career_files;
create policy "career_files own row" on public.career_files for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
