import type { MeasureUnit } from '@countable/shared';

export const UNITS: { value: MeasureUnit; label: string }[] = (['each', 'g', 'kg', 'oz', 'lb', 'ml', 'l', 'cup'] as const)
  .map((u) => ({ value: u, label: u === 'each' ? 'items' : u }));
