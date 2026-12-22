import { useEffect, useMemo, useRef, useState } from 'react';
import { MotionConfig, AnimatePresence, motion } from 'framer-motion';
import { Flame, Moon, Sun, Cloud, CloudOff } from 'lucide-react';
import { ActiveTab } from './types';
import { useAppStore } from './hooks/useAppStore';
import { getLogicalDateKey } from './utils/dateUtils';
import {
  calculateStreaks,
  getActiveTimetableState,
  getDueRevisionQueue,
} from './utils/scheduleEngine';
import { Sidebar } from './components/Sidebar';
import { DashboardView } from './components/DashboardView';
import { TimetableView } from './components/TimetableView';
import { CalendarView } from './components/CalendarView';
import { RevisionView } from './components/RevisionView';
import { NotesView } from './components/NotesView';
import { AnalyticsView } from './components/AnalyticsView';
import { SettingsView } from './components/SettingsView';

function playSoftChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(528, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.55);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.6);
  } catch {
    // ignore autoplay restriction
  }
}

export function App() {
  const store = useAppStore();
  const { state } = store;
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarPinned, setSidebarPinned] = useState(false);
  const [now, setNow] = useState(() => new Date());

  // Tick every second for live countdown & "Now Happening" indicator
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const todayKey = useMemo(
    () => getLogicalDateKey(now, state.settings.dayResetHour),
    [now, state.settings.dayResetHour]
  );

  const activeSlotInfo = useMemo(
    () =>
      getActiveTimetableState(
        now,
        state.timetable,
        state.settings.dayResetHour
      ),
    [now, state.timetable, state.settings.dayResetHour]
  );

  const streaks = useMemo(
    () => calculateStreaks(state, todayKey),
    [state, todayKey]
  );

  const dueRevisionsCount = useMemo(
    () => getDueRevisionQueue(state, todayKey).filter((q) => !q.done).length,
    [state, todayKey]
  );

  // Soft chime when timetable transitions into a new slot
  const lastSlotIdRef = useRef<string | null>(
    activeSlotInfo.currentSlot?.id ?? null
  );
  useEffect(() => {
    const curId = activeSlotInfo.currentSlot?.id ?? null;
    if (
      state.settings.chimeEnabled &&
      curId &&
      lastSlotIdRef.current !== curId
    ) {
      playSoftChime();
    }
    lastSlotIdRef.current = curId;
  }, [activeSlotInfo.currentSlot?.id, state.settings.chimeEnabled]);

  const toggleTheme = () =>
    store.updateSettings({
      theme: state.settings.theme === 'dark' ? 'light' : 'dark',
    });

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen relative">
        <div className="ambient-bg" />

        <Sidebar
          activeTab={activeTab}
          onChangeTab={setActiveTab}
          streak={streaks.currentStreak}
          theme={state.settings.theme}
          onToggleTheme={toggleTheme}
          dueRevisions={dueRevisionsCount}
          syncStatus={store.sync.status}
          isOpen={sidebarOpen}
          isPinned={sidebarPinned}
          onSetOpen={setSidebarOpen}
          onTogglePin={() =>
            setSidebarPinned((p) => {
              const next = !p;
              if (next) setSidebarOpen(true);
              return next;
            })
          }
        />

        {/* Mobile Top Bar */}
        <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between border-b border-slate-200/70 dark:border-white/[0.07] bg-white/80 dark:bg-[#0b0d15]/85 backdrop-blur-xl px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-cyan-500 text-white font-mono-num text-sm font-extrabold">
              G
            </div>
            <span className="font-bold tracking-tight text-sm">GOAL</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`rounded-xl p-2 ${
                store.sync.status === 'synced'
                  ? 'bg-emerald-500/15 text-emerald-500'
                  : store.sync.status === 'error'
                  ? 'bg-rose-500/15 text-rose-500'
                  : 'bg-slate-200/50 dark:bg-white/[0.06] text-slate-500 dark:text-slate-400'
              }`}
              title={`Sync: ${store.sync.status}`}
              aria-label="Cloud sync settings"
            >
              {store.sync.status === 'local' ||
              store.sync.status === 'offline' ? (
                <CloudOff className="h-4 w-4" />
              ) : (
                <Cloud className="h-4 w-4" />
              )}
            </button>
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/25 px-2.5 py-1 text-xs font-bold text-amber-600 dark:text-amber-300 font-mono-num">
              <Flame className="h-3.5 w-3.5" />
              {streaks.currentStreak}
            </span>
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-xl p-2 bg-slate-200/50 dark:bg-white/[0.06]"
              aria-label="Toggle theme"
            >
              {state.settings.theme === 'dark' ? (
                <Moon className="h-4 w-4 text-violet-400" />
              ) : (
                <Sun className="h-4 w-4 text-amber-500" />
              )}
            </button>
          </div>
        </header>

        {/* Main View Area */}
        <main
          className={`relative z-10 pb-24 lg:pb-10 transition-[padding] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            sidebarPinned ? 'lg:pl-64' : 'lg:pl-14'
          }`}
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              >
                {activeTab === 'dashboard' && (
                  <DashboardView
                    state={state}
                    todayKey={todayKey}
                    now={now}
                    activeSlotInfo={activeSlotInfo}
                    streaks={streaks}
                    onToggleDayTopic={store.toggleDayTopic}
                    onResetDayTopics={store.resetDayTopicsToPlan}
                    onAddTopic={store.addTopic}
                    onUpdateTopic={store.updateTopic}
                    onDeleteTopic={store.deleteTopic}
                    onAddTask={store.addTask}
                    onToggleTask={store.toggleTask}
                    onDeleteTask={store.deleteTask}
                    onToggleRevisionDone={store.toggleRevisionDone}
                    onToggleIncludeRevision={store.toggleIncludeRevision}
                    onUpdateLearningNote={store.updateLearningNote}
                    onToggleDayComplete={store.toggleDayMarkedComplete}
                    onToggleOffDay={store.toggleSingleOffDay}
                    onNavigate={setActiveTab}
                  />
                )}

                {activeTab === 'timetable' && (
                  <TimetableView
                    state={state}
                    todayKey={todayKey}
                    now={now}
                    activeSlotInfo={activeSlotInfo}
                    onToggleRoutineDone={store.toggleRoutineDone}
                    onUpsertSlot={store.upsertTimetableSlot}
                    onDeleteSlot={store.deleteTimetableSlot}
                    onToggleChime={() =>
                      store.updateSettings({
                        chimeEnabled: !state.settings.chimeEnabled,
                      })
                    }
                  />
                )}

                {activeTab === 'calendar' && (
                  <CalendarView
                    state={state}
                    todayKey={todayKey}
                    onToggleDayTopic={store.toggleDayTopic}
                    onResetDayTopics={store.resetDayTopicsToPlan}
                    onAddTopic={store.addTopic}
                    onUpdateTopic={store.updateTopic}
                    onDeleteTopic={store.deleteTopic}
                    onAddVacation={store.addVacation}
                    onDeleteVacation={store.deleteVacation}
                    onToggleOffDay={store.toggleSingleOffDay}
                    onAddTask={store.addTask}
                    onToggleTask={store.toggleTask}
                  />
                )}

                {activeTab === 'notes' && (
                  <NotesView
                    todayKey={todayKey}
                    syncConfig={store.sync.config}
                    onSendToRevision={store.addRevisionItem}
                  />
                )}

                {activeTab === 'revision' && (
                  <RevisionView
                    state={state}
                    todayKey={todayKey}
                    onAddRevisionItem={store.addRevisionItem}
                    onTogglePromptDone={store.toggleRevisionPromptDone}
                    onDeleteRevisionItem={store.deleteRevisionItem}
                  />
                )}

                {activeTab === 'analytics' && (
                  <AnalyticsView
                    state={state}
                    todayKey={todayKey}
                    streaks={streaks}
                  />
                )}

                {activeTab === 'settings' && (
                  <SettingsView
                    state={state}
                    sync={store.sync}
                    onUpdateSettings={store.updateSettings}
                    onAddTopic={store.addTopic}
                    onDeleteTopic={store.deleteTopic}
                    onExportJson={store.exportJson}
                    onImportJson={store.importJson}
                    onResetAll={store.resetAllData}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </div>
    </MotionConfig>
  );
}

export default App;
