import { useState, type ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { scaleNutrients, type NutrientProfile, type Recipe } from '@countable/shared';
import { Button, Rating, Txt, radius, space, useColors } from '@countable/ui';
import { formatMeasure } from '../core/units';

const whole = (n: number | undefined) => (n === undefined ? '?' : Math.round(n).toLocaleString('en-US'));

export function Macros({ nutrients }: { nutrients: NutrientProfile }) {
  const c = useColors();
  const cells = [
    ['Calories', whole(nutrients.energy), c.text], ['Protein', `${whole(nutrients.protein)} g`, c.protein],
    ['Carbs', `${whole(nutrients.carbs)} g`, c.carbs], ['Fat', `${whole(nutrients.fat)} g`, c.fat],
  ] as const;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xl, rowGap: space.sm }}>
      {cells.map(([label, value, color]) => (
        <View key={label}>
          <Txt variant="small" muted>{label}</Txt>
          <Txt bold color={color}>{value}</Txt>
        </View>
      ))}
    </View>
  );
}

export function Notice({ children }: { children: string }) {
  const c = useColors();
  return (
    <View accessibilityRole="alert" style={{ backgroundColor: c.warningSoft, borderRadius: radius.sm, padding: space.md }}>
      <Txt variant="small" color={c.warning}>{children}</Txt>
    </View>
  );
}

export const PracticeNote = () => (
  <Txt variant="small" muted>These are built-in sample recipes. Nutrition is worked out from real food data.</Txt>
);

export function Busy({ label }: { label: string }) {
  const c = useColors();
  return (
    <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
      <ActivityIndicator color={c.accent} />
      <Txt muted>{label}</Txt>
    </View>
  );
}

/** The person's 1 to 10 ratings, by recipe title, because the same dish gets a new id each time it is suggested. */
export interface RecipeRatings {
  ratings?: Record<string, number>;
  onRate?: (title: string, rating: number | undefined) => void;
}

/** One recipe. Ingredients and steps stay folded away until asked for. */
export function RecipeView({ recipe, servings = 1, actions, eaten, ratings, onRate }: RecipeRatings & {
  recipe: Recipe; servings?: number; actions?: ReactNode;
  /** Already logged, so it is time to ask for a rating. */
  eaten?: boolean;
}) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const rating = ratings?.[recipe.title];
  const toBuy = recipe.ingredients.filter((i) => !i.inFridge).length;
  const facts = [
    `${recipe.prepMinutes + recipe.cookMinutes} min`,
    recipe.servings > 1 ? `${recipe.servings} servings` : null,
    toBuy ? `${toBuy} to buy` : 'you have everything',
    rating ? `you rated it ${rating} of 10` : null,
  ];
  return (
    <View style={{ gap: space.md }}>
      <View style={{ gap: space.xs }}>
        <Txt variant="heading">{recipe.title}</Txt>
        <Txt variant="small" muted>{facts.filter(Boolean).join(', ')}</Txt>
      </View>
      <Macros nutrients={scaleNutrients(recipe.nutrientsPerServing, servings)} />
      {recipe.servings > 1 ? <Txt variant="small" muted>Per serving</Txt> : null}
      {recipe.nutritionBasis === 'estimated' ? <Txt variant="small" muted>Some amounts are estimates.</Txt> : null}
      {recipe.warnings?.map((w) => <Notice key={w}>{w}</Notice>)}
      {open ? (
        <View style={{ gap: space.lg }}>
          <View>
            <Txt bold>Ingredients</Txt>
            {recipe.ingredients.map((i, n) => (
              <View
                key={n}
                style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md, paddingVertical: space.sm, borderBottomWidth: 1, borderColor: c.border }}
              >
                <Txt style={{ flex: 1 }}>{`${formatMeasure(i.quantity)} ${i.name}${i.optional ? ' (optional)' : ''}`}</Txt>
                <Txt variant="small" bold={!i.inFridge} color={i.inFridge ? c.textMuted : c.warning}>{i.inFridge ? 'Have' : 'Buy'}</Txt>
              </View>
            ))}
          </View>
          <View style={{ gap: space.sm }}>
            <Txt bold>Steps</Txt>
            {recipe.steps.map((s, n) => <Txt key={n}>{`${n + 1}. ${s}`}</Txt>)}
          </View>
        </View>
      ) : null}
      {onRate && (open || eaten) ? <Rating label="Your rating" value={rating} onChange={(n) => onRate(recipe.title, n)} /> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {actions}
        <Button
          kind="quiet" label={open ? 'Hide recipe' : 'Show recipe'} onPress={() => setOpen(!open)}
          accessibilityLabel={`${open ? 'Hide' : 'Show'} recipe for ${recipe.title}`}
        />
      </View>
    </View>
  );
}

const MESSAGES: Record<string, string> = {
  no_match: 'No recipe fits everything you asked for. Allow more ingredients to buy or more time, and try again.',
  signed_out: 'You are signed out. Sign in and try again.',
  too_many: 'You have asked for a lot of recipes in a short time. Try again in a little while.',
  offline: 'The app could not connect. Check your internet connection and try again.',
};
export const messageFor = (e: unknown) =>
  MESSAGES[(e as { code?: string } | null)?.code ?? ''] ?? 'The recipes could not be made. Try again in a moment.';
