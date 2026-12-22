import {
  AppState,
  DayRecord,
  TimetableSlot,
  Topic,
  VacationRange,
} from '../types';
import {
  addDaysToKey,
  diffDaysKeys,
  isDateInRange,
  minutesSinceReset,
  timeToMinutes,
} from './dateUtils';

export function findVacationForDate(
  dateKey: string,
  vacations: VacationRange[]
): VacationRange | null {
  for (const v of vacations) {
    if (isDateInRange(dateKey, v.startDate, v.endDate)) {
      return v;
    }
  }
  return null;
}

export interface PlannedDayInfo {
  dateKey: string;
  isVacation: boolean;
  vacation: VacationRange | null;
  studyDayNumber: number | null; // 1-based non-vacation study day index from startDate
  rotationLabel: string;
  plannedTopicIds: string[];
  activeTopicIds: string[]; // custom override if user selected, else planned
  isCustomSelection: boolean;
}

/**
 * Computes the smart rotation for any dateKey.
 * Vacation / off days pause the studyDayNumber counter so upcoming days
 * shift forward cleanly without skipping any rotation day!
 */
export function getPlannedDayInfo(
  dateKey: string,
  state: AppState
): PlannedDayInfo {
  const { settings, vacations, days, topics } = state;
  const validTopicIds = new Set(topics.map((t) => t.id));
  const vacation = findVacationForDate(dateKey, vacations);

  if (vacation) {
    return {
      dateKey,
      isVacation: true,
      vacation,
      studyDayNumber: null,
      rotationLabel: vacation.label || 'Off Day',
      plannedTopicIds: [],
      activeTopicIds: [],
      isCustomSelection: false,
    };
  }

  let studyDayNumber: number | null = null;
  if (dateKey >= settings.startDate) {
    // Count non-vacation days from startDate..dateKey inclusive
    let count = 0;
    const totalSpan = diffDaysKeys(settings.startDate, dateKey);
    const cappedSpan = Math.min(totalSpan, 1500);
    for (let i = 0; i <= cappedSpan; i++) {
      const k = addDaysToKey(settings.startDate, i);
      if (!findVacationForDate(k, vacations)) {
        count++;
      }
    }
    studyDayNumber = count;
  }

  let plannedTopicIds: string[] = [];
  let rotationLabel = 'Planned Study';

  if (studyDayNumber === null) {
    rotationLabel = 'Before Start';
    plannedTopicIds = [];
  } else if (studyDayNumber === 1 && settings.firstDayBiOnly) {
    rotationLabel = 'Day 1 • BI Launch';
    plannedTopicIds = ['power-bi'].filter((id) => validTopicIds.has(id));
  } else {
    // After optional BI-only day 1, alternate cleanly between Rotation B and Rotation A
    // (or A / B if day 1 is normal)
    const offset = settings.firstDayBiOnly ? studyDayNumber - 2 : studyDayNumber - 1;
    const useA = settings.firstDayBiOnly ? offset % 2 === 1 : offset % 2 === 0;
    const raw = useA ? settings.rotationA : settings.rotationB;
    plannedTopicIds = raw.filter((id) => validTopicIds.has(id));
    rotationLabel = useA ? 'Rotation A • BI + JS' : 'Rotation B • React + SQL';
  }

  const record = days[dateKey];
  const hasCustom =
    record !== undefined && Array.isArray(record.selectedTopicIds);
  const activeTopicIds = hasCustom
    ? record.selectedTopicIds.filter((id) => validTopicIds.has(id))
    : plannedTopicIds;

  return {
    dateKey,
    isVacation: false,
    vacation: null,
    studyDayNumber,
    rotationLabel,
    plannedTopicIds,
    activeTopicIds,
    isCustomSelection: hasCustom,
  };
}

export interface DayCompletionStats {
  totalItems: number;
  doneItems: number;
  percent: number;
  isComplete: boolean;
  isPartial: boolean;
}

export function getDayCompletion(record?: DayRecord): DayCompletionStats {
  if (!record) {
    return {
      totalItems: 0,
      doneItems: 0,
      percent: 0,
      isComplete: false,
      isPartial: false,
    };
  }

  const tasksTotal = record.tasks.length;
  const tasksDone = record.tasks.filter((t) => t.done).length;
  const revTotal = record.includeRevision ? 1 : 0;
  const revDone = record.includeRevision && record.revisionDone ? 1 : 0;

  const totalItems = tasksTotal + revTotal;
  const doneItems = tasksDone + revDone;

  if (record.markedComplete) {
    return {
      totalItems,
      doneItems: Math.max(doneItems, totalItems),
      percent: 100,
      isComplete: true,
      isPartial: false,
    };
  }

  if (totalItems === 0) {
    return {
      totalItems: 0,
      doneItems: 0,
      percent: 0,
      isComplete: false,
      isPartial: false,
    };
  }

  const percent = Math.round((doneItems / totalItems) * 100);
  return {
    totalItems,
    doneItems,
    percent,
    isComplete: percent === 100,
    isPartial: doneItems > 0 && percent < 100,
  };
}

