import { useEffect, useRef, useState } from 'react';

export type HighlightColor = 'amber' | 'sage' | 'lapis' | 'rose';

export interface HighlightItem {
  key: string; // e.g. "Matthew 1:1"
  book: string;
  bookUk: string;
  chapter: number;
  verse: number;
  text: string;
  selectedText?: string;
  color: HighlightColor;
  updatedAt: number;
}

export interface BookmarkItem {
  id: string;
  key: string;
  book: string;
  bookUk: string;
  chapter: number;
  verse: number;
  text: string;
  selectedText?: string;
  color?: HighlightColor;
  createdAt: number;
}

export interface NoteItem {
  key: string;
  book: string;
  bookUk: string;
  chapter: number;
  verse: number;
  content: string;
  updatedAt: number;
}

export interface HoverSettings {
  showStrong: boolean;
  showParsing: boolean;
  showMeaning: boolean;
}

export type ReadingMode = 'verse' | 'paragraph';

export type WordGestureType = 'singleClick' | 'doubleClick' | 'longPress' | 'swipe';
export type WordGestureAction = 'dictionary' | 'bookmarkMenu' | 'hover' | 'none';

export interface GestureSettings {
  singleClick: WordGestureAction;
  doubleClick: WordGestureAction;
  longPress: WordGestureAction;
  swipe: WordGestureAction;
}

export const DEFAULT_GESTURE_SETTINGS: GestureSettings = {
  singleClick: 'none',
  doubleClick: 'bookmarkMenu',
  longPress: 'bookmarkMenu',
  swipe: 'dictionary',
};

export interface ReaderSettings {
  readingMode: ReadingMode;
  fontSizeIndex: number;
  usePolytonicText: boolean;
}

export const HIGHLIGHT_SWATCHES: Record<
  HighlightColor,
  { label: string; bgClass: string; badgeClass: string; ringClass: string }
> = {
  amber: {
    label: 'Золотистий',
    bgClass: 'bg-[#FEF3C7]/75',
    badgeClass: 'bg-[#D97706]',
    ringClass: 'ring-[#D97706]',
  },
  sage: {
    label: 'Шавлієвий',
    bgClass: 'bg-[#DCFCE7]/70',
    badgeClass: 'bg-[#15803D]',
    ringClass: 'ring-[#15803D]',
  },
  lapis: {
    label: 'Лазуровий',
    bgClass: 'bg-[#DBEAFE]/75',
    badgeClass: 'bg-[#1E3A8A]',
    ringClass: 'ring-[#1E3A8A]',
  },
  rose: {
    label: 'Теракотовий',
    bgClass: 'bg-[#FFE4E6]/75',
    badgeClass: 'bg-[#9A3412]',
    ringClass: 'ring-[#9A3412]',
  },
};

const STORAGE_KEYS = {
  highlights: 'bgreek_highlights_v1',
  bookmarks: 'bgreek_bookmarks_v1',
  notes: 'bgreek_notes_v1',
  hover: 'bgreek_hover_settings_v1',
  reader: 'bgreek_reader_settings_v1',
  gestures: 'bgreek_gesture_settings_v1',
  session: 'bgreek_last_session_v1',
};

const IDB_NAME = 'bgreek_prefs_db';
const IDB_STORE = 'prefs';

const VALID_GESTURE_ACTIONS: WordGestureAction[] = [
  'dictionary',
  'bookmarkMenu',
  'hover',
  'none',
];

function sanitizeGestureAction(
  val: unknown,
  fallback: WordGestureAction,
): WordGestureAction {
  return typeof val === 'string' &&
    VALID_GESTURE_ACTIONS.includes(val as WordGestureAction)
    ? (val as WordGestureAction)
    : fallback;
}

function normalizeGestureSettings(
  raw: Partial<GestureSettings> | null | undefined,
): GestureSettings {
  return {
    singleClick: sanitizeGestureAction(
      raw?.singleClick,
      DEFAULT_GESTURE_SETTINGS.singleClick,
    ),
    doubleClick: sanitizeGestureAction(
      raw?.doubleClick,
      DEFAULT_GESTURE_SETTINGS.doubleClick,
    ),
    longPress: sanitizeGestureAction(
      raw?.longPress,
      DEFAULT_GESTURE_SETTINGS.longPress,
    ),
    swipe: sanitizeGestureAction(raw?.swipe, DEFAULT_GESTURE_SETTINGS.swipe),
  };
}

function gestureSettingsEqual(a: GestureSettings, b: GestureSettings): boolean {
  return (
    a.singleClick === b.singleClick &&
    a.doubleClick === b.doubleClick &&
    a.longPress === b.longPress &&
    a.swipe === b.swipe
  );
}

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorageSync<T>(key: string, value: T): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function openPrefsIdb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      resolve(null);
      return;
    }
    try {
      const req = window.indexedDB.open(IDB_NAME, 1);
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

async function readPrefFromIdb<T>(key: string): Promise<T | null> {
  const db = await openPrefsIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(key);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as T | undefined) ?? null);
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

