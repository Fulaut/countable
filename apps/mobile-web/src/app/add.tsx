import { MEALS, type Food, type Meal } from '@countable/shared';
import { Button, Card, Field, Txt, useIsWide } from '@countable/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { FoodRow } from '../components/FoodRow';
import { close, ModalScreen } from '../components/ModalScreen';
import { MEAL_LABEL, PortionForm, type Portion } from '../components/PortionForm';
import { useToday } from '../components/useDay';
import { dayLabel, isDayKey } from '../domain/days';
import { mealForHour } from '../domain/diary';
import { attributionOf, foodData } from '../services';
import { useApp } from '../state/store';

type Search = { state: 'idle' | 'busy' | 'failed' } | { state: 'done'; foods: Food[] };

export default function AddFoodScreen() {
  const wide = useIsWide();
  const today = useToday();
  const params = useLocalSearchParams<{ day?: string; meal?: string; food?: string }>();
  const day = isDayKey(params.day) ? params.day : today;
  const meal = MEALS.find((m) => m === params.meal) ?? mealForHour(new Date().getHours());
  const { recents, customFoods, logFood, notify } = useApp();

  const [query, setQuery] = useState('');
  const [search, setSearch] = useState<Search>({ state: 'idle' });
  const [picked, setPicked] = useState<Food | null>(null);
  const [attempt, setAttempt] = useState(0);
  const q = query.trim();

  // A food chosen on the scan or custom food screen comes back as an id.
  const returned = params.food ? [...customFoods, ...recents].find((f) => f.id === params.food) : undefined;
  const chosen = picked ?? returned ?? null;

  useEffect(() => {
    if (q.length < 2) { setSearch({ state: 'idle' }); return; }
    const control = new AbortController();
    setSearch((s) => (s.state === 'done' ? s : { state: 'busy' }));
    const timer = setTimeout(() => {
      foodData.search(q, { limit: 30, signal: control.signal }).then(
        (foods) => { if (!control.signal.aborted) setSearch({ state: 'done', foods }); },
        () => { if (!control.signal.aborted) setSearch({ state: 'failed' }); },
      );
    }, 250);
    return () => { clearTimeout(timer); control.abort(); };
  }, [q, attempt]);

  const words = q.toLowerCase().split(/\s+/);
  const mine = q.length < 2 ? [] : customFoods.filter((f) => words.every((w) => `${f.name} ${f.brand ?? ''}`.toLowerCase().includes(w)));
  const found = search.state === 'done' ? [...mine, ...search.foods] : mine;
  const idle = q.length < 2;
  const list = idle ? recents : found;

  async function submit(food: Food, portion: Portion) {
    await logFood({ day, food, ...portion });
    notify({ text: `Added to ${MEAL_LABEL[portion.meal].toLowerCase()}, ${dayLabel(day, today).toLowerCase()}` });
    close();
  }

  const form = chosen ? (
    <View style={{ gap: 8 }}>
      {!wide ? <Button label="Back to search" kind="quiet" style={{ alignSelf: 'flex-start' }} onPress={() => { setPicked(null); router.setParams({ food: undefined }); }} /> : null}
      <PortionForm key={chosen.id} food={chosen} meal={meal} submitLabel="Add to diary" onSubmit={(p) => void submit(chosen, p)} />
      {attributionOf(chosen) ? <Txt variant="small" muted>{attributionOf(chosen)}</Txt> : null}
    </View>
  ) : null;

  const finder = (
    <View style={{ gap: 16 }}>
      <Field label="Search foods" placeholder="Try oatmeal or chicken breast" value={query} onChangeText={setQuery} autoFocus={!chosen} autoCorrect={false} returnKeyType="search" />
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Button label="Scan barcode" kind="secondary" onPress={() => router.push({ pathname: '/scan', params: { day, meal } })} />
        <Button label="Create a food" kind="secondary" onPress={() => router.push({ pathname: '/custom-food', params: { day, meal, name: q } })} />
      </View>
      {search.state === 'failed' ? (
        <Card>
          <Txt>Search isn't reachable right now. Check your connection, or pick a recent food.</Txt>
          <Button label="Try again" kind="secondary" onPress={() => setAttempt(attempt + 1)} />
        </Card>
      ) : null}
      {list.length ? (
        <Card style={{ gap: 4 }}>
          <Txt variant="small" bold>{idle ? 'Recent' : 'Results'}</Txt>
          {list.map((f, i) => <FoodRow key={f.id} food={f} first={i === 0} selected={chosen?.id === f.id} onPress={() => setPicked(f)} />)}
        </Card>
      ) : idle ? (
        <Txt muted>Foods you log will show up here for quick adding.</Txt>
      ) : search.state === 'done' ? (
        <Txt muted>Nothing matches "{q}". Try fewer words, or create it as your own food.</Txt>
      ) : search.state === 'busy' ? <Txt muted>Searching…</Txt> : null}
    </View>
  );

  return (
    <ModalScreen title="Add food" maxWidth={wide ? 1000 : undefined}>
      {wide ? (
        <View style={{ flexDirection: 'row', gap: 24, alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>{finder}</View>
          <View style={{ flex: 1 }}>{form ?? <Txt muted style={{ paddingTop: 32 }}>Pick a food to set the amount.</Txt>}</View>
        </View>
      ) : form ?? finder}
    </ModalScreen>
  );
}
