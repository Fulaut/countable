import type { ActivityLevel, GoalDirection, Sex, UserProfile } from '@countable/shared';
import { Choice, Field, Txt } from '@countable/ui';
import { useState } from 'react';
import { View } from 'react-native';
import type { GoalInput } from '../domain/goals';
import { fromFeetInches, fromKg, parseNumber, round, toFeetInches, toKg, weightUnit, type Units } from '../domain/units';

export interface BodyForm {
  units: Units; sex?: Sex; year: string; cm: string; feet: string; inches: string; weight: string; activity: ActivityLevel;
}
export interface GoalForm { direction: GoalDirection; pace: string; target: string }

/** US, Liberia and Myanmar use pounds and feet. */
export function defaultUnits(locale = Intl.DateTimeFormat().resolvedOptions().locale): Units {
  return /-(US|LR|MM)\b/.test(locale) ? 'imperial' : 'metric';
}

export const emptyBody = (): BodyForm => ({ units: defaultUnits(), year: '', cm: '', feet: '', inches: '', weight: '', activity: 'light' });

export function bodyFrom(p: UserProfile): BodyForm {
  const { feet, inches } = toFeetInches(p.heightCm);
  return {
    units: p.units, sex: p.sex, year: String(p.birthYear), cm: String(round(p.heightCm)), feet: String(feet), inches: String(inches),
    weight: String(round(fromKg(p.weightKg, p.units), 1)), activity: p.activity,
  };
}

export function profileFrom(f: BodyForm, thisYear: number): UserProfile | undefined {
  const birthYear = parseNumber(f.year);
  const feet = parseNumber(f.feet);
  const heightCm = f.units === 'metric' ? parseNumber(f.cm) : feet === undefined ? undefined : fromFeetInches(feet, parseNumber(f.inches) ?? 0);
  const weight = parseNumber(f.weight);
  if (!f.sex || birthYear === undefined || heightCm === undefined || weight === undefined) return undefined;
  const weightKg = toKg(weight, f.units);
  const age = thisYear - birthYear;
  if (!Number.isInteger(birthYear) || age < 13 || age > 110 || heightCm < 100 || heightCm > 250 || weightKg < 25 || weightKg > 400) return undefined;
  return { sex: f.sex, birthYear, heightCm, weightKg, activity: f.activity, units: f.units };
}

export function BodyFields({ form, onChange }: { form: BodyForm; onChange: (form: BodyForm) => void }) {
  const set = (patch: Partial<BodyForm>) => onChange({ ...form, ...patch });
  function switchUnits(units: Units) {
    if (units === form.units) return;
    const weight = parseNumber(form.weight);
    const cm = parseNumber(form.cm);
    const feet = parseNumber(form.feet);
    const height = units === 'metric'
      ? feet === undefined ? {} : { cm: String(round(fromFeetInches(feet, parseNumber(form.inches) ?? 0))) }
      : cm === undefined ? {} : { feet: String(toFeetInches(cm).feet), inches: String(toFeetInches(cm).inches) };
    set({ units, ...height, weight: weight === undefined ? form.weight : String(round(fromKg(toKg(weight, form.units), units), 1)) });
  }
  return (
    <>
      <Choice label="Units" value={form.units} onChange={switchUnits} options={[{ value: 'imperial', label: 'Pounds, feet' }, { value: 'metric', label: 'Kilograms, centimeters' }]} />
      <View style={{ gap: 6 }}>
        <Txt variant="small" bold>Sex</Txt>
        <Choice label="Sex" value={form.sex} onChange={(sex) => set({ sex })} options={[{ value: 'female', label: 'Female' }, { value: 'male', label: 'Male' }]} />
        <Txt variant="small" muted>The energy formula only has these two versions. Pick the one that fits your body best.</Txt>
      </View>
      <Field label="Year of birth" keyboardType="number-pad" maxLength={4} value={form.year} onChangeText={(year) => set({ year })} />
      {form.units === 'metric' ? (
        <Field label="Height" suffix="cm" keyboardType="decimal-pad" value={form.cm} onChangeText={(cm) => set({ cm })} />
      ) : (
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ flex: 1 }}><Field label="Height, feet" suffix="ft" keyboardType="number-pad" value={form.feet} onChangeText={(feet) => set({ feet })} /></View>
          <View style={{ flex: 1 }}><Field label="Inches" suffix="in" keyboardType="number-pad" value={form.inches} onChangeText={(inches) => set({ inches })} /></View>
        </View>
      )}
      <Field label="Weight" suffix={weightUnit(form.units)} keyboardType="decimal-pad" value={form.weight} onChangeText={(weight) => set({ weight })} />
      <View style={{ gap: 6 }}>
        <Txt variant="small" bold>Activity</Txt>
        <Choice label="Activity" value={form.activity} onChange={(activity) => set({ activity })} options={[
          { value: 'sedentary', label: 'Mostly sitting', detail: 'Desk work, little exercise' },
          { value: 'light', label: 'Lightly active', detail: 'Light exercise 1 to 3 days a week' },
          { value: 'moderate', label: 'Active', detail: 'Exercise 3 to 5 days a week' },
          { value: 'active', label: 'Very active', detail: 'Hard exercise most days' },
          { value: 'veryActive', label: 'Extremely active', detail: 'Physical job plus training' },
        ]} />
      </View>
    </>
  );
}

