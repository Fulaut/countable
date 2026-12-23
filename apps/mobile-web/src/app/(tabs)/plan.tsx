import { recipeAsFood, type DayPlan, type FridgeItem, type Meal, type Recipe } from '@countable/shared';
import { consumeIngredients, DayPlanScreen, FridgeScreen, RecipeBuilderScreen } from '@countable/recipes';
import { Choice, space, useColors, useIsWide } from '@countable/ui';
import { useLocalSearchParams, router } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';
import { MEAL_LABEL } from '../../components/PortionForm';
import { useEntries, useToday } from '../../components/useDay';
import { remaining, summarize } from '../../domain/diary';
import { grocery } from '../../services';
import { choosePhoto, takePhoto } from '../../services/photo';
import { useRecipes } from '../../services/recipes';
import { useApp } from '../../state/store';

const VIEWS = [{ value: 'plan', label: 'Day plan' }, { value: 'fridge', label: 'Fridge' }, { value: 'recipes', label: 'Recipes' }] as const;
type ViewName = (typeof VIEWS)[number]['value'];
const MAX_PLANS = 60;

/** Everything about deciding what to eat: today's plan, what is at home, and single recipes. */
export default function PlanScreen() {
  const c = useColors();
  const wide = useIsWide();
  const today = useToday();
  const params = useLocalSearchParams<{ view?: string }>();
  const view: ViewName = VIEWS.find((v) => v.value === params.view)?.value ?? 'plan';
  const show = (next: ViewName) => router.setParams({ view: next });

  const { service: recipes, isPractice, readPhoto } = useRecipes();
  const { goal, preferences, fridge, plans, shopping, recipeRatings, rateRecipe, update, logFood, notify } = useApp();
  const entries = useEntries(today);
  const eaten = useMemo(() => summarize(entries ?? []).totals, [entries]);
  const left = useMemo(() => remaining(goal!, eaten), [goal, eaten]);
  const plan = plans.find((p) => p.day === today) ?? null;

  // Reads the store at the time of the change: the plan screen saves right after its other callbacks.
  const savePlan = (next: DayPlan) => {
    const others = useApp.getState().plans.filter((p) => p.day !== next.day);
    update({ plans: [...others, next].sort((a, b) => a.day.localeCompare(b.day)).slice(-MAX_PLANS) });
  };
  /** After undoing a grocery add, those meals can be added again. */
  function unlist(mealIds: Set<string>) {
    const saved = useApp.getState().plans.find((p) => p.day === today);
    if (saved) savePlan({ ...saved, meals: saved.meals.map((m) => (mealIds.has(m.id) ? { ...m, listedAt: undefined } : m)) });
  }

  function addToList(list: typeof shopping, what: string, onUndo?: () => void) {
    const added = list.length - shopping.length;
    update({ shopping: list });
    notify({
      text: added > 0 ? `Added ${added} ${added === 1 ? 'item' : 'items'} to your grocery list` : `Your grocery list already covers ${what}`,
      undo: () => { update({ shopping }); onUndo?.(); },
    });
  }

  async function log(recipe: Recipe, meal: Meal, servings = 1) {
    const food = recipeAsFood(recipe);
    await logFood({ day: today, meal, food, quantity: servings, serving: food.servings[0] });
    notify({ text: `Added ${recipe.title} to ${MEAL_LABEL[meal].toLowerCase()}` });
  }

  function cooked(recipe: Recipe) {
    const before: FridgeItem[] = fridge;
    const { items, check } = consumeIngredients(fridge, recipe);
    update({ fridge: items });
    notify({
      text: check.length ? `Fridge updated. Check how much is left: ${check.map((i) => i.name).join(', ')}` : 'Fridge updated', undo: () => update({ fridge: before }),
    });
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ paddingHorizontal: wide ? space.xxl : space.lg, paddingTop: wide ? space.xl : space.md }}>
        <View style={{ width: '100%', maxWidth: 1080, alignSelf: 'center' }}>
          <Choice label="Plan section" options={VIEWS} value={view} onChange={show} />
        </View>
      </View>
      {view === 'plan' ? (
        <DayPlanScreen
          service={recipes} practice={isPractice} day={today} goal={goal!} fridge={fridge} preferences={preferences} eaten={eaten}
          plan={plan} onPlanChange={savePlan} ratings={recipeRatings} onRate={rateRecipe}
          onAddMissing={(p) => addToList(grocery.addMissingFromPlan(shopping, p), 'this plan', () => unlist(new Set(p.meals.map((m) => m.id))))}
          onLogMeal={(m) => void log(m.recipe, m.meal, m.servings)}
        />
      ) : view === 'fridge' ? (
        <FridgeScreen
          items={fridge} onChange={(items) => update({ fridge: items })} onFindRecipes={() => show('recipes')}
          photo={readPhoto ? { take: takePhoto, choose: choosePhoto, recognize: readPhoto } : undefined}
        />
      ) : (
        <RecipeBuilderScreen
          service={recipes} practice={isPractice} fridge={fridge} preferences={preferences} remainingToday={left}
          ratings={recipeRatings} onRate={rateRecipe}
          onAddMissing={(r) => addToList(grocery.addMissing(shopping, r), 'this recipe')}
          onLog={(r, meal) => void log(r, meal)}
          onCooked={cooked}
        />
      )}
    </View>
  );
}
