import type { ReactNode } from 'react';
import {
  Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { radius, space, useColors, useIsWide } from './theme';

const variants = {
  title: { fontSize: 26, lineHeight: 32, fontWeight: '700' },
  heading: { fontSize: 17, lineHeight: 24, fontWeight: '600' },
  body: { fontSize: 15, lineHeight: 22 },
  small: { fontSize: 13, lineHeight: 18 },
} satisfies Record<string, TextStyle>;

export function Txt({
  variant = 'body', muted, bold, color, style, ...rest
}: TextProps & { variant?: keyof typeof variants; muted?: boolean; bold?: boolean; color?: string }) {
  const c = useColors();
  const heading = variant === 'title' || variant === 'heading';
  return (
    <Text
      accessibilityRole={heading ? 'header' : undefined}
      style={[
        variants[variant],
        { color: color ?? (muted ? c.textMuted : c.text), fontVariant: ['tabular-nums'] },
        bold && { fontWeight: '600' },
        style,
      ]}
      {...rest}
    />
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }, style]}>{children}</View>
  );
}

export function Button({
  label, onPress, kind = 'primary', disabled, style, accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'quiet' | 'danger';
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const c = useColors();
  const bg = { primary: c.accent, secondary: c.accentSoft, quiet: 'transparent', danger: 'transparent' }[kind];
  const fg = { primary: c.onAccent, secondary: c.text, quiet: c.accent, danger: c.danger }[kind];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button, { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.75 : 1 }, style,
      ]}
    >
      <Text style={{ color: fg, fontSize: 15, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

export function Field({
  label, hint, error, suffix, style, ...input
}: TextInputProps & { label: string; hint?: string; error?: string; suffix?: string }) {
  const c = useColors();
  return (
    <View style={{ gap: space.xs, flexGrow: 1 }}>
      <Txt variant="small" bold>{label}</Txt>
      <View style={[styles.input, { borderColor: error ? c.danger : c.border, backgroundColor: c.surface }]}>
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={c.textMuted}
          style={[{ flex: 1, minWidth: 0, color: c.text, fontSize: 16, paddingVertical: 10 }, style]}
          {...input}
        />
        {suffix ? <Txt variant="small" muted>{suffix}</Txt> : null}
      </View>
      {error ? <Txt variant="small" color={c.danger}>{error}</Txt> : hint ? <Txt variant="small" muted>{hint}</Txt> : null}
    </View>
  );
}

/** One choice from a few. */
export function Choice<T extends string>({
  label, options, value, onChange,
}: {
  label: string;
  options: readonly { value: T; label: string; detail?: string }[];
  value: T | undefined;
  onChange: (value: T) => void;
}) {
  const c = useColors();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.choices}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            aria-checked={on}
            onPress={() => onChange(o.value)}
            style={[
              styles.choice,
              { borderColor: on ? c.accent : c.border, backgroundColor: on ? c.accentSoft : c.surface },
              o.detail ? { width: '100%' } : null,
            ]}
          >
            <Txt bold={on}>{o.label}</Txt>
            {o.detail ? <Txt variant="small" muted>{o.detail}</Txt> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** Scrolling page body with a readable width on desktop. */
export function Screen({ children, maxWidth = 1080 }: { children: ReactNode; maxWidth?: number }) {
  const c = useColors();
  const wide = useIsWide();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={{ padding: wide ? space.xxl : space.lg, paddingBottom: 48, alignItems: 'center' }}
      keyboardShouldPersistTaps="handled"
    >
      <View style={{ width: '100%', maxWidth, gap: space.lg }}>{children}</View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.md, borderWidth: 1, padding: space.lg, gap: space.md },
  button: {
    minHeight: 44, paddingHorizontal: space.lg, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center',
  },
  input: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm, borderWidth: 1, borderRadius: radius.sm,
    paddingHorizontal: space.md, minHeight: 44,
  },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  choice: { borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: space.md, paddingVertical: 10, minHeight: 44, justifyContent: 'center' },
});
