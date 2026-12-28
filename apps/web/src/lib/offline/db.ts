import type { OfflineSnapshotData } from '@paw/shared';

const DB_NAME = 'paw-offline-v1';
const STORE_NAME = 'snapshots';
const SNAPSHOT_KEY = 'upcoming';
const FALLBACK_KEY = 'paw_offline_upcoming_v1';

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveOfflineSnapshot(
  snapshot: OfflineSnapshotData,
): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(FALLBACK_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore quota errors
  }

  const db = await openDatabase();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(snapshot, SNAPSHOT_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function loadOfflineSnapshot(): Promise<OfflineSnapshotData | null> {
  if (typeof window === 'undefined') return null;

  const db = await openDatabase();
  if (db) {
    const idbData = await new Promise<OfflineSnapshotData | null>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(SNAPSHOT_KEY);
        req.onsuccess = () => {
          db.close();
          resolve((req.result as OfflineSnapshotData | undefined) ?? null);
        };
        req.onerror = () => {
          db.close();
          resolve(null);
        };
      } catch {
        db.close();
        resolve(null);
      }
    });
    if (idbData) return idbData;
  }

  try {
    const raw = localStorage.getItem(FALLBACK_KEY);
    return raw ? (JSON.parse(raw) as OfflineSnapshotData) : null;
  } catch {
    return null;
  }
}

export async function clearOfflineSnapshot(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(FALLBACK_KEY);
  } catch {
    // Ignore storage errors
  }

  const db = await openDatabase();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(SNAPSHOT_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}
