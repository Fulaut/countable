import type { Food, NutrientId, NutrientProfile } from '@countable/shared';
import { NUTRIENT_IDS, NUTRIENTS } from '@countable/shared';
import { Button, Card, Choice, Field, Txt } from '@countable/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { ModalScreen } from '../components/ModalScreen';
import { parseNumber } from '../domain/units';
import { newId } from '../state/createStore';
import { useApp } from '../state/store';

const MAIN: NutrientId[] = ['energy', 'protein', 'carbs', 'fat'];
const MORE = NUTRIENT_IDS.filter((id) => !MAIN.includes(id));

export default function CustomFoodScreen() {
  const params = useLocalSearchParams<{ day?: string; meal?: string; name?: string; barcode?: string }>();
  const saveCustomFood = useApp((s) => s.saveCustomFood);
  const [name, setName] = useState(params.name ?? '');
  const [brand, setBrand] = useState('');
  const [basis, setBasis] = useState<'g' | 'ml'>('g');
  const [size, setSize] = useState('');
  const [servingName, setServingName] = useState('1 serving');
  const [text, setText] = useState<Partial<Record<NutrientId, string>>>({});
  const [more, setMore] = useState(false);

  const amount = parseNumber(size);
  const bad = NUTRIENT_IDS.filter((id) => text[id]?.trim() && parseNumber(text[id]!) === undefined);
  const energy = parseNumber(text.energy ?? '');
  const valid = name.trim() !== '' && amount !== undefined && amount > 0 && energy !== undefined && bad.length === 0;

  function save() {
    if (!valid) return;
    const nutrients: NutrientProfile = {};
    for (const id of NUTRIENT_IDS) {
      const value = parseNumber(text[id] ?? '');
      if (value !== undefined) nutrients[id] = (value * 100) / amount; // label is per serving, foods are per 100
    }
    const food: Food = {
      id: `custom:${newId()}`, source: 'custom', name: name.trim(), brand: brand.trim() || undefined, barcode: params.barcode,
      basis, nutrients, servings: [{ id: 'serving', label: servingName.trim() || '1 serving', amount }],
    };
    saveCustomFood(food);
    router.dismissTo({ pathname: '/add', params: { day: params.day, meal: params.meal, food: food.id } });
  }

  const field = (id: NutrientId) => (
    <View key={id} style={{ width: '47%', flexGrow: 1 }}>
      <Field label={NUTRIENTS[id].label} suffix={NUTRIENTS[id].unit} keyboardType="decimal-pad" value={text[id] ?? ''}
        onChangeText={(v) => setText({ ...text, [id]: v })} error={bad.includes(id) ? 'Enter a number.' : undefined} />
    </View>
  );

  return (
    <ModalScreen title="Create a food" maxWidth={560}>
      <Card>
        <Field label="Name" value={name} onChangeText={setName} />
        <Field label="Brand (optional)" value={brand} onChangeText={setBrand} />
        <Choice label="Measured in" value={basis} onChange={setBasis} options={[{ value: 'g', label: 'Grams' }, { value: 'ml', label: 'Milliliters' }]} />
        <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap' }}>
          <View style={{ flex: 1, minWidth: 130 }}><Field label="Serving" value={servingName} onChangeText={setServingName} /></View>
          <View style={{ flex: 1, minWidth: 130 }}><Field label="Serving size" suffix={basis} keyboardType="decimal-pad" value={size} onChangeText={setSize} /></View>
        </View>
      </Card>
      <Card>
        <View>
          <Txt variant="heading">Per serving, from the label</Txt>
          <Txt variant="small" muted>Leave a box empty if the label doesn't say. Empty means not known, not zero.</Txt>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>{MAIN.map(field)}{more ? MORE.map(field) : null}</View>
        {!more ? <Button label="Add vitamins, minerals and more" kind="quiet" style={{ alignSelf: 'flex-start' }} onPress={() => setMore(true)} /> : null}
      </Card>
      {!valid ? <Txt variant="small" muted>Name, serving size and calories are needed.</Txt> : null}
      <Button label="Save food" disabled={!valid} onPress={save} />
    </ModalScreen>
  );
}
