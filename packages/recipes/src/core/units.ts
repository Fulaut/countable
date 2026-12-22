import type { Measure, MeasureUnit, Serving } from '@countable/shared';
import type { DetailedFood } from '../types';
import { words } from './text';

const MASS: Partial<Record<string, number>> = { g: 1, kg: 1000, oz: 28.3495, lb: 453.592 };
const VOLUME: Partial<Record<string, number>> = { ml: 1, l: 1000, tsp: 4.92892, tbsp: 14.7868, cup: 236.588, floz: 29.5735 };
/** Unit words as they appear in serving labels, after `words()` has made them singular. */
const LABEL_UNITS: Record<string, string> = {
  teaspoon: 'tsp', tablespoon: 'tbsp', milliliter: 'ml', millilitre: 'ml', liter: 'l', litre: 'l', gram: 'g', ounce: 'oz', pound: 'lb',
};

/** Between two weights, two volumes, or a unit and itself; null otherwise. */
export function convert(m: Measure, to: MeasureUnit): number | null {
  if (m.unit === to) return m.amount;
  for (const table of [MASS, VOLUME]) {
    const [a, b] = [table[m.unit], table[to]];
    if (a !== undefined && b !== undefined) return (m.amount * a) / b;
  }
  return null;
}

interface ParsedServing { count: number; unit: string; words: string[]; amount: number }

function parseServing(s: Serving): ParsedServing | null {
  const m = /^\s*(\d+(?:\.\d+)?|\.\d+)?\s*(?:(\d+)\/(\d+))?\s*(.*)$/.exec(s.label.toLowerCase());
  if (!m || !(s.amount > 0)) return null;
  const count = m[1] === undefined && m[2] === undefined ? 1 : Number(m[1] ?? 0) + (m[2] ? Number(m[2]) / Number(m[3]) : 0);
  const w = words((m[4] ?? '').replace(/^(fl\.? ?oz|fluid ounces?)/, 'floz'));
  const unit = LABEL_UNITS[w[0] ?? ''] ?? w[0] ?? '';
  return count > 0 && Number.isFinite(count) ? { count, unit, words: w, amount: s.amount } : null;
}

export interface Amount {
  /** In the food's basis: grams, or ml for a liquid. */
  value: number;
  /** False when a density had to be assumed. */
  exact: boolean;
}

/** How much of a food a measure is, using the food's own servings. Null when they cannot tell. */
export function amountFor(m: Measure, name: string, food: Pick<DetailedFood, 'basis' | 'servings' | 'densityGPerMl'>): Amount | null {
  const exact = (value: number): Amount => ({ value, exact: true });
  const mass = MASS[m.unit];
  const volume = VOLUME[m.unit];
  if (food.basis === 'g' && mass) return exact(m.amount * mass);
  if (food.basis === 'ml' && volume) return exact(m.amount * volume);
  const density = food.densityGPerMl;
  // Weighed liquid: 1 g per ml is close for drinks, but not exact.
  if (food.basis === 'ml' && mass) return { value: (m.amount * mass) / (density ?? 1), exact: density !== undefined };

  const servings = food.servings.flatMap((s) => parseServing(s) ?? []);
  if (volume) {
    const s = servings.find((x) => x.unit === m.unit) ?? servings.find((x) => VOLUME[x.unit]);
    return s ? exact((m.amount * volume * s.amount) / (s.count * VOLUME[s.unit]!)) : density ? exact(m.amount * volume * density) : null;
  }
  const nameWords = words(name);
  // A slice of onion is not an onion: parts only count when the ingredient names them.
  const counted = servings.filter((s) => !VOLUME[s.unit] && !MASS[s.unit] && !s.words.some((w) => PARTS.has(w) && !nameWords.includes(w)));
  const by = (list: string[]) => list.map((w) => counted.find((s) => s.words.includes(w))).find(Boolean);
  // "Garlic clove" and "large egg" name their serving. Otherwise take a whole one, never a slice.
  const s = by(nameWords.filter((w) => SERVING_WORDS.has(w))) ?? by(['medium', 'whole', 'large', 'each', 'fruit', 'item', 'small'])
    ?? counted.find((x) => !SERVING_WORDS.has(x.unit) && nameWords.includes(x.unit));
  return s ? exact((m.amount * s.amount) / s.count) : null;
}

const SERVING_WORDS = new Set([
  'small', 'medium', 'large', 'extra', 'clove', 'slice', 'can', 'stalk', 'sprig', 'leaf', 'head', 'bunch', 'fillet', 'breast',
  'thigh', 'drumstick', 'wing', 'patty', 'link', 'strip', 'stick', 'ear', 'spear', 'wedge', 'half', 'package', 'packet', 'bottle',
  'jar', 'tortilla', 'piece', 'bar', 'floret', 'ring', 'cube', 'rasher', 'loaf', 'bulb', 'scoop',
]);

const PARTS = new Set(['slice', 'ring', 'wedge', 'strip', 'leaf', 'half', 'clove', 'spear', 'sprig', 'floret', 'cube', 'piece', 'quarter', 'stick', 'packet', 'container', 'can', 'serving']);

export const tidy = (n: number) => (n >= 100 ? Math.round(n) : Math.round(n * 100) / 100);

export function formatMeasure(m: Measure | undefined): string {
  if (!m) return 'Amount not set';
  const n = m.amount >= 20 ? Math.round(m.amount) : Math.round(m.amount * 100) / 100;
  if (m.unit === 'each') return `${n}`;
  return m.unit === 'cup' && n > 1 ? `${n} cups` : `${n} ${m.unit}`;
}
