import type { DayKey } from '@countable/shared';
import { Button, Txt, useColors } from '@countable/ui';
import { Pressable, View } from 'react-native';
import { addDays, dayLabel } from '../domain/days';
import { Icon } from './icons';

export function DaySwitcher({ day, today, onChange }: { day: DayKey; today: DayKey; onChange: (day: DayKey) => void }) {
  const c = useColors();
  const step = (count: number, label: string, icon: 'back' | 'forward') => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => onChange(addDays(day, count))}
      style={({ pressed }) => ({ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
    >
      <Icon name={icon} color={c.text} />
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginLeft: -12 }}>
      {step(-1, 'Previous day', 'back')}
      <Txt variant="title" style={{ minWidth: 120, textAlign: 'center' }}>{dayLabel(day, today)}</Txt>
      {step(1, 'Next day', 'forward')}
      {day !== today ? <Button label="Today" kind="quiet" onPress={() => onChange(today)} /> : null}
    </View>
  );
}
