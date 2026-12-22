import { MEALS, nutrientsFor, type DiaryEntry, type Food, type Meal, type Serving } from '@countable/shared';
import { Button, Card, Choice, Field, Txt } from '@countable/ui';
import { useState } from 'react';
import { View } from 'react-native';
import { formatAmount, parseNumber } from '../domain/units';

export const MEAL_LABEL: Record<Meal, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snacks: 'Snacks' };
export const MEAL_OPTIONS = MEALS.map((value) => ({ value, label: MEAL_LABEL[value] }));

export interface Portion { quantity: number; serving?: Serving; meal: Meal }

/** How much of a food, and for which meal. Mount with a `key` per food. */
export function PortionForm({ food, initial, meal: startMeal, submitLabel, onSubmit, onRemove }: {
  food: Food;
  initial?: Pick<DiaryEntry, 'quantity' | 'serving'>;
  meal: Meal;
  submitLabel: string;
  onSubmit: (portion: Portion) => void;
  onRemove?: () => void;
}) {
  const [servingId, setServingId] = useState(initial ? (initial.serving?.id ?? 'plain') : (food.servings[0]?.id ?? 'plain'));
  const [text, setText] = useState(initial ? String(initial.quantity) : food.servings.length ? '1' : '100');
  const [meal, setMeal] = useState(startMeal);

  const serving = food.servings.find((s) => s.id === servingId);
  const quantity = parseNumber(text);
  const valid = quantity !== undefined && quantity > 0 && quantity <= 100_000;
  const n = nutrientsFor(food, valid ? quantity : 0, serving);
  const show = (v: number | undefined, unit: string) => (v === undefined ? 'No data' : `${formatAmount(v)}${unit}`);

  function pickServing(id: string) {
    // Keep the same weight when switching between a serving and plain grams.
    const next = food.servings.find((s) => s.id === id);
    if (valid) {
      const amount = quantity * (serving?.amount ?? 1);
      if (!next) setText(String(Math.round(amount * 10) / 10));
      else if (!serving) setText(String(Math.round((amount / next.amount) * 100) / 100));
    }
    setServingId(id);
  }

  return (
    <Card>
      <View>
        <Txt variant="heading">{food.name}</Txt>
        {food.brand ? <Txt variant="small" muted>{food.brand}</Txt> : null}
      </View>
      <Field
        label="Amount"
        value={text}
        onChangeText={setText}
        keyboardType="decimal-pad"
        selectTextOnFocus
        suffix={serving ? `× ${serving.label}` : food.basis}
        error={valid || text === '' ? undefined : 'Enter a number above 0.'}
        onSubmitEditing={() => valid && onSubmit({ quantity, serving, meal })}
      />
      {food.servings.length ? (
        <Choice
          label="Serving"
          value={servingId}
          onChange={pickServing}
          options={[
            ...food.servings.map((s) => ({ value: s.id, label: `${s.label} (${formatAmount(s.amount)} ${food.basis})` })),
            { value: 'plain', label: food.basis === 'g' ? 'Grams' : 'Milliliters' },
          ]}
        />
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 24, rowGap: 8 }}>
        {([['Calories', show(n.energy, '')], ['Protein', show(n.protein, ' g')], ['Carbs', show(n.carbs, ' g')], ['Fat', show(n.fat, ' g')]] as const).map(([k, v]) => (
          <View key={k}>
            <Txt variant="small" muted>{k}</Txt>
            <Txt bold>{v}</Txt>
          </View>
        ))}
      </View>
      <Choice label="Meal" value={meal} onChange={setMeal} options={MEAL_OPTIONS} />
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Button label={submitLabel} disabled={!valid} onPress={() => valid && onSubmit({ quantity, serving, meal })} style={{ flexGrow: 1 }} />
        {onRemove ? <Button label="Remove" kind="danger" onPress={onRemove} /> : null}
      </View>
    </Card>
  );
}
