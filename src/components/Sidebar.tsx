import { motion } from 'framer-motion';
import {
  LayoutDashboard,
  Clock,
  CalendarDays,
  RotateCw,
  BarChart3,
  Settings,
  Flame,
  Sun,
  Moon,
  Cloud,
  CloudOff,
} from 'lucide-react';
import { ActiveTab } from '../types';
import { SyncStatus } from '../utils/supabaseSync';

interface SidebarProps {
  activeTab: ActiveTab;
  onChangeTab: (tab: ActiveTab) => void;
  streak: number;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  dueRevisions: number;
  syncStatus: SyncStatus;
}

const NAV_ITEMS: {
  id: ActiveTab;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
}[] = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Today', icon: LayoutDashboard },
  { id: 'timetable', label: 'Timetable', shortLabel: 'Routine', icon: Clock },
  { id: 'calendar', label: 'Calendar', shortLabel: 'Calendar', icon: CalendarDays },
  { id: 'revision', label: 'Revision', shortLabel: 'Revise', icon: RotateCw },
  { id: 'analytics', label: 'Streaks & Stats', shortLabel: 'Stats', icon: BarChart3 },
  { id: 'settings', label: 'Settings', shortLabel: 'Config', icon: Settings },
];

export function Sidebar({
  activeTab,
  onChangeTab,
  streak,
  theme,
  onToggleTheme,
  dueRevisions,
  syncStatus,
}: SidebarProps) {
  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex fixed left-0 top-0 bottom-0 z-30 w-64 flex-col border-r border-slate-200/70 dark:border-white/[0.07] bg-white/75 dark:bg-[#0b0d15]/85 backdrop-blur-2xl px-4 py-6">
        {/* Brand */}
        <div className="flex items-center gap-3 px-2 mb-8">
          <div className="relative flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 via-indigo-500 to-cyan-500 text-white shadow-lg shadow-violet-500/25">
            <span className="font-mono-num text-base font-extrabold">G</span>
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight leading-none">
              GOAL
            </h1>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-1">
              Study & Routine OS
            </p>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeTab(item.id)}
                className={`relative w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition cursor-pointer ${
                  active
                    ? 'text-violet-700 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-200/40 dark:hover:bg-white/[0.04]'
                }`}
              >
                {active && (
                  <motion.div
                    layoutId="sidebarActivePill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-violet-500/12 dark:bg-gradient-to-r dark:from-violet-600/25 dark:to-cyan-500/12 border border-violet-500/25"
                  />
                )}
                <Icon className="relative z-10 h-4.5 w-4.5" />
                <span className="relative z-10 flex-1 text-left">
                  {item.label}
                </span>
                {item.id === 'revision' && dueRevisions > 0 && (
                  <span className="relative z-10 rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-300">
                    {dueRevisions}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom streak & theme */}
        <div className="space-y-3 pt-4 border-t border-slate-200/70 dark:border-white/[0.07]">
          <div className="flex items-center justify-between rounded-2xl bg-gradient-to-r from-amber-500/12 to-orange-500/10 border border-amber-500/20 px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <Flame className="h-5 w-5 text-amber-500" />
              <div>
                <p className="font-mono-num text-sm font-bold leading-none">
                  {streak} day{streak === 1 ? '' : 's'}
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Current streak
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onChangeTab('settings')}
            className={`w-full flex items-center justify-between rounded-xl px-3.5 py-2 text-xs font-medium transition cursor-pointer ${
              syncStatus === 'synced'
                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
                : syncStatus === 'syncing' || syncStatus === 'connecting'
                ? 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-300'
                : syncStatus === 'error'
                ? 'bg-rose-500/10 text-rose-500'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/50 dark:hover:bg-white/[0.05]'
            }`}
          >
            <span className="flex items-center gap-2">
              {syncStatus === 'local' || syncStatus === 'offline' ? (
                <CloudOff className="h-4 w-4" />
              ) : (
                <Cloud className="h-4 w-4" />
              )}
              {syncStatus === 'synced'
                ? 'Cloud Synced'
                : syncStatus === 'syncing'
                ? 'Syncing…'
                : syncStatus === 'connecting'
                ? 'Connecting…'
                : syncStatus === 'offline'
                ? 'Offline'
                : syncStatus === 'error'
                ? 'Sync Error'
                : 'Local Only'}
            </span>
            <span className="text-[10px] uppercase tracking-wider opacity-70">
              {syncStatus === 'local' ? 'Setup' : 'Manage'}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            className="w-full flex items-center justify-between rounded-xl px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-200/50 dark:hover:bg-white/[0.05] transition cursor-pointer"
          >
            <span className="flex items-center gap-2">
              {theme === 'dark' ? (
                <Moon className="h-4 w-4 text-violet-400" />
              ) : (
                <Sun className="h-4 w-4 text-amber-500" />
              )}
              {theme === 'dark' ? 'Dark Mode' : 'Light Mode'}
            </span>
            <span className="text-[10px] uppercase tracking-wider opacity-70">
              Toggle
            </span>
          </button>
        </div>
      </aside>

      {/* Mobile Bottom Nav */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200/80 dark:border-white/10 bg-white/90 dark:bg-[#0b0d15]/92 backdrop-blur-xl px-1.5 py-1.5 flex items-center justify-around">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeTab(item.id)}
              className={`relative flex flex-col items-center gap-0.5 rounded-xl px-2.5 py-1.5 text-[10px] font-medium transition cursor-pointer ${
                active
                  ? 'text-violet-600 dark:text-violet-300'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {active && (
                <motion.div
                  layoutId="mobileNavPill"
                  className="absolute inset-0 rounded-xl bg-violet-500/12"
                />
              )}
              <Icon className="relative z-10 h-4.5 w-4.5" />
              <span className="relative z-10">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
