import { useState } from 'react';
import {
  Check,
  Copy,
  ChevronRight,
  ExternalLink,
  FileText,
  Database,
  ArrowUpRight,
  FolderOpen,
  Pencil,
  Trash2,
  X,
  Loader2,
} from 'lucide-react';
import {
  NotionBlockNode,
  NotionRichTextSegment,
  extractNotionPageIdFromUrl,
} from '../utils/notionSync';

export interface NotionNavigationCallbacks {
  onOpenPage?: (pageId: string, titleHint?: string) => void;
  onOpenDatabase?: (databaseId: string, titleHint?: string) => void;
  onUpdateBlock?: (
    blockId: string,
    type: string,
    patch: { text?: string; checked?: boolean; language?: string }
  ) => Promise<void> | void;
  onDeleteBlock?: (blockId: string) => Promise<void> | void;
}

const EDITABLE_BLOCK_TYPES = new Set([
  'paragraph',
  'heading_1',
  'heading_2',
  'heading_3',
  'bulleted_list_item',
  'numbered_list_item',
  'to_do',
  'quote',
  'callout',
  'code',
]);

function RichText({
  segments,
  nav,
}: {
  segments: NotionRichTextSegment[];
  nav?: NotionNavigationCallbacks;
}) {
  if (!segments?.length) return null;
  return (
    <>
      {segments.map((seg, i) => {
        let content: React.ReactNode = seg.text;

        if (seg.code) {
          content = (
            <code className="rounded-md bg-violet-500/12 dark:bg-white/10 px-1.5 py-0.5 font-mono-num text-[0.86em] text-violet-700 dark:text-cyan-300">
              {content}
            </code>
          );
        }
        if (seg.bold) content = <strong className="font-semibold">{content}</strong>;
        if (seg.italic) content = <em className="italic">{content}</em>;
        if (seg.underline) content = <span className="underline">{content}</span>;
        if (seg.strikethrough)
          content = <span className="line-through opacity-70">{content}</span>;

        if (seg.targetPageId && nav?.onOpenPage) {
          return (
            <button
              key={i}
              type="button"
              onClick={() => nav.onOpenPage!(seg.targetPageId!, seg.text)}
              className="inline-flex items-center gap-1 rounded-md bg-violet-500/12 hover:bg-violet-500/22 px-1.5 py-0.5 font-medium text-violet-600 dark:text-violet-300 transition cursor-pointer align-baseline"
            >
              <FileText className="h-3 w-3 shrink-0" />
              {content}
            </button>
          );
        }

        if (seg.targetDatabaseId && nav?.onOpenDatabase) {
          return (
            <button
              key={i}
              type="button"
              onClick={() => nav.onOpenDatabase!(seg.targetDatabaseId!, seg.text)}
              className="inline-flex items-center gap-1 rounded-md bg-cyan-500/12 hover:bg-cyan-500/22 px-1.5 py-0.5 font-medium text-cyan-600 dark:text-cyan-300 transition cursor-pointer align-baseline"
            >
              <Database className="h-3 w-3 shrink-0" />
              {content}
            </button>
          );
        }

        if (seg.href) {
          const internalId = extractNotionPageIdFromUrl(seg.href);
          if (internalId && nav?.onOpenPage) {
            return (
              <button
                key={i}
                type="button"
                onClick={() => nav.onOpenPage!(internalId, seg.text)}
                className="text-violet-600 dark:text-violet-300 underline decoration-violet-500/40 hover:decoration-violet-500 cursor-pointer font-medium"
                title="Open inside GOAL"
              >
                {content}
              </button>
            );
          }

          return (
            <a
              key={i}
              href={seg.href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-cyan-600 dark:text-cyan-400 underline decoration-cyan-500/40 hover:decoration-cyan-500"
            >
              {content}
            </a>
          );
        }

        return <span key={i}>{content}</span>;
      })}
    </>
  );
}

function CodeBlock({
  block,
  onEdit,
  onDelete,
}: {
  block: NotionBlockNode;
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const code = block.richText.map((s) => s.text).join('');

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  }

  return (
    <div className="my-3 rounded-2xl border border-slate-300/60 dark:border-white/10 bg-[#0d111d] text-slate-100 overflow-hidden">
      <div className="flex items-center justify-between px-3.5 py-2 border-b border-white/10 bg-white/[0.03] text-[11px] text-slate-400">
        <span className="font-mono-num uppercase tracking-wider">
          {block.language || 'code'}
        </span>
        <div className="flex items-center gap-1">
          {onEdit && (
            <button
              type="button"
              onClick={onEdit}
              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 hover:bg-white/10 text-slate-300 transition cursor-pointer"
              title="Edit code block"
            >
              <Pencil className="h-3 w-3" />
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              onClick={onDelete}
              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 transition cursor-pointer"
              title="Delete block"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 hover:bg-white/10 text-slate-300 transition cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-emerald-400" /> Copied
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" /> Copy
              </>
            )}
          </button>
        </div>
      </div>
      <pre className="overflow-x-auto p-3.5 text-xs font-mono-num leading-relaxed whitespace-pre">
        {code}
      </pre>
      {block.caption && (
        <p className="px-3.5 py-1.5 text-[11px] text-slate-400 border-t border-white/10">
          {block.caption}
        </p>
      )}
    </div>
  );
}

function ToggleBlock({
  block,
  nav,
}: {
  block: NotionBlockNode;
  nav?: NotionNavigationCallbacks;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="my-2 rounded-xl border border-slate-200/70 dark:border-white/[0.08] bg-white/40 dark:bg-white/[0.02]">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center gap-2 px-3 py-2 text-left text-sm font-medium cursor-pointer"
      >
        <ChevronRight
          className={`h-4 w-4 text-slate-400 transition-transform shrink-0 ${
            open ? 'rotate-90 text-violet-500' : ''
          }`}
        />
        <span className="flex-1">
          <RichText segments={block.richText} nav={nav} />
        </span>
      </button>
      {open && block.children?.length ? (
        <div className="px-5 pb-3 pt-1 border-t border-slate-200/60 dark:border-white/[0.06]">
          <NotionBlockRenderer blocks={block.children} {...nav} />
        </div>
      ) : null}
    </div>
  );
}

export function NotionBlockRenderer({
  blocks,
  onOpenPage,
  onOpenDatabase,
  onUpdateBlock,
  onDeleteBlock,
}: {
  blocks: NotionBlockNode[];
  onOpenPage?: (pageId: string, titleHint?: string) => void;
  onOpenDatabase?: (databaseId: string, titleHint?: string) => void;
  onUpdateBlock?: NotionNavigationCallbacks['onUpdateBlock'];
  onDeleteBlock?: NotionNavigationCallbacks['onDeleteBlock'];
}) {
  const nav: NotionNavigationCallbacks = {
    onOpenPage,
    onOpenDatabase,
    onUpdateBlock,
    onDeleteBlock,
  };

  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState('');
  const [draftLang, setDraftLang] = useState('plain text');
  const [savingId, setSavingId] = useState<string | null>(null);

  function startEdit(block: NotionBlockNode) {
    setEditingBlockId(block.id);
    setDraftText(block.richText.map((s) => s.text).join(''));
    setDraftLang(block.language || 'plain text');
  }

  async function saveEdit(block: NotionBlockNode) {
    if (!onUpdateBlock) return;
    setSavingId(block.id);
    try {
      await onUpdateBlock(block.id, block.type, {
        text: draftText,
        language: block.type === 'code' ? draftLang : undefined,
        checked: block.type === 'to_do' ? block.checked : undefined,
      });
      setEditingBlockId(null);
    } finally {
      setSavingId(null);
    }
  }

  const wrapEditable = (block: NotionBlockNode, inner: React.ReactNode) => {
    const canEdit = Boolean(onUpdateBlock && EDITABLE_BLOCK_TYPES.has(block.type));
    const canDelete = Boolean(
      onDeleteBlock &&
        block.type !== 'child_page' &&
        block.type !== 'child_database' &&
        block.type !== 'column_list' &&
        block.type !== 'column'
    );

    if (editingBlockId === block.id) {
      return (
        <div
          key={block.id}
          className="my-1.5 rounded-2xl border border-violet-500/50 bg-violet-500/[0.06] p-3 space-y-2"
        >
          {block.type === 'code' && (
            <select
              value={draftLang}
              onChange={(e) => setDraftLang(e.target.value)}
              className="rounded-lg border border-slate-300/60 dark:border-white/15 bg-white dark:bg-[#161b2c] px-2 py-1 text-[11px] font-mono-num outline-none"
            >
              {[
                'plain text',
                'sql',
                'javascript',
                'typescript',
                'python',
                'html',
                'css',
                'json',
              ].map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          )}
          <textarea
            rows={block.type === 'code' ? 5 : 2}
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setEditingBlockId(null);
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                saveEdit(block);
              }
            }}
            autoFocus
            className="w-full rounded-xl border border-slate-300/60 dark:border-white/12 bg-white/90 dark:bg-[#0d111d] px-3 py-2 text-xs sm:text-sm font-mono-num outline-none focus:border-violet-500 resize-y"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] text-slate-400">
              Ctrl+Enter to save • Esc to cancel
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setEditingBlockId(null)}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-slate-500 hover:bg-slate-200/60 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="h-3 w-3" /> Cancel
              </button>
              <button
                type="button"
                disabled={savingId === block.id}
                onClick={() => saveEdit(block)}
                className="inline-flex items-center gap-1 rounded-lg bg-violet-600 hover:bg-violet-500 px-3 py-1 text-[11px] font-semibold text-white cursor-pointer disabled:opacity-50"
              >
                {savingId === block.id ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Check className="h-3 w-3" />
                )}
                Save to Notion
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (!canEdit && !canDelete) {
      return <div key={block.id}>{inner}</div>;
    }

    return (
      <div
        key={block.id}
        className="group/blk relative rounded-xl -mx-2 px-2 py-0.5 hover:bg-slate-200/35 dark:hover:bg-white/[0.03] transition"
      >
        <div className={canEdit || canDelete ? 'pr-14' : ''}>{inner}</div>
        <div className="opacity-0 group-hover/blk:opacity-100 focus-within:opacity-100 transition absolute right-1.5 top-1 flex items-center gap-0.5 rounded-lg bg-white/90 dark:bg-[#14192a]/95 border border-slate-200/80 dark:border-white/10 shadow-sm p-0.5">
          {canEdit && (
            <button
              type="button"
              onClick={() => startEdit(block)}
              className="rounded-md p-1 text-slate-400 hover:text-violet-500 hover:bg-violet-500/10 cursor-pointer"
              title="Edit in Notion"
            >
              <Pencil className="h-3 w-3" />
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={() => onDeleteBlock?.(block.id)}
              className="rounded-md p-1 text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
              title="Delete block in Notion"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-1.5 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
      {blocks.map((block) => {
        switch (block.type) {
          case 'heading_1':
            return wrapEditable(
              block,
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight pt-3 pb-1 text-slate-900 dark:text-white">
                <RichText segments={block.richText} nav={nav} />
              </h1>
            );
          case 'heading_2':
            return wrapEditable(
              block,
              <h2 className="text-lg sm:text-xl font-bold tracking-tight pt-2.5 pb-0.5 text-slate-900 dark:text-white border-b border-slate-200/60 dark:border-white/[0.07]">
                <RichText segments={block.richText} nav={nav} />
              </h2>
            );
          case 'heading_3':
            return wrapEditable(
              block,
              <h3 className="text-base font-semibold pt-2 text-violet-700 dark:text-violet-300">
                <RichText segments={block.richText} nav={nav} />
              </h3>
            );
          case 'paragraph':
            if (!block.richText.length) {
              return <div key={block.id} className="h-2" />;
            }
            return wrapEditable(
              block,
              <div className="space-y-1">
                <p>
                  <RichText segments={block.richText} nav={nav} />
                </p>
                {block.children?.length ? (
                  <div className="pl-5">
                    <NotionBlockRenderer blocks={block.children} {...nav} />
                  </div>
                ) : null}
              </div>
            );
          case 'column_list':
            return block.children?.length ? (
              <div
                key={block.id}
                className="my-3 grid grid-cols-1 md:grid-cols-2 gap-4"
              >
                {block.children.map((col) => (
                  <div key={col.id} className="min-w-0">
                    {col.children?.length ? (
                      <NotionBlockRenderer blocks={col.children} {...nav} />
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null;
          case 'column':
          case 'synced_block':
            return block.children?.length ? (
              <div key={block.id} className="space-y-2">
                <NotionBlockRenderer blocks={block.children} {...nav} />
              </div>
            ) : null;
          case 'bulleted_list_item':
            return wrapEditable(
              block,
              <div className="space-y-1">
                <div className="flex items-start gap-2.5 pl-1">
                  <span className="mt-2 h-1.5 w-1.5 rounded-full bg-violet-500 shrink-0" />
                  <span className="flex-1">
                    <RichText segments={block.richText} nav={nav} />
                  </span>
                </div>
                {block.children?.length ? (
                  <div className="pl-6">
                    <NotionBlockRenderer blocks={block.children} {...nav} />
                  </div>
                ) : null}
              </div>
            );
          case 'numbered_list_item':
            return wrapEditable(
              block,
              <div className="space-y-1">
                <div className="flex items-start gap-2.5 pl-1">
                  <span className="mt-0.5 font-mono-num text-xs font-bold text-cyan-500 shrink-0">
                    •
                  </span>
                  <span className="flex-1">
                    <RichText segments={block.richText} nav={nav} />
                  </span>
                </div>
                {block.children?.length ? (
                  <div className="pl-6">
                    <NotionBlockRenderer blocks={block.children} {...nav} />
                  </div>
                ) : null}
              </div>
            );
          case 'to_do':
            return wrapEditable(
              block,
              <div className="flex items-start gap-2.5 pl-1">
                <button
                  type="button"
                  disabled={!onUpdateBlock}
                  onClick={() =>
                    onUpdateBlock?.(block.id, 'to_do', {
                      checked: !block.checked,
                    })
                  }
                  className={`mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                    onUpdateBlock ? 'cursor-pointer' : 'cursor-default'
                  } ${
                    block.checked
                      ? 'border-emerald-500 bg-emerald-500 text-white'
                      : onUpdateBlock
                      ? 'border-slate-300 dark:border-white/25 hover:border-emerald-500'
                      : 'border-slate-300 dark:border-white/25'
                  }`}
                  title={onUpdateBlock ? 'Toggle checkbox in Notion' : undefined}
                >
                  {block.checked && <Check className="h-3 w-3 stroke-[3]" />}
                </button>
                <span className={block.checked ? 'line-through opacity-60' : ''}>
                  <RichText segments={block.richText} nav={nav} />
                </span>
              </div>
            );
          case 'callout':
            return wrapEditable(
              block,
              <div className="my-2 flex items-start gap-3 rounded-2xl border border-amber-500/25 bg-amber-500/[0.08] p-3.5">
                <span className="text-base leading-none mt-0.5 shrink-0">
                  {block.icon && !block.icon.startsWith('http') ? block.icon : '💡'}
                </span>
                <div className="flex-1 space-y-1 min-w-0">
                  <p>
                    <RichText segments={block.richText} nav={nav} />
                  </p>
                  {block.children?.length ? (
                    <NotionBlockRenderer blocks={block.children} {...nav} />
                  ) : null}
                </div>
              </div>
            );
          case 'quote':
            return wrapEditable(
              block,
              <blockquote className="my-2 border-l-3 border-violet-500/60 pl-3.5 italic text-slate-600 dark:text-slate-300">
                <RichText segments={block.richText} nav={nav} />
              </blockquote>
            );
          case 'code':
            if (editingBlockId === block.id) {
              return wrapEditable(block, null);
            }
            return (
              <CodeBlock
                key={block.id}
                block={block}
                onEdit={onUpdateBlock ? () => startEdit(block) : undefined}
                onDelete={onDeleteBlock ? () => onDeleteBlock(block.id) : undefined}
              />
            );
          case 'divider':
            return wrapEditable(
              block,
              <hr className="my-3 border-slate-200/80 dark:border-white/10" />
            );
          case 'toggle':
            return <ToggleBlock key={block.id} block={block} nav={nav} />;
          case 'table':
            return block.tableCells?.length ? (
              <div
                key={block.id}
                className="my-3 overflow-x-auto rounded-2xl border border-slate-200/70 dark:border-white/10"
              >
                <table className="w-full text-left text-xs border-collapse">
                  <tbody>
                    {block.tableCells.map((row, ri) => (
                      <tr
                        key={ri}
                        className={
                          ri === 0
                            ? 'bg-slate-100/80 dark:bg-white/[0.06] font-semibold'
                            : 'border-t border-slate-200/60 dark:border-white/[0.06]'
                        }
                      >
                        {row.map((cell, ci) => (
                          <td key={ci} className="px-3 py-2 whitespace-nowrap">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null;
          case 'image':
            return block.url ? (
              <figure key={block.id} className="my-3 space-y-1.5">
                <img
                  src={block.url}
                  alt={block.caption || 'Notion note image'}
                  className="max-h-96 rounded-2xl border border-slate-200/70 dark:border-white/10 object-contain"
                  loading="lazy"
                />
                {block.caption && (
                  <figcaption className="text-xs text-slate-400">
                    {block.caption}
                  </figcaption>
                )}
              </figure>
            ) : null;
          case 'child_page':
          case 'link_to_page': {
            const title =
              block.richText.map((s) => s.text).join('') || 'Subpage';
            const targetPageId = block.targetPageId || block.id;
            const targetDbId = block.targetDatabaseId;

            if (targetDbId && onOpenDatabase) {
              return (
                <button
                  key={block.id}
                  type="button"
                  onClick={() => onOpenDatabase(targetDbId, title)}
                  className="group my-2 w-full flex items-center justify-between gap-3 rounded-2xl border border-cyan-500/25 bg-cyan-500/[0.06] hover:bg-cyan-500/[0.14] hover:border-cyan-500/45 px-4 py-3 text-left transition cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-500 shrink-0">
                      <Database className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold truncate">{title}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Open database inside GOAL
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-cyan-500 group-hover:translate-x-0.5 transition-transform shrink-0" />
                </button>
              );
            }

            return (
              <button
                key={block.id}
                type="button"
                onClick={() => onOpenPage?.(targetPageId, title)}
                className="group my-2 w-full flex items-center justify-between gap-3 rounded-2xl border border-violet-500/25 bg-violet-500/[0.06] hover:bg-violet-500/[0.14] hover:border-violet-500/45 px-4 py-3 text-left transition cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-500/15 text-violet-500 shrink-0 text-sm">
                    {block.icon && !block.icon.startsWith('http') ? (
                      block.icon
                    ) : (
                      <FolderOpen className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold truncate text-slate-900 dark:text-white">
                      {title}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Open page inside GOAL
                    </p>
                  </div>
                </div>
                <ArrowUpRight className="h-4 w-4 text-violet-500 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0" />
              </button>
            );
          }
          case 'child_database': {
            const title =
              block.richText.map((s) => s.text).join('') || 'Database';
            const dbId = block.targetDatabaseId || block.id;
            return (
              <button
                key={block.id}
                type="button"
                onClick={() => onOpenDatabase?.(dbId, title)}
                className="group my-2 w-full flex items-center justify-between gap-3 rounded-2xl border border-cyan-500/25 bg-cyan-500/[0.06] hover:bg-cyan-500/[0.14] hover:border-cyan-500/45 px-4 py-3 text-left transition cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-500 shrink-0">
                    <Database className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold truncate text-slate-900 dark:text-white">
                      {title}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Open database pages inside GOAL
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-cyan-500 group-hover:translate-x-0.5 transition-transform shrink-0" />
              </button>
            );
          }
          case 'bookmark':
          case 'embed':
          case 'link_preview': {
            if (!block.url) return null;
            const internalId = extractNotionPageIdFromUrl(block.url);
            if (internalId && onOpenPage) {
              return (
                <button
                  key={block.id}
                  type="button"
                  onClick={() =>
                    onOpenPage(internalId, block.caption || 'Linked Page')
                  }
                  className="group my-2 w-full flex items-center justify-between gap-3 rounded-2xl border border-violet-500/25 bg-violet-500/[0.06] hover:bg-violet-500/[0.14] px-3.5 py-2.5 text-xs font-medium text-violet-600 dark:text-violet-300 transition cursor-pointer"
                >
                  <span className="truncate flex items-center gap-2">
                    <FileText className="h-3.5 w-3.5 shrink-0" />
                    {block.caption || block.url}
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                </button>
              );
            }
            return (
              <a
                key={block.id}
                href={block.url}
                target="_blank"
                rel="noopener noreferrer"
                className="my-2 flex items-center justify-between gap-2 rounded-xl border border-cyan-500/25 bg-cyan-500/[0.06] px-3.5 py-2.5 text-xs font-medium text-cyan-600 dark:text-cyan-300 hover:bg-cyan-500/12 transition"
              >
                <span className="truncate">{block.caption || block.url}</span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
              </a>
            );
          }
          default:
            return null;
        }
      })}
    </div>
  );
}
