import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Check,
  Plus,
  Pencil,
  Trash2,
  X,
  Volume2,
  VolumeX,
  CalendarPlus,
  Download,
} from 'lucide-react';
import { AppState, TimetableSlot } from '../types';
import {
  formatCountdownSeconds,
  formatDurationMinutes,
  formatTime12,
  generateId,
  getSlotSpanMinutes,
} from '../utils/dateUtils';
import { ActiveSlotInfo } from '../utils/scheduleEngine';
import {
  buildGoogleCalendarUrl,
  downloadScheduleIcs,
  getSlotDateTimes,
} from '../utils/calendarExport';
import { ICON_CHOICES, SlotIcon } from './iconMap';
import { TOPIC_COLOR_PRESETS } from '../data/defaults';

interface TimetableViewProps {
  state: AppState;
  todayKey: string;
  now: Date;
  activeSlotInfo: ActiveSlotInfo;
  onToggleRoutineDone: (dateKey: string, slotId: string) => void;
  onUpsertSlot: (slot: TimetableSlot) => void;
  onDeleteSlot: (slotId: string) => void;
  onToggleChime: () => void;
}

export function TimetableView({
  state,
  todayKey,
  now,
  activeSlotInfo,
  onToggleRoutineDone,
  onUpsertSlot,
  onDeleteSlot,
  onToggleChime,
}: TimetableViewProps) {
  const routineDoneIds = state.days[todayKey]?.routineDoneIds ?? [];
  const [editingSlot, setEditingSlot] = useState<TimetableSlot | null>(null);
  const [isNew, setIsNew] = useState(false);

  function openNew() {
    setIsNew(true);
    setEditingSlot({
      id: generateId('slot'),
      label: '',
      startTime: '15:45',
      endTime: '16:00',
      icon: 'clock',
      accent: '#06b6d4',
      note: '',
    });
  }

  function openEdit(slot: TimetableSlot) {
    setIsNew(false);
    setEditingSlot({ ...slot });
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!editingSlot || !editingSlot.label.trim()) return;
    onUpsertSlot({ ...editingSlot, label: editingSlot.label.trim() });
    setEditingSlot(null);
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Daily Timetable
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Live routine tracker • Lunch ends at 3:45 PM • Single 10 PM – 3 AM Study block
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleChime}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
              state.settings.chimeEnabled
                ? 'border-violet-500/40 bg-violet-500/15 text-violet-600 dark:text-violet-300'
                : 'border-slate-300/60 dark:border-white/12 bg-white/70 dark:bg-white/[0.05] text-slate-600 dark:text-slate-400'
            }`}
          >
            {state.settings.chimeEnabled ? (
              <Volume2 className="h-3.5 w-3.5" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" />
            )}
            Chime {state.settings.chimeEnabled ? 'On' : 'Off'}
          </button>
          <button
            type="button"
            onClick={() => downloadScheduleIcs(state, todayKey, 14, true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300/60 dark:border-white/12 bg-white/70 dark:bg-white/[0.05] px-3 py-2 text-xs font-semibold hover:bg-white dark:hover:bg-white/10 transition cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-cyan-500" />
            Export .ics
          </button>
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 px-3.5 py-2 text-xs font-semibold text-white shadow-md shadow-violet-600/25 transition cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Slot
          </button>
        </div>
      </div>

      {/* Live Status Banner */}
      <div className="glass-card rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-l-4 border-l-violet-500">
        <div className="flex items-center gap-3.5">
          <div
            className="flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow-lg live-pulse shrink-0"
            style={{
              backgroundColor: activeSlotInfo.currentSlot?.accent || '#6366f1',
            }}
          >
            <SlotIcon
              name={activeSlotInfo.currentSlot?.icon || 'clock'}
              className="h-6 w-6"
            />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-violet-500">
              {activeSlotInfo.currentSlot ? 'Happening Right Now' : 'Free Window'}
            </p>
            <h3 className="text-lg font-bold">
              {activeSlotInfo.currentSlot
                ? activeSlotInfo.currentSlot.label
                : 'Buffer time between slots'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {activeSlotInfo.currentSlot
                ? `${formatTime12(activeSlotInfo.currentSlot.startTime)} – ${formatTime12(
                    activeSlotInfo.currentSlot.endTime
                  )}`
                : `Current time: ${now.toLocaleTimeString('en-IN', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                    hour12: true,
                  })}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-5">
          {activeSlotInfo.currentSlot && (
            <div className="text-right">
              <p className="font-mono-num text-xl font-bold text-violet-600 dark:text-violet-300">
                {formatCountdownSeconds(activeSlotInfo.remainingSeconds)}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                remaining
              </p>
            </div>
          )}
          {activeSlotInfo.nextSlot && (
            <div className="text-right pl-5 border-l border-slate-200/70 dark:border-white/10">
              <p className="text-xs font-semibold">
                {activeSlotInfo.nextSlot.label}
              </p>
              <p className="font-mono-num text-xs text-cyan-600 dark:text-cyan-400">
                in {formatCountdownSeconds(activeSlotInfo.secondsUntilNext)}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Vertical Timeline */}
      <div className="space-y-3">
        {activeSlotInfo.sortedSlots.map((slot, idx) => {
          const isCurrent = activeSlotInfo.currentSlot?.id === slot.id;
          const isDone = routineDoneIds.includes(slot.id);
          const spanMins = getSlotSpanMinutes(slot.startTime, slot.endTime);
          const { start, end } = getSlotDateTimes(
            todayKey,
            slot,
            state.settings.dayResetHour
          );
          const gcalUrl = buildGoogleCalendarUrl({
            title: slot.label,
            start,
            end,
            details: slot.note,
          });

          return (
            <motion.div
              key={slot.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.03 }}
              className={`group glass-card rounded-2xl p-4 transition relative overflow-hidden ${
                isCurrent
                  ? 'ring-2 ring-violet-500/50 bg-violet-500/[0.06]'
                  : isDone
                  ? 'opacity-70'
                  : ''
              }`}
            >
              {isCurrent && (
                <div
                  className="absolute bottom-0 left-0 h-1 transition-all duration-500"
                  style={{
                    width: `${activeSlotInfo.progressPercent}%`,
                    backgroundColor: slot.accent,
                  }}
                />
              )}

              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                {/* Time Column */}
                <div className="sm:w-40 shrink-0">
                  <p className="font-mono-num text-sm font-bold">
                    {formatTime12(slot.startTime)}
                  </p>
                  <p className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                    to {formatTime12(slot.endTime)} • {formatDurationMinutes(spanMins)}
                  </p>
                </div>

                {/* Icon & Title */}
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm"
                    style={{ backgroundColor: slot.accent }}
                  >
                    <SlotIcon name={slot.icon} className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4
                        className={`text-sm font-bold ${
                          isDone ? 'line-through text-slate-400' : ''
                        }`}
                      >
                        {slot.label}
                      </h4>
                      {isCurrent && (
                        <span className="rounded-full bg-violet-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-violet-600 dark:text-violet-300">
                          Now
                        </span>
                      )}
                      {slot.isStudy && (
                        <span className="rounded-full bg-indigo-500/20 px-2 py-0.5 text-[10px] font-semibold text-indigo-600 dark:text-indigo-300">
                          Deep Focus
                        </span>
                      )}
                    </div>
                    {slot.note && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {slot.note}
                      </p>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-1.5 self-end sm:self-center">
                  <a
                    href={gcalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-xl p-2 text-slate-400 hover:text-cyan-500 hover:bg-cyan-500/10 transition"
                    title="Add to Google Calendar"
                  >
                    <CalendarPlus className="h-4 w-4" />
                  </a>
                  <button
                    type="button"
                    onClick={() => openEdit(slot)}
                    className="rounded-xl p-2 text-slate-400 hover:text-violet-400 hover:bg-violet-500/10 transition cursor-pointer"
                    title="Edit slot"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSlot(slot.id)}
                    className="rounded-xl p-2 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                    title="Delete slot"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleRoutineDone(todayKey, slot.id)}
                    className={`ml-1 flex h-8 w-8 items-center justify-center rounded-xl border transition cursor-pointer ${
                      isDone
                        ? 'border-emerald-500 bg-emerald-500 text-white'
                        : 'border-slate-300 dark:border-white/20 text-slate-400 hover:border-emerald-500 hover:text-emerald-500'
                    }`}
                    title={isDone ? 'Mark undone' : 'Mark done'}
                  >
                    <Check className="h-4 w-4 stroke-[2.5]" />
                  </button>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Edit / Add Slot Modal */}
      <AnimatePresence>
        {editingSlot && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
            onClick={() => setEditingSlot(null)}
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 10 }}
              onSubmit={handleSave}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-3xl glass-card bg-white/95 dark:bg-[#10131e] p-6 space-y-4 shadow-2xl border border-slate-200/80 dark:border-white/15"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold">
                  {isNew ? 'Add Timetable Slot' : 'Edit Slot'}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingSlot(null)}
                  className="rounded-lg p-1.5 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Label
                  </label>
                  <input
                    required
                    value={editingSlot.label}
                    onChange={(e) =>
                      setEditingSlot({ ...editingSlot, label: e.target.value })
                    }
                    placeholder="e.g. Sunbath, Workout, Study"
                    className="w-full rounded-xl border border-slate-300/60 dark:border-white/12 bg-slate-100/70 dark:bg-white/[0.05] px-3 py-2 text-sm outline-none focus:border-violet-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">
                      Start Time
                    </label>
                    <input
                      type="time"
                      required
                      value={editingSlot.startTime}
                      onChange={(e) =>
                        setEditingSlot({
                          ...editingSlot,
                          startTime: e.target.value,
                        })
                      }
                      className="w-full rounded-xl border border-slate-300/60 dark:border-white/12 bg-slate-100/70 dark:bg-white/[0.05] px-3 py-2 text-sm font-mono-num outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">
                      End Time
                    </label>
                    <input
                      type="time"
                      required
                      value={editingSlot.endTime}
                      onChange={(e) =>
                        setEditingSlot({
                          ...editingSlot,
                          endTime: e.target.value,
                        })
                      }
                      className="w-full rounded-xl border border-slate-300/60 dark:border-white/12 bg-slate-100/70 dark:bg-white/[0.05] px-3 py-2 text-sm font-mono-num outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Note (optional)
                  </label>
                  <input
                    value={editingSlot.note || ''}
                    onChange={(e) =>
                      setEditingSlot({ ...editingSlot, note: e.target.value })
                    }
                    placeholder="Short reminder..."
                    className="w-full rounded-xl border border-slate-300/60 dark:border-white/12 bg-slate-100/70 dark:bg-white/[0.05] px-3 py-2 text-sm outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1.5">
                    Icon
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {ICON_CHOICES.map((ic) => (
                      <button
                        key={ic}
                        type="button"
                        onClick={() =>
                          setEditingSlot({ ...editingSlot, icon: ic })
                        }
                        className={`flex h-8 w-8 items-center justify-center rounded-xl border transition cursor-pointer ${
                          editingSlot.icon === ic
                            ? 'border-violet-500 bg-violet-500/20 text-violet-500'
                            : 'border-slate-300/50 dark:border-white/10 text-slate-500 hover:text-white'
                        }`}
                      >
                        <SlotIcon name={ic} className="h-4 w-4" />
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1.5">
                    Color Accent
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {TOPIC_COLOR_PRESETS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() =>
                          setEditingSlot({ ...editingSlot, accent: c })
                        }
                        className={`h-6 w-6 rounded-full cursor-pointer transition ${
                          editingSlot.accent === c
                            ? 'ring-2 ring-white ring-offset-2 ring-offset-slate-900 scale-110'
                            : 'opacity-70 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingSlot(null)}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-200/50 dark:hover:bg-white/10 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-violet-600 hover:bg-violet-500 px-5 py-2 text-xs font-semibold text-white shadow-md shadow-violet-600/25 cursor-pointer"
                >
                  Save Slot
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
