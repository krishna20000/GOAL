import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SupabaseClient } from '@supabase/supabase-js';
import {
  AppSettings,
  AppState,
  DayRecord,
  GoalTask,
  StudyNote,
  TimetableSlot,
  Topic,
  VacationRange,
} from '../types';
import { createInitialState } from '../data/defaults';
import { generateId } from '../utils/dateUtils';
import { getPlannedDayInfo } from '../utils/scheduleEngine';
import {
  RemoteStateRow,
  SYNC_TABLE,
  SupabaseSyncConfig,
  SyncStatus,
  clearSyncConfig,
  createSyncClient,
  getDeviceId,
  getLocalUpdatedAt,
  isSyncConfigValid,
  loadSyncConfig,
  pullRemoteState,
  pushRemoteState,
  saveSyncConfig,
  setLocalUpdatedAt,
} from '../utils/supabaseSync';

const STORAGE_KEY = 'goal_study_os_v1';

function isValidAppState(obj: unknown): obj is AppState {
  if (!obj || typeof obj !== 'object') return false;
  const s = obj as Partial<AppState>;
  return Boolean(s.topics && s.timetable && s.settings);
}

function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as unknown;
    if (!isValidAppState(parsed)) return createInitialState();
    return parsed;
  } catch {
    return createInitialState();
  }
}

