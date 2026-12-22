import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';
import { ModelOutputError, type RecipeModel } from './output';

const Draft = z.object({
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

export interface ClaudeOptions {
  /** Defaults to ANTHROPIC_API_KEY. Server only. */
  apiKey?: string;
  model?: string;
  effort?: 'low' | 'medium' | 'high';
  client?: Anthropic;
}

export function claudeModel(options: ClaudeOptions = {}): RecipeModel {
  const client = options.client ?? new Anthropic({ ...(options.apiKey ? { apiKey: options.apiKey } : {}), timeout: 180_000, maxRetries: 1 });
  return async ({ system, prompt, signal }) => {
    let message;
    try {
      message = await client.beta.messages.stream({
        model: options.model ?? 'claude-opus-5-6',
        max_tokens: 32_000,
        thinking: { type: 'adaptive' },
        output_config: { effort: options.effort ?? 'medium', format: betaZodOutputFormat(Draft) },
        // If a safety check wrongly declines a recipe, another Claude model answers instead.
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        system,
        messages: [{ role: 'user', content: prompt }],
      }, { signal }).finalMessage();
    } catch (e) {
      if (e instanceof Anthropic.APIError) throw e;
      // The stream throws a plain AnthropicError when the JSON was cut short.
      if (e instanceof Anthropic.AnthropicError) throw new ModelOutputError(e.message);
      throw e;
    }
    if (message.stop_reason !== 'end_turn' || !message.parsed_output) {
      throw new ModelOutputError(`stopped with ${message.stop_reason}`);
    }
    return message.parsed_output.recipes;
  };
}
