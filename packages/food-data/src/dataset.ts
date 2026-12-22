import type { NutrientId } from './nutrients';
import { USDA_ATTRIBUTION } from './sources/usda';
import type { Food, NutrientProfile } from './types';
import { densityFromServings } from './units';

/** Compact form of the USDA generic foods: nutrient columns once, one array per food. */
export interface Dataset {
  version: 1;
  nutrients: NutrientId[];
  foods: [fdcId: number, name: string, category: string, values: (number | null)[], servings: [count: number, unit: string, grams: number][]][];
}

export function decodeDataset(data: Dataset): Food[] {
  if (data.version !== 1) throw new Error('Unsupported dataset version');
  return data.foods.map(([fdcId, name, category, values, rows]) => {
    const nutrients: NutrientProfile = {};
    data.nutrients.forEach((key, i) => {
      const v = values[i];
      if (v !== null && v !== undefined) nutrients[key] = v;
    });
    const servings = rows.map(([count, unit, amount], i) => ({ id: `p${i}`, label: `${count} ${unit}`, amount, count, unit }));
    const density = densityFromServings(servings);
    return {
      id: `usda:${fdcId}`, source: 'usda', name, kind: 'generic', ...(category && { category }), basis: 'g', nutrients, servings,
      ...(density && { densityGPerMl: density }), detail: 'full', attribution: USDA_ATTRIBUTION,
    };
  });
}

export function encodeDataset(foods: Food[], nutrients: NutrientId[]): Dataset {
  const round = (n: number) => Number(n.toPrecision(5));
  return {
    version: 1,
    nutrients,
    foods: foods.map((f) => [
      Number(f.id.replace('usda:', '')), f.name, f.category ?? '',
      nutrients.map((k) => (f.nutrients[k] === undefined ? null : round(f.nutrients[k]!))),
      f.servings.map((p) => [p.count, p.unit, p.amount]),
    ]),
  };
}
