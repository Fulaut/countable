import type { Workout } from '@countable/shared';
import { describe, expect, it } from 'vitest';
import { EXERCISES, lastSets, PRESETS, setsLabel, volumeKg, withLastWeights } from '../src/domain/workouts';

const workout = (id: string, day: string, weightKg?: number): Workout => ({
  id, day, name: 'W', loggedAt: `${day}T10:00:00Z`, exercises: [{ id: 'e', exerciseId: 'squat', name: 'Squat', sets: [{ reps: 5, weightKg }, { reps: 3, weightKg }] }],
});

describe('workouts', () => {
  it('has the basic lifts, and presets that only use known exercises', () => {
    const ids = new Set(EXERCISES.map((e) => e.id));
    expect(ids.size).toBe(EXERCISES.length);
    for (const id of ['bench-press', 'shoulder-press', 'squat', 'deadlift']) expect(ids).toContain(id);
    for (const e of PRESETS.flatMap((p) => p.exercises)) { expect(ids).toContain(e.exerciseId); expect(e.name).toBeTruthy(); }
  });

  it('finds the last time, but not this workout or a later day', () => {
    const all = [workout('a', '2026-01-01', 50), workout('b', '2026-01-05', 60), workout('c', '2026-01-09', 70)];
    expect(lastSets(all, 'squat', '2026-01-06')?.day).toBe('2026-01-05');
    expect(lastSets(all, 'squat', '2026-01-05', 'b')?.day).toBe('2026-01-01');
    expect(lastSets(all, 'deadlift', '2026-01-09')).toBeUndefined();
  });

  it('starts from the last weights without changing weights that are set', () => {
    expect(withLastWeights([{ reps: 5 }, { reps: 5 }, { reps: 5, weightKg: 10 }], [{ reps: 8, weightKg: 60 }, { reps: 8, weightKg: 65 }]).map((s) => s.weightKg)).toEqual([60, 65, 10]);
  });

  it('adds up volume, and has none for bodyweight', () => {
    expect(volumeKg(workout('a', '2026-01-01', 50))).toBe(400);
    expect(volumeKg(workout('a', '2026-01-01'))).toBeUndefined();
  });

  it('writes equal sets once', () => {
    const s = { reps: 8, weightKg: 61.23, intensity: { kind: 'rpe' as const, value: 7.5 } };
    expect(setsLabel([s, s], 'imperial')).toBe('2 sets: 8 × 135 lb (RPE 7.5)');
    expect(setsLabel([{ reps: 10 }, { reps: 8, intensity: { kind: 'percent', value: 70 } }], 'metric')).toBe('2 sets: 10 reps, 8 reps (70%)');
  });
});
