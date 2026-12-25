-- Выполни этот файл в Supabase → SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  subject text default '',
  category text default 'Мои материалы',
  content text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.tests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  subject text default '',
  questions jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  test_id uuid,
  score integer not null,
  total integer not null,
  answers jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.notes enable row level security;
alter table public.tests enable row level security;
alter table public.attempts enable row level security;

drop policy if exists "Users manage own notes" on public.notes;
create policy "Users manage own notes" on public.notes for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users manage own tests" on public.tests;
create policy "Users manage own tests" on public.tests for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users read own attempts" on public.attempts;
create policy "Users read own attempts" on public.attempts for select using (auth.uid() = user_id);
drop policy if exists "Users create own attempts" on public.attempts;
create policy "Users create own attempts" on public.attempts for insert with check (auth.uid() = user_id);

create index if not exists notes_user_created_idx on public.notes(user_id, created_at desc);
create index if not exists tests_user_created_idx on public.tests(user_id, created_at desc);
create index if not exists attempts_user_created_idx on public.attempts(user_id, created_at desc);
