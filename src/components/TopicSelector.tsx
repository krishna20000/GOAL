import { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Check,
  ChevronDown,
  Plus,
  RotateCcw,
  Trash2,
  Pencil,
  X,
} from 'lucide-react';
import { Topic, TopicCategory } from '../types';
import { TOPIC_COLOR_PRESETS } from '../data/defaults';

interface TopicSelectorProps {
  topics: Topic[];
  selectedIds: string[];
  onToggle: (topicId: string) => void;
  onAddTopic: (topic: Omit<Topic, 'id'>) => void;
  onUpdateTopic: (id: string, patch: Partial<Topic>) => void;
  onDeleteTopic: (id: string) => void;
  onResetToPlan?: () => void;
  isCustomSelection?: boolean;
  label?: string;
}

const CATEGORY_OPTIONS: { value: TopicCategory; label: string }[] = [
  { value: 'data', label: 'Data Analytics' },
  { value: 'frontend', label: 'Frontend' },
  { value: 'projects', label: 'Projects' },
  { value: 'custom', label: 'General' },
];

interface DropdownCoords {
  top: number;
  left: number;
  width: number;
  openUp: boolean;
}

export function TopicSelector({
  topics,
  selectedIds,
  onToggle,
  onAddTopic,
  onUpdateTopic,
  onDeleteTopic,
  onResetToPlan,
  isCustomSelection,
  label = 'Select Topics',
}: TopicSelectorProps) {
  const [open, setOpen] = useState(false);
  const [managing, setManaging] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<TopicCategory>('projects');
  const [newColor, setNewColor] = useState(TOPIC_COLOR_PRESETS[6]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [coords, setCoords] = useState<DropdownCoords>({
    top: 0,
    left: 0,
    width: 320,
    openUp: false,
  });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const updatePosition = useCallback(() => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const menuWidth = Math.min(340, window.innerWidth - 24);
    const estimatedHeight = 360;
    const spaceBelow = window.innerHeight - rect.bottom - 16;
    const openUp = spaceBelow < estimatedHeight && rect.top > spaceBelow;

    let left = rect.left;
    if (left + menuWidth > window.innerWidth - 12) {
      left = Math.max(12, window.innerWidth - menuWidth - 12);
    }

    const top = openUp ? Math.max(12, rect.top - 8) : rect.bottom + 8;

    setCoords({ top, left, width: menuWidth, openUp });
  }, []);

  useEffect(() => {
    if (!open) return;
    updatePosition();

    function handleOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    }

    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }

    function handleReposition() {
      updatePosition();
    }

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open, updatePosition]);

  const selectedTopics = topics.filter((t) => selectedIds.includes(t.id));

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    const shortCode =
      trimmed
        .replace(/[^a-zA-Z0-9]/g, '')
        .slice(0, 3)
        .toUpperCase() || 'TOP';
    onAddTopic({
      name: trimmed,
      category: newCategory,
      color: newColor,
      shortCode,
    });
    setNewName('');
  }

  return (
    <div className="space-y-3">
      {/* Top row: Dropdown trigger + Reset button */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-medium transition cursor-pointer ${
            open
              ? 'border-violet-500 bg-violet-500/10 text-violet-700 dark:text-violet-200 ring-2 ring-violet-500/20'
              : 'border-slate-300/70 dark:border-white/15 bg-white/80 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/10'
          }`}
        >
          <span>{label}</span>
          <span className="rounded-md bg-violet-500/15 px-1.5 py-0.5 text-xs font-semibold text-violet-600 dark:text-violet-300">
            {selectedTopics.length}
          </span>
          <ChevronDown
            className={`h-4 w-4 text-slate-400 transition-transform duration-200 ${
              open ? 'rotate-180 text-violet-500' : ''
            }`}
          />
        </button>

        {isCustomSelection && onResetToPlan && (
          <button
            type="button"
            onClick={onResetToPlan}
            className="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-violet-500 dark:hover:text-violet-300 hover:bg-violet-500/10 transition cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset to auto rotation
          </button>
        )}
      </div>

      {/* Portal-rendered Dropdown Menu (never clipped or hidden behind cards!) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                ref={menuRef}
                initial={{ opacity: 0, y: coords.openUp ? 8 : -8, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: coords.openUp ? 6 : -6, scale: 0.97 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                style={{
                  position: 'fixed',
                  left: coords.left,
                  width: coords.width,
                  top: coords.openUp ? undefined : coords.top,
                  bottom: coords.openUp
                    ? window.innerHeight - coords.top
                    : undefined,
                  zIndex: 1000,
                }}
                className="rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#121625] p-3.5 shadow-[0_20px_60px_rgba(0,0,0,0.22)] dark:shadow-[0_24px_70px_rgba(0,0,0,0.65)]"
              >
                <div className="flex items-center justify-between px-1 pb-2.5 mb-2 border-b border-slate-200 dark:border-white/10">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Check topics for today
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setManaging((m) => !m)}
                      className="text-xs font-semibold text-violet-600 dark:text-violet-400 hover:underline cursor-pointer"
                    >
                      {managing ? 'Done' : 'Edit'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      className="rounded-md p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                      aria-label="Close dropdown"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="max-h-60 overflow-y-auto space-y-1 pr-1">
                  {topics.map((topic) => {
                    const checked = selectedIds.includes(topic.id);
                    const isEditing = editingId === topic.id;
                    return (
                      <div
                        key={topic.id}
                        className={`flex items-center gap-2 rounded-xl px-2.5 py-2 transition ${
                          checked
                            ? 'bg-slate-100/90 dark:bg-white/[0.06]'
                            : 'hover:bg-slate-100/70 dark:hover:bg-white/[0.04]'
                        }`}
                      >
                        {isEditing ? (
                          <div className="flex flex-1 items-center gap-1.5">
                            <input
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && editName.trim()) {
                                  onUpdateTopic(topic.id, {
                                    name: editName.trim(),
                                  });
                                  setEditingId(null);
                                }
                              }}
                              className="flex-1 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-white/10 px-2 py-1 text-xs outline-none focus:border-violet-500"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (editName.trim()) {
                                  onUpdateTopic(topic.id, {
                                    name: editName.trim(),
                                  });
                                }
                                setEditingId(null);
                              }}
                              className="rounded-lg bg-emerald-500/20 p-1 text-emerald-600 dark:text-emerald-300 cursor-pointer"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="rounded-lg p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => onToggle(topic.id)}
                              className="flex flex-1 items-center gap-2.5 text-left cursor-pointer"
                            >
                              <span
                                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border transition ${
                                  checked
                                    ? 'border-transparent text-white'
                                    : 'border-slate-300 dark:border-white/25 bg-white dark:bg-transparent'
                                }`}
                                style={
                                  checked
                                    ? { backgroundColor: topic.color }
                                    : undefined
                                }
                              >
                                {checked && (
                                  <Check className="h-3 w-3 stroke-[3]" />
                                )}
                              </span>
                              <span
                                className="h-2.5 w-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: topic.color }}
                              />
                              <span className="text-sm font-medium flex-1 text-slate-800 dark:text-slate-100">
                                {topic.name}
                              </span>
                              <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                                {topic.category}
                              </span>
                            </button>
                            {managing && (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingId(topic.id);
                                    setEditName(topic.name);
                                  }}
                                  className="p-1 text-slate-400 hover:text-violet-500 cursor-pointer"
                                  title="Rename"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteTopic(topic.id)}
                                  className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                                  title="Delete"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Inline Add custom topic */}
                <form
                  onSubmit={handleCreate}
                  className="mt-3 pt-3 border-t border-slate-200 dark:border-white/10 space-y-2.5"
                >
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      placeholder="New topic (e.g. Excel, Portfolio)"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      className="flex-1 rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-white/[0.06] px-3 py-1.5 text-xs text-slate-900 dark:text-white outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20"
                    />
                    <button
                      type="submit"
                      className="flex items-center justify-center rounded-xl bg-violet-600 hover:bg-violet-500 text-white p-1.5 transition cursor-pointer shadow-sm"
                      title="Add topic"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <select
                      value={newCategory}
                      onChange={(e) =>
                        setNewCategory(e.target.value as TopicCategory)
                      }
                      className="rounded-lg border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#1a2034] px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 outline-none"
                    >
                      {CATEGORY_OPTIONS.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <div className="flex items-center gap-1.5">
                      {TOPIC_COLOR_PRESETS.slice(0, 6).map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setNewColor(c)}
                          className={`h-4 w-4 rounded-full cursor-pointer transition ${
                            newColor === c
                              ? 'ring-2 ring-violet-500 dark:ring-white ring-offset-1 ring-offset-white dark:ring-offset-[#121625] scale-110'
                              : 'opacity-70 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                  </div>
                </form>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {/* Quick checkbox pills directly visible */}
      <div className="flex flex-wrap gap-2">
        {topics.map((topic) => {
          const active = selectedIds.includes(topic.id);
          return (
            <motion.button
              key={topic.id}
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => onToggle(topic.id)}
              className={`group flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                active
                  ? 'border-transparent text-white shadow-sm'
                  : 'border-slate-300/60 dark:border-white/10 bg-slate-100/60 dark:bg-white/[0.03] text-slate-600 dark:text-slate-400 hover:border-slate-400/60 dark:hover:border-white/25'
              }`}
              style={
                active
                  ? {
                      backgroundColor: `${topic.color}22`,
                      color: topic.color,
                      borderColor: `${topic.color}66`,
                    }
                  : undefined
              }
            >
              <span
                className={`flex h-3.5 w-3.5 items-center justify-center rounded-[4px] border transition ${
                  active ? 'border-transparent text-white' : 'border-slate-400/50'
                }`}
                style={active ? { backgroundColor: topic.color } : undefined}
              >
                {active && <Check className="h-2.5 w-2.5 stroke-[3.5]" />}
              </span>
              {topic.name}
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
