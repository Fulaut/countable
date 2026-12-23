import { useState } from 'react';
import { View } from 'react-native';
import type { FridgeItem, MeasureUnit } from '@countable/shared';
import { Button, Card, Choice, Field, Screen, Txt, space, useColors, useIsWide } from '@countable/ui';
import { addFridgeItem, daysLeft, expiryState, isDay, localDay, sortByExpiry } from '../core/fridge';
import { formatMeasure } from '../core/units';
import { makeId } from '../server/output';
import { PhotoAdd, type PhotoSource } from './PhotoAdd';
import { UNITS } from './units';

export interface FridgeScreenProps {
  items: FridgeItem[];
  onChange: (items: FridgeItem[]) => void;
  /** Lets people add food from a photo. Leave it out where no AI can look at photos. */
  photo?: PhotoSource;
  /** Shows a button that takes the person to recipes. */
  onFindRecipes?: () => void;
}

type Place = FridgeItem['location'];
const PLACES = [{ value: 'fridge', label: 'Fridge' }, { value: 'freezer', label: 'Freezer' }, { value: 'pantry', label: 'Pantry' }] as const;
const USE_BY = [
  { value: 'none', label: 'No date' }, { value: '2', label: '2 days' }, { value: '5', label: '5 days' },
  { value: '14', label: '2 weeks' }, { value: 'date', label: 'Pick a date' },
] as const;

interface Form { id: string | null; name: string; amount: string; unit: MeasureUnit; place: Place; useBy: (typeof USE_BY)[number]['value']; date: string }
const EMPTY: Form = { id: null, name: '', amount: '', unit: 'each', place: 'fridge', useBy: 'none', date: '' };

function inDays(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return localDay(d);
}

