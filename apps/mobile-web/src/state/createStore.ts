import type {
  DayKey, DayPlan, DiaryEntry, Exercise, Food, FoodPreferences, FridgeItem, Goal, Meal, Recipe, ShoppingListItem, UserProfile, WeightEntry, Workout, WorkoutPreset,
} from '@countable/shared';
import type { ColorMode } from '@countable/ui';
import { create } from 'zustand';
import { upsertWeight, type DiaryDays } from '../domain/diary';
import type { KeyValueStore } from './kv.types';

const CORE_KEY = 'core';
const TRAINING_KEY = 'training';
const dayKeyOf = (day: DayKey) => `diary:${day}`;
const MAX_RECENTS = 30;

/** Everything except the diary, which is stored one record per day. */
export interface Core {
  version: 1;
  profile: UserProfile | null;
  goal: Goal | null;
  preferences: FoodPreferences;
  weights: WeightEntry[];
  customFoods: Food[];
  recents: Food[];
  fridge: FridgeItem[];
  recipes: Recipe[];
  plans: DayPlan[];
  shopping: ShoppingListItem[];
  /** List items the person was asked about once and chose to keep. */
  keptItemIds: string[];
  postalCode: string;
  /** 1 to 10, by recipe title. */
  recipeRatings: Record<string, number>;
  colorMode: ColorMode;
}

/** Kept apart from Core, so years of workouts aren't rewritten with every food logged. */
export interface Training {
  workouts: Workout[];
  customExercises: Exercise[];
  workoutPresets: WorkoutPreset[];
  /** 1 to 10 for the whole day's training. */
  workoutRatings: Record<DayKey, number>;
}

export const emptyTraining: Training = { workouts: [], customExercises: [], workoutPresets: [], workoutRatings: {} };

export const emptyCore: Core = {
  version: 1,
  profile: null,
  goal: null,
  preferences: { diet: 'omnivore', allergies: [], dislikes: [], cravings: [] },
  weights: [],
  customFoods: [],
  recents: [],
  fridge: [],
  recipes: [],
  plans: [],
  shopping: [],
  keptItemIds: [],
  postalCode: '',
  recipeRatings: {},
  colorMode: 'system',
};

export interface Notice {
  text: string;
  undo?: () => void;
}

export interface AppState extends Core, Training {
  status: 'loading' | 'ready' | 'failed';
  diary: DiaryDays;
  saveFailed: boolean;
  notice: Notice | null;

  load(): Promise<void>;
  /** Re-read what another tab may have changed. */
  refresh(): Promise<void>;
  loadDays(days: DayKey[]): Promise<void>;
  update(patch: Partial<Omit<Core, 'version'>>): void;
  rateRecipe(title: string, rating: number | undefined): void;
  updateTraining(patch: Partial<Training>): void;
  logFood(entry: Omit<DiaryEntry, 'id' | 'loggedAt'>): Promise<void>;
  updateEntry(day: DayKey, id: string, change: Pick<DiaryEntry, 'quantity' | 'meal'> & { serving: DiaryEntry['serving'] }): void;
  removeEntry(day: DayKey, id: string): void;
  copyMeal(from: DayKey, to: DayKey, meal: Meal): Promise<void>;
  logWeight(entry: WeightEntry): void;
  saveCustomFood(food: Food): void;
  notify(notice: Notice | null): void;
  exportAll(): Promise<string>;
  deleteAll(): Promise<void>;
}

export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

const pickCore = (s: AppState): Core => ({
  version: 1, profile: s.profile, goal: s.goal, preferences: s.preferences, weights: s.weights,
  customFoods: s.customFoods, recents: s.recents, fridge: s.fridge, recipes: s.recipes, plans: s.plans, shopping: s.shopping,
  keptItemIds: s.keptItemIds, postalCode: s.postalCode,
  recipeRatings: s.recipeRatings, colorMode: s.colorMode,
});
const pickTraining = (s: AppState): Training => ({
  workouts: s.workouts, customExercises: s.customExercises, workoutPresets: s.workoutPresets, workoutRatings: s.workoutRatings,
});

