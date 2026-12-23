import type { NutrientId, NutrientProfile } from './nutrients';

/** Calendar day in the person's own time zone, 'YYYY-MM-DD'. */
export type DayKey = string;
/** ISO 8601 instant, e.g. '2026-12-22T18:30:00Z'. */
export type Timestamp = string;

// ---------------------------------------------------------------- Food

export type FoodSource = 'usda' | 'openfoodfacts' | 'custom' | 'recipe';

export interface Serving {
  id: string;
  /** What one of these is, e.g. '1 cup, sliced' or '1 bar'. */
  label: string;
  /** Weight in grams, or volume in ml when the food's basis is 'ml'. */
  amount: number;
}

export interface Food {
  /** Globally unique, prefixed by source: 'usda:171688', 'openfoodfacts:0123…'. */
  id: string;
  source: FoodSource;
  name: string;
  brand?: string;
  /** GTIN/UPC/EAN digits only. */
  barcode?: string;
  category?: string;
  imageUrl?: string;
  /** Nutrients are per 100 of this unit. */
  basis: 'g' | 'ml';
  /** Per 100 g, or per 100 ml when basis is 'ml'. */
  nutrients: NutrientProfile;
  /** Named servings, most natural first. May be empty; plain g/ml always works. */
  servings: Serving[];
  /** As declared by the source. Missing means not known, never "none". */
  allergens?: string[];
  ingredientsText?: string;
}

// ---------------------------------------------------------------- Diary

export const MEALS = ['breakfast', 'lunch', 'dinner', 'snacks'] as const;
export type Meal = (typeof MEALS)[number];

export interface DiaryEntry {
  id: string;
  day: DayKey;
  meal: Meal;
  /** Copy of the food as logged, so later database changes don't rewrite history. */
  food: Food;
  /** How many of `serving`, or how many g/ml when there is no serving. */
  quantity: number;
  serving?: Serving;
  loggedAt: Timestamp;
}

export interface WeightEntry {
  day: DayKey;
  kg: number;
}

// ---------------------------------------------------------------- Goals

export type Sex = 'female' | 'male';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'veryActive';
export type GoalDirection = 'lose' | 'maintain' | 'gain';

export interface UserProfile {
  /** Used only in the energy formula, which is defined for these two. */
  sex: Sex;
  birthYear: number;
  heightCm: number;
  weightKg: number;
  activity: ActivityLevel;
  units: 'metric' | 'imperial';
}

export interface NutrientTarget {
  /** Aim to reach at least this. */
  min?: number;
  /** Aim to stay at or under this. */
  max?: number;
}

export interface Goal {
  direction: GoalDirection;
  /** Positive number of kg per week; 0 for 'maintain'. */
  weeklyRateKg: number;
  targetWeightKg?: number;
  /** Daily targets, in the units from NUTRIENTS. Always has energy and macros. */
  targets: Partial<Record<NutrientId, NutrientTarget>>;
}

export type Diet = 'omnivore' | 'pescatarian' | 'vegetarian' | 'vegan';

export interface FoodPreferences {
  diet: Diet;
  /** Hard exclusions. Never suggest these. */
  allergies: string[];
  dislikes: string[];
  /** Foods the person finds hard to resist and wants help avoiding while shopping. */
  cravings: string[];
}

// ---------------------------------------------------------------- Workouts

export interface Exercise {
  /** 'bench-press' for built-in ones, 'custom:…' for the person's own. */
  id: string;
  name: string;
  /** Filled in when it is added to a workout. */
  sets?: WorkoutSet[];
}

/** How hard a set was: rate of perceived exertion (1 to 10), or percent of a one-rep maximum. */
export interface Intensity {
  kind: 'rpe' | 'percent';
  value: number;
}

export interface WorkoutSet {
  reps: number;
  /** Missing for bodyweight exercises. */
  weightKg?: number;
  intensity?: Intensity;
}

export interface LoggedExercise {
  id: string;
  exerciseId: string;
  /** Copied, so renaming or deleting an exercise doesn't change history. */
  name: string;
  sets: WorkoutSet[];
  comment?: string;
}

