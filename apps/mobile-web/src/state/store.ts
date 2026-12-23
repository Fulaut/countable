import { createSync } from '../account/sync';
import { createAppStore } from './createStore';
import { kv } from './kv';

let changed = () => {};
/** Called after every save. The account module uses it to upload. */
export const onSaved = (listener: () => void) => { changed = listener; };

export const sync = createSync(kv, () => useApp.getState(), () => changed());
export const useApp = createAppStore(sync.store);
export const liveRecords = { reset: () => useApp.getState().load() };
