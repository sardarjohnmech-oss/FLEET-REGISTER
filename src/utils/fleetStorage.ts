import { FleetWorkbookData } from '../types/fleet';

const DB_NAME = 'sohar_fleets_db';
const DB_VERSION = 1;
const STORE_NAME = 'workbooks';
const ACTIVE_KEY = 'active_workbook';
const UPLOADED_KEY = 'uploaded_snapshot';

function openDatabase(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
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
    } catch {
      resolve(null);
    }
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openDatabase();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        resolve((req.result as T | undefined) ?? null);
      };
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    } catch {
      db.close();
      resolve(null);
    }
  });
}

async function idbSet<T>(key: string, value: T): Promise<boolean> {
  const db = await openDatabase();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(value, key);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function loadActiveWorkbookFromIDB(): Promise<FleetWorkbookData | null> {
  return idbGet<FleetWorkbookData>(ACTIVE_KEY);
}

export async function saveActiveWorkbookToIDB(
  data: FleetWorkbookData
): Promise<boolean> {
  return idbSet(ACTIVE_KEY, data);
}

export async function loadUploadedSnapshotFromIDB(): Promise<FleetWorkbookData | null> {
  return idbGet<FleetWorkbookData>(UPLOADED_KEY);
}

export async function saveUploadedSnapshotToIDB(
  data: FleetWorkbookData
): Promise<boolean> {
  return idbSet(UPLOADED_KEY, data);
}
