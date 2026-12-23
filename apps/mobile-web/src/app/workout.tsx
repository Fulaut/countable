import type { Exercise, Intensity, LoggedExercise, Workout, WorkoutSet } from '@countable/shared';
import { Button, Card, Choice, Field, Screen, Txt, useColors } from '@countable/ui';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { close } from '../components/ModalScreen';
import { dayLabel } from '../domain/days';
import { fromKg, parseNumber, round, toKg, weightUnit, type Units } from '../domain/units';
import { EXERCISES, INTENSITY_LIMITS, lastSets, setsLabel, withLastWeights } from '../domain/workouts';
import { useToday } from '../components/useDay';
import { newId } from '../state/createStore';
import { useApp } from '../state/store';

/** What is typed, before it is known to be a number. */
interface SetForm { id: string; reps: string; weight: string; intensity: string }
interface ExerciseForm { id: string; exerciseId: string; name: string; sets: SetForm[]; comment: string }

const KINDS = [{ value: 'rpe', label: 'RPE (1 to 10)' }, { value: 'percent', label: '% of your max' }] as const;

const toForm = (s: WorkoutSet, units: Units): SetForm => ({
  id: newId(), reps: String(s.reps), weight: s.weightKg === undefined ? '' : String(round(fromKg(s.weightKg, units), 1)), intensity: s.intensity ? String(s.intensity.value) : '',
});

const between = (text: string, min: number, max: number) => {
  const n = parseNumber(text);
  return n !== undefined && n >= min && n <= max ? n : undefined;
};
function readSet(f: SetForm, kind: Intensity['kind'], units: Units) {
  const reps = between(f.reps, 1, 1000);
  const weight = between(f.weight, 0, 5000);
  const intensity = between(f.intensity, ...INTENSITY_LIMITS[kind]);
  const bad = {
    reps: (f.reps.trim() !== '' || f.weight.trim() !== '') && (reps === undefined || !Number.isInteger(reps)),
    weight: f.weight.trim() !== '' && weight === undefined,
    intensity: f.intensity.trim() !== '' && intensity === undefined,
  };
  const set: WorkoutSet | undefined = reps === undefined || bad.reps ? undefined : {
    reps, weightKg: weight === undefined ? undefined : toKg(weight, units), intensity: intensity === undefined ? undefined : { kind, value: intensity },
  };
  return { set, bad };
}

export default function WorkoutScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const workout = useApp((s) => s.workouts.find((w) => w.id === id));
  if (!workout) return <Screen><Txt muted>This workout is no longer here.</Txt><Button label="Close" kind="secondary" onPress={close} /></Screen>;
  return <Editor key={workout.id} workout={workout} />;
}

