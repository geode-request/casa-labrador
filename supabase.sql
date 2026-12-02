-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run

create table if not exists public.bookings (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  user_email  text default (auth.jwt() ->> 'email'),
  room        text not null,
  check_in    date not null,
  check_out   date not null,
  guests      int  not null check (guests between 1 and 8),
  notes       text,
  total       int  default 0,
  status      text not null default 'confirmed' check (status in ('confirmed','cancelled')),
  created_at  timestamptz not null default now(),
  check (check_out > check_in)
);

create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

alter table public.bookings enable row level security;
alter table public.admins   enable row level security;

-- Guests: manage only their own bookings
create policy "own select" on public.bookings for select using (auth.uid() = user_id);
create policy "own insert" on public.bookings for insert with check (auth.uid() = user_id);
create policy "own update" on public.bookings for update using (auth.uid() = user_id);

-- Admins: see and update everything
create policy "admin select" on public.bookings for select
  using (exists (select 1 from public.admins a where a.user_id = auth.uid()));
create policy "admin update" on public.bookings for update
  using (exists (select 1 from public.admins a where a.user_id = auth.uid()));

-- A user may check whether they themselves are an admin
create policy "self admin check" on public.admins for select using (auth.uid() = user_id);

-- To make yourself admin (after signing up on the site), run:
-- insert into public.admins (user_id) select id from auth.users where email = 'YOUR_EMAIL_HERE';
