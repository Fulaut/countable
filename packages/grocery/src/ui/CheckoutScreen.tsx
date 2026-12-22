import type { FoodPreferences, ShoppingListItem } from '@countable/shared';
import { Button, Card, Choice, Field, Screen, Txt, radius, space, useIsWide } from '@countable/ui';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { applySwap, cravingSwaps } from '../cravings';
import { groupByAisle, markBought, removeItem, toBuyItems } from '../list';
import { totalCents, type MatchedLine } from '../match';
import { formatMeasure } from '../measure';
import type { StoreInfo } from '../providers/types';
import { CravingNote } from './CravingNote';
import type { CheckoutState } from './useCheckout';

export interface CheckoutScreenProps {
  list: ShoppingListItem[];
  preferences: FoodPreferences;
  keptItemIds: readonly string[];
  stores: readonly StoreInfo[];
  /** From useCheckout. */
  checkout: CheckoutState;
  postalCode: string;
  onPostalCodeChange: (postalCode: string) => void;
  onChange: (list: ShoppingListItem[]) => void;
  onKeep: (itemId: string) => void;
  /** Open the store page, for example with Linking.openURL. */
  onOpenStore: (url: string) => void;
  onBack: () => void;
  /** Store logos by store id. Instacart requires its logo on the button. */
  logos?: Record<string, ReactNode>;
}

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;

/** A last look at the list, then the store. Nothing here suggests buying more. */
export function CheckoutScreen({
  list, preferences, keptItemIds, stores, checkout, postalCode, onPostalCodeChange, onChange, onKeep, onOpenStore, onBack, logos,
}: CheckoutScreenProps) {
  const wide = useIsWide();
  const { status, lines } = checkout;
  const store = stores.find((s) => s.id === checkout.storeId) ?? stores[0]!;
  const toBuy = toBuyItems(list);
  const swaps = cravingSwaps(list, preferences).filter((s) => !keptItemIds.includes(s.itemId));

  if (status.step === 'sent') {
    const { url, unmatchedItemIds } = status.handoff;
    const missed = toBuy.filter((i) => unmatchedItemIds.includes(i.id));
    const ordered = toBuy.filter((i) => !unmatchedItemIds.includes(i.id)).map((i) => i.id);
    const practice = store.checkout === 'practice';
    return (
      <Screen maxWidth={640}>
        <Txt variant="title">{practice ? 'Practice order done' : `Your list is ready on ${store.name}`}</Txt>
        <Card>
          <Txt>
            {practice
              ? 'Nothing was ordered or paid for.'
              : 'Choose Pickup if the store offers it, and your groceries come out to the car. Everything you planned is already on the list, so you can skip the offers and go straight to checkout.'}
          </Txt>
          {missed.length > 0 ? <Txt>Not found: {missed.map((i) => i.name).join(', ')}. These stay on your list.</Txt> : null}
          {practice ? null : (
            <StoreButton store={store} logo={logos?.[store.id]} onPress={() => onOpenStore(url)} />
          )}
        </Card>
        <Card>
          <Txt variant="heading">{practice ? 'Update your list' : 'Did you place the order?'}</Txt>
          <Button
            label={practice ? 'Mark items as bought' : 'Yes, mark items as bought'}
            kind="secondary"
            disabled={!ordered.length}
            onPress={() => { onChange(markBought(list, ordered)); onBack(); }}
          />
          <Button label={practice ? 'Back to list' : 'Not yet, back to list'} kind="quiet" onPress={onBack} />
        </Card>
      </Screen>
    );
  }

  const total = lines && totalCents(lines);
  const unmatched = lines ? toBuy.length - lines.length : 0;
  const sending = status.step === 'sending';
  const send = () => void checkout.send();

  return (
    <Screen>
      <View style={{ alignItems: 'flex-start', gap: space.xs }}>
        <Button label="Back to list" kind="quiet" onPress={onBack} style={{ paddingHorizontal: 0 }} />
        <Txt variant="title">Review your list</Txt>
      </View>
      <View style={wide ? { flexDirection: 'row', alignItems: 'flex-start', gap: space.xl } : { gap: space.lg }}>
        <View style={[{ gap: space.lg }, wide && { flex: 1, minWidth: 0 }]}>
          {swaps.length > 0 ? (
            <Card>
              <Txt variant="heading">Before you shop</Txt>
              {swaps.map((swap) => (
                <View key={swap.itemId} style={{ gap: space.sm }}>
                  <Txt bold>{list.find((i) => i.id === swap.itemId)?.name}</Txt>
                  <CravingNote
                    swap={swap}
                    onKeep={onKeep}
                    onRemove={(id) => onChange(removeItem(list, id))}
                    onSwap={(s) => { onChange(applySwap(list, s)); onKeep(s.itemId); }}
                  />
                </View>
              ))}
            </Card>
          ) : null}
          <Card>
            {groupByAisle(toBuy).map((group) => (
              <View key={group.id} style={{ gap: space.sm }}>
                <Txt variant="small" bold muted>{group.label}</Txt>
                {group.items.map((item) => (
                  <ReviewRow key={item.id} item={item} searched={!!lines} line={lines?.find((l) => l.itemId === item.id)} />
                ))}
              </View>
            ))}
            {toBuy.length === 0 ? <Txt muted>There is nothing left to buy on this list.</Txt> : null}
          </Card>
        </View>
        <View style={wide ? { width: 320 } : null}>
          <Card>
            {stores.length > 1 ? (
              <Choice
                label="Store"
                options={stores.map((s) => ({ value: s.id, label: s.name }))}
                value={store.id}
                onChange={checkout.selectStore}
              />
            ) : <Txt variant="heading">{store.name}</Txt>}
            {store.checkout === 'store' ? (
              <Field
                label="Your ZIP or postal code"
                value={postalCode}
                onChangeText={onPostalCodeChange}
                autoComplete="postal-code"
                autoCapitalize="characters"
                maxLength={10}
                hint={nearbyText(checkout.nearby)}
              />
            ) : null}
            {total !== undefined && lines!.length > 0 ? (
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Txt bold>{unmatched ? `Estimate, without ${unmatched} not found` : 'Estimate'}</Txt>
                <Txt bold>{money(total)}</Txt>
              </View>
            ) : null}
            <Txt variant="small" muted>{store.note}</Txt>
            {status.step === 'failed' ? (
              <View accessibilityLiveRegion="polite"><Txt>{status.message}</Txt></View>
            ) : null}
            <StoreButton
              store={store}
              logo={logos?.[store.id]}
              busy={sending}
              disabled={sending || toBuy.length === 0}
              onPress={send}
            />
          </Card>
        </View>
      </View>
    </Screen>
  );
}

