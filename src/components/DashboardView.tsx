import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import confetti from 'canvas-confetti';
import {
  Flame,
  Plus,
  Check,
  Trash2,
  Palmtree,
  RotateCw,
  CalendarPlus,
  Sparkles,
  ArrowRight,
  Clock,
  Trophy,
  NotebookPen,
  CheckCircle2,
} from 'lucide-react';
import { ActiveTab, AppState, Topic } from '../types';
import {
  formatCountdownSeconds,
  formatReadableDate,
  formatTime12,
} from '../utils/dateUtils';
import {
  ActiveSlotInfo,
  StreakStats,
  getDayCompletion,
  getPlannedDayInfo,
} from '../utils/scheduleEngine';
import { buildStudyDayGoogleCalendarUrl } from '../utils/calendarExport';
import { ProgressRing } from './ProgressRing';
import { TopicSelector } from './TopicSelector';
import { SlotIcon } from './iconMap';

interface DashboardViewProps {
  state: AppState;
  todayKey: string;
  now: Date;
  activeSlotInfo: ActiveSlotInfo;
  streaks: StreakStats;
  onToggleDayTopic: (dateKey: string, topicId: string) => void;
  onResetDayTopics: (dateKey: string) => void;
  onAddTopic: (topic: Omit<Topic, 'id'>) => void;
  onUpdateTopic: (id: string, patch: Partial<Topic>) => void;
  onDeleteTopic: (id: string) => void;
  onAddTask: (
    dateKey: string,
    title: string,
    topicId: string | 'revision',
    minutes?: number
  ) => void;
  onToggleTask: (dateKey: string, taskId: string) => void;
  onDeleteTask: (dateKey: string, taskId: string) => void;
  onToggleRevisionDone: (dateKey: string) => void;
  onToggleIncludeRevision: (dateKey: string) => void;
  onUpdateLearningNote: (dateKey: string, note: string) => void;
  onToggleDayComplete: (dateKey: string) => void;
  onToggleOffDay: (dateKey: string) => void;
  onNavigate: (tab: ActiveTab) => void;
}

