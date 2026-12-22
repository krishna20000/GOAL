// Supabase Edge Function: notion-sync
// Securely proxies Notion API calls using NOTION_TOKEN stored in Supabase Secrets.
// Supports nested folders (child_page), link_to_page, child_database (via 2026-12-01 data_sources),
// internal page mentions, and parentId metadata for a Notion-like collapsible sidebar tree.

const NOTION_VERSION = '2026-12-01';
const NOTION_API_BASE = 'https://api.notion.com/v1';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-sync-code',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json',
    },
  });
}

function normalizeId(id: string | null | undefined): string {
  return (id ?? '').replace(/-/g, '').toLowerCase();
}

interface RawRichText {
  type?: string;
  plain_text?: string;
  href?: string | null;
  mention?: {
    type?: string;
    page?: { id?: string };
    database?: { id?: string };
  };
  annotations?: {
    bold?: boolean;
    italic?: boolean;
    strikethrough?: boolean;
    underline?: boolean;
    code?: boolean;
    color?: string;
  };
}

interface RichTextSeg {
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

interface BlockNode {
  id: string;
  type: string;
  richText: RichTextSeg[];
  language?: string;
  checked?: boolean;
  icon?: string | null;
  url?: string;
  caption?: string;
  color?: string;
  targetPageId?: string;
  targetDatabaseId?: string;
  tableCells?: string[][];
  children?: BlockNode[];
}

function mapRichText(items: RawRichText[] | undefined): RichTextSeg[] {
  if (!Array.isArray(items)) return [];
  return items.map((r) => {
    const seg: RichTextSeg = {
      text: r.plain_text ?? '',
      bold: Boolean(r.annotations?.bold),
      italic: Boolean(r.annotations?.italic),
      strikethrough: Boolean(r.annotations?.strikethrough),
      underline: Boolean(r.annotations?.underline),
      code: Boolean(r.annotations?.code),
      color: r.annotations?.color ?? 'default',
      href: r.href ?? null,
    };
    if (r.type === 'mention' && r.mention?.type === 'page' && r.mention.page?.id) {
      seg.targetPageId = r.mention.page.id;
    } else if (
      r.type === 'mention' &&
      r.mention?.type === 'database' &&
      r.mention.database?.id
    ) {
      seg.targetDatabaseId = r.mention.database.id;
    }
    return seg;
  });
}

function plainText(items: RawRichText[] | undefined): string {
  if (!Array.isArray(items)) return '';
  return items.map((r) => r.plain_text ?? '').join('');
}

function extractPageTitle(page: Record<string, unknown>): string {
  const props = page.properties as Record<string, Record<string, unknown>> | undefined;
  if (!props) return 'Untitled';
  for (const prop of Object.values(props)) {
    if (prop && prop.type === 'title' && Array.isArray(prop.title)) {
      const t = plainText(prop.title as RawRichText[]).trim();
      if (t) return t;
    }
  }
  return 'Untitled';
}

function extractIcon(icon: Record<string, unknown> | null | undefined): string | null {
  if (!icon) return null;
  if (icon.type === 'emoji' && typeof icon.emoji === 'string') return icon.emoji;
  if (icon.type === 'external') {
    const ext = icon.external as { url?: string } | undefined;
    return ext?.url ?? null;
  }
  if (icon.type === 'file') {
    const f = icon.file as { url?: string } | undefined;
    return f?.url ?? null;
  }
  return null;
}

function extractParent(parent: Record<string, unknown> | undefined) {
  const pType = String(parent?.type ?? 'workspace');
  let parentId: string | null = null;
  if (pType === 'page_id' && typeof parent?.page_id === 'string') {
    parentId = parent.page_id;
  } else if (pType === 'database_id' && typeof parent?.database_id === 'string') {
    parentId = parent.database_id;
  } else if (pType === 'data_source_id' && typeof parent?.data_source_id === 'string') {
    parentId = parent.data_source_id;
  } else if (pType === 'block_id' && typeof parent?.block_id === 'string') {
    parentId = parent.block_id;
  }
  return { parentType: pType, parentId };
}

function summarizePage(page: Record<string, unknown>) {
  const { parentType, parentId } = extractParent(
    page.parent as Record<string, unknown> | undefined
  );
  return {
    id: String(page.id ?? ''),
    title: extractPageTitle(page),
    url: String(page.url ?? ''),
    icon: extractIcon(page.icon as Record<string, unknown> | null | undefined),
    lastEditedTime: String(page.last_edited_time ?? ''),
    parentType,
    parentId,
  };
}

function summarizeDatabase(db: Record<string, unknown>) {
  const { parentType, parentId } = extractParent(
    db.parent as Record<string, unknown> | undefined
  );
  const titleArr = (db.title ?? db.name) as RawRichText[] | undefined;
  const dataSources = Array.isArray(db.data_sources)
    ? (db.data_sources as { id?: string }[])
        .map((ds) => (ds.id ? String(ds.id) : ''))
        .filter(Boolean)
    : [];
  return {
    id: String(db.id ?? ''),
    kind: 'database' as const,
    title: plainText(titleArr).trim() || 'Untitled Database',
    url: String(db.url ?? ''),
    icon: extractIcon(db.icon as Record<string, unknown> | null | undefined),
    lastEditedTime: String(db.last_edited_time ?? ''),
    parentType,
    parentId,
    dataSourceIds: dataSources,
  };
}

/**
 * Resolves `parentType === 'block_id'` (e.g. a subpage placed inside a column/toggle/callout)
 * back to its owning page_id so the left tree nests it under the right folder!
 */
async function resolveBlockParents(
  token: string,
  items: { parentType: string; parentId: string | null }[]
) {
  const cache = new Map<string, { parentType: string; parentId: string | null }>();

  const resolveOne = async (
    blockId: string,
    depth = 0
  ): Promise<{ parentType: string; parentId: string | null }> => {
    const key = normalizeId(blockId);
    if (cache.has(key)) return cache.get(key)!;
    if (depth >= 4) return { parentType: 'block_id', parentId: blockId };
    try {
      const blk = await notionRequest(
        token,
        `/blocks/${encodeURIComponent(blockId)}`
      );
      const p = extractParent(blk.parent as Record<string, unknown> | undefined);
      const result =
        p.parentType === 'block_id' && p.parentId
          ? await resolveOne(p.parentId, depth + 1)
          : p;
      cache.set(key, result);
      return result;
    } catch {
      const fallback = { parentType: 'block_id', parentId: blockId };
      cache.set(key, fallback);
      return fallback;
    }
  };

  const uniqueBlockIds = Array.from(
    new Set(
      items
        .filter((it) => it.parentType === 'block_id' && it.parentId)
        .map((it) => it.parentId!)
    )
  ).slice(0, 30);

  await Promise.all(uniqueBlockIds.map((bid) => resolveOne(bid)));

  for (const it of items) {
    if (it.parentType === 'block_id' && it.parentId) {
      const resolved = cache.get(normalizeId(it.parentId));
      if (resolved && resolved.parentType !== 'block_id') {
        it.parentType = resolved.parentType;
        it.parentId = resolved.parentId;
      }
    }
  }
}

/**
 * Parses lightweight Markdown text into Notion block objects so users can paste
 * notes, headings, bullets, checklists, quotes, dividers, or code blocks straight into Notion.
 */
function markdownToNotionBlocks(markdown: string): Record<string, unknown>[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: Record<string, unknown>[] = [];
  const makeRichText = (content: string) => {
    // Notion limits each text.content chunk to 2000 chars
    const chunks: Record<string, unknown>[] = [];
    for (let i = 0; i < content.length; i += 1900) {
      chunks.push({
        type: 'text',
        text: { content: content.slice(i, i + 1900) },
      });
    }
    return chunks.length ? chunks : [{ type: 'text', text: { content: '' } }];
  };

  let i = 0;
  while (i < lines.length && blocks.length < 95) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim().toLowerCase() || 'plain text';
      const supportedLangs = new Set([
        'plain text', 'javascript', 'typescript', 'sql', 'python', 'html', 'css',
        'json', 'bash', 'shell', 'powershell', 'markdown', 'yaml', 'java', 'c',
        'c++', 'c#', 'go', 'rust', 'php', 'r', 'xml',
      ]);
      const finalLang = supportedLangs.has(lang) ? lang : 'plain text';
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++;
      blocks.push({
        object: 'block',
        type: 'code',
        code: {
          language: finalLang,
          rich_text: makeRichText(codeLines.join('\n')),
        },
      });
      continue;
    }

