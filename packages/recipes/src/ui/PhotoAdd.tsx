import { useState } from 'react';
import { Image, View } from 'react-native';
import type { FridgeItem, MeasureUnit } from '@countable/shared';
import { Button, Card, Choice, Field, Txt, radius, space, useColors, useIsWide } from '@countable/ui';
import { RecipeError } from '../client';
import { addSeen, findSame } from '../core/seen';
import { formatMeasure } from '../core/units';
import { makeId } from '../server/output';
import type { FoodPhoto, PhotoModel } from '../server/photo';
import { Busy, Notice } from './RecipeView';
import { UNITS } from './units';
import { useTask } from './useTask';

export interface PickedPhoto extends FoodPhoto {
  /** Something an Image can show. */
  uri: string;
}

/** Throw this from take or choose when there is no photo to work with. */
export class PhotoError extends Error {
  constructor(readonly code: 'camera_blocked' | 'unreadable') {
    super(code);
  }
}

export interface PhotoSource {
  /** Opens the camera. Leave it out on devices without one. Gives null when the person cancels. */
  take?: () => Promise<PickedPhoto | null>;
  choose: () => Promise<PickedPhoto | null>;
  recognize: PhotoModel;
}

type Place = FridgeItem['location'];
interface Row { key: string; name: string; amount: string; unit: MeasureUnit; sure: boolean; keep: boolean; open: boolean }

function explain(e: unknown): string {
  if (e instanceof PhotoError) {
    return e.code === 'camera_blocked'
      ? 'Countable is not allowed to use the camera. Allow it in your device settings, or choose a photo instead.'
      : 'That photo could not be opened. Try another one.';
  }
  const code = e instanceof RecipeError ? e.code : 'unavailable';
  if (code === 'offline') return 'You seem to be offline. Connect to the internet and try again.';
  if (code === 'signed_out') return 'Sign in again to use photos.';
  if (code === 'too_many') return 'You have used photos a lot in a short time. Try again later.';
  return 'The photo could not be checked. Try again, or add the food by hand.';
}

const amountOf = (r: Row) => Number(r.amount.replace(',', '.'));
const problem = (r: Row) => ({
  name: r.name.trim() ? undefined : 'Enter the name of the food.',
  amount: !r.amount.trim() || amountOf(r) > 0 ? undefined : 'Enter a number above 0, or leave it empty.',
});

