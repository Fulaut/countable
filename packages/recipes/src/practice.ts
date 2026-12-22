import type { FoodPreferences, FridgeItem, Meal, MeasureUnit, RecipeService } from '@countable/shared';
import { miss, type Portion } from './core/balance';
import { perServing, prepareRecipe } from './core/build';
import { checkRecipe, matchesAny } from './core/diet';
import { foodLookup, matchScore } from './core/match';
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
  { title: 'Tofu scramble with peppers and potato', meals: ['breakfast', 'dinner'], prep: 10, cook: 20, rows: [['firm tofu', 'tofu, firm, raw', 300, 'g', 300], ['potatoes', 'potatoes, raw', 250, 'g', 250], ['red bell pepper', 'red bell pepper, raw', 120, 'g', 120], ['onion', 'onion, raw', 1, 'each', 110], OIL], steps: ['Dice the potatoes and fry them in the oil, covered, until tender.', 'Add the sliced onion and pepper and cook until soft.', 'Crumble in the tofu and cook until golden.', 'Season with salt and black pepper.'] },
  { title: 'Chicken, rice and broccoli bowl', meals: ['lunch', 'dinner'], prep: 10, cook: 20, rows: [['chicken breast', 'chicken breast, raw', 220, 'g', 220], ['white rice', 'white rice, raw', 90, 'g', 90], ['broccoli', 'broccoli, raw', 200, 'g', 200], OIL], steps: ['Simmer the rice in salted water until tender.', 'Season the chicken and pan-fry it in the oil until it reaches 165°F (74°C) inside.', 'Steam the broccoli for the last five minutes.', 'Slice the chicken and serve over the rice with the broccoli.'] },
  { title: 'Salmon with potatoes and spinach', meals: ['dinner', 'lunch'], prep: 10, cook: 25, rows: [['salmon fillet', 'salmon, raw', 200, 'g', 200], ['potatoes', 'potatoes, raw', 300, 'g', 300], ['spinach', 'spinach, raw', 100, 'g', 100], ['lemon juice', 'lemon juice, raw', 1, 'tbsp', 15], OIL], steps: ['Boil the potatoes until tender.', 'Fry the salmon in the oil until it reaches 145°F (63°C) inside.', 'Wilt the spinach in the same pan.', 'Finish with the lemon juice.'] },
  { title: 'Beef and tomato pasta', meals: ['dinner', 'lunch'], prep: 10, cook: 20, rows: [['ground beef', 'beef, ground, raw', 180, 'g', 180], ['pasta', 'pasta, dry', 90, 'g', 90], ['tomatoes', 'tomatoes, raw', 250, 'g', 250], ['onion', 'onion, raw', 1, 'each', 110], ['garlic cloves', 'garlic, raw', 2, 'each', 6]], steps: ['Boil the pasta in salted water.', 'Brown the beef until it reaches 160°F (71°C), then add the chopped onion and garlic.', 'Add the chopped tomatoes and simmer until thick.', 'Toss with the drained pasta.'] },
  { title: 'Black bean and avocado rice bowl', meals: ['lunch', 'dinner'], prep: 10, cook: 18, rows: [['cooked black beans', 'black beans, cooked', 250, 'g', 250], ['white rice', 'white rice, raw', 80, 'g', 80], ['avocado', 'avocado, raw', 80, 'g', 80], ['tomato', 'tomato, raw', 1, 'each', 123], ['lemon juice', 'lemon juice, raw', 1, 'tbsp', 15]], steps: ['Simmer the rice in salted water until tender.', 'Warm the beans with a splash of water.', 'Dice the avocado and tomato and dress with the lemon juice.', 'Serve the beans and vegetables over the rice.'] },
  { title: 'Lentil and carrot stew', meals: ['dinner', 'lunch'], prep: 10, cook: 25, rows: [['cooked lentils', 'lentils, cooked', 400, 'g', 400], ['carrots', 'carrots, raw', 2, 'each', 122], ['onion', 'onion, raw', 1, 'each', 110], ['garlic cloves', 'garlic, raw', 2, 'each', 6], ['tomatoes', 'tomatoes, raw', 200, 'g', 200], OIL], steps: ['Soften the chopped onion, carrots and garlic in the oil.', 'Add the chopped tomatoes and cook down.', 'Stir in the lentils with some water and simmer.', 'Season with salt and black pepper.'] },
  { title: 'Crisp tofu with rice and broccoli', meals: ['lunch', 'dinner'], prep: 10, cook: 20, rows: [['firm tofu', 'tofu, firm, raw', 300, 'g', 300], ['white rice', 'white rice, raw', 80, 'g', 80], ['broccoli', 'broccoli, raw', 200, 'g', 200], ['garlic cloves', 'garlic, raw', 2, 'each', 6], OIL], steps: ['Simmer the rice in salted water until tender.', 'Pat the tofu dry, cube it and fry in the oil until crisp.', 'Add the garlic and broccoli with a splash of water and cover until tender.', 'Serve over the rice.'] },
  { title: 'Chickpea and spinach pan', meals: ['lunch', 'dinner'], prep: 5, cook: 15, rows: [['cooked chickpeas', 'chickpeas, mature seeds, cooked, boiled', 300, 'g', 300], ['spinach', 'spinach, raw', 120, 'g', 120], ['tomatoes', 'tomatoes, raw', 200, 'g', 200], ['garlic cloves', 'garlic, raw', 2, 'each', 6], OIL], steps: ['Warm the garlic in the oil.', 'Add the chopped tomatoes and cook until soft.', 'Stir in the chickpeas and spinach until hot.'] },
  { title: 'Chicken and vegetable egg-fried rice', meals: ['dinner', 'lunch'], prep: 10, cook: 20, rows: [['chicken breast', 'chicken breast, raw', 180, 'g', 180], ['eggs', 'eggs, whole, raw', 2, 'each', 100], ['white rice', 'white rice, raw', 80, 'g', 80], ['carrots', 'carrots, raw', 1, 'each', 61], ['onion', 'onion, raw', 1, 'each', 110], OIL], steps: ['Simmer the rice in salted water until tender, then drain.', 'Fry the diced chicken in the oil until it reaches 165°F (74°C) inside.', 'Add the diced onion and carrots until soft.', 'Push to one side, scramble the eggs until fully set, then toss with the rice.'] },
  { title: 'Greek yogurt with apple', meals: ['snacks'], prep: 3, cook: 0, rows: [['Greek yogurt', 'Greek yogurt, plain, nonfat', 200, 'g', 200], ['apple', 'apple, raw', 1, 'each', 182]], steps: ['Dice the apple.', 'Stir it into the yogurt.'] },
  { title: 'Boiled eggs and carrot sticks', meals: ['snacks'], prep: 2, cook: 8, rows: [['eggs', 'eggs, whole, raw', 2, 'each', 100], ['carrots', 'carrots, raw', 1, 'each', 61]], steps: ['Boil the eggs until the yolks are firm.', 'Cut the carrots into sticks.'] },
  { title: 'Apple with peanut butter', meals: ['snacks'], prep: 2, cook: 0, rows: [['apple', 'apple, raw', 1, 'each', 182], ['peanut butter', 'peanut butter, smooth', 2, 'tbsp', 32]], steps: ['Slice the apple.', 'Serve with the peanut butter for dipping.'] },
  { title: 'Banana and almonds', meals: ['snacks'], prep: 1, cook: 0, rows: [['banana', 'banana, raw', 1, 'each', 118], ['almonds', 'almonds', 25, 'g', 25]], steps: ['Slice the banana.', 'Eat with the almonds.'] },
  { title: 'Garlic tofu bites', meals: ['snacks'], prep: 3, cook: 7, rows: [['firm tofu', 'tofu, firm, raw', 150, 'g', 150], ['garlic cloves', 'garlic, raw', 1, 'each', 3], ['olive oil', 'olive oil', 1, 'tsp', 4.5]], steps: ['Cube the tofu and pat it dry.', 'Fry in the oil with the garlic until golden.'] },
  { title: 'Chickpeas with lemon', meals: ['snacks'], prep: 3, cook: 0, rows: [['cooked chickpeas', 'chickpeas, mature seeds, cooked, boiled', 120, 'g', 120], ['lemon juice', 'lemon juice, raw', 1, 'tbsp', 15]], steps: ['Toss the chickpeas with the lemon juice and a pinch of salt.'] },
  { title: 'Tomato and avocado salad', meals: ['snacks', 'lunch'], prep: 5, cook: 0, rows: [['avocado', 'avocado, raw', 80, 'g', 80], ['tomato', 'tomato, raw', 1, 'each', 123], ['lemon juice', 'lemon juice, raw', 1, 'tbsp', 15]], steps: ['Dice the avocado and tomato.', 'Dress with the lemon juice and season.'] },
  { title: 'Egg-white and spinach omelette', meals: ['breakfast'], prep: 5, cook: 8, rows: [['egg whites', 'egg white, raw', 250, 'g', 250], ['egg', 'eggs, whole, raw', 1, 'each', 50], ['spinach', 'spinach, raw', 80, 'g', 80], ['whole-wheat bread', 'whole-wheat bread', 60, 'g', 60], ['olive oil', 'olive oil', 1, 'tsp', 4.5]], steps: ['Toast the bread.', 'Wilt the spinach in the oil.', 'Beat the egg whites with the egg, pour over and cook until fully set.', 'Fold and serve with the toast.'] },
  { title: 'Cottage cheese with apple and oats', meals: ['breakfast', 'snacks'], prep: 5, cook: 0, rows: [['cottage cheese', 'cottage cheese, lowfat', 250, 'g', 250], ['apple', 'apple, raw', 1, 'each', 182], ['rolled oats', 'rolled oats, dry', 40, 'g', 40]], steps: ['Dice the apple.', 'Stir the oats and apple into the cottage cheese.'] },
  { title: 'Peanut butter and banana oats', meals: ['breakfast'], prep: 2, cook: 6, rows: [['rolled oats', 'rolled oats, dry', 80, 'g', 80], ['banana', 'banana, raw', 1, 'each', 118], ['peanut butter', 'peanut butter, smooth', 2, 'tbsp', 32]], steps: ['Simmer the oats in water until creamy.', 'Stir in the peanut butter.', 'Top with the sliced banana.'] },
  { title: 'Chickpea and potato hash', meals: ['breakfast', 'lunch'], prep: 8, cook: 20, rows: [['cooked chickpeas', 'chickpeas, mature seeds, cooked, boiled', 250, 'g', 250], ['potatoes', 'potatoes, raw', 200, 'g', 200], ['red bell pepper', 'red bell pepper, raw', 120, 'g', 120], ['spinach', 'spinach, raw', 60, 'g', 60], OIL], steps: ['Dice the potatoes and fry them in the oil, covered, until tender.', 'Add the diced pepper and cook until soft.', 'Stir in the chickpeas and spinach until hot.'] },
  { title: 'Tofu and spinach breakfast pan', meals: ['breakfast'], prep: 5, cook: 10, rows: [['firm tofu', 'tofu, firm, raw', 350, 'g', 350], ['spinach', 'spinach, raw', 100, 'g', 100], ['tomato', 'tomato, raw', 1, 'each', 123], ['olive oil', 'olive oil', 1, 'tsp', 4.5]], steps: ['Crumble the tofu into the hot oil and cook until golden.', 'Add the chopped tomato and spinach until soft.', 'Season with salt and black pepper.'] },
  { title: 'Tuna and white bean salad', meals: ['lunch', 'dinner'], prep: 10, cook: 0, rows: [['canned tuna', 'tuna, light, canned in water, drained', 160, 'g', 160], ['cooked white beans', 'white beans, cooked', 200, 'g', 200], ['tomato', 'tomato, raw', 1, 'each', 123], ['lemon juice', 'lemon juice, raw', 1, 'tbsp', 15], OIL], steps: ['Drain the tuna.', 'Dice the tomato and mix it with the beans and tuna.', 'Dress with the oil and lemon juice.'] },
  { title: 'Shrimp and tomato rice', meals: ['dinner', 'lunch'], prep: 10, cook: 20, rows: [['shrimp', 'shrimp, raw', 250, 'g', 250], ['white rice', 'white rice, raw', 80, 'g', 80], ['tomatoes', 'tomatoes, raw', 200, 'g', 200], ['garlic cloves', 'garlic, raw', 2, 'each', 6], OIL], steps: ['Simmer the rice in salted water until tender.', 'Cook the garlic and chopped tomatoes in the oil until thick.', 'Add the shrimp and cook until pink and firm all through.', 'Serve over the rice.'] },
  { title: 'Turkey and lentil chili', meals: ['dinner', 'lunch'], prep: 10, cook: 25, rows: [['lean ground turkey', 'ground turkey, raw', 180, 'g', 180], ['cooked lentils', 'lentils, cooked', 200, 'g', 200], ['tomatoes', 'tomatoes, raw', 250, 'g', 250], ['onion', 'onion, raw', 1, 'each', 110], ['garlic cloves', 'garlic, raw', 2, 'each', 6]], steps: ['Brown the turkey until it reaches 165°F (74°C).', 'Add the chopped onion and garlic until soft.', 'Add the chopped tomatoes and lentils and simmer until thick.'] },
  { title: 'Seared cod with lentils', meals: ['dinner', 'lunch'], prep: 8, cook: 18, rows: [['cod fillet', 'cod, raw', 250, 'g', 250], ['cooked lentils', 'lentils, cooked', 250, 'g', 250], ['carrots', 'carrots, raw', 1, 'each', 61], ['lemon juice', 'lemon juice, raw', 1, 'tbsp', 15], OIL], steps: ['Soften the diced carrots in half of the oil, then add the lentils to warm.', 'Fry the cod in the rest of the oil until it reaches 145°F (63°C) inside.', 'Serve on the lentils with the lemon juice.'] },
  { title: 'Tempeh and pepper stir-fry', meals: ['dinner', 'lunch'], prep: 10, cook: 18, rows: [['tempeh', 'tempeh', 220, 'g', 220], ['white rice', 'white rice, raw', 60, 'g', 60], ['red bell pepper', 'red bell pepper, raw', 120, 'g', 120], ['broccoli', 'broccoli, raw', 150, 'g', 150], ['olive oil', 'olive oil', 1, 'tsp', 4.5]], steps: ['Simmer the rice in salted water until tender.', 'Slice the tempeh and brown it in the oil.', 'Add the pepper and broccoli with a splash of water and cook until tender.', 'Serve over the rice.'] },
  { title: 'Tofu and lentil bowl', meals: ['lunch', 'dinner'], prep: 8, cook: 15, rows: [['firm tofu', 'tofu, firm, raw', 300, 'g', 300], ['cooked lentils', 'lentils, cooked', 250, 'g', 250], ['spinach', 'spinach, raw', 100, 'g', 100], ['lemon juice', 'lemon juice, raw', 1, 'tbsp', 15], ['olive oil', 'olive oil', 1, 'tsp', 4.5]], steps: ['Brown the cubed tofu in the oil.', 'Add the lentils and spinach until hot.', 'Finish with the lemon juice.'] },
  { title: 'Edamame with lemon', meals: ['snacks'], prep: 2, cook: 5, rows: [['shelled edamame', 'edamame, cooked', 180, 'g', 180], ['lemon juice', 'lemon juice, raw', 1, 'tbsp', 15]], steps: ['Warm the edamame in salted water and drain.', 'Dress with the lemon juice.'] },
  { title: 'Tuna and tomato plate', meals: ['snacks'], prep: 4, cook: 0, rows: [['canned tuna', 'tuna, light, canned in water, drained', 110, 'g', 110], ['tomato', 'tomato, raw', 1, 'each', 123]], steps: ['Drain the tuna.', 'Slice the tomato and top it with the tuna.'] },
  { title: 'Cottage cheese and tomato', meals: ['snacks'], prep: 3, cook: 0, rows: [['cottage cheese', 'cottage cheese, lowfat', 200, 'g', 200], ['tomato', 'tomato, raw', 1, 'each', 123]], steps: ['Slice the tomato.', 'Top with the cottage cheese and black pepper.'] },
];

