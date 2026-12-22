import type { Food } from './types';

const SYNONYMS: Record<string, string> = {
  scallion: 'green onion', 'spring onion': 'green onion', capsicum: 'bell pepper', aubergine: 'eggplant', courgette: 'zucchini',
  garbanzo: 'chickpea', cilantro: 'coriander', 'coriander leaf': 'coriander', rocket: 'arugula', prawn: 'shrimp',
  yoghurt: 'yogurt', 'minced beef': 'ground beef', 'ground beef': 'beef ground', 'powdered sugar': 'sugar powdered',
  evoo: 'olive oil', 'all purpose flour': 'wheat flour white all purpose', 'bell pepper': 'pepper bell',
};
const STOP = new Set(['of', 'and', 'or', 'the', 'a', 'an', 'with', 'in', 'fresh', 'for', 'to']);
/** Words that turn a plain food into a different product; demoted unless asked for. */
const PROCESSED = new Set([
  'dried', 'dehydrated', 'powder', 'powdered', 'canned', 'frozen', 'breaded', 'fried', 'babyfood', 'baby', 'juice', 'candied', 'imitation',
  'substitute', 'soup', 'sauce', 'flour', 'chip', 'snack', 'dessert', 'pickled', 'sweetened', 'syrup', 'fast', 'restaurant', 'sandwich',
  'flavored', 'bread', 'cracker', 'cooky', 'cookie', 'cake', 'pie', 'salad', 'roll', 'formula', 'skin', 'giblet', 'yolk',
  'meatless', 'reduced', 'lowfat', 'free', 'overripe', 'malted', 'glutinous', 'substitutes', 'dip', 'mix', 'spread', 'stuffed',
]);

/** What people mean by a one-word food, as words to look for in USDA names. */
const USUAL: Record<string, string> = {
  rice: 'white long grain regular raw enriched', bread: 'white commercially prepared', flour: 'wheat white all purpose enriched', sugar: 'granulated',
  'wheat flour white all purpose': 'enriched bleached', salmon: 'fish atlantic farmed raw', coffee: 'brewed', pasta: 'dry enriched', bacon: 'pork raw cured', shrimp: 'crustacean raw',
  milk: 'whole 3.25 milkfat', tofu: 'firm', apple: 'raw with skin', potato: 'flesh skin raw', 'black bean': 'cooked boiled mature seed without salt', 'kidney bean': 'cooked boiled mature seed without salt',
  chickpea: 'cooked boiled mature seed without salt', lentil: 'cooked boiled mature seed without salt', cheese: 'cheddar', chicken: 'breast meat only raw', beef: 'ground raw', yogurt: 'plain whole milk',
  'greek yogurt': 'plain nonfat', tuna: 'fish light canned water', 'cooked white rice': 'long grain regular enriched', 'white rice': 'long grain regular raw enriched', oat: 'raw rolled', butter: 'salted', tea: 'brewed black', pizza: 'cheese restaurant fast food type crust',
};

export function stem(w: string): string {
  if (w.length <= 3) return w;
  if (w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (/(oes|shes|ches|sses|xes)$/.test(w)) return w.slice(0, -2);
  if (w.endsWith('leaves')) return `${w.slice(0, -6)}leaf`;
  if (w.endsWith('s') && !/(ss|us|is)$/.test(w)) return w.slice(0, -1);
  return w;
}

export function tokenize(text: string): string[] {
  const plain = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return plain.split(/[^a-z0-9%]+/).filter((w) => w && !STOP.has(w)).map(stem);
}

export function queryTokens(query: string): string[] {
  let text = tokenize(query).join(' ');
  for (const [from, to] of Object.entries(SYNONYMS)) {
    if (` ${text} `.includes(` ${from} `)) {
      text = ` ${text} `.replace(` ${from} `, ` ${to} `).trim();
      break;
    }
  }
  return [...new Set(text.split(' ').filter(Boolean))];
}

const USUAL_TOKENS = new Map(Object.entries(USUAL).map(([q, words]) => [q, tokenize(words)]));

interface Tokens {
  name: string[];
  head: string[];
  brand: string[];
}
const tokenCache = new WeakMap<Food, Tokens>();
function tokensOf(food: Food): Tokens {
  let t = tokenCache.get(food);
  if (!t) {
    t = { name: tokenize(food.name), head: tokenize(food.name.split(',')[0] ?? ''), brand: tokenize(food.brand ?? '') };
    tokenCache.set(food, t);
  }
  return t;
}

/** How well a food fits, from 0 (no match at all) to 1. */
export const scoreFood = (food: Food, query: string[]): number => Math.min(1, rawScore(food, query));

function rawScore(food: Food, query: string[]): number {
  if (!query.length) return 0;
  const { name, head, brand } = tokensOf(food);
  const usual = USUAL_TOKENS.get(query.join(' ')) ?? [];
  let hits = 0;
  let nameHits = 0;
  for (const q of query) {
    if (name.includes(q)) (hits++, nameHits++);
    else if (brand.includes(q)) hits++;
    else if (q.length >= 3 && name.some((n) => n.startsWith(q))) (hits += 0.7, nameHits += 0.7);
  }
  if (!nameHits) return 0;
  const coverage = hits / query.length;
  const extra = name.filter((n) => !query.includes(n) && !usual.includes(n));
  let score = 0.6 * coverage ** 2;
  // USDA names lead with the food itself ("Onions, raw"), so a match there is what counts.
  score += 0.2 * (head.filter((h) => query.includes(h)).length / Math.max(head.length, 1));
  score -= 0.012 * Math.min(extra.length, 12);
  score -= 0.08 * Math.min(extra.filter((n) => PROCESSED.has(n)).length, 3);
  if (name.includes('raw') && (!usual.length || usual.includes('raw')) && !query.some((q) => /^(cooked|roasted|boiled|baked|grilled|fried)$/.test(q))) score += 0.08;
  if (usual.length) score += 0.2 * (usual.filter((u) => name.includes(u)).length / usual.length);
  if (food.kind === 'generic') score += 0.1;
  else if (query.some((q) => brand.includes(q))) score += 0.12;
  return Math.max(0, score);
}

export function rankFoods(foods: Food[], query: string, limit: number): Food[] {
  const tokens = queryTokens(query);
  const seen = new Set<string>();
  return foods
    .map((food) => ({ food, score: rawScore(food, tokens) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.food.name.length - b.food.name.length)
    .filter(({ food }) => {
      // USDA lists the same branded product many times over; one is enough.
      const key = `${food.name}|${food.brand ?? ''}`.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, limit)
    .map((x) => x.food);
}
