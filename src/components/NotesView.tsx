import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  ExternalLink,
  RotateCw,
  RefreshCw,
  Check,
  Copy,
  FileText,
  Sparkles,
  AlertCircle,
  Loader2,
  ChevronRight,
  ArrowLeft,
  Database,
  Folder,
  FolderOpen,
  PlusCircle,
  Plus,
  Trash2,
  Pencil,
  Send,
  X,
  GripVertical,
  FolderInput,
} from 'lucide-react';
import { SupabaseSyncConfig } from '../utils/supabaseSync';
import {
  NOTION_SETUP_COMMANDS,
  NotionDatabaseDetail,
  NotionPageDetail,
  NotionPageSummary,
  appendNotionBlocks,
  checkNotionStatus,
  createNotionPage,
  deleteNotionBlock,
  deleteNotionPage,
  fetchNotionDatabase,
  fetchNotionPage,
  moveNotionPage,
  normalizeNotionId,
  searchNotionPages,
  updateNotionBlock,
  updateNotionPage,
} from '../utils/notionSync';
import { NotionBlockRenderer } from './NotionBlockRenderer';
import { useIsMobile } from '../hooks/useIsMobile';

interface NotesViewProps {
  todayKey: string;
  syncConfig: SupabaseSyncConfig;
  onSendToRevision: (text: string, topicId: string, createdDateKey: string) => void;
}

interface Crumb {
  kind: 'page' | 'database';
  id: string;
  title: string;
}

interface TreeNode extends NotionPageSummary {
  children: TreeNode[];
}

const BLOCK_TYPE_OPTIONS = [
  { value: 'paragraph', label: 'Text' },
  { value: 'heading_2', label: 'Heading 2' },
  { value: 'heading_3', label: 'Heading 3' },
  { value: 'bulleted_list_item', label: 'Bullet' },
  { value: 'numbered_list_item', label: 'Numbered' },
  { value: 'to_do', label: 'Checklist' },
  { value: 'quote', label: 'Quote' },
  { value: 'callout', label: 'Callout' },
  { value: 'code', label: 'Code' },
  { value: 'divider', label: 'Divider' },
];

const CODE_LANG_OPTIONS = [
  'plain text',
  'sql',
  'javascript',
  'typescript',
  'python',
  'html',
  'css',
  'json',
];

const EMOJI_PRESETS = ['📄', '📁', '📊', '📈', '🗄️', '🐍', '⚡', '⚛️', '💡', '🎯'];

function buildNotionTree(pages: NotionPageSummary[]): TreeNode[] {
  const byId = new Map<string, TreeNode>();
  for (const p of pages) {
    byId.set(normalizeNotionId(p.id), { ...p, children: [] });
  }

  const roots: TreeNode[] = [];
  for (const node of byId.values()) {
    const parentKey = normalizeNotionId(node.parentId);
    const parent = parentKey ? byId.get(parentKey) : undefined;
    if (parent && normalizeNotionId(parent.id) !== normalizeNotionId(node.id)) {
      parent.children.push(node);
    } else {
      roots.push(node);
    }
  }

  const sortNodes = (list: TreeNode[]) => {
    list.sort((a, b) => {
      const aFolder = a.children.length > 0 ? 0 : 1;
      const bFolder = b.children.length > 0 ? 0 : 1;
      if (aFolder !== bFolder) return aFolder - bFolder;
      return a.title.localeCompare(b.title);
    });
    for (const n of list) {
      if (n.children.length) sortNodes(n.children);
    }
  };
  sortNodes(roots);
  return roots;
}