    if (!trimmed) {
      i++;
      continue;
    }

    if (trimmed === '---' || trimmed === '***') {
      blocks.push({ object: 'block', type: 'divider', divider: {} });
    } else if (trimmed.startsWith('### ')) {
      blocks.push({
        object: 'block',
        type: 'heading_3',
        heading_3: { rich_text: makeRichText(trimmed.slice(4)) },
      });
    } else if (trimmed.startsWith('## ')) {
      blocks.push({
        object: 'block',
        type: 'heading_2',
        heading_2: { rich_text: makeRichText(trimmed.slice(3)) },
      });
    } else if (trimmed.startsWith('# ')) {
      blocks.push({
        object: 'block',
        type: 'heading_1',
        heading_1: { rich_text: makeRichText(trimmed.slice(2)) },
      });
    } else if (/^-\s+\[( |x|X)\]\s+/.test(trimmed)) {
      const checked = /^-\s+\[(x|X)\]/.test(trimmed);
      blocks.push({
        object: 'block',
        type: 'to_do',
        to_do: {
          checked,
          rich_text: makeRichText(trimmed.replace(/^-\s+\[( |x|X)\]\s+/, '')),
        },
      });
    } else if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      blocks.push({
        object: 'block',
        type: 'bulleted_list_item',
        bulleted_list_item: { rich_text: makeRichText(trimmed.slice(2)) },
      });
    } else if (/^\d+\.\s+/.test(trimmed)) {
      blocks.push({
        object: 'block',
        type: 'numbered_list_item',
        numbered_list_item: {
          rich_text: makeRichText(trimmed.replace(/^\d+\.\s+/, '')),
        },
      });
    } else if (trimmed.startsWith('> ')) {
      blocks.push({
        object: 'block',
        type: 'quote',
        quote: { rich_text: makeRichText(trimmed.slice(2)) },
      });
    } else {
      blocks.push({
        object: 'block',
        type: 'paragraph',
        paragraph: { rich_text: makeRichText(rawLine) },
      });
    }
    i++;
  }

  return blocks;
}

