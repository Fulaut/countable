import type { CravingSwap } from '@countable/shared';
import { Button, Txt, radius, space, useColors } from '@countable/ui';
import { View } from 'react-native';

export interface CravingActions {
  onSwap: (swap: CravingSwap) => void;
  onKeep: (itemId: string) => void;
  onRemove: (itemId: string) => void;
}

/** Offers a swap once, with keeping the item as an equal choice. */
export function CravingNote({ swap, onSwap, onKeep, onRemove }: { swap: CravingSwap } & CravingActions) {
  const c = useColors();
  return (
    <View style={{ backgroundColor: c.sunken, borderRadius: radius.sm, padding: space.md, gap: space.sm }}>
      <Txt variant="small" muted>You wanted a second look at {swap.matchedCraving}.</Txt>
      <View>
        <Txt bold>Try {swap.suggestion} instead?</Txt>
        <Txt variant="small" muted>{swap.reason}</Txt>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        <Button label="Swap it" onPress={() => onSwap(swap)} />
        <Button label="Keep it" kind="secondary" onPress={() => onKeep(swap.itemId)} />
        <Button label="Take it off" kind="quiet" onPress={() => onRemove(swap.itemId)} />
      </View>
    </View>
  );
}
