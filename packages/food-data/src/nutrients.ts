export type NutrientUnit = 'kcal' | 'g' | 'mg' | 'µg';
export type NutrientGroup = 'general' | 'carbs' | 'fats' | 'protein' | 'vitamins' | 'minerals';

interface Def {
  label: string;
  unit: NutrientUnit;
  group: NutrientGroup;
  /** USDA FoodData Central nutrient ids, in order of preference. */
  fdc: readonly number[];
  /** Open Food Facts nutrient id. */
  off?: string;
  /** FDA Daily Value for adults and children 4+ (21 CFR 101.9). */
  dv?: number;
}

const def = <T extends Record<string, Def>>(d: T) => d;

export const NUTRIENTS = def({
  // 2048/2047 are the Atwater energies some Foundation foods carry instead of 1008.
  energy: { label: 'Energy', unit: 'kcal', group: 'general', fdc: [1008, 2048, 2047], off: 'energy-kcal', dv: 2000 },
  water: { label: 'Water', unit: 'g', group: 'general', fdc: [1051], off: 'water' },
  caffeine: { label: 'Caffeine', unit: 'mg', group: 'general', fdc: [1057], off: 'caffeine' },
  alcohol: { label: 'Alcohol', unit: 'g', group: 'general', fdc: [1018] },

  /** Total carbohydrate, fibre included (the US convention). */
  carbs: { label: 'Carbohydrates', unit: 'g', group: 'carbs', fdc: [1005], off: 'carbohydrates-total', dv: 275 },
  fiber: { label: 'Fiber', unit: 'g', group: 'carbs', fdc: [1079, 2033], off: 'fiber', dv: 28 },
  sugars: { label: 'Sugars', unit: 'g', group: 'carbs', fdc: [2000, 1063], off: 'sugars' },
  addedSugars: { label: 'Added sugars', unit: 'g', group: 'carbs', fdc: [1235], off: 'added-sugars', dv: 50 },
  starch: { label: 'Starch', unit: 'g', group: 'carbs', fdc: [1009], off: 'starch' },

  fat: { label: 'Fat', unit: 'g', group: 'fats', fdc: [1004, 1085], off: 'fat', dv: 78 },
  saturatedFat: { label: 'Saturated fat', unit: 'g', group: 'fats', fdc: [1258], off: 'saturated-fat', dv: 20 },
  monounsaturatedFat: { label: 'Monounsaturated fat', unit: 'g', group: 'fats', fdc: [1292], off: 'monounsaturated-fat' },
  polyunsaturatedFat: { label: 'Polyunsaturated fat', unit: 'g', group: 'fats', fdc: [1293], off: 'polyunsaturated-fat' },
  transFat: { label: 'Trans fat', unit: 'g', group: 'fats', fdc: [1257], off: 'trans-fat' },
  cholesterol: { label: 'Cholesterol', unit: 'mg', group: 'fats', fdc: [1253], off: 'cholesterol', dv: 300 },
  omega3Ala: { label: 'Omega-3 ALA', unit: 'g', group: 'fats', fdc: [1404, 1270], off: 'alpha-linolenic-acid' },
  omega3Epa: { label: 'Omega-3 EPA', unit: 'g', group: 'fats', fdc: [1278], off: 'eicosapentaenoic-acid' },
  omega3Dha: { label: 'Omega-3 DHA', unit: 'g', group: 'fats', fdc: [1272], off: 'docosahexaenoic-acid' },
  omega6La: { label: 'Omega-6 LA', unit: 'g', group: 'fats', fdc: [1316, 1269], off: 'linoleic-acid' },

  protein: { label: 'Protein', unit: 'g', group: 'protein', fdc: [1003], off: 'proteins', dv: 50 },
  tryptophan: { label: 'Tryptophan', unit: 'g', group: 'protein', fdc: [1210] },
  threonine: { label: 'Threonine', unit: 'g', group: 'protein', fdc: [1211] },
  isoleucine: { label: 'Isoleucine', unit: 'g', group: 'protein', fdc: [1212] },
  leucine: { label: 'Leucine', unit: 'g', group: 'protein', fdc: [1213] },
  lysine: { label: 'Lysine', unit: 'g', group: 'protein', fdc: [1214] },
  methionine: { label: 'Methionine', unit: 'g', group: 'protein', fdc: [1215] },
  cystine: { label: 'Cystine', unit: 'g', group: 'protein', fdc: [1216] },
  phenylalanine: { label: 'Phenylalanine', unit: 'g', group: 'protein', fdc: [1217] },
  tyrosine: { label: 'Tyrosine', unit: 'g', group: 'protein', fdc: [1218] },
  valine: { label: 'Valine', unit: 'g', group: 'protein', fdc: [1219] },
  histidine: { label: 'Histidine', unit: 'g', group: 'protein', fdc: [1221] },

  vitaminA: { label: 'Vitamin A (RAE)', unit: 'µg', group: 'vitamins', fdc: [1106], off: 'vitamin-a', dv: 900 },
  vitaminC: { label: 'Vitamin C', unit: 'mg', group: 'vitamins', fdc: [1162], off: 'vitamin-c', dv: 90 },
  /** 1110 is the same vitamin in IU; conversion is handled by unit. */
  vitaminD: { label: 'Vitamin D', unit: 'µg', group: 'vitamins', fdc: [1114, 1110], off: 'vitamin-d', dv: 20 },
  vitaminE: { label: 'Vitamin E', unit: 'mg', group: 'vitamins', fdc: [1109], off: 'vitamin-e', dv: 15 },
  vitaminK: { label: 'Vitamin K', unit: 'µg', group: 'vitamins', fdc: [1185], off: 'vitamin-k', dv: 120 },
  thiamin: { label: 'Thiamin (B1)', unit: 'mg', group: 'vitamins', fdc: [1165], off: 'vitamin-b1', dv: 1.2 },
  riboflavin: { label: 'Riboflavin (B2)', unit: 'mg', group: 'vitamins', fdc: [1166], off: 'vitamin-b2', dv: 1.3 },
  niacin: { label: 'Niacin (B3)', unit: 'mg', group: 'vitamins', fdc: [1167], off: 'vitamin-pp', dv: 16 },
  pantothenicAcid: { label: 'Pantothenic acid (B5)', unit: 'mg', group: 'vitamins', fdc: [1170], off: 'pantothenic-acid', dv: 5 },
  vitaminB6: { label: 'Vitamin B6', unit: 'mg', group: 'vitamins', fdc: [1175], off: 'vitamin-b6', dv: 1.7 },
  biotin: { label: 'Biotin (B7)', unit: 'µg', group: 'vitamins', fdc: [1176], off: 'biotin', dv: 30 },
  /** DFE where given; total folate (1177) is equal to it for unfortified foods only. */
  folate: { label: 'Folate (DFE)', unit: 'µg', group: 'vitamins', fdc: [1190, 1177], off: 'vitamin-b9', dv: 400 },
  vitaminB12: { label: 'Vitamin B12', unit: 'µg', group: 'vitamins', fdc: [1178], off: 'vitamin-b12', dv: 2.4 },
  choline: { label: 'Choline', unit: 'mg', group: 'vitamins', fdc: [1180], off: 'choline', dv: 550 },

  calcium: { label: 'Calcium', unit: 'mg', group: 'minerals', fdc: [1087], off: 'calcium', dv: 1300 },
  iron: { label: 'Iron', unit: 'mg', group: 'minerals', fdc: [1089], off: 'iron', dv: 18 },
  magnesium: { label: 'Magnesium', unit: 'mg', group: 'minerals', fdc: [1090], off: 'magnesium', dv: 420 },
  phosphorus: { label: 'Phosphorus', unit: 'mg', group: 'minerals', fdc: [1091], off: 'phosphorus', dv: 1250 },
  potassium: { label: 'Potassium', unit: 'mg', group: 'minerals', fdc: [1092], off: 'potassium', dv: 4700 },
  sodium: { label: 'Sodium', unit: 'mg', group: 'minerals', fdc: [1093], off: 'sodium', dv: 2300 },
  zinc: { label: 'Zinc', unit: 'mg', group: 'minerals', fdc: [1095], off: 'zinc', dv: 11 },
  copper: { label: 'Copper', unit: 'mg', group: 'minerals', fdc: [1098], off: 'copper', dv: 0.9 },
  manganese: { label: 'Manganese', unit: 'mg', group: 'minerals', fdc: [1101], off: 'manganese', dv: 2.3 },
  selenium: { label: 'Selenium', unit: 'µg', group: 'minerals', fdc: [1103], off: 'selenium', dv: 55 },
  iodine: { label: 'Iodine', unit: 'µg', group: 'minerals', fdc: [1100], off: 'iodine', dv: 150 },
});

