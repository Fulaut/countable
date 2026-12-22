import type { ActivityLevel, Goal, GoalDirection, NutrientId, NutrientTarget, Sex, UserProfile } from '@countable/shared';
import { round } from './units';

const ACTIVITY_FACTOR: Record<ActivityLevel, number> = {
  sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, veryActive: 1.9,
};

/** Usual lower limits for eating without medical supervision. */
const ENERGY_FLOOR: Record<Sex, number> = { female: 1200, male: 1500 };
const KCAL_PER_KG = 7700;
const HEALTHY_BMI_MIN = 18.5;
export const MAX_WEEKLY_RATE_KG = 1;
export const ADULT_AGE = 18;

export const ageIn = (profile: UserProfile, year: number) => year - profile.birthYear;
export const bmi = (kg: number, heightCm: number) => kg / (heightCm / 100) ** 2;
export const minHealthyWeightKg = (heightCm: number) => HEALTHY_BMI_MIN * (heightCm / 100) ** 2;

/** Mifflin-St Jeor resting energy, kcal per day. */
export function restingEnergy(p: UserProfile, year: number): number {
  return 10 * p.weightKg + 6.25 * p.heightCm - 5 * ageIn(p, year) + (p.sex === 'male' ? 5 : -161);
}

export const maintenanceEnergy = (p: UserProfile, year: number) => restingEnergy(p, year) * ACTIVITY_FACTOR[p.activity];

export interface GoalInput {
  direction: GoalDirection;
  weeklyRateKg: number;
  targetWeightKg?: number;
}

export interface GoalPlan {
  goal: Goal;
  maintenance: number;
  /** Things the person should know about how the plan was adjusted. */
  notes: string[];
}

export function planGoal(profile: UserProfile, input: GoalInput, year: number): GoalPlan {
  const notes: string[] = [];
  const maintenance = maintenanceEnergy(profile, year);
  let { direction, targetWeightKg } = input;

  if (direction === 'lose') {
    if (ageIn(profile, year) < ADULT_AGE) {
      direction = 'maintain';
      notes.push('Weight loss targets are for adults, so this plan keeps your weight steady. A doctor or dietitian can help with a plan made for you.');
    } else if (bmi(profile.weightKg, profile.heightCm) < HEALTHY_BMI_MIN) {
      direction = 'maintain';
      notes.push('Your weight is already below the healthy range for your height, so this plan keeps it steady.');
    } else if (targetWeightKg !== undefined && bmi(targetWeightKg, profile.heightCm) < HEALTHY_BMI_MIN) {
      targetWeightKg = round(minHealthyWeightKg(profile.heightCm), 1);
      notes.push('The target weight was below the healthy range for your height, so it was raised to the lowest healthy weight.');
    }
  }
  const rate = direction === 'maintain' ? 0 : Math.min(Math.abs(input.weeklyRateKg), MAX_WEEKLY_RATE_KG);
  const shift = (rate * KCAL_PER_KG) / 7;
  let energy = maintenance + (direction === 'lose' ? -shift : direction === 'gain' ? shift : 0);
  const floor = ENERGY_FLOOR[profile.sex];
  if (energy < floor) {
    energy = floor;
    if (direction === 'lose') {
      notes.push(`Calories stay at ${floor.toLocaleString()} a day, the usual minimum without medical advice, so progress may be slower than the pace you picked.`);
    }
  }
  energy = Math.round(energy / 10) * 10;

  return {
    goal: {
      direction,
      weeklyRateKg: rate,
      targetWeightKg: direction === 'maintain' ? undefined : targetWeightKg,
      targets: targetsFor(profile, direction, energy, year),
    },
    maintenance: Math.round(maintenance),
    notes,
  };
}

function targetsFor(p: UserProfile, direction: GoalDirection, energy: number, year: number): Goal['targets'] {
  const protein = Math.round(Math.min(p.weightKg * (direction === 'maintain' ? 1.2 : 1.6), (energy * 0.35) / 4));
  const fat = Math.round((energy * 0.3) / 9);
  const carbs = Math.round((energy - protein * 4 - fat * 9) / 4);
  return { ...referenceTargets(p, year), ...energyAndMacros(direction, { energy, protein, carbs, fat }, energy) };
}

export interface MacroPlan { energy: number; protein: number; carbs: number; fat: number }

