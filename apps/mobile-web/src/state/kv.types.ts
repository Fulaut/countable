export interface KeyValueStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  getMany(keys: string[]): Promise<Map<string, string | null>>;
  keys(): Promise<string[]>;
  clear(): Promise<void>;
  /** Called as soon as a change is made, before it is written. Lets sync know the stored value is out of date. */
  willSet?(key: string): void;
}
