import { SupabaseSyncConfig, isSyncConfigValid } from './supabaseSync';

export interface NotionPageSummary {
  id: string;
  kind?: 'page' | 'database';
  title: string;
  url: string;
  icon: string | null; // emoji or image URL
  lastEditedTime: string;
  parentType: string;
  parentId?: string | null;
  dataSourceIds?: string[];
}

export interface NotionRichTextSegment {
  text: string;
  bold: boolean;
  italic: boolean;
  strikethrough: boolean;
  underline: boolean;
  code: boolean;
  color: string;
  href: string | null;
  targetPageId?: string;
  targetDatabaseId?: string;
}

export interface NotionBlockNode {
  id: string;
  type: string;
  richText: NotionRichTextSegment[];
  language?: string;
  checked?: boolean;
  icon?: string | null;
  url?: string;
  caption?: string;
  color?: string;
  targetPageId?: string;
  targetDatabaseId?: string;
  tableCells?: string[][];
  children?: NotionBlockNode[];
}

export interface NotionPageDetail {
  page: NotionPageSummary;
  blocks: NotionBlockNode[];
  markdown: string;
  truncated?: boolean;
}

export interface NotionDatabaseDetail {
  database: {
    id: string;
    title: string;
    url: string;
    icon: string | null;
    parentId?: string | null;
  };
  pages: NotionPageSummary[];
}

export interface NotionSyncStatusResponse {
  configured: boolean;
  message?: string;
}

export const NOTION_SETUP_COMMANDS = `# 1) Login once (skip prompt with --yes)
npx --yes supabase login

# 2) Store your Notion integration token securely in Supabase Secrets
npx --yes supabase secrets set NOTION_TOKEN=ntn_YOUR_SECRET_TOKEN GOAL_SYNC_CODE=goal-study-7x9k2m4p8q --project-ref djjlqdgvsysyymktsubz

# 3) Deploy the Edge Function (re-run this anytime to get updates!)
npx --yes supabase functions deploy notion-sync --project-ref djjlqdgvsysyymktsubz --no-verify-jwt`;

export function normalizeNotionId(id: string | null | undefined): string {
  return (id ?? '').replace(/-/g, '').toLowerCase();
}

/**
 * If a URL points to an internal Notion page (e.g. https://www.notion.so/My-Page-1a2b3c4d...32hex),
 * extracts its 32-char page ID so clicking it opens RIGHT INSIDE GOAL instead of redirecting!
 */
export function extractNotionPageIdFromUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  try {
    const u = new URL(rawUrl, 'https://www.notion.so');
    const host = u.hostname.toLowerCase();
    if (!host.includes('notion.so') && !host.includes('notion.site')) {
      return null;
    }
    const match = u.pathname.match(/([0-9a-f]{32})/i);
    if (match) return match[1].toLowerCase();
    const uuidMatch = u.pathname.match(
      /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i
    );
    if (uuidMatch) return normalizeNotionId(uuidMatch[1]);
    return null;
  } catch {
    return null;
  }
}

function getFunctionUrl(cfg: SupabaseSyncConfig): string {
  const base = cfg.url.trim().replace(/\/+$/, '');
  return `${base}/functions/v1/notion-sync`;
}

async function callNotionFunction<T>(
  cfg: SupabaseSyncConfig,
  payload: Record<string, unknown>
): Promise<{ data: T | null; error: string | null; notDeployed?: boolean }> {
  if (!isSyncConfigValid(cfg)) {
    return {
      data: null,
      error: 'Connect Supabase Cloud Sync in Settings first to use live Notion sync.',
    };
  }

  try {
    const res = await fetch(getFunctionUrl(cfg), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: cfg.anonKey,
        Authorization: `Bearer ${cfg.anonKey}`,
        'x-sync-code': cfg.syncKey,
      },
      body: JSON.stringify(payload),
    });

    if (res.status === 404) {
      return {
        data: null,
        notDeployed: true,
        error:
          'Edge Function "notion-sync" is not deployed yet on your Supabase project.',
      };
    }

    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;

    if (!res.ok) {
      return {
        data: null,
        error:
          (typeof json.error === 'string' && json.error) ||
          `Notion sync error (HTTP ${res.status})`,
      };
    }

    return { data: json as T, error: null };
  } catch (err) {
    return {
      data: null,
      error:
        err instanceof Error
          ? err.message
          : 'Could not reach the Notion sync function.',
    };
  }
}

