import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const mockApp = { name: '[DEFAULT]' };
  const mockAuth = { currentUser: null };
  const mockDb = { type: 'firestore' };

  return {
    mockApp,
    mockAuth,
    mockDb,
    initializeApp: vi.fn(() => mockApp),
    getApps: vi.fn(() => [] as unknown[]),
    getApp: vi.fn(() => mockApp),
    getAuth: vi.fn(() => mockAuth),
    initializeFirestore: vi.fn(() => mockDb),
    getFirestore: vi.fn(() => mockDb),
  };
});

vi.mock('firebase/app', () => ({
  initializeApp: mocks.initializeApp,
  getApps: mocks.getApps,
  getApp: mocks.getApp,
}));

vi.mock('firebase/auth', () => ({
  getAuth: mocks.getAuth,
}));

vi.mock('firebase/firestore', () => ({
  initializeFirestore: mocks.initializeFirestore,
  getFirestore: mocks.getFirestore,
}));

import {
  getFirebaseServices,
  isFirebaseConfigured,
  resetFirebaseServicesForTests,
} from '../../sync/firebaseConfig';

describe('firebaseConfig', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getApps.mockReturnValue([]);
    resetFirebaseServicesForTests();
  });

  it('returns false and null when VITE_FIREBASE_* env vars are empty or missing', async () => {
    const emptyEnv = {
      VITE_FIREBASE_API_KEY: '',
      VITE_FIREBASE_AUTH_DOMAIN: '   ',
      VITE_FIREBASE_PROJECT_ID: '',
      VITE_FIREBASE_STORAGE_BUCKET: '',
      VITE_FIREBASE_MESSAGING_SENDER_ID: '',
      VITE_FIREBASE_APP_ID: '',
    };

    expect(isFirebaseConfigured({})).toBe(false);
    expect(isFirebaseConfigured(emptyEnv)).toBe(false);

    await expect(getFirebaseServices(emptyEnv)).resolves.toBeNull();
    expect(mocks.initializeApp).not.toHaveBeenCalled();
    expect(mocks.getAuth).not.toHaveBeenCalled();
    expect(mocks.initializeFirestore).not.toHaveBeenCalled();
  });

  it('initializes Firebase app, auth, and Firestore with experimentalAutoDetectLongPolling when configured', async () => {
    const env = {
      VITE_FIREBASE_API_KEY: 'test-api-key',
      VITE_FIREBASE_AUTH_DOMAIN: 'test-project.firebaseapp.com',
      VITE_FIREBASE_PROJECT_ID: 'test-project',
      VITE_FIREBASE_STORAGE_BUCKET: 'test-project.appspot.com',
      VITE_FIREBASE_MESSAGING_SENDER_ID: '1234567890',
      VITE_FIREBASE_APP_ID: '1:1234567890:web:abcdef',
    };

    expect(isFirebaseConfigured(env)).toBe(true);

    const services = await getFirebaseServices(env);
    expect(services).toEqual({
      app: mocks.mockApp,
      auth: mocks.mockAuth,
      db: mocks.mockDb,
    });

    expect(mocks.initializeApp).toHaveBeenCalledWith({
      apiKey: 'test-api-key',
      authDomain: 'test-project.firebaseapp.com',
      projectId: 'test-project',
      storageBucket: 'test-project.appspot.com',
      messagingSenderId: '1234567890',
      appId: '1:1234567890:web:abcdef',
    });
    expect(mocks.getAuth).toHaveBeenCalledWith(mocks.mockApp);
    expect(mocks.initializeFirestore).toHaveBeenCalledWith(mocks.mockApp, {
      experimentalAutoDetectLongPolling: true,
    });
  });

  it('caches initialized services on repeated calls', async () => {
    const env = {
      VITE_FIREBASE_API_KEY: 'key',
      VITE_FIREBASE_AUTH_DOMAIN: 'domain',
      VITE_FIREBASE_PROJECT_ID: 'proj',
      VITE_FIREBASE_APP_ID: 'app-id',
    };

    const first = await getFirebaseServices(env);
    const second = await getFirebaseServices(env);

    expect(first).toBe(second);
    expect(mocks.initializeApp).toHaveBeenCalledTimes(1);
    expect(mocks.initializeFirestore).toHaveBeenCalledTimes(1);
  });
});
