import { Card, Rating, Txt } from '@countable/ui';
import { useLocalSearchParams } from 'expo-router';
import { close, ModalScreen } from '../components/ModalScreen';
import { PortionForm } from '../components/PortionForm';
import { useEntries, useToday } from '../components/useDay';
import { isDayKey } from '../domain/days';
import { attributionOf } from '../services';
import { useApp } from '../state/store';

export default function EntryScreen() {
  const today = useToday();
  const params = useLocalSearchParams<{ day?: string; id?: string }>();
  const day = isDayKey(params.day) ? params.day : today;
  const entries = useEntries(day);
  const updateEntry = useApp((s) => s.updateEntry);
  const removeEntry = useApp((s) => s.removeEntry);
  const entry = entries?.find((e) => e.id === params.id);
  const ratings = useApp((s) => s.recipeRatings);
  const rateRecipe = useApp((s) => s.rateRecipe);
  return (
    <ModalScreen title="Edit entry" maxWidth={560}>
      {entry ? (
        <>
          <PortionForm
            food={entry.food}
            initial={entry}
            meal={entry.meal}
            submitLabel="Save"
            onSubmit={(p) => { updateEntry(day, entry.id, { quantity: p.quantity, serving: p.serving, meal: p.meal }); close(); }}
            onRemove={() => { removeEntry(day, entry.id); close(); }}
          />
          {entry.food.source === 'recipe' ? (
            <Card><Rating label="Your rating" value={ratings[entry.food.name]} onChange={(n) => rateRecipe(entry.food.name, n)} /></Card>
          ) : null}
          {attributionOf(entry.food) ? <Txt variant="small" muted>{attributionOf(entry.food)}</Txt> : null}
        </>
      ) : entries ? <Txt muted>This entry is no longer in your diary.</Txt> : null}
    </ModalScreen>
  );
}
