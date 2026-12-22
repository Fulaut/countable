import { CheckoutScreen, useCheckout } from '@countable/grocery';
import { useColors } from '@countable/ui';
import { Linking, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { close } from '../components/ModalScreen';
import { grocery } from '../services';
import { useApp } from '../state/store';

export default function Checkout() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { shopping, preferences, keptItemIds, postalCode, update, notify } = useApp();
  const checkout = useCheckout(grocery, shopping, postalCode);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <CheckoutScreen
        list={shopping}
        preferences={preferences}
        keptItemIds={keptItemIds}
        stores={grocery.stores}
        checkout={checkout}
        postalCode={postalCode}
        onPostalCodeChange={(value) => update({ postalCode: value })}
        onChange={(list) => update({ shopping: list })}
        onKeep={(id) => update({ keptItemIds: [...useApp.getState().keptItemIds, id] })}
        onOpenStore={(url) => void Linking.openURL(url).catch(() => notify({ text: 'The store page could not be opened.' }))}
        onBack={close}
      />
    </View>
  );
}
