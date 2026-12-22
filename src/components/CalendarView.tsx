import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronLeft,
  ChevronRight,
  Palmtree,
  CalendarPlus,
  Download,
  Trash2,
  CheckCircle2,
  Plus,
  X,
} from 'lucide-react';
import { AppState, Topic } from '../types';
import {
  addDaysToKey,
  formatMonthYear,
  formatReadableDate,
  getMonthCalendarGrid,
  keyToDate,
} from '../utils/dateUtils';
import {
  getDayCompletion,
  getPlannedDayInfo,
} from '../utils/scheduleEngine';
import {
  buildStudyDayGoogleCalendarUrl,
  downloadScheduleIcs,
} from '../utils/calendarExport';
import { TopicSelector } from './TopicSelector';

interface CalendarViewProps {
  state: AppState;
  todayKey: string;
  onToggleDayTopic: (dateKey: string, topicId: string) => void;
  onResetDayTopics: (dateKey: string) => void;
  onAddTopic: (topic: Omit<Topic, 'id'>) => void;
  onUpdateTopic: (id: string, patch: Partial<Topic>) => void;
  onDeleteTopic: (id: string) => void;
  onAddVacation: (label: string, startDate: string, endDate: string) => void;
  onDeleteVacation: (id: string) => void;
  onToggleOffDay: (dateKey: string) => void;
  onAddTask: (
    dateKey: string,
    title: string,
    topicId: string | 'revision'
  ) => void;
  onToggleTask: (dateKey: string, taskId: string) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function CalendarView({
  state,
  todayKey,
  onToggleDayTopic,
  onResetDayTopics,
  onAddTopic,
  onUpdateTopic,
  onDeleteTopic,
  onAddVacation,
  onDeleteVacation,
  onToggleOffDay,
  onAddTask,
  onToggleTask,
}: CalendarViewProps) {
  const initialDate = keyToDate(todayKey);
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());
  const [mode, setMode] = useState<'month' | 'week'>('month');
  const [selectedKey, setSelectedKey] = useState<string>(todayKey);

  // Vacation form
  const [vacLabel, setVacLabel] = useState('');
  const [vacStart, setVacStart] = useState(addDaysToKey(todayKey, 2));
  const [vacEnd, setVacEnd] = useState(addDaysToKey(todayKey, 3));
  const [quickTask, setQuickTask] = useState('');

