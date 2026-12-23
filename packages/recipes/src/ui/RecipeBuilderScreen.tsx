import { useState } from 'react';
import { View } from 'react-native';
import type { FoodPreferences, FridgeItem, Meal, NutrientProfile, Recipe, RecipeService } from '@countable/shared';
import { Button, Card, Choice, Field, Screen, Txt, space, useIsWide } from '@countable/ui';
import { calorieLimit } from '../core/build';
import { expiryState, localDay } from '../core/fridge';
import { Busy, Notice, PracticeNote, RecipeView, type RecipeRatings } from './RecipeView';
import { useTask } from './useTask';

export interface RecipeBuilderScreenProps extends RecipeRatings {
  service: RecipeService;
  fridge: FridgeItem[];
  preferences: FoodPreferences;
  /** What is left of today's targets. */
  remainingToday?: NutrientProfile;
  /** Say that these are sample recipes. */
  practice?: boolean;
  onAddMissing: (recipe: Recipe) => void;
  onLog: (recipe: Recipe, meal: Meal) => void;
  /** The person cooked it, so its food can leave the fridge. */
  onCooked?: (recipe: Recipe) => void;
}

const MEAL_OPTIONS = [
  { value: 'breakfast', label: 'Breakfast' }, { value: 'lunch', label: 'Lunch' },
  { value: 'dinner', label: 'Dinner' }, { value: 'snacks', label: 'Snack' },
] as const;
const MEALS_LEFT: Record<Meal, number> = { breakfast: 3, lunch: 2, dinner: 1, snacks: 1 };
const BUY = [{ value: '0', label: 'Nothing' }, { value: '3', label: 'Up to 3' }, { value: 'any', label: 'Anything' }] as const;
const TIME = [{ value: '15', label: '15 min' }, { value: '30', label: '30 min' }, { value: 'any', label: 'Any time' }] as const;

const mealNow = (hour = new Date().getHours()): Meal => (hour < 10 ? 'breakfast' : hour < 15 ? 'lunch' : 'dinner');

export function RecipeBuilderScreen({
  service, fridge, preferences, remainingToday, practice, onAddMissing, onLog, onCooked, ratings, onRate,
}: RecipeBuilderScreenProps) {
  const wide = useIsWide();
  const [meal, setMeal] = useState<Meal>(() => mealNow());
  const [servings, setServings] = useState('1');
  const [buy, setBuy] = useState<(typeof BUY)[number]['value']>('3');
  const [time, setTime] = useState<(typeof TIME)[number]['value']>('30');
  const [note, setNote] = useState('');
  const [found, setFound] = useState<{ recipes: Recipe[]; meal: Meal } | null>(null);
  const [done, setDone] = useState<Record<string, true>>({});
  const { busy, error, run } = useTask();

  const count = Number(servings);
  const servingsOk = Number.isInteger(count) && count >= 1 && count <= 12;
  const today = localDay();
  const expired = fridge.filter((i) => expiryState(i, today) === 'expired').length;
  const limit = calorieLimit({ remainingToday, meal, mealsLeft: MEALS_LEFT[meal] });

  const find = () => run('find', (signal) => service.suggest({
    fridge, preferences, servings: count, remainingToday, today, meal, mealsLeft: MEALS_LEFT[meal], count: 3,
    ...(buy === 'any' ? {} : { maxMissingIngredients: Number(buy) }),
    ...(time === 'any' ? {} : { maxMinutes: Number(time) }),
    ...(note.trim() ? { note: note.trim() } : {}),
  }, { signal }), (recipes) => {
    setFound({ recipes, meal });
    setDone({});
  });

  /** A button that works once per recipe, then says so. */
  const once = (r: Recipe, key: string, label: string, after: string, spoken: string, act: () => void, kind: 'primary' | 'secondary') => {
    const id = key + r.id;
    return (
      <Button
        kind={kind} label={done[id] ? after : label} disabled={done[id]} accessibilityLabel={done[id] ? `${after}: ${r.title}` : spoken}
        onPress={() => { act(); setDone((d) => ({ ...d, [id]: true })); }}
      />
    );
  };

  return (
    <Screen>
      <Txt variant="title">Recipes from your fridge</Txt>
      {practice ? <PracticeNote /> : null}
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: space.lg, alignItems: wide ? 'flex-start' : 'stretch' }}>
        <Card style={wide ? { width: 340 } : undefined}>
          <View style={{ gap: space.sm }}>
            <Txt bold>Meal</Txt>
            <Choice label="Meal" options={MEAL_OPTIONS} value={meal} onChange={setMeal} />
            {limit.max !== null ? <Txt variant="small" muted>{`Aims for up to ${limit.max} kcal a serving, based on what is left today.`}</Txt> : null}
          </View>
          <View style={{ gap: space.sm }}>
            <Txt bold>Ingredients to buy</Txt>
            <Choice label="Ingredients to buy" options={BUY} value={buy} onChange={setBuy} />
          </View>
          <View style={{ gap: space.sm }}>
            <Txt bold>Time to cook</Txt>
            <Choice label="Time to cook" options={TIME} value={time} onChange={setTime} />
          </View>
          <Field
            label="Servings" value={servings} onChangeText={setServings} keyboardType="number-pad"
            error={servingsOk ? undefined : 'Enter a number from 1 to 12.'}
          />
          {practice ? null : (
            <Field label="Anything special?" value={note} onChangeText={setNote} maxLength={300} placeholder="Something spicy, no oven" />
          )}
          {expired ? <Txt variant="small" muted>{`${expired} expired ${expired === 1 ? 'item is' : 'items are'} left out.`}</Txt> : null}
          <Button label={found ? 'Find again' : 'Find recipes'} onPress={find} disabled={!!busy || !servingsOk} />
        </Card>
        <View style={{ flex: wide ? 1 : undefined, gap: space.lg, minWidth: 0 }}>
          {busy ? <Busy label="Finding recipes" /> : null}
          {error ? <Notice>{error}</Notice> : null}
          {!found && !busy && !error ? (
            <Txt muted>
              {fridge.length
                ? 'Choose a meal and the app suggests what to cook with the food you have.'
                : 'Your fridge is empty. Add food to it first, or allow anything to be bought.'}
            </Txt>
          ) : null}
          {found && !busy ? found.recipes.map((r) => (
            <Card key={r.id}>
              <RecipeView
                recipe={r} eaten={done[`log${r.id}`]} ratings={ratings} onRate={onRate}
                actions={(
                  <>
                    {once(r, 'log', 'Log one serving', 'Logged', `Log one serving of ${r.title}`, () => onLog(r, found.meal), 'primary')}
                    {r.ingredients.some((i) => !i.inFridge)
                      ? once(r, 'buy', 'Add missing to list', 'On your list', `Add what ${r.title} is missing to the grocery list`, () => onAddMissing(r), 'secondary')
                      : null}
                    {onCooked ? once(r, 'cook', 'I cooked this', 'Fridge updated', `I cooked ${r.title}`, () => onCooked(r), 'secondary') : null}
                  </>
                )}
              />
            </Card>
          )) : null}
        </View>
      </View>
    </Screen>
  );
}
