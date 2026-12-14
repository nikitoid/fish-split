import type { Auth } from 'firebase/auth';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { waitFor } from '@testing-library/react';

const mocks = vi.hoisted(() => {
  const credentialFromError = vi.fn();
  class MockGoogleAuthProvider {
    static credentialFromError = credentialFromError;
  }

  return {
    credentialFromError,
    MockGoogleAuthProvider,
    signInAnonymously: vi.fn(),
    linkWithPopup: vi.fn(),
    signInWithPopup: vi.fn(),
    signInWithCredential: vi.fn(),
    signOut: vi.fn(),
    onAuthStateChanged: vi.fn(),
  };
});

vi.mock('firebase/auth', () => ({
  GoogleAuthProvider: mocks.MockGoogleAuthProvider,
  signInAnonymously: mocks.signInAnonymously,
  linkWithPopup: mocks.linkWithPopup,
  signInWithPopup: mocks.signInWithPopup,
  signInWithCredential: mocks.signInWithCredential,
  signOut: mocks.signOut,
  onAuthStateChanged: mocks.onAuthStateChanged,
}));

import {
  ensureAuthWithTimeout,
  linkOrSignInWithGoogle,
  signOutUser,
  subscribeAuthState,
} from '../../sync/authService';

function createMockAuth(currentUser: Record<string, unknown> | null = null): Auth {
  return { currentUser } as unknown as Auth;
}

