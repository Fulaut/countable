import type { Food } from '@countable/shared';
import type { DetailedFood, RecipeFoods } from '../types';
import { words } from './text';

/** Words that describe preparation or shopping, not which food it is. */
const FILLER = new Set(('fresh freshly chopped diced sliced minced grated shredded crushed peeled large small medium extra boneless skinless '
  + 'ripe organic raw cooked drained rinsed of a the and or for to taste plain finely roughly thinly clove leaf piece fillet cube about '
  + 'virgin unsalted salted pitted halved cubed trimmed store bought your favorite').split(' '));
/** Database names often start with a group, as in "Fish, cod, raw". */
const GROUPS = new Set('fish crustacean mollusk nut seed bean cheese oil spice egg poultry beef pork lamb bread cereal vegetable fruit squash pepper lettuce'.split(' '));
const COOKED = new Set('cooked boiled fried roasted grilled baked braised steamed broiled'.split(' '));
/** Forms that change calories a lot; a food in such a form must have been asked for. */
const FORMS = new Set(('dried dehydrated puffed flavored cocktail drink meatless vegetarian vegan reduced light leaf parboiled powder canned sweetened breaded candied smoked pickled '
  + 'juice chip cake pie roll sauce soup baby infant substitute imitation cracker candy ice bar').split(' '));

/** Around 1 for a good answer, 0 for none: how well a food's name answers the query. */
export function matchScore(query: string, food: Pick<Food, 'name' | 'brand'>): number {
  const q = words(query).filter((w) => !/^\d+$/.test(w));
  const core = q.filter((w) => !FILLER.has(w));
  const wanted = core.length ? core : q;
  if (!wanted.length) return 0;
  const name = words(food.name);
  // "Ground cumin" is cumin, but "ground beef" should still prefer ground beef.
  const weight = (w: string) => (wanted.length > 1 && (w === 'ground' || w === 'dry') ? 0.4 : 1);
  const total = (list: string[]) => list.reduce((n, w) => n + weight(w), 0);
  const hits = total(wanted.filter((w) => name.includes(w)));
  const head = words(food.name.split(',')[0] ?? '').filter((w) => !q.includes(w) && !FILLER.has(w) && !GROUPS.has(w)).length;
  const asksCooked = q.some((w) => COOKED.has(w));
  const isCooked = name.some((w) => COOKED.has(w));
  const state = isCooked !== asksCooked ? (isCooked ? -0.2 : -0.1) : ['raw', 'dry', 'cooked'].some((w) => q.includes(w) && (name.includes(w) || (w !== 'cooked' && name.includes('uncooked')))) ? 0.1 : 0;
  // "Cottage cheese, with fruit" is another food; "with skin" and "with salt" are not.
  const mixed = /\bwith (?!skin|salt|added|calcium|bone|peel)/i.test(food.name) && !q.includes('with') ? 0.15 : 0;
  const forms = name.filter((w) => FORMS.has(w) && !q.includes(w)).length;
  const extra = name.filter((w) => !q.includes(w)).length;
  return Math.max(0, hits / total(wanted) + state - mixed - head * 0.2 - forms * 0.2 - Math.min(extra, 10) * 0.01 - (food.brand ? 0.05 : 0));
}

const ACCEPT = 0.55;

export function bestMatch<F extends Food>(query: string, foods: F[]): F | null {
  let best: F | null = null;
  let top = ACCEPT;
  for (const f of foods) {
    // Ties keep the search's own order.
    const s = f.nutrients.energy === undefined ? 0 : matchScore(query, f);
    if (s > top) [best, top] = [f, s];
  }
  return best;
}

/** Looks foods up once per request, however many recipes use them. */
export function foodLookup(service: RecipeFoods, signal?: AbortSignal) {
  const cache = new Map<string, Promise<DetailedFood | null>>();
  const once = (key: string, load: () => Promise<DetailedFood | null>) => {
    let p = cache.get(key);
    if (!p) cache.set(key, (p = load()));
    return p;
  };
  return {
    byId: (id: string) => once(`id:${id}`, () => service.getById(id, { signal })),
    byName: (name: string) => once(`q:${words(name).join(' ')}`, async () => {
      const found = bestMatch(name, await service.search(name, { signal, limit: 30, kind: 'generic' }));
      return found?.detail && found.detail !== 'full' ? (await service.getById(found.id, { signal })) ?? found : found;
    }),
  };
}
export type FoodLookup = ReturnType<typeof foodLookup>;
