import { MEALS, type DayKey, type Meal } from '@countable/shared';
import { Button, Card, Screen, Txt, useColors, useIsWide } from '@countable/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, View } from 'react-native';
import { Icon } from '../../components/icons';
import { DaySummary } from '../../components/DaySummary';
import { DaySwitcher } from '../../components/DaySwitcher';
import { EntryRow } from '../../components/FoodRow';
import { MEAL_LABEL } from '../../components/PortionForm';
import { useEntries, useToday } from '../../components/useDay';
import { addDays, isDayKey } from '../../domain/days';
import { summarize } from '../../domain/diary';
import { workoutFacts } from '../../domain/workouts';
import { useApp } from '../../state/store';

export default function DiaryScreen() {
  const c = useColors();
  const wide = useIsWide();
  const today = useToday();
  const params = useLocalSearchParams<{ day?: string }>();
  const day = isDayKey(params.day) ? params.day : today;
  const yesterday = addDays(day, -1);
  const goal = useApp((s) => s.goal)!;
  const copyMeal = useApp((s) => s.copyMeal);
  const entries = useEntries(day);
  const before = useEntries(yesterday);
  const workouts = useApp((s) => s.workouts).filter((w) => w.day === day);
  const units = useApp((s) => s.profile)!.units;
  const sum = summarize(entries ?? []);

  const goTo = (next: DayKey) => router.setParams({ day: next === today ? undefined : next });

  const meals = MEALS.map((meal: Meal) => {
    const rows = (entries ?? []).filter((e) => e.meal === meal);
    const canCopy = entries && rows.length === 0 && before?.some((e) => e.meal === meal);
    return (
      <Card key={meal}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Txt variant="heading">{MEAL_LABEL[meal]}</Txt>
          {rows.length ? <Txt bold>{Math.round(sum.byMeal[meal].totals.energy ?? 0).toLocaleString()} cal</Txt> : null}
        </View>
        {rows.length ? (
          <View>
            {rows.map((e, i) => (
              <EntryRow key={e.id} entry={e} first={i === 0} onPress={() => router.push({ pathname: '/entry', params: { day, id: e.id } })} />
            ))}
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Button label="Add food" accessibilityLabel={`Add food to ${meal}`} kind="secondary" onPress={() => router.push({ pathname: '/add', params: { day, meal } })} />
          {canCopy ? <Button label="Same as the day before" kind="quiet" onPress={() => void copyMeal(yesterday, day, meal)} /> : null}
        </View>
      </Card>
    );
  });

  return (
    <Screen>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <DaySwitcher day={day} today={today} onChange={goTo} />
        {!wide ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={() => router.navigate('/settings')}
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -8 }}>
            <Icon name="settings" color={c.text} />
          </Pressable>
        ) : null}
      </View>
      <View style={{ flexDirection: wide ? 'row-reverse' : 'column', gap: 16, alignItems: wide ? 'flex-start' : 'stretch' }}>
        <View style={wide ? { width: 380 } : undefined}><DaySummary sum={sum} goal={goal} /></View>
        <View style={{ gap: 16, flex: wide ? 1 : undefined, minWidth: 0 }}>
          {meals}
          <Card>
            <Txt variant="heading">Workout</Txt>
            {workouts.map((w) => (
              <View key={w.id}>
                <Txt>{w.name}</Txt>
                <Txt variant="small" muted>{workoutFacts(w, units)}</Txt>
              </View>
            ))}
            <Button label={workouts.length ? 'Open workouts' : 'Log a workout'} kind="secondary" style={{ alignSelf: 'flex-start' }}
              onPress={() => router.navigate({ pathname: '/workouts', params: { day: day === today ? undefined : day } })} />
          </Card>
        </View>
      </View>
    </Screen>
  );
}