export function createAppStore(kv: KeyValueStore) {
  return create<AppState>()((set, get) => {
    // Writes run one at a time, and only the newest value per key is written.
    const pending = new Map<string, () => string>();
    let draining: Promise<void> | undefined;

    async function drain() {
      while (pending.size) {
        const [key, value] = pending.entries().next().value!;
        pending.delete(key);
        try {
          await kv.set(key, value());
          if (get().saveFailed) set({ saveFailed: false });
        } catch {
          set({ saveFailed: true });
          // Keep it for the next save, unless something newer is already waiting.
          if (!pending.has(key)) pending.set(key, value);
          return;
        }
      }
    }
    function save(key: string, value: () => string) {
      pending.set(key, value);
      draining ??= drain().finally(() => { draining = undefined; });
    }
    const saveCore = () => save(CORE_KEY, () => JSON.stringify(pickCore(get())));

    function setDay(day: DayKey, entries: DiaryEntry[]) {
      set({ diary: { ...get().diary, [day]: entries } });
      save(dayKeyOf(day), () => JSON.stringify(get().diary[day] ?? []));
    }

    async function readDays(days: DayKey[]): Promise<DiaryDays> {
      const stored = await kv.getMany(days.map(dayKeyOf));
      return Object.fromEntries(days.map((d) => {
        const text = stored.get(dayKeyOf(d));
        return [d, text ? (JSON.parse(text) as DiaryEntry[]) : []];
      }));
    }

    async function readCore(): Promise<Core> {
      const text = await kv.get(CORE_KEY);
      return text ? { ...emptyCore, ...(JSON.parse(text) as Core) } : emptyCore;
    }

    async function readTraining(): Promise<Training> {
      const text = await kv.get(TRAINING_KEY);
      return text ? { ...emptyTraining, ...(JSON.parse(text) as Training) } : emptyTraining;
    }

    return {
      ...emptyCore,
      ...emptyTraining,
      status: 'loading',
      diary: {},
      saveFailed: false,
      notice: null,

      async load() {
        try {
          const [core, training] = await Promise.all([readCore(), readTraining()]);
          set({ ...core, ...training, status: 'ready' });
        } catch {
          // Do not start empty: the next save would overwrite the person's data.
          set({ status: 'failed' });
        }
      },

      async refresh() {
        if (get().status !== 'ready' || pending.size || draining) return;
        try {
          const [core, training, diary] = await Promise.all([readCore(), readTraining(), readDays(Object.keys(get().diary))]);
          if (!pending.size && !draining) set({ ...core, ...training, diary });
        } catch {
          // Keep what is on screen.
        }
      },

      async loadDays(days) {
        const wanted = days.filter((d) => !get().diary[d]);
        if (!wanted.length) return;
        try {
          const loaded = await readDays(wanted);
          // A day edited while we were reading wins over what was read.
          set({ diary: { ...loaded, ...get().diary } });
        } catch {
          set({ status: 'failed' });
        }
      },

      update(patch) {
        set(patch);
        saveCore();
      },

      rateRecipe(title, rating) {
        const { [title]: _old, ...rest } = get().recipeRatings;
        get().update({ recipeRatings: rating === undefined ? rest : { ...rest, [title]: rating } });
      },

      updateTraining(patch) {
        set(patch);
        save(TRAINING_KEY, () => JSON.stringify(pickTraining(get())));
      },

      async logFood(entry) {
        await get().loadDays([entry.day]);
        const existing = get().diary[entry.day];
        if (!existing) return;
        setDay(entry.day, [...existing, { ...entry, id: newId(), loggedAt: new Date().toISOString() }]);
        get().update({ recents: [entry.food, ...get().recents.filter((f) => f.id !== entry.food.id)].slice(0, MAX_RECENTS) });
      },

      updateEntry(day, id, change) {
        setDay(day, (get().diary[day] ?? []).map((e) => (e.id === id ? { ...e, ...change } : e)));
      },

      removeEntry(day, id) {
        const before = get().diary[day] ?? [];
        const index = before.findIndex((e) => e.id === id);
        const removed = before[index];
        if (!removed) return;
        setDay(day, before.filter((e) => e.id !== id));
        get().notify({
          text: `Removed ${removed.food.name}`,
          undo: () => {
            const now = [...(get().diary[day] ?? [])];
            now.splice(index, 0, removed);
            setDay(day, now);
          },
        });
      },

      async copyMeal(from, to, meal) {
        await get().loadDays([from, to]);
        const source = (get().diary[from] ?? []).filter((e) => e.meal === meal);
        const target = get().diary[to];
        if (!source.length || !target) return;
        const loggedAt = new Date().toISOString();
        setDay(to, [...target, ...source.map((e) => ({ ...e, id: newId(), day: to, loggedAt }))]);
      },

      logWeight(entry) {
        const weights = upsertWeight(get().weights, entry);
        const profile = get().profile;
        // The profile keeps the latest weight, so a new plan starts from it.
        get().update({ weights, profile: profile && { ...profile, weightKg: weights[weights.length - 1]!.kg } });
      },

      saveCustomFood(food) {
        get().update({ customFoods: [food, ...get().customFoods.filter((f) => f.id !== food.id)] });
      },

      notify(notice) {
        set({ notice });
      },

      async exportAll() {
        const days = (await kv.keys()).filter((k) => k.startsWith('diary:')).map((k) => k.slice(6)).sort();
        return JSON.stringify({ ...pickCore(get()), ...pickTraining(get()), diary: { ...(await readDays(days)), ...get().diary } }, null, 2);
      },

      async deleteAll() {
        pending.clear();
        await draining;
        await kv.clear();
        set({ ...emptyCore, ...emptyTraining, diary: {}, notice: null, saveFailed: false });
      },
    };
  });
}