/** Take or choose a photo, check what was found in it, then add that to the fridge. */
export function PhotoAdd({ source, items, places, onChange, onFindRecipes }: {
  source: PhotoSource;
  items: FridgeItem[];
  places: readonly { value: Place; label: string }[];
  onChange: (items: FridgeItem[]) => void;
  onFindRecipes?: () => void;
}) {
  const c = useColors();
  const wide = useIsWide();
  const { busy, error, run, cancel } = useTask(explain);
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [place, setPlace] = useState<Place>('fridge');
  const [added, setAdded] = useState(0);

  const close = () => {
    cancel();
    setPhoto(null);
    setRows(null);
  };
  const look = (next: PickedPhoto) => {
    setPhoto(next);
    setRows(null);
    void run('look', (signal) => source.recognize(next, { signal }), (foods) => setRows(foods.map((f) => ({
      key: makeId(), name: f.name, amount: f.quantity ? String(f.quantity.amount) : '', unit: f.quantity?.unit ?? 'each',
      // Someone has to say yes to a guess.
      sure: f.sure, keep: f.sure, open: false,
    }))));
  };
  const pick = (open: () => Promise<PickedPhoto | null>) => {
    setAdded(0);
    void run('pick', open, (next) => next && look(next));
  };
  const change = (key: string, patch: Partial<Row>) => setRows((all) => all && all.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const kept = rows?.filter((r) => r.keep) ?? [];
  const save = () => {
    const wrong = kept.filter((r) => problem(r).name || problem(r).amount);
    if (wrong.length) {
      wrong.forEach((r) => change(r.key, { open: true }));
      return;
    }
    onChange(addSeen(items, kept.map((r) => ({
      name: r.name.trim(), ...(r.amount.trim() ? { quantity: { amount: amountOf(r), unit: r.unit } } : {}),
    })), place, makeId));
    setAdded(kept.length);
    close();
  };

  const buttons = (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
      {source.take ? <Button label="Take a photo" onPress={() => pick(source.take!)} disabled={busy === 'pick'} /> : null}
      <Button kind={source.take ? 'secondary' : 'primary'} label="Choose a photo" onPress={() => pick(source.choose)} disabled={busy === 'pick'} />
    </View>
  );

  if (!photo) {
    return (
      <Card>
        <Txt variant="heading">Add food from a photo</Txt>
        <Txt muted>Photograph your open fridge or pantry. Claude, an AI, looks at the photo and lists the food, and you check the list before anything is added.</Txt>
        {error ? <Notice>{error}</Notice> : null}
        {added ? <Txt bold>{`Added ${added} ${added === 1 ? 'food' : 'foods'}.`}</Txt> : null}
        {added && onFindRecipes ? <Button label="Find recipes" onPress={onFindRecipes} /> : null}
        {buttons}
      </Card>
    );
  }

  return (
    <Card>
      <Txt variant="heading">{rows?.length ? 'Is this right?' : 'Add food from a photo'}</Txt>
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: space.lg }}>
        <Image
          source={{ uri: photo.uri }} accessibilityLabel="Your photo" resizeMode="cover"
          style={{ width: wide ? 300 : '100%', height: wide ? 300 : 180, borderRadius: radius.sm }}
        />
        <View style={{ flex: wide ? 1 : undefined, gap: space.md, minWidth: 0 }}>
          {busy === 'look' ? <Busy label="Looking for food in your photo" /> : null}
          {error ? <Notice>{error}</Notice> : null}
          {error && !rows && !busy ? <Button label="Try again" onPress={() => look(photo)} /> : null}
          {rows && !rows.length ? <Txt>No food found in this photo. Try one with more light, closer to the shelves.</Txt> : null}
          {rows?.length ? (
            <>
              <Txt muted>Correct anything that is wrong. Leave an amount empty if you are not sure.</Txt>
              <View>
                {rows.map((r) => {
                  const wrong = problem(r);
                  const same = findSame(items, r.name);
                  const label = r.name.trim() || 'New food';
                  const note = [
                    r.amount.trim() && amountOf(r) > 0 ? formatMeasure({ amount: amountOf(r), unit: r.unit }) : 'no amount',
                    r.sure ? null : 'not sure about this one',
                    same ? 'already in your list' : null,
                  ].filter(Boolean).join(', ');
                  return (
                    <View key={r.key} style={{ borderTopWidth: 1, borderColor: c.border, paddingVertical: space.sm, gap: space.sm }}>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>
                        <View style={{ flexGrow: 1, flexBasis: 130 }}>
                          <Txt bold muted={!r.keep}>{label}</Txt>
                          <Txt variant="small" color={r.sure ? c.textMuted : c.warning}>{r.keep ? note : `Left out, ${note}`}</Txt>
                        </View>
                        <Button kind="quiet" label={r.open ? 'Done' : 'Edit'} onPress={() => change(r.key, { open: !r.open })} accessibilityLabel={`${r.open ? 'Done with' : 'Edit'} ${label}`} />
                        <Button
                          kind={r.keep ? 'quiet' : 'secondary'} label={r.keep ? 'Leave out' : 'Include'}
                          onPress={() => change(r.key, { keep: !r.keep })} accessibilityLabel={`${r.keep ? 'Leave out' : 'Include'} ${label}`}
                        />
                      </View>
                      {r.open ? (
                        <>
                          <Field label="Food" value={r.name} onChangeText={(name) => change(r.key, { name, keep: true })} maxLength={100} error={wrong.name} />
                          <Field label="Amount" value={r.amount} onChangeText={(amount) => change(r.key, { amount, keep: true })} keyboardType="decimal-pad" maxLength={8} error={wrong.amount} />
                          <Choice label="Unit" options={UNITS} value={r.unit} onChange={(unit) => change(r.key, { unit })} />
                        </>
                      ) : null}
                    </View>
                  );
                })}
              </View>
              <Button
                kind="quiet" label="Add a missing food"
                onPress={() => setRows([...rows, { key: makeId(), name: '', amount: '', unit: 'each', sure: true, keep: true, open: true }])}
              />
              <Txt variant="small" bold>Kept in</Txt>
              <Choice label="Kept in" options={places} value={place} onChange={setPlace} />
              <Button
                label={kept.length ? `Add ${kept.length} ${kept.length === 1 ? 'food' : 'foods'}` : 'Nothing to add'}
                disabled={!kept.length} onPress={save}
              />
            </>
          ) : null}
          {rows && !rows.length ? buttons : null}
          <Button kind="quiet" label="Cancel" onPress={close} />
        </View>
      </View>
    </Card>
  );
}
