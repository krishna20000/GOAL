export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function dateToKey(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function keyToDate(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

/**
 * Returns the logical study day key (YYYY-MM-DD).
 * With resetHour = 4 (default), 2:30 AM belongs to the previous study day
 * so a 10 PM - 3 AM session never splits across midnight!
 */
export function getLogicalDateKey(now: Date = new Date(), resetHour = 4): string {
  const shifted = new Date(now);
  if (shifted.getHours() < resetHour) {
    shifted.setDate(shifted.getDate() - 1);
  }
  return dateToKey(shifted);
}

export function addDaysToKey(key: string, delta: number): string {
  const d = keyToDate(key);
  d.setDate(d.getDate() + delta);
  return dateToKey(d);
}

export function diffDaysKeys(a: string, b: string): number {
  const da = keyToDate(a);
  const db = keyToDate(b);
  da.setHours(12, 0, 0, 0);
  db.setHours(12, 0, 0, 0);
  return Math.round((db.getTime() - da.getTime()) / (1000 * 60 * 60 * 24));
}

export function formatReadableDate(key: string, short = false): string {
  const d = keyToDate(key);
  return d.toLocaleDateString('en-IN', {
    weekday: short ? 'short' : 'long',
    day: 'numeric',
    month: short ? 'short' : 'long',
    year: short ? undefined : 'numeric',
  });
}

export function formatMonthYear(year: number, monthIndex: number): string {
  return new Date(year, monthIndex, 1).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });
}

export function formatTime12(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${pad2(m)} ${ampm}`;
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

/**
 * Converts a clock time HH:MM into minutes since the logical day resetHour.
 * e.g. with resetHour = 4 (240 min):
 *   13:00 (1 PM) -> 540
 *   22:00 (10 PM) -> 1080
 *   02:30 (2:30 AM) -> 1350 (after 22:00!)
 */
export function minutesSinceReset(hhmm: string, resetHour = 4): number {
  const raw = timeToMinutes(hhmm);
  const reset = resetHour * 60;
  return raw < reset ? raw + 1440 - reset : raw - reset;
}

export function getSlotSpanMinutes(startTime: string, endTime: string): number {
  let s = timeToMinutes(startTime);
  let e = timeToMinutes(endTime);
  if (e <= s) e += 1440;
  return e - s;
}

export function formatDurationMinutes(mins: number): string {
  const total = Math.max(0, Math.round(mins));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function formatCountdownSeconds(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${pad2(h)}:${pad2(m)}:${pad2(sec)}`;
  return `${pad2(m)}:${pad2(sec)}`;
}

export function isDateInRange(key: string, start: string, end: string): boolean {
  return key >= start && key <= end;
}

export function getMonthCalendarGrid(year: number, monthIndex: number): string[] {
  const first = new Date(year, monthIndex, 1);
  const startOffset = first.getDay(); // 0 = Sun
  const startDate = new Date(year, monthIndex, 1 - startOffset);
  const cells: string[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(startDate);
    d.setDate(startDate.getDate() + i);
    cells.push(dateToKey(d));
  }
  return cells;
}

export function generateId(prefix = 'id'): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}-${Date.now().toString(36).slice(-4)}`;
}
