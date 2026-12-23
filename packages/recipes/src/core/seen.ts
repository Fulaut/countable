import type { FridgeItem } from '@countable/shared';
import type { SeenFood } from '../server/photo';
import { phrase } from './text';

export const findSame = (items: FridgeItem[], name: string) => items.find((i) => phrase(i.name) === phrase(name));

/**
 * Puts confirmed foods in the fridge. A photo shows all there is, so a food that is already listed
 * gets the new amount. Adding it on top would double the fridge with every photo.
 */
export function addSeen(items: FridgeItem[], seen: Omit<SeenFood, 'sure'>[], place: FridgeItem['location'], newId: () => string, now = new Date()): FridgeItem[] {
  let next = items;
  for (const { name, quantity } of seen) {
    const old = findSame(next, name);
    next = old
      ? next.map((i) => (i === old && quantity ? { ...i, quantity } : i))
      : [...next, { id: newId(), name: name.trim(), location: place, addedAt: now.toISOString(), ...(quantity ? { quantity } : {}) }];
  }
  return next;
}