export type NutrientId = keyof typeof NUTRIENTS;
export const NUTRIENT_IDS = Object.keys(NUTRIENTS) as NutrientId[];
export const nutrientDef = (key: NutrientId): Def => NUTRIENTS[key];

const GRAMS: Record<string, number> = { g: 1, mg: 1e-3, µg: 1e-6 };

/** Convert an upstream amount to the catalogue unit; undefined when the unit is not convertible. */
export function toCatalogueUnit(key: NutrientId, amount: number, rawUnit: string): number | undefined {
  const target = nutrientDef(key).unit;
  // FDC writes UG, MCG_RAE, MG_ATE; OFF writes µg with either of two mu characters.
  const unit = rawUnit.trim().toLowerCase().replace('μ', 'µ').replace(/^(ug|mcg)(_.*)?$/, 'µg').replace(/^mg_.*$/, 'mg');
  if (target === 'kcal') {
    if (unit === 'kcal') return amount;
    if (unit === 'kj') return amount / 4.184;
    return undefined;
  }
  if (unit === 'iu') return key === 'vitaminD' ? amount / 40 : undefined;
  const from = GRAMS[unit];
  if (from === undefined) return undefined;
  return (amount * from) / GRAMS[target]!;
}

/** Percent of the FDA Daily Value; undefined for nutrients that have none. */
export function percentDailyValue(key: NutrientId, amount: number): number | undefined {
  const dv = nutrientDef(key).dv;
  return dv === undefined ? undefined : (amount / dv) * 100;
}
