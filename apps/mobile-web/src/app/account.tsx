import { Button, Card, Choice, Field, Txt, useColors } from '@countable/ui';
import * as Linking from 'expo-linking';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import {
  AccountError, deleteAccount, finishFromLink, PROVIDERS, sendPasswordReset, setPassword, signIn, signInWith, signOut, signUp, useAccount,
} from '../account/session';
import { close, ModalScreen } from '../components/ModalScreen';
import { ProviderButton } from '../components/ProviderButton';
import { useApp } from '../state/store';

const MODES = [{ value: 'create', label: 'Create account' }, { value: 'signIn', label: 'Sign in' }] as const;
const MIN_PASSWORD = 8;

/** Runs one request at a time and keeps its error for the screen. */
function useRequest() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(e instanceof AccountError ? e.message : 'That didn\'t work. Try again in a moment.');
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run };
}

export default function AccountScreen() {
  const status = useAccount((s) => s.status);
  const mustSetPassword = useAccount((s) => s.mustSetPassword);
  const link = Linking.useLinkingURL();
  const { error, run } = useRequest();
  // On phones, links in emails open the app here.
  useEffect(() => {
    if (Platform.OS !== 'web' && link && status === 'signedOut') void run(() => finishFromLink(link));
    // Once per link; `run` is new on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [link, status === 'signedOut']);

  return (
    <ModalScreen title="Account" maxWidth={440} closeLabel="Close">
      {error ? <Problem>{error}</Problem> : null}
      {status === 'loading' ? <Txt muted>Checking your account…</Txt>
        : mustSetPassword ? <NewPassword />
          : status === 'signedIn' ? <SignedIn />
            : <SignInForm available={status !== 'unavailable'} />}
    </ModalScreen>
  );
}

function Problem({ children }: { children: string }) {
  const c = useColors();
  return <Txt color={c.danger} accessibilityRole="alert">{children}</Txt>;
}

function SignInForm({ available }: { available: boolean }) {
  const switchedOn = useAccount((s) => s.providers);
  const [mode, setMode] = useState<'create' | 'signIn'>('create');
  const [email, setEmail] = useState('');
  const [password, setPasswordText] = useState('');
  const [sent, setSent] = useState<'confirm' | 'reset' | null>(null);
  const { busy, error, run } = useRequest();

  const address = email.trim();
  const emailOk = /^\S+@\S+\.\S+$/.test(address);
  const short = mode === 'create' && password.length > 0 && password.length < MIN_PASSWORD;
  const ready = available && !busy && emailOk && password.length >= (mode === 'create' ? MIN_PASSWORD : 1);
  const submit = () => run(async () => {
    if (mode === 'signIn') await signIn(address, password);
    else if (await signUp(address, password)) setSent('confirm');
  });
  // Without an account service, show what will be here instead of an empty page.
  const providers = available ? switchedOn : PROVIDERS;

  if (sent) {
    return (
      <Card>
        <Txt variant="heading">Check your email</Txt>
        <Txt>{sent === 'confirm' ? `We sent a link to ${address}. Press it to finish creating your account.` : `If ${address} has an account, a link to set a new password is on its way.`}</Txt>
        <Button label="Back to sign in" kind="secondary" onPress={() => { setSent(null); setMode('signIn'); }} />
      </Card>
    );
  }
  return (
    <Card>
      <Txt muted>
        {available
          ? 'Keep your diary, workouts and lists safe, and use them on all your devices. What you have already logged here comes with you.'
          : 'Accounts are not switched on in this version yet. This is how signing up will look.'}
      </Txt>
      {providers.length ? <View style={{ gap: 8 }}>{providers.map((p) => <ProviderButton key={p} provider={p} disabled={!available || busy} onPress={() => void run(() => signInWith(p))} />)}</View> : null}
      <Choice label="Create an account or sign in" options={MODES} value={mode} onChange={setMode} />
      <Field label="Email" value={email} onChangeText={setEmail} editable={available} keyboardType="email-address" autoCapitalize="none" autoComplete="email" autoCorrect={false} />
      <Field label="Password" value={password} onChangeText={setPasswordText} editable={available} secureTextEntry autoCapitalize="none"
        autoComplete={mode === 'create' ? 'new-password' : 'current-password'} onSubmitEditing={() => { if (ready) void submit(); }}
        hint={mode === 'create' ? `At least ${MIN_PASSWORD} characters.` : undefined} error={short ? `Use at least ${MIN_PASSWORD} characters.` : undefined} />
      {error ? <Problem>{error}</Problem> : null}
      <Button label={mode === 'create' ? 'Create account' : 'Sign in'} accessibilityLabel={mode === 'create' ? 'Create account with email' : 'Sign in with email'} disabled={!ready} onPress={() => void submit()} />
      {mode === 'signIn' ? (
        <Button label="Forgot your password?" kind="quiet" disabled={!available || busy || !emailOk}
          onPress={() => void run(async () => { await sendPasswordReset(address); setSent('reset'); })} />
      ) : null}
    </Card>
  );
}

function NewPassword() {
  const [password, setText] = useState('');
  const { busy, error, run } = useRequest();
  const ok = password.length >= MIN_PASSWORD;
  return (
    <Card>
      <Txt variant="heading">Choose a new password</Txt>
      <Field label="New password" value={password} onChangeText={setText} secureTextEntry autoCapitalize="none" autoComplete="new-password" hint={`At least ${MIN_PASSWORD} characters.`} />
      {error ? <Problem>{error}</Problem> : null}
      <Button label="Save password" disabled={!ok || busy} onPress={() => void run(() => setPassword(password))} />
    </Card>
  );
}

const SAVING = {
  saved: 'Everything is saved to your account.',
  saving: 'Saving to your account…',
  waiting: 'Some changes are only on this device. They will be saved when you are back online.',
} as const;

function SignedIn() {
  const email = useAccount((s) => s.email);
  const saving = useAccount((s) => s.saving);
  const onboarded = useApp((s) => s.goal !== null);
  const [asking, setAsking] = useState<'unsaved' | 'delete' | null>(null);
  const { busy, error, run } = useRequest();
  return (
    <>
      <Card>
        <Txt variant="heading">{email ?? 'Signed in'}</Txt>
        <Txt muted accessibilityLiveRegion="polite">{SAVING[saving]}</Txt>
        <Button label={onboarded ? 'Go to your diary' : 'Continue'} onPress={close} />
        {asking === 'unsaved' ? (
          <View style={{ gap: 8 }}>
            <Txt>Some changes haven't reached your account. If you sign out now, they are lost.</Txt>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Button label="Sign out and lose them" kind="danger" disabled={busy} onPress={() => void run(async () => { await signOut(true); setAsking(null); })} />
              <Button label="Stay signed in" kind="secondary" onPress={() => setAsking(null)} />
            </View>
          </View>
        ) : <Button label="Sign out" kind="secondary" disabled={busy} onPress={() => void run(async () => { if (!(await signOut())) setAsking('unsaved'); })} />}
        <Txt variant="small" muted>Signing out takes your diary off this device. It stays in your account.</Txt>
        {error ? <Problem>{error}</Problem> : null}
      </Card>
      <Card>
        <Txt variant="heading">Delete account</Txt>
        <Txt muted>This deletes your account and everything in it, on all devices. It can't be undone.</Txt>
        {asking === 'delete' ? (
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Button label="Delete it all" kind="danger" disabled={busy} onPress={() => void run(deleteAccount)} />
            <Button label="Keep my account" kind="secondary" onPress={() => setAsking(null)} />
          </View>
        ) : <Button label="Delete account" kind="danger" onPress={() => setAsking('delete')} />}
      </Card>
    </>
  );
}
