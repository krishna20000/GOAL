import { useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  Flame,
  Trophy,
  Palmtree,
  CheckCircle2,
  Award,
  Layers,
} from 'lucide-react';
import { AppState } from '../types';
import { addDaysToKey, formatReadableDate } from '../utils/dateUtils';
import {
  StreakStats,
  calculateBalance,
  getDayVisualStatus,
} from '../utils/scheduleEngine';

interface AnalyticsViewProps {
  state: AppState;
  todayKey: string;
  streaks: StreakStats;
}

const MILESTONES = [
  { days: 3, title: 'Spark', desc: 'First 3 days consistent' },
  { days: 7, title: 'Momentum', desc: '1 full week streak' },
  { days: 14, title: 'Builder', desc: '2 weeks locked in' },
  { days: 30, title: 'Analyst + Dev', desc: '30 days strong' },
  { days: 60, title: 'Unstoppable', desc: '60-day habit forged' },
  { days: 100, title: 'Legend', desc: '100-day mastery run' },
];

export function AnalyticsView({
  state,
  todayKey,
  streaks,
}: AnalyticsViewProps) {
  const balance = useMemo(() => calculateBalance(state), [state]);

  // 12-week (84-day) GitHub-style heatmap ending today
  const heatmapDays = useMemo(() => {
    const days: string[] = [];
    for (let i = 83; i >= 0; i--) {
      days.push(addDaysToKey(todayKey, -i));
    }
    return days;
  }, [todayKey]);

  const totalBalanceItems =
    balance.dataCount +
    balance.frontendCount +
    balance.projectsCount +
    balance.revisionCount;

  const pct = (val: number) =>
    totalBalanceItems === 0 ? 0 : Math.round((val / totalBalanceItems) * 100);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
          Streaks & Analytics
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Consistency heatmap, vacation-safe streak tracking, and Frontend vs Data balance
        </p>
      </div>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'Current Streak',
            value: `${streaks.currentStreak}`,
            sub: 'days running',
            icon: Flame,
            color: '#f59e0b',
          },
          {
            label: 'Best Streak',
            value: `${streaks.longestStreak}`,
            sub: 'all-time record',
            icon: Trophy,
            color: '#8b5cf6',
          },
          {
            label: 'Completed Days',
            value: `${streaks.totalCompletedDays}`,
            sub: '100% done days',
            icon: CheckCircle2,
            color: '#10b981',
          },
          {
            label: 'Off Days Saved',
            value: `${streaks.vacationDaysSaved}`,
            sub: 'streak preserved',
            icon: Palmtree,
            color: '#06b6d4',
          },
        ].map((kpi, idx) => {
          const Icon = kpi.icon;
          return (
            <motion.div
              key={kpi.label}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.04 }}
              className="glass-card rounded-3xl p-5"
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {kpi.label}
                </span>
                <div
                  className="flex h-8 w-8 items-center justify-center rounded-xl"
                  style={{ backgroundColor: `${kpi.color}20`, color: kpi.color }}
                >
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <p className="font-mono-num text-3xl font-extrabold tracking-tight">
                {kpi.value}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {kpi.sub}
              </p>
            </motion.div>
          );
        })}
      </div>

      {/* GitHub-style Heatmap */}
      <div className="glass-card rounded-3xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold">12-Week Study Heatmap</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Hover any square to inspect its date and status
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <span className="h-3 w-3 rounded-sm bg-emerald-500" /> Done
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-3 w-3 rounded-sm bg-amber-500/80" /> Partial
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-3 w-3 rounded-sm bg-sky-500/70" /> Vacation
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-3 w-3 rounded-sm bg-rose-500/40" /> Missed
            </span>
          </div>
        </div>

        <div className="grid grid-cols-12 sm:grid-cols-14 md:grid-cols-[repeat(21,minmax(0,1fr))] gap-1.5">
          {heatmapDays.map((dk) => {
            const status = getDayVisualStatus(dk, todayKey, state);
            const cls =
              status === 'completed'
                ? 'bg-emerald-500 shadow-sm shadow-emerald-500/30'
                : status === 'partial'
                ? 'bg-amber-500/80'
                : status === 'vacation'
                ? 'bg-sky-500/70'
                : status === 'missed'
                ? 'bg-rose-500/35'
                : status === 'today'
                ? 'bg-violet-500/60 ring-2 ring-violet-400'
                : 'bg-slate-300/40 dark:bg-white/[0.06]';

            return (
              <div
                key={dk}
                title={`${formatReadableDate(dk, true)} — ${status.toUpperCase()}`}
                className={`aspect-square rounded-[5px] transition-transform hover:scale-125 cursor-default ${cls}`}
              />
            );
          })}
        </div>
      </div>

      {/* Balance + Topic Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 glass-card rounded-3xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Layers className="h-4.5 w-4.5 text-cyan-500" />
            <h3 className="text-base font-bold">Track Balance</h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Distribution of completed goals across Data Analysis, Frontend, Projects, and Revision
          </p>

          <div className="space-y-3.5 pt-1">
            {[
              {
                label: 'Data Analysis (Power BI + SQL)',
                count: balance.dataCount,
                color: '#f59e0b',
              },
              {
                label: 'Frontend (HTML + CSS + JS + React)',
                count: balance.frontendCount,
                color: '#8b5cf6',
              },
              {
                label: 'Projects & General',
                count: balance.projectsCount,
                color: '#10b981',
              },
              {
                label: 'Revision',
                count: balance.revisionCount,
                color: '#ec4899',
              },
            ].map((row) => (
              <div key={row.label} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-medium">
                  <span>{row.label}</span>
                  <span className="font-mono-num text-slate-500 dark:text-slate-400">
                    {row.count} ({pct(row.count)}%)
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-200/70 dark:bg-white/[0.06] overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${pct(row.count)}%` }}
                    transition={{ duration: 0.7, ease: 'easeOut' }}
                    className="h-full rounded-full"
                    style={{ backgroundColor: row.color }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* By Topic Pills */}
        <div className="lg:col-span-6 glass-card rounded-3xl p-5 space-y-4">
          <h3 className="text-base font-bold">Topic Breakdown</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {balance.byTopic.map(({ topic, completedTasks, activeDays }) => (
              <div
                key={topic.id}
                className="rounded-2xl border border-slate-200/70 dark:border-white/[0.07] bg-white/40 dark:bg-white/[0.02] p-3 space-y-1"
              >
                <div className="flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: topic.color }}
                  />
                  <span className="text-xs font-bold truncate">{topic.name}</span>
                </div>
                <p className="font-mono-num text-xl font-bold">
                  {completedTasks}
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  task{completedTasks === 1 ? '' : 's'} • {activeDays} day{activeDays === 1 ? '' : 's'}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Milestone Badges */}
      <div className="glass-card rounded-3xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Award className="h-5 w-5 text-amber-500" />
          <h3 className="text-base font-bold">Streak Milestones</h3>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {MILESTONES.map((m) => {
            const unlocked = streaks.longestStreak >= m.days;
            return (
              <div
                key={m.days}
                className={`rounded-2xl border p-3.5 text-center transition ${
                  unlocked
                    ? 'border-amber-500/40 bg-gradient-to-b from-amber-500/15 to-orange-500/5'
                    : 'border-slate-200/60 dark:border-white/[0.06] bg-white/30 dark:bg-white/[0.02] opacity-55'
                }`}
              >
                <div
                  className={`mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full font-mono-num text-xs font-extrabold ${
                    unlocked
                      ? 'bg-amber-500 text-white shadow-lg shadow-amber-500/30'
                      : 'bg-slate-300/40 dark:bg-white/10 text-slate-500'
                  }`}
                >
                  {m.days}d
                </div>
                <p className="text-xs font-bold">{m.title}</p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {m.desc}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
