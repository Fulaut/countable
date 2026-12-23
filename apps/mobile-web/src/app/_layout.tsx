import { Button, ColorModeContext, Txt, useColors, useIsDark } from '@countable/ui';
import { Archivo_400Regular } from '@expo-google-fonts/archivo/400Regular';
import { Archivo_600SemiBold } from '@expo-google-fonts/archivo/600SemiBold';
import { Archivo_800ExtraBold } from '@expo-google-fonts/archivo/800ExtraBold';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState, View } from 'react-native';
import { NoticeBar } from '../components/NoticeBar';
import { warmUpFoods } from '../services';
import { storageIsTemporary } from '../state/kv';
import { startAccounts, syncSoon } from '../account/session';
import { onSaved, useApp } from '../state/store';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const mode = useApp((s) => s.colorMode);
  return <ColorModeContext value={mode}><App /></ColorModeContext>;
}

function App() {
  const c = useColors();
  const dark = useIsDark();
  const status = useApp((s) => s.status);
  const load = useApp((s) => s.load);
  const refresh = useApp((s) => s.refresh);
  const onboarded = useApp((s) => s.goal !== null);

  const notify = useApp((s) => s.notify);
  const [fontsLoaded, fontError] = useFonts({ Archivo_400Regular, Archivo_600SemiBold, Archivo_800ExtraBold });
  // A missing font falls back to the system one; it must not block the app.
  const waiting = status === 'loading' || (!fontsLoaded && !fontError);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (!waiting) void SplashScreen.hideAsync(); }, [waiting]);
  useEffect(() => {
    if (status === 'ready' && storageIsTemporary) notify({ text: 'This browser blocks storage, so what you enter is lost when you close the page.' });
  }, [status, notify]);
  useEffect(() => {
    if (status !== 'ready') return;
    onSaved(syncSoon);
    void startAccounts();
  }, [status]);
  useEffect(() => {
    if (!onboarded) return;
    const timer = setTimeout(warmUpFoods, 800);
    return () => clearTimeout(timer);
  }, [onboarded]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => { if (next === 'active') void refresh(); });
    return () => sub.remove();
  }, [refresh]);

  if (waiting) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
  if (status === 'failed') {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 }}>
        <Txt variant="heading">Your diary could not be opened</Txt>
        <Txt muted style={{ textAlign: 'center', maxWidth: 420 }}>
          Nothing has been changed or deleted. In a private browser window, storage may be turned off.
        </Txt>
        <Button label="Try again" onPress={() => void load()} />
      </View>
    );
  }

  const base = dark ? DarkTheme : DefaultTheme;
  return (
    <ThemeProvider value={{ ...base, colors: { ...base.colors, background: c.bg, card: c.surface, text: c.text, border: c.border, primary: c.accent } }}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false }}>
        {/* Sends new people to onboarding by itself. A guard here would send them to the account screen. */}
        <Stack.Screen name="(tabs)" />
        <Stack.Protected guard={onboarded}>
          <Stack.Screen name="checkout" />
          <Stack.Screen name="add" options={{ presentation: 'modal' }} />
          <Stack.Screen name="entry" options={{ presentation: 'modal' }} />
          <Stack.Screen name="scan" options={{ presentation: 'modal' }} />
          <Stack.Screen name="custom-food" options={{ presentation: 'modal' }} />
          <Stack.Screen name="workout" options={{ presentation: 'modal' }} />
        </Stack.Protected>
        <Stack.Protected guard={!onboarded}>
          <Stack.Screen name="onboarding" />
        </Stack.Protected>
        <Stack.Screen name="account" options={{ presentation: 'modal' }} />
      </Stack>
      <NoticeBar />
    </ThemeProvider>
  );
}
