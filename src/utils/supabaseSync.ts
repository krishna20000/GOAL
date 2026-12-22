import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { AppState } from '../types';

export interface SupabaseSyncConfig {
  url: string;
  anonKey: string;
  syncKey: string; // Personal sync room key (shared between laptop & phone)
}

export type SyncStatus =
  | 'local'
  | 'connecting'
  | 'syncing'
  | 'synced'
  | 'offline'
  | 'error';

export const SYNC_CONFIG_STORAGE_KEY = 'goal_study_os_supabase_config_v1';
export const LOCAL_UPDATED_AT_KEY = 'goal_study_os_updated_at_v1';
const DEVICE_ID_STORAGE_KEY = 'goal_study_os_device_id_v1';

export const SYNC_TABLE = 'goal_sync_state';

export const SUPABASE_SETUP_SQL = `-- Paste this once in Supabase -> SQL Editor -> Run

create table if not exists public.goal_sync_state (
  sync_key text primary key check (char_length(sync_key) >= 4 and char_length(sync_key) <= 128),
  state jsonb not null check (jsonb_typeof(state) = 'object'),
  device_id text,
  updated_at timestamptz not null default now()
);

grant usage on schema public to anon, authenticated;
grant select, insert, update on table public.goal_sync_state to anon, authenticated;

alter table public.goal_sync_state enable row level security;

drop policy if exists "Allow read by sync_key" on public.goal_sync_state;
drop policy if exists "Allow insert by sync_key" on public.goal_sync_state;
drop policy if exists "Allow update by sync_key" on public.goal_sync_state;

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
`;

export function getDeviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (!id) {
      id = `dev-${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36)}`;
      localStorage.setItem(DEVICE_ID_STORAGE_KEY, id);
    }
    return id;
  } catch {
    return 'dev-ephemeral';
  }
}

export function getEnvSupabaseConfig(): Partial<SupabaseSyncConfig> {
  const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
  const anonKey =
    (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';
  const syncKey =
    (import.meta.env.VITE_SYNC_CODE as string | undefined)?.trim() || '';
  return { url, anonKey, syncKey };
}

export function loadSyncConfig(): SupabaseSyncConfig {
  const envCfg = getEnvSupabaseConfig();
  try {
    const raw = localStorage.getItem(SYNC_CONFIG_STORAGE_KEY);
    const saved = raw ? (JSON.parse(raw) as Partial<SupabaseSyncConfig>) : {};
    return {
      url: (saved.url || envCfg.url || '').trim(),
      anonKey: (saved.anonKey || envCfg.anonKey || '').trim(),
      syncKey: (saved.syncKey || envCfg.syncKey || '').trim(),
    };
  } catch {
    return {
      url: envCfg.url || '',
      anonKey: envCfg.anonKey || '',
      syncKey: envCfg.syncKey || '',
    };
  }
}

export function saveSyncConfig(config: SupabaseSyncConfig): void {
  try {
    localStorage.setItem(
      SYNC_CONFIG_STORAGE_KEY,
      JSON.stringify({
        url: config.url.trim(),
        anonKey: config.anonKey.trim(),
        syncKey: config.syncKey.trim(),
      })
    );
  } catch {
    // ignore storage quota errors
  }
}

export function clearSyncConfig(): void {
  try {
    localStorage.removeItem(SYNC_CONFIG_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function isSyncConfigValid(cfg: SupabaseSyncConfig): boolean {
  return (
    cfg.url.startsWith('https://') &&
    cfg.anonKey.length > 20 &&
    cfg.syncKey.trim().length >= 4
  );
}

export function getLocalUpdatedAt(): string | null {
  try {
    return localStorage.getItem(LOCAL_UPDATED_AT_KEY);
  } catch {
    return null;
  }
}

export function setLocalUpdatedAt(iso: string): void {
  try {
    localStorage.setItem(LOCAL_UPDATED_AT_KEY, iso);
  } catch {
    // ignore
  }
}

export function createSyncClient(cfg: SupabaseSyncConfig): SupabaseClient {
  return createClient(cfg.url, cfg.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export interface RemoteStateRow {
  sync_key: string;
  state: AppState;
  device_id: string | null;
  updated_at: string;
}

export async function pullRemoteState(
  client: SupabaseClient,
  syncKey: string
): Promise<{ row: RemoteStateRow | null; error: string | null }> {
  const { data, error } = await client
    .from(SYNC_TABLE)
    .select('sync_key, state, device_id, updated_at')
    .eq('sync_key', syncKey)
    .maybeSingle();

  if (error) {
    return { row: null, error: error.message };
  }
  return { row: (data as RemoteStateRow | null) ?? null, error: null };
}

export async function pushRemoteState(
  client: SupabaseClient,
  syncKey: string,
  state: AppState,
  updatedAt: string
): Promise<{ error: string | null }> {
  const { error } = await client.from(SYNC_TABLE).upsert(
    {
      sync_key: syncKey,
      state,
      device_id: getDeviceId(),
      updated_at: updatedAt,
    },
    { onConflict: 'sync_key' }
  );

  if (error) {
    return { error: error.message };
  }
  return { error: null };
}
