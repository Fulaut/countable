import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import type { z } from 'zod';
import { Draft } from './draft';
import { ModelOutputError, type RecipeModel } from './output';
import { PHOTO_PROMPT, readSeen, Seen, type PhotoModel } from './photo';

export interface ClaudeOptions {
  /** Defaults to ANTHROPIC_API_KEY. Server only. */
  apiKey?: string;
  model?: string;
  effort?: 'low' | 'medium' | 'high';
  client?: Anthropic;
}

const connect = (options: ClaudeOptions) =>
  options.client ?? new Anthropic({ ...(options.apiKey ? { apiKey: options.apiKey } : {}), timeout: 180_000, maxRetries: 1 });

/** One request whose answer has to fit a schema. */
async function ask<T extends z.ZodType>(
  client: Anthropic, options: ClaudeOptions, schema: T, system: string, content: string | Anthropic.Beta.BetaContentBlockParam[], signal?: AbortSignal,
): Promise<z.infer<T>> {
  let message;
  try {
    message = await client.beta.messages.stream({
      model: options.model ?? 'claude-opus-5-6',
      max_tokens: 32_000,
      thinking: { type: 'adaptive' },
      output_config: { effort: options.effort ?? 'medium', format: betaZodOutputFormat(schema) },
      // If a safety check wrongly declines a request, another Claude model answers instead.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system,
      messages: [{ role: 'user', content }],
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
  return message.parsed_output;
}

export function claudeModel(options: ClaudeOptions = {}): RecipeModel {
  const client = connect(options);
  return async ({ system, prompt, signal }) => (await ask(client, options, Draft, system, prompt, signal)).recipes;
}

export function claudePhotoModel(options: ClaudeOptions = {}): PhotoModel {
  const client = connect(options);
  return async (photo, o) => readSeen(await ask(client, options, Seen, PHOTO_PROMPT, [
    { type: 'image', source: { type: 'base64', media_type: photo.mediaType, data: photo.base64 } },
    { type: 'text', text: 'Which foods are in this photo?' },
  ], o?.signal));
}
