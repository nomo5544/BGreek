const IDB_NAME = 'bgreek_persistent_db';
const IDB_VERSION = 1;
const IDB_STORE = 'state';
const IDB_KEY = 'app_snapshot_v1';

const CACHE_NAME = 'bgreek-user-state-v1';
const BACKUP_LS_KEY = 'bgreek_backup_snapshot_v1';
const PREFS_COOKIE_NAME = 'bgreek_prefs_v1';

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

export type SliceKey = Exclude<keyof DurableStateSnapshot, 'updatedAt'>;

interface CompactPrefsCookie {
  t: number;
  r?: ['p' | 'v', number, 0 | 1, ('r' | 'b')?];
  h?: [0 | 1, 0 | 1, 0 | 1];
  g?: [string, string, string, string];
  s?: [string, number, number | null, number];
}

const GESTURE_CODE_MAP: Record<string, string> = {
  dictionary: 'd',
  bookmarkMenu: 'b',
  hover: 'h',
  none: 'n',
};

const CODE_GESTURE_MAP: Record<string, string> = {
  d: 'dictionary',
  b: 'bookmarkMenu',
  h: 'hover',
  n: 'none',
};

let currentSnapshot: DurableStateSnapshot = { updatedAt: 0 };
const dirtySlices = new Set<SliceKey>();
let hydrated = false;
let hydrationPromise: Promise<DurableStateSnapshot | null> | null = null;
let idbWriteTimer: number | null = null;
let asyncWriteInFlight: Promise<void> | null = null;
let asyncWriteQueued = false;
let persistRequested = false;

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

