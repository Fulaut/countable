import { ShoppingListScreen } from '@countable/grocery';
import { router } from 'expo-router';
import { useApp } from '../../state/store';

export default function Shopping() {
  const { shopping, preferences, keptItemIds, update } = useApp();
  return (
    <ShoppingListScreen
      list={shopping}
      preferences={preferences}
      keptItemIds={keptItemIds}
      onChange={(list) => update({ shopping: list })}
      onKeep={(id) => update({ keptItemIds: [...useApp.getState().keptItemIds, id] })}
      onCheckout={() => router.push('/checkout')}
    />
  );
}
