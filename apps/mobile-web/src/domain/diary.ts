import {
  entryNutrients, sumNutrients, MEALS,
  type DayKey, type DiaryEntry, type Goal, type Meal, type NutrientProfile, type NutrientSum, type WeightEntry, NUTRIENT_IDS,
} from '@countable/shared';
import { targetValue } from './goals';

export type DiaryDays = Record<DayKey, DiaryEntry[]>;

export function summarize(entries: DiaryEntry[]): NutrientSum & { byMeal: Record<Meal, NutrientSum> } {
  const byMeal = Object.fromEntries(
    MEALS.map((meal) => [meal, sumNutrients(entries.filter((e) => e.meal === meal).map(entryNutrients))]),
  ) as Record<Meal, NutrientSum>;
  return { ...sumNutrients(entries.map(entryNutrients)), byMeal };
}

/** What is left of each target today; never below 0. */
export function remaining(goal: Goal, totals: NutrientProfile): NutrientProfile {
  const left: NutrientProfile = {};
  for (const id of NUTRIENT_IDS) {
    const target = targetValue(goal, id);
    if (target !== undefined) left[id] = Math.max(0, target - (totals[id] ?? 0));
  }
  return left;
}

/** Mean calories over days that have anything logged. Empty days say nothing about eating. */
export function averageEnergy(days: DayKey[], diary: DiaryDays): { average?: number; loggedDays: number } {
  const logged = days.filter((d) => (diary[d]?.length ?? 0) > 0);
  if (!logged.length) return { loggedDays: 0 };
  const total = logged.reduce((sum, d) => sum + (summarize(diary[d]!).totals.energy ?? 0), 0);
  return { average: total / logged.length, loggedDays: logged.length };
}

export function upsertWeight(weights: WeightEntry[], entry: WeightEntry): WeightEntry[] {
  return [...weights.filter((w) => w.day !== entry.day), entry].sort((a, b) => a.day.localeCompare(b.day));
}

export function mealForHour(hour: number): Meal {
  if (hour < 11) return 'breakfast';
  if (hour < 16) return 'lunch';
  if (hour >= 17 && hour < 22) return 'dinner';
  return 'snacks';
}
