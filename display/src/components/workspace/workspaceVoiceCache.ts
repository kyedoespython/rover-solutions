// Browser-side cache for the Workspace voice-to-project recorder.
//
// Only the latest project-description recording is kept, in IndexedDB under a
// single fixed key that is separate from the Festre Pipeline cache. Recording
// again overwrites the previous audio so stale recordings never pile up. No
// audio is uploaded to Supabase; it is sent straight to the Workspace voice
// endpoint for transcription and layout generation.

export type WorkspaceCachedRecording = {
  blob: Blob;
  mimeType: string;
  duration: number;
  createdAt: string;
};

const DB_NAME = "festre-workspace-voice-cache";
const DB_VERSION = 1;
const STORE_NAME = "recordings";
const LATEST_KEY = "latest-project-voice";

// Fallback for browsers where IndexedDB is unavailable (e.g. private mode).
let memoryCache: WorkspaceCachedRecording | null = null;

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

// Load the cached voice recording that describes a project idea.
export async function getCachedVoiceRecording(): Promise<WorkspaceCachedRecording | null> {
  const db = await openDatabase();
  if (!db) {
    return memoryCache;
  }

  try {
    const value = await runTransaction<WorkspaceCachedRecording>(
      db,
      "readonly",
      (store) => store.get(LATEST_KEY),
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

// Overwrite the cache with the newest recording (latest only).
export async function saveCachedVoiceRecording(
  recording: WorkspaceCachedRecording,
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
export async function clearCachedVoiceRecording(): Promise<void> {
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