export type DayVisualStatus =
  | 'completed'
  | 'partial'
  | 'vacation'
  | 'missed'
  | 'upcoming'
  | 'today';

export function getDayVisualStatus(
  dateKey: string,
  todayKey: string,
  state: AppState
): DayVisualStatus {
  if (findVacationForDate(dateKey, state.vacations)) return 'vacation';
  const comp = getDayCompletion(state.days[dateKey]);
  if (comp.isComplete) return 'completed';
  if (comp.isPartial) return 'partial';
  if (dateKey === todayKey) return 'today';
  if (dateKey > todayKey) return 'upcoming';
  if (dateKey < state.settings.startDate) return 'upcoming';
  return 'missed';
}

export interface StreakStats {
  currentStreak: number;
  longestStreak: number;
  totalCompletedDays: number;
  totalPartialDays: number;
  vacationDaysSaved: number;
  todayCompleted: boolean;
}

export function calculateStreaks(
  state: AppState,
  todayKey: string
): StreakStats {
  const { days, vacations, settings } = state;

  // Determine earliest date to scan
  const dayKeys = Object.keys(days).sort();
  const earliest =
    dayKeys.length > 0 && dayKeys[0] < settings.startDate
      ? dayKeys[0]
      : settings.startDate;

  let totalCompletedDays = 0;
  let totalPartialDays = 0;
  let vacationDaysSaved = 0;

  // Forward pass for longest streak & totals
  let longestStreak = 0;
  let runningStreak = 0;
  const totalSpan = Math.max(0, Math.min(diffDaysKeys(earliest, todayKey), 1500));

  for (let i = 0; i <= totalSpan; i++) {
    const k = addDaysToKey(earliest, i);
    const isVac = Boolean(findVacationForDate(k, vacations));
    const comp = getDayCompletion(days[k]);

    if (isVac) {
      // Vacation pauses the streak without breaking it!
      if (runningStreak > 0) vacationDaysSaved++;
      continue;
    }

    if (comp.isComplete) {
      totalCompletedDays++;
      runningStreak++;
      if (runningStreak > longestStreak) longestStreak = runningStreak;
    } else if (comp.isPartial) {
      totalPartialDays++;
      if (k !== todayKey) {
        runningStreak = 0;
      }
    } else {
      // If it's today and not yet finished, don't break streak early
      if (k !== todayKey) {
        runningStreak = 0;
      }
    }
  }

  // Backward pass from todayKey for currentStreak
  let currentStreak = 0;
  const todayComp = getDayCompletion(days[todayKey]);
  const todayCompleted = todayComp.isComplete;
  let cursor = todayKey;
  let safety = 0;

  if (!todayCompleted && !findVacationForDate(todayKey, vacations)) {
    // Allow today to be in-progress while preserving streak from yesterday
    cursor = addDaysToKey(todayKey, -1);
  }

  while (cursor >= earliest && safety < 1500) {
    safety++;
    if (findVacationForDate(cursor, vacations)) {
      cursor = addDaysToKey(cursor, -1);
      continue;
    }
    const comp = getDayCompletion(days[cursor]);
    if (comp.isComplete) {
      currentStreak++;
      cursor = addDaysToKey(cursor, -1);
    } else {
      break;
    }
  }

  return {
    currentStreak,
    longestStreak: Math.max(longestStreak, currentStreak),
    totalCompletedDays,
    totalPartialDays,
    vacationDaysSaved,
    todayCompleted,
  };
}

export interface ActiveSlotInfo {
  currentSlot: TimetableSlot | null;
  nextSlot: TimetableSlot | null;
  progressPercent: number;
  remainingSeconds: number;
  secondsUntilNext: number;
  sortedSlots: TimetableSlot[];
}

export function getSortedTimetable(
  timetable: TimetableSlot[],
  resetHour = 4
): TimetableSlot[] {
  return [...timetable].sort(
    (a, b) =>
      minutesSinceReset(a.startTime, resetHour) -
      minutesSinceReset(b.startTime, resetHour)
  );
}