export function useAppStore() {
  const [state, setState] = useState<AppState>(() => loadState());
  const [syncConfig, setSyncConfig] = useState<SupabaseSyncConfig>(() =>
    loadSyncConfig()
  );
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() =>
    isSyncConfigValid(loadSyncConfig()) ? 'connecting' : 'local'
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const clientRef = useRef<SupabaseClient | null>(null);
  const stateRef = useRef<AppState>(state);
  const hasMountedRef = useRef(false);
  const initialPullDoneRef = useRef(false);
  const skipNextPushRef = useRef(false);
  const pushTimerRef = useRef<number | null>(null);

  const isConfigured = useMemo(
    () => isSyncConfigValid(syncConfig),
    [syncConfig]
  );

  // Keep latest state in ref for async callbacks
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // Persist to localStorage immediately
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      if (hasMountedRef.current && !skipNextPushRef.current) {
        setLocalUpdatedAt(new Date().toISOString());
      }
    } catch {
      // ignore storage quota errors
    }
  }, [state]);

  const applyRemoteRow = useCallback((row: RemoteStateRow) => {
    if (!isValidAppState(row.state)) return;
    skipNextPushRef.current = true;
    setLocalUpdatedAt(row.updated_at);
    setLastSyncedAt(row.updated_at);
    setState(row.state);
  }, []);

  const performPull = useCallback(
    async (client: SupabaseClient, syncKey: string, seedIfMissing = true) => {
      if (!navigator.onLine) {
        setSyncStatus('offline');
        return;
      }
      setSyncStatus('syncing');
      const { row, error } = await pullRemoteState(client, syncKey);
      if (error) {
        setSyncError(error);
        setSyncStatus('error');
        return;
      }
      setSyncError(null);

      if (!row) {
        if (seedIfMissing) {
          const stamp = new Date().toISOString();
          const { error: pushErr } = await pushRemoteState(
            client,
            syncKey,
            stateRef.current,
            stamp
          );
          if (pushErr) {
            setSyncError(pushErr);
            setSyncStatus('error');
            return;
          }
          setLocalUpdatedAt(stamp);
          setLastSyncedAt(stamp);
        }
        setSyncStatus('synced');
        return;
      }

      const localStamp = getLocalUpdatedAt();
      const remoteNewer =
        !localStamp || new Date(row.updated_at) > new Date(localStamp);

      if (remoteNewer) {
        applyRemoteRow(row);
      } else {
        setLastSyncedAt(row.updated_at);
      }
      setSyncStatus('synced');
    },
    [applyRemoteRow]
  );

  // Connect / subscribe to Supabase Realtime whenever config changes
  useEffect(() => {
    if (!isConfigured) {
      clientRef.current = null;
      initialPullDoneRef.current = false;
      setSyncStatus('local');
      setSyncError(null);
      return;
    }

    const client = createSyncClient(syncConfig);
    clientRef.current = client;
    initialPullDoneRef.current = false;
    setSyncStatus('connecting');
    setSyncError(null);

    let cancelled = false;
    const myDeviceId = getDeviceId();

    performPull(client, syncConfig.syncKey, true).finally(() => {
      if (!cancelled) {
        initialPullDoneRef.current = true;
      }
    });

    const channel = client
      .channel(`goal-sync-${syncConfig.syncKey}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: SYNC_TABLE,
          filter: `sync_key=eq.${syncConfig.syncKey}`,
        },
        (payload) => {
          const newRow = payload.new as RemoteStateRow | undefined;
          if (!newRow || !newRow.state) return;
          if (newRow.device_id === myDeviceId) return; // ignore own echo
          applyRemoteRow(newRow);
          setSyncStatus('synced');
        }
      )
      .subscribe();

    const handleOnline = () => {
      performPull(client, syncConfig.syncKey, false);
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        performPull(client, syncConfig.syncKey, false);
      }
    };
    const handleOffline = () => setSyncStatus('offline');

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibility);
      client.removeChannel(channel);
    };
  }, [isConfigured, syncConfig, performPull, applyRemoteRow]);

  // Debounced auto-push on every local state mutation
  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }

    if (skipNextPushRef.current) {
      skipNextPushRef.current = false;
      return;
    }

    if (!isConfigured || !clientRef.current || !initialPullDoneRef.current) {
      return;
    }

    if (!navigator.onLine) {
      setSyncStatus('offline');
      return;
    }

    if (pushTimerRef.current) {
      window.clearTimeout(pushTimerRef.current);
    }

    setSyncStatus('syncing');
    const currentClient = clientRef.current;
    const currentKey = syncConfig.syncKey;

    pushTimerRef.current = window.setTimeout(async () => {
      const stamp = new Date().toISOString();
      const { error } = await pushRemoteState(
        currentClient,
        currentKey,
        stateRef.current,
        stamp
      );
      if (error) {
        setSyncError(error);
        setSyncStatus('error');
      } else {
        setSyncError(null);
        setLocalUpdatedAt(stamp);
        setLastSyncedAt(stamp);
        setSyncStatus('synced');
      }
    }, 650);

    return () => {
      if (pushTimerRef.current) {
        window.clearTimeout(pushTimerRef.current);
      }
    };
  }, [state, isConfigured, syncConfig.syncKey]);

  const saveAndConnectSync = useCallback((cfg: SupabaseSyncConfig) => {
    const cleaned: SupabaseSyncConfig = {
      url: cfg.url.trim().replace(/\/+$/, ''),
      anonKey: cfg.anonKey.trim(),
      syncKey: cfg.syncKey.trim(),
    };
    saveSyncConfig(cleaned);
    setSyncConfig(cleaned);
  }, []);

  const disconnectSync = useCallback(() => {
    clearSyncConfig();
    setSyncConfig({ url: '', anonKey: '', syncKey: '' });
    setLastSyncedAt(null);
    setSyncError(null);
    setSyncStatus('local');
  }, []);

  const forcePushToCloud = useCallback(async (): Promise<{
    ok: boolean;
    error?: string;
  }> => {
    if (!clientRef.current || !isConfigured) {
      return { ok: false, error: 'Cloud sync is not connected.' };
    }
    setSyncStatus('syncing');
    const stamp = new Date().toISOString();
    const { error } = await pushRemoteState(
      clientRef.current,
      syncConfig.syncKey,
      stateRef.current,
      stamp
    );
    if (error) {
      setSyncError(error);
      setSyncStatus('error');
      return { ok: false, error };
    }
    setSyncError(null);
    setLocalUpdatedAt(stamp);
    setLastSyncedAt(stamp);
    setSyncStatus('synced');
    return { ok: true };
  }, [isConfigured, syncConfig.syncKey]);

  const forcePullFromCloud = useCallback(async (): Promise<{
    ok: boolean;
    error?: string;
  }> => {
    if (!clientRef.current || !isConfigured) {
      return { ok: false, error: 'Cloud sync is not connected.' };
    }
    setSyncStatus('syncing');
    const { row, error } = await pullRemoteState(
      clientRef.current,
      syncConfig.syncKey
    );
    if (error) {
      setSyncError(error);
      setSyncStatus('error');
      return { ok: false, error };
    }
    if (!row) {
      setSyncStatus('synced');
      return { ok: false, error: 'No cloud backup found for this Sync Code yet.' };
    }
    applyRemoteRow(row);
    setSyncError(null);
    setSyncStatus('synced');
    return { ok: true };
  }, [isConfigured, syncConfig.syncKey, applyRemoteRow]);

  // Sync theme class to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (state.settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.settings.theme]);

  const ensureDayRecord = useCallback(
    (prev: AppState, dateKey: string): DayRecord => {
      if (prev.days[dateKey]) return prev.days[dateKey];
      const info = getPlannedDayInfo(dateKey, prev);
      return {
        dateKey,
        selectedTopicIds: [...info.plannedTopicIds],
        tasks: [],
        includeRevision: true,
        revisionDone: false,
        learningNote: '',
        routineDoneIds: [],
        updatedAt: new Date().toISOString(),
      };
    },
    []
  );

  const toggleDayTopic = useCallback(
    (dateKey: string, topicId: string) => {
      setState((prev) => {
        const rec = ensureDayRecord(prev, dateKey);
        const currentIds = Array.isArray(rec.selectedTopicIds)
          ? rec.selectedTopicIds
          : getPlannedDayInfo(dateKey, prev).plannedTopicIds;
        const exists = currentIds.includes(topicId);
        const nextTopics = exists
          ? currentIds.filter((id) => id !== topicId)
          : [...currentIds, topicId];
        return {
          ...prev,
          days: {
            ...prev.days,
            [dateKey]: {
              ...rec,
              selectedTopicIds: nextTopics,
              updatedAt: new Date().toISOString(),
            },
          },
        };
      });
    },
    [ensureDayRecord]
  );

  const setDayTopics = useCallback(
    (dateKey: string, topicIds: string[]) => {
      setState((prev) => {
        const rec = ensureDayRecord(prev, dateKey);
        return {
          ...prev,
          days: {
            ...prev.days,
            [dateKey]: {
              ...rec,
              selectedTopicIds: topicIds,
              updatedAt: new Date().toISOString(),
            },
          },
        };
      });
    },
    [ensureDayRecord]
  );

  const resetDayTopicsToPlan = useCallback((dateKey: string) => {
    setState((prev) => {
      const existing = prev.days[dateKey];
      if (!existing) return prev;
      const copy = { ...prev.days };
      const { selectedTopicIds: _removed, ...rest } = existing as DayRecord & {
        selectedTopicIds?: string[];
      };
      copy[dateKey] = rest as DayRecord;
      return { ...prev, days: copy };
    });
  }, []);

  const addTask = useCallback(
    (
      dateKey: string,
      title: string,
      topicId: string | 'revision',
      minutes?: number
    ) => {
      const trimmed = title.trim();
      if (!trimmed) return;
      const newTask: GoalTask = {
        id: generateId('task'),
        topicId,
        title: trimmed,
        done: false,
        minutes,
      };
      setState((prev) => {
        const rec = ensureDayRecord(prev, dateKey);
        return {
          ...prev,
          days: {
            ...prev.days,
            [dateKey]: {
              ...rec,
              tasks: [...rec.tasks, newTask],
              markedComplete: false,
              updatedAt: new Date().toISOString(),
            },
          },
        };
      });
    },
    [ensureDayRecord]
  );

  const toggleTask = useCallback(
    (dateKey: string, taskId: string) => {
      setState((prev) => {
        const rec = ensureDayRecord(prev, dateKey);
        return {
          ...prev,
          days: {
            ...prev.days,
            [dateKey]: {
              ...rec,
              tasks: rec.tasks.map((t) =>
                t.id === taskId ? { ...t, done: !t.done } : t
              ),
              markedComplete: false,
              updatedAt: new Date().toISOString(),
            },
          },
        };
      });
    },
    [ensureDayRecord]
  );

  const deleteTask = useCallback(
    (dateKey: string, taskId: string) => {
      setState((prev) => {
        const rec = ensureDayRecord(prev, dateKey);
        return {
          ...prev,
          days: {
            ...prev.days,
            [dateKey]: {
              ...rec,
              tasks: rec.tasks.filter((t) => t.id !== taskId),
              updatedAt: new Date().toISOString(),
            },
          },
        };
      });
    },
    [ensureDayRecord]
  );

  const toggleRevisionDone = useCallback(
    (dateKey: string) => {
      setState((prev) => {
        const rec = ensureDayRecord(prev, dateKey);
        return {
          ...prev,
          days: {
            ...prev.days,
            [dateKey]: {
              ...rec,
              revisionDone: !rec.revisionDone,
              markedComplete: false,
              updatedAt: new Date().toISOString(),
            },
          },
        };
      });
    },
    [ensureDayRecord]
  );

  const toggleIncludeRevision = useCallback(
    (dateKey: string) => {
      setState((prev) => {
        const rec = ensureDayRecord(prev, dateKey);
        return {
          ...prev,
          days: {
            ...prev.days,
            [dateKey]: {
              ...rec,
              includeRevision: !rec.includeRevision,
              updatedAt: new Date().toISOString(),
            },
          },
        };
      });
    },
    [ensureDayRecord]
  );

  const updateLearningNote = useCallback(
    (dateKey: string, note: string) => {
      setState((prev) => {
        const rec = ensureDayRecord(prev, dateKey);
        return {
          ...prev,
          days: {
            ...prev.days,
            [dateKey]: {
              ...rec,
              learningNote: note,
              updatedAt: new Date().toISOString(),
            },
          },
        };
      });
    },
    [ensureDayRecord]
  );

  const toggleDayMarkedComplete = useCallback(
    (dateKey: string) => {
      setState((prev) => {
        const rec = ensureDayRecord(prev, dateKey);
        const nextVal = !rec.markedComplete;
        return {
          ...prev,
          days: {
            ...prev.days,
            [dateKey]: {
              ...rec,
              markedComplete: nextVal,
              tasks: nextVal
                ? rec.tasks.map((t) => ({ ...t, done: true }))
                : rec.tasks,
              revisionDone: nextVal ? true : rec.revisionDone,
              updatedAt: new Date().toISOString(),
            },
          },
        };
      });
    },
    [ensureDayRecord]
  );

  const toggleRoutineDone = useCallback(
    (dateKey: string, slotId: string) => {
      setState((prev) => {
        const rec = ensureDayRecord(prev, dateKey);
        const exists = rec.routineDoneIds.includes(slotId);
        return {
          ...prev,
          days: {
            ...prev.days,
            [dateKey]: {
              ...rec,
              routineDoneIds: exists
                ? rec.routineDoneIds.filter((id) => id !== slotId)
                : [...rec.routineDoneIds, slotId],
              updatedAt: new Date().toISOString(),
            },
          },
        };
      });
    },
    [ensureDayRecord]
  );

  // Topics CRUD
  const addTopic = useCallback(
    (topic: Omit<Topic, 'id'>) => {
      const id =
        topic.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || generateId('topic');
      setState((prev) => {
        const uniqueId = prev.topics.some((t) => t.id === id)
          ? generateId(id)
          : id;
        return {
          ...prev,
          topics: [...prev.topics, { ...topic, id: uniqueId }],
        };
      });
    },
    []
  );

  const updateTopic = useCallback((id: string, patch: Partial<Topic>) => {
    setState((prev) => ({
      ...prev,
      topics: prev.topics.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    }));
  }, []);

  const deleteTopic = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      topics: prev.topics.filter((t) => t.id !== id),
      settings: {
        ...prev.settings,
        rotationA: prev.settings.rotationA.filter((tid) => tid !== id),
        rotationB: prev.settings.rotationB.filter((tid) => tid !== id),
      },
    }));
  }, []);

  // Timetable CRUD
  const upsertTimetableSlot = useCallback((slot: TimetableSlot) => {
    setState((prev) => {
      const exists = prev.timetable.some((s) => s.id === slot.id);
      return {
        ...prev,
        timetable: exists
          ? prev.timetable.map((s) => (s.id === slot.id ? slot : s))
          : [...prev.timetable, slot],
      };
    });
  }, []);

  const deleteTimetableSlot = useCallback((slotId: string) => {
    setState((prev) => ({
      ...prev,
      timetable: prev.timetable.filter((s) => s.id !== slotId),
    }));
  }, []);

  // Vacations CRUD
  const addVacation = useCallback(
    (label: string, startDate: string, endDate: string) => {
      const start = startDate <= endDate ? startDate : endDate;
      const end = startDate <= endDate ? endDate : startDate;
      const vac: VacationRange = {
        id: generateId('vac'),
        label: label.trim() || 'Off Day',
        startDate: start,
        endDate: end,
      };
      setState((prev) => ({
        ...prev,
        vacations: [...prev.vacations, vac].sort((a, b) =>
          a.startDate.localeCompare(b.startDate)
        ),
      }));
    },
    []
  );

  const deleteVacation = useCallback((vacId: string) => {
    setState((prev) => ({
      ...prev,
      vacations: prev.vacations.filter((v) => v.id !== vacId),
    }));
  }, []);

  const toggleSingleOffDay = useCallback((dateKey: string) => {
    setState((prev) => {
      const exact = prev.vacations.find(
        (v) => v.startDate === dateKey && v.endDate === dateKey
      );
      if (exact) {
        return {
          ...prev,
          vacations: prev.vacations.filter((v) => v.id !== exact.id),
        };
      }
      return {
        ...prev,
        vacations: [
          ...prev.vacations,
          {
            id: generateId('vac'),
            label: 'Off Day',
            startDate: dateKey,
            endDate: dateKey,
          },
        ].sort((a, b) => a.startDate.localeCompare(b.startDate)),
      };
    });
  }, []);

  // Revision items CRUD
  const addRevisionItem = useCallback(
    (text: string, topicId: string, createdDateKey: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      setState((prev) => ({
        ...prev,
        revisionItems: [
          {
            id: generateId('rev'),
            text: trimmed,
            topicId,
            createdDateKey,
            completedIntervals: [],
          },
          ...prev.revisionItems,
        ],
      }));
    },
    []
  );

  const toggleRevisionPromptDone = useCallback(
    (promptId: string, intervalDays: number, sourceDateKey: string, text: string) => {
      setState((prev) => {
        const existing = prev.revisionItems.find((i) => i.id === promptId);
        if (!existing) {
          return {
            ...prev,
            revisionItems: [
              ...prev.revisionItems,
              {
                id: promptId,
                topicId: 'power-bi',
                text,
                createdDateKey: sourceDateKey,
                completedIntervals: [intervalDays],
              },
            ],
          };
        }
        const has = existing.completedIntervals.includes(intervalDays);
        return {
          ...prev,
          revisionItems: prev.revisionItems.map((i) =>
            i.id === promptId
              ? {
                  ...i,
                  completedIntervals: has
                    ? i.completedIntervals.filter((d) => d !== intervalDays)
                    : [...i.completedIntervals, intervalDays],
                }
              : i
          ),
        };
      });
    },
    []
  );

  const deleteRevisionItem = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      revisionItems: prev.revisionItems.filter((i) => i.id !== id),
    }));
  }, []);

  // Notes CRUD (synced automatically via Supabase AppState)
  const addNote = useCallback(
    (note: {
      title: string;
      content: string;
      topicId: string;
      notionUrl?: string;
      notionPageId?: string;
      pinned?: boolean;
    }): StudyNote => {
      const nowIso = new Date().toISOString();
      const created: StudyNote = {
        id: generateId('note'),
        title: note.title.trim() || 'Untitled Note',
        content: note.content,
        topicId: note.topicId || 'power-bi',
        notionUrl: note.notionUrl?.trim() || undefined,
        notionPageId: note.notionPageId || undefined,
        pinned: Boolean(note.pinned),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setState((prev) => ({
        ...prev,
        notes: [created, ...(prev.notes ?? [])],
      }));
      return created;
    },
    []
  );

  const updateNote = useCallback((id: string, patch: Partial<StudyNote>) => {
    setState((prev) => ({
      ...prev,
      notes: (prev.notes ?? []).map((n) =>
        n.id === id
          ? { ...n, ...patch, updatedAt: new Date().toISOString() }
          : n
      ),
    }));
  }, []);

  const deleteNote = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      notes: (prev.notes ?? []).filter((n) => n.id !== id),
    }));
  }, []);

  const togglePinNote = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      notes: (prev.notes ?? []).map((n) =>
        n.id === id ? { ...n, pinned: !n.pinned } : n
      ),
    }));
  }, []);

  // Settings
  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  // Backup / Restore
  const exportJson = useCallback(() => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `goal-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [state]);

  const importJson = useCallback((jsonText: string): boolean => {
    try {
      const parsed = JSON.parse(jsonText) as AppState;
      if (!parsed.topics || !parsed.timetable || !parsed.settings) return false;
      setState(parsed);
      return true;
    } catch {
      return false;
    }
  }, []);

  const resetAllData = useCallback(() => {
    const fresh = createInitialState();
    setState(fresh);
  }, []);

  return {
    state,
    toggleDayTopic,
    setDayTopics,
    resetDayTopicsToPlan,
    addTask,
    toggleTask,
    deleteTask,
    toggleRevisionDone,
    toggleIncludeRevision,
    updateLearningNote,
    toggleDayMarkedComplete,
    toggleRoutineDone,
    addTopic,
    updateTopic,
    deleteTopic,
    upsertTimetableSlot,
    deleteTimetableSlot,
    addVacation,
    deleteVacation,
    toggleSingleOffDay,
    addRevisionItem,
    toggleRevisionPromptDone,
    deleteRevisionItem,
    addNote,
    updateNote,
    deleteNote,
    togglePinNote,
    updateSettings,
    exportJson,
    importJson,
    resetAllData,
    sync: {
      config: syncConfig,
      isConfigured,
      status: syncStatus,
      lastSyncedAt,
      error: syncError,
      saveAndConnect: saveAndConnectSync,
      disconnect: disconnectSync,
      forcePush: forcePushToCloud,
      forcePull: forcePullFromCloud,
    },
  };
}
