import { radius, useColors } from '@countable/ui';
import { View } from 'react-native';

/** How far along a target is. Going over is stated in words, not scolded with red. */
export function Meter({ value, target, color, height = 8, label }: {
  value: number; target?: number; color: string; height?: number; label: string;
}) {
  const c = useColors();
  const share = target ? Math.min(1, value / target) : 0;
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(share * 100)}
      style={{ height, borderRadius: radius.pill, backgroundColor: c.sunken, overflow: 'hidden' }}
    >
      <View style={{ width: `${share * 100}%`, height, borderRadius: radius.pill, backgroundColor: color }} />
    </View>
  );
}