export function getActiveTimetableState(
  now: Date,
  timetable: TimetableSlot[],
  resetHour = 4
): ActiveSlotInfo {
  const sortedSlots = getSortedTimetable(timetable, resetHour);
  if (sortedSlots.length === 0) {
    return {
      currentSlot: null,
      nextSlot: null,
      progressPercent: 0,
      remainingSeconds: 0,
      secondsUntilNext: 0,
      sortedSlots: [],
    };
  }

  const nowMinRaw = now.getHours() * 60 + now.getMinutes();
  const nowSec = nowMinRaw * 60 + now.getSeconds();
  const resetSec = resetHour * 3600;
  const nowSinceReset =
    nowSec < resetSec ? nowSec + 86400 - resetSec : nowSec - resetSec;

  let currentSlot: TimetableSlot | null = null;
  let currentStartSec = 0;
  let currentEndSec = 0;

  for (const slot of sortedSlots) {
    const startMin = timeToMinutes(slot.startTime);
    const endMin = timeToMinutes(slot.endTime);
    const sSince = minutesSinceReset(slot.startTime, resetHour) * 60;
    let durationSec = ((endMin - startMin + 1440) % 1440) * 60;
    if (durationSec === 0) durationSec = 86400;
    const eSince = sSince + durationSec;

    if (nowSinceReset >= sSince && nowSinceReset < eSince) {
      currentSlot = slot;
      currentStartSec = sSince;
      currentEndSec = eSince;
      break;
    }
    // Check wrapped segment near reset hour
    if (nowSinceReset + 86400 >= sSince && nowSinceReset + 86400 < eSince) {
      currentSlot = slot;
      currentStartSec = sSince - 86400;
      currentEndSec = eSince - 86400;
      break;
    }
  }

  // Find next upcoming slot
  let nextSlot: TimetableSlot | null = null;
  let minWait = Infinity;
  for (const slot of sortedSlots) {
    if (currentSlot && slot.id === currentSlot.id) continue;
    const sSince = minutesSinceReset(slot.startTime, resetHour) * 60;
    let wait = sSince - nowSinceReset;
    if (wait <= 0) wait += 86400;
    if (wait < minWait) {
      minWait = wait;
      nextSlot = slot;
    }
  }

  const progressPercent = currentSlot
    ? Math.min(
        100,
        Math.max(
          0,
          ((nowSinceReset - currentStartSec) / (currentEndSec - currentStartSec)) *
            100
        )
      )
    : 0;

  const remainingSeconds = currentSlot
    ? Math.max(0, currentEndSec - nowSinceReset)
    : 0;

  return {
    currentSlot,
    nextSlot,
    progressPercent,
    remainingSeconds,
    secondsUntilNext: minWait === Infinity ? 0 : minWait,
    sortedSlots,
  };
}

export interface CategoryBalance {
  dataCount: number;
  frontendCount: number;
  projectsCount: number;
  revisionCount: number;
  byTopic: { topic: Topic; completedTasks: number; activeDays: number }[];
}

export function calculateBalance(state: AppState): CategoryBalance {
  const topicMap = new Map(state.topics.map((t) => [t.id, t]));
  const taskCounts = new Map<string, number>();
  const dayCounts = new Map<string, number>();
  let dataCount = 0;
  let frontendCount = 0;
  let projectsCount = 0;
  let revisionCount = 0;

  for (const record of Object.values(state.days)) {
    const seenTopics = new Set<string>();
    for (const task of record.tasks) {
      if (!task.done) continue;
      if (task.topicId === 'revision') {
        revisionCount++;
        continue;
      }
      if (task.topicId === 'data') {
        dataCount++;
        continue;
      }
      if (task.topicId === 'frontend') {
        frontendCount++;
        continue;
      }
      if (task.topicId === 'general') {
        projectsCount++;
        continue;
      }
      const topic = topicMap.get(task.topicId);
      if (!topic) continue;
      taskCounts.set(topic.id, (taskCounts.get(topic.id) || 0) + 1);
      seenTopics.add(topic.id);
      if (topic.category === 'data') dataCount++;
      else if (topic.category === 'frontend') frontendCount++;
      else projectsCount++;
    }
    if (record.includeRevision && record.revisionDone) {
      revisionCount++;
    }
    for (const tid of seenTopics) {
      dayCounts.set(tid, (dayCounts.get(tid) || 0) + 1);
    }
  }

  const byTopic = state.topics.map((topic) => ({
    topic,
    completedTasks: taskCounts.get(topic.id) || 0,
    activeDays: dayCounts.get(topic.id) || 0,
  }));

  return { dataCount, frontendCount, projectsCount, revisionCount, byTopic };
}

export interface DueRevisionPrompt {
  id: string;
  sourceDateKey: string;
  intervalDays: number; // 1, 3, or 7
  sourceType: 'note' | 'item';
  topicId?: string;
  text: string;
  done: boolean;
}

export function getDueRevisionQueue(
  state: AppState,
  todayKey: string
): DueRevisionPrompt[] {
  const intervals = [1, 3, 7];
  const prompts: DueRevisionPrompt[] = [];

  for (const interval of intervals) {
    const targetDate = addDaysToKey(todayKey, -interval);
    const record = state.days[targetDate];
    if (record && record.learningNote.trim().length > 0) {
      const done = state.revisionItems.some(
        (item) =>
          item.id === `note-${targetDate}` &&
          item.completedIntervals.includes(interval)
      );
      prompts.push({
        id: `note-${targetDate}`,
        sourceDateKey: targetDate,
        intervalDays: interval,
        sourceType: 'note',
        topicId: record.selectedTopicIds?.[0],
        text: record.learningNote.trim(),
        done,
      });
    }
  }

  for (const item of state.revisionItems) {
    if (item.id.startsWith('note-')) continue;
    const age = diffDaysKeys(item.createdDateKey, todayKey);
    const matchedInterval = intervals.find((iv) => iv === age) ?? 0;
    prompts.push({
      id: item.id,
      sourceDateKey: item.createdDateKey,
      intervalDays: matchedInterval,
      sourceType: 'item',
      topicId: item.topicId,
      text: item.text,
      done: item.completedIntervals.includes(matchedInterval),
    });
  }

  return prompts.sort((a, b) => Number(a.done) - Number(b.done));
}