const PACES: Record<Units, { value: string; label: string }[]> = {
  metric: [{ value: '0.25', label: '0.25 kg' }, { value: '0.5', label: '0.5 kg' }, { value: '0.75', label: '0.75 kg' }],
  imperial: [{ value: '0.25', label: '½ lb' }, { value: '0.5', label: '1 lb' }, { value: '0.75', label: '1½ lb' }],
};
const LB_PACE: Record<string, number> = { '0.25': 0.5, '0.5': 1, '0.75': 1.5 };

export function goalInputFrom(f: GoalForm, units: Units): GoalInput {
  const target = parseNumber(f.target);
  return {
    direction: f.direction,
    weeklyRateKg: f.direction === 'maintain' ? 0 : units === 'metric' ? Number(f.pace) : toKg(LB_PACE[f.pace]!, units),
    targetWeightKg: target === undefined ? undefined : toKg(target, units),
  };
}

export function GoalFields({ form, units, onChange }: { form: GoalForm; units: Units; onChange: (form: GoalForm) => void }) {
  const set = (patch: Partial<GoalForm>) => onChange({ ...form, ...patch });
  return (
    <>
      <Choice label="Goal" value={form.direction} onChange={(direction) => set({ direction })} options={[
        { value: 'lose', label: 'Lose weight' }, { value: 'maintain', label: 'Stay the same' }, { value: 'gain', label: 'Gain weight' },
      ]} />
      {form.direction !== 'maintain' ? (
        <>
          <View style={{ gap: 6 }}>
            <Txt variant="small" bold>Pace per week</Txt>
            <Choice label="Pace per week" value={form.pace} onChange={(pace) => set({ pace })} options={PACES[units]} />
          </View>
          <Field label="Goal weight (optional)" suffix={weightUnit(units)} keyboardType="decimal-pad" value={form.target} onChangeText={(target) => set({ target })} />
        </>
      ) : null}
    </>
  );
}

export interface TargetForm { energy: string; protein: string; carbs: string; fat: string }

export function targetsFrom(f: TargetForm) {
  const [energy, protein, carbs, fat] = [f.energy, f.protein, f.carbs, f.fat].map(parseNumber);
  if (energy === undefined || protein === undefined || carbs === undefined || fat === undefined || energy < 800 || energy > 10_000) return undefined;
  return { energy, protein, carbs, fat };
}

/** Calories and macros by hand, for people who already know their numbers. */
export function TargetFields({ form, onChange }: { form: TargetForm; onChange: (form: TargetForm) => void }) {
  const t = targetsFrom(form);
  const fromMacros = t ? t.protein * 4 + t.carbs * 4 + t.fat * 9 : 0;
  function fill() {
    const energy = parseNumber(form.energy);
    const protein = parseNumber(form.protein);
    if (energy === undefined || protein === undefined) return;
    const rest = Math.max(0, energy - protein * 4);
    const fat = Math.round(Math.min(energy * 0.3, rest) / 9);
    onChange({ ...form, fat: String(fat), carbs: String(Math.round(Math.max(0, rest - fat * 9) / 4)) });
  }
  const field = (id: keyof TargetForm, label: string, suffix: string) => (
    <View style={{ width: '47%', flexGrow: 1 }}>
      <Field label={label} suffix={suffix} keyboardType="decimal-pad" value={form[id]} onChangeText={(v) => onChange({ ...form, [id]: v })} onBlur={() => { if ((id === 'energy' || id === 'protein') && !form.carbs && !form.fat) fill(); }} />
    </View>
  );
  const off = t !== undefined && Math.abs(fromMacros - t.energy) > t.energy * 0.05;
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {field('energy', 'Calories', 'kcal')}{field('protein', 'Protein', 'g')}{field('carbs', 'Carbs', 'g')}{field('fat', 'Fat', 'g')}
      </View>
      {off ? <Txt variant="small" muted>These macros add up to {Math.round(fromMacros).toLocaleString()} calories, not {t.energy.toLocaleString()}.</Txt> : null}
    </View>
  );
}
