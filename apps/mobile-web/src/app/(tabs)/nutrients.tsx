import { NUTRIENT_IDS, NUTRIENTS, type NutrientGroup } from '@countable/shared';
import { Card, Screen, Txt, useColors, useIsWide } from '@countable/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { DaySwitcher } from '../../components/DaySwitcher';
import { Meter } from '../../components/Meter';
import { useEntries, useToday } from '../../components/useDay';
import { isDayKey } from '../../domain/days';
import { summarize } from '../../domain/diary';
import { targetStatus } from '../../domain/goals';
import { formatAmount } from '../../domain/units';
import { useApp } from '../../state/store';

const SECTIONS: { title: string; groups: NutrientGroup[] }[] = [
  { title: 'Calories and macros', groups: ['energy', 'macro', 'carb'] },
  { title: 'Fats', groups: ['lipid'] },
  { title: 'Vitamins', groups: ['vitamin'] },
  { title: 'Minerals', groups: ['mineral'] },
];

export default function NutrientsScreen() {
  const c = useColors();
  const wide = useIsWide();
  const today = useToday();
  const params = useLocalSearchParams<{ day?: string }>();
  const day = isDayKey(params.day) ? params.day : today;
  const goal = useApp((s) => s.goal)!;
  const entries = useEntries(day) ?? [];
  const { totals, missing } = summarize(entries);

  const card = (section: (typeof SECTIONS)[number]) => (
    <Card key={section.title}>
      <Txt variant="heading">{section.title}</Txt>
      {NUTRIENT_IDS.filter((id) => section.groups.includes(NUTRIENTS[id].group)).map((id) => {
        const { label, unit } = NUTRIENTS[id];
        const target = goal.targets[id];
        const value = totals[id];
        const gaps = missing[id] ?? 0;
        const status = value === undefined ? 'none' : targetStatus(value, target);
        const reference = target?.min ?? target?.max;
        const limitOnly = id !== 'energy' && target?.min === undefined && target?.max !== undefined;
        return (
          <View key={id} style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
              <Txt>{label}</Txt>
              <Txt muted style={{ textAlign: 'right', flexShrink: 1 }}>
                <Txt bold>{value === undefined ? (entries.length ? 'No data' : '0') : formatAmount(value)}</Txt>
                {reference !== undefined ? ` ${limitOnly ? '/ limit' : 'of'} ${formatAmount(reference)}` : ''} {unit}
              </Txt>
            </View>
            {reference !== undefined ? <Meter value={value ?? 0} target={reference} color={status === 'over' ? c.warning : c.accent} height={6} label={label} /> : null}
            {status === 'over' && target?.max !== undefined ? (
              <Txt variant="small" color={c.warning}>{formatAmount(value! - target.max)} {unit} over {target.min === target.max ? 'target' : 'the daily limit'}</Txt>
            ) : null}
            {value !== undefined && gaps > 0 ? (
              <Txt variant="small" muted>Not listed for {gaps} of {entries.length} foods, so the real amount may be higher</Txt>
            ) : null}
          </View>
        );
      })}
    </Card>
  );

  return (
    <Screen>
      <DaySwitcher day={day} today={today} onChange={(d) => router.setParams({ day: d === today ? undefined : d })} />
      {wide ? (
        <View style={{ flexDirection: 'row', gap: 16, alignItems: 'flex-start' }}>
          <View style={{ flex: 1, gap: 16 }}>{[SECTIONS[0]!, SECTIONS[3]!].map(card)}</View>
          <View style={{ flex: 1, gap: 16 }}>{[SECTIONS[1]!, SECTIONS[2]!].map(card)}</View>
        </View>
      ) : SECTIONS.map(card)}
      <Txt variant="small" muted>
        Vitamin and mineral targets are US and Canadian reference intakes for your age and sex. They do not cover pregnancy, breastfeeding or medical conditions.
      </Txt>
    </Screen>
  );
}