export function FridgeScreen({ items, onChange, photo, onFindRecipes }: FridgeScreenProps) {
  const c = useColors();
  const wide = useIsWide();
  const today = localDay();
  const [form, setForm] = useState(EMPTY);
  const [tried, setTried] = useState(false);
  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));
  const reset = (next = EMPTY) => {
    setForm(next);
    setTried(false);
  };

  // Many people type one and a half as "1,5".
  const amount = Number(form.amount.replace(',', '.'));
  const nameError = form.name.trim() ? undefined : 'Enter the name of the food.';
  const amountError = !form.amount.trim() || amount > 0 ? undefined : 'Enter a number above 0, or leave it empty.';
  const dateError = form.useBy !== 'date' || isDay(form.date) ? undefined : 'Write the date like 2026-12-31.';

  const save = () => {
    if (nameError || amountError || dateError) {
      setTried(true);
      return;
    }
    const old = items.find((i) => i.id === form.id);
    const name = form.name.trim();
    const expiresOn = form.useBy === 'none' ? undefined : form.useBy === 'date' ? form.date : inDays(Number(form.useBy));
    const item: FridgeItem = {
      id: old?.id ?? makeId(), name, location: form.place, addedAt: old?.addedAt ?? new Date().toISOString(),
      // A renamed item is another food, so its old link no longer holds.
      ...(old?.foodId && old.name === name ? { foodId: old.foodId } : {}),
      ...(form.amount.trim() ? { quantity: { amount, unit: form.unit } } : {}),
      ...(expiresOn ? { expiresOn } : {}),
    };
    onChange(old ? items.map((i) => (i.id === old.id ? item : i)) : addFridgeItem(items, item));
    reset({ ...EMPTY, place: form.place });
  };
  const edit = (i: FridgeItem) => reset({
    id: i.id, name: i.name, amount: i.quantity ? String(i.quantity.amount) : '', unit: i.quantity?.unit ?? 'each', place: i.location,
    useBy: i.expiresOn ? 'date' : 'none', date: i.expiresOn ?? '',
  });
  const remove = (i: FridgeItem) => {
    onChange(items.filter((x) => x.id !== i.id));
    if (form.id === i.id) reset();
  };

  const units = UNITS.some((u) => u.value === form.unit) ? UNITS : [...UNITS, { value: form.unit, label: form.unit }];
  const dateText = (i: FridgeItem) => {
    const n = daysLeft(i, today);
    if (n === null || i.location === 'freezer') return null;
    if (n < 0) return n === -1 ? 'expired yesterday' : `expired ${-n} days ago`;
    return n === 0 ? 'use today' : n === 1 ? 'use by tomorrow' : `use within ${n} days`;
  };

  return (
    <Screen>
      <Txt variant="title">Your fridge</Txt>
      {photo ? <PhotoAdd source={photo} items={items} places={PLACES} onChange={onChange} onFindRecipes={onFindRecipes} /> : null}
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: space.lg, alignItems: wide ? 'flex-start' : 'stretch' }}>
        <Card style={wide ? { width: 340 } : undefined}>
          <Txt variant="heading">{form.id ? 'Edit food' : 'Add food'}</Txt>
          <Field
            label="Food" value={form.name} onChangeText={(name) => set({ name })} placeholder="Chicken breast" maxLength={100}
            error={tried ? nameError : undefined} onSubmitEditing={save}
          />
          <Field
            label="Amount" hint="Leave empty if you are not sure." value={form.amount} onChangeText={(v) => set({ amount: v })}
            keyboardType="decimal-pad" maxLength={8} error={tried ? amountError : undefined}
          />
          <Choice label="Unit" options={units} value={form.unit} onChange={(unit) => set({ unit })} />
          <Txt variant="small" bold>Kept in</Txt>
          <Choice label="Kept in" options={PLACES} value={form.place} onChange={(place) => set({ place })} />
          <Txt variant="small" bold>Use by</Txt>
          <Choice label="Use by" options={USE_BY} value={form.useBy} onChange={(useBy) => set({ useBy })} />
          {form.useBy === 'date' ? (
            <Field
              label="Date" value={form.date} onChangeText={(date) => set({ date })} placeholder="2026-12-31" maxLength={10}
              error={tried ? dateError : undefined}
            />
          ) : null}
          <Button label={form.id ? 'Save changes' : 'Add food'} onPress={save} />
          {form.id ? <Button kind="quiet" label="Cancel" onPress={() => reset()} /> : null}
        </Card>
        <View style={{ flex: wide ? 1 : undefined, gap: space.lg, minWidth: 0 }}>
          {items.length === 0 ? <Txt muted>Nothing here yet. Add the food you have at home, and recipes will use it first.</Txt> : null}
          {PLACES.filter((p) => items.some((i) => i.location === p.value)).map((p) => (
            <Card key={p.value} style={{ gap: 0 }}>
              <Txt variant="heading">{p.label}</Txt>
              {sortByExpiry(items.filter((i) => i.location === p.value), today).map((i) => {
                const state = expiryState(i, today);
                return (
                  <View key={i.id} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', borderTopWidth: 1, borderColor: c.border, paddingVertical: space.sm }}>
                    <View style={{ flexGrow: 1, flexBasis: 130 }}>
                      <Txt bold>{i.name}</Txt>
                      <Txt variant="small" color={state === 'expired' ? c.danger : state === 'soon' ? c.warning : c.textMuted}>
                        {[formatMeasure(i.quantity), dateText(i)].filter(Boolean).join(', ')}
                      </Txt>
                    </View>
                    <Button kind="quiet" label="Edit" onPress={() => edit(i)} accessibilityLabel={`Edit ${i.name}`} />
                    <Button kind="danger" label="Remove" onPress={() => remove(i)} accessibilityLabel={`Remove ${i.name}`} />
                  </View>
                );
              })}
            </Card>
          ))}
          {items.length && onFindRecipes ? <Button label="Find recipes" onPress={onFindRecipes} /> : null}
        </View>
      </View>
    </Screen>
  );
}
