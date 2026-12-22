import type { DayKey } from '@countable/shared';

export function toDayKey(date: Date): DayKey {
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${m}-${d}`;
}

/** Noon local time, so daylight saving changes can't shift the day. */
export function fromDayKey(day: DayKey): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y!, m! - 1, d!, 12);
}

export function isDayKey(value: unknown): value is DayKey {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && toDayKey(fromDayKey(value)) === value;
}

export function addDays(day: DayKey, count: number): DayKey {
  const date = fromDayKey(day);
  date.setDate(date.getDate() + count);
  return toDayKey(date);
}

/** `count` days ending on and including `end`, oldest first. */
export function daysEnding(end: DayKey, count: number): DayKey[] {
  return Array.from({ length: count }, (_, i) => addDays(end, i - count + 1));
}

export function dayLabel(day: DayKey, today: DayKey): string {
  if (day === today) return 'Today';
  if (day === addDays(today, -1)) return 'Yesterday';
  if (day === addDays(today, 1)) return 'Tomorrow';
  return fromDayKey(day).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

export function shortDate(day: DayKey): string {
  return fromDayKey(day).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
