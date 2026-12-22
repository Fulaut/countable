import { Button, Card, Choice, Field, Screen, Txt, useIsWide } from '@countable/ui';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { DayChart } from '../../components/Chart';
import { useToday } from '../../components/useDay';
import { daysEnding } from '../../domain/days';
import { averageEnergy, summarize } from '../../domain/diary';
import { targetValue } from '../../domain/goals';
import { fromKg, parseNumber, round, toKg, weightUnit } from '../../domain/units';
import { useApp } from '../../state/store';

const RANGES = [{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '90', label: '90 days' }] as const;

export default function ProgressScreen() {
  const wide = useIsWide();
  const today = useToday();
  const [range, setRange] = useState<'7' | '30' | '90'>('30');
  const [text, setText] = useState('');
  const { profile, goal, weights, diary, loadDays, logWeight, notify } = useApp();
  const days = daysEnding(today, Number(range));
  useEffect(() => { void loadDays(daysEnding(today, Number(range))); }, [today, range, loadDays]);

  const units = profile!.units;
  const unit = weightUnit(units);
  const kg = (() => { const n = parseNumber(text); return n === undefined ? undefined : toKg(n, units); })();
  const valid = kg !== undefined && kg >= 20 && kg <= 400;

  const byDay = new Map(weights.map((w) => [w.day, w.kg]));
  const weightPoints = days.map((day) => ({ day, value: byDay.has(day) ? fromKg(byDay.get(day)!, units) : undefined }));
  const inRange = weightPoints.filter((p) => p.value !== undefined);
  const change = inRange.length > 1 ? round(inRange[inRange.length - 1]!.value! - inRange[0]!.value!, 1) : undefined;

  const energyPoints = days.map((day) => ({ day, value: diary[day]?.length ? (summarize(diary[day]!).totals.energy ?? 0) : undefined }));
  const { average, loggedDays } = averageEnergy(days, diary);
  const target = targetValue(goal!, 'energy');

  function save() {
    if (!valid) return;
    logWeight({ day: today, kg });
    setText('');
    notify({ text: `Weight saved: ${round(fromKg(kg, units), 1)} ${unit}` });
  }

  return (
    <Screen>
      <Txt variant="title">Progress</Txt>
      <Choice label="Time range" options={RANGES} value={range} onChange={setRange} />
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 16, alignItems: wide ? 'flex-start' : 'stretch' }}>
        <Card style={wide ? { flex: 1, minWidth: 0 } : undefined}>
          <Txt variant="heading">Weight</Txt>
          {inRange.length ? (
            <>
              <Txt muted>
                {change === undefined ? 'Log your weight on another day to see a trend.' : change === 0 ? 'No change in this period.' : `${change > 0 ? 'Up' : 'Down'} ${Math.abs(change)} ${unit} in this period.`}
              </Txt>
              <DayChart kind="line" name="Weight" points={weightPoints} format={(v) => `${round(v, 1)} ${unit}`}
                target={goal!.targetWeightKg ? { label: 'Goal', value: fromKg(goal!.targetWeightKg, units) } : undefined} />
            </>
          ) : <Txt muted>No weight logged in this period.</Txt>}
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Field label="Today's weight" suffix={unit} keyboardType="decimal-pad" value={text} onChangeText={setText} onSubmitEditing={save} />
            </View>
            <Button label="Save" disabled={!valid} onPress={save} />
          </View>
        </Card>
        <Card style={wide ? { flex: 1, minWidth: 0 } : undefined}>
          <Txt variant="heading">Calories</Txt>
          {average !== undefined ? (
            <>
              <Txt muted>
                Average {Math.round(average).toLocaleString()} a day over {loggedDays} logged {loggedDays === 1 ? 'day' : 'days'}.
              </Txt>
              <DayChart kind="bar" name="Calories per day" points={energyPoints} format={(v) => `${Math.round(v).toLocaleString()} cal`}
                target={target ? { label: 'Target', value: target } : undefined} />
            </>
          ) : <Txt muted>Nothing logged in this period. Add food in your diary to see it here.</Txt>}
        </Card>
      </View>
    </Screen>
  );
}
