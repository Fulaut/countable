import type { SupabaseClient } from '@supabase/supabase-js';
import type { RemoteRecords } from './sync';

const PAGE = 1000;

/** The `records` table. Row rules limit every request to the signed-in person. See supabase/migrations. */
export function remoteRecords(client: SupabaseClient): RemoteRecords {
  const table = () => client.from('records');
  return {
    async versions() {
      const found = new Map<string, number>();
      for (let from = 0; ; from += PAGE) {
        const { data, error } = await table().select('key, version').order('key').range(from, from + PAGE - 1);
        if (error) throw error;
        for (const row of data) found.set(row.key as string, row.version as number);
        if (data.length < PAGE) return found;
      }
    },
    async read(keys) {
      const { data, error } = await table().select('key, value, version').in('key', keys);
      if (error) throw error;
      return data.map((row) => ({ key: row.key as string, value: JSON.stringify(row.value), version: row.version as number }));
    },
    async write(key, text, seen) {
      const value: unknown = JSON.parse(text);
      if (seen === 0) {
        const { error } = await table().insert({ key, value, version: 1 });
        if (error?.code === '23505') return false; // Already there, from another device.
        if (error) throw error;
        return true;
      }
      const { data, error } = await table().update({ value, version: seen + 1 }).eq('key', key).eq('version', seen).select('key');
      if (error) throw error;
      return data.length === 1;
    },
    async clear() {
      const { error } = await table().delete().neq('key', '');
      if (error) throw error;
    },
  };
}