const allowed = (d: Dish, p: FoodPreferences) =>
  !checkRecipe(d.rows.map((r) => ({ names: [r[0], r[1]] })), [d.title, ...d.steps], p).violations.length;

interface Candidate { dish: Dish; items: (FridgeItem | undefined)[]; toBuy: number; eaten: Portion; used: boolean }

const asDraft = (dish: Dish, servings: number, items: (FridgeItem | undefined)[], slot: string | null): DraftRecipe => ({
  slot, title: dish.title, summary: 'A sample recipe.', prepMinutes: dish.prep, cookMinutes: dish.cook, steps: dish.steps,
  ingredients: dish.rows.map(([name, foodName, amount, unit, grams], i): DraftIngredient => ({
    name, foodName, amount: amount * servings, unit, grams: grams * servings, fridgeItemId: items[i]?.id ?? null, optional: false,
  })),
});

const fits = (row: Row, item: FridgeItem) => matchScore(row[0], item) > 0.55 || matchScore(item.name, { name: row[1] }) > 0.55;

/** Picks the dishes that together come closest to the targets, preferring food at hand. */
function pickDay(slots: ModelCall['ask']['slots'], all: Candidate[]): Map<string, Candidate> {
  const energy = slots.reduce((n, s) => n + s.energy, 0);
  const protein = slots.reduce((n, s) => n + (s.protein ?? 0), 0);
  const lean = (c: Candidate) => (protein ? Math.max(0, 1 - (c.eaten.protein / c.eaten.energy) / (protein / energy)) : 0);
  const cost = (c: Candidate) => 0.5 * (c.toBuy / c.dish.rows.length) + lean(c) + (c.used ? 2 : 0);
  // Eight per slot keeps the search small enough for a phone.
  const options = slots.map((s) => all.filter((c) => c.dish.meals.includes(s.meal)).sort((a, b) => cost(a) - cost(b)).slice(0, 8));
  const picked: Candidate[] = [];
  let best: { score: number; day: Candidate[] } = { score: Infinity, day: [] };
  const walk = (n: number, e: number, p: number, extra: number) => {
    if (n === slots.length) {
      const size = Math.min(1.6, Math.max(0.6, energy / e));
      const score = miss({ energy: e * size, protein: p * size }, { energy, protein }) + 0.01 * (size - 1) ** 2 + extra / slots.length;
      if (score < best.score) best = { score, day: [...picked] };
      return;
    }
    for (const c of options[n]!) {
      if (picked.includes(c)) continue;
      picked.push(c);
      walk(n + 1, e + c.eaten.energy, p + c.eaten.protein, extra + 0.03 * (c.toBuy / c.dish.rows.length) + (c.used ? 1 : 0));
      picked.pop();
    }
  };
  walk(0, 0, 0, 0);
  return new Map(best.day.map((c, i) => [slots[i]!.id, c]));
}