function NotionTreeItem({
  node,
  depth,
  activeItemId,
  expandedIds,
  readOnly,
  draggedId,
  dropTargetId,
  canDropInto,
  onDragStart,
  onDragEnd,
  onDragOverNode,
  onDragLeaveNode,
  onDropIntoNode,
  onToggleExpand,
  onSelectItem,
  onCreateChild,
}: {
  node: TreeNode;
  depth: number;
  activeItemId: string | null;
  expandedIds: Set<string>;
  readOnly: boolean;
  draggedId: string | null;
  dropTargetId: string | null;
  canDropInto: (sourceId: string, targetId: string) => boolean;
  onDragStart: (id: string) => void;
  onDragEnd: () => void;
  onDragOverNode: (targetId: string) => void;
  onDragLeaveNode: (targetId: string) => void;
  onDropIntoNode: (targetNode: TreeNode) => void;
  onToggleExpand: (normId: string) => void;
  onSelectItem: (node: TreeNode) => void;
  onCreateChild: (parentNode: TreeNode) => void;
}) {
  const normId = normalizeNotionId(node.id);
  const hasChildren = node.children.length > 0;
  const isDatabase = node.kind === 'database';
  const isExpanded = expandedIds.has(normId);
  const isActive =
    activeItemId !== null && normalizeNotionId(activeItemId) === normId;
  const canDrag = !readOnly && !isDatabase;
  const isDragging =
    canDrag && draggedId !== null && normalizeNotionId(draggedId) === normId;
  const isDropTarget =
    canDrag &&
    dropTargetId !== null &&
    normalizeNotionId(dropTargetId) === normId &&
    draggedId !== null &&
    canDropInto(draggedId, node.id);

  return (
    <div className="relative">
      <div
        draggable={canDrag}
        onDragStart={(e) => {
          if (!canDrag) return;
          e.stopPropagation();
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', node.id);
          onDragStart(node.id);
        }}
        onDragEnd={() => onDragEnd()}
        onDragOver={(e) => {
          if (!canDrag || !draggedId) return;
          if (!canDropInto(draggedId, node.id)) return;
          e.preventDefault();
          e.stopPropagation();
          e.dataTransfer.dropEffect = 'move';
          onDragOverNode(node.id);
        }}
        onDragLeave={(e) => {
          e.stopPropagation();
          onDragLeaveNode(node.id);
        }}
        onDrop={(e) => {
          if (!canDrag) return;
          e.preventDefault();
          e.stopPropagation();
          onDropIntoNode(node);
        }}
        className={`group flex items-center gap-0.5 rounded-xl pr-2 ${
          readOnly ? 'py-2.5' : 'py-1.5'
        } transition cursor-pointer ${
          isDropTarget
            ? 'ring-2 ring-cyan-400 bg-cyan-500/20 text-cyan-800 dark:text-cyan-100 scale-[1.01]'
            : isActive
            ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-200 font-semibold'
            : 'hover:bg-slate-200/55 dark:hover:bg-white/[0.06] text-slate-700 dark:text-slate-200'
        } ${isDragging ? 'opacity-40' : ''}`}
        style={{ paddingLeft: `${(readOnly ? 8 : 4) + depth * 14}px` }}
      >
        {canDrag ? (
          <span
            className="opacity-0 group-hover:opacity-60 hover:!opacity-100 flex h-4 w-3.5 shrink-0 items-center justify-center text-slate-400 cursor-grab active:cursor-grabbing"
            title="Drag to move inside another folder"
          >
            <GripVertical className="h-3 w-3" />
          </span>
        ) : !readOnly ? (
          <span className="w-3.5 shrink-0" />
        ) : null}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (hasChildren) onToggleExpand(normId);
          }}
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition ${
            hasChildren
              ? 'text-slate-400 hover:bg-slate-300/60 dark:hover:bg-white/12 hover:text-slate-800 dark:hover:text-white cursor-pointer'
              : 'opacity-0 pointer-events-none'
          }`}
          aria-label={isExpanded ? 'Collapse folder' : 'Expand folder'}
        >
          <ChevronRight
            className={`h-4 w-4 transition-transform duration-150 ${
              isExpanded ? 'rotate-90 text-cyan-500' : ''
            }`}
          />
        </button>

        <button
          type="button"
          onClick={() => {
            // On mobile, tapping a folder with children expands it first cleanly;
            // tapping a leaf note opens it full-screen. If already expanded, open it!
            if (readOnly && hasChildren && !isExpanded) {
              onToggleExpand(normId);
              return;
            }
            onSelectItem(node);
            if (!readOnly && hasChildren) {
              if (!isExpanded || isActive) {
                onToggleExpand(normId);
              }
            }
          }}
          className="flex flex-1 items-center gap-2.5 min-w-0 text-left py-0.5 cursor-pointer"
        >
          <span className="text-base sm:text-sm leading-none shrink-0 flex items-center justify-center">
            {node.icon && !node.icon.startsWith('http') ? (
              node.icon
            ) : isDatabase ? (
              <Database className="h-4 w-4 sm:h-3.5 sm:w-3.5 text-cyan-500" />
            ) : hasChildren ? (
              isExpanded ? (
                <FolderOpen className="h-4 w-4 sm:h-3.5 sm:w-3.5 text-amber-500" />
              ) : (
                <Folder className="h-4 w-4 sm:h-3.5 sm:w-3.5 text-amber-500" />
              )
            ) : (
              <FileText className="h-4 w-4 sm:h-3.5 sm:w-3.5 text-slate-400" />
            )}
          </span>
          <span className={`${readOnly ? 'text-sm' : 'text-xs'} truncate flex-1`}>
            {node.title}
          </span>
          {isDropTarget ? (
            <span className="rounded bg-cyan-500/25 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-cyan-600 dark:text-cyan-200 shrink-0">
              Drop in
            </span>
          ) : hasChildren ? (
            <span className="font-mono-num text-[10px] text-slate-400/90 shrink-0 rounded-md px-1.5 py-0.5 bg-slate-200/55 dark:bg-white/[0.06] group-hover:hidden">
              {node.children.length}
            </span>
          ) : null}
        </button>

        {canDrag && !isDropTarget && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onCreateChild(node);
            }}
            className="opacity-0 group-hover:opacity-100 focus:opacity-100 flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-slate-400 hover:text-violet-500 hover:bg-violet-500/15 transition cursor-pointer"
            title={`New subfolder / page inside "${node.title}"`}
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <AnimatePresence initial={false}>
        {hasChildren && isExpanded && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="overflow-hidden"
          >
            <div className="relative space-y-0.5 mt-0.5">
              <span
                aria-hidden="true"
                className="absolute top-0 bottom-1 w-px bg-slate-300/60 dark:bg-white/10"
                style={{ left: `${(readOnly ? 20 : 26) + depth * 14}px` }}
              />
              {node.children.map((child) => (
                <NotionTreeItem
                  key={`${child.kind ?? 'page'}-${child.id}`}
                  node={child}
                  depth={depth + 1}
                  activeItemId={activeItemId}
                  expandedIds={expandedIds}
                  readOnly={readOnly}
                  draggedId={draggedId}
                  dropTargetId={dropTargetId}
                  canDropInto={canDropInto}
                  onDragStart={onDragStart}
                  onDragEnd={onDragEnd}
                  onDragOverNode={onDragOverNode}
                  onDragLeaveNode={onDragLeaveNode}
                  onDropIntoNode={onDropIntoNode}
                  onToggleExpand={onToggleExpand}
                  onSelectItem={onSelectItem}
                  onCreateChild={onCreateChild}
                />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function NotesView({
  todayKey,
  syncConfig,
  onSendToRevision,
}: NotesViewProps) {
  const isMobile = useIsMobile(1024);
  const [notionStatus, setNotionStatus] = useState<
    'idle' | 'checking' | 'connected' | 'not_configured' | 'not_deployed' | 'error'
  >('idle');
  const [notionError, setNotionError] = useState<string | null>(null);
  const [notionSearch, setNotionSearch] = useState('');
  const [notionPages, setNotionPages] = useState<NotionPageSummary[]>([]);
  const [loadingNotionList, setLoadingNotionList] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [selectedNotionPage, setSelectedNotionPage] =
    useState<NotionPageDetail | null>(null);
  const [selectedNotionDb, setSelectedNotionDb] =
    useState<NotionDatabaseDetail | null>(null);
  const [loadingNotionContent, setLoadingNotionContent] = useState(false);
  const [history, setHistory] = useState<Crumb[]>([]);
  const [copiedCmds, setCopiedCmds] = useState(false);
  const [showAddTip, setShowAddTip] = useState(false);
  const [toast, setToast] = useState<{ msg: string; kind: 'ok' | 'err' } | null>(null);

  // Create Page / Subfolder Modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [newParentId, setNewParentId] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newIcon, setNewIcon] = useState('📄');
  const [newInitialContent, setNewInitialContent] = useState('');
  const [creating, setCreating] = useState(false);

  // Rename Page inline state
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [savingTitle, setSavingTitle] = useState(false);

  // Append Block Composer state
  const [composerMode, setComposerMode] = useState<'block' | 'markdown'>('block');
  const [blockType, setBlockType] = useState('paragraph');
  const [blockText, setBlockText] = useState('');
  const [codeLang, setCodeLang] = useState('sql');
  const [mdText, setMdText] = useState('');
  const [appending, setAppending] = useState(false);

  // Drag-and-drop & Move state
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const [movingPage, setMovingPage] = useState(false);
  const [moveMenuOpen, setMoveMenuOpen] = useState(false);

  const showToast = useCallback((msg: string, kind: 'ok' | 'err' = 'ok') => {
    setToast({ msg, kind });
    setTimeout(() => setToast(null), 3200);
  }, []);

  const formatPermissionError = (errMsg: string) => {
    if (
      errMsg.toLowerCase().includes('insufficient permissions') ||
      errMsg.toLowerCase().includes('http 403') ||
      errMsg.toLowerCase().includes('capabilities')
    ) {
      return `${errMsg} — Enable "Insert content" and "Update content" on your GOAL Study OS connection in Notion Developer settings.`;
    }
    return errMsg;
  };

  const treeRoots = useMemo(() => buildNotionTree(notionPages), [notionPages]);

  const pagesOnly = useMemo(
    () =>
      notionPages
        .filter((p) => p.kind !== 'database')
        .sort((a, b) => a.title.localeCompare(b.title)),
    [notionPages]
  );

  const pagesByNormId = useMemo(() => {
    const map = new Map<string, NotionPageSummary>();
    for (const p of notionPages) {
      map.set(normalizeNotionId(p.id), p);
    }
    return map;
  }, [notionPages]);

  const toggleExpand = useCallback((normId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(normId)) next.delete(normId);
      else next.add(normId);
      return next;
    });
  }, []);

  const buildBreadcrumb = useCallback(
    (page: NotionPageSummary): Crumb[] => {
      const trail: Crumb[] = [{ kind: 'page', id: page.id, title: page.title }];
      let cursor = normalizeNotionId(page.parentId);
      let safety = 0;
      while (cursor && safety < 8) {
        safety++;
        const parent = pagesByNormId.get(cursor);
        if (!parent) break;
        trail.unshift({ kind: 'page', id: parent.id, title: parent.title });
        cursor = normalizeNotionId(parent.parentId);
      }
      return trail;
    },
    [pagesByNormId]
  );

  const loadNotionList = useCallback(
    async (queryOverride?: string, preserveExpanded = false) => {
      setLoadingNotionList(true);
      setNotionError(null);
      const q = queryOverride !== undefined ? queryOverride : notionSearch;
      const res = await searchNotionPages(syncConfig, q);
      setLoadingNotionList(false);

      if (res.notDeployed) {
        setNotionStatus('not_deployed');
        setNotionError(res.error);
        return;
      }
      if (res.error) {
        setNotionStatus('error');
        setNotionError(res.error);
        return;
      }

      const pagesList = res.data?.pages ?? [];
      const dbsList = res.data?.databases ?? [];
      const mergedMap = new Map<string, NotionPageSummary>();
      for (const db of dbsList) {
        mergedMap.set(normalizeNotionId(db.id), { ...db, kind: 'database' });
      }
      for (const pg of pagesList) {
        mergedMap.set(normalizeNotionId(pg.id), { ...pg, kind: 'page' });
      }
      const merged = Array.from(mergedMap.values());

      setNotionStatus('connected');
      setNotionPages(merged);

      if (preserveExpanded) return;

      if (q.trim()) {
        const parentSet = new Set<string>();
        for (const item of merged) {
          const pid = normalizeNotionId(item.parentId);
          if (pid) parentSet.add(pid);
        }
        setExpandedIds(parentSet);
      } else {
        setExpandedIds(new Set());
      }
    },
    [syncConfig, notionSearch]
  );

  const initNotion = useCallback(async () => {
    setNotionStatus('checking');
    setNotionError(null);
    const st = await checkNotionStatus(syncConfig);
    if (st.notDeployed) {
      setNotionStatus('not_deployed');
      setNotionError(st.error);
      return;
    }
    if (st.error) {
      setNotionStatus('error');
      setNotionError(st.error);
      return;
    }
    if (!st.data?.configured) {
      setNotionStatus('not_configured');
      setNotionError(st.data?.message || 'NOTION_TOKEN secret is not set yet.');
      return;
    }
    setNotionStatus('connected');
    await loadNotionList('');
  }, [syncConfig, loadNotionList]);

  useEffect(() => {
    if (notionStatus === 'idle') {
      initNotion();
    }
  }, [notionStatus, initNotion]);

  const handleOpenNotionPage = useCallback(
    async (pageId: string, _titleHint?: string, pushHistory = true) => {
      if (pushHistory) {
        if (selectedNotionPage) {
          setHistory((h) => [
            ...h.slice(-12),
            {
              kind: 'page',
              id: selectedNotionPage.page.id,
              title: selectedNotionPage.page.title,
            },
          ]);
        } else if (selectedNotionDb) {
          setHistory((h) => [
            ...h.slice(-12),
            {
              kind: 'database',
              id: selectedNotionDb.database.id,
              title: selectedNotionDb.database.title,
            },
          ]);
        }
      }

      setEditingTitle(false);
      setLoadingNotionContent(true);
      setNotionError(null);
      setSelectedNotionDb(null);
      const res = await fetchNotionPage(syncConfig, pageId);
      setLoadingNotionContent(false);
      if (res.error) {
        setNotionError(res.error);
        return;
      }
      if (res.data) {
        setSelectedNotionPage(res.data);
      }
    },
    [syncConfig, selectedNotionPage, selectedNotionDb]
  );

  const handleOpenNotionDatabase = useCallback(
    async (databaseId: string, _titleHint?: string, pushHistory = true) => {
      if (pushHistory && selectedNotionPage) {
        setHistory((h) => [
          ...h.slice(-12),
          {
            kind: 'page',
            id: selectedNotionPage.page.id,
            title: selectedNotionPage.page.title,
          },
        ]);
      }

      setEditingTitle(false);
      setLoadingNotionContent(true);
      setNotionError(null);
      setSelectedNotionPage(null);
      const res = await fetchNotionDatabase(syncConfig, databaseId);
      setLoadingNotionContent(false);
      if (res.error) {
        setNotionError(res.error);
        return;
      }
      if (res.data) {
        setSelectedNotionDb(res.data);
      }
    },
    [syncConfig, selectedNotionPage]
  );

  const handleGoBack = useCallback(() => {
    const prev = history[history.length - 1];
    if (!prev) return;
    setHistory((h) => h.slice(0, -1));
    if (prev.kind === 'page') {
      handleOpenNotionPage(prev.id, prev.title, false);
    } else {
      handleOpenNotionDatabase(prev.id, prev.title, false);
    }
  }, [history, handleOpenNotionPage, handleOpenNotionDatabase]);

  // Open the Create Folder / Page modal pre-filled with a parent folder
  const openCreateModal = useCallback(
    (parentId?: string) => {
      const fallbackParent =
        parentId ||
        selectedNotionPage?.page.id ||
        treeRoots.find((r) => r.kind !== 'database')?.id ||
        pagesOnly[0]?.id ||
        '';
      setNewParentId(fallbackParent);
      setNewTitle('');
      setNewIcon('📄');
      setNewInitialContent('');
      setCreateOpen(true);
    },
    [selectedNotionPage, treeRoots, pagesOnly]
  );

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!newParentId) {
      showToast('Pick a parent folder first.', 'err');
      return;
    }
    if (!newTitle.trim()) {
      showToast('Enter a page or folder name.', 'err');
      return;
    }
    setCreating(true);
    const res = await createNotionPage(syncConfig, {
      parentPageId: newParentId,
      title: newTitle.trim(),
      icon: newIcon || undefined,
      content: newInitialContent.trim() || undefined,
    });
    setCreating(false);

    if (res.error || !res.data) {
      const friendly = formatPermissionError(
        res.error || 'Could not create page in Notion.'
      );
      setNotionError(friendly);
      showToast(friendly, 'err');
      return;
    }

    const createdPage = res.data;
    setCreateOpen(false);
    setNotionPages((prev) => [
      { ...createdPage.page, kind: 'page' },
      ...prev,
    ]);
    setExpandedIds((prev) => {
      const next = new Set(prev);
      next.add(normalizeNotionId(newParentId));
      return next;
    });
    setSelectedNotionDb(null);
    setSelectedNotionPage(createdPage);
    showToast(`Created "${createdPage.page.title}" in Notion!`);

    // Refresh tree silently to keep server parentId/order accurate
    loadNotionList(notionSearch, true);
  }

  async function handleSaveTitle() {
    if (!selectedNotionPage) return;
    const trimmed = titleDraft.trim();
    if (!trimmed || trimmed === selectedNotionPage.page.title) {
      setEditingTitle(false);
      return;
    }
    setSavingTitle(true);
    const res = await updateNotionPage(syncConfig, {
      pageId: selectedNotionPage.page.id,
      title: trimmed,
    });
    setSavingTitle(false);

    if (res.error) {
      const friendly = formatPermissionError(res.error);
      setNotionError(friendly);
      showToast(friendly, 'err');
      return;
    }

    const updatedPage = res.data?.page ?? {
      ...selectedNotionPage.page,
      title: trimmed,
    };
    setSelectedNotionPage({ ...selectedNotionPage, page: updatedPage });
    setNotionPages((prev) =>
      prev.map((p) =>
        normalizeNotionId(p.id) === normalizeNotionId(updatedPage.id)
          ? { ...p, title: updatedPage.title }
          : p
      )
    );
    setEditingTitle(false);
    showToast('Renamed directly in Notion!');
  }

  const canDropInto = useCallback(
    (sourceId: string, targetId: string): boolean => {
      const sNorm = normalizeNotionId(sourceId);
      const tNorm = normalizeNotionId(targetId);
      if (!sNorm || !tNorm || sNorm === tNorm) return false;
      const sourceItem = pagesByNormId.get(sNorm);
      // Skip if already directly inside that exact folder
      if (sourceItem && normalizeNotionId(sourceItem.parentId) === tNorm) {
        return false;
      }
      // Prevent dropping a folder into its own descendant (cycle protection)
      let cursor = normalizeNotionId(pagesByNormId.get(tNorm)?.parentId);
      let safety = 0;
      while (cursor && safety < 25) {
        safety++;
        if (cursor === sNorm) return false;
        cursor = normalizeNotionId(pagesByNormId.get(cursor)?.parentId);
      }
      return true;
    },
    [pagesByNormId]
  );

  const handleMovePage = useCallback(
    async (pageId: string, targetParentPageId: string) => {
      if (!canDropInto(pageId, targetParentPageId)) return;
      const source = pagesByNormId.get(normalizeNotionId(pageId));
      const target = pagesByNormId.get(normalizeNotionId(targetParentPageId));
      setMovingPage(true);
      setMoveMenuOpen(false);
      const res = await moveNotionPage(syncConfig, {
        pageId,
        targetParentPageId,
      });
      setMovingPage(false);

      if (res.error) {
        const friendly = formatPermissionError(res.error);
        setNotionError(friendly);
        showToast(friendly, 'err');
        return;
      }

      const normSrc = normalizeNotionId(pageId);
      const normDst = normalizeNotionId(targetParentPageId);

      // Optimistically relocate in the tree and auto-expand destination folder
      setNotionPages((prev) =>
        prev.map((p) =>
          normalizeNotionId(p.id) === normSrc
            ? { ...p, parentType: 'page_id', parentId: targetParentPageId }
            : p
        )
      );
      setExpandedIds((prev) => {
        const next = new Set(prev);
        next.add(normDst);
        return next;
      });
      if (
        selectedNotionPage &&
        normalizeNotionId(selectedNotionPage.page.id) === normSrc
      ) {
        setSelectedNotionPage({
          ...selectedNotionPage,
          page: {
            ...selectedNotionPage.page,
            parentType: 'page_id',
            parentId: targetParentPageId,
          },
        });
      }

      showToast(
        `Moved "${source?.title || 'Page'}" into "${target?.title || 'Folder'}" in Notion!`
      );
      loadNotionList(notionSearch, true);
    },
    [
      canDropInto,
      pagesByNormId,
      syncConfig,
      selectedNotionPage,
      showToast,
      loadNotionList,
      notionSearch,
    ]
  );

  const handleDeleteCurrentPage = async () => {
    if (!selectedNotionPage) return;
    const target = selectedNotionPage.page;
    const ok = window.confirm(
      `Move "${target.title}" (and any subpages inside it) to Notion Trash?`
    );
    if (!ok) return;

    const res = await deleteNotionPage(syncConfig, target.id);
    if (res.error) {
      const friendly = formatPermissionError(res.error);
      setNotionError(friendly);
      showToast(friendly, 'err');
      return;
    }

    const normTarget = normalizeNotionId(target.id);
    setNotionPages((prev) =>
      prev.filter((p) => normalizeNotionId(p.id) !== normTarget)
    );
    setSelectedNotionPage(null);
    showToast(`Moved "${target.title}" to Notion Trash.`);
    loadNotionList(notionSearch, true);
  }

  async function handleAppendContent(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedNotionPage) return;
    const pageId = selectedNotionPage.page.id;

    if (composerMode === 'markdown') {
      if (!mdText.trim()) return;
      setAppending(true);
      const res = await appendNotionBlocks(syncConfig, {
        pageId,
        markdown: mdText,
      });
      setAppending(false);
      if (res.error || !res.data) {
        const friendly = formatPermissionError(
          res.error || 'Could not append content.'
        );
        setNotionError(friendly);
        showToast(friendly, 'err');
        return;
      }
      setSelectedNotionPage({
        ...selectedNotionPage,
        blocks: res.data.blocks,
        markdown: res.data.markdown,
        truncated: res.data.truncated,
      });
      setMdText('');
      showToast('Added notes to Notion!');
      return;
    }

    if (blockType !== 'divider' && !blockText.trim()) return;
    setAppending(true);
    const res = await appendNotionBlocks(syncConfig, {
      pageId,
      blockType,
      text: blockText,
      language: blockType === 'code' ? codeLang : undefined,
      checked: blockType === 'to_do' ? false : undefined,
    });
    setAppending(false);

    if (res.error || !res.data) {
      const friendly = formatPermissionError(
        res.error || 'Could not add block.'
      );
      setNotionError(friendly);
      showToast(friendly, 'err');
      return;
    }
    setSelectedNotionPage({
      ...selectedNotionPage,
      blocks: res.data.blocks,
      markdown: res.data.markdown,
      truncated: res.data.truncated,
    });
    setBlockText('');
    showToast('Saved to Notion!');
  }

  const handleUpdateBlock = useCallback(
    async (
      blockId: string,
      type: string,
      patch: { text?: string; checked?: boolean; language?: string }
    ) => {
      if (!selectedNotionPage) return;
      const res = await updateNotionBlock(syncConfig, {
        blockId,
        type,
        ...patch,
      });
      if (res.error) {
        const friendly = formatPermissionError(res.error);
        setNotionError(friendly);
        showToast(friendly, 'err');
        return;
      }
      // Re-fetch page blocks so nested formatting/state stays 100% in sync with Notion
      const refreshed = await fetchNotionPage(
        syncConfig,
        selectedNotionPage.page.id
      );
      if (refreshed.data) {
        setSelectedNotionPage(refreshed.data);
      }
      showToast('Updated in Notion!');
    },
    [selectedNotionPage, syncConfig, showToast]
  );

  const handleDeleteBlock = useCallback(
    async (blockId: string) => {
      if (!selectedNotionPage) return;
      if (!window.confirm('Delete this block in Notion?')) return;
      const res = await deleteNotionBlock(syncConfig, blockId);
      if (res.error) {
        const friendly = formatPermissionError(res.error);
        setNotionError(friendly);
        showToast(friendly, 'err');
        return;
      }
      const refreshed = await fetchNotionPage(
        syncConfig,
        selectedNotionPage.page.id
      );
      if (refreshed.data) {
        setSelectedNotionPage(refreshed.data);
      }
      showToast('Deleted block in Notion.');
    },
    [selectedNotionPage, syncConfig, showToast]
  );

  const handleQueueRevision = useCallback(
    (title: string) => {
      const lower = title.toLowerCase();
      const guessedTopic = lower.includes('sql')
        ? 'sql'
        : lower.includes('react')
        ? 'react'
        : lower.includes('js') || lower.includes('javascript')
        ? 'js'
        : lower.includes('css')
        ? 'css'
        : lower.includes('html')
        ? 'html'
        : 'power-bi';
      onSendToRevision(title, guessedTopic, todayKey);
      showToast(`Added "${title}" to your Revision Queue!`);
    },
    [onSendToRevision, todayKey, showToast]
  );

  async function handleCopySetupCommands() {
    try {
      await navigator.clipboard.writeText(NOTION_SETUP_COMMANDS);
      setCopiedCmds(true);
      setTimeout(() => setCopiedCmds(false), 2000);
    } catch {
      // ignore
    }
  }

  const activeBreadcrumb = selectedNotionPage
    ? buildBreadcrumb(selectedNotionPage.page)
    : [];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Notion Notes
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {isMobile
              ? 'Clean read-only view — edit notes on laptop'
              : 'Two-way live Notion — create, edit & delete folders and notes right here'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${
              notionStatus === 'connected'
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                : notionStatus === 'checking'
                ? 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300'
                : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                notionStatus === 'connected'
                  ? 'bg-emerald-400'
                  : notionStatus === 'checking'
                  ? 'bg-cyan-400 animate-pulse'
                  : 'bg-amber-400'
              }`}
            />
            {notionStatus === 'connected'
              ? isMobile
                ? 'Read-only'
                : `Live (${notionPages.length} pages)`
              : notionStatus === 'checking'
              ? 'Connecting…'
              : notionStatus === 'not_deployed'
              ? 'Setup Needed'
              : notionStatus === 'not_configured'
              ? 'Token Missing'
              : 'Not Connected'}
          </span>

          {!isMobile && notionStatus === 'connected' && (
            <button
              type="button"
              onClick={() => openCreateModal()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 px-3.5 py-1.5 text-xs font-semibold text-white shadow-md shadow-violet-600/25 transition cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              New Page
            </button>
          )}

          {!isMobile && (
            <button
              type="button"
              onClick={() => setShowAddTip((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300/60 dark:border-white/12 bg-white/70 dark:bg-white/[0.05] px-3 py-1.5 text-xs font-semibold hover:bg-white dark:hover:bg-white/10 transition cursor-pointer"
            >
              <PlusCircle className="h-3.5 w-3.5 text-cyan-500" />
              Help / Root Folders
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              notionStatus === 'connected' ? loadNotionList(notionSearch, true) : initNotion()
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300/60 dark:border-white/12 bg-white/70 dark:bg-white/[0.05] px-3 py-1.5 text-xs font-semibold hover:bg-white dark:hover:bg-white/10 transition cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${
                loadingNotionList || notionStatus === 'checking'
                  ? 'animate-spin'
                  : ''
              }`}
            />
            Refresh
          </button>
        </div>
      </div>

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className={`rounded-2xl border px-4 py-2.5 text-xs font-semibold flex items-center gap-2 ${
              toast.kind === 'err'
                ? 'border-rose-500/30 bg-rose-500/12 text-rose-600 dark:text-rose-300'
                : 'border-emerald-500/30 bg-emerald-500/12 text-emerald-600 dark:text-emerald-300'
            }`}
          >
            {toast.kind === 'err' ? (
              <AlertCircle className="h-4 w-4 shrink-0" />
            ) : (
              <Check className="h-4 w-4 shrink-0" />
            )}
            <span>{toast.msg}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Expandable Guide */}
      <AnimatePresence>
        {showAddTip && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="glass-card rounded-3xl p-4 sm:p-5 border border-violet-500/25 bg-violet-500/[0.05] space-y-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              <p className="font-bold text-sm text-slate-900 dark:text-white">
                Two-Way Notion Editing Tips
              </p>
              <ul className="list-disc list-inside space-y-1">
                <li>
                  <strong>Enable editing permissions once:</strong> In Notion →{' '}
                  <em>Developer connections → GOAL Study OS</em>, make sure{' '}
                  <strong>Read content</strong>, <strong>Insert content</strong>, and{' '}
                  <strong>Update content</strong> are all turned ON.
                </li>
                <li>
                  <strong>Create subfolders/pages right here:</strong> Hover any folder in the left tree and click <strong>+</strong> (or click <strong>New Page</strong> above). It creates straight inside Notion!
                </li>
                <li>
                  <strong>Add a brand-new top-level root folder (like Frontend or SQL):</strong> Notion only lets internal connections create pages <em>inside</em> an existing shared folder. Create the empty root page once in Notion → click <strong>••• → Connections → GOAL Study OS</strong> → hit <strong>Refresh</strong> here.
                </li>
              </ul>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Search bar (hidden on mobile while reading a page for a super clean view) */}
      {notionStatus === 'connected' &&
        (!isMobile || (!selectedNotionPage && !selectedNotionDb && !loadingNotionContent)) && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadNotionList(notionSearch);
            }}
            className="glass-card rounded-2xl p-2.5 sm:p-3 flex flex-col sm:flex-row gap-2"
          >
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                value={notionSearch}
                onChange={(e) => setNotionSearch(e.target.value)}
                placeholder="Search Notion folders & notes…"
                className="w-full rounded-xl border border-slate-300/60 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] pl-9 pr-3 py-2 text-xs outline-none focus:border-cyan-500"
              />
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 sm:pb-0">
              {['', 'Power BI', 'Python', 'SQL', 'JS', 'React'].map((chip) => (
                <button
                  key={chip || 'all'}
                  type="button"
                  onClick={() => {
                    setNotionSearch(chip);
                    loadNotionList(chip);
                  }}
                  className={`shrink-0 rounded-xl px-3 py-1.5 sm:py-2 text-xs font-semibold transition cursor-pointer ${
                    notionSearch === chip
                      ? 'bg-cyan-600 text-white'
                      : 'bg-slate-200/60 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 hover:bg-slate-300/60 dark:hover:bg-white/10'
                  }`}
                >
                  {chip || 'All'}
                </button>
              ))}
            </div>
          </form>
        )}

      {/* Inline error */}
      {notionStatus === 'connected' && notionError && (
        <div className="flex items-start gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-600 dark:text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{notionError}</span>
        </div>
      )}

      {/* Setup Card if not connected */}
      {(notionStatus === 'not_deployed' ||
        notionStatus === 'not_configured' ||
        notionStatus === 'error') && (
        <div className="glass-card rounded-3xl p-5 space-y-4 border border-amber-500/25 bg-amber-500/[0.04]">
          <div className="flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-sm font-bold">
                Connect your Notion workspace
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {notionError ||
                  'Deploy the Edge Function included in this project and store your Notion token in Supabase Secrets.'}
              </p>
            </div>
          </div>
          <div className="relative rounded-2xl bg-[#0d111d] text-slate-100 p-4 overflow-x-auto">
            <button
              type="button"
              onClick={handleCopySetupCommands}
              className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
            >
              {copiedCmds ? (
                <>
                  <Check className="h-3 w-3 text-emerald-400" /> Copied
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" /> Copy
                </>
              )}
            </button>
            <pre className="text-[11px] font-mono-num leading-relaxed pr-20">
              {NOTION_SETUP_COMMANDS}
            </pre>
          </div>
        </div>
      )}

      {/* Connected Tree + Reader (single-pane drill-down on mobile!) */}
      {notionStatus === 'connected' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left collapsible sidebar tree — hidden on mobile when a note is open */}
          <div
            className={`${
              isMobile && (selectedNotionPage || selectedNotionDb || loadingNotionContent)
                ? 'hidden'
                : 'block'
            } lg:col-span-4 glass-card rounded-3xl p-3 space-y-1 max-h-[72vh] lg:max-h-[720px] overflow-y-auto`}
          >
            <div className="flex items-center justify-between px-2 py-1.5 mb-1 border-b border-slate-200/60 dark:border-white/[0.06]">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {movingPage ? 'Moving…' : 'Folders'}
              </span>
              <div className="flex items-center gap-2">
                {!isMobile && (
                  <>
                    <button
                      type="button"
                      onClick={() => openCreateModal()}
                      className="text-[10px] font-semibold text-violet-600 dark:text-violet-400 hover:underline cursor-pointer"
                    >
                      + New
                    </button>
                    <span className="text-slate-400 text-[10px]">•</span>
                  </>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setExpandedIds(
                      new Set(notionPages.map((p) => normalizeNotionId(p.id)))
                    )
                  }
                  className="text-[10px] font-semibold text-cyan-600 dark:text-cyan-400 hover:underline cursor-pointer"
                >
                  Expand
                </button>
                <span className="text-slate-400 text-[10px]">•</span>
                <button
                  type="button"
                  onClick={() => setExpandedIds(new Set())}
                  className="text-[10px] font-semibold text-slate-400 hover:underline cursor-pointer"
                >
                  Collapse
                </button>
              </div>
            </div>

            {loadingNotionList ? (
              <div className="p-8 flex items-center justify-center gap-2 text-xs text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin text-cyan-500" />
                Loading Notion tree…
              </div>
            ) : treeRoots.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                No matching pages found.
              </div>
            ) : (
              <div className="space-y-0.5">
                {treeRoots.map((root) => (
                  <NotionTreeItem
                    key={`${root.kind ?? 'page'}-${root.id}`}
                    node={root}
                    depth={0}
                    activeItemId={
                      selectedNotionPage?.page.id ??
                      selectedNotionDb?.database.id ??
                      null
                    }
                    expandedIds={expandedIds}
                    readOnly={isMobile}
                    draggedId={draggedId}
                    dropTargetId={dropTargetId}
                    canDropInto={canDropInto}
                    onDragStart={(id) => setDraggedId(id)}
                    onDragEnd={() => {
                      setDraggedId(null);
                      setDropTargetId(null);
                    }}
                    onDragOverNode={(tid) => setDropTargetId(tid)}
                    onDragLeaveNode={(tid) =>
                      setDropTargetId((cur) => (cur === tid ? null : cur))
                    }
                    onDropIntoNode={(targetNode) => {
                      if (draggedId) {
                        handleMovePage(draggedId, targetNode.id);
                      }
                      setDraggedId(null);
                      setDropTargetId(null);
                    }}
                    onToggleExpand={toggleExpand}
                    onCreateChild={(parentNode) => openCreateModal(parentNode.id)}
                    onSelectItem={(item) => {
                      if (item.kind === 'database') {
                        handleOpenNotionDatabase(item.id, item.title);
                      } else {
                        handleOpenNotionPage(item.id, item.title);
                      }
                    }}
                  />
                ))}
                {!isMobile && (
                  <p className="pt-2 px-2 text-[10px] text-slate-400">
                    Tip: Drag any page or folder onto another folder to move it in Notion.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Right page / database reader — full width on mobile when a note is selected */}
          <div
            className={`${
              isMobile && !selectedNotionPage && !selectedNotionDb && !loadingNotionContent
                ? 'hidden'
                : 'block'
            } lg:col-span-8`}
          >
            {loadingNotionContent ? (
              <div className="glass-card rounded-3xl p-12 flex flex-col items-center justify-center gap-2 text-xs text-slate-400">
                <Loader2 className="h-6 w-6 animate-spin text-cyan-500" />
                Opening page…
              </div>
            ) : selectedNotionDb ? (
              <div className="glass-card rounded-3xl p-4 sm:p-6 space-y-4 sm:space-y-5">
                {isMobile && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedNotionDb(null);
                      setHistory([]);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-200/70 dark:bg-white/[0.08] px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    All Folders
                  </button>
                )}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200/70 dark:border-white/[0.08]">
                  <div className="flex items-center gap-3 min-w-0">
                    {history.length > 0 && (
                      <button
                        type="button"
                        onClick={handleGoBack}
                        className="rounded-xl p-2 bg-slate-200/60 dark:bg-white/[0.07] hover:bg-slate-300/60 dark:hover:bg-white/15 cursor-pointer shrink-0"
                        title="Go back"
                      >
                        <ArrowLeft className="h-4 w-4" />
                      </button>
                    )}
                    <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-cyan-500/15 text-cyan-500 shrink-0">
                      <Database className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-xl font-bold truncate">
                        {selectedNotionDb.database.title}
                      </h3>
                      <p className="text-[11px] text-slate-400 font-mono-num">
                        {selectedNotionDb.pages.length} file
                        {selectedNotionDb.pages.length === 1 ? '' : 's'}
                      </p>
                    </div>
                  </div>
                  {selectedNotionDb.database.url && (
                    <a
                      href={selectedNotionDb.database.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300/60 dark:border-white/12 px-3 py-1.5 text-xs font-semibold hover:bg-slate-200/50 dark:hover:bg-white/10 transition shrink-0"
                    >
                      Open <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {selectedNotionDb.pages.map((pg) => (
                    <button
                      key={pg.id}
                      type="button"
                      onClick={() => handleOpenNotionPage(pg.id, pg.title)}
                      className="group flex items-center justify-between gap-2.5 rounded-2xl border border-slate-200/70 dark:border-white/[0.08] bg-white/50 dark:bg-white/[0.03] hover:border-cyan-500/45 hover:bg-cyan-500/[0.07] p-3.5 text-left transition cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-lg leading-none shrink-0">
                          {pg.icon && !pg.icon.startsWith('http')
                            ? pg.icon
                            : '📄'}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold truncate">
                            {pg.title}
                          </p>
                          <p className="font-mono-num text-[10px] text-slate-400">
                            {pg.lastEditedTime
                              ? new Date(pg.lastEditedTime).toLocaleDateString(
                                  'en-IN',
                                  { day: 'numeric', month: 'short' }
                                )
                              : 'Notion page'}
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 text-slate-400 group-hover:text-cyan-500 shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            ) : selectedNotionPage ? (
              <div className="glass-card rounded-3xl p-5 sm:p-6 space-y-5">
                {/* Breadcrumbs */}
                {(history.length > 0 || activeBreadcrumb.length > 1) && (
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                    {history.length > 0 && (
                      <button
                        type="button"
                        onClick={handleGoBack}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-200/60 dark:bg-white/[0.07] hover:bg-slate-300/60 dark:hover:bg-white/15 px-2 py-1 text-[11px] font-semibold mr-1 cursor-pointer text-slate-700 dark:text-slate-200"
                      >
                        <ArrowLeft className="h-3 w-3" /> Back
                      </button>
                    )}
                    {activeBreadcrumb.map((crumb, idx) => (
                      <span
                        key={crumb.id}
                        className="inline-flex items-center gap-1.5"
                      >
                        {idx > 0 && (
                          <ChevronRight className="h-3 w-3 opacity-50" />
                        )}
                        {idx === activeBreadcrumb.length - 1 ? (
                          <span className="font-semibold text-slate-800 dark:text-slate-100 truncate max-w-[180px]">
                            {crumb.title}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              handleOpenNotionPage(crumb.id, crumb.title)
                            }
                            className="hover:text-cyan-500 hover:underline truncate max-w-[140px] cursor-pointer"
                          >
                            {crumb.title}
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                )}

                {/* Mobile Back-to-Folders bar */}
                {isMobile && (
                  <div className="flex items-center justify-between gap-2 pb-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedNotionPage(null);
                        setSelectedNotionDb(null);
                        setHistory([]);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-200/70 dark:bg-white/[0.08] px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      All Folders
                    </button>
                    {history.length > 0 && (
                      <button
                        type="button"
                        onClick={handleGoBack}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-300/60 dark:border-white/12 px-2.5 py-1.5 text-xs font-medium text-slate-500 cursor-pointer"
                      >
                        Previous
                      </button>
                    )}
                  </div>
                )}

                {/* Title Row with Inline Rename (desktop only) + Actions */}
                <div className="flex flex-col gap-3 pb-4 border-b border-slate-200/70 dark:border-white/[0.08]">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <span className="text-2xl leading-none shrink-0">
                        {selectedNotionPage.page.icon &&
                        !selectedNotionPage.page.icon.startsWith('http')
                          ? selectedNotionPage.page.icon
                          : '📘'}
                      </span>

                      {!isMobile && editingTitle ? (
                        <div className="flex flex-1 items-center gap-2 min-w-0">
                          <input
                            value={titleDraft}
                            onChange={(e) => setTitleDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveTitle();
                              if (e.key === 'Escape') setEditingTitle(false);
                            }}
                            autoFocus
                            className="flex-1 min-w-0 rounded-xl border border-violet-500/60 bg-white/80 dark:bg-white/[0.06] px-3 py-1.5 text-lg font-bold outline-none"
                          />
                          <button
                            type="button"
                            disabled={savingTitle}
                            onClick={handleSaveTitle}
                            className="rounded-xl bg-violet-600 hover:bg-violet-500 p-2 text-white cursor-pointer disabled:opacity-50"
                            title="Save title to Notion"
                          >
                            {savingTitle ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Check className="h-4 w-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingTitle(false)}
                            className="rounded-xl p-2 text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      ) : isMobile ? (
                        <h3 className="text-lg font-bold tracking-tight leading-snug">
                          {selectedNotionPage.page.title}
                        </h3>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setTitleDraft(selectedNotionPage.page.title);
                            setEditingTitle(true);
                          }}
                          className="group flex items-center gap-2 min-w-0 text-left cursor-pointer"
                          title="Click to rename in Notion"
                        >
                          <h3 className="text-xl font-bold tracking-tight truncate">
                            {selectedNotionPage.page.title}
                          </h3>
                          <Pencil className="h-3.5 w-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition shrink-0" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {!isMobile && (
                      <>
                        <button
                          type="button"
                          onClick={() => openCreateModal(selectedNotionPage.page.id)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-violet-500/15 hover:bg-violet-500/25 border border-violet-500/25 px-3 py-1.5 text-xs font-semibold text-violet-600 dark:text-violet-300 transition cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          New Subpage
                        </button>
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => setMoveMenuOpen((o) => !o)}
                            disabled={movingPage}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500/12 hover:bg-cyan-500/22 border border-cyan-500/25 px-3 py-1.5 text-xs font-semibold text-cyan-600 dark:text-cyan-300 transition cursor-pointer disabled:opacity-50"
                            title="Move this page/folder inside another folder"
                          >
                            {movingPage ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <FolderInput className="h-3.5 w-3.5" />
                            )}
                            Move to…
                          </button>
                          {moveMenuOpen && (
                            <div className="absolute left-0 top-full mt-1.5 z-40 w-64 max-h-60 overflow-y-auto rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#121625] p-2 shadow-2xl space-y-0.5">
                              <div className="flex items-center justify-between px-2 py-1 border-b border-slate-200/70 dark:border-white/10 mb-1">
                                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                  Move inside folder
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setMoveMenuOpen(false)}
                                  className="text-slate-400 hover:text-slate-200 cursor-pointer"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </div>
                              {pagesOnly
                                .filter((p) =>
                                  canDropInto(selectedNotionPage.page.id, p.id)
                                )
                                .map((p) => (
                                  <button
                                    key={p.id}
                                    type="button"
                                    onClick={() =>
                                      handleMovePage(selectedNotionPage.page.id, p.id)
                                    }
                                    className="w-full flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs hover:bg-cyan-500/15 hover:text-cyan-600 dark:hover:text-cyan-200 transition cursor-pointer"
                                  >
                                    <span className="shrink-0">
                                      {p.icon && !p.icon.startsWith('http')
                                        ? p.icon
                                        : '📁'}
                                    </span>
                                    <span className="truncate">{p.title}</span>
                                  </button>
                                ))}
                            </div>
                          )}
                        </div>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        handleQueueRevision(selectedNotionPage.page.title)
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-pink-500/15 hover:bg-pink-500/25 border border-pink-500/25 px-3 py-1.5 text-xs font-semibold text-pink-600 dark:text-pink-300 transition cursor-pointer"
                    >
                      <RotateCw className="h-3.5 w-3.5" />
                      {isMobile ? 'Revise' : 'Add to Revision'}
                    </button>
                    <a
                      href={selectedNotionPage.page.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300/60 dark:border-white/12 px-3 py-1.5 text-xs font-semibold hover:bg-slate-200/50 dark:hover:bg-white/10 transition"
                    >
                      {isMobile ? 'Notion' : 'Open in Notion'}{' '}
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                    {!isMobile && (
                      <button
                        type="button"
                        onClick={handleDeleteCurrentPage}
                        className="ml-auto inline-flex items-center gap-1.5 rounded-xl border border-rose-500/25 bg-rose-500/10 hover:bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-500 transition cursor-pointer"
                        title="Move page to Notion Trash"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    )}
                  </div>
                </div>

                {/* Live Notion Blocks (Read-Only on Mobile, Two-Way Editable on Desktop) */}
                {selectedNotionPage.blocks.length > 0 ? (
                  <NotionBlockRenderer
                    blocks={selectedNotionPage.blocks}
                    onOpenPage={(pid, hint) => handleOpenNotionPage(pid, hint)}
                    onOpenDatabase={(dbId, hint) =>
                      handleOpenNotionDatabase(dbId, hint)
                    }
                    onUpdateBlock={isMobile ? undefined : handleUpdateBlock}
                    onDeleteBlock={isMobile ? undefined : handleDeleteBlock}
                  />
                ) : (
                  <p className="text-xs text-slate-400 italic py-2">
                    {isMobile
                      ? 'This page has no notes yet.'
                      : "Empty page — add notes, headings, checklists, or code blocks below and they'll save straight to Notion!"}
                  </p>
                )}

                {selectedNotionPage.truncated && (
                  <p className="text-[11px] text-amber-500 pt-2 border-t border-slate-200/60 dark:border-white/10">
                    Large page preview capped at 400 blocks. Open in Notion to view the full document.
                  </p>
                )}

                {/* Two-way Quick Block / Markdown Composer (Desktop only — Mobile is Read-Only) */}
                {!isMobile && (
                <form
                  onSubmit={handleAppendContent}
                  className="pt-4 border-t border-slate-200/70 dark:border-white/[0.08] space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                      + Add to this Notion page
                    </span>
                    <div className="inline-flex rounded-xl bg-slate-200/60 dark:bg-white/[0.06] p-0.5">
                      <button
                        type="button"
                        onClick={() => setComposerMode('block')}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition ${
                          composerMode === 'block'
                            ? 'bg-white dark:bg-cyan-600 text-slate-900 dark:text-white'
                            : 'text-slate-500'
                        }`}
                      >
                        Quick Block
                      </button>
                      <button
                        type="button"
                        onClick={() => setComposerMode('markdown')}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition ${
                          composerMode === 'markdown'
                            ? 'bg-white dark:bg-violet-600 text-slate-900 dark:text-white'
                            : 'text-slate-500'
                        }`}
                      >
                        Markdown
                      </button>
                    </div>
                  </div>

                  {composerMode === 'block' ? (
                    <div className="space-y-2">
                      <div className="flex flex-wrap gap-2">
                        <select
                          value={blockType}
                          onChange={(e) => setBlockType(e.target.value)}
                          className="rounded-xl border border-slate-300/60 dark:border-white/12 bg-white dark:bg-[#161b2c] px-3 py-2 text-xs font-semibold outline-none cursor-pointer"
                        >
                          {BLOCK_TYPE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                        {blockType === 'code' && (
                          <select
                            value={codeLang}
                            onChange={(e) => setCodeLang(e.target.value)}
                            className="rounded-xl border border-slate-300/60 dark:border-white/12 bg-white dark:bg-[#161b2c] px-3 py-2 text-xs font-mono-num outline-none cursor-pointer"
                          >
                            {CODE_LANG_OPTIONS.map((l) => (
                              <option key={l} value={l}>
                                {l}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>

                      {blockType !== 'divider' && (
                        <textarea
                          rows={blockType === 'code' ? 4 : 2}
                          value={blockText}
                          onChange={(e) => setBlockText(e.target.value)}
                          placeholder={
                            blockType === 'code'
                              ? 'Paste DAX, SQL, JS, or Python snippet…'
                              : 'Type content to save directly to Notion…'
                          }
                          className="w-full rounded-2xl border border-slate-300/60 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] px-3.5 py-2.5 text-sm outline-none focus:border-cyan-500 font-mono-num resize-y"
                        />
                      )}
                    </div>
                  ) : (
                    <textarea
                      rows={5}
                      value={mdText}
                      onChange={(e) => setMdText(e.target.value)}
                      placeholder={
                        '# Heading\n- Bullet point\n- [ ] Task item\n> Quote\n```sql\nSELECT * FROM sales;\n```'
                      }
                      className="w-full rounded-2xl border border-slate-300/60 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] px-3.5 py-2.5 text-xs font-mono-num leading-relaxed outline-none focus:border-violet-500 resize-y"
                    />
                  )}

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={appending}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-600 to-violet-600 hover:from-cyan-500 hover:to-violet-500 px-4 py-2 text-xs font-semibold text-white shadow-md transition cursor-pointer disabled:opacity-50"
                    >
                      {appending ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                      Save to Notion
                    </button>
                  </div>
                </form>
                )}
              </div>
            ) : (
              <div className="glass-card rounded-3xl p-10 text-center space-y-3">
                <Sparkles className="h-8 w-8 mx-auto text-cyan-400 opacity-75" />
                <h4 className="text-sm font-bold">
                  Select a folder or create a new page
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Click <strong>Data analytics</strong> on the left to open its subfolders, or click <strong>+ New Page</strong> to create a note directly inside Notion!
                </p>
                <button
                  type="button"
                  onClick={() => openCreateModal()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  <Plus className="h-4 w-4" /> Create Page in Notion
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create New Page / Subfolder Modal */}
      <AnimatePresence>
        {createOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
            onClick={() => setCreateOpen(false)}
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 10 }}
              onSubmit={handleCreateSubmit}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-3xl glass-card bg-white/95 dark:bg-[#10131e] p-6 space-y-4 shadow-2xl border border-slate-200/80 dark:border-white/15"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold">
                  Create Page / Subfolder in Notion
                </h3>
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Inside Parent Folder
                  </label>
                  <select
                    required
                    value={newParentId}
                    onChange={(e) => setNewParentId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300/60 dark:border-white/12 bg-white dark:bg-[#161b2c] px-3 py-2 text-xs font-semibold outline-none"
                  >
                    {pagesOnly.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Title
                  </label>
                  <input
                    required
                    autoFocus
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="e.g. SQL Joins, DAX Notes, React Hooks..."
                    className="w-full rounded-xl border border-slate-300/60 dark:border-white/12 bg-slate-100/70 dark:bg-white/[0.05] px-3 py-2 text-sm outline-none focus:border-violet-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1.5">
                    Icon
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {EMOJI_PRESETS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => setNewIcon(em)}
                        className={`flex h-8 w-8 items-center justify-center rounded-xl border text-base transition cursor-pointer ${
                          newIcon === em
                            ? 'border-violet-500 bg-violet-500/20 scale-105'
                            : 'border-slate-300/50 dark:border-white/10 hover:bg-white/10'
                        }`}
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Initial Notes (optional — Markdown supported)
                  </label>
                  <textarea
                    rows={4}
                    value={newInitialContent}
                    onChange={(e) => setNewInitialContent(e.target.value)}
                    placeholder="# Key Concepts\n- Bullet note..."
                    className="w-full rounded-xl border border-slate-300/60 dark:border-white/12 bg-slate-100/70 dark:bg-white/[0.05] px-3 py-2 text-xs font-mono-num outline-none focus:border-violet-500 resize-y"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-200/50 dark:hover:bg-white/10 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-600 hover:from-violet-500 hover:to-cyan-500 px-5 py-2 text-xs font-semibold text-white shadow-md cursor-pointer disabled:opacity-50"
                >
                  {creating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  Create in Notion
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
