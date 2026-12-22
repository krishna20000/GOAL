-- GOAL Study OS — Supabase Cloud Sync Setup
-- Already applied to project: goal-study-os (djjlqdgvsysyymktsubz)

create table if not exists public.goal_sync_state (
  sync_key text primary key check (char_length(sync_key) >= 4 and char_length(sync_key) <= 128),
  state jsonb not null check (jsonb_typeof(state) = 'object'),
  device_id text,
  updated_at timestamptz not null default now()
);

-- Explicitly expose table permissions to client roles (defense-in-depth with RLS)
grant usage on schema public to anon, authenticated;
grant select, insert, update on table public.goal_sync_state to anon, authenticated;

-- Enable Row Level Security
alter table public.goal_sync_state enable row level security;

-- Drop old policies if re-running
drop policy if exists "Allow read by sync_key" on public.goal_sync_state;
drop policy if exists "Allow insert by sync_key" on public.goal_sync_state;
drop policy if exists "Allow update by sync_key" on public.goal_sync_state;

-- Personal sync policies scoped to client roles with explicit USING + WITH CHECK
-- Note: For multi-user or public deployments, replace these with Supabase Auth (auth.uid()).
create policy "Allow read by sync_key"
  on public.goal_sync_state
  for select
  to anon, authenticated
  using (char_length(sync_key) >= 4);

create policy "Allow insert by sync_key"
  on public.goal_sync_state
  for insert
  to anon, authenticated
  with check (char_length(sync_key) >= 4 and jsonb_typeof(state) = 'object');

create policy "Allow update by sync_key"
  on public.goal_sync_state
  for update
  to anon, authenticated
  using (char_length(sync_key) >= 4)
  with check (char_length(sync_key) >= 4 and jsonb_typeof(state) = 'object');

-- Enable Realtime updates for live laptop <-> phone sync
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'goal_sync_state'
  ) then
    alter publication supabase_realtime add table public.goal_sync_state;
  end if;
end $$;
