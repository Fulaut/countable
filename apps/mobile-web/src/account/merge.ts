import type { DiaryEntry } from '@countable/shared';
import type { Core, Training } from '../state/createStore';

/**
 * Joins two versions of a record that were changed apart, on two devices or before signing in.
 * Nothing logged on either side is lost. Where both changed the same thing, `prefer` wins.
 * The cost: something deleted on one side while the other was also changing can come back.
 */
export function mergeRecord(key: string, local: string, remote: string, prefer: 'local' | 'remote'): string {
  const [first, second] = [JSON.parse(prefer === 'local' ? local : remote), JSON.parse(prefer === 'local' ? remote : local)];
  if (key === 'core') return JSON.stringify(mergeCore(first as Core, second as Core));
  if (key === 'training') return JSON.stringify(mergeTraining(first as Training, second as Training));
  return JSON.stringify(union(first as DiaryEntry[], second as DiaryEntry[], (e) => e.id).sort((a, b) => a.loggedAt.localeCompare(b.loggedAt)));
}

/** Everything in `first`, then what only `second` has. */
function union<T>(first: T[] = [], second: T[] = [], id: (item: T) => string): T[] {
  const have = new Set(first.map(id));
  return [...first, ...second.filter((x) => !have.has(id(x)))];
}
const byId = (x: { id: string }) => x.id;
const byDay = (x: { day: string }) => x.day;

function mergeCore(a: Core, b: Core): Core {
  // Someone who has not finished setup has nothing to say about goals and preferences.
  const [main, other] = a.goal || !b.goal ? [a, b] : [b, a];
  return {
    ...other, ...main,
    weights: union(a.weights, b.weights, byDay).sort((x, y) => x.day.localeCompare(y.day)),
    customFoods: union(a.customFoods, b.customFoods, byId),
    recents: union(a.recents, b.recents, byId).slice(0, 30),
    fridge: union(a.fridge, b.fridge, byId),
    recipes: union(a.recipes, b.recipes, byId),
    plans: union(a.plans, b.plans, byDay).sort((x, y) => x.day.localeCompare(y.day)),
    shopping: union(a.shopping, b.shopping, byId),
    keptItemIds: union(a.keptItemIds, b.keptItemIds, (x) => x),
    recipeRatings: { ...b.recipeRatings, ...a.recipeRatings },
  };
}

function mergeTraining(a: Training, b: Training): Training {
  return {
    ...b, ...a,
    workouts: union(a.workouts, b.workouts, byId),
    customExercises: union(a.customExercises, b.customExercises, byId),
    workoutPresets: union(a.workoutPresets, b.workoutPresets, byId),
    workoutRatings: { ...b.workoutRatings, ...a.workoutRatings },
  };
}
