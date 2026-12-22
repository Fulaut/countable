import { queryTokens, rankFoods, scoreFood, tokenize } from './ranking';
import type { Food, FoodData } from './types';
import { canonicalUnit, MASS_G, resolveQuantity, VOLUME_ML, type Quantity, type Resolved } from './units';

export interface ParsedIngredient {
  /** Null when the line gives no amount ("salt to taste"). */
  quantity: Quantity | null;
  name: string;
  /** Size and preparation words: "large, chopped". */
  hint: string;
}

const FRACTIONS: Record<string, string> = { '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8', '⅙': '1/6', '⅕': '1/5' };
const COUNT_UNITS = new Set(['clove', 'slice', 'sprig', 'stalk', 'leaf', 'piece', 'can', 'head', 'bunch', 'fillet', 'ear', 'stick', 'serving']);
const PREP = new Set([
  'small', 'medium', 'large', 'extra-large', 'chopped', 'diced', 'minced', 'sliced', 'grated', 'shredded', 'crushed', 'peeled', 'cubed', 'halved',
  'quartered', 'finely', 'roughly', 'coarsely', 'thinly', 'freshly', 'packed', 'heaping', 'level', 'ripe', 'fresh', 'melted', 'softened', 'beaten', 'julienned', 'rinsed', 'drained',
]);

const number = (s: string): number => {
  const parts = s.trim().split(/\s+/);
  return parts.reduce((sum, p) => {
    const [n, d] = p.split('/');
    return sum + (d ? Number(n) / Number(d) : Number(n));
  }, 0);
};

/** Read a recipe or shopping-list line: "1 1/2 cups diced yellow onions, rinsed". */
export function parseIngredient(line: string): ParsedIngredient {
  let text = line.trim().replace(/[½⅓⅔¼¾⅛⅜⅝⅞⅙⅕]/g, (c) => ` ${FRACTIONS[c]} `).replace(/⁄/g, '/').replace(/\s+/g, ' ').trim();
  const hints: string[] = [];
  text = text.replace(/\(([^)]*)\)/g, (_, inner: string) => (hints.push(inner), ' ')).replace(/\s+/g, ' ').trim();
  const NUM = String.raw`\d+\s+\d+\/\d+|\d+\/\d+|\d*\.?\d+`;
  let quantity: Quantity | null = null;
  const m = new RegExp(String.raw`^(${NUM})(?:\s*(?:-|–|to)\s*(${NUM}))?\s*(.*)$`).exec(text);
  let rest = text;
  if (m) {
    // A range ("2-3 carrots") counts as its midpoint.
    const amount = m[2] ? (number(m[1]!) + number(m[2])) / 2 : number(m[1]!);
    quantity = { amount, unit: '' };
    rest = m[3]!;
  } else if (/^an?\s/i.test(text)) {
    quantity = { amount: 1, unit: '' };
    rest = text.replace(/^an?\s+/i, '');
  }
  if (quantity) {
    // "2 large cloves garlic": size words can stand before the unit.
    let tokens = rest.split(' ');
    while (tokens.length > 1 && PREP.has(tokens[0]!.toLowerCase().replace(/,$/, ''))) hints.push(tokens.shift()!);
    for (const n of [2, 1]) {
      const unit = canonicalUnit(tokens.slice(0, n).join(' '));
      if (tokens.length >= n && unit && (unit in MASS_G || unit in VOLUME_ML || COUNT_UNITS.has(unit)) && (n === 1 || unit === 'fl oz')) {
        quantity.unit = unit;
        tokens = tokens.slice(n);
        break;
      }
    }
    rest = tokens.join(' ').replace(/^of\s+/i, '');
  }
  const [main = '', ...after] = rest.split(',');
  hints.push(...after.map((a) => a.trim()));
  const kept = main.replace(/\b(to taste|for garnish|as needed|optional)\b/gi, '').split(' ').filter((w) => {
    if (!PREP.has(w.toLowerCase())) return true;
    hints.push(w);
    return false;
  });
  // "3 garlic cloves", "2 celery stalks": the unit trails the name.
  const last = canonicalUnit(kept.at(-1) ?? '');
  if (quantity && !quantity.unit && kept.length > 1 && COUNT_UNITS.has(last)) {
    quantity.unit = last;
    kept.pop();
  }
  const name = kept.join(' ').trim() || rest.trim();
  return { quantity, name, hint: hints.map((h) => h.trim()).filter(Boolean).join(', ') };
}

export interface IngredientMatch {
  parsed: ParsedIngredient;
  food: Food | null;
  /** 0 to 1. Below about 0.6, ask the person to confirm. */
  confidence: number;
  alternatives: Food[];
  /** Null when there is no food or no quantity. */
  amount: Resolved | null;
}

/** Match free text to a food, preferring generic foods, and weigh it. */
export async function matchIngredient(data: FoodData, line: string): Promise<IngredientMatch> {
  const parsed = parseIngredient(line);
  const none: IngredientMatch = { parsed, food: null, confidence: 0, alternatives: [], amount: null };
  if (!tokenize(parsed.name).length) return none;
  let results = await data.search(parsed.name, { limit: 8, kind: 'generic' });
  if (!results.length) results = await data.search(parsed.name, { limit: 8, kind: 'branded' });
  results = rankFoods(results, parsed.name, 6);
  const best = results[0];
  if (!best) return none;
  const food = best.detail === 'full' ? best : ((await data.getById(best.id)) ?? best);
  return {
    parsed,
    food,
    confidence: scoreFood(best, queryTokens(parsed.name)),
    alternatives: results.slice(1),
    amount: parsed.quantity ? resolveQuantity(food, parsed.quantity, parsed.hint) : null,
  };
}