function readCompactCookie(): CompactPrefsCookie | null {
  if (typeof document === 'undefined') return null;
  try {
    const cookies = document.cookie ? document.cookie.split('; ') : [];
    const prefix = `${PREFS_COOKIE_NAME}=`;
    const match = cookies.find((c) => c.startsWith(prefix));
    if (!match) return null;
    const raw = decodeURIComponent(match.slice(prefix.length));
    const parsed = JSON.parse(raw) as CompactPrefsCookie;
    if (parsed && typeof parsed === 'object' && typeof parsed.t === 'number') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function writeCompactCookieSync(snapshot: DurableStateSnapshot): void {
  if (typeof document === 'undefined') return;
  try {
    const payload: CompactPrefsCookie = {
      t: snapshot.updatedAt || Date.now(),
    };

    const rs = snapshot.readerSettings as
      | {
          readingMode?: string;
          fontSizeIndex?: number;
          usePolytonicText?: boolean;
          studyPanelPosition?: string;
        }
      | undefined;
    if (rs && typeof rs === 'object') {
      payload.r = [
        rs.readingMode === 'verse' ? 'v' : 'p',
        typeof rs.fontSizeIndex === 'number' && Number.isFinite(rs.fontSizeIndex)
          ? Math.round(rs.fontSizeIndex)
          : 21,
        rs.usePolytonicText === false ? 0 : 1,
        rs.studyPanelPosition === 'bottom' ? 'b' : 'r',
      ];
    }

    const hs = snapshot.hoverSettings as
      | { showStrong?: boolean; showParsing?: boolean; showMeaning?: boolean }
      | undefined;
    if (hs && typeof hs === 'object') {
      payload.h = [
        hs.showStrong === true ? 1 : 0,
        hs.showParsing === true ? 1 : 0,
        hs.showMeaning === false ? 0 : 1,
      ];
    }

    const gs = snapshot.gestureSettings as
      | {
          singleClick?: string;
          doubleClick?: string;
          longPress?: string;
          swipe?: string;
        }
      | undefined;
    if (gs && typeof gs === 'object') {
      payload.g = [
        GESTURE_CODE_MAP[gs.singleClick || 'hover'] ?? 'h',
        GESTURE_CODE_MAP[gs.doubleClick || 'dictionary'] ?? 'd',
        GESTURE_CODE_MAP[gs.longPress || 'bookmarkMenu'] ?? 'b',
        GESTURE_CODE_MAP[gs.swipe || 'bookmarkMenu'] ?? 'b',
      ];
    }

    const sess = snapshot.session as
      | {
          selectedBook?: string;
          selectedChapter?: number;
          highlightedVerse?: number | null;
        }
      | undefined;
    const scrollVal =
      typeof snapshot.scrollY === 'number' && Number.isFinite(snapshot.scrollY)
        ? Math.max(0, Math.round(snapshot.scrollY))
        : 0;
    if (sess && typeof sess === 'object' && typeof sess.selectedBook === 'string') {
      payload.s = [
        sess.selectedBook,
        typeof sess.selectedChapter === 'number' && Number.isFinite(sess.selectedChapter)
          ? sess.selectedChapter
          : 1,
        typeof sess.highlightedVerse === 'number' && Number.isFinite(sess.highlightedVerse)
          ? sess.highlightedVerse
          : null,
        scrollVal,
      ];
    } else if (scrollVal > 0) {
      payload.s = ['Matthew', 1, null, scrollVal];
    }

    const encoded = encodeURIComponent(JSON.stringify(payload));
    if (encoded.length > 3800) return;

    const isHttps =
      typeof window !== 'undefined' && window.location.protocol === 'https:';
    const baseAttrs = 'max-age=31536000; path=/';
    if (isHttps) {
      document.cookie = `${PREFS_COOKIE_NAME}=${encoded}; ${baseAttrs}; SameSite=None; Secure`;
    } else {
      document.cookie = `${PREFS_COOKIE_NAME}=${encoded}; ${baseAttrs}; SameSite=Lax`;
    }
  } catch {
    // Ignore cookie errors
  }
}

function snapshotFromCompactCookie(): DurableStateSnapshot | null {
  const c = readCompactCookie();
  if (!c) return null;
  const snap: DurableStateSnapshot = { updatedAt: c.t };

  if (Array.isArray(c.r) && c.r.length >= 3) {
    snap.readerSettings = {
      readingMode: c.r[0] === 'v' ? 'verse' : 'paragraph',
      fontSizeIndex: c.r[1],
      usePolytonicText: c.r[2] === 1,
      studyPanelPosition: c.r[3] === 'b' ? 'bottom' : 'right',
    };
  }
  if (Array.isArray(c.h) && c.h.length === 3) {
    snap.hoverSettings = {
      showStrong: c.h[0] === 1,
      showParsing: c.h[1] === 1,
      showMeaning: c.h[2] === 1,
    };
  }
  if (Array.isArray(c.g) && c.g.length === 4) {
    snap.gestureSettings = {
      singleClick: CODE_GESTURE_MAP[c.g[0]] ?? 'hover',
      doubleClick: CODE_GESTURE_MAP[c.g[1]] ?? 'dictionary',
      longPress: CODE_GESTURE_MAP[c.g[2]] ?? 'bookmarkMenu',
      swipe: CODE_GESTURE_MAP[c.g[3]] ?? 'bookmarkMenu',
    };
  }
  if (Array.isArray(c.s) && c.s.length >= 4) {
    snap.session = {
      selectedBook: c.s[0],
      selectedChapter: c.s[1],
      highlightedVerse: c.s[2],
    };
    snap.scrollY = typeof c.s[3] === 'number' ? c.s[3] : 0;
  }
  return snap;
}

export function readSyncFallbackSlice<K extends SliceKey>(
  key: K,
): DurableStateSnapshot[K] | null {
  const lsBackup = readLocalJson<DurableStateSnapshot>(BACKUP_LS_KEY);
  const cookieSnap = snapshotFromCompactCookie();
  const best = pickBestSnapshot([lsBackup, cookieSnap]);
  if (best && best[key] !== undefined) {
    return best[key];
  }
  return null;
}

function requestPersistentStorageOnce(): void {
  if (persistRequested) return;
  persistRequested = true;
  try {
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      void navigator.storage.persist().catch(() => {});
    }
  } catch {
    // Ignore unsupported storage.persist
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
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          try {
            db.close();
          } catch {
            // Ignore close error
          }
        };
        resolve(db);
      };
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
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
        try {
          db.close();
        } catch {}
        const val = req.result as DurableStateSnapshot | undefined;
        resolve(val && typeof val === 'object' ? val : null);
      };
      req.onerror = () => {
        try {
          db.close();
        } catch {}
        resolve(null);
      };
    } catch {
      try {
        db.close();
      } catch {}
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
        try {
          db.close();
        } catch {}
        resolve();
      };
      tx.onerror = () => {
        try {
          db.close();
        } catch {}
        resolve();
      };
      tx.onabort = () => {
        try {
          db.close();
        } catch {}
        resolve();
      };
    } catch {
      try {
        db.close();
      } catch {}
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

function enqueueDurableAsyncFlush(): void {
  if (asyncWriteInFlight) {
    asyncWriteQueued = true;
    return;
  }
  const snap = { ...currentSnapshot };
  asyncWriteInFlight = Promise.all([
    writeSnapshotToIdb(snap),
    writeSnapshotToCache(snap),
  ])
    .then(() => undefined)
    .catch(() => undefined)
    .finally(() => {
      asyncWriteInFlight = null;
      if (asyncWriteQueued) {
        asyncWriteQueued = false;
        enqueueDurableAsyncFlush();
      }
    });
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
  requestPersistentStorageOnce();
  dirtySlices.add(key);
  (currentSnapshot as unknown as Record<string, unknown>)[key] = value;
  currentSnapshot.updatedAt = Date.now();

  if (localStorageKey) {
    writeLocalJsonSync(localStorageKey, value);
  }
  writeLocalJsonSync(BACKUP_LS_KEY, currentSnapshot);
  writeCompactCookieSync(currentSnapshot);

  if (!hydrated) return;

  if (immediate) {
    if (idbWriteTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(idbWriteTimer);
      idbWriteTimer = null;
    }
    enqueueDurableAsyncFlush();
    return;
  }

  if (typeof window !== 'undefined') {
    if (idbWriteTimer !== null) {
      window.clearTimeout(idbWriteTimer);
    }
    idbWriteTimer = window.setTimeout(() => {
      idbWriteTimer = null;
      enqueueDurableAsyncFlush();
    }, 100);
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
  writeLocalJsonSync(BACKUP_LS_KEY, currentSnapshot);
  writeCompactCookieSync(currentSnapshot);
  enqueueDurableAsyncFlush();
}

export function hydrateDurableSnapshot(): Promise<DurableStateSnapshot | null> {
  if (hydrationPromise) return hydrationPromise;

  hydrationPromise = (async () => {
    requestPersistentStorageOnce();

    const lsBackup = readLocalJson<DurableStateSnapshot>(BACKUP_LS_KEY);
    const cookieSnap = snapshotFromCompactCookie();
    const [idbSnap, cacheSnap] = await Promise.all([
      readSnapshotFromIdb(),
      readSnapshotFromCache(),
    ]);

    const bestStored = pickBestSnapshot([lsBackup, idbSnap, cacheSnap, cookieSnap]);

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
      writeLocalJsonSync(BACKUP_LS_KEY, currentSnapshot);
      writeCompactCookieSync(currentSnapshot);
      enqueueDurableAsyncFlush();
    }

    return bestStored;
  })();

  return hydrationPromise;
}

export async function recheckDurableStoresOnWake(): Promise<DurableStateSnapshot | null> {
  const lsBackup = readLocalJson<DurableStateSnapshot>(BACKUP_LS_KEY);
  const cookieSnap = snapshotFromCompactCookie();
  const [idbSnap, cacheSnap] = await Promise.all([
    readSnapshotFromIdb(),
    readSnapshotFromCache(),
  ]);
  const best = pickBestSnapshot([currentSnapshot, lsBackup, idbSnap, cacheSnap, cookieSnap]);
  if (best) {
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
      if (currentSnapshot[key] === undefined && best[key] !== undefined) {
        (currentSnapshot as unknown as Record<string, unknown>)[key] = best[key];
      }
    }
    if (best.updatedAt > currentSnapshot.updatedAt) {
      currentSnapshot.updatedAt = best.updatedAt;
    }
  }
  return currentSnapshot;
}

export function getLatestSnapshot(): DurableStateSnapshot {
  return currentSnapshot;
}
