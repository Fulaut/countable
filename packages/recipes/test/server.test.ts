import { describe, expect, it, vi } from 'vitest';
import { planNutrients, type DayPlanRequest, type RecipeRequest } from '@countable/shared';
import { createRecipeClient } from '../src/client';
import { createRecipeHandler, ModelOutputError, NoRecipeError, planDay, suggestRecipes, type RecipeModel } from '../src/server';
import type { DraftRecipe } from '../src/types';
import { draft, foods, goal, ing, item, kcal, prefs } from './fixtures';

/** Answers with each list in turn and remembers what it was asked. */
function fake(...rounds: (DraftRecipe[] | Error)[]) {
  const prompts: string[] = [];
  const model: RecipeModel = async ({ prompt }) => {
    prompts.push(prompt);
    const r = rounds[prompts.length - 1] ?? [];
    if (r instanceof Error) throw r;
    return r;
  };
  return { model, prompts };
}
const deps = (model: RecipeModel) => ({ model, foods, now: () => new Date('2026-12-22T18:00:00Z') });
const req = (x: Partial<RecipeRequest> = {}): RecipeRequest => ({ fridge: [], preferences: prefs(), servings: 1, count: 1, today: '2026-12-22', ...x });
const chicken = draft('Chicken and rice', [ing('chicken breast, raw', 200, 'g'), ing('white rice', 100, 'g')]);
const satay = draft('Peanut noodles', [ing('peanut butter', 50, 'g'), ing('banana', 1, 'each')]);

describe('suggestRecipes', () => {
  it('replaces a recipe that breaks an allergy and never shows it', async () => {
    const f = fake([satay], [chicken]);
    const out = await suggestRecipes(req({ preferences: prefs({ allergies: ['peanut'] }) }), deps(f.model));
    expect(out.map((r) => r.title)).toEqual(['Chicken and rice']);
    expect(f.prompts[1]).toContain('Peanut noodles: ');
  });
  it('gives up instead of showing an unsafe recipe', async () => {
    const f = fake([satay], [satay]);
    await expect(suggestRecipes(req({ preferences: prefs({ allergies: ['peanut'] }) }), deps(f.model))).rejects.toBeInstanceOf(NoRecipeError);
  });
  it('shows a heavy recipe with a warning only when nothing lighter came', async () => {
    const out = await suggestRecipes(req({ remainingToday: { energy: 400 } }), deps(fake([chicken], []).model));
    expect(out[0]!.warnings?.[0]).toMatch(/205 kcal over/);
  });
  it('leaves expired food out and maps ids back', async () => {
    const f = fake([draft('Eggs', [ing('eggs', 2, 'each', { fridgeItemId: 'f1' })])]);
    const fridge = [item('long-id-1', 'Eggs', 6, 'each', { expiresOn: '2026-12-24' }), item('long-id-2', 'Old milk', 1, 'l', { expiresOn: '2026-12-01' })];
    const out = await suggestRecipes(req({ fridge }), deps(f.model));
    expect(f.prompts[0]).not.toContain('Old milk');
    expect(out[0]!.ingredients[0]!.fridgeItemId).toBe('long-id-1');
  });
  it('tries again after a garbled answer, once', async () => {
    expect(await suggestRecipes(req(), deps(fake(new ModelOutputError('x'), [chicken]).model))).toHaveLength(1);
    await expect(suggestRecipes(req(), deps(fake(new ModelOutputError('x'), new ModelOutputError('y')).model))).rejects.toThrow('y');
  });
});

const setup = (model: RecipeModel, user: { userId: string } | null = { userId: 'u' }, allow?: () => Promise<boolean>) => {
  const onError = vi.fn();
  const handler = createRecipeHandler({ ...deps(model), authorize: async () => user, allow, onError });
  const client = createRecipeClient({ baseUrl: 'https://api.test/', fetch: (url, init) => handler(new Request(url as string, init)) });
  return { client, handler, onError };
};

const day = (): DraftRecipe[] => [
  draft('Oats with yogurt', [ing('rolled oats', 80, 'g'), ing('greek yogurt', 250, 'g'), ing('banana', 1, 'each')], { slot: 's1' }),
  draft('Yogurt bowl', [ing('greek yogurt', 250, 'g'), ing('apple', 1, 'each')], { slot: 's2' }),
  draft('Chicken rice bowl', [ing('chicken breast, raw', 220, 'g'), ing('white rice', 90, 'g'), ing('olive oil', 1, 'tbsp')], { slot: 's3' }),
  draft('Boiled eggs', [ing('eggs', 2, 'each')], { slot: 's4' }),
  draft('Tuna rice', [ing('canned tuna', 160, 'g'), ing('white rice', 100, 'g'), ing('olive oil', 1, 'tbsp')], { slot: 's5' }),
];
const planReq = (x: Partial<DayPlanRequest> = {}): DayPlanRequest => ({ day: '2026-12-22', goal: goal(2600, 200), fridge: [], preferences: prefs(), ...x });

