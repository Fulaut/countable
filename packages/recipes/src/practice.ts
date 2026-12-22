import { MEALS, type FoodPreferences, type Meal, type MeasureUnit, type RecipeService } from '@countable/shared';
import { checkRecipe, matchesAny } from './core/diet';
import { matchScore } from './core/match';
import { planDay } from './server/plan';
import type { ModelCall, RecipeModel } from './server/output';
import { suggestRecipes } from './server/suggest';
import type { DraftIngredient, DraftRecipe, RecipeFoods } from './types';

/**
 * Written-in recipes that stand in for the AI until the server has a key. Everything after the choice
 * of dish is the real code: food data, allergy checks, day targets and shopping gaps.
 */
type Row = [name: string, foodName: string, amount: number, unit: MeasureUnit, grams: number];
interface Dish { title: string; meals: Meal[]; prep: number; cook: number; rows: Row[]; steps: string[] }

const OIL: Row = ['olive oil', 'olive oil', 1, 'tbsp', 13.5];
const DISHES: Dish[] = [
  { title: 'Greek yogurt oats with banana', meals: ['breakfast'], prep: 5, cook: 0, rows: [['Greek yogurt', 'Greek yogurt, plain, nonfat', 250, 'g', 250], ['rolled oats', 'rolled oats, dry', 70, 'g', 70], ['banana', 'banana, raw', 1, 'each', 118]], steps: ['Stir the oats into the yogurt.', 'Rest for five minutes to soften.', 'Slice the banana on top.'] },
  { title: 'Spinach and tomato scramble on toast', meals: ['breakfast', 'lunch'], prep: 5, cook: 7, rows: [['eggs', 'eggs, whole, raw', 4, 'each', 200], ['spinach', 'spinach, raw', 60, 'g', 60], ['tomato', 'tomato, raw', 1, 'each', 123], ['whole-wheat bread', 'whole-wheat bread', 80, 'g', 80], OIL], steps: ['Toast the bread.', 'Warm the oil in a pan and soften the chopped tomato.', 'Add the spinach until it wilts.', 'Beat the eggs, pour them in and stir until fully set.', 'Serve on the toast.'] },
  { title: 'Tofu scramble with peppers and potato', meals: ['breakfast', 'dinner'], prep: 10, cook: 20, rows: [['firm tofu', 'tofu, firm, raw', 300, 'g', 300], ['potatoes', 'potatoes, raw', 250, 'g', 250], ['red bell pepper', 'red bell pepper, raw', 1, 'each', 119], ['onion', 'onion, raw', 1, 'each', 110], OIL], steps: ['Dice the potatoes and fry them in the oil, covered, until tender.', 'Add the sliced onion and pepper and cook until soft.', 'Crumble in the tofu and cook until golden.', 'Season with salt and black pepper.'] },
  { title: 'Chicken, rice and broccoli bowl', meals: ['lunch', 'dinner'], prep: 10, cook: 20, rows: [['chicken breast', 'chicken breast, raw', 220, 'g', 220], ['white rice', 'white rice, raw', 90, 'g', 90], ['broccoli', 'broccoli, raw', 200, 'g', 200], OIL], steps: ['Simmer the rice in salted water until tender.', 'Season the chicken and pan-fry it in the oil until it reaches 165°F (74°C) inside.', 'Steam the broccoli for the last five minutes.', 'Slice the chicken and serve over the rice with the broccoli.'] },
  { title: 'Salmon with potatoes and spinach', meals: ['dinner', 'lunch'], prep: 10, cook: 25, rows: [['salmon fillet', 'salmon, raw', 200, 'g', 200], ['potatoes', 'potatoes, raw', 300, 'g', 300], ['spinach', 'spinach, raw', 100, 'g', 100], ['lemon juice', 'lemon juice, raw', 1, 'tbsp', 15], OIL], steps: ['Boil the potatoes until tender.', 'Fry the salmon in the oil until it reaches 145°F (63°C) inside.', 'Wilt the spinach in the same pan.', 'Finish with the lemon juice.'] },
  { title: 'Beef and tomato pasta', meals: ['dinner', 'lunch'], prep: 10, cook: 20, rows: [['ground beef', 'beef, ground, raw', 180, 'g', 180], ['pasta', 'pasta, dry', 90, 'g', 90], ['tomatoes', 'tomatoes, raw', 250, 'g', 250], ['onion', 'onion, raw', 1, 'each', 110], ['garlic cloves', 'garlic, raw', 2, 'each', 6]], steps: ['Boil the pasta in salted water.', 'Brown the beef until it reaches 160°F (71°C), then add the chopped onion and garlic.', 'Add the chopped tomatoes and simmer until thick.', 'Toss with the drained pasta.'] },
  { title: 'Black bean and avocado rice bowl', meals: ['lunch', 'dinner'], prep: 10, cook: 18, rows: [['cooked black beans', 'black beans, cooked', 250, 'g', 250], ['white rice', 'white rice, raw', 80, 'g', 80], ['avocado', 'avocado, raw', 80, 'g', 80], ['tomato', 'tomato, raw', 1, 'each', 123], ['lemon juice', 'lemon juice, raw', 1, 'tbsp', 15]], steps: ['Simmer the rice in salted water until tender.', 'Warm the beans with a splash of water.', 'Dice the avocado and tomato and dress with the lemon juice.', 'Serve the beans and vegetables over the rice.'] },
  { title: 'Lentil and carrot stew', meals: ['dinner', 'lunch'], prep: 10, cook: 25, rows: [['cooked lentils', 'lentils, cooked', 400, 'g', 400], ['carrots', 'carrots, raw', 2, 'each', 122], ['onion', 'onion, raw', 1, 'each', 110], ['garlic cloves', 'garlic, raw', 2, 'each', 6], ['tomatoes', 'tomatoes, raw', 200, 'g', 200], OIL], steps: ['Soften the chopped onion, carrots and garlic in the oil.', 'Add the chopped tomatoes and cook down.', 'Stir in the lentils with some water and simmer.', 'Season with salt and black pepper.'] },
  { title: 'Crisp tofu with rice and broccoli', meals: ['lunch', 'dinner'], prep: 10, cook: 20, rows: [['firm tofu', 'tofu, firm, raw', 300, 'g', 300], ['white rice', 'white rice, raw', 80, 'g', 80], ['broccoli', 'broccoli, raw', 200, 'g', 200], ['garlic cloves', 'garlic, raw', 2, 'each', 6], OIL], steps: ['Simmer the rice in salted water until tender.', 'Pat the tofu dry, cube it and fry in the oil until crisp.', 'Add the garlic and broccoli with a splash of water and cover until tender.', 'Serve over the rice.'] },
  { title: 'Chickpea and spinach pan', meals: ['lunch', 'dinner'], prep: 5, cook: 15, rows: [['cooked chickpeas', 'chickpeas, cooked', 300, 'g', 300], ['spinach', 'spinach, raw', 120, 'g', 120], ['tomatoes', 'tomatoes, raw', 200, 'g', 200], ['garlic cloves', 'garlic, raw', 2, 'each', 6], OIL], steps: ['Warm the garlic in the oil.', 'Add the chopped tomatoes and cook until soft.', 'Stir in the chickpeas and spinach until hot.'] },
  { title: 'Chicken and vegetable egg-fried rice', meals: ['dinner', 'lunch'], prep: 10, cook: 20, rows: [['chicken breast', 'chicken breast, raw', 180, 'g', 180], ['eggs', 'eggs, whole, raw', 2, 'each', 100], ['white rice', 'white rice, raw', 80, 'g', 80], ['carrots', 'carrots, raw', 1, 'each', 61], ['onion', 'onion, raw', 1, 'each', 110], OIL], steps: ['Simmer the rice in salted water until tender, then drain.', 'Fry the diced chicken in the oil until it reaches 165°F (74°C) inside.', 'Add the diced onion and carrots until soft.', 'Push to one side, scramble the eggs until fully set, then toss with the rice.'] },
  { title: 'Greek yogurt with apple', meals: ['snacks'], prep: 3, cook: 0, rows: [['Greek yogurt', 'Greek yogurt, plain, nonfat', 200, 'g', 200], ['apple', 'apple, raw', 1, 'each', 182]], steps: ['Dice the apple.', 'Stir it into the yogurt.'] },
  { title: 'Boiled eggs and carrot sticks', meals: ['snacks'], prep: 2, cook: 8, rows: [['eggs', 'eggs, whole, raw', 2, 'each', 100], ['carrots', 'carrots, raw', 1, 'each', 61]], steps: ['Boil the eggs until the yolks are firm.', 'Cut the carrots into sticks.'] },
  { title: 'Apple with peanut butter', meals: ['snacks'], prep: 2, cook: 0, rows: [['apple', 'apple, raw', 1, 'each', 182], ['peanut butter', 'peanut butter, smooth', 2, 'tbsp', 32]], steps: ['Slice the apple.', 'Serve with the peanut butter for dipping.'] },
  { title: 'Banana and almonds', meals: ['snacks'], prep: 1, cook: 0, rows: [['banana', 'banana, raw', 1, 'each', 118], ['almonds', 'almonds', 25, 'g', 25]], steps: ['Slice the banana.', 'Eat with the almonds.'] },
  { title: 'Garlic tofu bites', meals: ['snacks'], prep: 3, cook: 7, rows: [['firm tofu', 'tofu, firm, raw', 150, 'g', 150], ['garlic cloves', 'garlic, raw', 1, 'each', 3], ['olive oil', 'olive oil', 1, 'tsp', 4.5]], steps: ['Cube the tofu and pat it dry.', 'Fry in the oil with the garlic until golden.'] },
  { title: 'Chickpeas with lemon', meals: ['snacks'], prep: 3, cook: 0, rows: [['cooked chickpeas', 'chickpeas, cooked', 120, 'g', 120], ['lemon juice', 'lemon juice, raw', 1, 'tbsp', 15]], steps: ['Toss the chickpeas with the lemon juice and a pinch of salt.'] },
  { title: 'Tomato and avocado salad', meals: ['snacks', 'lunch'], prep: 5, cook: 0, rows: [['avocado', 'avocado, raw', 80, 'g', 80], ['tomato', 'tomato, raw', 1, 'each', 123], ['lemon juice', 'lemon juice, raw', 1, 'tbsp', 15]], steps: ['Dice the avocado and tomato.', 'Dress with the lemon juice and season.'] },
];