describe('authService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns existing currentUser without calling signInAnonymously', async () => {
    const existingUser = {
      uid: 'uid-existing',
      isAnonymous: true,
      displayName: null,
      email: null,
    };
    const auth = createMockAuth(existingUser);

    const user = await ensureAuthWithTimeout({ auth, timeoutMs: 100 });

    expect(user).toEqual({
      uid: 'uid-existing',
      isAnonymous: true,
      displayName: null,
      email: null,
    });
    expect(mocks.signInAnonymously).not.toHaveBeenCalled();
  });

  it('signs in anonymously when currentUser is null and network is available', async () => {
    const auth = createMockAuth(null);
    mocks.signInAnonymously.mockResolvedValue({
      user: {
        uid: 'anon-123',
        isAnonymous: true,
        displayName: null,
        email: null,
      },
    });

    const user = await ensureAuthWithTimeout({ auth, timeoutMs: 100 });

    expect(mocks.signInAnonymously).toHaveBeenCalledWith(auth);
    expect(user).toEqual({
      uid: 'anon-123',
      isAnonymous: true,
      displayName: null,
      email: null,
    });
  });

  it('returns null promptly on Lie-Fi hang instead of blocking UI', async () => {
    const auth = createMockAuth(null);
    mocks.signInAnonymously.mockImplementation(() => new Promise(() => {}));

    const start = Date.now();
    const user = await ensureAuthWithTimeout({ auth, timeoutMs: 30 });
    const elapsed = Date.now() - start;

    expect(user).toBeNull();
    expect(elapsed).toBeLessThan(500);
  });

  it('links an anonymous user with Google via linkWithPopup', async () => {
    const currentUser = { uid: 'anon-1', isAnonymous: true };
    const auth = createMockAuth(currentUser);
    mocks.linkWithPopup.mockResolvedValue({
      user: {
        uid: 'anon-1',
        isAnonymous: false,
        displayName: 'Иван Рыбак',
        email: 'ivan@example.com',
      },
    });

    const user = await linkOrSignInWithGoogle({ auth, timeoutMs: 100 });

    expect(mocks.linkWithPopup).toHaveBeenCalledTimes(1);
    expect(mocks.linkWithPopup.mock.calls[0][0]).toBe(currentUser);
    expect(mocks.linkWithPopup.mock.calls[0][1]).toBeInstanceOf(mocks.MockGoogleAuthProvider);
    expect(user).toEqual({
      uid: 'anon-1',
      isAnonymous: false,
      displayName: 'Иван Рыбак',
      email: 'ivan@example.com',
    });
  });

  it('falls back to signInWithCredential when linkWithPopup fails with auth/credential-already-in-use', async () => {
    const currentUser = { uid: 'anon-1', isAnonymous: true };
    const auth = createMockAuth(currentUser);
    const linkError = { code: 'auth/credential-already-in-use' };
    const fakeCredential = { providerId: 'google.com' };

    mocks.linkWithPopup.mockRejectedValue(linkError);
    mocks.credentialFromError.mockReturnValue(fakeCredential);
    mocks.signInWithCredential.mockResolvedValue({
      user: {
        uid: 'google-uid-99',
        isAnonymous: false,
        displayName: 'Иван Рыбак',
        email: 'ivan@example.com',
      },
    });

    const user = await linkOrSignInWithGoogle({ auth, timeoutMs: 100 });

    expect(mocks.credentialFromError).toHaveBeenCalledWith(linkError);
    expect(mocks.signInWithCredential).toHaveBeenCalledWith(auth, fakeCredential);
    expect(user).toEqual({
      uid: 'google-uid-99',
      isAnonymous: false,
      displayName: 'Иван Рыбак',
      email: 'ivan@example.com',
    });
  });

  it('calls signInWithPopup directly when there is no anonymous user', async () => {
    const auth = createMockAuth(null);
    mocks.signInWithPopup.mockResolvedValue({
      user: {
        uid: 'google-uid-42',
        isAnonymous: false,
        displayName: 'Пётр',
        email: 'petr@example.com',
      },
    });

    const user = await linkOrSignInWithGoogle({ auth, timeoutMs: 100 });

    expect(mocks.signInWithPopup).toHaveBeenCalledTimes(1);
    expect(mocks.linkWithPopup).not.toHaveBeenCalled();
    expect(user.uid).toBe('google-uid-42');
  });

  it('signs out cleanly via signOutUser', async () => {
    const auth = createMockAuth({ uid: 'google-uid-42', isAnonymous: false });
    mocks.signOut.mockResolvedValue(undefined);

    await signOutUser({ auth, timeoutMs: 100 });
    expect(mocks.signOut).toHaveBeenCalledWith(auth);

    await expect(signOutUser({ auth: null })).resolves.toBeUndefined();
  });

  it('subscribeAuthState emits null without subscribing to Firebase when auth is null', () => {
    const callback = vi.fn();

    const unsubscribe = subscribeAuthState(callback, null);

    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenCalledWith(null);
    expect(mocks.onAuthStateChanged).not.toHaveBeenCalled();
    expect(() => unsubscribe()).not.toThrow();
  });

  it('subscribeAuthState forwards AuthUserInfo and supports immediate or delayed unsubscribe', async () => {
    const innerUnsub = vi.fn();
    mocks.onAuthStateChanged.mockImplementation(() => innerUnsub);

    const auth = createMockAuth(null);
    const callback = vi.fn();
    const unsubscribe = subscribeAuthState(callback, auth);

    await waitFor(() => {
      expect(mocks.onAuthStateChanged).toHaveBeenCalledWith(auth, expect.any(Function));
    });

    const capturedListener = mocks.onAuthStateChanged.mock.calls[0][1] as (
      user: unknown,
    ) => void;

    capturedListener({
      uid: 'u-1',
      isAnonymous: false,
      displayName: 'Рыбак',
      email: 'fisher@example.com',
    });

    expect(callback).toHaveBeenCalledWith({
      uid: 'u-1',
      isAnonymous: false,
      displayName: 'Рыбак',
      email: 'fisher@example.com',
    });

    unsubscribe();
    expect(innerUnsub).toHaveBeenCalledTimes(1);

    // Unsubscribing before async dynamic import resolves must prevent onAuthStateChanged
    vi.clearAllMocks();
    const immediateCallback = vi.fn();
    const immediateUnsub = subscribeAuthState(immediateCallback, auth);
    immediateUnsub();
    await Promise.resolve();
    await Promise.resolve();

    expect(mocks.onAuthStateChanged).not.toHaveBeenCalled();
    expect(immediateCallback).not.toHaveBeenCalled();
  });
});
