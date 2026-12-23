import { Button, Card, Choice, Field, Screen, Txt, useIsWide } from '@countable/ui';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { BodyFields, bodyFrom, GoalFields, goalInputFrom, profileFrom, TargetFields, targetsFrom, type GoalForm, type TargetForm } from '../../components/ProfileFields';
import { toDayKey } from '../../domain/days';
import { upsertWeight } from '../../domain/diary';
import { energyAndMacros, planGoal, targetValue } from '../../domain/goals';
import { DIETS, splitList } from '../../domain/preferences';
import { fromKg, round } from '../../domain/units';
import { saveTextFile } from '../../services/download';
import { useAccount } from '../../account/session';
import { useApp } from '../../state/store';

const COLOR_MODES = [{ value: 'system', label: 'Same as device' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }] as const;

export default function SettingsScreen() {
  const wide = useIsWide();
  const { profile, goal, preferences, weights, colorMode, update, notify, exportAll, deleteAll } = useApp();
  const account = useAccount();
  const signedIn = account.status === 'signedIn';
  const year = new Date().getFullYear();

  const currentTargets = (g = goal!): TargetForm => ({
    energy: String(targetValue(g, 'energy') ?? ''), protein: String(targetValue(g, 'protein') ?? ''),
    carbs: String(targetValue(g, 'carbs') ?? ''), fat: String(targetValue(g, 'fat') ?? ''),
  });
  const [targets, setTargets] = useState(currentTargets);
  const [body, setBody] = useState(() => bodyFrom(profile!));
  const [goalForm, setGoalForm] = useState<GoalForm>(() => ({
    direction: goal!.direction,
    pace: goal!.weeklyRateKg >= 0.6 ? '0.75' : goal!.weeklyRateKg >= 0.4 || goal!.weeklyRateKg === 0 ? '0.5' : '0.25',
    target: goal!.targetWeightKg ? String(round(fromKg(goal!.targetWeightKg, profile!.units), 1)) : '',
  }));
  const [allergies, setAllergies] = useState(preferences.allergies.join(', '));
  const [dislikes, setDislikes] = useState(preferences.dislikes.join(', '));
  const [cravings, setCravings] = useState(preferences.cravings.join(', '));
  const [diet, setDiet] = useState(preferences.diet);
  const [confirming, setConfirming] = useState(false);

  const edited = targetsFrom(targets);
  const nextProfile = profileFrom(body, year);

  function saveTargets() {
    if (!edited) return;
    update({ goal: { ...goal!, targets: { ...goal!.targets, ...energyAndMacros(goal!.direction, edited) } } });
    notify({ text: 'Targets saved' });
  }
  function recalculate() {
    if (!nextProfile) return;
    const before = { profile, goal, weights };
    const plan = planGoal(nextProfile, goalInputFrom(goalForm, body.units), year);
    const changed = Math.abs(nextProfile.weightKg - profile!.weightKg) > 0.05;
    update({
      profile: nextProfile,
      goal: plan.goal,
      weights: changed ? upsertWeight(weights, { day: toDayKey(new Date()), kg: nextProfile.weightKg }) : weights,
    });
    setTargets(currentTargets(plan.goal));
    notify({
      text: [`New target: ${targetValue(plan.goal, 'energy')!.toLocaleString()} calories a day.`, ...plan.notes].join(' '),
      undo: () => { update(before); setTargets(currentTargets(before.goal!)); },
    });
  }
  function savePreferences() {
    update({ preferences: { diet, allergies: splitList(allergies), dislikes: splitList(dislikes), cravings: splitList(cravings) } });
    notify({ text: 'Food preferences saved' });
  }

  return (
    <Screen>
      <Txt variant="title">Settings</Txt>
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 16, alignItems: wide ? 'flex-start' : 'stretch' }}>
        <View style={{ flex: wide ? 1 : undefined, gap: 16 }}>
          <Card>
            <Txt variant="heading">Account</Txt>
            <Txt muted>{signedIn ? account.email ?? 'Signed in' : 'You are not signed in.'}</Txt>
            <Button label={signedIn ? 'Manage account' : 'Create an account or sign in'} kind="secondary" onPress={() => router.push('/account')} />
          </Card>
          <Card>
            <Txt variant="heading">Daily targets</Txt>
            <TargetFields form={targets} onChange={setTargets} />
            <Button label="Save targets" disabled={!edited} onPress={saveTargets} />
          </Card>
          <Card>
            <Txt variant="heading">Food preferences</Txt>
            <Choice label="Diet" value={diet} onChange={setDiet} options={DIETS} />
            <Field label="Allergies" value={allergies} onChangeText={setAllergies} hint="Separate with commas." />
            <Field label="Foods you don't like" value={dislikes} onChangeText={setDislikes} />
            <Field label="Foods you want help resisting" value={cravings} onChangeText={setCravings} />
            <Button label="Save preferences" onPress={savePreferences} />
          </Card>
          <Card>
            <Txt variant="heading">Appearance</Txt>
            <Choice label="Appearance" value={colorMode} onChange={(mode) => update({ colorMode: mode })} options={COLOR_MODES} />
          </Card>
          <Card>
            <Txt variant="heading">Your data</Txt>
            <Txt muted>{signedIn ? 'Your data is saved in your account and on this device.' : 'Everything is kept on this device only. Clearing the app or browser data removes it.'}</Txt>
            <Button label="Download a copy" kind="secondary" onPress={() => void exportAll().then((t) => saveTextFile('countable-export.json', t)).catch(() => notify({ text: 'The copy was not saved. Try again.' }))} />
            {confirming ? (
              <View style={{ gap: 8 }}>
                <Txt>{`Delete your diary, workouts, weights, goals and foods${signedIn ? ' from your account and all your devices' : ''}? This can't be undone.`}</Txt>
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  <Button label="Delete everything" kind="danger" onPress={() => void deleteAll().catch(() => notify({ text: 'Nothing was deleted. Check your internet connection and try again.' }))} />
                  <Button label="Keep my data" kind="secondary" onPress={() => setConfirming(false)} />
                </View>
              </View>
            ) : <Button label="Delete all data" kind="danger" onPress={() => setConfirming(true)} />}
          </Card>
        </View>
        <Card style={wide ? { flex: 1 } : undefined}>
          <Txt variant="heading">Recalculate from your body and goal</Txt>
          <BodyFields form={body} onChange={setBody} />
          <GoalFields form={goalForm} units={body.units} onChange={setGoalForm} />
          <Button label="Recalculate targets" disabled={!nextProfile} onPress={recalculate} />
          <Txt variant="small" muted>This replaces the targets you set by hand.</Txt>
        </Card>
      </View>
    </Screen>
  );
}
