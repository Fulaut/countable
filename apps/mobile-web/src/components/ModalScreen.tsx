import { Button, Screen, Txt, useColors } from '@countable/ui';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

export function ModalScreen({ title, children, maxWidth, closeLabel = 'Cancel' }: { title: string; children: ReactNode; maxWidth?: number; closeLabel?: string }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <Screen maxWidth={maxWidth}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <Txt variant="title" style={{ flexShrink: 1 }}>{title}</Txt>
          <Button label={closeLabel} kind="quiet" onPress={close} />
        </View>
        {children}
      </Screen>
    </View>
  );
}
