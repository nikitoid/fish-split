import type { Auth, Unsubscribe, User } from 'firebase/auth';
import { getFirebaseServices, isFirebaseConfigured } from './firebaseConfig';

export const DEFAULT_AUTH_TIMEOUT_MS = 8000;

export interface AuthUserInfo {
  uid: string;
  isAnonymous: boolean;
  displayName: string | null;
  email: string | null;
}

export class TimeoutError extends Error {
  readonly timeoutMs: number;

  constructor(operationName: string, timeoutMs: number) {
    super(`Таймаут операции «${operationName}» (${timeoutMs} мс)`);
    this.name = 'TimeoutError';
    this.timeoutMs = timeoutMs;
  }
}

/** Races a promise against a timeout and clears the timer on completion. */
export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  operationName = 'network',
): Promise<T> {
  let timerId: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timerId = setTimeout(() => {
      reject(new TimeoutError(operationName, timeoutMs));
    }, timeoutMs);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timerId !== undefined) {
      clearTimeout(timerId);
    }
  }
}

/** Converts a Firebase User into a serializable AuthUserInfo object. */
export function toAuthUserInfo(user: User | null): AuthUserInfo | null {
  if (!user) {
    return null;
  }
  return {
    uid: user.uid,
    isAnonymous: Boolean(user.isAnonymous),
    displayName: user.displayName ?? null,
    email: user.email ?? null,
  };
}

async function resolveAuth(auth?: Auth | null): Promise<Auth | null> {
  if (auth !== undefined) {
    return auth;
  }
  return (await getFirebaseServices())?.auth ?? null;
}

export interface AuthCallOptions {
  auth?: Auth | null;
  timeoutMs?: number;
}

/**
 * Ensures an authenticated Firebase user (existing or anonymous) with a Lie-Fi timeout.
 * Returns null if Firebase is unconfigured, offline, or the request times out/fails.
 */
export async function ensureAuthWithTimeout(
  options: AuthCallOptions = {},
): Promise<AuthUserInfo | null> {
  const auth = await resolveAuth(options.auth);
  if (!auth) {
    return null;
  }

  if (auth.currentUser) {
    return toAuthUserInfo(auth.currentUser);
  }

  const timeoutMs = options.timeoutMs ?? DEFAULT_AUTH_TIMEOUT_MS;
  try {
    const { signInAnonymously } = await import('firebase/auth');
    const credential = await withTimeout(
      signInAnonymously(auth),
      timeoutMs,
      'signInAnonymously',
    );
    return toAuthUserInfo(credential.user);
  } catch {
    return null;
  }
}

export const ensureAnonymousAuth = ensureAuthWithTimeout;

/** Links the current anonymous user to Google, or signs in directly with Google. */
export async function linkOrSignInWithGoogle(
  options: AuthCallOptions = {},
): Promise<AuthUserInfo> {
  const auth = await resolveAuth(options.auth);
  if (!auth) {
    throw new Error('Firebase не настроен');
  }

  const { GoogleAuthProvider, linkWithPopup, signInWithCredential, signInWithPopup } =
    await import('firebase/auth');

  const timeoutMs = options.timeoutMs ?? DEFAULT_AUTH_TIMEOUT_MS;
  const provider = new GoogleAuthProvider();
  const currentUser = auth.currentUser;

  if (currentUser && currentUser.isAnonymous) {
    try {
      const linked = await withTimeout(
        linkWithPopup(currentUser, provider),
        timeoutMs,
        'linkWithPopup',
      );
      const info = toAuthUserInfo(linked.user);
      if (!info) {
        throw new Error('Не удалось получить профиль пользователя');
      }
      return info;
    } catch (error) {
      const code = (error as { code?: string } | null)?.code;
      if (code === 'auth/credential-already-in-use') {
        const credential = GoogleAuthProvider.credentialFromError(
          error as Parameters<typeof GoogleAuthProvider.credentialFromError>[0],
        );
        const result = credential
          ? await withTimeout(
              signInWithCredential(auth, credential),
              timeoutMs,
              'signInWithCredential',
            )
          : await withTimeout(
              signInWithPopup(auth, provider),
              timeoutMs,
              'signInWithPopup',
            );
        const info = toAuthUserInfo(result.user);
        if (!info) {
          throw new Error('Не удалось выполнить вход через Google');
        }
        return info;
      }
      throw error;
    }
  }

  const result = await withTimeout(
    signInWithPopup(auth, provider),
    timeoutMs,
    'signInWithPopup',
  );
  const info = toAuthUserInfo(result.user);
  if (!info) {
    throw new Error('Не удалось выполнить вход через Google');
  }
  return info;
}

export const signInWithGoogle = linkOrSignInWithGoogle;

/** Signs out the current Firebase user if Auth is available. */
export async function signOutUser(options: AuthCallOptions = {}): Promise<void> {
  const auth = await resolveAuth(options.auth);
  if (!auth) {
    return;
  }
  const { signOut } = await import('firebase/auth');
  const timeoutMs = options.timeoutMs ?? DEFAULT_AUTH_TIMEOUT_MS;
  await withTimeout(signOut(auth), timeoutMs, 'signOut');
}

/** Subscribes to Firebase Auth state changes, returning an unsubscribe callback. */
export function subscribeAuthState(
  callback: (user: AuthUserInfo | null) => void,
  auth?: Auth | null,
): Unsubscribe {
  if (auth === null || (auth === undefined && !isFirebaseConfigured())) {
    callback(null);
    return () => {};
  }

  let unsubscribed = false;
  let innerUnsub: Unsubscribe | null = null;

  void (async () => {
    const resolvedAuth = await resolveAuth(auth);
    if (unsubscribed) {
      return;
    }
    if (!resolvedAuth) {
      callback(null);
      return;
    }

    const { onAuthStateChanged } = await import('firebase/auth');
    if (unsubscribed) {
      return;
    }

    innerUnsub = onAuthStateChanged(resolvedAuth, (user) => {
      if (!unsubscribed) {
        callback(toAuthUserInfo(user));
      }
    });
  })();

  return () => {
    unsubscribed = true;
    innerUnsub?.();
    innerUnsub = null;
  };
}