function buildSingleNotionBlock(
  blockType: string,
  text: string,
  language?: string,
  checked?: boolean
): Record<string, unknown> {
  const safeRichText = [
    { type: 'text', text: { content: text.slice(0, 1950) } },
  ];
  switch (blockType) {
    case 'divider':
      return { object: 'block', type: 'divider', divider: {} };
    case 'heading_1':
      return {
        object: 'block',
        type: 'heading_1',
        heading_1: { rich_text: safeRichText },
      };
    case 'heading_2':
      return {
        object: 'block',
        type: 'heading_2',
        heading_2: { rich_text: safeRichText },
      };
    case 'heading_3':
      return {
        object: 'block',
        type: 'heading_3',
        heading_3: { rich_text: safeRichText },
      };
    case 'bulleted_list_item':
      return {
        object: 'block',
        type: 'bulleted_list_item',
        bulleted_list_item: { rich_text: safeRichText },
      };
    case 'numbered_list_item':
      return {
        object: 'block',
        type: 'numbered_list_item',
        numbered_list_item: { rich_text: safeRichText },
      };
    case 'to_do':
      return {
        object: 'block',
        type: 'to_do',
        to_do: { rich_text: safeRichText, checked: Boolean(checked) },
      };
    case 'quote':
      return {
        object: 'block',
        type: 'quote',
        quote: { rich_text: safeRichText },
      };
    case 'callout':
      return {
        object: 'block',
        type: 'callout',
        callout: {
          rich_text: safeRichText,
          icon: { type: 'emoji', emoji: '💡' },
        },
      };
    case 'code': {
      const lang = (language || 'plain text').toLowerCase();
      const supported = new Set([
        'plain text', 'javascript', 'typescript', 'sql', 'python', 'html', 'css',
        'json', 'bash', 'shell', 'powershell', 'markdown', 'yaml', 'java', 'c',
        'c++', 'c#', 'go', 'rust', 'php', 'r', 'xml',
      ]);
      return {
        object: 'block',
        type: 'code',
        code: {
          language: supported.has(lang) ? lang : 'plain text',
          rich_text: safeRichText,
        },
      };
    }
    default:
      return {
        object: 'block',
        type: 'paragraph',
        paragraph: { rich_text: safeRichText },
      };
  }
}

