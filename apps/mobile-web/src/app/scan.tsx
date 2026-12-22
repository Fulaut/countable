import type { Food } from '@countable/shared';
import { Button, Card, Field, radius, Txt } from '@countable/ui';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';
import { ModalScreen } from '../components/ModalScreen';
import { foodData } from '../services';
import { useApp } from '../state/store';

type Lookup = { state: 'ready' | 'busy' } | { state: 'missing' | 'failed'; code: string };

export default function ScanScreen() {
  const params = useLocalSearchParams<{ day?: string; meal?: string }>();
  const [permission, askPermission] = useCameraPermissions();
  const { customFoods, recents, update } = useApp();
  const [lookup, setLookup] = useState<Lookup>({ state: 'ready' });
  const [typed, setTyped] = useState('');
  const busy = useRef(false);
  const digits = typed.replace(/\D/g, '');

  function done(food: Food) {
    // Recents hold the food so the add screen can find it by id.
    if (!customFoods.some((f) => f.id === food.id)) update({ recents: [food, ...recents.filter((f) => f.id !== food.id)].slice(0, 30) });
    router.dismissTo({ pathname: '/add', params: { ...params, food: food.id } });
  }

  async function find(code: string) {
    if (busy.current) return; // the camera reports the same code many times a second
    busy.current = true;
    setLookup({ state: 'busy' });
    const own = customFoods.find((f) => f.barcode === code);
    try {
      const food = own ?? (await foodData.getByBarcode(code));
      if (food) return done(food);
      setLookup({ state: 'missing', code });
    } catch {
      setLookup({ state: 'failed', code });
    }
  }
  function again() {
    busy.current = false;
    setLookup({ state: 'ready' });
  }

  return (
    <ModalScreen title="Scan barcode" maxWidth={560}>
      {lookup.state === 'missing' ? (
        <Card>
          <Txt variant="heading">That product isn't in the database</Txt>
          <Txt muted>You can add it once from its label. Scanning it again will then find it.</Txt>
          <Button label="Create this food" onPress={() => router.push({ pathname: '/custom-food', params: { ...params, barcode: lookup.code } })} />
          <Button label="Scan again" kind="secondary" onPress={again} />
        </Card>
      ) : lookup.state === 'failed' ? (
        <Card>
          <Txt variant="heading">Couldn't look that up</Txt>
          <Txt muted>Check your connection and try again.</Txt>
          <Button label="Try again" onPress={() => { busy.current = false; void find(lookup.code); }} />
        </Card>
      ) : permission?.granted ? (
        <View style={{ height: 320, borderRadius: radius.md, overflow: 'hidden', backgroundColor: '#000' }}>
          <CameraView
            style={{ flex: 1 }}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'] }}
            onBarcodeScanned={lookup.state === 'ready' ? ({ data }) => void find(data) : undefined}
          />
        </View>
      ) : (
        <Card>
          <Txt>{permission && !permission.canAskAgain ? 'Camera access is off. Turn it on in your device settings, or type the number below.' : 'Use your camera to read the barcode on a package.'}</Txt>
          {permission?.canAskAgain !== false ? <Button label="Turn on camera" onPress={() => void askPermission()} /> : null}
        </Card>
      )}
      {lookup.state === 'busy' ? <Txt muted>Looking it up…</Txt> : null}
      {lookup.state === 'ready' ? (
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
          <View style={{ flex: 1 }}>
            <Field label="Or type the number under the bars" keyboardType="number-pad" value={typed} onChangeText={setTyped} onSubmitEditing={() => digits.length >= 8 && void find(digits)} />
          </View>
          <Button label="Find" disabled={digits.length < 8} onPress={() => void find(digits)} />
        </View>
      ) : null}
    </ModalScreen>
  );
}
