import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it, vi } from 'vitest';
import { createRecipeClient } from '../src/client';
import { addSeen } from '../src/core/seen';
import { claudePhotoModel, createRecipeHandler, ModelOutputError, type FoodPhoto, type PhotoModel } from '../src/server';
import { readSeen } from '../src/server/photo';

const photo: FoodPhoto = { base64: 'A'.repeat(400), mediaType: 'image/jpeg' };
const food = (name: string, amount: number | null = null, unit: string | null = null, sure = true) => ({ name, amount, unit, sure });

describe('readSeen', () => {
  it('keeps usable foods once and drops half-known amounts', () => {
    expect(readSeen({ foods: [food(' eggs ', 6, 'each'), food('Egg', 2, 'each'), food('  '), food('milk', 0, 'l'), food('ham', 200, null, false)] })).toEqual([
      { name: 'eggs', sure: true, quantity: { amount: 6, unit: 'each' } }, { name: 'milk', sure: true }, { name: 'ham', sure: false },
    ]);
  });
  it('refuses answers of another shape', () => {
    expect(() => readSeen({ foods: ['eggs'] })).toThrow(ModelOutputError);
    expect(() => readSeen('eggs')).toThrow(ModelOutputError);
  });
});

describe('addSeen', () => {
  it('adds new food and sets, not sums, the amount of food already listed', () => {
    const milk = { id: 'm', name: 'Milk', location: 'fridge' as const, addedAt: '2026-01-01', expiresOn: '2026-12-30', quantity: { amount: 1, unit: 'l' as const } };
    const ham = { ...milk, id: 'h', name: 'ham' };
    let n = 0;
    const next = addSeen([milk, ham], [{ name: 'milk', quantity: { amount: 2, unit: 'l' } }, { name: 'ham' }, { name: 'rice' }], 'pantry', () => `n${n++}`, new Date(0));
    expect(next).toEqual([{ ...milk, quantity: { amount: 2, unit: 'l' } }, ham, { id: 'n0', name: 'rice', location: 'pantry', addedAt: '1970-01-01T00:00:00.000Z' }]);
  });
});

const setup = (photoModel?: PhotoModel, user: { userId: string } | null = { userId: 'u' }, allow?: () => Promise<boolean>) => {
  const handler = createRecipeHandler({
    model: async () => [], foods: { search: async () => [], get: async () => null } as never, photoModel, authorize: async () => user, allow, onError: () => {},
  });
  return createRecipeClient({ baseUrl: 'https://api.test', fetch: (url, init) => handler(new Request(url as string, init)) });
};

describe('POST /recipes/photo', () => {
  it('gives the foods, also for a photo of several megabytes', async () => {
    const model = vi.fn<PhotoModel>(async () => [{ name: 'eggs', sure: true }]);
    const big = { ...photo, base64: 'A'.repeat(4_000_000), uri: 'file:///private/me.jpg' };
    expect(await setup(model).recognizeFood(big)).toEqual([{ name: 'eggs', sure: true }]);
    expect(model.mock.calls[0]![0]).toEqual({ base64: big.base64, mediaType: 'image/jpeg' });
  });
  it('spends nothing on strangers, heavy users, bad files or when photos are off', async () => {
    const model = vi.fn<PhotoModel>();
    await expect(setup(model, null).recognizeFood(photo)).rejects.toMatchObject({ code: 'signed_out' });
    await expect(setup(model, { userId: 'u' }, async () => false).recognizeFood(photo)).rejects.toMatchObject({ code: 'too_many' });
    for (const bad of [{ ...photo, mediaType: 'image/svg+xml' }, { ...photo, base64: '<'.repeat(400) }, { ...photo, base64: 'A'.repeat(6_000_000) }]) {
      await expect(setup(model).recognizeFood(bad as FoodPhoto)).rejects.toMatchObject({ code: 'bad_request' });
    }
    await expect(setup().recognizeFood(photo)).rejects.toThrow();
    expect(model).not.toHaveBeenCalled();
  });
  it('reports an unusable answer as unavailable', async () => {
    await expect(setup(async () => { throw new ModelOutputError('x'); }).recognizeFood(photo)).rejects.toMatchObject({ code: 'unavailable' });
  });
});

describe('claudePhotoModel', () => {
  const api = (text: string, stop = 'end_turn') => {
    const sent: Record<string, any>[] = [];
    const events = [
      { type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-6', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } },
      { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
      { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } },
      { type: 'content_block_stop', index: 0 },
      { type: 'message_delta', delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 9 } },
      { type: 'message_stop' },
    ];
    const fetch = async (_: unknown, init?: RequestInit) => {
      sent.push(JSON.parse(String(init?.body)));
      return new Response(events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream' } });
    };
    return { sent, model: claudePhotoModel({ client: new Anthropic({ apiKey: 'test', maxRetries: 0, fetch: fetch as typeof globalThis.fetch }) }) };
  };
  it('sends the image before the question and reads the answer', async () => {
    const { model, sent } = api(JSON.stringify({ foods: [food('eggs', 6, 'each')] }));
    expect(await model(photo)).toEqual([{ name: 'eggs', sure: true, quantity: { amount: 6, unit: 'each' } }]);
    expect(sent[0]!.messages[0].content).toMatchObject([{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: photo.base64 } }, { type: 'text' }]);
  });
  it('treats a refusal as unusable', async () => {
    await expect(api('{"foods":[]}', 'refusal').model(photo)).rejects.toBeInstanceOf(ModelOutputError);
  });
});