describe('planDay', () => {
  it('meets 2,600 kcal and 200 g of protein with three meals and two snacks', async () => {
    const f = fake(day());
    const plan = await planDay(planReq(), deps(f.model));
    expect(plan.meals.map((m) => m.meal)).toEqual(['breakfast', 'snacks', 'lunch', 'snacks', 'dinner']);
    const { totals } = planNutrients(plan);
    expect(Math.abs(kcal(totals) - 2600)).toBeLessThan(130);
    expect(totals.protein).toBeGreaterThan(190);
    expect(plan.aimedFor).toMatchObject({ energy: 2600, protein: 200 });
    expect(plan.warnings).toBeUndefined();
    expect(f.prompts).toHaveLength(1);
  });
  it('shares the fridge between meals', async () => {
    const plan = await planDay(planReq({ fridge: [item('y', 'Greek yogurt', 300)] }), deps(fake(day()).model));
    const rows = plan.meals.flatMap((m) => m.recipe.ingredients).filter((i) => /yogurt/i.test(i.name));
    const used = rows.filter((i) => i.inFridge).reduce((n, i) => n + i.quantity.amount, 0);
    expect(used).toBeLessThanOrEqual(301);
    expect(rows.some((i) => !i.inFridge)).toBe(true);
  });
  it('swaps one meal, keeps the others as they were and still adds up', async () => {
    const first = await planDay(planReq(), deps(fake(day()).model));
    const keep = first.meals.filter((_, i) => i !== 2);
    const swap = fake([draft('Chicken and egg rice', [ing('chicken breast, raw', 180, 'g'), ing('eggs', 2, 'each'), ing('white rice', 100, 'g'), ing('olive oil', 1, 'tbsp')], { slot: 's3' })]);
    const second = await planDay(planReq({ keep, avoidTitles: ['Chicken rice bowl'] }), deps(swap.model));
    expect(second.meals.map((m) => m.recipe.title)).toEqual(['Oats with yogurt', 'Yogurt bowl', 'Chicken and egg rice', 'Boiled eggs', 'Tuna rice']);
    expect(second.meals[0]).toEqual(first.meals[0]);
    expect(swap.prompts[0]).toContain('Chicken rice bowl');
    expect(Math.abs(kcal(planNutrients(second).totals) - 2600)).toBeLessThan(130);
  });
  it('counts a logged meal once when another is swapped', async () => {
    const first = await planDay(planReq(), deps(fake(day()).model));
    const breakfast = { ...first.meals[0]!, loggedAt: '2026-12-22T08:00:00Z' };
    const keep = [breakfast, ...first.meals.slice(1, 4)];
    const { client } = setup(fake([day()[4]!]).model);
    const second = await client.planDay(planReq({ keep, eaten: breakfast.recipe.nutrientsPerServing }));
    expect(second.aimedFor.energy).toBe(2600);
    expect(second.meals[0]).toEqual(breakfast);
    expect(Math.abs(kcal(planNutrients(second).totals) - 2600)).toBeLessThan(130);
  });
  it('subtracts what was already eaten', async () => {
    const plan = await planDay(planReq({ eaten: { energy: 1200, protein: 90 }, slots: ['lunch', 'snacks', 'dinner'] }), deps(fake([
      { ...day()[2]!, slot: 's1' }, { ...day()[3]!, slot: 's2' }, { ...day()[4]!, slot: 's3' }]).model));
    expect(plan.aimedFor).toMatchObject({ energy: 1400, protein: 110 });
    expect(Math.abs(kcal(planNutrients(plan).totals) - 1400)).toBeLessThan(75);
  });
  it('tries again, then says plainly by how much it misses', async () => {
    const weak = day().map((d) => ({ ...d, ingredients: [ing('apple', 2, 'each')] }));
    const f = fake(weak, weak);
    const plan = await planDay(planReq(), deps(f.model));
    expect(f.prompts).toHaveLength(2);
    expect(f.prompts[1]).toContain('the targets are 2600 kcal and 200 g protein');
    expect(plan.warnings?.[0]).toMatch(/misses your goal: it has \d+ of 2600 kcal and \d+ of 200 g protein/);
  });
  it('replaces only the meal that breaks an allergy', async () => {
    const bad = day();
    bad[1] = { ...satay, slot: 's2' };
    const f = fake(bad, [day()[1]!]);
    const plan = await planDay(planReq({ preferences: prefs({ allergies: ['peanuts'] }) }), deps(f.model));
    expect(plan.meals[1]!.recipe.title).toBe('Yogurt bowl');
    expect(JSON.stringify(plan)).not.toMatch(/peanut/i);
  });
});

describe('over HTTP', () => {
  it('serves suggestions and plans to the client', async () => {
    expect((await setup(fake([chicken]).model).client.suggest(req()))[0]!.title).toBe('Chicken and rice');
    const { client } = setup(fake(day()).model);
    const plan = await client.planDay(planReq());
    expect(plan.meals).toHaveLength(5);
    const again = await setup(fake([{ ...day()[4]!, slot: 's5' }]).model).client.planDay(planReq({ keep: plan.meals.slice(0, 4) }));
    expect(again.meals).toHaveLength(5);
  });
  it('spends nothing on strangers, heavy users or bad requests', async () => {
    const f = fake();
    await expect(setup(f.model, null).client.suggest(req())).rejects.toMatchObject({ code: 'signed_out' });
    await expect(setup(f.model, { userId: 'u' }, async () => false).client.suggest(req())).rejects.toMatchObject({ code: 'too_many' });
    await expect(setup(f.model).client.suggest(req({ servings: 0 }))).rejects.toMatchObject({ code: 'bad_request' });
    await expect(setup(f.model).client.suggest(req({ note: 'x'.repeat(200_000) }))).rejects.toMatchObject({ code: 'bad_request' });
    expect((await setup(f.model).handler(new Request('https://api.test/other', { method: 'POST' }))).status).toBe(404);
    expect(f.prompts).toHaveLength(0);
  });
  it('hides details of failures from the client', async () => {
    const { client, onError } = setup(fake(new Error('secret key sk-1')).model);
    await expect(client.suggest(req())).rejects.toMatchObject({ code: 'unavailable', message: 'unavailable' });
    expect(onError).toHaveBeenCalledOnce();
    await expect(setup(fake([satay], [satay]).model).client.suggest(req({ preferences: prefs({ allergies: ['peanut'] }) }))).rejects.toMatchObject({ code: 'no_match' });
  });
});
