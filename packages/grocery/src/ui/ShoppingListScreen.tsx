import type { CravingSwap, FoodPreferences, ShoppingListItem } from '@countable/shared';
import { Button, Card, Field, Screen, Txt, space, useColors, useIsWide } from '@countable/ui';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { applySwap, cravingSwaps } from '../cravings';
import { addItem, groupByAisle, parseEntry, removeItem, toBuyItems, updateItem } from '../list';
import { formatMeasure, stepMeasure } from '../measure';
import { CravingNote, type CravingActions } from './CravingNote';

export interface ShoppingListScreenProps {
  list: ShoppingListItem[];
  preferences: FoodPreferences;
  /** Items the person chose to keep, so they are asked only once. Store these with the list. */
  keptItemIds: readonly string[];
  onChange: (list: ShoppingListItem[]) => void;
  onKeep: (itemId: string) => void;
  onCheckout: () => void;
  onFindRecipes?: () => void;
}

export function ShoppingListScreen({
  list, preferences, keptItemIds, onChange, onKeep, onCheckout, onFindRecipes,
}: ShoppingListScreenProps) {
  const wide = useIsWide();
  const toBuy = toBuyItems(list);
  const bought = list.filter((item) => item.checked);
  const swaps = useMemo(
    () => new Map(cravingSwaps(list, preferences)
      .filter((s) => !keptItemIds.includes(s.itemId))
      .map((s) => [s.itemId, s])),
    [list, preferences, keptItemIds],
  );
  const actions: CravingActions = {
    onKeep,
    onRemove: (id) => onChange(removeItem(list, id)),
    onSwap: (swap) => {
      onChange(applySwap(list, swap));
      onKeep(swap.itemId);
    },
  };
  const row = (item: ShoppingListItem) => (
    <ItemRow
      key={item.id}
      item={item}
      swap={swaps.get(item.id)}
      actions={actions}
      onChange={(change) => onChange(updateItem(list, item.id, change))}
    />
  );

  const side = (
    <View style={wide ? { width: 320, gap: space.lg } : { gap: space.lg }}>
      <Card>
        <AddItem onAdd={(text) => onChange(addItem(list, parseEntry(text)))} />
      </Card>
      {wide && toBuy.length > 0 ? <Button label="Review and shop" onPress={onCheckout} /> : null}
    </View>
  );

  return (
    <Screen>
      <View>
        <Txt variant="title">Shopping list</Txt>
        <Txt muted>{summary(toBuy.length, bought.length)}</Txt>
      </View>
      <View style={wide ? { flexDirection: 'row-reverse', alignItems: 'flex-start', gap: space.xl } : { gap: space.lg }}>
        {side}
        <View style={[{ gap: space.lg }, wide && { flex: 1, minWidth: 0 }]}>
          {toBuy.length === 0 ? (
            <Card>
              <Txt variant="heading">{bought.length ? 'You have everything' : 'Nothing to buy yet'}</Txt>
              <Txt muted>
                {bought.length
                  ? 'Add something when you run low.'
                  : 'Add what you need, or pick a recipe and its missing ingredients land here.'}
              </Txt>
              {onFindRecipes ? <Button label="Find a recipe" kind="secondary" onPress={onFindRecipes} /> : null}
            </Card>
          ) : groupByAisle(toBuy).map((group) => (
            <Card key={group.id}>
              <Txt variant="heading">{group.label}</Txt>
              {group.items.map(row)}
            </Card>
          ))}
          {!wide && toBuy.length > 0 ? <Button label="Review and shop" onPress={onCheckout} /> : null}
          {bought.length > 0 ? (
            <Card>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Txt variant="heading">Bought</Txt>
                <Button label="Clear bought items" kind="quiet" onPress={() => onChange(toBuy)} />
              </View>
              {bought.map(row)}
            </Card>
          ) : null}
        </View>
      </View>
    </Screen>
  );
}

function summary(toBuy: number, bought: number): string {
  if (!toBuy && !bought) return 'Shop from a list and skip the rest of the store.';
  return bought ? `${toBuy} to buy, ${bought} bought` : `${toBuy} to buy`;
}

function AddItem({ onAdd }: { onAdd: (text: string) => void }) {
  const [text, setText] = useState('');
  const add = () => {
    if (!text.trim()) return;
    onAdd(text);
    setText('');
  };
  return (
    <>
      <Field
        label="Add an item"
        placeholder="2 lb chicken thighs"
        value={text}
        onChangeText={setText}
        onSubmitEditing={add}
        submitBehavior="submit"
        returnKeyType="done"
        maxLength={120}
      />
      <Button label="Add to list" kind="secondary" disabled={!text.trim()} onPress={add} />
    </>
  );
}

function ItemRow({
  item, swap, actions, onChange,
}: {
  item: ShoppingListItem;
  swap?: CravingSwap;
  actions: CravingActions;
  onChange: (change: Partial<ShoppingListItem>) => void;
}) {
  const c = useColors();
  return (
    <View style={{ gap: space.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={item.name}
          accessibilityState={{ checked: item.checked }}
          aria-checked={item.checked}
          onPress={() => onChange({ checked: !item.checked })}
          style={{ flex: 1, minWidth: 0, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.md }}
        >
          <View
            style={{
              width: 24, height: 24, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center',
              borderColor: item.checked ? c.accent : c.textMuted, backgroundColor: item.checked ? c.accent : 'transparent',
            }}
          >
            {item.checked ? <Txt variant="small" bold color={c.onAccent}>✓</Txt> : null}
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt muted={item.checked} style={item.checked && { textDecorationLine: 'line-through' }}>{item.name}</Txt>
            {item.origin === 'recipe' && !item.checked ? <Txt variant="small" muted>For a recipe</Txt> : null}
          </View>
        </Pressable>
        {item.checked ? null : (
          <>
            <IconButton symbol="−" label={`Less ${item.name}`} onPress={() => onChange({ quantity: stepMeasure(item.quantity, -1) })} />
            <Txt style={{ minWidth: 56, textAlign: 'center' }}>{item.quantity ? formatMeasure(item.quantity) : '1'}</Txt>
            <IconButton symbol="+" label={`More ${item.name}`} onPress={() => onChange({ quantity: stepMeasure(item.quantity, 1) })} />
          </>
        )}
        <IconButton symbol="×" label={`Remove ${item.name}`} onPress={() => actions.onRemove(item.id)} />
      </View>
      {swap ? <CravingNote swap={swap} {...actions} /> : null}
    </View>
  );
}

function IconButton({ symbol, label, onPress }: { symbol: string; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 40, height: 44, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.5 : 1,
      })}
    >
      <Txt muted style={{ fontSize: 20 }}>{symbol}</Txt>
    </Pressable>
  );
}
