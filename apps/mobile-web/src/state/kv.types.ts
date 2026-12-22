export interface KeyValueStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  getMany(keys: string[]): Promise<Map<string, string | null>>;
  keys(): Promise<string[]>;
  clear(): Promise<void>;
}
