import type { Session, SupabaseClient } from '@supabase/supabase-js';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { AppState as DeviceState, Platform } from 'react-native';
import { create } from 'zustand';
import { liveRecords, sync } from '../state/store';
import { authStorage } from './authStorage';
import { remoteRecords } from './remote';

/** Both are public by design: what a person can reach is decided by the database's row rules. */
const URL_ = process.env.EXPO_PUBLIC_SUPABASE_URL;
const KEY = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export type Provider = 'google' | 'apple' | 'facebook';
export const PROVIDERS: Provider[] = ['google', 'apple', 'facebook'];

export interface AccountState {
  /** 'unavailable' when this build has no account service. */
  status: 'unavailable' | 'loading' | 'signedOut' | 'signedIn';
  email: string | null;
  /** Ways to sign in that are switched on at the service. */
  providers: Provider[];
  saving: 'saved' | 'saving' | 'waiting';
  /** Arrived from a "forgot password" email. */
  mustSetPassword: boolean;
}

export const useAccount = create<AccountState>()(() => ({
  status: URL_ && KEY ? 'loading' : 'unavailable', email: null, providers: [], saving: 'saved', mustSetPassword: false,
}));
const set = useAccount.setState;

let client: SupabaseClient | undefined;
let userId: string | undefined;

/** Call once, after the diary has loaded from the device. */
export async function startAccounts(): Promise<void> {
  if (!URL_ || !KEY || client) return;
  const { createClient } = await import('@supabase/supabase-js');
  client = createClient(URL_, KEY, {
    auth: { flowType: 'pkce', storage: authStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: Platform.OS === 'web' },
  });
  client.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') set({ mustSetPassword: true });
    // The library holds a lock during this callback, so anything that calls it back has to wait a turn.
    setTimeout(() => void follow(session), 0);
  });
  const db = client;
  DeviceState.addEventListener('change', (state) => {
    if (state === 'active') { void db.auth.startAutoRefresh(); void syncNow(); } else void db.auth.stopAutoRefresh();
  });
  void loadProviders();
}

async function loadProviders() {
  try {
    const reply = await fetch(`${URL_}/auth/v1/settings`, { headers: { apikey: KEY! } });
    const { external } = (await reply.json()) as { external: Partial<Record<Provider, boolean>> };
    set({ providers: PROVIDERS.filter((p) => external[p]) });
  } catch {
    // Offline. Email still shows, and the next start tries again.
  }
}

async function follow(session: Session | null) {
  if (!session) {
    if (useAccount.getState().status === 'signedIn') await sync.leave().then(liveRecords.reset);
    userId = undefined;
    set({ status: 'signedOut', email: null, mustSetPassword: false });
    return;
  }
  set({ status: 'signedIn', email: session.user.email ?? null });
  if (userId === session.user.id) return;
  userId = session.user.id;
  await sync.join(userId, remoteRecords(client!));
  await syncNow();
}

let timer: ReturnType<typeof setTimeout> | undefined;
/** Soon after a change, so typing makes one upload and not twenty. */
export function syncSoon(delay = 1500) {
  if (!userId) return;
  set({ saving: useAccount.getState().saving === 'waiting' ? 'waiting' : 'saving' });
  clearTimeout(timer);
  timer = setTimeout(() => void syncNow(), delay);
}

export async function syncNow(): Promise<boolean> {
  if (!userId) return false;
  clearTimeout(timer);
  set({ saving: 'saving' });
  try {
    await sync.sync();
    if (sync.hasUnsaved()) syncSoon();
    else set({ saving: 'saved' });
    return !sync.hasUnsaved();
  } catch {
    set({ saving: 'waiting' });
    clearTimeout(timer);
    timer = setTimeout(() => void syncNow(), 30_000);
    return false;
  }
}

// ---------------------------------------------------------------- What the screens call

export class AccountError extends Error {}

const MESSAGES: Record<string, string> = {
  invalid_credentials: 'That email and password don\'t match an account.',
  user_already_exists: 'There is already an account with this email. Sign in instead.',
  email_exists: 'There is already an account with this email. Sign in instead.',
  weak_password: 'Choose a longer or less common password.',
  same_password: 'Choose a password you haven\'t used here before.',
  email_not_confirmed: 'Confirm your email first. The link is in the email we sent you.',
  email_address_invalid: 'Check the email address.',
  validation_failed: 'Check the email address.',
  over_email_send_rate_limit: 'Too many emails were sent just now. Try again in a while.',
  over_request_rate_limit: 'Too many tries. Wait a few minutes and try again.',
  flow_state_not_found: 'Open the link on the device where you asked for it, or sign in with your password.',
  flow_state_expired: 'That link has expired. Ask for a new one.',
};
const messageFor = (error: { code?: string; name?: string }) =>
  MESSAGES[error.code ?? ''] ?? (error.name === 'AuthRetryableFetchError'
    ? 'The app could not connect. Check your internet connection and try again.'
    : 'That didn\'t work. Try again in a moment.');
function check(error: { code?: string; name?: string } | null | undefined): void {
  if (error) throw new AccountError(messageFor(error));
}

/** Where emails and other sign-in pages send people back to. */
const returnTo = () => Linking.createURL('/account');

/** Returns true when the person still has to press the link in an email. */
export async function signUp(email: string, password: string): Promise<boolean> {
  const { data, error } = await client!.auth.signUp({ email, password, options: { emailRedirectTo: returnTo() } });
  check(error);
  // The service answers like this for an address that is taken, when email confirmation is on.
  if (data.user && !data.user.identities?.length) throw new AccountError(MESSAGES.user_already_exists);
  return !data.session;
}

export async function signIn(email: string, password: string): Promise<void> {
  check((await client!.auth.signInWithPassword({ email, password })).error);
}

export async function signInWith(provider: Provider): Promise<void> {
  const native = Platform.OS !== 'web';
  const redirectTo = returnTo();
  const { data, error } = await client!.auth.signInWithOAuth({ provider, options: { redirectTo, skipBrowserRedirect: native } });
  check(error);
  if (!native || !data.url) return; // A browser is already on its way to the provider.
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type === 'success') await finishFromLink(result.url);
}

/** Finish signing in from a link that opened the app. Browsers do this by themselves. */
export async function finishFromLink(url: string): Promise<void> {
  const { queryParams } = Linking.parse(url);
  if (queryParams?.error_description || queryParams?.error) throw new AccountError(messageFor({ code: String(queryParams.error_code ?? '') }));
  if (typeof queryParams?.code === 'string') check((await client!.auth.exchangeCodeForSession(queryParams.code)).error);
}

export async function sendPasswordReset(email: string): Promise<void> {
  check((await client!.auth.resetPasswordForEmail(email, { redirectTo: returnTo() })).error);
}

export async function setPassword(password: string): Promise<void> {
  check((await client!.auth.updateUser({ password })).error);
  set({ mustSetPassword: false });
}

/** Returns false, and stays signed in, when changes would be lost. */
export async function signOut(evenIfUnsaved = false): Promise<boolean> {
  if (!(await syncNow()) && !evenIfUnsaved) return false;
  clearTimeout(timer);
  // Only this device. Other devices stay signed in.
  await client!.auth.signOut({ scope: 'local' });
  return true;
}

export async function deleteAccount(): Promise<void> {
  const { error } = await client!.rpc('delete_own_account');
  if (error) throw new AccountError('Your account was not deleted. Check your internet connection and try again.');
  clearTimeout(timer);
  await client!.auth.signOut({ scope: 'local' });
}
