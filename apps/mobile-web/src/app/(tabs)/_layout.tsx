import { radius, Txt, useColors, useIsWide } from '@countable/ui';
import { TabList, Tabs, TabSlot, TabTrigger, type TabTriggerSlotProps } from 'expo-router/ui';
import { Redirect } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from '../../components/icons';
import { useApp } from '../../state/store';

const TABS = [
  { name: 'index', href: '/', label: 'Diary', icon: 'diary' },
  { name: 'plan', href: '/plan', label: 'Plan', icon: 'plan' },
  { name: 'shopping', href: '/shopping', label: 'Groceries', icon: 'shopping' },
  { name: 'workouts', href: '/workouts', label: 'Workouts', icon: 'workouts' },
  { name: 'nutrients', href: '/nutrients', label: 'Nutrients', icon: 'nutrients' },
  { name: 'progress', href: '/progress', label: 'Progress', icon: 'progress' },
  { name: 'settings', href: '/settings', label: 'Settings', icon: 'settings' },
] as const satisfies readonly { name: string; href: string; label: string; icon: IconName }[];

/** The phone bar holds five. These two open from the diary, but their routes still need a trigger here. */
const NOT_ON_PHONES = new Set(['settings', 'workouts']);

/** Side navigation on desktop, bottom bar on phones. */
export default function TabsLayout() {
  const c = useColors();
  const wide = useIsWide();
  const insets = useSafeAreaInsets();
  const onboarded = useApp((s) => s.goal !== null);
  if (!onboarded) return <Redirect href="/onboarding" />;
  return (
    <Tabs style={{ flex: 1, flexDirection: wide ? 'row-reverse' : 'column', backgroundColor: c.bg, paddingTop: insets.top }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <TabSlot style={{ flex: 1 }} />
      </View>
      <TabList
        style={wide
          ? { width: 220, flexDirection: 'column', justifyContent: 'flex-start', gap: 4, padding: 16, paddingTop: 88, borderRightWidth: 1, borderColor: c.border, backgroundColor: c.surface }
          : { flexDirection: 'row', justifyContent: 'space-around', borderTopWidth: 1, borderColor: c.border, backgroundColor: c.surface, paddingTop: 4, paddingBottom: Math.max(insets.bottom, 6), paddingHorizontal: 4 }}
      >
        {TABS.map((t) => (
          <TabTrigger key={t.name} name={t.name} href={t.href} asChild>
            <NavItem label={t.label} icon={t.icon} wide={wide} hidden={!wide && NOT_ON_PHONES.has(t.name)} />
          </TabTrigger>
        ))}
      </TabList>
      {wide ? (
        <Txt variant="title" style={{ position: 'absolute', left: 28, top: insets.top + 28 }}>Countable</Txt>
      ) : null}
    </Tabs>
  );
}

function NavItem({ label, icon, wide, hidden, isFocused, style: _style, ...props }: Omit<TabTriggerSlotProps, 'ref'> & { label: string; icon: IconName; wide: boolean; hidden: boolean }) {
  const c = useColors();
  const color = isFocused ? c.accentText : c.textMuted;
  return (
    <Pressable
      {...props}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!isFocused }}
      style={hidden ? { display: 'none' } : wide
        ? { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, paddingHorizontal: 12, borderRadius: radius.sm, backgroundColor: isFocused ? c.accentSoft : 'transparent' }
        : { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, minHeight: 48 }}
    >
      <Icon name={icon} color={color} />
      <Txt variant={wide ? 'body' : 'small'} color={isFocused ? c.text : c.textMuted} bold={isFocused} style={wide ? undefined : { fontSize: 12 }}>{label}</Txt>
    </Pressable>
  );
}