async function writePrefToIdb<T>(key: string, value: T): Promise<void> {
  const db = await openPrefsIdb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(value, key);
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

function readInitialGestureSettings(): GestureSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.gestures);
    if (raw) {
      return normalizeGestureSettings(JSON.parse(raw) as Partial<GestureSettings>);
    }
  } catch {
    // Ignore parse error
  }
  try {
    const sessionRaw = localStorage.getItem(STORAGE_KEYS.session);
    if (sessionRaw) {
      const sessionParsed = JSON.parse(sessionRaw) as {
        gestureSettings?: Partial<GestureSettings>;
      };
      if (sessionParsed?.gestureSettings) {
        return normalizeGestureSettings(sessionParsed.gestureSettings);
      }
    }
  } catch {
    // Ignore parse error
  }
  return { ...DEFAULT_GESTURE_SETTINGS };
}

export function useStudyStore() {
  const [highlights, setHighlights] = useState<Record<string, HighlightItem>>(() =>
    readStorage(STORAGE_KEYS.highlights, {}),
  );

  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>(() =>
    readStorage(STORAGE_KEYS.bookmarks, []),
  );

  const [notes, setNotes] = useState<Record<string, NoteItem>>(() =>
    readStorage(STORAGE_KEYS.notes, {}),
  );

  const [hoverSettings, setHoverSettings] = useState<HoverSettings>(() =>
    readStorage(STORAGE_KEYS.hover, {
      showStrong: true,
      showParsing: true,
      showMeaning: true,
    }),
  );

  const [readerSettings, setReaderSettings] = useState<ReaderSettings>(() =>
    readStorage(STORAGE_KEYS.reader, {
      readingMode: 'verse',
      fontSizeIndex: 19,
      usePolytonicText: false,
    }),
  );

  const [gestureSettings, setGestureSettings] = useState<GestureSettings>(() =>
    readInitialGestureSettings(),
  );

  const gestureSettingsRef = useRef<GestureSettings>(gestureSettings);
  gestureSettingsRef.current = gestureSettings;

  const hasUserChangedGesturesRef = useRef(false);

  useEffect(() => {
    writeStorageSync(STORAGE_KEYS.highlights, highlights);
  }, [highlights]);

  useEffect(() => {
    writeStorageSync(STORAGE_KEYS.bookmarks, bookmarks);
  }, [bookmarks]);

  useEffect(() => {
    writeStorageSync(STORAGE_KEYS.notes, notes);
  }, [notes]);

  useEffect(() => {
    writeStorageSync(STORAGE_KEYS.hover, hoverSettings);
  }, [hoverSettings]);

  useEffect(() => {
    writeStorageSync(STORAGE_KEYS.reader, readerSettings);
  }, [readerSettings]);

  useEffect(() => {
    writeStorageSync(STORAGE_KEYS.gestures, gestureSettings);
    void writePrefToIdb(STORAGE_KEYS.gestures, gestureSettings);
  }, [gestureSettings]);

  // Durable IDB restore on mount and flush/re-sync on device sleep, close, or wake
  useEffect(() => {
    let active = true;

    try {
      if (navigator.storage && typeof navigator.storage.persist === 'function') {
        void navigator.storage.persist().catch(() => {});
      }
    } catch {
      // Ignore unsupported storage.persist
    }

    // If localStorage didn't have gestures on startup, try restoring from IndexedDB
    let hasLocalGestures = false;
    try {
      hasLocalGestures = localStorage.getItem(STORAGE_KEYS.gestures) !== null;
    } catch {
      hasLocalGestures = false;
    }

    if (!hasLocalGestures) {
      void readPrefFromIdb<Partial<GestureSettings>>(STORAGE_KEYS.gestures).then(
        (idbVal) => {
          if (!active || !idbVal || hasUserChangedGesturesRef.current) return;
          const restored = normalizeGestureSettings(idbVal);
          if (!gestureSettingsEqual(restored, gestureSettingsRef.current)) {
            gestureSettingsRef.current = restored;
            writeStorageSync(STORAGE_KEYS.gestures, restored);
            setGestureSettings(restored);
          }
        },
      );
    }

    const flushGestures = () => {
      writeStorageSync(STORAGE_KEYS.gestures, gestureSettingsRef.current);
      void writePrefToIdb(STORAGE_KEYS.gestures, gestureSettingsRef.current);
    };

    const syncGesturesFromStorage = () => {
      try {
        const raw = localStorage.getItem(STORAGE_KEYS.gestures);
        if (raw) {
          const parsed = normalizeGestureSettings(
            JSON.parse(raw) as Partial<GestureSettings>,
          );
          if (!gestureSettingsEqual(parsed, gestureSettingsRef.current)) {
            gestureSettingsRef.current = parsed;
            setGestureSettings(parsed);
          }
          return;
        }
      } catch {
        // Ignore parse error
      }
      // If localStorage was cleared while sleeping, restore from memory/IDB
      writeStorageSync(STORAGE_KEYS.gestures, gestureSettingsRef.current);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushGestures();
      } else if (document.visibilityState === 'visible') {
        syncGesturesFromStorage();
      }
    };

    const handlePageShow = () => {
      syncGesturesFromStorage();
    };

    window.addEventListener('pagehide', flushGestures);
    window.addEventListener('beforeunload', flushGestures);
    window.addEventListener('pageshow', handlePageShow);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      active = false;
      window.removeEventListener('pagehide', flushGestures);
      window.removeEventListener('beforeunload', flushGestures);
      window.removeEventListener('pageshow', handlePageShow);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  const setVerseHighlight = (
    item: Omit<HighlightItem, 'updatedAt'>,
    alsoBookmark = false,
  ) => {
    setHighlights((prev) => ({
      ...prev,
      [item.key]: { ...item, updatedAt: Date.now() },
    }));
    if (alsoBookmark) {
      addBookmark({
        key: item.key,
        book: item.book,
        bookUk: item.bookUk,
        chapter: item.chapter,
        verse: item.verse,
        text: item.text,
        selectedText: item.selectedText,
        color: item.color,
      });
    }
  };

  const removeVerseHighlight = (verseKey: string) => {
    setHighlights((prev) => {
      const next = { ...prev };
      delete next[verseKey];
      return next;
    });
  };

  const addBookmark = (
    payload: Omit<BookmarkItem, 'id' | 'createdAt'>,
  ) => {
    setBookmarks((prev) => {
      const existsIdx = prev.findIndex(
        (b) => b.key === payload.key && (b.selectedText || '') === (payload.selectedText || ''),
      );
      if (existsIdx !== -1) {
        const updated = [...prev];
        updated[existsIdx] = {
          ...updated[existsIdx],
          ...payload,
        };
        return updated;
      }
      return [
        {
          ...payload,
          id: `${payload.key}::${Date.now()}`,
          createdAt: Date.now(),
        },
        ...prev,
      ];
    });
  };

  const removeBookmark = (id: string) => {
    setBookmarks((prev) => prev.filter((b) => b.id !== id));
  };

  const isVerseBookmarked = (verseKey: string) =>
    bookmarks.some((b) => b.key === verseKey);

  const saveNote = (payload: Omit<NoteItem, 'updatedAt'>) => {
    const trimmed = payload.content.trim();
    if (!trimmed) {
      deleteNote(payload.key);
      return;
    }
    setNotes((prev) => ({
      ...prev,
      [payload.key]: { ...payload, content: trimmed, updatedAt: Date.now() },
    }));
  };

  const deleteNote = (verseKey: string) => {
    setNotes((prev) => {
      const next = { ...prev };
      delete next[verseKey];
      return next;
    });
  };

  const toggleHoverOption = (field: keyof HoverSettings) => {
    setHoverSettings((prev) => {
      const next = {
        ...prev,
        [field]: !prev[field],
      };
      writeStorageSync(STORAGE_KEYS.hover, next);
      return next;
    });
  };

  const setReadingMode = (readingMode: ReadingMode) => {
    setReaderSettings((prev) => {
      const next = {
        ...prev,
        readingMode,
      };
      writeStorageSync(STORAGE_KEYS.reader, next);
      return next;
    });
  };

  const setFontSizeIndex = (fontSizeIndex: number) => {
    setReaderSettings((prev) => {
      const next = {
        ...prev,
        fontSizeIndex,
      };
      writeStorageSync(STORAGE_KEYS.reader, next);
      return next;
    });
  };

  const togglePolytonicText = () => {
    setReaderSettings((prev) => {
      const next = {
        ...prev,
        usePolytonicText: !prev.usePolytonicText,
      };
      writeStorageSync(STORAGE_KEYS.reader, next);
      return next;
    });
  };

  const setGestureAction = (
    gesture: WordGestureType,
    action: WordGestureAction,
  ) => {
    hasUserChangedGesturesRef.current = true;
    setGestureSettings((prev) => {
      const next = {
        ...prev,
        [gesture]: action,
      };
      gestureSettingsRef.current = next;
      writeStorageSync(STORAGE_KEYS.gestures, next);
      void writePrefToIdb(STORAGE_KEYS.gestures, next);
      return next;
    });
  };

  return {
    highlights,
    bookmarks,
    notes,
    hoverSettings,
    readerSettings,
    gestureSettings,
    setVerseHighlight,
    removeVerseHighlight,
    addBookmark,
    removeBookmark,
    isVerseBookmarked,
    saveNote,
    deleteNote,
    toggleHoverOption,
    setReadingMode,
    setFontSizeIndex,
    togglePolytonicText,
    setGestureAction,
  };
}