function nearbyText(nearby: CheckoutState['nearby']): string {
  if (!nearby) return 'Shows which stores are near you.';
  if (!nearby.length) return 'No stores found near this code.';
  const names = nearby.slice(0, 5).map((s) => s.name).join(', ');
  return nearby.length > 5 ? `Near you: ${names} and ${nearby.length - 5} more.` : `Near you: ${names}.`;
}

function ReviewRow({ item, line, searched }: { item: ShoppingListItem; line?: MatchedLine; searched: boolean }) {
  const price = line?.product.priceCents;
  const detail = line ? `${line.packs} × ${line.product.name}` : searched ? 'Not found at this store' : undefined;
  return (
    <View style={{ flexDirection: 'row', gap: space.md }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt>{item.quantity ? `${item.name}, ${formatMeasure(item.quantity)}` : item.name}</Txt>
        {detail ? <Txt variant="small" muted>{detail}</Txt> : null}
      </View>
      {line && price !== undefined ? <Txt>{money(price * line.packs)}</Txt> : null}
    </View>
  );
}

/** Instacart sets the colours, height, shape and wording of its button. */
function StoreButton({
  store, logo, onPress, busy, disabled,
}: { store: StoreInfo; logo?: ReactNode; onPress: () => void; busy?: boolean; disabled?: boolean }) {
  if (store.id !== 'instacart') {
    return <Button label={busy ? 'One moment' : store.cta} onPress={onPress} disabled={disabled} />;
  }
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={store.cta}
      accessibilityState={{ disabled: !!disabled, busy: !!busy }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        height: 46, paddingHorizontal: 18, borderRadius: radius.pill, backgroundColor: '#003D29', flexDirection: 'row',
        alignItems: 'center', justifyContent: 'center', gap: space.sm, opacity: disabled ? 0.45 : pressed ? 0.75 : 1,
      })}
    >
      {logo}
      <Text style={{ color: '#FAF1E5', fontSize: 16, fontWeight: '600' }}>{store.cta}</Text>
    </Pressable>
  );
}
