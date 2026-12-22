/**
 * Every nutrient the app tracks. Ids carry no unit; the unit is fixed here and
 * all amounts everywhere in the codebase use it.
 *
 * `fdc` is the USDA FoodData Central nutrient number, for importers.
 */
export const NUTRIENTS = {
  energy: { label: 'Calories', unit: 'kcal', group: 'energy', fdc: '208' },

  protein: { label: 'Protein', unit: 'g', group: 'macro', fdc: '203' },
  carbs: { label: 'Carbs', unit: 'g', group: 'macro', fdc: '205' },
  fat: { label: 'Fat', unit: 'g', group: 'macro', fdc: '204' },

  fiber: { label: 'Fiber', unit: 'g', group: 'carb', fdc: '291' },
  sugars: { label: 'Sugars', unit: 'g', group: 'carb', fdc: '269' },
  addedSugars: { label: 'Added sugars', unit: 'g', group: 'carb', fdc: '539' },

  saturatedFat: { label: 'Saturated fat', unit: 'g', group: 'lipid', fdc: '606' },
  transFat: { label: 'Trans fat', unit: 'g', group: 'lipid', fdc: '605' },
  monounsaturatedFat: { label: 'Monounsaturated fat', unit: 'g', group: 'lipid', fdc: '645' },
  polyunsaturatedFat: { label: 'Polyunsaturated fat', unit: 'g', group: 'lipid', fdc: '646' },
  cholesterol: { label: 'Cholesterol', unit: 'mg', group: 'lipid', fdc: '601' },

  vitaminA: { label: 'Vitamin A', unit: 'µg', group: 'vitamin', fdc: '320' }, // RAE
  vitaminC: { label: 'Vitamin C', unit: 'mg', group: 'vitamin', fdc: '401' },
  vitaminD: { label: 'Vitamin D', unit: 'µg', group: 'vitamin', fdc: '328' },
  vitaminE: { label: 'Vitamin E', unit: 'mg', group: 'vitamin', fdc: '323' },
  vitaminK: { label: 'Vitamin K', unit: 'µg', group: 'vitamin', fdc: '430' },
  thiamin: { label: 'B1 (thiamin)', unit: 'mg', group: 'vitamin', fdc: '404' },
  riboflavin: { label: 'B2 (riboflavin)', unit: 'mg', group: 'vitamin', fdc: '405' },
  niacin: { label: 'B3 (niacin)', unit: 'mg', group: 'vitamin', fdc: '406' },
  vitaminB6: { label: 'B6', unit: 'mg', group: 'vitamin', fdc: '415' },
  folate: { label: 'Folate', unit: 'µg', group: 'vitamin', fdc: '435' }, // DFE
  vitaminB12: { label: 'B12', unit: 'µg', group: 'vitamin', fdc: '418' },

  calcium: { label: 'Calcium', unit: 'mg', group: 'mineral', fdc: '301' },
  iron: { label: 'Iron', unit: 'mg', group: 'mineral', fdc: '303' },
  magnesium: { label: 'Magnesium', unit: 'mg', group: 'mineral', fdc: '304' },
  phosphorus: { label: 'Phosphorus', unit: 'mg', group: 'mineral', fdc: '305' },
  potassium: { label: 'Potassium', unit: 'mg', group: 'mineral', fdc: '306' },
  sodium: { label: 'Sodium', unit: 'mg', group: 'mineral', fdc: '307' },
  zinc: { label: 'Zinc', unit: 'mg', group: 'mineral', fdc: '309' },
  copper: { label: 'Copper', unit: 'mg', group: 'mineral', fdc: '312' },
  selenium: { label: 'Selenium', unit: 'µg', group: 'mineral', fdc: '317' },
} as const satisfies Record<string, NutrientMeta>;

export type NutrientUnit = 'kcal' | 'g' | 'mg' | 'µg';
export type NutrientGroup = 'energy' | 'macro' | 'carb' | 'lipid' | 'vitamin' | 'mineral';
export interface NutrientMeta {
  label: string;
  unit: NutrientUnit;
  group: NutrientGroup;
  fdc: string;
}

export type NutrientId = keyof typeof NUTRIENTS;
export const NUTRIENT_IDS = Object.keys(NUTRIENTS) as NutrientId[];

/**
 * Amounts by nutrient, in the unit from NUTRIENTS.
 * A missing key means "not known", which is different from 0. Never fill gaps
 * with 0: the app tells people when a total is based on incomplete data.
 */
export type NutrientProfile = Partial<Record<NutrientId, number>>;