/** Saves as you type, so a workout survives the app closing at the gym. */
function Editor({ workout }: { workout: Workout }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const today = useToday();
  const { profile, workouts, customExercises, workoutPresets, updateTraining, notify } = useApp();
  const units = profile!.units;

  const [name, setName] = useState(workout.name);
  const [comment, setComment] = useState(workout.comment ?? '');
  const [kind, setKind] = useState<Intensity['kind']>(() => workout.exercises.flatMap((e) => e.sets).find((s) => s.intensity)?.intensity?.kind ?? 'rpe');
  const [rows, setRows] = useState<ExerciseForm[]>(() => workout.exercises.map((e) => ({ ...e, comment: e.comment ?? '', sets: e.sets.map((s) => toForm(s, units)) })));
  const [picking, setPicking] = useState(workout.exercises.length === 0);

  const exercises: LoggedExercise[] = rows.map((r) => ({
    id: r.id, exerciseId: r.exerciseId, name: r.name, comment: r.comment.trim() || undefined,
    sets: r.sets.flatMap((s) => readSet(s, kind, units).set ?? []),
  }));
  const current: Workout = { ...workout, name: name.trim() || 'Workout', comment: comment.trim() || undefined, exercises };
  const text = JSON.stringify(current);
  useEffect(() => {
    const saved = useApp.getState().workouts;
    // Deleted here or in another tab: don't bring it back.
    if (!saved.some((w) => w.id === workout.id)) return;
    updateTraining({ workouts: saved.map((w) => (w.id === workout.id ? (JSON.parse(text) as Workout) : w)) });
  }, [text, workout.id, updateTraining]);
  // A workout opened by mistake leaves nothing behind.
  useEffect(() => () => {
    const saved = useApp.getState().workouts;
    const mine = saved.find((w) => w.id === workout.id);
    if (mine && !mine.exercises.length && !mine.comment) updateTraining({ workouts: saved.filter((w) => w.id !== workout.id) });
  }, [workout.id, updateTraining]);

  const change = (rowId: string, next: (row: ExerciseForm) => ExerciseForm) => setRows((all) => all.map((r) => (r.id === rowId ? next(r) : r)));
  const changeSet = (rowId: string, setId: string, patch: Partial<SetForm>) =>
    change(rowId, (r) => ({ ...r, sets: r.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)) }));

  function add(exercise: Exercise) {
    const last = lastSets(workouts, exercise.id, workout.day, workout.id)?.sets;
    const sets = exercise.sets ? withLastWeights(exercise.sets, last) : (last ?? []).map(({ reps, weightKg }) => ({ reps, weightKg }));
    const forms = sets.length ? sets.map((s) => toForm(s, units)) : [{ id: newId(), reps: '', weight: '', intensity: '' }];
    setRows((all) => [...all, { id: newId(), exerciseId: exercise.id, name: exercise.name, sets: forms, comment: '' }]);
    setPicking(false);
  }
  function savePreset() {
    const preset = {
      id: `custom:${newId()}`, name: current.name,
      exercises: exercises.filter((e) => e.sets.length).map((e) => ({ exerciseId: e.exerciseId, name: e.name, sets: e.sets })),
    };
    // Same name means a newer version of the same preset.
    updateTraining({ workoutPresets: [preset, ...workoutPresets.filter((p) => p.name !== preset.name)] });
    notify({ text: `Saved ${preset.name} to your presets` });
  }
  function remove() {
    const saved = useApp.getState().workouts;
    updateTraining({ workouts: saved.filter((w) => w.id !== workout.id) });
    notify({ text: `Deleted ${current.name}`, undo: () => updateTraining({ workouts: [...useApp.getState().workouts, current] }) });
    close();
  }

  const heading = (label: string) => <Txt variant="small" muted style={{ flex: 1 }}>{label}</Txt>;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <Screen maxWidth={640}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <Txt variant="title" style={{ flexShrink: 1 }}>{dayLabel(workout.day, today)}</Txt>
          <Button label="Done" onPress={close} />
        </View>
        <Card>
          <Field label="Workout name" value={name} onChangeText={setName} maxLength={80} />
          <View style={{ gap: 6 }}>
            <Txt variant="small" bold>Intensity</Txt>
            <Choice label="Intensity" value={kind} options={KINDS} onChange={(next) => {
              setKind(next);
              // 8 RPE is not 8%, so the old numbers don't carry over.
              if (next !== kind) setRows((all) => all.map((r) => ({ ...r, sets: r.sets.map((s) => ({ ...s, intensity: '' })) })));
            }} />
          </View>
        </Card>

        {rows.map((r) => {
          const last = lastSets(workouts, r.exerciseId, workout.day, workout.id);
          return (
            <Card key={r.id}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Txt variant="heading">{r.name}</Txt>
                  {last ? <Txt variant="small" muted>{`${dayLabel(last.day, today)}, ${setsLabel(last.sets, units)}`}</Txt> : null}
                </View>
                <Button label="Remove" accessibilityLabel={`Remove ${r.name}`} kind="danger" onPress={() => setRows((all) => all.filter((x) => x.id !== r.id))} />
              </View>
              <View style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                  <Txt variant="small" muted style={{ width: 24 }}>Set</Txt>
                  {heading('Reps')}{heading(`Weight, ${weightUnit(units)}`)}{heading(kind === 'rpe' ? 'RPE' : '% of max')}
                  <View style={{ width: 44 }} />
                </View>
                {r.sets.map((s, i) => {
                  const { bad } = readSet(s, kind, units);
                  const cell = (key: 'reps' | 'weight' | 'intensity', label: string, error: string) => (
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Field hideLabel label={`${r.name}, set ${i + 1}, ${label}`} value={s[key]} selectTextOnFocus
                        keyboardType={key === 'reps' ? 'number-pad' : 'decimal-pad'} error={bad[key] ? error : undefined}
                        onChangeText={(v) => changeSet(r.id, s.id, { [key]: v })} />
                    </View>
                  );
                  const [min, max] = INTENSITY_LIMITS[kind];
                  return (
                    <View key={s.id} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
                      <Txt bold style={{ width: 24, paddingTop: 11 }}>{i + 1}</Txt>
                      {cell('reps', 'reps', 'Whole number')}
                      {cell('weight', 'weight', 'Number')}
                      {cell('intensity', 'intensity', `${min} to ${max}`)}
                      <Button label="✕" accessibilityLabel={`Remove set ${i + 1} of ${r.name}`} kind="quiet" style={{ width: 44, paddingHorizontal: 0 }}
                        onPress={() => change(r.id, (x) => ({ ...x, sets: x.sets.filter((y) => y.id !== s.id) }))} />
                    </View>
                  );
                })}
              </View>
              <Button label="Add set" accessibilityLabel={`Add set to ${r.name}`} kind="secondary"
                onPress={() => change(r.id, (x) => ({ ...x, sets: [...x.sets, { ...(x.sets[x.sets.length - 1] ?? { reps: '', weight: '' }), intensity: '', id: newId() }] }))} />
              <Field label="Comment (optional)" accessibilityLabel={`Comment on ${r.name}`} value={r.comment} maxLength={500} multiline
                onChangeText={(v) => change(r.id, (x) => ({ ...x, comment: v }))} />
            </Card>
          );
        })}

        {picking ? (
          <ExercisePicker custom={customExercises} units={units} onPick={add} onCancel={rows.length ? () => setPicking(false) : undefined}
            onCreate={(e) => { updateTraining({ customExercises: [e, ...customExercises] }); add(e); }} />
        ) : <Button label="Add exercise" kind="secondary" onPress={() => setPicking(true)} />}

        <Card>
          <Field label="Comment on the workout (optional)" value={comment} onChangeText={setComment} maxLength={1000} multiline placeholder="Slept badly, but the squats felt strong" />
        </Card>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Button label="Save as preset" kind="secondary" disabled={!exercises.some((e) => e.sets.length)} onPress={savePreset} />
          <Button label="Delete workout" kind="danger" onPress={remove} />
        </View>
      </Screen>
    </View>
  );
}

