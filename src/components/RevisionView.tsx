import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  RotateCw,
  Check,
  Plus,
  Trash2,
  Sparkles,
  Brain,
} from 'lucide-react';
import { AppState } from '../types';
import { formatReadableDate } from '../utils/dateUtils';
import { getDueRevisionQueue } from '../utils/scheduleEngine';

interface RevisionViewProps {
  state: AppState;
  todayKey: string;
  onAddRevisionItem: (text: string, topicId: string, createdDateKey: string) => void;
  onTogglePromptDone: (
    promptId: string,
    intervalDays: number,
    sourceDateKey: string,
    text: string
  ) => void;
  onDeleteRevisionItem: (id: string) => void;
}

export function RevisionView({
  state,
  todayKey,
  onAddRevisionItem,
  onTogglePromptDone,
  onDeleteRevisionItem,
}: RevisionViewProps) {
  const queue = getDueRevisionQueue(state, todayKey);
  const topicMap = new Map(state.topics.map((t) => [t.id, t]));
  const [text, setText] = useState('');
  const [topicId, setTopicId] = useState(state.topics[0]?.id || 'power-bi');

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    onAddRevisionItem(text.trim(), topicId, todayKey);
    setText('');
  }

  const dueNotes = queue.filter((q) => q.sourceType === 'note');
  const customItems = queue.filter((q) => q.sourceType === 'item');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
          Smart Revision Queue
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Light spaced repetition — your daily learning notes resurface after 1, 3, and 7 days
        </p>
      </div>

      {/* Add Custom Revision Item */}
      <form
        onSubmit={handleAdd}
        className="glass-card rounded-3xl p-5 flex flex-col sm:flex-row gap-2.5"
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Save a concept to revise (e.g. SQL Window Functions, React useEffect cleanup, DAX CALCULATE)..."
          className="flex-1 rounded-xl border border-slate-300/60 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] px-3.5 py-2.5 text-sm outline-none focus:border-pink-500 focus:ring-2 focus:ring-pink-500/20"
        />
        <div className="flex gap-2">
          <select
            value={topicId}
            onChange={(e) => setTopicId(e.target.value)}
            className="rounded-xl border border-slate-300/60 dark:border-white/10 bg-white/70 dark:bg-white/[0.05] px-3 py-2.5 text-xs font-medium outline-none"
          >
            {state.topics.map((t) => (
              <option key={t.id} value={t.id} className="bg-slate-900 text-white">
                {t.name}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-pink-600 to-violet-600 hover:from-pink-500 hover:to-violet-500 px-4 py-2.5 text-xs font-semibold text-white shadow-md transition cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Save
          </button>
        </div>
      </form>

      {/* Auto Spaced-Repetition Notes */}
      <div className="glass-card rounded-3xl p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/15 text-violet-500">
            <Brain className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold">Due from Learning Logs (1 / 3 / 7 Days)</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Automatically pulled from your &quot;What I Learned Today&quot; box on the Dashboard
            </p>
          </div>
        </div>

        {dueNotes.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300/70 dark:border-white/12 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
            <Sparkles className="h-5 w-5 mx-auto mb-2 text-violet-400 opacity-80" />
            Write short notes in <strong>&quot;What I Learned Today&quot;</strong> on the Dashboard — they&apos;ll appear here automatically after 1, 3, and 7 days!
          </div>
        ) : (
          <div className="space-y-2.5">
            {dueNotes.map((prompt) => {
              const topic = prompt.topicId ? topicMap.get(prompt.topicId) : null;
              return (
                <div
                  key={`${prompt.id}-${prompt.intervalDays}`}
                  className={`flex items-start gap-3 rounded-2xl border p-3.5 transition ${
                    prompt.done
                      ? 'border-emerald-500/25 bg-emerald-500/[0.06] opacity-75'
                      : 'border-slate-200/70 dark:border-white/[0.07] bg-white/40 dark:bg-white/[0.025]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      onTogglePromptDone(
                        prompt.id,
                        prompt.intervalDays,
                        prompt.sourceDateKey,
                        prompt.text
                      )
                    }
                    className={`mt-0.5 flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-lg border transition cursor-pointer ${
                      prompt.done
                        ? 'border-emerald-500 bg-emerald-500 text-white'
                        : 'border-slate-300 dark:border-white/25 hover:border-violet-500'
                    }`}
                  >
                    {prompt.done && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                  </button>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="rounded-md bg-violet-500/15 px-2 py-0.5 text-[10px] font-bold text-violet-600 dark:text-violet-300">
                        Day +{prompt.intervalDays} Review
                      </span>
                      <span className="text-[11px] text-slate-400">
                        from {formatReadableDate(prompt.sourceDateKey, true)}
                      </span>
                      {topic && (
                        <span
                          className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
                          style={{
                            backgroundColor: `${topic.color}22`,
                            color: topic.color,
                          }}
                        >
                          {topic.name}
                        </span>
                      )}
                    </div>
                    <p
                      className={`text-sm leading-relaxed ${
                        prompt.done ? 'line-through text-slate-400' : ''
                      }`}
                    >
                      {prompt.text}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Custom Saved Revision Items */}
      <div className="glass-card rounded-3xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <RotateCw className="h-4 w-4 text-pink-500" />
            <h3 className="text-base font-bold">Saved Revision Bank</h3>
          </div>
          <span className="font-mono-num text-xs text-slate-400">
            {customItems.length} items
          </span>
        </div>

        <AnimatePresence initial={false}>
          <div className="space-y-2">
            {customItems.map((item) => {
              const topic = item.topicId ? topicMap.get(item.topicId) : null;
              return (
                <motion.div
                  key={item.id}
                  layout
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  className={`group flex items-center gap-3 rounded-2xl border px-3.5 py-3 transition ${
                    item.done
                      ? 'border-emerald-500/25 bg-emerald-500/[0.06]'
                      : 'border-slate-200/70 dark:border-white/[0.07] bg-white/40 dark:bg-white/[0.025]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      onTogglePromptDone(
                        item.id,
                        item.intervalDays,
                        item.sourceDateKey,
                        item.text
                      )
                    }
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-lg border transition cursor-pointer ${
                      item.done
                        ? 'border-emerald-500 bg-emerald-500 text-white'
                        : 'border-slate-300 dark:border-white/25 hover:border-pink-500'
                    }`}
                  >
                    {item.done && <Check className="h-3 w-3 stroke-[3]" />}
                  </button>
                  <div className="flex-1 min-w-0">
                    <p
                      className={`text-sm font-medium ${
                        item.done ? 'line-through text-slate-400' : ''
                      }`}
                    >
                      {item.text}
                    </p>
                    <div className="flex items-center gap-2 mt-1">
                      {topic && (
                        <span
                          className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
                          style={{
                            backgroundColor: `${topic.color}20`,
                            color: topic.color,
                          }}
                        >
                          {topic.name}
                        </span>
                      )}
                      <span className="text-[10px] text-slate-400 font-mono-num">
                        Added {item.sourceDateKey}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteRevisionItem(item.id)}
                    className="opacity-0 group-hover:opacity-100 rounded-lg p-1.5 text-slate-400 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </motion.div>
              );
            })}
            {customItems.length === 0 && (
              <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-4">
                Add tricky concepts above so you never forget them before interviews or projects.
              </p>
            )}
          </div>
        </AnimatePresence>
      </div>
    </div>
  );
}
