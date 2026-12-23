import type { Diet, Goal, UserProfile } from '@countable/shared';
import { Button, Card, Choice, Field, font, Rule, Screen, Txt, useColors } from '@countable/ui';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BodyFields, emptyBody, GoalFields, goalInputFrom, profileFrom, TargetFields, targetsFrom, type GoalForm, type TargetForm } from '../components/ProfileFields';
import { toDayKey } from '../domain/days';
import { energyAndMacros, planGoal, targetValue } from '../domain/goals';
import { DIETS, splitList } from '../domain/preferences';
import { useAccount } from '../account/session';
import { useApp } from '../state/store';

const STEPS = ['About you', 'Your goal', 'Your food'] as const;

export default function Onboarding() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const update = useApp((s) => s.update);
  const preferences = useApp((s) => s.preferences);
  const account = useAccount((s) => s.status);
  const year = new Date().getFullYear();

  const [step, setStep] = useState(0);
  const [body, setBody] = useState(emptyBody);
  const [goalForm, setGoalForm] = useState<GoalForm>({ direction: 'lose', pace: '0.5', target: '' });
  const [own, setOwn] = useState<TargetForm | null>(null);
  const [diet, setDiet] = useState<Diet>('omnivore');
  const [allergies, setAllergies] = useState('');
  const [cravings, setCravings] = useState('');

  const profile = profileFrom(body, year);
  const plan = profile ? planGoal(profile, goalInputFrom(goalForm, body.units), year) : undefined;
  const ownTargets = own ? targetsFrom(own) : undefined;
  const goal: Goal | undefined = plan && (own
    ? ownTargets && { ...plan.goal, targets: { ...plan.goal.targets, ...energyAndMacros(plan.goal.direction, ownTargets) } }
    : plan.goal);
  const ready = step === 0 ? !!profile : step === 1 ? !!goal : true;

  function finish(p: UserProfile, g: Goal) {
    update({
      profile: p,
      goal: g,
      preferences: { ...preferences, diet, allergies: splitList(allergies), cravings: splitList(cravings) },
      weights: [{ day: toDayKey(new Date()), kg: p.weightKg }],
    });
    router.replace('/');
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <Screen key={step} maxWidth={560}>
        <View>
          <Txt variant="small" muted>Countable, step {step + 1} of {STEPS.length}</Txt>
          <Txt variant="title">{STEPS[step]}</Txt>
        </View>

        {step === 0 && account === 'signedOut' ? (
          <Button label="Create an account or sign in" kind="secondary" onPress={() => router.push('/account')} />
        ) : null}

        {step === 0 ? (
          <Card>
            <Txt muted>{`This sets your calorie and nutrient targets. It stays ${account === 'signedIn' ? 'in your account' : 'on this device'}.`}</Txt>
            <BodyFields form={body} onChange={setBody} />
          </Card>
        ) : null}

        {step === 1 && plan ? (
          <>
            <Card><GoalFields form={goalForm} units={body.units} onChange={setGoalForm} /></Card>
            {own ? (
              <Card>
                <Txt variant="heading">Your own targets</Txt>
                <TargetFields form={own} onChange={setOwn} />
                <Button label="Use the calculated targets" kind="quiet" style={{ alignSelf: 'flex-start' }} onPress={() => setOwn(null)} />
              </Card>
            ) : (
              <Card kind="label" style={{ gap: 10 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
                  <Txt variant="heading" style={{ paddingBottom: 6 }}>Calories a day</Txt>
                  <Txt style={{ fontSize: 48, lineHeight: 52, fontFamily: font.black, letterSpacing: -1.5 }}>{targetValue(plan.goal, 'energy')!.toLocaleString()}</Txt>
                </View>
                <Rule weight="heavy" />
                <Txt variant="small" muted>You burn about {plan.maintenance.toLocaleString()} a day. This is an estimate, so adjust it after a few weeks of real weight data.</Txt>
                {(['protein', 'carbs', 'fat'] as const).map((id) => (
                  <View key={id} style={{ gap: 8 }}>
                    <Rule />
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Txt bold>{{ protein: 'Protein', carbs: 'Carbs', fat: 'Fat' }[id]}</Txt>
                      <Txt>{targetValue(plan.goal, id)} g</Txt>
                    </View>
                  </View>
                ))}
                {plan.notes.map((n) => <Txt key={n} variant="small" color={c.warning}>{n}</Txt>)}
                <Button label="I know my numbers" kind="secondary" onPress={() => setOwn({ energy: '', protein: '', carbs: '', fat: '' })} />
              </Card>
            )}
          </>
        ) : null}

        {step === 2 ? (
          <Card>
            <View style={{ gap: 6 }}>
              <Txt variant="small" bold>What do you eat?</Txt>
              <Choice label="Diet" value={diet} onChange={setDiet} options={DIETS} />
            </View>
            <Field label="Allergies (optional)" placeholder="peanuts, shellfish" value={allergies} onChangeText={setAllergies} hint="Separate with commas. Recipes will leave these out." />
            <Field label="What do you end up buying when you're craving it? (optional)" placeholder="chips, ice cream" value={cravings} onChangeText={setCravings} hint="Your grocery list will help you leave these off." />
          </Card>
        ) : null}

        <View style={{ flexDirection: 'row', gap: 8 }}>
          {step > 0 ? <Button label="Back" kind="quiet" onPress={() => setStep(step - 1)} /> : null}
          <Button
            label={step === 2 ? 'Start tracking' : 'Continue'}
            disabled={!ready}
            style={{ flex: 1 }}
            onPress={() => { if (step < 2) setStep(step + 1); else if (profile && goal) finish(profile, goal); }}
          />
        </View>
      </Screen>
    </View>
  );
}