  const monthCells = useMemo(
    () => getMonthCalendarGrid(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  // 7-day week centered around selectedKey's Sunday..Saturday
  const weekCells = useMemo(() => {
    const d = keyToDate(selectedKey);
    const startDelta = -d.getDay();
    return Array.from({ length: 7 }, (_, i) =>
      addDaysToKey(selectedKey, startDelta + i)
    );
  }, [selectedKey]);

  const topicMap = useMemo(
    () => new Map(state.topics.map((t) => [t.id, t])),
    [state.topics]
  );

  function goPrev() {
    if (mode === 'week') {
      setSelectedKey(addDaysToKey(selectedKey, -7));
      return;
    }
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function goNext() {
    if (mode === 'week') {
      setSelectedKey(addDaysToKey(selectedKey, 7));
      return;
    }
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  function goToday() {
    const t = keyToDate(todayKey);
    setViewYear(t.getFullYear());
    setViewMonth(t.getMonth());
    setSelectedKey(todayKey);
  }

  function handleAddVacation(e: React.FormEvent) {
    e.preventDefault();
    if (!vacStart || !vacEnd) return;
    onAddVacation(vacLabel.trim() || 'Vacation', vacStart, vacEnd);
    setVacLabel('');
  }

  const selectedPlan = getPlannedDayInfo(selectedKey, state);
  const selectedRecord = state.days[selectedKey];
  const selectedComp = getDayCompletion(selectedRecord);
  const selectedGcalUrl = buildStudyDayGoogleCalendarUrl(selectedKey, state);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Smart Calendar
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Google Calendar–style planner • Off days pause streaks & shift future topics forward
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => downloadScheduleIcs(state, todayKey, 30, false)}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300/60 dark:border-white/12 bg-white/70 dark:bg-white/[0.05] px-3 py-2 text-xs font-semibold hover:bg-white dark:hover:bg-white/10 transition cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-cyan-500 shrink-0" />
            <span className="sm:hidden">Study .ics</span>
            <span className="hidden sm:inline">30-Day Study .ics</span>
          </button>
          <button
            type="button"
            onClick={() => downloadScheduleIcs(state, todayKey, 30, true)}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-600 to-violet-600 hover:from-cyan-500 hover:to-violet-500 px-3 py-2 text-xs font-semibold text-white shadow-md transition cursor-pointer"
          >
            <CalendarPlus className="h-3.5 w-3.5 shrink-0" />
            <span className="sm:hidden">Full .ics</span>
            <span className="hidden sm:inline">Sync Full Timetable (.ics)</span>
          </button>
        </div>
      </div>

      {/* Main Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Calendar Grid */}
        <div className="xl:col-span-8 glass-card rounded-3xl p-4 sm:p-5 space-y-4">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={goToday}
                className="rounded-xl border border-slate-300/60 dark:border-white/12 px-3 py-1.5 text-xs font-semibold hover:bg-slate-200/50 dark:hover:bg-white/10 transition cursor-pointer"
              >
                Today
              </button>
              <div className="flex items-center">
                <button
                  type="button"
                  onClick={goPrev}
                  className="rounded-lg p-1.5 hover:bg-slate-200/50 dark:hover:bg-white/10 cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  className="rounded-lg p-1.5 hover:bg-slate-200/50 dark:hover:bg-white/10 cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
              <h3 className="text-base sm:text-lg font-bold tracking-tight">
                {mode === 'month'
                  ? formatMonthYear(viewYear, viewMonth)
                  : `Week of ${formatReadableDate(weekCells[0], true)}`}
              </h3>
            </div>

            <div className="inline-flex rounded-xl bg-slate-200/60 dark:bg-white/[0.06] p-1">
              {(['month', 'week'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold capitalize transition cursor-pointer ${
                    mode === m
                      ? 'bg-white dark:bg-violet-600 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1.5 text-center">
            {WEEKDAYS.map((wd) => (
              <div
                key={wd}
                className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 py-1"
              >
                {wd}
              </div>
            ))}
          </div>

          {/* Month Grid */}
          {mode === 'month' ? (
            <div className="grid grid-cols-7 gap-1.5">
              {monthCells.map((dk) => {
                const d = keyToDate(dk);
                const inMonth = d.getMonth() === viewMonth;
                const isToday = dk === todayKey;
                const isSelected = dk === selectedKey;
                const info = getPlannedDayInfo(dk, state);
                const comp = getDayCompletion(state.days[dk]);

                return (
                  <button
                    key={dk}
                    type="button"
                    onClick={() => setSelectedKey(dk)}
                    className={`min-h-[54px] sm:min-h-[94px] rounded-xl sm:rounded-2xl border p-1 sm:p-2 text-left flex flex-col justify-between transition cursor-pointer overflow-hidden ${
                      isSelected
                        ? 'border-violet-500 ring-2 ring-violet-500/30 bg-violet-500/[0.08]'
                        : info.isVacation
                        ? 'border-sky-500/30 bg-sky-500/[0.08]'
                        : comp.isComplete
                        ? 'border-emerald-500/30 bg-emerald-500/[0.06]'
                        : 'border-slate-200/60 dark:border-white/[0.06] bg-white/40 dark:bg-white/[0.02] hover:border-slate-300 dark:hover:border-white/15'
                    } ${!inMonth ? 'opacity-35' : ''}`}
                  >
                    <div className="flex items-center justify-between gap-0.5">
                      <span
                        className={`font-mono-num inline-flex h-5 w-5 sm:h-6 sm:w-6 items-center justify-center rounded-full text-[11px] sm:text-xs font-bold ${
                          isToday
                            ? 'bg-violet-600 text-white'
                            : 'text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {d.getDate()}
                      </span>
                      {comp.isComplete && !info.isVacation && (
                        <CheckCircle2 className="hidden sm:block h-3.5 w-3.5 text-emerald-500 shrink-0" />
                      )}
                      {info.isVacation && (
                        <Palmtree className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-sky-500 shrink-0" />
                      )}
                    </div>

                    <div className="space-y-0.5 mt-0.5 sm:mt-1">
                      {info.isVacation ? (
                        <>
                          <span className="sm:hidden block h-1.5 w-full rounded-full bg-sky-400/80" />
                          <span className="hidden sm:block truncate rounded-md bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-sky-600 dark:text-sky-300">
                            {info.vacation?.label || 'Off'}
                          </span>
                        </>
                      ) : (
                        <>
                          {/* Clean dots on mobile */}
                          <div className="flex sm:hidden items-center gap-0.5 flex-wrap">
                            {info.activeTopicIds.slice(0, 3).map((tid) => {
                              const t = topicMap.get(tid);
                              if (!t) return null;
                              return (
                                <span
                                  key={tid}
                                  className="h-1.5 w-1.5 rounded-full"
                                  style={{ backgroundColor: t.color }}
                                />
                              );
                            })}
                          </div>
                          {/* Full badges on tablet/desktop */}
                          <div className="hidden sm:flex flex-wrap gap-0.5">
                            {info.activeTopicIds.slice(0, 3).map((tid) => {
                              const t = topicMap.get(tid);
                              if (!t) return null;
                              return (
                                <span
                                  key={tid}
                                  className="rounded px-1 py-[1px] text-[9px] font-bold truncate max-w-full"
                                  style={{
                                    backgroundColor: `${t.color}25`,
                                    color: t.color,
                                  }}
                                >
                                  {t.shortCode}
                                </span>
                              );
                            })}
                          </div>
                          {info.studyDayNumber !== null && (
                            <span className="hidden sm:block text-[9px] font-mono-num text-slate-400">
                              Day #{info.studyDayNumber}
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            /* Week Agenda Grid */
            <div className="grid grid-cols-1 sm:grid-cols-7 gap-2">
              {weekCells.map((dk) => {
                const d = keyToDate(dk);
                const info = getPlannedDayInfo(dk, state);
                const comp = getDayCompletion(state.days[dk]);
                const isToday = dk === todayKey;
                const isSelected = dk === selectedKey;

                return (
                  <button
                    key={dk}
                    type="button"
                    onClick={() => setSelectedKey(dk)}
                    className={`rounded-2xl border p-3 text-left flex flex-col gap-2 min-h-[150px] transition cursor-pointer ${
                      isSelected
                        ? 'border-violet-500 ring-2 ring-violet-500/30 bg-violet-500/[0.08]'
                        : info.isVacation
                        ? 'border-sky-500/30 bg-sky-500/[0.08]'
                        : 'border-slate-200/70 dark:border-white/[0.07] bg-white/40 dark:bg-white/[0.02]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-[10px] uppercase text-slate-400 font-semibold">
                          {WEEKDAYS[d.getDay()]}
                        </p>
                        <p
                          className={`font-mono-num text-lg font-bold ${
                            isToday ? 'text-violet-500' : ''
                          }`}
                        >
                          {d.getDate()}
                        </p>
                      </div>
                      {info.isVacation ? (
                        <Palmtree className="h-4 w-4 text-sky-500" />
                      ) : comp.isComplete ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                      ) : null}
                    </div>
                    {info.isVacation ? (
                      <span className="rounded-lg bg-sky-500/20 px-2 py-1 text-[11px] font-semibold text-sky-500">
                        {info.vacation?.label}
                      </span>
                    ) : (
                      <div className="flex flex-col gap-1">
                        {info.activeTopicIds.map((tid) => {
                          const t = topicMap.get(tid);
                          if (!t) return null;
                          return (
                            <span
                              key={tid}
                              className="rounded-lg px-2 py-1 text-[10px] font-bold"
                              style={{
                                backgroundColor: `${t.color}22`,
                                color: t.color,
                              }}
                            >
                              {t.name}
                            </span>
                          );
                        })}
                        <span className="text-[10px] text-slate-400 font-mono-num mt-1">
                          10 PM – 3 AM
                        </span>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-slate-200/60 dark:border-white/[0.06] text-[11px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-violet-500" /> Today
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Completed
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-500" /> Off / Vacation (Schedule shifted)
            </span>
          </div>
        </div>

        {/* Right Panel: Selected Day Inspector + Vacation Manager */}
        <div className="xl:col-span-4 space-y-5">
          {/* Day Inspector */}
          <div className="glass-card rounded-3xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-violet-500">
                  {selectedPlan.rotationLabel}
                </p>
                <h3 className="text-lg font-bold">
                  {formatReadableDate(selectedKey, true)}
                </h3>
                {selectedPlan.studyDayNumber !== null &&
                  !selectedPlan.isVacation && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                      Study Day #{selectedPlan.studyDayNumber} • {selectedComp.percent}% done
                    </p>
                  )}
              </div>
              <button
                type="button"
                onClick={() => onToggleOffDay(selectedKey)}
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                  selectedPlan.isVacation
                    ? 'border-sky-500/40 bg-sky-500/20 text-sky-500'
                    : 'border-slate-300/60 dark:border-white/12 hover:border-sky-500/40 hover:text-sky-500'
                }`}
              >
                <Palmtree className="h-3.5 w-3.5" />
                {selectedPlan.isVacation ? 'Remove Off' : 'Off Day'}
              </button>
            </div>

            {!selectedPlan.isVacation ? (
              <>
                <TopicSelector
                  topics={state.topics}
                  selectedIds={selectedPlan.activeTopicIds}
                  onToggle={(tid) => onToggleDayTopic(selectedKey, tid)}
                  onAddTopic={onAddTopic}
                  onUpdateTopic={onUpdateTopic}
                  onDeleteTopic={onDeleteTopic}
                  onResetToPlan={() => onResetDayTopics(selectedKey)}
                  isCustomSelection={selectedPlan.isCustomSelection}
                  label="Edit Day Topics"
                />

                {/* Quick task list for selected day */}
                <div className="space-y-2 pt-2 border-t border-slate-200/60 dark:border-white/[0.06]">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Tasks for this day
                  </p>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!quickTask.trim()) return;
                      onAddTask(
                        selectedKey,
                        quickTask.trim(),
                        selectedPlan.activeTopicIds[0] ||
                          state.topics[0]?.id ||
                          'power-bi'
                      );
                      setQuickTask('');
                    }}
                    className="flex gap-1.5"
                  >
                    <input
                      value={quickTask}
                      onChange={(e) => setQuickTask(e.target.value)}
                      placeholder="Add task..."
                      className="flex-1 rounded-xl bg-slate-100/80 dark:bg-white/[0.05] px-3 py-1.5 text-xs outline-none focus:ring-1 focus:ring-violet-500"
                    />
                    <button
                      type="submit"
                      className="rounded-xl bg-violet-600 hover:bg-violet-500 p-1.5 text-white cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </form>
                  <div className="space-y-1 max-h-36 overflow-y-auto">
                    {(selectedRecord?.tasks ?? []).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onToggleTask(selectedKey, t.id)}
                        className={`w-full flex items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition cursor-pointer hover:bg-slate-200/40 dark:hover:bg-white/[0.05] ${
                          t.done ? 'line-through text-slate-400' : ''
                        }`}
                      >
                        <span
                          className={`h-3.5 w-3.5 rounded border flex items-center justify-center ${
                            t.done
                              ? 'border-emerald-500 bg-emerald-500'
                              : 'border-slate-400/50'
                          }`}
                        />
                        <span className="truncate flex-1">{t.title}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <div className="rounded-2xl bg-sky-500/10 border border-sky-500/25 p-3 text-xs text-sky-600 dark:text-sky-300">
                This day is marked as <strong>{selectedPlan.vacation?.label}</strong>. All upcoming rotation days automatically shift forward!
              </div>
            )}

            <a
              href={selectedGcalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 hover:bg-cyan-500/20 px-3 py-2 text-xs font-semibold text-cyan-600 dark:text-cyan-300 transition"
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              Open in Google Calendar
            </a>
          </div>

          {/* Vacation / Off Day Range Manager */}
          <div className="glass-card rounded-3xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-500/15 text-sky-500">
                <Palmtree className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold">Vacation & Off Days</h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Schedule shifts forward automatically
                </p>
              </div>
            </div>

            <form onSubmit={handleAddVacation} className="space-y-2.5">
              <input
                value={vacLabel}
                onChange={(e) => setVacLabel(e.target.value)}
                placeholder="Label (e.g. Family Trip, Festival)"
                className="w-full rounded-xl border border-slate-300/60 dark:border-white/10 bg-white/60 dark:bg-white/[0.04] px-3 py-2 text-xs outline-none focus:border-sky-500"
              />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                    From
                  </label>
                  <input
                    type="date"
                    value={vacStart}
                    onChange={(e) => setVacStart(e.target.value)}
                    className="w-full rounded-xl border border-slate-300/60 dark:border-white/10 bg-white/60 dark:bg-white/[0.04] px-2 py-1.5 text-xs font-mono-num outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                    To
                  </label>
                  <input
                    type="date"
                    value={vacEnd}
                    onChange={(e) => setVacEnd(e.target.value)}
                    className="w-full rounded-xl border border-slate-300/60 dark:border-white/10 bg-white/60 dark:bg-white/[0.04] px-2 py-1.5 text-xs font-mono-num outline-none"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-sky-500 hover:bg-sky-400 py-2 text-xs font-semibold text-white shadow-md shadow-sky-500/20 transition cursor-pointer"
              >
                + Add Vacation / Shift Schedule
              </button>
            </form>

            {/* Saved Vacations */}
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              <AnimatePresence initial={false}>
                {state.vacations.map((v) => (
                  <motion.div
                    key={v.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: -16 }}
                    className="flex items-center justify-between gap-2 rounded-xl border border-sky-500/20 bg-sky-500/[0.07] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold truncate text-sky-700 dark:text-sky-200">
                        {v.label}
                      </p>
                      <p className="font-mono-num text-[10px] text-sky-600/80 dark:text-sky-300/80">
                        {v.startDate === v.endDate
                          ? v.startDate
                          : `${v.startDate} → ${v.endDate}`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteVacation(v.id)}
                      className="rounded-lg p-1 text-slate-400 hover:text-rose-400 cursor-pointer"
                      title="Remove vacation"
                    >
                      {v.startDate === v.endDate ? (
                        <X className="h-3.5 w-3.5" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </motion.div>
                ))}
              </AnimatePresence>
              {state.vacations.length === 0 && (
                <p className="text-[11px] text-slate-400 text-center py-2">
                  No vacations added yet.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
