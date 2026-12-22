import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it } from 'vitest';
import { claudeModel, ModelOutputError } from '../src/server';
import { draft, ing, prefs } from './fixtures';

/** A stand-in for the Claude API that streams one answer, so the real SDK code path runs. */
function api(text: string, stop = 'end_turn', status = 200) {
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
    if (status !== 200) return new Response(JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: 'no' } }), { status, headers: { 'content-type': 'application/json' } });
    return new Response(events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream' } });
  };
  return { sent, model: claudeModel({ client: new Anthropic({ apiKey: 'test', maxRetries: 0, fetch: fetch as typeof globalThis.fetch }) }) };
}
const call = { system: 's', prompt: 'p', ask: { slots: [], count: 1, items: [], preferences: prefs(), skip: [] } };

describe('claudeModel', () => {
  it('asks for schema-shaped output and parses it', async () => {
    const recipes = [draft('Eggs', [ing('eggs', 2, 'each')])];
    const { model, sent } = api(JSON.stringify({ recipes }));
    expect(await model(call)).toEqual(recipes);
    expect(sent[0]).toMatchObject({ model: 'claude-opus-5-6', stream: true, fallbacks: 'default', output_config: { effort: 'medium', format: { type: 'json_schema' } } });
  });
  it('treats refusals, cut-off and empty answers as unusable', async () => {
    for (const [text, stop] of [['{"recipes":[]}', 'refusal'], ['{"recipes":[{"ti', 'max_tokens'], ['', 'schema_enforcement_failed'], ['{"recipes":[{"title":1}]}', 'end_turn']] as const) {
      await expect(api(text, stop).model(call)).rejects.toBeInstanceOf(ModelOutputError);
    }
  });
  it('passes API errors through', async () => {
    await expect(api('', 'end_turn', 401).model(call)).rejects.toBeInstanceOf(Anthropic.AuthenticationError);
  });
});
