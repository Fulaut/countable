const KG_PER_LB = 0.45359237;
const CM_PER_IN = 2.54;

export type Units = 'metric' | 'imperial';

export const weightUnit = (units: Units) => (units === 'metric' ? 'kg' : 'lb');
export const fromKg = (kg: number, units: Units) => (units === 'metric' ? kg : kg / KG_PER_LB);
export const toKg = (value: number, units: Units) => (units === 'metric' ? value : value * KG_PER_LB);

export function toFeetInches(cm: number): { feet: number; inches: number } {
  const total = Math.round(cm / CM_PER_IN);
  return { feet: Math.floor(total / 12), inches: total % 12 };
}
export const fromFeetInches = (feet: number, inches: number) => (feet * 12 + inches) * CM_PER_IN;

export function round(value: number, digits = 0): number {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}

/** Whole numbers when large, more digits when small. */
export function formatAmount(value: number): string {
  const digits = value >= 100 ? 0 : value >= 1 ? 1 : 2;
  return round(value, digits).toLocaleString();
}

/** Reads '1.5' and '1,5'. Returns undefined for anything that isn't a plain number. */
export function parseNumber(text: string): number | undefined {
  const t = text.trim().replace(',', '.');
  if (!/^\d*\.?\d+$|^\d+\.$/.test(t)) return undefined;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
}
