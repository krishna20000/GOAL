import { useRef, useState } from 'react';
import {
  Download,
  Upload,
  RotateCcw,
  Sun,
  Moon,
  Check,
  Plus,
  Trash2,
} from 'lucide-react';
import { AppSettings, AppState, Topic, TopicCategory } from '../types';
import { TOPIC_COLOR_PRESETS } from '../data/defaults';
import { CloudSyncCard, SyncController } from './CloudSyncCard';

interface SettingsViewProps {
  state: AppState;
  sync: SyncController;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onAddTopic: (topic: Omit<Topic, 'id'>) => void;
  onDeleteTopic: (id: string) => void;
  onExportJson: () => void;
  onImportJson: (jsonText: string) => boolean;
  onResetAll: () => void;
}

export function SettingsView({
  state,
  sync,
  onUpdateSettings,
  onAddTopic,
  onDeleteTopic,
  onExportJson,
  onImportJson,
  onResetAll,
}: SettingsViewProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [newTopicName, setNewTopicName] = useState('');
  const [newTopicCat, setNewTopicCat] = useState<TopicCategory>('projects');
  const [newTopicColor, setNewTopicColor] = useState(TOPIC_COLOR_PRESETS[6]);

  function toggleRotationTopic(rot: 'rotationA' | 'rotationB', topicId: string) {
    const current = state.settings[rot];
    const next = current.includes(topicId)
      ? current.filter((id) => id !== topicId)
      : [...current, topicId];
    onUpdateSettings({ [rot]: next });
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = onImportJson(String(reader.result || ''));
      setStatusMsg(ok ? 'Backup imported successfully!' : 'Invalid backup file.');
      setTimeout(() => setStatusMsg(null), 3500);
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
          Settings & Sync
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Customize rotation rules, day reset hour, topics, theme, and backups
        </p>
      </div>

      {/* General & Rotation Settings */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="glass-card rounded-3xl p-5 space-y-4">
          <h3 className="text-base font-bold">Schedule Rules</h3>

          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Theme</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Dark mode is gentle for 10 PM – 3 AM study
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  theme: state.settings.theme === 'dark' ? 'light' : 'dark',
                })
              }
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300/60 dark:border-white/12 px-3 py-2 text-xs font-semibold cursor-pointer hover:bg-slate-200/50 dark:hover:bg-white/10"
            >
              {state.settings.theme === 'dark' ? (
                <>
                  <Moon className="h-3.5 w-3.5 text-violet-400" /> Dark
                </>
              ) : (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-500" /> Light
                </>
              )}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200/60 dark:border-white/[0.06]">
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">
                Plan Start Date
              </label>
              <input
                type="date"
                value={state.settings.startDate}
                onChange={(e) =>
                  onUpdateSettings({ startDate: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300/60 dark:border-white/12 bg-white/60 dark:bg-white/[0.05] px-3 py-2 text-xs font-mono-num outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">
                Logical Day Reset Hour
              </label>
              <select
                value={state.settings.dayResetHour}
                onChange={(e) =>
                  onUpdateSettings({ dayResetHour: Number(e.target.value) })
                }
                className="w-full rounded-xl border border-slate-300/60 dark:border-white/12 bg-white/60 dark:bg-white/[0.05] px-3 py-2 text-xs font-mono-num outline-none"
              >
                {[0, 3, 4, 5, 6].map((h) => (
                  <option key={h} value={h} className="bg-slate-900 text-white">
                    {h === 0 ? '12:00 AM (Midnight)' : `${h}:00 AM`}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="flex items-center justify-between pt-2 border-t border-slate-200/60 dark:border-white/[0.06] cursor-pointer">
            <div>
              <p className="text-sm font-medium">Start Day 1 with Power BI Only</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Then automatically alternate Rotation B &amp; Rotation A
              </p>
            </div>
            <input
              type="checkbox"
              checked={state.settings.firstDayBiOnly}
              onChange={(e) =>
                onUpdateSettings({ firstDayBiOnly: e.target.checked })
              }
              className="h-4.5 w-4.5 accent-violet-600 cursor-pointer"
            />
          </label>
        </div>

        {/* Rotation Presets Editor */}
        <div className="glass-card rounded-3xl p-5 space-y-4">
          <h3 className="text-base font-bold">Alternating Rotation Presets</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Select which topics auto-assign on alternating days (vacations shift them forward)
          </p>

          {(['rotationA', 'rotationB'] as const).map((rot) => (
            <div key={rot} className="space-y-2">
              <p className="text-xs font-semibold text-violet-600 dark:text-violet-300">
                {rot === 'rotationA'
                  ? 'Rotation A (e.g. Power BI + JS)'
                  : 'Rotation B (e.g. JS + React + SQL)'}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {state.topics.map((t) => {
                  const active = state.settings[rot].includes(t.id);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => toggleRotationTopic(rot, t.id)}
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                        active
                          ? 'border-transparent'
                          : 'border-slate-300/60 dark:border-white/10 text-slate-500'
                      }`}
                      style={
                        active
                          ? {
                              backgroundColor: `${t.color}25`,
                              color: t.color,
                              borderColor: `${t.color}60`,
                            }
                          : undefined
                      }
                    >
                      {active && <Check className="h-3 w-3" />}
                      {t.name}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Topic Manager */}
      <div className="glass-card rounded-3xl p-5 space-y-4">
        <h3 className="text-base font-bold">Manage Topics & Projects</h3>
        <div className="flex flex-wrap gap-2">
          {state.topics.map((t) => (
            <div
              key={t.id}
              className="flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold"
              style={{
                borderColor: `${t.color}50`,
                backgroundColor: `${t.color}15`,
                color: t.color,
              }}
            >
              <span>{t.name}</span>
              <span className="text-[10px] opacity-70 uppercase">{t.category}</span>
              <button
                type="button"
                onClick={() => onDeleteTopic(t.id)}
                className="opacity-70 hover:opacity-100 hover:text-rose-400 cursor-pointer"
                title="Delete topic"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newTopicName.trim()) return;
            onAddTopic({
              name: newTopicName.trim(),
              category: newTopicCat,
              color: newTopicColor,
              shortCode: newTopicName
                .trim()
                .replace(/[^a-zA-Z0-9]/g, '')
                .slice(0, 3)
                .toUpperCase(),
            });
            setNewTopicName('');
          }}
          className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-200/60 dark:border-white/[0.06]"
        >
          <input
            value={newTopicName}
            onChange={(e) => setNewTopicName(e.target.value)}
            placeholder="Add new topic (e.g. Portfolio, Excel, Interview Prep)"
            className="flex-1 rounded-xl border border-slate-300/60 dark:border-white/10 bg-white/60 dark:bg-white/[0.04] px-3 py-2 text-xs outline-none"
          />
          <select
            value={newTopicCat}
            onChange={(e) => setNewTopicCat(e.target.value as TopicCategory)}
            className="rounded-xl border border-slate-300/60 dark:border-white/10 bg-white/60 dark:bg-white/[0.05] px-2.5 py-2 text-xs outline-none"
          >
            <option value="data" className="bg-slate-900 text-white">Data Analysis</option>
            <option value="frontend" className="bg-slate-900 text-white">Frontend</option>
            <option value="projects" className="bg-slate-900 text-white">Projects</option>
            <option value="custom" className="bg-slate-900 text-white">Custom</option>
          </select>
          <div className="flex items-center gap-1 px-1">
            {TOPIC_COLOR_PRESETS.slice(0, 6).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setNewTopicColor(c)}
                className={`h-5 w-5 rounded-full cursor-pointer ${
                  newTopicColor === c ? 'ring-2 ring-white scale-110' : 'opacity-70'
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-violet-600 hover:bg-violet-500 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Add
          </button>
        </form>
      </div>

      {/* Cloud Sync (Supabase Real-Time) */}
      <CloudSyncCard sync={sync} />

      {/* Backup & Reset */}
      <div className="glass-card rounded-3xl p-5 space-y-4">
        <h3 className="text-base font-bold">Optional JSON Backup &amp; Reset</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Your data always auto-saves locally in this browser as an offline safety net. You can still export/import JSON anytime.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onExportJson}
            className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Export JSON Backup
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300/60 dark:border-white/12 px-3.5 py-2 text-xs font-semibold hover:bg-slate-200/50 dark:hover:bg-white/10 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" /> Import Backup
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => {
              if (
                window.confirm(
                  'Reset all study data, streaks, and settings back to defaults?'
                )
              ) {
                onResetAll();
                setStatusMsg('Reset to defaults.');
                setTimeout(() => setStatusMsg(null), 3000);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 px-3.5 py-2 text-xs font-semibold text-rose-500 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset All
          </button>
        </div>
        {statusMsg && (
          <p className="text-xs font-semibold text-emerald-500">{statusMsg}</p>
        )}
      </div>
    </div>
  );
}
