import type { FirebaseApp } from 'firebase/app';
import type { Auth } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';

export interface FirebaseConfigValues {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

export interface FirebaseServices {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
}

type EnvRecord = Record<string, string | boolean | undefined>;

let cachedServices: FirebaseServices | null = null;
let cachedServicesPromise: Promise<FirebaseServices | null> | null = null;

function readEnvValue(env: EnvRecord, key: string): string {
  const value = env[key];
  return typeof value === 'string' ? value.trim() : '';
}

function getDefaultEnv(): EnvRecord {
  return (import.meta.env ?? {}) as unknown as EnvRecord;
}

/** Reads Firebase configuration values from Vite environment variables. */
export function readFirebaseEnv(env: EnvRecord = getDefaultEnv()): FirebaseConfigValues {
  return {
    apiKey: readEnvValue(env, 'VITE_FIREBASE_API_KEY'),
    authDomain: readEnvValue(env, 'VITE_FIREBASE_AUTH_DOMAIN'),
    projectId: readEnvValue(env, 'VITE_FIREBASE_PROJECT_ID'),
    storageBucket: readEnvValue(env, 'VITE_FIREBASE_STORAGE_BUCKET'),
    messagingSenderId: readEnvValue(env, 'VITE_FIREBASE_MESSAGING_SENDER_ID'),
    appId: readEnvValue(env, 'VITE_FIREBASE_APP_ID'),
  };
}

/** Returns true when required Firebase environment variables are configured. */
export function isFirebaseConfigured(env: EnvRecord = getDefaultEnv()): boolean {
  const config = readFirebaseEnv(env);
  return Boolean(
    config.apiKey &&
      config.authDomain &&
      config.projectId &&
      config.appId,
  );
}

/** Lazily loads and initializes Firebase App, Auth, and Firestore with long-polling fallback. */
export async function getFirebaseServices(env?: EnvRecord): Promise<FirebaseServices | null> {
  if (cachedServices) {
    return cachedServices;
  }

  const targetEnv = env ?? getDefaultEnv();
  if (!isFirebaseConfigured(targetEnv)) {
    return null;
  }

  if (!env && cachedServicesPromise) {
    return cachedServicesPromise;
  }

  const loadPromise = (async (): Promise<FirebaseServices | null> => {
    try {
      const [{ getApp, getApps, initializeApp }, { getAuth }, { getFirestore, initializeFirestore }] =
        await Promise.all([
          import('firebase/app'),
          import('firebase/auth'),
          import('firebase/firestore'),
        ]);

      const config = readFirebaseEnv(targetEnv);
      const app = getApps().length > 0 ? getApp() : initializeApp(config);
      const auth = getAuth(app);

      let db: Firestore;
      try {
        db = initializeFirestore(app, {
          experimentalAutoDetectLongPolling: true,
        });
      } catch {
        db = getFirestore(app);
      }

      const services: FirebaseServices = { app, auth, db };
      cachedServices = services;
      return services;
    } catch (error) {
      if (!env) {
        cachedServicesPromise = null;
      }
      throw error;
    }
  })();

  if (!env) {
    cachedServicesPromise = loadPromise;
  }

  return loadPromise;
}

/** Resets cached Firebase services instance (used in unit tests). */
export function resetFirebaseServicesForTests(): void {
  cachedServices = null;
  cachedServicesPromise = null;
}