const allowed = (d: Dish, p: FoodPreferences) =>
  !checkRecipe(d.rows.map((r) => ({ names: [r[0], r[1]] })), [d.title, ...d.steps], p).violations.length;

function choose({ ask }: ModelCall, servings: number): DraftRecipe[] {
  const inFridge = (row: Row) => ask.items.find((i) => {
    const asFood = { name: i.name, brand: undefined };
    return matchScore(row[0], asFood) > 0.55 || matchScore(i.name, { name: row[1], brand: undefined }) > 0.55;
  });
  const scored = DISHES
    .filter((d) => allowed(d, ask.preferences) && !ask.skip.includes(d.title))
    .filter((d) => ask.maxMinutes === undefined || d.prep + d.cook <= ask.maxMinutes)
    .map((d) => {
      const items = d.rows.map(inFridge);
      const buy = d.rows.filter((_, i) => !items[i]);
      return { d, buy, items };
    })
    .filter((x) => !x.buy.some((r) => matchesAny(r[0], ask.preferences.cravings)))
    .filter((x) => ask.maxToBuy === undefined || x.buy.length <= ask.maxToBuy)
    // Share of ingredients at hand; ties keep the order above, which starts with the protein-rich dishes.
    .sort((a, b) => a.buy.length / a.d.rows.length - b.buy.length / b.d.rows.length);
  const used = new Set<Dish>();
  const take = (meal: Meal | undefined, slot: string | null): DraftRecipe[] => {
    const hit = scored.find((x) => !used.has(x.d) && (meal ? x.d.meals.includes(meal) : !x.d.meals.includes('snacks')));
    if (!hit) return [];
    used.add(hit.d);
    const { d } = hit;
    return [{
      slot, title: d.title, summary: 'A sample recipe.', prepMinutes: d.prep, cookMinutes: d.cook, steps: d.steps,
      ingredients: d.rows.map(([name, foodName, amount, unit, grams], i): DraftIngredient => ({
        name, foodName, amount: amount * servings, unit, grams: grams * servings, fridgeItemId: hit.items[i]?.id ?? null, optional: false,
      })),
    }];
  };
  if (ask.slots.length) {
    // Fill the slots with fewest candidates first, so breakfast is not taken by lunch.
    const order = [...ask.slots].sort((a, b) => MEALS.indexOf(a.meal) - MEALS.indexOf(b.meal));
    return order.flatMap((s) => take(s.meal, s.id));
  }
  return Array.from({ length: ask.count }).flatMap(() => take(ask.meal, null));
}

const practiceModel = (servings: number): RecipeModel => async (call) => choose(call, servings);

/** The whole recipe service with sample recipes: no server, no key, no cost. Tell people it is a sample. */
export function createPracticeRecipeService(foods: RecipeFoods): RecipeService {
  // The dishes are fixed, so each food is searched for once per session, not once per plan.
  const found = new Map<string, ReturnType<RecipeFoods['search']>>();
  const cached: RecipeFoods = {
    getById: (id, o) => foods.getById(id, o),
    search: (query, o) => {
      let hit = found.get(query);
      if (!hit) {
        hit = foods.search(query, { limit: o?.limit, kind: o?.kind });
        hit.catch(() => found.delete(query));
        found.set(query, hit);
      }
      return hit;
    },
  };
  return {
    suggest: (request, o) => suggestRecipes(request, { model: practiceModel(request.servings), foods: cached }, o?.signal),
    planDay: (request, o) => planDay(request, { model: practiceModel(1), foods: cached }, o?.signal),
  };
}
