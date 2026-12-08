const IDB_NAME = 'bgreek_persistent_db';
const IDB_VERSION = 1;
const IDB_STORE = 'state';
const IDB_KEY = 'app_snapshot_v1';

const CACHE_NAME = 'bgreek-user-state-v1';
const BACKUP_LS_KEY = 'bgreek_backup_snapshot_v1';

export interface DurableStateSnapshot {
  updatedAt: number;
  highlights?: unknown;
  bookmarks?: unknown;
  notes?: unknown;
  hoverSettings?: unknown;
  readerSettings?: unknown;
  gestureSettings?: unknown;
  session?: unknown;
  scrollY?: number;
}

type SliceKey = Exclude<keyof DurableStateSnapshot, 'updatedAt'>;

let currentSnapshot: DurableStateSnapshot = { updatedAt: 0 };
const dirtySlices = new Set<SliceKey>();
let hydrated = false;
let hydrationPromise: Promise<DurableStateSnapshot | null> | null = null;
let idbWriteTimer: number | null = null;

function getCacheRequestUrl(): string {
  if (typeof window === 'undefined') return '/__bgreek_user_state__.json';
  try {
    return new URL('./__bgreek_user_state__.json', document.baseURI).href;
  } catch {
    return `${window.location.origin}/__bgreek_user_state__.json`;
  }
}