const PLAIN: FoodPreferences = { diet: 'omnivore', allergies: [], dislikes: [], cravings: [] };

function practice(foods: RecipeFoods) {
  const portions = new Map<Dish, Promise<Portion>>();
  /** What one serving of a dish gives, from the food data. */
  const portionOf = (dish: Dish) => {
    let p = portions.get(dish);
    if (!p) {
      p = prepareRecipe(asDraft(dish, 1, [], null), { preferences: PLAIN, servings: 1 }, [], foodLookup(foods)).then((r) => {
        const n = perServing(r);
        return { energy: n.energy || 1, protein: n.protein ?? 0 };
      });
      p.catch(() => portions.delete(dish));
      portions.set(dish, p);
    }
    return p;
  };
  return (servings: number): RecipeModel => async ({ ask }) => {
    const all = (await Promise.all(DISHES.map(async (dish): Promise<Candidate> => {
      const items = dish.rows.map((row) => ask.items.find((i) => fits(row, i)));
      return { dish, items, toBuy: items.filter((i) => !i).length, eaten: await portionOf(dish), used: ask.skip.includes(dish.title) };
    }))).filter((c) => allowed(c.dish, ask.preferences)
      && (ask.maxMinutes === undefined || c.dish.prep + c.dish.cook <= ask.maxMinutes)
      && (ask.maxToBuy === undefined || c.toBuy <= ask.maxToBuy)
      && !c.dish.rows.some((r, i) => !c.items[i] && matchesAny(r[0], ask.preferences.cravings)));

    if (ask.slots.length) {
      const day = pickDay(ask.slots, all);
      return ask.slots.flatMap((s) => {
        const c = day.get(s.id);
        return c ? [asDraft(c.dish, servings, c.items, s.id)] : [];
      });
    }
    return all
      .filter((c) => !c.used && (ask.meal ? c.dish.meals.includes(ask.meal) : !c.dish.meals.includes('snacks')))
      .sort((a, b) => a.toBuy / a.dish.rows.length - b.toBuy / b.dish.rows.length)
      .slice(0, ask.count)
      .map((c) => asDraft(c.dish, servings, c.items, null));
  };
}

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
  const practiceModel = practice(cached);
  return {
    suggest: (request, o) => suggestRecipes(request, { model: practiceModel(request.servings), foods: cached }, o?.signal),
    planDay: (request, o) => planDay(request, { model: practiceModel(1), foods: cached }, o?.signal),
  };
}
