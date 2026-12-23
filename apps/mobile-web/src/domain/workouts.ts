import type { DayKey, Exercise, Intensity, Workout, WorkoutPreset, WorkoutSet } from '@countable/shared';
import { formatAmount, fromKg, round, weightUnit, type Units } from './units';

export const EXERCISES: Exercise[] = [
  ['bench-press', 'Bench press'], ['incline-bench-press', 'Incline bench press'], ['dumbbell-bench-press', 'Dumbbell bench press'],
  ['push-up', 'Push-up'], ['dip', 'Dip'],
  ['shoulder-press', 'Shoulder press'], ['dumbbell-shoulder-press', 'Dumbbell shoulder press'], ['lateral-raise', 'Lateral raise'], ['face-pull', 'Face pull'],
  ['squat', 'Squat'], ['front-squat', 'Front squat'], ['leg-press', 'Leg press'], ['lunge', 'Lunge'], ['leg-extension', 'Leg extension'],
  ['leg-curl', 'Leg curl'], ['hip-thrust', 'Hip thrust'], ['calf-raise', 'Calf raise'],
  ['deadlift', 'Deadlift'], ['romanian-deadlift', 'Romanian deadlift'],
  ['barbell-row', 'Barbell row'], ['dumbbell-row', 'Dumbbell row'], ['cable-row', 'Seated cable row'], ['lat-pulldown', 'Lat pulldown'],
  ['pull-up', 'Pull-up'], ['chin-up', 'Chin-up'],
  ['biceps-curl', 'Biceps curl'], ['hammer-curl', 'Hammer curl'], ['triceps-pushdown', 'Triceps pushdown'], ['skull-crusher', 'Skull crusher'],
  ['crunch', 'Crunch'], ['hanging-leg-raise', 'Hanging leg raise'],
].map(([id, name]) => ({ id: id!, name: name! }));

const nameOf = new Map(EXERCISES.map((e) => [e.id, e.name]));
const times = (sets: number, reps: number): WorkoutSet[] => Array.from({ length: sets }, () => ({ reps }));
const preset = (id: string, name: string, rows: [exerciseId: string, sets: number, reps: number][]): WorkoutPreset => ({
  id, name, exercises: rows.map(([exerciseId, sets, reps]) => ({ exerciseId, name: nameOf.get(exerciseId)!, sets: times(sets, reps) })),
});

export const PRESETS: WorkoutPreset[] = [
  preset('basics', 'The basics', [['squat', 3, 5], ['bench-press', 3, 5], ['shoulder-press', 3, 5], ['deadlift', 1, 5]]),
  preset('push', 'Push', [['bench-press', 3, 8], ['shoulder-press', 3, 8], ['incline-bench-press', 3, 10], ['lateral-raise', 3, 12], ['triceps-pushdown', 3, 12]]),
  preset('pull', 'Pull', [['deadlift', 3, 5], ['barbell-row', 3, 8], ['lat-pulldown', 3, 10], ['face-pull', 3, 12], ['biceps-curl', 3, 12]]),
  preset('legs', 'Legs', [['squat', 3, 8], ['romanian-deadlift', 3, 8], ['leg-press', 3, 10], ['leg-curl', 3, 12], ['calf-raise', 3, 12]]),
  preset('upper', 'Upper body', [['bench-press', 3, 8], ['barbell-row', 3, 8], ['shoulder-press', 3, 8], ['lat-pulldown', 3, 10]]),
  preset('full', 'Full body', [['squat', 3, 8], ['bench-press', 3, 8], ['barbell-row', 3, 8], ['shoulder-press', 2, 10], ['biceps-curl', 2, 12]]),
];

export const INTENSITY_LIMITS: Record<Intensity['kind'], [min: number, max: number]> = { rpe: [1, 10], percent: [1, 120] };

/** Newest first. Days are 'YYYY-MM-DD', so text order is date order. */
export const newestFirst = (a: Workout, b: Workout) => b.day.localeCompare(a.day) || b.loggedAt.localeCompare(a.loggedAt);

/** The sets from the last time this exercise was done, up to and including `day`. */
export function lastSets(workouts: Workout[], exerciseId: string, day: DayKey, exceptId?: string): { day: DayKey; sets: WorkoutSet[] } | undefined {
  for (const w of [...workouts].sort(newestFirst)) {
    if (w.id === exceptId || w.day > day) continue;
    const sets = w.exercises.find((e) => e.exerciseId === exerciseId && e.sets.length)?.sets;
    if (sets) return { day: w.day, sets };
  }
  return undefined;
}

/** Starting sets take the weight used last time, so only changes need typing. */
export function withLastWeights(sets: WorkoutSet[], last: WorkoutSet[] | undefined): WorkoutSet[] {
  if (!last?.length) return sets;
  return sets.map((s, i) => (s.weightKg !== undefined ? s : { ...s, weightKg: (last[i] ?? last[last.length - 1])!.weightKg }));
}

/** Total weight lifted, or undefined when no set has a weight. */
export function volumeKg(workout: Workout): number | undefined {
  const sets = workout.exercises.flatMap((e) => e.sets).filter((s) => s.weightKg);
  return sets.length ? sets.reduce((sum, s) => sum + s.reps * s.weightKg!, 0) : undefined;
}

function setLabel(s: WorkoutSet, units: Units): string {
  const intensity = s.intensity && (s.intensity.kind === 'rpe' ? `RPE ${s.intensity.value}` : `${s.intensity.value}%`);
  const weight = s.weightKg ? `${round(fromKg(s.weightKg, units), 1)} ${weightUnit(units)}` : undefined;
  return [`${s.reps}${weight ? ` × ${weight}` : ' reps'}`, intensity && `(${intensity})`].filter(Boolean).join(' ');
}

/** '3 sets: 8 × 135 lb (RPE 7)', or every set when they differ. */
export function setsLabel(sets: WorkoutSet[], units: Units): string {
  if (!sets.length) return 'No sets';
  const labels = sets.map((s) => setLabel(s, units));
  const count = `${sets.length} ${sets.length === 1 ? 'set' : 'sets'}`;
  return labels.every((l) => l === labels[0]) ? `${count}: ${labels[0]}` : `${count}: ${labels.join(', ')}`;
}

export function workoutFacts(w: Workout, units: Units): string {
  const sets = w.exercises.reduce((n, e) => n + e.sets.length, 0);
  const volume = volumeKg(w);
  return [
    `${w.exercises.length} ${w.exercises.length === 1 ? 'exercise' : 'exercises'}`,
    `${sets} ${sets === 1 ? 'set' : 'sets'}`,
    volume === undefined ? null : `${formatAmount(fromKg(volume, units))} ${weightUnit(units)} lifted`,
  ].filter(Boolean).join(', ');
}
