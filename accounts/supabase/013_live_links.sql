-- Com’mon People accounts: private links to a Live CV (Dec 2026).
--
-- Paste this whole file into Supabase: SQL Editor -> New query -> Run.
-- It is safe to run more than once. Run 012 first if you haven't.
--
-- One row per private link, only when someone presses "Make my private link".
-- It holds a copy of the CV they chose to share. Opening the link shows that
-- copy and nothing else from their account.
--
-- The row belongs to the signed-in person only: row level security means
-- nobody can list, read or change anyone else's. The public page is read by our
-- server, one link at a time, by its full address. Links run out after 90 days
-- and are then deleted. Switching one off deletes it, and they all go when the
-- account is deleted.

create table if not exists public.live_links (
  id text primary key check (id ~ '^[a-z0-9]{12}$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  source text not null default 'cv' check (source in ('cv','master')),
  title text not null default '' check (char_length(title) <= 160),
  data jsonb not null check (pg_column_size(data) <= 1500000),
  rev text not null default '',
  on_cv boolean not null default true,
  phone boolean not null default false,
  photo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '90 days'
);
create index if not exists live_links_user on public.live_links (user_id);
create index if not exists live_links_expires on public.live_links (expires_at);
alter table public.live_links enable row level security;
drop policy if exists "live_links own rows" on public.live_links;
create policy "live_links own rows" on public.live_links for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
