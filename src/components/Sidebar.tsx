import { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboard,
  Clock,
  CalendarDays,
  BookOpen,
  RotateCw,
  BarChart3,
  Settings,
  Flame,
  Sun,
  Moon,
  Cloud,
  CloudOff,
  PanelLeftOpen,
  PanelLeftClose,
  Pin,
  PinOff,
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
  isOpen: boolean;
  isPinned: boolean;
  onSetOpen: (open: boolean) => void;
  onTogglePin: () => void;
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
  { id: 'notes', label: 'Notion Notes', shortLabel: 'Notion', icon: BookOpen },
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
  isOpen,
  isPinned,
  onSetOpen,
  onTogglePin,
}: SidebarProps) {
  // Escape closes unpinned drawer on desktop
  useEffect(() => {
    if (!isOpen || isPinned) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onSetOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, isPinned, onSetOpen]);

  const handleNavClick = (tab: ActiveTab) => {
    onChangeTab(tab);
    if (!isPinned) {
      onSetOpen(false);
    }
  };

  return (
    <>
      {/* Subtle left-edge hover trigger strip on desktop when collapsed */}
      {!isOpen && !isPinned && (
        <div
          aria-hidden="true"
          onMouseEnter={() => onSetOpen(true)}
          className="hidden lg:block fixed left-0 top-0 bottom-0 z-30 w-2.5 cursor-e-resize"
        />
      )}

      {/* Floating reopen button on desktop when collapsed */}
      <AnimatePresence>
        {!isOpen && !isPinned && (
          <motion.button
            type="button"
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -12 }}
            transition={{ duration: 0.18 }}
            onClick={() => onSetOpen(true)}
            title="Open Sidebar (or hover left edge)"
            aria-label="Open sidebar"
            className="hidden lg:flex fixed left-4 top-4 z-40 h-10 w-10 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-[#111524]/90 backdrop-blur-xl text-slate-700 dark:text-slate-200 shadow-lg hover:border-violet-500/50 hover:text-violet-600 dark:hover:text-violet-300 transition cursor-pointer"
          >
            <PanelLeftOpen className="h-4.5 w-4.5" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Backdrop overlay when unpinned drawer is open on desktop */}
      <AnimatePresence>
        {isOpen && !isPinned && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => onSetOpen(false)}
            className="hidden lg:block fixed inset-0 z-35 bg-black/35 backdrop-blur-[2px]"
          />
        )}
      </AnimatePresence>

      {/* Desktop Sidebar (slide-in drawer or pinned) */}
      <aside
        onMouseLeave={() => {
          if (isOpen && !isPinned) onSetOpen(false);
        }}
        className={`hidden lg:flex fixed left-0 top-0 bottom-0 z-40 w-64 flex-col border-r border-slate-200/70 dark:border-white/[0.08] bg-white/90 dark:bg-[#0b0d15]/95 backdrop-blur-2xl px-4 py-6 shadow-2xl transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isOpen || isPinned ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand + Pin / Collapse controls */}
        <div className="flex items-center justify-between gap-2 px-1 mb-8">
          <div className="flex items-center gap-3">
            <div className="relative flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 via-indigo-500 to-cyan-500 text-white shadow-lg shadow-violet-500/25 shrink-0">
              <span className="font-mono-num text-base font-extrabold">G</span>
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight leading-none">
                GOAL
              </h1>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-1">
                Study &amp; Routine OS
              </p>
            </div>
          </div>

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={onTogglePin}
              title={isPinned ? 'Unpin (auto-collapse on tab click)' : 'Pin sidebar open'}
              aria-label={isPinned ? 'Unpin sidebar' : 'Pin sidebar'}
              className={`rounded-lg p-1.5 transition cursor-pointer ${
                isPinned
                  ? 'text-violet-500 bg-violet-500/15'
                  : 'text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/10'
              }`}
            >
              {isPinned ? (
                <Pin className="h-3.5 w-3.5 fill-current" />
              ) : (
                <PinOff className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                if (isPinned) onTogglePin();
                onSetOpen(false);
              }}
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
              className="rounded-lg p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/10 transition cursor-pointer"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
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
                onClick={() => handleNavClick(item.id)}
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
            onClick={() => handleNavClick('settings')}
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
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200/80 dark:border-white/10 bg-white/92 dark:bg-[#0b0d15]/95 backdrop-blur-xl px-1 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] flex items-center justify-between gap-0.5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeTab(item.id)}
              className={`relative flex-1 min-w-0 flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-medium transition cursor-pointer ${
                active
                  ? 'text-violet-600 dark:text-violet-300 font-semibold'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {active && (
                <motion.div
                  layoutId="mobileNavPill"
                  className="absolute inset-x-0.5 inset-y-0 rounded-xl bg-violet-500/12"
                />
              )}
              <Icon className="relative z-10 h-4 w-4 shrink-0" />
              <span className="relative z-10 truncate max-w-full px-0.5 leading-tight">
                {item.shortLabel}
              </span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
