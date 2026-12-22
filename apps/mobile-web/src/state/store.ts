import { createAppStore } from './createStore';
import { kv } from './kv';

export const useApp = createAppStore(kv);
