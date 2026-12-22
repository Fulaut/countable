import { entryNutrients, type DiaryEntry, type Food } from '@countable/shared';
import { Txt, useColors } from '@countable/ui';
import { Pressable, View } from 'react-native';
import { formatAmount } from '../domain/units';

function Row({ title, detail, energy, onPress, selected, first }: {
  title: string; detail: string; energy?: number; onPress: () => void; selected?: boolean; first?: boolean;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingVertical: 8, paddingHorizontal: 8, marginHorizontal: -8,
        borderTopWidth: first ? 0 : 1, borderTopColor: c.border, backgroundColor: selected || pressed ? c.accentSoft : 'transparent',
      })}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt numberOfLines={2}>{title}</Txt>
        <Txt variant="small" muted numberOfLines={1}>{detail}</Txt>
      </View>
      <Txt>{energy === undefined ? 'No data' : Math.round(energy).toLocaleString()}</Txt>
    </Pressable>
  );
}

export function amountLabel(e: Pick<DiaryEntry, 'quantity' | 'serving' | 'food'>): string {
  return e.serving ? `${formatAmount(e.quantity)} × ${e.serving.label}` : `${formatAmount(e.quantity)} ${e.food.basis}`;
}

export function EntryRow({ entry, onPress, first }: { entry: DiaryEntry; onPress: () => void; first?: boolean }) {
  const detail = [amountLabel(entry), entry.food.brand].filter(Boolean).join(', ');
  return <Row title={entry.food.name} detail={detail} energy={entryNutrients(entry).energy} onPress={onPress} first={first} />;
}

export function FoodRow({ food, onPress, selected, first }: { food: Food; onPress: () => void; selected?: boolean; first?: boolean }) {
  const serving = food.servings[0];
  const energy = food.nutrients.energy;
  const detail = [food.brand, serving?.label ?? `100 ${food.basis}`].filter(Boolean).join(', ');
  return (
    <Row title={food.name} detail={detail} selected={selected} first={first} onPress={onPress}
      energy={energy === undefined ? undefined : (energy * (serving?.amount ?? 100)) / 100} />
  );
}
