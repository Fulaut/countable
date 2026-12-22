import type { DayKey } from '@countable/shared';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { toDayKey } from '../domain/days';
import { useApp } from '../state/store';

/** Today's date, kept right when the app is left open past midnight. */
export function useToday(): DayKey {
  const [today, setToday] = useState(() => toDayKey(new Date()));
  useEffect(() => {
    const check = () => setToday(toDayKey(new Date()));
    const timer = setInterval(check, 60_000);
    const sub = AppState.addEventListener('change', check);
    return () => { clearInterval(timer); sub.remove(); };
  }, []);
  return today;
}

/** Entries for a day, or undefined while they load. */
export function useEntries(day: DayKey) {
  const entries = useApp((s) => s.diary[day]);
  const loadDays = useApp((s) => s.loadDays);
  useEffect(() => { void loadDays([day]); }, [day, loadDays]);
  return entries;
}