async function resolvePageTitlePropertyName(
  token: string,
  pageId: string
): Promise<string> {
  try {
    const pg = await notionRequest(token, `/pages/${encodeURIComponent(pageId)}`);
    const props = pg.properties as Record<string, { type?: string }> | undefined;
    if (props) {
      for (const [key, val] of Object.entries(props)) {
        if (val?.type === 'title') return key;
      }
    }
  } catch {
    // fallback
  }
  return 'title';
}

async function notionRequest(
  token: string,
  path: string,
  options: RequestInit = {}
) {
  const res = await fetch(`${NOTION_API_BASE}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Notion-Version': NOTION_VERSION,
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const msg =
      typeof data.message === 'string'
        ? data.message
        : `Notion API HTTP ${res.status}`;
    throw new Error(msg);
  }
  return data;
}

async function fetchBlockChildren(
  token: string,
  blockId: string,
  depth = 0
): Promise<{ blocks: BlockNode[]; truncated: boolean }> {
  const results: BlockNode[] = [];
  let cursor: string | undefined;
  let truncated = false;
  let loops = 0;

  while (loops < 4) {
    loops++;
    const qs = cursor
      ? `?page_size=100&start_cursor=${encodeURIComponent(cursor)}`
      : '?page_size=100';
    const data = await notionRequest(token, `/blocks/${blockId}/children${qs}`);
    const rawBlocks = Array.isArray(data.results)
      ? (data.results as Record<string, unknown>[])
      : [];

    for (const raw of rawBlocks) {
      if (raw.in_trash === true) continue;
      const type = String(raw.type ?? 'unsupported');
      const payload = (raw[type] ?? {}) as Record<string, unknown>;

      const node: BlockNode = {
        id: String(raw.id ?? ''),
        type,
        richText: mapRichText(payload.rich_text as RawRichText[] | undefined),
        color: typeof payload.color === 'string' ? payload.color : undefined,
      };

      if (type === 'code') {
        node.language =
          typeof payload.language === 'string' ? payload.language : 'plain text';
        node.caption = plainText(payload.caption as RawRichText[] | undefined);
      } else if (type === 'to_do') {
        node.checked = Boolean(payload.checked);
      } else if (type === 'callout') {
        node.icon = extractIcon(
          payload.icon as Record<string, unknown> | null | undefined
        );
      } else if (type === 'image') {
        const ext = payload.external as { url?: string } | undefined;
        const file = payload.file as { url?: string } | undefined;
        node.url = ext?.url ?? file?.url ?? undefined;
        node.caption = plainText(payload.caption as RawRichText[] | undefined);
      } else if (type === 'bookmark' || type === 'embed' || type === 'link_preview') {
        node.url = typeof payload.url === 'string' ? payload.url : undefined;
        node.caption = plainText(payload.caption as RawRichText[] | undefined);
      } else if (type === 'child_page') {
        // In Notion, a child_page block's own ID IS the target page ID!
        node.targetPageId = String(raw.id ?? '');
        node.richText = [
          {
            text: typeof payload.title === 'string' ? payload.title : 'Subpage',
            bold: true,
            italic: false,
            strikethrough: false,
            underline: false,
            code: false,
            color: 'default',
            href: null,
            targetPageId: String(raw.id ?? ''),
          },
        ];
      } else if (type === 'child_database') {
        node.targetDatabaseId = String(raw.id ?? '');
        node.richText = [
          {
            text: typeof payload.title === 'string' ? payload.title : 'Database',
            bold: true,
            italic: false,
            strikethrough: false,
            underline: false,
            code: false,
            color: 'default',
            href: null,
            targetDatabaseId: String(raw.id ?? ''),
          },
        ];
      } else if (type === 'link_to_page') {
        const linkType = String(payload.type ?? '');
        if (linkType === 'page_id' && typeof payload.page_id === 'string') {
          node.targetPageId = payload.page_id;
          node.richText = [
            {
              text: 'Linked Notion Page',
              bold: true,
              italic: false,
              strikethrough: false,
              underline: false,
              code: false,
              color: 'default',
              href: null,
              targetPageId: payload.page_id,
            },
          ];
        } else if (
          linkType === 'database_id' &&
          typeof payload.database_id === 'string'
        ) {
          node.targetDatabaseId = payload.database_id;
          node.richText = [
            {
              text: 'Linked Notion Database',
              bold: true,
              italic: false,
              strikethrough: false,
              underline: false,
              code: false,
              color: 'default',
              href: null,
              targetDatabaseId: payload.database_id,
            },
          ];
        }
      }

      if (type === 'table' && raw.has_children === true && depth < 2) {
        const rowsRes = await notionRequest(
          token,
          `/blocks/${node.id}/children?page_size=50`
        );
        const rows = Array.isArray(rowsRes.results)
          ? (rowsRes.results as Record<string, unknown>[])
          : [];
        node.tableCells = rows.map((r) => {
          const rowPayload = (r.table_row ?? {}) as { cells?: RawRichText[][] };
          return (rowPayload.cells ?? []).map((cell) => plainText(cell));
        });
      } else if (
        raw.has_children === true &&
        depth < 3 &&
        type !== 'child_page' &&
        type !== 'child_database'
      ) {
        // Handles toggles, column_list, column, callouts, nested lists, synced blocks!
        const childRes = await fetchBlockChildren(token, node.id, depth + 1);
        node.children = childRes.blocks;
        if (childRes.truncated) truncated = true;
      }

      results.push(node);
    }

    if (data.has_more === true && typeof data.next_cursor === 'string') {
      cursor = data.next_cursor;
    } else {
      break;
    }
  }

  if (loops >= 4) truncated = true;
  return { blocks: results, truncated };
}

function blocksToMarkdown(blocks: BlockNode[], indent = ''): string {
  const lines: string[] = [];
  for (const b of blocks) {
    const text = b.richText
      .map((s) => {
        let t = s.text;
        if (s.code) t = `\`${t}\``;
        if (s.bold) t = `**${t}**`;
        if (s.italic) t = `*${t}*`;
        if (s.href) t = `[${t}](${s.href})`;
        return t;
      })
      .join('');

    switch (b.type) {
      case 'heading_1':
        lines.push(`${indent}# ${text}`);
        break;
      case 'heading_2':
        lines.push(`${indent}## ${text}`);
        break;
      case 'heading_3':
        lines.push(`${indent}### ${text}`);
        break;
      case 'bulleted_list_item':
        lines.push(`${indent}- ${text}`);
        break;
      case 'numbered_list_item':
        lines.push(`${indent}1. ${text}`);
        break;
      case 'to_do':
        lines.push(`${indent}- [${b.checked ? 'x' : ' '}] ${text}`);
        break;
      case 'quote':
      case 'callout':
        lines.push(`${indent}> ${text}`);
        break;
      case 'code':
        lines.push(
          `${indent}\`\`\`${b.language || ''}\n${b.richText
            .map((s) => s.text)
            .join('')}\n${indent}\`\`\``
        );
        break;
      case 'divider':
        lines.push(`${indent}---`);
        break;
      case 'toggle':
        lines.push(`${indent}▸ **${text}**`);
        break;
      case 'child_page':
        lines.push(`${indent}- 📄 ${text}`);
        break;
      case 'child_database':
        lines.push(`${indent}- 🗂️ ${text}`);
        break;
      case 'table':
        if (b.tableCells?.length) {
          b.tableCells.forEach((row, i) => {
            lines.push(`${indent}| ${row.join(' | ')} |`);
            if (i === 0) {
              lines.push(`${indent}| ${row.map(() => '---').join(' | ')} |`);
            }
          });
        }
        break;
      case 'bookmark':
      case 'embed':
        if (b.url) lines.push(`${indent}[${b.caption || b.url}](${b.url})`);
        break;
      default:
        if (text.trim()) lines.push(`${indent}${text}`);
        break;
    }

    if (b.children?.length) {
      lines.push(blocksToMarkdown(b.children, `${indent}  `));
    }
  }
  return lines.join('\n\n');
}