/** Targets that follow from calories and macros. Also used when they are edited by hand. */
export function energyAndMacros(direction: GoalDirection, m: MacroPlan, energy = m.energy): Goal['targets'] {
  const aim = (v: number): NutrientTarget => ({ min: v, max: v });
  return {
    energy: direction === 'lose' ? { max: m.energy } : direction === 'gain' ? { min: m.energy } : aim(m.energy),
    protein: { min: m.protein },
    carbs: aim(m.carbs),
    fat: aim(m.fat),
    // Dietary Guidelines for Americans: each under 10% of calories.
    saturatedFat: { max: Math.round((energy * 0.1) / 9) },
    addedSugars: { max: Math.round((energy * 0.1) / 4) },
  };
}

/**
 * Daily RDA or AI from the US/Canada Dietary Reference Intakes, by sex and age.
 * Sodium and potassium use the 2019 update. Maximums are given only where the
 * reference applies to food; the niacin, folate and magnesium limits cover
 * supplements, so they are left out. Not adjusted for pregnancy or breastfeeding.
 */
export function referenceTargets(p: UserProfile, year: number): Goal['targets'] {
  const age = ageIn(p, year);
  const f = p.sex === 'female';
  if (age < 19) {
    return {
      fiber: { min: f ? 26 : 38 }, sodium: { min: 1500, max: 2300 }, potassium: { min: f ? 2300 : 3000 },
      calcium: { min: 1300, max: 3000 }, iron: { min: f ? 15 : 11, max: 45 }, magnesium: { min: f ? 360 : 410 },
      phosphorus: { min: 1250, max: 4000 }, zinc: { min: f ? 9 : 11, max: 34 }, copper: { min: 0.89, max: 8 },
      selenium: { min: 55, max: 400 }, vitaminA: { min: f ? 700 : 900 }, vitaminC: { min: f ? 65 : 75, max: 1800 },
      vitaminD: { min: 15, max: 100 }, vitaminE: { min: 15 }, vitaminK: { min: 75 },
      thiamin: { min: f ? 1 : 1.2 }, riboflavin: { min: f ? 1 : 1.3 }, niacin: { min: f ? 14 : 16 },
      vitaminB6: { min: f ? 1.2 : 1.3 }, folate: { min: 400 }, vitaminB12: { min: 2.4 },
    };
  }
  const over50 = age > 50;
  const over70 = age > 70;
  return {
    fiber: { min: over50 ? (f ? 21 : 30) : f ? 25 : 38 },
    sodium: { min: 1500, max: 2300 },
    potassium: { min: f ? 2600 : 3400 },
    calcium: { min: over70 || (over50 && f) ? 1200 : 1000, max: over50 ? 2000 : 2500 },
    iron: { min: f && !over50 ? 18 : 8, max: 45 },
    magnesium: { min: age <= 30 ? (f ? 310 : 400) : f ? 320 : 420 },
    phosphorus: { min: 700, max: over70 ? 3000 : 4000 },
    zinc: { min: f ? 8 : 11, max: 40 },
    copper: { min: 0.9, max: 10 },
    selenium: { min: 55, max: 400 },
    vitaminA: { min: f ? 700 : 900 },
    vitaminC: { min: f ? 75 : 90, max: 2000 },
    vitaminD: { min: over70 ? 20 : 15, max: 100 },
    vitaminE: { min: 15 },
    vitaminK: { min: f ? 90 : 120 },
    thiamin: { min: f ? 1.1 : 1.2 },
    riboflavin: { min: f ? 1.1 : 1.3 },
    niacin: { min: f ? 14 : 16 },
    vitaminB6: { min: over50 ? (f ? 1.5 : 1.7) : 1.3 },
    folate: { min: 400 },
    vitaminB12: { min: 2.4 },
  };
}

/** The number shown as "of X": what to reach, or the limit when there is only a limit. */
export function targetValue(goal: Goal, id: NutrientId): number | undefined {
  const t = goal.targets[id];
  return t?.min ?? t?.max;
}

export type TargetStatus = 'none' | 'under' | 'met' | 'over';
export function targetStatus(amount: number, target?: NutrientTarget): TargetStatus {
  if (!target || (target.min === undefined && target.max === undefined)) return 'none';
  // Within 5% of an exact aim counts as met; nobody eats to the gram.
  const slack = target.min !== undefined && target.min === target.max ? 0.05 : 0;
  if (target.max !== undefined && amount > target.max * (1 + slack)) return 'over';
  if (target.min !== undefined && amount < target.min * (1 - slack)) return 'under';
  return 'met';
}
