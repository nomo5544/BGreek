import { useEffect, useState } from 'react';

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

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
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

  const [gestureSettings, setGestureSettings] = useState<GestureSettings>(() => {
    const stored = readStorage<Partial<GestureSettings>>(STORAGE_KEYS.gestures, {});
    return {
      singleClick: sanitizeGestureAction(
        stored.singleClick,
        DEFAULT_GESTURE_SETTINGS.singleClick,
      ),
      doubleClick: sanitizeGestureAction(
        stored.doubleClick,
        DEFAULT_GESTURE_SETTINGS.doubleClick,
      ),
      longPress: sanitizeGestureAction(
        stored.longPress,
        DEFAULT_GESTURE_SETTINGS.longPress,
      ),
      swipe: sanitizeGestureAction(stored.swipe, DEFAULT_GESTURE_SETTINGS.swipe),
    };
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.highlights, JSON.stringify(highlights));
    } catch {
      // Ignore storage quota errors
    }
  }, [highlights]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.bookmarks, JSON.stringify(bookmarks));
    } catch {
      // Ignore storage quota errors
    }
  }, [bookmarks]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.notes, JSON.stringify(notes));
    } catch {
      // Ignore storage quota errors
    }
  }, [notes]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.hover, JSON.stringify(hoverSettings));
    } catch {
      // Ignore storage quota errors
    }
  }, [hoverSettings]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.reader, JSON.stringify(readerSettings));
    } catch {
      // Ignore storage quota errors
    }
  }, [readerSettings]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.gestures, JSON.stringify(gestureSettings));
    } catch {
      // Ignore storage quota errors
    }
  }, [gestureSettings]);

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
    setHoverSettings((prev) => ({
      ...prev,
      [field]: !prev[field],
    }));
  };

  const setReadingMode = (readingMode: ReadingMode) => {
    setReaderSettings((prev) => ({
      ...prev,
      readingMode,
    }));
  };

  const setFontSizeIndex = (fontSizeIndex: number) => {
    setReaderSettings((prev) => ({
      ...prev,
      fontSizeIndex,
    }));
  };

  const togglePolytonicText = () => {
    setReaderSettings((prev) => ({
      ...prev,
      usePolytonicText: !prev.usePolytonicText,
    }));
  };

  const setGestureAction = (
    gesture: WordGestureType,
    action: WordGestureAction,
  ) => {
    setGestureSettings((prev) => ({
      ...prev,
      [gesture]: action,
    }));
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
