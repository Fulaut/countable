import { z } from 'zod';

/** What a language model must answer with. */
export const Draft = z.object({
  recipes: z.array(z.object({
    slot: z.string().nullable(),
    title: z.string(),
    summary: z.string(),
    prepMinutes: z.number(),
    cookMinutes: z.number(),
    ingredients: z.array(z.object({
      name: z.string(),
      foodName: z.string(),
      amount: z.number(),
      unit: z.enum(['g', 'kg', 'ml', 'l', 'oz', 'lb', 'tsp', 'tbsp', 'cup', 'each']),
      grams: z.number(),
      fridgeItemId: z.string().nullable(),
      optional: z.boolean(),
    })),
    steps: z.array(z.string()),
  })),
});
