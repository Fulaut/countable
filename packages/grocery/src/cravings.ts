import type { CravingSwap, FoodPreferences, ShoppingListItem } from '@countable/shared';
import { guessAisle } from './aisles';
import { updateItem } from './list';
import { containsPhrase, words } from './names';

interface Swap {
  suggestion: string;
  reason: string;
  /** Checked against allergies, dislikes and diet. */
  contains: string;
  animal?: true;
}

/** Each family lists what counts as that craving, then swaps in order of preference. */
const FAMILIES: { match: string[]; swaps: Swap[] }[] = [
  {
    match: ['chip', 'crisp', 'potato chip', 'tortilla chip', 'nacho', 'pretzel', 'cracker', 'salty snack'],
    swaps: [
      { suggestion: 'air-popped popcorn', reason: 'Still salty and crunchy, with fewer calories in a big bowl.', contains: 'corn' },
      { suggestion: 'roasted chickpeas', reason: 'Crunchy and salty, with protein and fiber.', contains: 'chickpea legume' },
      { suggestion: 'snap peas', reason: 'Crunchy and good with a dip.', contains: 'pea legume' },
    ],
  },
  {
    match: ['ice cream', 'gelato', 'frozen dessert', 'milkshake'],
    swaps: [
      { suggestion: 'frozen mango chunks', reason: 'Cold, sweet and creamy when blended.', contains: 'mango' },
      { suggestion: 'Greek yogurt', reason: 'Creamy, and filling. Freeze it with fruit for an hour.', contains: 'milk', animal: true },
      { suggestion: 'frozen cherries', reason: 'Cold and sweet, straight from the freezer.', contains: 'cherry' },
    ],
  },
  {
    match: ['chocolate', 'chocolate bar', 'candy bar', 'brownie'],
    swaps: [
      { suggestion: 'strawberries and cocoa powder', reason: 'Keeps the cocoa taste with much less sugar.', contains: 'strawberry cocoa' },
      { suggestion: 'dates', reason: 'Sweet and chewy, and easy to stop at two.', contains: 'date' },
    ],
  },
  {
    match: ['candy', 'gummy', 'gummy bear', 'licorice', 'caramel'],
    swaps: [
      { suggestion: 'grapes', reason: 'Freeze them for a chewy, sweet bite.', contains: 'grape' },
      { suggestion: 'dried apricots', reason: 'Chewy and sweet, with some fiber.', contains: 'apricot' },
    ],
  },
  {
    match: ['cookie', 'biscuit', 'cake', 'cupcake', 'donut', 'doughnut', 'pastry', 'croissant', 'muffin', 'pie'],
    swaps: [
      { suggestion: 'apples and cinnamon', reason: 'Warm them up for something sweet and cozy.', contains: 'apple cinnamon' },
      { suggestion: 'bananas and oats', reason: 'Mash and bake them into simple soft cookies.', contains: 'banana oat' },
    ],
  },
  {
    match: ['soda', 'cola', 'coke', 'pop', 'soft drink', 'energy drink', 'lemonade'],
    swaps: [
      { suggestion: 'sparkling water and lime', reason: 'Keeps the fizz without the sugar.', contains: 'lime citrus' },
      { suggestion: 'unsweetened iced tea', reason: 'Cold and refreshing without the sugar.', contains: 'tea' },
    ],
  },
  {
    match: ['pizza', 'frozen pizza'],
    swaps: [
      { suggestion: 'whole wheat pita, tomato sauce and mozzarella', reason: 'A pizza you size yourself, ready in ten minutes.', contains: 'wheat tomato milk cheese', animal: true },
    ],
  },
];

/** Broad words people use for a craving, and the families they cover. */
const BROAD: Record<string, string[]> = {
  sweet: ['ice cream', 'chocolate', 'candy', 'cookie'],
  dessert: ['ice cream', 'chocolate', 'cookie'],
  sugar: ['ice cream', 'chocolate', 'candy', 'cookie', 'soda'],
  snack: ['chip', 'chocolate', 'candy', 'cookie'],
  'junk food': ['chip', 'ice cream', 'chocolate', 'candy', 'cookie', 'soda', 'pizza'],
  'fast food': ['pizza'],
};

const ALLERGENS: Record<string, string> = {
  dairy: 'milk cheese', milk: 'milk cheese', lactose: 'milk cheese', gluten: 'wheat oat', celiac: 'wheat oat',
  coeliac: 'wheat oat', wheat: 'wheat', corn: 'corn', citrus: 'citrus lime lemon', legume: 'legume',
  chickpea: 'chickpea', pea: 'pea',
};

const familyFor = (phrase: string) => FAMILIES.filter((f) => f.match.some((m) => containsPhrase(phrase, m)));

function matches(name: string, craving: string): boolean {
  const broad = BROAD[words(craving).join(' ')];
  // 'sweets' covers cookies and candy, but not sweet potatoes.
  if (!broad) return containsPhrase(name, craving);
  return broad.some((key) => familyFor(key).some((f) => f.match.some((m) => containsPhrase(name, m))));
}

/** The first of the person's cravings that this name matches. */
export function matchCraving(name: string, preferences: Pick<FoodPreferences, 'cravings'>): string | undefined {
  return preferences.cravings.find((craving) => matches(name, craving));
}

function allowed(swap: Swap, p: FoodPreferences): boolean {
  if (p.diet === 'vegan' && swap.animal) return false;
  if (matchCraving(swap.suggestion, p)) return false;
  const inside = new Set([...words(swap.contains), ...words(swap.suggestion)]);
  const avoid = [
    ...p.allergies.flatMap((a) => words(a).flatMap((w) => [w, ...(ALLERGENS[w]?.split(' ') ?? [])])),
    ...p.dislikes.flatMap(words),
  ];
  return !avoid.some((w) => inside.has(w));
}

/**
 * Swaps for unbought items the person asked for help with. Ingredients a recipe
 * needs are left alone: they are part of a plan, not a craving.
 */
export function cravingSwaps(list: ShoppingListItem[], preferences: FoodPreferences): CravingSwap[] {
  return list.flatMap((item) => {
    if (item.checked || item.origin === 'recipe') return [];
    const matchedCraving = matchCraving(item.name, preferences);
    if (!matchedCraving) return [];
    const families = familyFor(item.name);
    const swap = (families.length ? families : familyFor(matchedCraving))
      .flatMap((f) => f.swaps)
      .find((s) => allowed(s, preferences));
    return [{
      itemId: item.id,
      matchedCraving,
      suggestion: swap?.suggestion ?? `${item.name}, smallest pack`,
      reason: swap?.reason ?? 'You still get some, and there is less of it in the house.',
    }];
  });
}

export function applySwap(list: ShoppingListItem[], swap: CravingSwap): ShoppingListItem[] {
  return updateItem(list, swap.itemId, {
    name: swap.suggestion, aisle: guessAisle(swap.suggestion), quantity: undefined, foodId: undefined, product: undefined,
  });
}
