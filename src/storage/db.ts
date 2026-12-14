export const DB_NAME = 'fishsplit-db';
export const DB_VERSION = 1;

export const STORE_NAMES = [
  'trips',
  'participants',
  'expenses',
  'payments',
  'outbox',
  'friends',
  'meta',
] as const;

export type StoreName = (typeof STORE_NAMES)[number];

let dbPromise: Promise<IDBDatabase> | null = null;

function ensureIndexedDB(): IDBFactory {
  if (typeof indexedDB === 'undefined') {
    throw new Error('IndexedDB is not available in this environment.');
  }
  return indexedDB;
}

export function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

export function transactionPromise(tx: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

function configureSchema(db: IDBDatabase): void {
  if (!db.objectStoreNames.contains('trips')) {
    db.createObjectStore('trips', { keyPath: 'id' });
  }
  if (!db.objectStoreNames.contains('participants')) {
    const store = db.createObjectStore('participants', { keyPath: 'id' });
    store.createIndex('by_tripId', 'tripId', { unique: false });
  }
  if (!db.objectStoreNames.contains('expenses')) {
    const store = db.createObjectStore('expenses', { keyPath: 'id' });
    store.createIndex('by_tripId', 'tripId', { unique: false });
  }
  if (!db.objectStoreNames.contains('payments')) {
    const store = db.createObjectStore('payments', { keyPath: 'id' });
    store.createIndex('by_tripId', 'tripId', { unique: false });
  }
  if (!db.objectStoreNames.contains('outbox')) {
    const store = db.createObjectStore('outbox', { keyPath: 'id' });
    store.createIndex('by_createdAt', 'createdAt', { unique: false });
  }
  if (!db.objectStoreNames.contains('friends')) {
    db.createObjectStore('friends', { keyPath: 'normalizedName' });
  }
  if (!db.objectStoreNames.contains('meta')) {
    db.createObjectStore('meta', { keyPath: 'key' });
  }
}

export function openDB(): Promise<IDBDatabase> {
  if (dbPromise) {
    return dbPromise;
  }

  const idb = ensureIndexedDB();

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = idb.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      configureSchema(request.result);
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onclose = () => {
        dbPromise = null;
      };
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('Failed to open IndexedDB'));
    };

    request.onblocked = () => {
      dbPromise = null;
      reject(new Error('IndexedDB open was blocked'));
    };
  });

  return dbPromise;
}

export async function closeDB(): Promise<void> {
  if (!dbPromise) {
    return;
  }

  const pending = dbPromise;
  dbPromise = null;

  try {
    const db = await pending;
    db.close();
  } catch {
    // Ignore errors from a failed open attempt when closing.
  }
}

export async function resetDB(): Promise<void> {
  await closeDB();
  const idb = ensureIndexedDB();

  await new Promise<void>((resolve, reject) => {
    const request = idb.deleteDatabase(DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error ?? new Error('Failed to delete IndexedDB'));
    request.onblocked = () => reject(new Error('IndexedDB delete was blocked'));
  });
}

export async function idbGet<T>(storeName: StoreName, key: IDBValidKey): Promise<T | undefined> {
  const db = await openDB();
  const tx = db.transaction(storeName, 'readonly');
  const store = tx.objectStore(storeName);
  return requestToPromise(store.get(key) as IDBRequest<T | undefined>);
}

export async function idbGetAll<T>(storeName: StoreName): Promise<T[]> {
  const db = await openDB();
  const tx = db.transaction(storeName, 'readonly');
  const store = tx.objectStore(storeName);
  return requestToPromise(store.getAll() as IDBRequest<T[]>);
}

export async function idbGetAllByIndex<T>(
  storeName: StoreName,
  indexName: string,
  query: IDBValidKey | IDBKeyRange,
): Promise<T[]> {
  const db = await openDB();
  const tx = db.transaction(storeName, 'readonly');
  const store = tx.objectStore(storeName);
  const index = store.index(indexName);
  return requestToPromise(index.getAll(query) as IDBRequest<T[]>);
}

export async function idbCount(storeName: StoreName): Promise<number> {
  const db = await openDB();
  const tx = db.transaction(storeName, 'readonly');
  const store = tx.objectStore(storeName);
  return requestToPromise(store.count());
}

export async function idbPut<T>(storeName: StoreName, value: T): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(storeName, 'readwrite');
  tx.objectStore(storeName).put(value);
  await transactionPromise(tx);
}

export async function idbPutMany<T>(storeName: StoreName, values: T[]): Promise<void> {
  if (values.length === 0) {
    return;
  }
  const db = await openDB();
  const tx = db.transaction(storeName, 'readwrite');
  const store = tx.objectStore(storeName);
  for (const value of values) {
    store.put(value);
  }
  await transactionPromise(tx);
}

export async function idbDelete(storeName: StoreName, key: IDBValidKey): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(storeName, 'readwrite');
  tx.objectStore(storeName).delete(key);
  await transactionPromise(tx);
}

export async function idbDeleteMany(storeName: StoreName, keys: IDBValidKey[]): Promise<void> {
  if (keys.length === 0) {
    return;
  }
  const db = await openDB();
  const tx = db.transaction(storeName, 'readwrite');
  const store = tx.objectStore(storeName);
  for (const key of keys) {
    store.delete(key);
  }
  await transactionPromise(tx);
}

export async function idbClear(storeName: StoreName): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(storeName, 'readwrite');
  tx.objectStore(storeName).clear();
  await transactionPromise(tx);
}