export async function checkNotionStatus(cfg: SupabaseSyncConfig) {
  return callNotionFunction<NotionSyncStatusResponse>(cfg, { action: 'status' });
}

export async function searchNotionPages(
  cfg: SupabaseSyncConfig,
  query = ''
) {
  return callNotionFunction<{
    pages: NotionPageSummary[];
    databases?: NotionPageSummary[];
  }>(cfg, {
    action: 'search',
    query,
  });
}

export async function fetchNotionPage(
  cfg: SupabaseSyncConfig,
  pageId: string
) {
  return callNotionFunction<NotionPageDetail>(cfg, {
    action: 'page',
    pageId,
  });
}

export async function fetchNotionDatabase(
  cfg: SupabaseSyncConfig,
  databaseId: string
) {
  return callNotionFunction<NotionDatabaseDetail>(cfg, {
    action: 'database',
    databaseId,
  });
}

export async function createNotionPage(
  cfg: SupabaseSyncConfig,
  params: {
    parentPageId: string;
    title: string;
    icon?: string;
    content?: string;
  }
) {
  return callNotionFunction<NotionPageDetail>(cfg, {
    action: 'create_page',
    ...params,
  });
}

export async function updateNotionPage(
  cfg: SupabaseSyncConfig,
  params: { pageId: string; title?: string; icon?: string }
) {
  return callNotionFunction<{ page: NotionPageSummary }>(cfg, {
    action: 'update_page',
    ...params,
  });
}

export async function deleteNotionPage(
  cfg: SupabaseSyncConfig,
  pageId: string
) {
  return callNotionFunction<{ ok: boolean; pageId: string }>(cfg, {
    action: 'delete_page',
    pageId,
  });
}

export async function moveNotionPage(
  cfg: SupabaseSyncConfig,
  params: { pageId: string; targetParentPageId: string }
) {
  return callNotionFunction<{ page: NotionPageSummary }>(cfg, {
    action: 'move_page',
    ...params,
  });
}

export async function appendNotionBlocks(
  cfg: SupabaseSyncConfig,
  params: {
    pageId: string;
    markdown?: string;
    blockType?: string;
    text?: string;
    language?: string;
    checked?: boolean;
  }
) {
  return callNotionFunction<{
    blocks: NotionBlockNode[];
    markdown: string;
    truncated?: boolean;
  }>(cfg, {
    action: 'append_blocks',
    ...params,
  });
}

export async function updateNotionBlock(
  cfg: SupabaseSyncConfig,
  params: {
    blockId: string;
    type: string;
    text?: string;
    checked?: boolean;
    language?: string;
  }
) {
  return callNotionFunction<{ ok: boolean; blockId: string }>(cfg, {
    action: 'update_block',
    ...params,
  });
}

export async function deleteNotionBlock(
  cfg: SupabaseSyncConfig,
  blockId: string
) {
  return callNotionFunction<{ ok: boolean; blockId: string }>(cfg, {
    action: 'delete_block',
    blockId,
  });
}

/**
 * Extracts a clean Notion embed URL if the user pastes a public Notion site link.
 */
export function getNotionEmbedUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed);
    const host = u.hostname.toLowerCase();
    if (!host.includes('notion.so') && !host.includes('notion.site')) {
      return null;
    }
    return trimmed;
  } catch {
    return null;
  }
}