export function readLocalJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function writeLocalJsonSync<T>(key: string, value: T): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function openDurableIdb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      resolve(null);
      return;
    }
    try {
      const req = window.indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readSnapshotFromIdb(): Promise<DurableStateSnapshot | null> {
  const db = await openDurableIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(IDB_KEY);
      req.onsuccess = () => {
        db.close();
        const val = req.result as DurableStateSnapshot | undefined;
        resolve(val && typeof val === 'object' ? val : null);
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
}

async function writeSnapshotToIdb(snapshot: DurableStateSnapshot): Promise<void> {
  const db = await openDurableIdb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(snapshot, IDB_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

async function readSnapshotFromCache(): Promise<DurableStateSnapshot | null> {
  if (typeof window === 'undefined' || !('caches' in window)) return null;
  try {
    const cache = await caches.open(CACHE_NAME);
    const res = await cache.match(getCacheRequestUrl());
    if (!res) return null;
    const data = (await res.json()) as DurableStateSnapshot;
    return data && typeof data === 'object' ? data : null;
  } catch {
    return null;
  }
}

async function writeSnapshotToCache(snapshot: DurableStateSnapshot): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const cache = await caches.open(CACHE_NAME);
    const res = new Response(JSON.stringify(snapshot), {
      headers: { 'Content-Type': 'application/json' },
    });
    await cache.put(getCacheRequestUrl(), res);
  } catch {
    // Ignore cache storage errors
  }
}

function pickBestSnapshot(
  candidates: Array<DurableStateSnapshot | null>,
): DurableStateSnapshot | null {
  const valid = candidates.filter(
    (c): c is DurableStateSnapshot =>
      Boolean(c && typeof c === 'object' && typeof c.updatedAt === 'number'),
  );
  if (valid.length === 0) return null;
  valid.sort((a, b) => b.updatedAt - a.updatedAt);

  const merged: DurableStateSnapshot = { updatedAt: valid[0].updatedAt };
  const keys: SliceKey[] = [
    'highlights',
    'bookmarks',
    'notes',
    'hoverSettings',
    'readerSettings',
    'gestureSettings',
    'session',
    'scrollY',
  ];

  for (const key of keys) {
    for (const candidate of valid) {
      if (candidate[key] !== undefined) {
        (merged as unknown as Record<string, unknown>)[key] = candidate[key];
        break;
      }
    }
  }
  return merged;
}

export function isDurableStateHydrated(): boolean {
  return hydrated;
}

export function isSliceDirty(key: SliceKey): boolean {
  return dirtySlices.has(key);
}

export function seedSliceFromLocalIfPresent<K extends SliceKey>(
  key: K,
  value: DurableStateSnapshot[K],
): void {
  if (value !== undefined && !dirtySlices.has(key)) {
    (currentSnapshot as unknown as Record<string, unknown>)[key] = value;
  }
}

export function saveDurableSlice<K extends SliceKey>(
  key: K,
  value: DurableStateSnapshot[K],
  localStorageKey?: string,
  immediate = false,
): void {
  dirtySlices.add(key);
  (currentSnapshot as unknown as Record<string, unknown>)[key] = value;
  currentSnapshot.updatedAt = Date.now();

  if (localStorageKey) {
    writeLocalJsonSync(localStorageKey, value);
  }
  writeLocalJsonSync(BACKUP_LS_KEY, currentSnapshot);

  if (!hydrated) return;

  if (immediate) {
    if (idbWriteTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(idbWriteTimer);
      idbWriteTimer = null;
    }
    const snap = { ...currentSnapshot };
    void writeSnapshotToIdb(snap);
    void writeSnapshotToCache(snap);
    return;
  }

  if (typeof window !== 'undefined') {
    if (idbWriteTimer !== null) {
      window.clearTimeout(idbWriteTimer);
    }
    idbWriteTimer = window.setTimeout(() => {
      idbWriteTimer = null;
      const snap = { ...currentSnapshot };
      void writeSnapshotToIdb(snap);
      void writeSnapshotToCache(snap);
    }, 120);
  }
}

export function flushDurableSnapshotNow(): void {
  if (!hydrated && dirtySlices.size === 0) return;
  if (typeof window !== 'undefined' && idbWriteTimer !== null) {
    window.clearTimeout(idbWriteTimer);
    idbWriteTimer = null;
  }
  if (currentSnapshot.updatedAt === 0) {
    currentSnapshot.updatedAt = Date.now();
  }
  const snap = { ...currentSnapshot };
  writeLocalJsonSync(BACKUP_LS_KEY, snap);
  void writeSnapshotToIdb(snap);
  void writeSnapshotToCache(snap);
}

export function hydrateDurableSnapshot(): Promise<DurableStateSnapshot | null> {
  if (hydrationPromise) return hydrationPromise;

  hydrationPromise = (async () => {
    try {
      if (navigator.storage && typeof navigator.storage.persist === 'function') {
        void navigator.storage.persist().catch(() => {});
      }
    } catch {
      // Ignore unsupported storage.persist
    }

    const lsBackup = readLocalJson<DurableStateSnapshot>(BACKUP_LS_KEY);
    const [idbSnap, cacheSnap] = await Promise.all([
      readSnapshotFromIdb(),
      readSnapshotFromCache(),
    ]);

    const bestStored = pickBestSnapshot([lsBackup, idbSnap, cacheSnap]);

    if (bestStored) {
      const keys: SliceKey[] = [
        'highlights',
        'bookmarks',
        'notes',
        'hoverSettings',
        'readerSettings',
        'gestureSettings',
        'session',
        'scrollY',
      ];

      for (const key of keys) {
        if (!dirtySlices.has(key) && currentSnapshot[key] === undefined && bestStored[key] !== undefined) {
          (currentSnapshot as unknown as Record<string, unknown>)[key] = bestStored[key];
        }
      }
      if (bestStored.updatedAt > currentSnapshot.updatedAt) {
        currentSnapshot.updatedAt = bestStored.updatedAt;
      }
    }

    hydrated = true;

    if (dirtySlices.size > 0 || currentSnapshot.updatedAt > 0) {
      if (currentSnapshot.updatedAt === 0) {
        currentSnapshot.updatedAt = Date.now();
      }
      const snap = { ...currentSnapshot };
      writeLocalJsonSync(BACKUP_LS_KEY, snap);
      void writeSnapshotToIdb(snap);
      void writeSnapshotToCache(snap);
    }

    return bestStored;
  })();

  return hydrationPromise;
}

export function getLatestSnapshot(): DurableStateSnapshot {
  return currentSnapshot;
}
