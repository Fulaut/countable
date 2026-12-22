import { describe, expect, it } from 'vitest';
import { draftFormat, ModelOutputError, parseDrafts } from '../src/withModel';

const recipe = {
  slot: 's1', title: 'Eggs', summary: 'Boiled eggs.', prepMinutes: 1, cookMinutes: 8, steps: ['Boil the eggs.'],
  ingredients: [{ name: 'eggs', foodName: 'egg, whole, raw', amount: 2, unit: 'each', grams: 100, fridgeItemId: null, optional: false }],
};

describe('a model without schema support', () => {
  it('is told every field', () => {
    for (const key of ['slot', 'foodName', 'fridgeItemId', 'grams', 'steps']) expect(draftFormat()).toContain(`"${key}"`);
  });
  it('has its answer checked', () => {
    expect(parseDrafts({ recipes: [recipe] })[0]!.title).toBe('Eggs');
    expect(() => parseDrafts({ recipes: [{ ...recipe, steps: 'Boil' }] })).toThrow(ModelOutputError);
    expect(() => parseDrafts([recipe])).toThrow(ModelOutputError);
  });
});
