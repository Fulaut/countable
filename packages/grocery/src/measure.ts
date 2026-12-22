import type { Measure, MeasureUnit } from '@countable/shared';

type Dimension = 'weight' | 'volume' | 'count';

/** Size of each unit in its dimension's base unit (g, ml or one). */
const UNITS: Record<MeasureUnit, { dimension: Dimension; size: number; step: number }> = {
  g: { dimension: 'weight', size: 1, step: 50 },
  kg: { dimension: 'weight', size: 1000, step: 0.25 },
  oz: { dimension: 'weight', size: 28.3495, step: 1 },
  lb: { dimension: 'weight', size: 453.592, step: 0.25 },
  ml: { dimension: 'volume', size: 1, step: 50 },
  l: { dimension: 'volume', size: 1000, step: 0.25 },
  tsp: { dimension: 'volume', size: 4.92892, step: 1 },
  tbsp: { dimension: 'volume', size: 14.7868, step: 1 },
  cup: { dimension: 'volume', size: 236.588, step: 0.25 },
  each: { dimension: 'count', size: 1, step: 1 },
};

const round = (n: number) => Math.round(n * 100) / 100;

export function isValidMeasure(m: Measure | undefined): m is Measure {
  return !!m && m.unit in UNITS && Number.isFinite(m.amount) && m.amount > 0;
}

export function sameDimension(a: MeasureUnit, b: MeasureUnit): boolean {
  return UNITS[a].dimension === UNITS[b].dimension;
}

/** `from` divided by `by`, or undefined when they can't be compared, such as cups and grams. */
export function ratio(from: Measure, by: Measure): number | undefined {
  if (!sameDimension(from.unit, by.unit) || by.amount <= 0) return undefined;
  return (from.amount * UNITS[from.unit].size) / (by.amount * UNITS[by.unit].size);
}

/** Adds two amounts in the larger of the two units, or undefined when they can't be added. */
export function addMeasures(a: Measure, b: Measure): Measure | undefined {
  if (!sameDimension(a.unit, b.unit)) return undefined;
  const unit = UNITS[a.unit].size >= UNITS[b.unit].size ? a.unit : b.unit;
  const base = a.amount * UNITS[a.unit].size + b.amount * UNITS[b.unit].size;
  return { amount: round(base / UNITS[unit].size), unit };
}

/** What to buy: you can't buy half an onion. */
export function toBuy(m: Measure): Measure {
  return m.unit === 'each' ? { amount: Math.ceil(round(m.amount)), unit: 'each' } : m;
}

/** One press of plus or minus. Never goes below one step. */
export function stepMeasure(m: Measure | undefined, direction: 1 | -1): Measure {
  const current = m ? toBuy(m) : { amount: 1, unit: 'each' as const };
  const { step } = UNITS[current.unit];
  const next = round(current.amount + direction * step);
  if (next > 0) return { ...current, amount: next };
  return { ...current, amount: Math.min(current.amount, step) };
}

export function formatMeasure(m: Measure): string {
  const { amount, unit } = toBuy(m);
  const n = String(round(amount));
  if (unit === 'each') return n;
  return `${n} ${unit === 'cup' && amount > 1 ? 'cups' : unit}`;
}
