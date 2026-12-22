import type { CheckoutHandoff, ShoppingListItem } from '@countable/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { MatchedLine } from '../match';
import { GroceryError, type NearbyStore } from '../providers/types';
import type { CountableGroceryService } from '../service';

export type CheckoutStatus =
  | { step: 'review' }
  | { step: 'sending' }
  | { step: 'sent'; handoff: CheckoutHandoff }
  | { step: 'failed'; message: string };

export interface CheckoutState {
  storeId: string;
  selectStore: (id: string) => void;
  /** undefined until known, or when the store matches on its own page. */
  lines: MatchedLine[] | undefined;
  /** Shops near the postal code, when the service covers several. */
  nearby: NearbyStore[] | undefined;
  status: CheckoutStatus;
  /** Makes the store page and resolves to it, or to undefined if it failed. */
  send: () => Promise<CheckoutHandoff | undefined>;
}

/** Everything CheckoutScreen needs to know. Going back to the list and changing it starts over. */
export function useCheckout(
  service: CountableGroceryService, list: ShoppingListItem[], postalCode?: string,
): CheckoutState {
  const [storeId, setStoreId] = useState(service.stores[0]!.id);
  const [lines, setLines] = useState<MatchedLine[]>();
  const [nearby, setNearby] = useState<NearbyStore[]>();
  const [status, setStatus] = useState<CheckoutStatus>({ step: 'review' });
  const sending = useRef<AbortController>(undefined);

  useEffect(() => {
    const controller = new AbortController();
    setLines(undefined);
    setStatus({ step: 'review' });
    service.match(list, { retailer: storeId, signal: controller.signal }).then(
      (found) => { if (!controller.signal.aborted) setLines(found); },
      () => { /* Matching is a preview. Sending the list still works without it. */ },
    );
    return () => {
      controller.abort();
      sending.current?.abort();
    };
  }, [service, list, storeId]);

  useEffect(() => {
    const controller = new AbortController();
    setNearby(undefined);
    service.nearbyStores({ retailer: storeId, postalCode, signal: controller.signal }).then(
      (found) => { if (!controller.signal.aborted) setNearby(found); },
      () => { /* Only a preview. The person picks the store on the store's page. */ },
    );
    return () => controller.abort();
  }, [service, storeId, postalCode]);

  const send = useCallback(async () => {
    sending.current?.abort();
    const controller = new AbortController();
    sending.current = controller;
    setStatus({ step: 'sending' });
    try {
      const handoff = await service.createHandoff(list, { retailer: storeId, postalCode, signal: controller.signal });
      if (controller.signal.aborted) return undefined;
      setStatus({ step: 'sent', handoff });
      return handoff;
    } catch (error) {
      if (!controller.signal.aborted) {
        const message = error instanceof GroceryError ? error.message : 'Something went wrong. Try again in a moment.';
        setStatus({ step: 'failed', message });
      }
      return undefined;
    }
  }, [service, list, storeId, postalCode]);

  return { storeId, selectStore: setStoreId, lines, nearby, status, send };
}
