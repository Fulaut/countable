import type { Goal, NutrientSum } from '@countable/shared';
import { Card, font, Rule, Txt, useColors } from '@countable/ui';
import { View } from 'react-native';
import { targetValue } from '../domain/goals';
import { formatAmount } from '../domain/units';
import { Meter } from './Meter';

/** The day as a nutrition label: calories left on top, macros as ruled rows. */
export function DaySummary({ sum, goal }: { sum: NutrientSum; goal: Goal }) {
  const c = useColors();
  const eaten = sum.totals.energy ?? 0;
  const target = targetValue(goal, 'energy') ?? 0;
  const left = Math.round(target - eaten);
  const macros = [
    { id: 'protein', label: 'Protein', color: c.protein },
    { id: 'carbs', label: 'Carbs', color: c.carbs },
    { id: 'fat', label: 'Fat', color: c.fat },
  ] as const;
  return (
    <Card kind="label" style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 8 }}>
        <Txt variant="heading" style={{ paddingBottom: 6 }}>{left >= 0 ? 'Calories left' : 'Calories over'}</Txt>
        <Txt style={{ fontSize: 52, lineHeight: 56, fontFamily: font.black, letterSpacing: -1.5, fontVariant: [] }}>
          {Math.abs(left).toLocaleString()}
        </Txt>
      </View>
      <Rule weight="heavy" />
      <Meter value={eaten} target={target} color={c.accent} height={12} label="Calories eaten" />
      <Txt variant="small" muted>{Math.round(eaten).toLocaleString()} eaten of {target.toLocaleString()}</Txt>
      <Rule weight="medium" />
      {macros.map((m, i) => {
        const value = sum.totals[m.id] ?? 0;
        const aim = targetValue(goal, m.id);
        return (
          <View key={m.id} style={{ gap: 6 }}>
            {i > 0 ? <Rule /> : null}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Txt bold>{m.label}</Txt>
              <Txt><Txt bold>{formatAmount(value)}</Txt>{aim !== undefined ? ` of ${formatAmount(aim)}` : ''} g</Txt>
            </View>
            <Meter value={value} target={aim} color={m.color} label={m.label} />
          </View>
        );
      })}
      {sum.missing.energy ? (
        <Txt variant="small" muted>
          {sum.missing.energy === 1 ? '1 food has' : `${sum.missing.energy} foods have`} no calorie information, so the real total is higher.
        </Txt>
      ) : null}
    </Card>
  );
}
