import { useState } from 'react';
import { View } from 'react-native';
import {
  planNutrients, type DayKey, type DayPlan, type FoodPreferences, type FridgeItem, type Goal, type Meal, type NutrientProfile,
  type PlannedMeal, type RecipeService,
} from '@countable/shared';
import { Button, Card, Rule, Screen, Txt, radius, space, useColors, useIsWide } from '@countable/ui';
import { Busy, Notice, PracticeNote, RecipeView } from './RecipeView';
import { useTask } from './useTask';

export interface DayPlanScreenProps {
  service: RecipeService;
  day: DayKey;
  goal: Goal;
  fridge: FridgeItem[];
  preferences: FoodPreferences;
  /** Already eaten that day; the plan fills the rest. */
  eaten?: NutrientProfile;
  plan: DayPlan | null;
  onPlanChange: (plan: DayPlan) => void;
  /** Say that these are sample recipes. */
  practice?: boolean;
  onAddMissing: (plan: DayPlan) => void;
  onLogMeal: (meal: PlannedMeal) => void;
}

const NAMES: Record<Meal, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snacks: 'Snack' };
const en = (n: number) => Math.round(n).toLocaleString('en-US');

function Progress({ label, value, aim, unit, color }: { label: string; value?: number; aim?: number; unit: string; color: string }) {
  const c = useColors();
  if (!aim) return null;
  return (
    <View style={{ gap: space.xs }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Txt bold>{label}</Txt>
        <Txt>{`${value === undefined ? '?' : en(value)} of ${en(aim)} ${unit}`}</Txt>
      </View>
      <View style={{ height: 8, borderRadius: radius.pill, backgroundColor: c.sunken, overflow: 'hidden' }}>
        <View style={{ height: 8, width: `${Math.min(100, ((value ?? 0) / aim) * 100)}%`, backgroundColor: color }} />
      </View>
    </View>
  );
}

export function DayPlanScreen({
  service, day, goal, fridge, preferences, eaten, plan, onPlanChange, practice, onAddMissing, onLogMeal,
}: DayPlanScreenProps) {
  const c = useColors();
  const wide = useIsWide();
  const { busy, error, run } = useTask();
  const [logged, setLogged] = useState<Record<string, true>>({});
  /** The plan already on the list. A swap makes a new plan, with other things to buy. */
  const [added, setAdded] = useState<string | null>(null);
  const current = plan?.day === day ? plan : null;

  const base = { day, goal, fridge, preferences, eaten };
  const make = () => run('all', (signal) => service.planDay({
    ...base, ...(current ? { avoidTitles: current.meals.map((m) => m.recipe.title) } : {}),
  }, { signal }), onPlanChange);
  const swap = (from: DayPlan, meal: PlannedMeal) => run(meal.id, (signal) => service.planDay({
    ...base,
    slots: from.meals.map((m) => m.meal),
    keep: from.meals.filter((m) => m.id !== meal.id),
    avoidTitles: [meal.recipe.title],
  }, { signal }), onPlanChange);

  if (!current) {
    const energy = goal.targets.energy?.max ?? goal.targets.energy?.min;
    const protein = goal.targets.protein?.min ?? goal.targets.protein?.max;
    const goals = [energy ? `${en(energy)} kcal` : null, protein ? `${en(protein)} g of protein` : null].filter(Boolean).join(' and ');
    return (
      <Screen>
        <Txt variant="title">Day plan</Txt>
        {practice ? <PracticeNote /> : null}
        {error ? <Notice>{error}</Notice> : null}
        <Card>
          <Txt>{`Get three meals and two snacks${goals ? ` for your goal of ${goals}` : ''}. Food you already have is used first.`}</Txt>
          {busy ? <Busy label="Planning your day" /> : <Button label="Plan my day" onPress={make} />}
        </Card>
      </Screen>
    );
  }

  const { totals } = planNutrients(current);
  const aim = current.aimedFor;
  const missing = current.meals.reduce((n, m) => n + m.recipe.ingredients.filter((i) => !i.inFridge).length, 0);
  return (
    <Screen>
      <Txt variant="title">Day plan</Txt>
      {practice ? <PracticeNote /> : null}
      {error ? <Notice>{error}</Notice> : null}
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: space.lg, alignItems: wide ? 'flex-start' : 'stretch' }}>
        <Card kind="label" style={wide ? { width: 340 } : undefined}>
          <Txt variant="heading">Plan total</Txt>
          <Rule weight="medium" />
          <Progress label="Calories" value={totals.energy} aim={aim.energy} unit="kcal" color={c.accent} />
          <Progress label="Protein" value={totals.protein} aim={aim.protein} unit="g" color={c.protein} />
          <Progress label="Carbs" value={totals.carbs} aim={aim.carbs} unit="g" color={c.carbs} />
          <Progress label="Fat" value={totals.fat} aim={aim.fat} unit="g" color={c.fat} />
          {current.warnings?.map((w) => <Notice key={w}>{w}</Notice>)}
          <Rule />
          {missing ? (
            <Button
              label={added === current.id ? 'On your grocery list' : 'Add missing food to list'} disabled={!!busy || added === current.id}
              onPress={() => { onAddMissing(current); setAdded(current.id); }}
            />
          ) : <Txt>You have everything for this plan.</Txt>}
          {busy === 'all' ? <Busy label="Planning your day" /> : <Button kind="secondary" label="Make a new plan" onPress={make} disabled={!!busy} />}
        </Card>
        <View style={{ flex: wide ? 1 : undefined, gap: space.lg, minWidth: 0 }}>
          {current.meals.map((m) => (
            <Card key={m.id} style={busy === 'all' || busy === m.id ? { opacity: 0.5 } : undefined}>
              <View>
                <Txt variant="small" bold color={c.accent}>{NAMES[m.meal]}</Txt>
                <RecipeView
                  recipe={m.recipe} servings={m.servings}
                  actions={(
                    <>
                      <Button
                        label={logged[m.id] ? 'Logged' : 'Log this'} disabled={!!busy || logged[m.id]} accessibilityLabel={`Log ${m.recipe.title}`}
                        onPress={() => { onLogMeal(m); setLogged((l) => ({ ...l, [m.id]: true })); }}
                      />
                      <Button
                        kind="secondary" label={busy === m.id ? 'Swapping' : 'Swap'} disabled={!!busy} onPress={() => swap(current, m)}
                        accessibilityLabel={`Swap ${m.recipe.title} for another recipe`}
                      />
                    </>
                  )}
                />
              </View>
            </Card>
          ))}
        </View>
      </View>
    </Screen>
  );
}
