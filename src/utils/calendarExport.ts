import { AppState, TimetableSlot } from '../types';
import {
  addDaysToKey,
  keyToDate,
  pad2,
  timeToMinutes,
} from './dateUtils';
import { getPlannedDayInfo } from './scheduleEngine';

function formatGCalDate(d: Date): string {
  return (
    `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}T` +
    `${pad2(d.getHours())}${pad2(d.getMinutes())}00`
  );
}

/**
 * Generates start/end Date objects for a timetable slot on a given logical dayKey.
 * Properly shifts after-midnight times (like 02:00 AM) to the next calendar day.
 */
export function getSlotDateTimes(
  dateKey: string,
  slot: TimetableSlot,
  resetHour = 4
): { start: Date; end: Date } {
  const base = keyToDate(dateKey);
  const [sh, sm] = slot.startTime.split(':').map(Number);
  const [eh, em] = slot.endTime.split(':').map(Number);

  const start = new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate(),
    sh,
    sm,
    0
  );
  if (sh < resetHour) {
    start.setDate(start.getDate() + 1);
  }

  const end = new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate(),
    eh,
    em,
    0
  );
  if (eh < resetHour) {
    end.setDate(end.getDate() + 1);
  }
  if (end <= start) {
    end.setDate(end.getDate() + 1);
  }
  return { start, end };
}

export function buildGoogleCalendarUrl(options: {
  title: string;
  start: Date;
  end: Date;
  details?: string;
}): string {
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: options.title,
    dates: `${formatGCalDate(options.start)}/${formatGCalDate(options.end)}`,
  });
  if (options.details) {
    params.set('details', options.details);
  }
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function buildStudyDayGoogleCalendarUrl(
  dateKey: string,
  state: AppState
): string {
  const info = getPlannedDayInfo(dateKey, state);
  const studySlot =
    state.timetable.find((s) => s.isStudy) ??
    ({
      id: 'study',
      label: 'Study Session',
      startTime: '22:00',
      endTime: '03:00',
      icon: 'laptop',
      accent: '#8b5cf6',
    } as TimetableSlot);

  const { start, end } = getSlotDateTimes(
    dateKey,
    studySlot,
    state.settings.dayResetHour
  );

  const topicNames = info.activeTopicIds
    .map((id) => state.topics.find((t) => t.id === id)?.name)
    .filter(Boolean);

  const title = info.isVacation
    ? `Off Day: ${info.vacation?.label || 'Vacation'}`
    : `Study: ${topicNames.length ? topicNames.join(' + ') : 'Focus Session'}`;

  const record = state.days[dateKey];
  const taskLines = record?.tasks.map((t) => `${t.done ? '✓' : '•'} ${t.title}`) ?? [];
  const details = [
    info.rotationLabel,
    topicNames.length ? `Topics: ${topicNames.join(', ')}` : '',
    record?.includeRevision !== false ? 'Includes Revision' : '',
    taskLines.length ? `\nTasks:\n${taskLines.join('\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return buildGoogleCalendarUrl({ title, start, end, details });
}

function escapeIcs(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

/**
 * Exports the next N days of shifted study sessions (plus optional daily routine)
 * as a standard .ics file importable into Google Calendar, Apple Calendar, or Outlook.
 */
export function downloadScheduleIcs(
  state: AppState,
  startDateKey: string,
  daysAhead = 30,
  includeRoutine = true
): void {
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//GOAL Study OS//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:GOAL Study & Routine',
  ];

  const stamp = formatGCalDate(new Date());

  for (let i = 0; i < daysAhead; i++) {
    const dk = addDaysToKey(startDateKey, i);
    const info = getPlannedDayInfo(dk, state);

    if (info.isVacation) {
      const d = keyToDate(dk);
      const next = keyToDate(addDaysToKey(dk, 1));
      const fmtDay = (dt: Date) =>
        `${dt.getFullYear()}${pad2(dt.getMonth() + 1)}${pad2(dt.getDate())}`;
      lines.push(
        'BEGIN:VEVENT',
        `UID:vac-${dk}@goal-study-os`,
        `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${fmtDay(d)}`,
        `DTEND;VALUE=DATE:${fmtDay(next)}`,
        `SUMMARY:${escapeIcs(`🌴 Off Day - ${info.vacation?.label || 'Vacation'}`)}`,
        `DESCRIPTION:${escapeIcs('Study rotation paused and shifted forward automatically.')}`,
        'END:VEVENT'
      );
      continue;
    }

    const topicNames = info.activeTopicIds
      .map((id) => state.topics.find((t) => t.id === id)?.name)
      .filter(Boolean);

    for (const slot of state.timetable) {
      if (slot.isSleep) continue;
      if (!includeRoutine && !slot.isStudy) continue;

      const { start, end } = getSlotDateTimes(
        dk,
        slot,
        state.settings.dayResetHour
      );
      const summary = slot.isStudy
        ? `Study: ${topicNames.length ? topicNames.join(' + ') : 'Session'}`
        : slot.label;
      const desc = slot.isStudy
        ? `${info.rotationLabel}${topicNames.length ? ` | Topics: ${topicNames.join(', ')}` : ''}`
        : slot.note || '';

      // Avoid 0-duration edge cases
      const safeEnd =
        timeToMinutes(slot.startTime) === timeToMinutes(slot.endTime)
          ? new Date(start.getTime() + 30 * 60000)
          : end;

      lines.push(
        'BEGIN:VEVENT',
        `UID:${slot.id}-${dk}@goal-study-os`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${formatGCalDate(start)}`,
        `DTEND:${formatGCalDate(safeEnd)}`,
        `SUMMARY:${escapeIcs(summary)}`,
        `DESCRIPTION:${escapeIcs(desc)}`,
        'END:VEVENT'
      );
    }
  }

  lines.push('END:VCALENDAR');
  const blob = new Blob([lines.join('\r\n')], {
    type: 'text/calendar;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `goal-study-schedule-${startDateKey}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
