import type { DiaryEntry, Food, UserProfile } from '@countable/shared';
import { describe, expect, it } from 'vitest';
import { addDays, daysEnding, isDayKey } from '../src/domain/days';
import { averageEnergy, remaining, summarize, upsertWeight } from '../src/domain/diary';
import { maintenanceEnergy, planGoal, referenceTargets, restingEnergy, targetStatus } from '../src/domain/goals';
import { fromFeetInches, parseNumber, toFeetInches, toKg } from '../src/domain/units';

const YEAR = 2026;
const person: UserProfile = { sex: 'male', birthYear: 1996, heightCm: 180, weightKg: 80, activity: 'moderate', units: 'metric' };
const oats: Food = { id: 'custom:o', source: 'custom', name: 'Oats', basis: 'g', nutrients: { energy: 380, protein: 13 }, servings: [] };
const entry = (over: Partial<DiaryEntry> = {}): DiaryEntry => ({ id: '1', day: '2026-01-01', meal: 'breakfast', food: oats, quantity: 50, loggedAt: '', ...over });

describe('goals', () => {
  it('uses Mifflin-St Jeor', () => {
    expect(restingEnergy(person, YEAR)).toBe(1780); // 800 + 1125 - 150 + 5
    expect(maintenanceEnergy(person, YEAR)).toBeCloseTo(2759);
  });
  it('sets a deficit from the weekly rate, and macros add up to calories', () => {
    const { goal, notes } = planGoal(person, { direction: 'lose', weeklyRateKg: 0.5, targetWeightKg: 75 }, YEAR);
    expect(goal.targets.energy).toEqual({ max: 2210 });
    const kcal = goal.targets.protein!.min! * 4 + goal.targets.carbs!.min! * 4 + goal.targets.fat!.min! * 9;
    expect(Math.abs(kcal - 2210)).toBeLessThanOrEqual(4);
    expect(notes).toEqual([]);
  });
  it('never goes under the calorie floor, and says so', () => {
    const small: UserProfile = { ...person, sex: 'female', heightCm: 155, weightKg: 55, activity: 'sedentary' };
    const { goal, notes } = planGoal(small, { direction: 'lose', weeklyRateKg: 1 }, YEAR);
    expect(goal.targets.energy!.max).toBe(1200);
    expect(notes).toHaveLength(1);
  });
  it('does not plan weight loss for minors or people under a healthy weight', () => {
    expect(planGoal({ ...person, birthYear: 2010 }, { direction: 'lose', weeklyRateKg: 0.5 }, YEAR).goal.direction).toBe('maintain');
    expect(planGoal({ ...person, weightKg: 55 }, { direction: 'lose', weeklyRateKg: 0.5 }, YEAR).goal.direction).toBe('maintain');
  });
  it('raises a target weight that is too low and caps the pace', () => {
    const { goal } = planGoal(person, { direction: 'lose', weeklyRateKg: 3, targetWeightKg: 45 }, YEAR);
    expect(goal.targetWeightKg).toBeCloseTo(59.9);
    expect(goal.weeklyRateKg).toBe(1);
  });
  it('varies reference intakes by sex and age', () => {
    expect(referenceTargets({ ...person, sex: 'female' }, YEAR).iron!.min).toBe(18);
    expect(referenceTargets({ ...person, sex: 'female', birthYear: 1960 }, YEAR).iron!.min).toBe(8);
    expect(referenceTargets({ ...person, birthYear: 1950 }, YEAR).vitaminD!.min).toBe(20);
  });
  it('judges amounts against ranges, limits and aims', () => {
    expect(targetStatus(2400, { min: 1500, max: 2300 })).toBe('over');
    expect(targetStatus(98, { min: 100, max: 100 })).toBe('met');
    expect(targetStatus(98, { min: 100 })).toBe('under');
    expect(targetStatus(5, undefined)).toBe('none');
  });
});

describe('diary', () => {
  it('totals a day overall and per meal', () => {
    const s = summarize([entry(), entry({ id: '2', meal: 'snacks', quantity: 100 })]);
    expect(s.totals.energy).toBeCloseTo(570);
    expect(s.byMeal.breakfast.totals.energy).toBeCloseTo(190);
    expect(s.missing.iron).toBe(2);
  });
  it('averages only days with something logged', () => {
    const days = daysEnding('2026-01-02', 7);
    expect(averageEnergy(days, { '2026-01-01': [entry()], '2026-01-02': [] })).toEqual({ average: 190, loggedDays: 1 });
  });
  it('never reports a negative remainder', () => {
    const { goal } = planGoal(person, { direction: 'maintain', weeklyRateKg: 0 }, YEAR);
    expect(remaining(goal, { energy: 9999 }).energy).toBe(0);
  });
  it('keeps one weight per day, in order', () => {
    expect(upsertWeight([{ day: '2026-01-02', kg: 80 }], { day: '2026-01-01', kg: 81 }).map((w) => w.kg)).toEqual([81, 80]);
    expect(upsertWeight([{ day: '2026-01-02', kg: 80 }], { day: '2026-01-02', kg: 79 })).toHaveLength(1);
  });
});

describe('days and units', () => {
  it('steps across months and years', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
    expect(isDayKey('2026-02-30')).toBe(false);
  });
  it('converts and parses', () => {
    expect(toFeetInches(fromFeetInches(5, 11))).toEqual({ feet: 5, inches: 11 });
    expect(toKg(220, 'imperial')).toBeCloseTo(99.79, 2);
    expect(parseNumber('1,5')).toBe(1.5);
    expect(parseNumber('abc')).toBeUndefined();
    expect(parseNumber('')).toBeUndefined();
  });
});
