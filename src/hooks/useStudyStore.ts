import { useEffect, useState } from 'react';
import {
  flushDurableSnapshotNow,
  getLatestSnapshot,
  hydrateDurableSnapshot,
  isSliceDirty,
  readLocalJson,
  saveDurableSlice,
  seedSliceFromLocalIfPresent,
  writeLocalJsonSync,
} from '../data/persistentState';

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

export const DEFAULT_HOVER_SETTINGS: HoverSettings = {
  showStrong: true,
  showParsing: true,
  showMeaning: true,
};

export const DEFAULT_READER_SETTINGS: ReaderSettings = {
  readingMode: 'verse',
  fontSizeIndex: 19,
  usePolytonicText: false,
};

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

export const STUDY_STORAGE_KEYS = {
  highlights: 'bgreek_highlights_v1',
  bookmarks: 'bgreek_bookmarks_v1',
  notes: 'bgreek_notes_v1',
  hover: 'bgreek_hover_settings_v1',
  reader: 'bgreek_reader_settings_v1',
  gestures: 'bgreek_gesture_settings_v1',
  session: 'bgreek_last_session_v1',
};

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

function normalizeHoverSettings(
  raw: Partial<HoverSettings> | null | undefined,
): HoverSettings {
  return {
    showStrong:
      typeof raw?.showStrong === 'boolean'
        ? raw.showStrong
        : DEFAULT_HOVER_SETTINGS.showStrong,
    showParsing:
      typeof raw?.showParsing === 'boolean'
        ? raw.showParsing
        : DEFAULT_HOVER_SETTINGS.showParsing,
    showMeaning:
      typeof raw?.showMeaning === 'boolean'
        ? raw.showMeaning
        : DEFAULT_HOVER_SETTINGS.showMeaning,
  };
}

function normalizeReaderSettings(
  raw: Partial<ReaderSettings> | null | undefined,
): ReaderSettings {
  return {
    readingMode: raw?.readingMode === 'paragraph' ? 'paragraph' : 'verse',
    fontSizeIndex:
      typeof raw?.fontSizeIndex === 'number' && Number.isFinite(raw.fontSizeIndex)
        ? raw.fontSizeIndex
        : DEFAULT_READER_SETTINGS.fontSizeIndex,
    usePolytonicText:
      typeof raw?.usePolytonicText === 'boolean'
        ? raw.usePolytonicText
        : DEFAULT_READER_SETTINGS.usePolytonicText,
  };
}

function readInitialGestureSettings(): GestureSettings {
  const stored = readLocalJson<Partial<GestureSettings>>(STUDY_STORAGE_KEYS.gestures);
  if (stored) {
    const norm = normalizeGestureSettings(stored);
    seedSliceFromLocalIfPresent('gestureSettings', norm);
    return norm;
  }
  const session = readLocalJson<{ gestureSettings?: Partial<GestureSettings> }>(
    STUDY_STORAGE_KEYS.session,
  );
  if (session?.gestureSettings) {
    const norm = normalizeGestureSettings(session.gestureSettings);
    seedSliceFromLocalIfPresent('gestureSettings', norm);
    return norm;
  }
  return { ...DEFAULT_GESTURE_SETTINGS };
}

