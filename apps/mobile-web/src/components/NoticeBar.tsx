import { Button, radius, Txt, useColors } from '@countable/ui';
import { useEffect } from 'react';
import { View } from 'react-native';
import { useApp } from '../state/store';

export function NoticeBar() {
  const c = useColors();
  const notice = useApp((s) => s.notice);
  const saveFailed = useApp((s) => s.saveFailed);
  const notify = useApp((s) => s.notify);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => notify(null), notice.undo ? 7000 : 2500);
    return () => clearTimeout(timer);
  }, [notice, notify]);
  if (!notice && !saveFailed) return null;
  return (
    <View style={{ position: 'absolute', bottom: 84, left: 16, right: 16, alignItems: 'center', pointerEvents: 'box-none' }}>
      <View
        accessibilityLiveRegion="polite"
        style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.text, borderRadius: radius.md, paddingLeft: 16, paddingRight: 8, minHeight: 52, maxWidth: 480 }}
      >
        <Txt color={c.bg} style={{ flexShrink: 1, paddingVertical: 8 }}>
          {saveFailed ? 'Your latest changes could not be saved on this device. Free up some space, then make any change to try again.' : notice!.text}
        </Txt>
        {!saveFailed && notice?.undo ? (
          <Button label="Undo" kind="secondary" onPress={() => { notice.undo!(); notify(null); }} />
        ) : <View style={{ width: 8 }} />}
      </View>
    </View>
  );
}