function ExercisePicker({ custom, units, onPick, onCreate, onCancel }: {
  custom: Exercise[]; units: Units; onPick: (e: Exercise) => void; onCreate: (e: Exercise) => void; onCancel?: () => void;
}) {
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: '', sets: '3', reps: '10', weight: '' });
  const all = [...custom, ...EXERCISES];
  const shown = all.filter((e) => e.name.toLowerCase().includes(query.trim().toLowerCase()));

  if (creating) {
    const sets = between(form.sets, 1, 20);
    const { set, bad } = readSet({ id: '', reps: form.reps, weight: form.weight, intensity: '' }, 'rpe', units);
    const setsOk = sets !== undefined && Number.isInteger(sets);
    const taken = all.some((e) => e.name.toLowerCase() === form.name.trim().toLowerCase());
    return (
      <Card>
        <Txt variant="heading">Create an exercise</Txt>
        <Field label="Name" value={form.name} onChangeText={(name) => setForm({ ...form, name })} maxLength={80} error={taken ? 'You already have an exercise with this name.' : undefined} />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1, minWidth: 0 }}><Field label="Sets" keyboardType="number-pad" value={form.sets} onChangeText={(v) => setForm({ ...form, sets: v })} error={setsOk ? undefined : '1 to 20'} /></View>
          <View style={{ flex: 1, minWidth: 0 }}><Field label="Reps" keyboardType="number-pad" value={form.reps} onChangeText={(v) => setForm({ ...form, reps: v })} error={set ? undefined : 'Whole number'} /></View>
          <View style={{ flex: 1, minWidth: 0 }}><Field label={`Weight, ${weightUnit(units)}`} keyboardType="decimal-pad" value={form.weight} onChangeText={(v) => setForm({ ...form, weight: v })} error={bad.weight ? 'Number' : undefined} /></View>
        </View>
        <Txt variant="small" muted>Leave weight empty for bodyweight exercises.</Txt>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button label="Save and add" disabled={!form.name.trim() || taken || !setsOk || !set || bad.weight}
            onPress={() => set && setsOk && onCreate({ id: `custom:${newId()}`, name: form.name.trim(), sets: Array.from({ length: sets }, () => set) })} />
          <Button label="Back" kind="quiet" onPress={() => setCreating(false)} />
        </View>
      </Card>
    );
  }
  return (
    <Card>
      <Txt variant="heading">Add an exercise</Txt>
      <Field label="Search exercises" value={query} onChangeText={setQuery} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {shown.map((e) => <Button key={e.id} label={e.name} accessibilityLabel={`Add ${e.name}`} kind="secondary" onPress={() => onPick(e)} />)}
      </View>
      {shown.length ? null : <Txt muted>No exercise matches. Create your own instead.</Txt>}
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Button label="Create your own" onPress={() => { setForm({ ...form, name: shown.length ? '' : query.trim() }); setCreating(true); }} />
        {onCancel ? <Button label="Cancel" kind="quiet" onPress={onCancel} /> : null}
      </View>
    </Card>
  );
}