export function useStudyStore() {
  const [highlights, setHighlights] = useState<Record<string, HighlightItem>>(() => {
    const stored = readLocalJson<Record<string, HighlightItem>>(
      STUDY_STORAGE_KEYS.highlights,
    );
    if (stored && typeof stored === 'object') {
      seedSliceFromLocalIfPresent('highlights', stored);
      return stored;
    }
    return {};
  });

  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>(() => {
    const stored = readLocalJson<BookmarkItem[]>(STUDY_STORAGE_KEYS.bookmarks);
    if (Array.isArray(stored)) {
      seedSliceFromLocalIfPresent('bookmarks', stored);
      return stored;
    }
    return [];
  });

  const [notes, setNotes] = useState<Record<string, NoteItem>>(() => {
    const stored = readLocalJson<Record<string, NoteItem>>(STUDY_STORAGE_KEYS.notes);
    if (stored && typeof stored === 'object') {
      seedSliceFromLocalIfPresent('notes', stored);
      return stored;
    }
    return {};
  });

  const [hoverSettings, setHoverSettings] = useState<HoverSettings>(() => {
    const stored = readLocalJson<Partial<HoverSettings>>(STUDY_STORAGE_KEYS.hover);
    if (stored && typeof stored === 'object') {
      const norm = normalizeHoverSettings(stored);
      seedSliceFromLocalIfPresent('hoverSettings', norm);
      return norm;
    }
    return { ...DEFAULT_HOVER_SETTINGS };
  });

  const [readerSettings, setReaderSettings] = useState<ReaderSettings>(() => {
    const stored = readLocalJson<Partial<ReaderSettings>>(STUDY_STORAGE_KEYS.reader);
    if (stored && typeof stored === 'object') {
      const norm = normalizeReaderSettings(stored);
      seedSliceFromLocalIfPresent('readerSettings', norm);
      return norm;
    }
    return { ...DEFAULT_READER_SETTINGS };
  });

  const [gestureSettings, setGestureSettings] = useState<GestureSettings>(() =>
    readInitialGestureSettings(),
  );

  // Hydrate missing slices from IndexedDB / CacheStorage (without overwriting with defaults)
  useEffect(() => {
    let active = true;

    void hydrateDurableSnapshot().then((snapshot) => {
      if (!active || !snapshot) return;

      if (
        !isSliceDirty('highlights') &&
        !readLocalJson(STUDY_STORAGE_KEYS.highlights) &&
        snapshot.highlights &&
        typeof snapshot.highlights === 'object'
      ) {
        const hl = snapshot.highlights as Record<string, HighlightItem>;
        writeLocalJsonSync(STUDY_STORAGE_KEYS.highlights, hl);
        setHighlights(hl);
      }

      if (
        !isSliceDirty('bookmarks') &&
        !readLocalJson(STUDY_STORAGE_KEYS.bookmarks) &&
        Array.isArray(snapshot.bookmarks)
      ) {
        const bms = snapshot.bookmarks as BookmarkItem[];
        writeLocalJsonSync(STUDY_STORAGE_KEYS.bookmarks, bms);
        setBookmarks(bms);
      }

      if (
        !isSliceDirty('notes') &&
        !readLocalJson(STUDY_STORAGE_KEYS.notes) &&
        snapshot.notes &&
        typeof snapshot.notes === 'object'
      ) {
        const nt = snapshot.notes as Record<string, NoteItem>;
        writeLocalJsonSync(STUDY_STORAGE_KEYS.notes, nt);
        setNotes(nt);
      }

      if (
        !isSliceDirty('hoverSettings') &&
        !readLocalJson(STUDY_STORAGE_KEYS.hover) &&
        snapshot.hoverSettings &&
        typeof snapshot.hoverSettings === 'object'
      ) {
        const hs = normalizeHoverSettings(
          snapshot.hoverSettings as Partial<HoverSettings>,
        );
        writeLocalJsonSync(STUDY_STORAGE_KEYS.hover, hs);
        setHoverSettings(hs);
      }

      if (
        !isSliceDirty('readerSettings') &&
        !readLocalJson(STUDY_STORAGE_KEYS.reader) &&
        snapshot.readerSettings &&
        typeof snapshot.readerSettings === 'object'
      ) {
        const rs = normalizeReaderSettings(
          snapshot.readerSettings as Partial<ReaderSettings>,
        );
        writeLocalJsonSync(STUDY_STORAGE_KEYS.reader, rs);
        setReaderSettings(rs);
      }

      if (
        !isSliceDirty('gestureSettings') &&
        !readLocalJson(STUDY_STORAGE_KEYS.gestures) &&
        snapshot.gestureSettings &&
        typeof snapshot.gestureSettings === 'object'
      ) {
        const gs = normalizeGestureSettings(
          snapshot.gestureSettings as Partial<GestureSettings>,
        );
        writeLocalJsonSync(STUDY_STORAGE_KEYS.gestures, gs);
        setGestureSettings(gs);
      }
    });

    const handleFlush = () => {
      flushDurableSnapshotNow();
    };

    const syncLocalFromDurableSnapshot = () => {
      const snap = getLatestSnapshot();
      try {
        if (
          snap.highlights !== undefined &&
          localStorage.getItem(STUDY_STORAGE_KEYS.highlights) === null
        ) {
          writeLocalJsonSync(STUDY_STORAGE_KEYS.highlights, snap.highlights);
        }
        if (
          snap.bookmarks !== undefined &&
          localStorage.getItem(STUDY_STORAGE_KEYS.bookmarks) === null
        ) {
          writeLocalJsonSync(STUDY_STORAGE_KEYS.bookmarks, snap.bookmarks);
        }
        if (
          snap.notes !== undefined &&
          localStorage.getItem(STUDY_STORAGE_KEYS.notes) === null
        ) {
          writeLocalJsonSync(STUDY_STORAGE_KEYS.notes, snap.notes);
        }
        if (
          snap.hoverSettings !== undefined &&
          localStorage.getItem(STUDY_STORAGE_KEYS.hover) === null
        ) {
          writeLocalJsonSync(STUDY_STORAGE_KEYS.hover, snap.hoverSettings);
        }
        if (
          snap.readerSettings !== undefined &&
          localStorage.getItem(STUDY_STORAGE_KEYS.reader) === null
        ) {
          writeLocalJsonSync(STUDY_STORAGE_KEYS.reader, snap.readerSettings);
        }
        if (
          snap.gestureSettings !== undefined &&
          localStorage.getItem(STUDY_STORAGE_KEYS.gestures) === null
        ) {
          writeLocalJsonSync(STUDY_STORAGE_KEYS.gestures, snap.gestureSettings);
        }
      } catch {
        // Ignore localStorage quota/access errors
      }
      flushDurableSnapshotNow();
    };

    const handleVisibilityOrWake = () => {
      if (document.visibilityState === 'hidden') {
        flushDurableSnapshotNow();
        return;
      }
      if (document.visibilityState === 'visible') {
        syncLocalFromDurableSnapshot();
      }
    };

    window.addEventListener('pagehide', handleFlush);
    window.addEventListener('beforeunload', handleFlush);
    window.addEventListener('pageshow', syncLocalFromDurableSnapshot);
    document.addEventListener('freeze', handleFlush);
    document.addEventListener('resume', syncLocalFromDurableSnapshot);
    document.addEventListener('visibilitychange', handleVisibilityOrWake);

    return () => {
      active = false;
      window.removeEventListener('pagehide', handleFlush);
      window.removeEventListener('beforeunload', handleFlush);
      window.removeEventListener('pageshow', syncLocalFromDurableSnapshot);
      document.removeEventListener('freeze', handleFlush);
      document.removeEventListener('resume', syncLocalFromDurableSnapshot);
      document.removeEventListener('visibilitychange', handleVisibilityOrWake);
    };
  }, []);

  const addBookmark = (payload: Omit<BookmarkItem, 'id' | 'createdAt'>) => {
    setBookmarks((prev) => {
      const existsIdx = prev.findIndex(
        (b) =>
          b.key === payload.key &&
          (b.selectedText || '') === (payload.selectedText || ''),
      );
      let next: BookmarkItem[];
      if (existsIdx !== -1) {
        next = [...prev];
        next[existsIdx] = {
          ...next[existsIdx],
          ...payload,
        };
      } else {
        next = [
          {
            ...payload,
            id: `${payload.key}::${Date.now()}`,
            createdAt: Date.now(),
          },
          ...prev,
        ];
      }
      saveDurableSlice('bookmarks', next, STUDY_STORAGE_KEYS.bookmarks, true);
      return next;
    });
  };

  const setVerseHighlight = (
    item: Omit<HighlightItem, 'updatedAt'>,
    alsoBookmark = false,
  ) => {
    setHighlights((prev) => {
      const next = {
        ...prev,
        [item.key]: { ...item, updatedAt: Date.now() },
      };
      saveDurableSlice('highlights', next, STUDY_STORAGE_KEYS.highlights, true);
      return next;
    });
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
      saveDurableSlice('highlights', next, STUDY_STORAGE_KEYS.highlights, true);
      return next;
    });
  };

  const removeBookmark = (id: string) => {
    setBookmarks((prev) => {
      const next = prev.filter((b) => b.id !== id);
      saveDurableSlice('bookmarks', next, STUDY_STORAGE_KEYS.bookmarks, true);
      return next;
    });
  };

  const isVerseBookmarked = (verseKey: string) =>
    bookmarks.some((b) => b.key === verseKey);

  const deleteNote = (verseKey: string) => {
    setNotes((prev) => {
      const next = { ...prev };
      delete next[verseKey];
      saveDurableSlice('notes', next, STUDY_STORAGE_KEYS.notes, true);
      return next;
    });
  };

  const saveNote = (payload: Omit<NoteItem, 'updatedAt'>) => {
    const trimmed = payload.content.trim();
    if (!trimmed) {
      deleteNote(payload.key);
      return;
    }
    setNotes((prev) => {
      const next = {
        ...prev,
        [payload.key]: { ...payload, content: trimmed, updatedAt: Date.now() },
      };
      saveDurableSlice('notes', next, STUDY_STORAGE_KEYS.notes, true);
      return next;
    });
  };

  const toggleHoverOption = (field: keyof HoverSettings) => {
    setHoverSettings((prev) => {
      const next = {
        ...prev,
        [field]: !prev[field],
      };
      saveDurableSlice('hoverSettings', next, STUDY_STORAGE_KEYS.hover, true);
      return next;
    });
  };

  const setReadingMode = (readingMode: ReadingMode) => {
    setReaderSettings((prev) => {
      const next = {
        ...prev,
        readingMode,
      };
      saveDurableSlice('readerSettings', next, STUDY_STORAGE_KEYS.reader, true);
      return next;
    });
  };

  const setFontSizeIndex = (fontSizeIndex: number) => {
    setReaderSettings((prev) => {
      const next = {
        ...prev,
        fontSizeIndex,
      };
      saveDurableSlice('readerSettings', next, STUDY_STORAGE_KEYS.reader, true);
      return next;
    });
  };

  const togglePolytonicText = () => {
    setReaderSettings((prev) => {
      const next = {
        ...prev,
        usePolytonicText: !prev.usePolytonicText,
      };
      saveDurableSlice('readerSettings', next, STUDY_STORAGE_KEYS.reader, true);
      return next;
    });
  };

  const setGestureAction = (
    gesture: WordGestureType,
    action: WordGestureAction,
  ) => {
    setGestureSettings((prev) => {
      const next = {
        ...prev,
        [gesture]: action,
      };
      saveDurableSlice('gestureSettings', next, STUDY_STORAGE_KEYS.gestures, true);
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
