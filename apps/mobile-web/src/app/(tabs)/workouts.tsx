import type { DayKey, WorkoutPreset } from '@countable/shared';
import { Button, Card, Rating, Screen, Txt, useColors, useIsWide } from '@countable/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { DaySwitcher } from '../../components/DaySwitcher';
import { WorkoutCard } from '../../components/WorkoutCard';
import { useToday } from '../../components/useDay';
import { dayLabel, isDayKey } from '../../domain/days';
import { lastSets, newestFirst, PRESETS, withLastWeights } from '../../domain/workouts';
import { newId } from '../../state/createStore';
import { useApp } from '../../state/store';

const RECENT = 5;

export default function WorkoutsScreen() {
  const c = useColors();
  const wide = useIsWide();
  const today = useToday();
  const params = useLocalSearchParams<{ day?: string }>();
  const day = isDayKey(params.day) ? params.day : today;
  const { profile, workouts, workoutPresets, workoutRatings, updateTraining, notify } = useApp();
  const units = profile!.units;
  const sorted = [...workouts].sort(newestFirst);
  const onDay = sorted.filter((w) => w.day === day);
  const recent = sorted.filter((w) => w.day < day).slice(0, RECENT);

  const goTo = (next: DayKey) => router.setParams({ day: next === today ? undefined : next });

  function start(preset?: WorkoutPreset) {
    const id = newId();
    updateTraining({
      workouts: [...workouts, {
        id, day, name: preset?.name ?? 'Workout', loggedAt: new Date().toISOString(),
        exercises: (preset?.exercises ?? []).map((e) => ({ ...e, id: newId(), sets: withLastWeights(e.sets, lastSets(workouts, e.exerciseId, day)?.sets) })),
      }],
    });
    router.push({ pathname: '/workout', params: { id } });
  }
  function rate(rating: number | undefined) {
    const { [day]: _old, ...rest } = workoutRatings;
    updateTraining({ workoutRatings: rating === undefined ? rest : { ...rest, [day]: rating } });
  }
  function removePreset(preset: WorkoutPreset) {
    const before = workoutPresets;
    updateTraining({ workoutPresets: before.filter((p) => p.id !== preset.id) });
    notify({ text: `Deleted ${preset.name}`, undo: () => updateTraining({ workoutPresets: before }) });
  }

  const presetRow = (p: WorkoutPreset, i: number, own: boolean) => (
    <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderColor: c.border }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt bold>{p.name}</Txt>
        <Txt variant="small" muted>{p.exercises.map((e) => e.name).join(', ')}</Txt>
      </View>
      {own ? <Button label="Delete" accessibilityLabel={`Delete preset ${p.name}`} kind="danger" onPress={() => removePreset(p)} /> : null}
      <Button label="Start" accessibilityLabel={`Start ${p.name}`} kind="secondary" onPress={() => start(p)} />
    </View>
  );

  return (
    <Screen>
      <View>
        <Txt bold color={c.accentText}>Workouts</Txt>
        <DaySwitcher day={day} today={today} onChange={goTo} />
      </View>
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 16, alignItems: wide ? 'flex-start' : 'stretch' }}>
        <View style={{ flex: wide ? 1 : undefined, gap: 16, minWidth: 0 }}>
          {onDay.map((w) => <WorkoutCard key={w.id} workout={w} units={units} />)}
          {onDay.length ? (
            <Card><Rating label="How was your training this day?" value={workoutRatings[day]} onChange={rate} /></Card>
          ) : <Txt muted>No workout logged. Start with a preset, or build your own.</Txt>}
          <Button label="Start an empty workout" onPress={() => start()} />
        </View>
        <View style={{ flex: wide ? 1 : undefined, gap: 16, minWidth: 0 }}>
          {workoutPresets.length ? (
            <Card>
              <Txt variant="heading">Your presets</Txt>
              <View>{workoutPresets.map((p, i) => presetRow(p, i, true))}</View>
            </Card>
          ) : null}
          <Card>
            <Txt variant="heading">Presets</Txt>
            <View>{PRESETS.map((p, i) => presetRow(p, i, false))}</View>
          </Card>
        </View>
      </View>
      {recent.length ? <Txt variant="heading">Earlier workouts</Txt> : null}
      {recent.map((w) => (
        <WorkoutCard key={w.id} workout={w} units={units}
          title={`${w.name}, ${dayLabel(w.day, today)}${workoutRatings[w.day] ? `, rated ${workoutRatings[w.day]} of 10` : ''}`} />
      ))}
    </Screen>
  );
}