export interface Workout {
  id: string;
  day: DayKey;
  name: string;
  exercises: LoggedExercise[];
  comment?: string;
  loggedAt: Timestamp;
}

/** A workout to start from. */
export interface WorkoutPreset {
  id: string;
  name: string;
  exercises: { exerciseId: string; name: string; sets: WorkoutSet[] }[];
}

// ---------------------------------------------------------------- Fridge and recipes

/** Units for kitchen and shopping amounts. 'each' covers countable things. */
export type MeasureUnit = 'g' | 'kg' | 'ml' | 'l' | 'oz' | 'lb' | 'tsp' | 'tbsp' | 'cup' | 'each';

export interface Measure {
  amount: number;
  unit: MeasureUnit;
}

export interface FridgeItem {
  id: string;
  name: string;
  /** Missing means "some, amount not known". */
  quantity?: Measure;
  /** Link to a database food, when matched. */
  foodId?: string;
  location: 'fridge' | 'freezer' | 'pantry';
  expiresOn?: DayKey;
  addedAt: Timestamp;
}

export interface RecipeIngredient {
  name: string;
  quantity: Measure;
  /** Weight used for nutrition, when known. */
  grams?: number;
  foodId?: string;
  /** The fridge item this comes from, so cooking can use it up. */
  fridgeItemId?: string;
  /**
   * True when the person already has it. False goes to the shopping list.
   * When the fridge holds only part of the amount there are two rows: one true
   * for what is there, one false for the shortfall.
   */
  inFridge: boolean;
  optional?: boolean;
}

export interface Recipe {
  id: string;
  title: string;
  summary: string;
  servings: number;
  prepMinutes: number;
  cookMinutes: number;
  ingredients: RecipeIngredient[];
  steps: string[];
  /** Per serving, not per 100 g. */
  nutrientsPerServing: NutrientProfile;
  /** 'calculated' from matched foods, or 'estimated' when the AI supplied any of it. */
  nutritionBasis: 'calculated' | 'estimated';
  /** Things to check before cooking. Show these wherever the recipe is shown. */
  warnings?: string[];
  createdAt: Timestamp;
}

export interface PlannedMeal {
  id: string;
  /** Several entries may use 'snacks', for snacks between meals. */
  meal: Meal;
  /** Snacks are recipes too, even when it is only yogurt and berries. */
  recipe: Recipe;
  /** How many servings the person eats. The recipe may make more. */
  servings: number;
  /** When it was added to the diary. */
  loggedAt?: Timestamp;
  /** When its missing ingredients went on the shopping list. */
  listedAt?: Timestamp;
}

/** A day of meals and snacks built to reach the person's targets. */
export interface DayPlan {
  id: string;
  day: DayKey;
  /** What the plan was aiming for, such as energy 2600 and protein 200. */
  aimedFor: NutrientProfile;
  meals: PlannedMeal[];
  /** For example, that the plan falls short of a target, and by how much. */
  warnings?: string[];
  createdAt: Timestamp;
}

// ---------------------------------------------------------------- Shopping

export type Aisle =
  | 'produce' | 'meat-seafood' | 'dairy-eggs' | 'bakery' | 'pantry'
  | 'frozen' | 'beverages' | 'snacks-sweets' | 'household' | 'other';

export interface ShoppingListItem {
  id: string;
  name: string;
  quantity?: Measure;
  aisle: Aisle;
  checked: boolean;
  /** Why it is on the list. */
  origin: 'manual' | 'recipe' | 'staple';
  recipeId?: string;
  foodId?: string;
  /** Set once matched to something a store sells. */
  product?: StoreProduct;
  addedAt: Timestamp;
}

export interface StoreProduct {
  retailer: string;
  productId: string;
  name: string;
  /** Integer cents. Missing when the store does not tell us. */
  priceCents?: number;
  currency: 'USD';
  url?: string;
  imageUrl?: string;
  barcode?: string;
}
