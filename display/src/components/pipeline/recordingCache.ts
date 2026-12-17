// Browser-side cache for the Festre Pipeline voice recorder.
//
// Only the latest recording is kept. It lives in IndexedDB under a single
// fixed key so a new recording overwrites the previous one instead of piling
// up stale audio. No audio is uploaded or stored in the database; the saved
// pipeline documents are markdown only.

export type CachedRecording = {
  blob: Blob;
  mimeType: string;
  duration: number;
  createdAt: string;
};

const DB_NAME = "festre-pipeline-cache";
const DB_VERSION = 1;
const STORE_NAME = "recordings";
const LATEST_KEY = "latest";

// Fallback for browsers where IndexedDB is unavailable (e.g. private mode).
let memoryCache: CachedRecording | null = null;

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function runTransaction<T>(
  db: IDBDatabase,
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T> | void,
): Promise<T | null> {
  return new Promise((resolve) => {
    try {
      const transaction = db.transaction(STORE_NAME, mode);
      const store = transaction.objectStore(STORE_NAME);
      const request = operation(store);
      transaction.oncomplete = () => {
        resolve(request ? ((request.result as T | undefined) ?? null) : null);
      };
      transaction.onerror = () => resolve(null);
      transaction.onabort = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

// Load the single most recent recording from the browser cache.
export async function getCachedRecording(): Promise<CachedRecording | null> {
  const db = await openDatabase();
  if (!db) {
    return memoryCache;
  }

  try {
    const value = await runTransaction<CachedRecording>(db, "readonly", (store) =>
      store.get(LATEST_KEY),
    );
    db.close();
    if (!value || !(value.blob instanceof Blob)) {
      return memoryCache;
    }
    return value;
  } catch {
    db.close();
    return memoryCache;
  }
}

// Overwrite the cache with the newest recording. Clearing first guarantees
// that only the latest recording is ever stored.
export async function saveLatestRecording(
  recording: CachedRecording,
): Promise<void> {
  memoryCache = recording;
  const db = await openDatabase();
  if (!db) {
    return;
  }

  try {
    await new Promise<void>((resolve) => {
      try {
        const transaction = db.transaction(STORE_NAME, "readwrite");
        const store = transaction.objectStore(STORE_NAME);
        store.clear();
        store.put(recording, LATEST_KEY);
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => resolve();
        transaction.onabort = () => resolve();
      } catch {
        resolve();
      }
    });
  } finally {
    db.close();
  }
}

// Remove the cached recording (used when the user discards it).
export async function clearCachedRecording(): Promise<void> {
  memoryCache = null;
  const db = await openDatabase();
  if (!db) {
    return;
  }

  try {
    await runTransaction(db, "readwrite", (store) => store.clear());
  } finally {
    db.close();
  }
}