async function resolveLinkTitles(token: string, blocks: BlockNode[]) {
  const flat: BlockNode[] = [];
  const walk = (list: BlockNode[]) => {
    for (const b of list) {
      flat.push(b);
      if (b.children?.length) walk(b.children);
    }
  };
  walk(blocks);

  const linkBlocks = flat.filter(
    (b) => b.type === 'link_to_page' && b.targetPageId
  );
  await Promise.all(
    linkBlocks.slice(0, 10).map(async (b) => {
      try {
        const pg = await notionRequest(
          token,
          `/pages/${encodeURIComponent(b.targetPageId!)}`
        );
        const summary = summarizePage(pg);
        b.icon = summary.icon;
        b.url = summary.url;
        b.richText = [
          {
            text: summary.title,
            bold: true,
            italic: false,
            strikethrough: false,
            underline: false,
            code: false,
            color: 'default',
            href: null,
            targetPageId: summary.id,
          },
        ];
      } catch {
        // leave default label if page not shared with integration
      }
    })
  );
}

async function queryDatabasePages(token: string, databaseId: string) {
  // Notion 2025-09-03 / 2026-12-01 decoupled databases and data_sources.
  const db = await notionRequest(
    token,
    `/databases/${encodeURIComponent(databaseId)}`
  );
  const title = plainText(db.title as RawRichText[] | undefined) || 'Database';
  const dataSources = Array.isArray(db.data_sources)
    ? (db.data_sources as { id?: string; name?: string }[])
    : [];

  let rows: Record<string, unknown>[] = [];
  if (dataSources.length > 0 && dataSources[0].id) {
    const dsId = dataSources[0].id;
    const q = await notionRequest(
      token,
      `/data_sources/${encodeURIComponent(dsId)}/query`,
      {
        method: 'POST',
        body: JSON.stringify({ page_size: 100 }),
      }
    );
    rows = Array.isArray(q.results)
      ? (q.results as Record<string, unknown>[])
      : [];
  } else {
    // Fallback if this workspace/object itself is a data source ID
    try {
      const q = await notionRequest(
        token,
        `/data_sources/${encodeURIComponent(databaseId)}/query`,
        {
          method: 'POST',
          body: JSON.stringify({ page_size: 100 }),
        }
      );
      rows = Array.isArray(q.results)
        ? (q.results as Record<string, unknown>[])
        : [];
    } catch {
      rows = [];
    }
  }

  const pages = rows
    .filter((r) => r.in_trash !== true)
    .map(summarizePage);

  return {
    database: {
      id: String(db.id ?? databaseId),
      title,
      url: String(db.url ?? ''),
      icon: extractIcon(db.icon as Record<string, unknown> | null | undefined),
      parentId: normalizeId(extractParent(db.parent as Record<string, unknown> | undefined).parentId) || null,
    },
    pages,
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const expectedSyncCode = Deno.env.get('GOAL_SYNC_CODE')?.trim();
  if (expectedSyncCode) {
    const provided = req.headers.get('x-sync-code')?.trim();
    if (!provided || provided !== expectedSyncCode) {
      return jsonResponse({ error: 'Invalid Sync Code.' }, 401);
    }
  }

  const notionToken = Deno.env.get('NOTION_TOKEN')?.trim();

  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }

  const action = String(body.action ?? 'status');

  if (action === 'status') {
    return jsonResponse({
      configured: Boolean(notionToken),
      message: notionToken
        ? 'Notion integration token is configured.'
        : 'NOTION_TOKEN secret is not set on Supabase yet.',
    });
  }

  if (!notionToken) {
    return jsonResponse(
      {
        error:
          'NOTION_TOKEN secret is missing. Set it with: npx --yes supabase secrets set NOTION_TOKEN=ntn_...',
      },
      400
    );
  }

  try {
    if (action === 'search') {
      const query = typeof body.query === 'string' ? body.query.trim() : '';
      const allPages: (ReturnType<typeof summarizePage> & { kind: 'page' })[] = [];
      const allDatabases: ReturnType<typeof summarizeDatabase>[] = [];
      let cursor: string | undefined;
      let loops = 0;

      // Unfiltered search returns pages + data_sources/databases so the entire nested tree builds properly
      while (loops < 4) {
        loops++;
        const searchBody: Record<string, unknown> = {
          sort: { direction: 'descending', timestamp: 'last_edited_time' },
          page_size: 100,
        };
        if (query) {
          searchBody.query = query;
          searchBody.filter = { property: 'object', value: 'page' };
        }
        if (cursor) searchBody.start_cursor = cursor;

        const data = await notionRequest(notionToken, '/search', {
          method: 'POST',
          body: JSON.stringify(searchBody),
        });

        const results = Array.isArray(data.results)
          ? (data.results as Record<string, unknown>[])
          : [];

        for (const obj of results) {
          if (obj.in_trash === true) continue;
          const kind = String(obj.object ?? '');
          if (kind === 'page') {
            allPages.push({ ...summarizePage(obj), kind: 'page' });
          } else if (kind === 'database' || kind === 'data_source') {
            allDatabases.push(summarizeDatabase(obj));
          }
        }

        if (
          !query &&
          data.has_more === true &&
          typeof data.next_cursor === 'string'
        ) {
          cursor = data.next_cursor;
        } else {
          break;
        }
      }

      // Resolve subpages living inside columns/toggles/callouts back to their owning page
      await resolveBlockParents(notionToken, [...allPages, ...allDatabases]);

      // Map data_source_id -> owning database_id when available
      const dsToDb = new Map<string, string>();
      for (const db of allDatabases) {
        for (const dsId of db.dataSourceIds) {
          dsToDb.set(normalizeId(dsId), db.id);
        }
      }
      for (const p of allPages) {
        if (p.parentType === 'data_source_id' && p.parentId) {
          const dbId = dsToDb.get(normalizeId(p.parentId));
          if (dbId) {
            p.parentId = dbId;
          }
        }
      }

      return jsonResponse({ pages: allPages, databases: allDatabases });
    }

    if (action === 'page') {
      const pageId = typeof body.pageId === 'string' ? body.pageId.trim() : '';
      if (!pageId) {
        return jsonResponse({ error: 'pageId is required' }, 400);
      }

      const [pageData, childRes] = await Promise.all([
        notionRequest(notionToken, `/pages/${encodeURIComponent(pageId)}`),
        fetchBlockChildren(notionToken, pageId, 0),
      ]);

      await resolveLinkTitles(notionToken, childRes.blocks);

      return jsonResponse({
        page: summarizePage(pageData),
        blocks: childRes.blocks,
        markdown: blocksToMarkdown(childRes.blocks),
        truncated: childRes.truncated,
      });
    }

    if (action === 'database') {
      const databaseId =
        typeof body.databaseId === 'string' ? body.databaseId.trim() : '';
      if (!databaseId) {
        return jsonResponse({ error: 'databaseId is required' }, 400);
      }
      const result = await queryDatabasePages(notionToken, databaseId);
      return jsonResponse(result);
    }

    if (action === 'create_page') {
      const parentPageId =
        typeof body.parentPageId === 'string' ? body.parentPageId.trim() : '';
      const title =
        typeof body.title === 'string' ? body.title.trim() : 'Untitled';
      const icon = typeof body.icon === 'string' ? body.icon.trim() : '';
      const content = typeof body.content === 'string' ? body.content : '';

      if (!parentPageId) {
        return jsonResponse(
          {
            error:
              'Select a parent folder (Notion internal connections require a parent page like Data analytics).',
          },
          400
        );
      }

      const payload: Record<string, unknown> = {
        parent: { page_id: parentPageId },
        properties: {
          title: [{ type: 'text', text: { content: title || 'Untitled' } }],
        },
      };
      if (icon) {
        payload.icon = { type: 'emoji', emoji: icon };
      }
      if (content.trim()) {
        const initialBlocks = markdownToNotionBlocks(content);
        if (initialBlocks.length > 0) {
          payload.children = initialBlocks;
        }
      }

      const created = await notionRequest(notionToken, '/pages', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      const createdId = String(created.id ?? '');
      const childRes = createdId
        ? await fetchBlockChildren(notionToken, createdId, 0)
        : { blocks: [], truncated: false };

      return jsonResponse({
        page: summarizePage(created),
        blocks: childRes.blocks,
        markdown: blocksToMarkdown(childRes.blocks),
        truncated: childRes.truncated,
      });
    }

    if (action === 'update_page') {
      const pageId = typeof body.pageId === 'string' ? body.pageId.trim() : '';
      if (!pageId) {
        return jsonResponse({ error: 'pageId is required' }, 400);
      }

      const patch: Record<string, unknown> = {};
      if (typeof body.title === 'string') {
        const titleKey = await resolvePageTitlePropertyName(notionToken, pageId);
        patch.properties = {
          [titleKey]: [
            { type: 'text', text: { content: body.title.trim() || 'Untitled' } },
          ],
        };
      }
      if (typeof body.icon === 'string' && body.icon.trim()) {
        patch.icon = { type: 'emoji', emoji: body.icon.trim() };
      }

      const updated = await notionRequest(
        notionToken,
        `/pages/${encodeURIComponent(pageId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify(patch),
        }
      );

      return jsonResponse({ page: summarizePage(updated) });
    }

    if (action === 'delete_page') {
      const pageId = typeof body.pageId === 'string' ? body.pageId.trim() : '';
      if (!pageId) {
        return jsonResponse({ error: 'pageId is required' }, 400);
      }

      await notionRequest(notionToken, `/pages/${encodeURIComponent(pageId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ in_trash: true }),
      });

      return jsonResponse({ ok: true, pageId });
    }

    if (action === 'move_page') {
      const pageId = typeof body.pageId === 'string' ? body.pageId.trim() : '';
      const targetParentPageId =
        typeof body.targetParentPageId === 'string'
          ? body.targetParentPageId.trim()
          : '';
      if (!pageId || !targetParentPageId) {
        return jsonResponse(
          { error: 'pageId and targetParentPageId are required.' },
          400
        );
      }
      if (normalizeId(pageId) === normalizeId(targetParentPageId)) {
        return jsonResponse(
          { error: 'Cannot move a folder into itself.' },
          400
        );
      }

      const moved = await notionRequest(
        notionToken,
        `/pages/${encodeURIComponent(pageId)}/move`,
        {
          method: 'POST',
          body: JSON.stringify({
            parent: {
              type: 'page_id',
              page_id: targetParentPageId,
            },
          }),
        }
      );

      return jsonResponse({ page: summarizePage(moved) });
    }

    if (action === 'append_blocks') {
      const pageId = typeof body.pageId === 'string' ? body.pageId.trim() : '';
      if (!pageId) {
        return jsonResponse({ error: 'pageId is required' }, 400);
      }

      let children: Record<string, unknown>[] = [];
      if (typeof body.markdown === 'string' && body.markdown.trim()) {
        children = markdownToNotionBlocks(body.markdown);
      } else if (typeof body.blockType === 'string') {
        const text = typeof body.text === 'string' ? body.text : '';
        const language =
          typeof body.language === 'string' ? body.language : undefined;
        const checked =
          typeof body.checked === 'boolean' ? body.checked : undefined;
        if (body.blockType === 'divider' || text.trim()) {
          children = [
            buildSingleNotionBlock(body.blockType, text, language, checked),
          ];
        }
      }

      if (children.length === 0) {
        return jsonResponse({ error: 'No content to add.' }, 400);
      }

      await notionRequest(
        notionToken,
        `/blocks/${encodeURIComponent(pageId)}/children`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            position: { type: 'end' },
            children,
          }),
        }
      );

      const childRes = await fetchBlockChildren(notionToken, pageId, 0);
      await resolveLinkTitles(notionToken, childRes.blocks);
      return jsonResponse({
        blocks: childRes.blocks,
        markdown: blocksToMarkdown(childRes.blocks),
        truncated: childRes.truncated,
      });
    }

    if (action === 'update_block') {
      const blockId =
        typeof body.blockId === 'string' ? body.blockId.trim() : '';
      const blockType =
        typeof body.type === 'string' ? body.type.trim() : 'paragraph';
      if (!blockId) {
        return jsonResponse({ error: 'blockId is required' }, 400);
      }

      const text = typeof body.text === 'string' ? body.text : '';
      const payload: Record<string, unknown> = {};

      if (blockType === 'to_do') {
        const inner: Record<string, unknown> = {};
        if (typeof body.checked === 'boolean') inner.checked = body.checked;
        if (typeof body.text === 'string') {
          inner.rich_text = [
            { type: 'text', text: { content: text.slice(0, 1950) } },
          ];
        }
        payload.to_do = inner;
      } else if (blockType === 'code') {
        const inner: Record<string, unknown> = {
          rich_text: [{ type: 'text', text: { content: text.slice(0, 1950) } }],
        };
        if (typeof body.language === 'string' && body.language.trim()) {
          inner.language = body.language.trim();
        }
        payload.code = inner;
      } else {
        payload[blockType] = {
          rich_text: [{ type: 'text', text: { content: text.slice(0, 1950) } }],
        };
      }

      await notionRequest(
        notionToken,
        `/blocks/${encodeURIComponent(blockId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        }
      );

      return jsonResponse({ ok: true, blockId });
    }

    if (action === 'delete_block') {
      const blockId =
        typeof body.blockId === 'string' ? body.blockId.trim() : '';
      if (!blockId) {
        return jsonResponse({ error: 'blockId is required' }, 400);
      }

      await notionRequest(
        notionToken,
        `/blocks/${encodeURIComponent(blockId)}`,
        {
          method: 'DELETE',
        }
      );

      return jsonResponse({ ok: true, blockId });
    }

    return jsonResponse({ error: `Unknown action: ${action}` }, 400);
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Notion API request failed' },
      500
    );
  }
});
