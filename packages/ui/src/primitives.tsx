import { useState, type ReactNode } from 'react';
import {
  Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { font, radius, space, useColors, useIsWide } from './theme';

const variants = {
  title: { fontSize: 28, lineHeight: 34, fontFamily: font.black, letterSpacing: -0.4 },
  heading: { fontSize: 18, lineHeight: 24, fontFamily: font.black },
  body: { fontSize: 15, lineHeight: 22, fontFamily: font.regular },
  small: { fontSize: 13, lineHeight: 18, fontFamily: font.regular },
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
        bold && !heading && { fontFamily: font.semibold },
        style,
      ]}
      {...rest}
    />
  );
}

/** `kind="label"` is the inked frame of a nutrition label. Use it once per screen, for the main panel. */
export function Card({ children, style, kind = 'plain' }: { children: ReactNode; style?: StyleProp<ViewStyle>; kind?: 'plain' | 'label' }) {
  const c = useColors();
  return (
    <View
      style={[
        styles.card, { backgroundColor: c.surface, borderColor: c.border },
        kind === 'label' && { borderColor: c.text, borderWidth: 2, borderRadius: 4 }, style,
      ]}
    >
      {children}
    </View>
  );
}

/** The heavy and light bars that divide a nutrition label. */
export function Rule({ weight = 'light' }: { weight?: 'heavy' | 'medium' | 'light' }) {
  const c = useColors();
  return <View style={{ height: { heavy: 10, medium: 5, light: 1 }[weight], backgroundColor: c.text }} />;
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
  const fg = { primary: c.onAccent, secondary: c.text, quiet: c.accentText, danger: c.danger }[kind];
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
      <Text style={{ color: fg, fontSize: 15, fontFamily: font.semibold }}>{label}</Text>
    </Pressable>
  );
}

export function Field({
  label, hideLabel, hint, error, suffix, style, onFocus, onBlur, ...input
}: TextInputProps & {
  label: string;
  /** For table cells, where a column heading already shows it. */
  hideLabel?: boolean;
  hint?: string; error?: string; suffix?: string;
}) {
  const c = useColors();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: space.xs, flexGrow: 1 }}>
      {hideLabel ? null : <Txt variant="small" bold>{label}</Txt>}
      <View style={[styles.input, { borderColor: error ? c.danger : focused ? c.text : c.border, backgroundColor: c.surface },
        // A second ring instead of a thicker border, so nothing shifts on focus.
        focused && { boxShadow: `0 0 0 1px ${error ? c.danger : c.text}` }]}>
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={c.textMuted}
          onFocus={(e) => { setFocused(true); onFocus?.(e); }}
          onBlur={(e) => { setFocused(false); onBlur?.(e); }}
          style={[noOutline, { flex: 1, minWidth: 0, color: c.text, fontFamily: font.regular, fontSize: 16, paddingVertical: 10 }, style]}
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

const SCALE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

/** A 1 to 10 rating. Pressing the chosen number again clears it. */
export function Rating({ label, value, onChange }: { label: string; value: number | undefined; onChange: (value: number | undefined) => void }) {
  const c = useColors();
  return (
    <View style={{ gap: space.sm }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Txt variant="small" bold>{label}</Txt>
        <Txt variant="small" muted>{value ? `${value} of 10` : 'Not rated'}</Txt>
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel={`${label}, 1 to 10`} style={{ flexDirection: 'row', gap: 3, maxWidth: 440 }}>
        {SCALE.map((n) => {
          const on = value !== undefined && n <= value;
          return (
            <Pressable
              key={n}
              accessibilityRole="radio"
              accessibilityLabel={`${n} of 10`}
              accessibilityState={{ checked: n === value }}
              aria-checked={n === value}
              onPress={() => onChange(n === value ? undefined : n)}
              style={{ flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm, backgroundColor: on ? c.accent : c.sunken }}
            >
              <Txt variant="small" bold color={on ? c.onAccent : c.text}>{n}</Txt>
            </Pressable>
          );
        })}
      </View>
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

/** Browsers only: the frame around the input shows focus instead. */
const noOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as TextStyle) : null;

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