export function DashboardView({
  state,
  todayKey,
  now,
  activeSlotInfo,
  streaks,
  onToggleDayTopic,
  onResetDayTopics,
  onAddTopic,
  onUpdateTopic,
  onDeleteTopic,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onToggleRevisionDone,
  onToggleIncludeRevision,
  onUpdateLearningNote,
  onToggleDayComplete,
  onToggleOffDay,
  onNavigate,
}: DashboardViewProps) {
  const plan = getPlannedDayInfo(todayKey, state);
  const record = state.days[todayKey];
  const completion = getDayCompletion(record);
  const tasks = record?.tasks ?? [];
  const includeRevision = record?.includeRevision ?? true;
  const revisionDone = record?.revisionDone ?? false;
  const learningNote = record?.learningNote ?? '';

  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskCategory, setNewTaskCategory] = useState<
    'frontend' | 'data' | 'general'
  >('data');
  const [newTaskMins, setNewTaskMins] = useState<string>('');

  // Fire confetti when crossing to 100% completion
  const prevCompleteRef = useRef(completion.isComplete);
  useEffect(() => {
    if (!prevCompleteRef.current && completion.isComplete && !plan.isVacation) {
      confetti({
        particleCount: 85,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#8b5cf6', '#06b6d4', '#10b981', '#f59e0b'],
      });
    }
    prevCompleteRef.current = completion.isComplete;
  }, [completion.isComplete, plan.isVacation]);

  const gcalUrl = buildStudyDayGoogleCalendarUrl(todayKey, state);

  function handleAddTask(e: React.FormEvent) {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    const mins = Number(newTaskMins);
    onAddTask(
      todayKey,
      newTaskTitle.trim(),
      newTaskCategory,
      mins > 0 ? mins : undefined
    );
    setNewTaskTitle('');
    setNewTaskMins('');
  }

  const currentHour = now.getHours();
  const greeting =
    currentHour >= 4 && currentHour < 12
      ? 'Good morning'
      : currentHour >= 12 && currentHour < 17
      ? 'Good afternoon'
      : currentHour >= 17 && currentHour < 21
      ? 'Good evening'
      : 'Deep work night';

  const topicMap = new Map(state.topics.map((t) => [t.id, t]));

  return (
    <div className="space-y-6">
      {/* Top Greeting & Date Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-500/12 border border-violet-500/25 px-2.5 py-0.5 text-[11px] font-semibold text-violet-600 dark:text-violet-300">
              <Sparkles className="h-3 w-3" />
              {plan.rotationLabel}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-200/70 dark:bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-400">
              <Clock className="h-3 w-3" />
              Resets {formatTime12(`${String(state.settings.dayResetHour).padStart(2, '0')}:00`)}
            </span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
            {greeting}
            <span className="text-violet-500">.</span>
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {formatReadableDate(todayKey)}
            {plan.studyDayNumber !== null && !plan.isVacation && (
              <span className="ml-2 font-mono-num text-xs text-cyan-600 dark:text-cyan-400">
                • Day #{plan.studyDayNumber}
              </span>
            )}
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
          <a
            href={gcalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300/60 dark:border-white/12 bg-white/70 dark:bg-white/[0.05] px-3 py-2 text-xs font-semibold hover:bg-white dark:hover:bg-white/10 transition truncate"
          >
            <CalendarPlus className="h-3.5 w-3.5 text-cyan-500 shrink-0" />
            <span className="sm:hidden">Google Cal</span>
            <span className="hidden sm:inline">Add to Google Calendar</span>
          </a>
          <button
            type="button"
            onClick={() => onToggleOffDay(todayKey)}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer truncate ${
              plan.isVacation
                ? 'border-sky-500/40 bg-sky-500/20 text-sky-600 dark:text-sky-300'
                : 'border-slate-300/60 dark:border-white/12 bg-white/70 dark:bg-white/[0.05] hover:bg-sky-500/10 hover:border-sky-500/30 hover:text-sky-500'
            }`}
          >
            <Palmtree className="h-3.5 w-3.5 shrink-0" />
            {plan.isVacation ? 'Cancel Off' : 'Off Day'}
          </button>
        </div>
      </div>

      {/* Hero Bento Grid */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 sm:gap-4">
        {/* Daily Goal Ring Card */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="md:col-span-5 glass-card rounded-3xl p-4 sm:p-5 flex items-center gap-4 sm:gap-5"
        >
          <ProgressRing
            percent={plan.isVacation ? 100 : completion.percent}
            size={106}
            strokeWidth={9}
            label={plan.isVacation ? 'OFF' : `${completion.percent}%`}
            sublabel={
              plan.isVacation
                ? 'Streak safe'
                : `${completion.doneItems}/${completion.totalItems} done`
            }
          />
          <div className="flex-1 min-w-0 space-y-2.5">
            <div>
              <h3 className="text-sm font-semibold text-slate-500 dark:text-slate-400">
                Today&apos;s Goal
              </h3>
              <p className="text-lg font-bold leading-snug mt-0.5">
                {plan.isVacation
                  ? 'Rest & Recharge'
                  : completion.isComplete
                  ? 'All Goals Crushed!'
                  : 'Keep Going'}
              </p>
            </div>
            {!plan.isVacation && (
              <button
                type="button"
                onClick={() => onToggleDayComplete(todayKey)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  completion.isComplete
                    ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30'
                    : 'bg-violet-600 hover:bg-violet-500 text-white shadow-md shadow-violet-600/25'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {completion.isComplete ? 'Completed' : 'Mark Day Done'}
              </button>
            )}
          </div>
        </motion.div>

        {/* Live "Now Happening" Routine Card */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="md:col-span-4 glass-card glass-card-hover rounded-3xl p-5 flex flex-col justify-between cursor-pointer"
          onClick={() => onNavigate('timetable')}
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-violet-600 dark:text-violet-300">
              <span className="h-2 w-2 rounded-full bg-violet-500 live-pulse" />
              Now Happening
            </span>
            <span className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
              {now.toLocaleTimeString('en-IN', {
                hour: '2-digit',
                minute: '2-digit',
                hour12: true,
              })}
            </span>
          </div>

          {activeSlotInfo.currentSlot ? (
            <div className="my-3">
              <div className="flex items-center gap-2.5">
                <div
                  className="flex h-10 w-10 items-center justify-center rounded-2xl text-white shadow-md"
                  style={{ backgroundColor: activeSlotInfo.currentSlot.accent }}
                >
                  <SlotIcon
                    name={activeSlotInfo.currentSlot.icon}
                    className="h-5 w-5"
                  />
                </div>
                <div className="min-w-0">
                  <p className="text-base font-bold truncate">
                    {activeSlotInfo.currentSlot.label}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                    {formatTime12(activeSlotInfo.currentSlot.startTime)} –{' '}
                    {formatTime12(activeSlotInfo.currentSlot.endTime)}
                  </p>
                </div>
              </div>
              <div className="mt-3 h-1.5 w-full rounded-full bg-slate-200/70 dark:bg-white/10 overflow-hidden">
                <motion.div
                  className="h-full rounded-full"
                  style={{ backgroundColor: activeSlotInfo.currentSlot.accent }}
                  initial={{ width: 0 }}
                  animate={{ width: `${activeSlotInfo.progressPercent}%` }}
                  transition={{ duration: 0.6 }}
                />
              </div>
              <p className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span className="font-mono-num">
                  {formatCountdownSeconds(activeSlotInfo.remainingSeconds)} left
                </span>
                <span>{Math.round(activeSlotInfo.progressPercent)}%</span>
              </p>
            </div>
          ) : (
            <div className="my-3">
              <p className="text-base font-bold">Buffer / Free Time</p>
              {activeSlotInfo.nextSlot && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Next: <strong>{activeSlotInfo.nextSlot.label}</strong> in{' '}
                  <span className="font-mono-num text-cyan-600 dark:text-cyan-400">
                    {formatCountdownSeconds(activeSlotInfo.secondsUntilNext)}
                  </span>
                </p>
              )}
            </div>
          )}

          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-200/60 dark:border-white/[0.06]">
            <span className="truncate">
              {activeSlotInfo.nextSlot
                ? `Up next: ${activeSlotInfo.nextSlot.label}`
                : 'View timetable'}
            </span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0" />
          </div>
        </motion.div>

        {/* Streak Card */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          onClick={() => onNavigate('analytics')}
          className="md:col-span-3 glass-card glass-card-hover rounded-3xl p-5 flex flex-col justify-between cursor-pointer bg-gradient-to-br from-amber-500/10 via-transparent to-orange-500/5"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-300">
              Streak
            </span>
            <Flame className="h-5 w-5 text-amber-500" />
          </div>
          <div className="my-2">
            <p className="font-mono-num text-4xl font-extrabold tracking-tight">
              {streaks.currentStreak}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              consecutive study day{streaks.currentStreak === 1 ? '' : 's'}
            </p>
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-200/60 dark:border-white/[0.06]">
            <span className="inline-flex items-center gap-1">
              <Trophy className="h-3 w-3 text-amber-500" /> Best: {streaks.longestStreak}
            </span>
            <span className="inline-flex items-center gap-1 text-sky-500">
              <Palmtree className="h-3 w-3" /> {streaks.vacationDaysSaved} saved
            </span>
          </div>
        </motion.div>
      </div>

      {/* Vacation Notice Banner */}
      <AnimatePresence>
        {plan.isVacation && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="rounded-3xl border border-sky-500/30 bg-sky-500/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-500/20 text-sky-500">
                  <Palmtree className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-sky-700 dark:text-sky-200">
                    Off Day Active: {plan.vacation?.label}
                  </h3>
                  <p className="text-xs text-sky-600/80 dark:text-sky-300/80">
                    Your streak is safely frozen and your study rotation shifted forward automatically.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="self-start sm:self-center rounded-xl bg-sky-500/20 hover:bg-sky-500/30 px-3.5 py-2 text-xs font-semibold text-sky-700 dark:text-sky-200 transition cursor-pointer"
              >
                Manage Vacations
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content Grid: Topic Selector + Interactive Goal Checker */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Topics + Goal Checklist */}
        <div className="lg:col-span-8 space-y-5">
          {/* Topic Selector Card */}
          <div className="relative z-20 glass-card rounded-3xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold">Today&apos;s Topics</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Pick from dropdown or check pills below — add custom topics like Projects anytime
                </p>
              </div>
            </div>
            <TopicSelector
              topics={state.topics}
              selectedIds={plan.activeTopicIds}
              onToggle={(topicId) => onToggleDayTopic(todayKey, topicId)}
              onAddTopic={onAddTopic}
              onUpdateTopic={onUpdateTopic}
              onDeleteTopic={onDeleteTopic}
              onResetToPlan={() => onResetDayTopics(todayKey)}
              isCustomSelection={plan.isCustomSelection}
              label="Topics Dropdown"
            />
          </div>

          {/* Interactive Daily Goal Checker */}
          <div className="glass-card rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold">Daily Goal Checker</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Write any custom topic or goal to learn and tag it by track
                </p>
              </div>
              <span className="font-mono-num text-xs font-semibold text-violet-600 dark:text-violet-300 bg-violet-500/12 px-2.5 py-1 rounded-full">
                {completion.doneItems}/{completion.totalItems}
              </span>
            </div>

            {/* Add Task Form */}
            <form
              onSubmit={handleAddTask}
              className="flex flex-col sm:flex-row gap-2"
            >
              <input
                type="text"
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="Write a new topic or goal to learn (e.g. DAX KPI cards, Hooks, API fetch...)"
                className="flex-1 rounded-xl border border-slate-300/60 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] px-3.5 py-2.5 text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 transition"
              />
              <div className="flex items-center gap-2">
                <select
                  value={newTaskCategory}
                  onChange={(e) =>
                    setNewTaskCategory(
                      e.target.value as 'frontend' | 'data' | 'general'
                    )
                  }
                  aria-label="Goal category"
                  className="rounded-xl border border-slate-300/60 dark:border-white/12 bg-white dark:bg-[#161b2c] px-3 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 outline-none focus:border-violet-500 cursor-pointer"
                >
                  <option value="frontend">Frontend</option>
                  <option value="data">Data Analytics</option>
                  <option value="general">General</option>
                </select>
                <input
                  type="number"
                  min={5}
                  step={5}
                  placeholder="min"
                  value={newTaskMins}
                  onChange={(e) => setNewTaskMins(e.target.value)}
                  className="w-16 rounded-xl border border-slate-300/60 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] px-2.5 py-2.5 text-xs outline-none font-mono-num"
                  title="Estimated minutes (optional)"
                />
                <button
                  type="submit"
                  className="flex items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 px-3.5 py-2.5 text-xs font-semibold text-white shadow-md shadow-violet-600/25 transition cursor-pointer shrink-0"
                >
                  <Plus className="h-4 w-4" />
                  Add
                </button>
              </div>
            </form>

            {/* Task List */}
            <div className="space-y-2">
              <AnimatePresence initial={false}>
                {tasks.map((task) => {
                  const categoryMeta: Record<
                    string,
                    { label: string; color: string }
                  > = {
                    frontend: { label: 'Frontend', color: '#8b5cf6' },
                    data: { label: 'Data Analytics', color: '#f59e0b' },
                    general: { label: 'General', color: '#10b981' },
                    revision: { label: 'Revision', color: '#ec4899' },
                  };
                  const directMeta = categoryMeta[task.topicId];
                  const topic = directMeta ? null : topicMap.get(task.topicId);
                  const chipColor =
                    directMeta?.color ?? topic?.color ?? '#8b5cf6';
                  const chipName =
                    directMeta?.label ?? topic?.name ?? 'General';

                  return (
                    <motion.div
                      key={task.id}
                      layout
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: -20, transition: { duration: 0.15 } }}
                      className={`group flex items-center gap-3 rounded-2xl border px-3.5 py-3 transition ${
                        task.done
                          ? 'border-emerald-500/25 bg-emerald-500/[0.06]'
                          : 'border-slate-200/70 dark:border-white/[0.07] bg-white/50 dark:bg-white/[0.025] hover:border-slate-300 dark:hover:border-white/15'
                      }`}
                    >
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.85 }}
                        onClick={() => onToggleTask(todayKey, task.id)}
                        className={`flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-lg border transition cursor-pointer ${
                          task.done
                            ? 'border-emerald-500 bg-emerald-500 text-white'
                            : 'border-slate-300 dark:border-white/25 hover:border-violet-500'
                        }`}
                      >
                        {task.done && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                      </motion.button>

                      <div className="flex-1 min-w-0">
                        <p
                          className={`text-sm font-medium transition ${
                            task.done
                              ? 'line-through text-slate-400 dark:text-slate-500'
                              : ''
                          }`}
                        >
                          {task.title}
                        </p>
                        <div className="flex items-center gap-2 mt-1">
                          <span
                            className="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
                            style={{
                              backgroundColor: `${chipColor}20`,
                              color: chipColor,
                            }}
                          >
                            {chipName}
                          </span>
                          {task.minutes && (
                            <span className="font-mono-num text-[10px] text-slate-400">
                              ~{task.minutes}m
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onDeleteTask(todayKey, task.id)}
                        className="opacity-0 group-hover:opacity-100 focus:opacity-100 rounded-lg p-1.5 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                        title="Delete goal"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </motion.div>
                  );
                })}
              </AnimatePresence>

              {tasks.length === 0 && (
                <div className="rounded-2xl border border-dashed border-slate-300/70 dark:border-white/12 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  No tasks added yet for today. Add your first study goal above!
                </div>
              )}

              {/* Built-in Revision Toggle Row */}
              <div className="pt-2 border-t border-slate-200/60 dark:border-white/[0.06]">
                <div
                  className={`flex items-center gap-3 rounded-2xl border px-3.5 py-3 transition ${
                    includeRevision && revisionDone
                      ? 'border-pink-500/30 bg-pink-500/[0.08]'
                      : 'border-slate-200/70 dark:border-white/[0.07] bg-white/40 dark:bg-white/[0.02]'
                  }`}
                >
                  <button
                    type="button"
                    disabled={!includeRevision}
                    onClick={() => onToggleRevisionDone(todayKey)}
                    className={`flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-lg border transition cursor-pointer disabled:opacity-30 ${
                      includeRevision && revisionDone
                        ? 'border-pink-500 bg-pink-500 text-white'
                        : 'border-slate-300 dark:border-white/25 hover:border-pink-500'
                    }`}
                  >
                    {includeRevision && revisionDone && (
                      <Check className="h-3.5 w-3.5 stroke-[3]" />
                    )}
                  </button>
                  <div className="flex-1 min-w-0">
                    <p
                      className={`text-sm font-medium flex items-center gap-1.5 ${
                        !includeRevision
                          ? 'opacity-40 line-through'
                          : revisionDone
                          ? 'line-through text-slate-400'
                          : ''
                      }`}
                    >
                      <RotateCw className="h-3.5 w-3.5 text-pink-500" />
                      Daily Revision
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Review concepts & check your spaced-repetition queue
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleIncludeRevision(todayKey)}
                    className="rounded-lg px-2 py-1 text-[11px] font-medium text-slate-500 hover:bg-slate-200/60 dark:hover:bg-white/10 transition cursor-pointer"
                  >
                    {includeRevision ? 'Optional' : 'Include'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Learning Log (feeds Smart Revision Queue) + Quick Upcoming */}
        <div className="lg:col-span-4 space-y-5">
          {/* Today's Learning Note */}
          <div className="glass-card rounded-3xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-500">
                <NotebookPen className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold">What I Learned Today</h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Auto-appears in Revision after 1, 3 & 7 days
                </p>
              </div>
            </div>
            <textarea
              rows={4}
              value={learningNote}
              onChange={(e) => onUpdateLearningNote(todayKey, e.target.value)}
              placeholder="e.g. Learned CALCULATE() filter context in Power BI, Star schema basics..."
              className="w-full resize-none rounded-2xl border border-slate-300/60 dark:border-white/10 bg-white/60 dark:bg-white/[0.03] p-3 text-xs leading-relaxed outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20 transition"
            />
          </div>

          {/* Compact Today's Timetable Preview */}
          <div className="glass-card rounded-3xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Today&apos;s Timetable</h3>
              <button
                type="button"
                onClick={() => onNavigate('timetable')}
                className="text-xs font-semibold text-violet-600 dark:text-violet-400 hover:underline cursor-pointer"
              >
                Full view
              </button>
            </div>
            <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
              {activeSlotInfo.sortedSlots
                .filter((s) => !s.isSleep)
                .map((slot) => {
                  const isCurrent = activeSlotInfo.currentSlot?.id === slot.id;
                  return (
                    <div
                      key={slot.id}
                      className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs transition ${
                        isCurrent
                          ? 'bg-violet-500/15 border border-violet-500/30 font-semibold'
                          : 'hover:bg-slate-200/40 dark:hover:bg-white/[0.04]'
                      }`}
                    >
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-white"
                        style={{ backgroundColor: slot.accent }}
                      >
                        <SlotIcon name={slot.icon} className="h-3.5 w-3.5" />
                      </span>
                      <span className="flex-1 truncate">{slot.label}</span>
                      <span className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                        {formatTime12(slot.startTime)}
                      </span>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
