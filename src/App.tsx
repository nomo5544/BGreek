import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Highlighter,
  Info,
  Menu,
  RefreshCw,
  Search,
  SlidersHorizontal,
  StickyNote,
  X,
} from 'lucide-react';
import { version as APP_VERSION } from '../package.json';
import {
  BOOKS,
  CORPUS_SECTIONS,
  SECTION_LABELS_UK,
  SearchResult,
  VerseEntry,
  countWordOccurrences,
  getAdjacentChapter,
  getBookInfo,
  getChapterVerses,
  normalizeGreek,
  searchExactGreekWord,
  searchVerses,
  searchVersesByIndices,
} from './data/bible';
import {
  BookTokensMap,
  StrongsEntry,
  WordAnalysis,
  buildWordAnalysis,
  countStrongInBookTokens,
  loadBookTokens,
  loadRmacDictionary,
  loadStrongsDictionary,
  loadStrongsVerses,
  loadWordFrequencies,
  lookupStrongByCode,
  warmOfflineDataCache,
} from './data/lexicon';
import {
  FONT_MAX,
  FONT_MIN,
  GestureSettings,
  HIGHLIGHT_SWATCHES,
  HighlightColor,
  WordGestureAction,
  WordGestureType,
  useStudyStore,
} from './hooks/useStudyStore';
import {
  flushDurableSnapshotNow,
  getLatestSnapshot,
  hydrateDurableSnapshot,
  isDurableStateHydrated,
  isSliceDirty,
  readSyncFallbackSlice,
  recheckDurableStoresOnWake,
  saveDurableSlice,
  seedSliceFromLocalIfPresent,
  writeLocalJsonSync,
} from './data/persistentState';
import {
  BottomStudyPanel,
  FrequencyScope,
  StudyPanelTab,
} from './components/BottomStudyPanel';
import { RightStudyPanel } from './components/RightStudyPanel';
import { useStudyPanelLocalState } from './components/studyPanelUtils';
import { WordHoverCard } from './components/WordHoverCard';
import {
  PWAFirstLoadBanner,
  PWAInstallButton,
} from './components/PWAComponents';

const SESSION_STORAGE_KEY = 'bgreek_last_session_v1';
const SCROLL_STORAGE_KEY = 'bgreek_scroll_y_v1';

interface SavedSessionData {
  selectedBook?: string;
  selectedChapter?: number;
  highlightedVerse?: number | null;
  searchQuery?: string;
  searchStrongCode?: string | null;
  searchExactWord?: string | null;
  studyPanelOpen?: boolean;
  studyTab?: StudyPanelTab;
  selectedWord?: WordAnalysis | null;
  selectedStrongCode?: string | null;
  activeVerseForNote?: VerseEntry | null;
  frequencyScope?: FrequencyScope;
  gestureSettings?: GestureSettings;
}

function readLastSession(): { data: SavedSessionData; fromPrimaryLs: boolean } {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SavedSessionData;
      if (parsed && typeof parsed === 'object') {
        seedSliceFromLocalIfPresent('session', parsed);
        return { data: parsed, fromPrimaryLs: true };
      }
    }
  } catch {}
  const fallback = readSyncFallbackSlice('session');
  if (fallback && typeof fallback === 'object') {
    const parsed = fallback as SavedSessionData;
    seedSliceFromLocalIfPresent('session', parsed);
    return { data: parsed, fromPrimaryLs: false };
  }
  return { data: {}, fromPrimaryLs: false };
}

function readSavedScrollY(): number | null {
  try {
    const raw = localStorage.getItem(SCROLL_STORAGE_KEY);
    if (raw !== null) {
      const val = Number(raw);
      if (Number.isFinite(val) && val >= 0) {
        seedSliceFromLocalIfPresent('scrollY', val);
        return val;
      }
    }
  } catch {}
  const fallback = readSyncFallbackSlice('scrollY');
  if (typeof fallback === 'number' && Number.isFinite(fallback) && fallback >= 0) {
    seedSliceFromLocalIfPresent('scrollY', fallback);
    return fallback;
  }
  return null;
}

function writeSavedScrollY(y: number, immediate = false) {
  const rounded = Math.max(0, Math.round(y));
  saveDurableSlice('scrollY', rounded, SCROLL_STORAGE_KEY, immediate);
}

interface SelectionPopupState {
  text: string;
  verse: VerseEntry;
  x: number;
  y: number;
}

export function App() {
  const initialSessionResult = useMemo(() => readLastSession(), []);
  const initialSession = initialSessionResult.data;
  const hasInitialSessionInLs = initialSessionResult.fromPrimaryLs;

  const [selectedBook, setSelectedBook] = useState<string>(() => {
    if (
      typeof initialSession.selectedBook === 'string' &&
      BOOKS.some((b) => b.name === initialSession.selectedBook)
    ) {
      return initialSession.selectedBook;
    }
    return 'Matthew';
  });
  const [selectedChapter, setSelectedChapter] = useState<number>(() => {
    if (typeof initialSession.selectedChapter === 'number') {
      return initialSession.selectedChapter;
    }
    return 1;
  });
  const [highlightedVerse, setHighlightedVerse] = useState<number | null>(() => {
    if (typeof initialSession.highlightedVerse === 'number') {
      return initialSession.highlightedVerse;
    }
    return null;
  });

  const [searchQuery, setSearchQuery] = useState<string>(() =>
    typeof initialSession.searchQuery === 'string' ? initialSession.searchQuery : '',
  );
  const [searchStrongCode, setSearchStrongCode] = useState<string | null>(() =>
    typeof initialSession.searchStrongCode === 'string'
      ? initialSession.searchStrongCode
      : null,
  );
  const [searchExactWord, setSearchExactWord] = useState<string | null>(() =>
    typeof initialSession.searchExactWord === 'string'
      ? initialSession.searchExactWord
      : null,
  );
  const [chapterGridOpen, setChapterGridOpen] = useState<boolean>(false);
  const [expandedBookMenu, setExpandedBookMenu] = useState<string | null>(null);
  const [booksMenuOpen, setBooksMenuOpen] = useState<boolean>(false);
  const [settingsMenuOpen, setSettingsMenuOpen] = useState<boolean>(false);
  const [aboutModalOpen, setAboutModalOpen] = useState<boolean>(false);
  const [isUpdatingApp, setIsUpdatingApp] = useState<boolean>(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [highlightPickerVerse, setHighlightPickerVerse] = useState<string | null>(null);

  const isSearching = searchQuery.trim().length > 0;

  // Lexicon & Morphological state
  const [strongsDict, setStrongsDict] = useState<Record<string, StrongsEntry> | null>(null);
  const [rmacDict, setRmacDict] = useState<Record<string, string> | null>(null);
  const [wordFrequencies, setWordFrequencies] = useState<Record<string, number> | null>(null);
  const [strongsVerses, setStrongsVerses] = useState<Record<string, number[]> | null>(null);
  const [bookTokens, setBookTokens] = useState<BookTokensMap>({});
  const [searchBookTokens, setSearchBookTokens] = useState<Record<string, BookTokensMap>>({});

  // Hover tooltip state
  const [hoveredWord, setHoveredWord] = useState<{
    analysis: WordAnalysis;
    position: { x: number; y: number };
  } | null>(null);

  // Bottom Study Panel state
  const [studyPanelOpen, setStudyPanelOpen] = useState<boolean>(() =>
    typeof initialSession.studyPanelOpen === 'boolean' ? initialSession.studyPanelOpen : false,
  );
  const [studyTab, setStudyTab] = useState<StudyPanelTab>(() => {
    if (
      initialSession.studyTab === 'dictionary' ||
      initialSession.studyTab === 'bookmarks' ||
      initialSession.studyTab === 'notes'
    ) {
      return initialSession.studyTab;
    }
    return 'dictionary';
  });
  const [selectedWord, setSelectedWord] = useState<WordAnalysis | null>(() => {
    if (
      initialSession.selectedWord &&
      typeof initialSession.selectedWord === 'object' &&
      typeof initialSession.selectedWord.polytonic === 'string'
    ) {
      return initialSession.selectedWord;
    }
    return null;
  });
  const [activeVerseForNote, setActiveVerseForNote] = useState<VerseEntry | null>(() => {
    if (
      initialSession.activeVerseForNote &&
      typeof initialSession.activeVerseForNote === 'object' &&
      typeof initialSession.activeVerseForNote.key === 'string'
    ) {
      return initialSession.activeVerseForNote;
    }
    return null;
  });
  const [frequencyScope, setFrequencyScope] = useState<FrequencyScope>(() =>
    initialSession.frequencyScope === 'book' ? 'book' : 'all',
  );

  // Text selection popup state
  const [selectionPopup, setSelectionPopup] = useState<SelectionPopupState | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const settingsMenuRef = useRef<HTMLDivElement>(null);
  const selectionPopupRef = useRef<HTMLDivElement>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const mouseLongPressTimerRef = useRef<number | null>(null);
  const pendingSingleClickTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);
  const suppressNextWordClickRef = useRef(false);
  const touchMovedRef = useRef(false);
  const lastTouchTimeRef = useRef(0);
  const hoveredByGestureRef = useRef(false);
  const mouseHoldStartRef = useRef<{ x: number; y: number } | null>(null);
  const touchStartRef = useRef<{
    x: number;
    y: number;
    time: number;
    verseKey: string;
    wordIndex: number | null;
    target: EventTarget | null;
  } | null>(null);
  const lastTapRef = useRef<{
    time: number;
    x: number;
    y: number;
    verseKey: string;
    wordIndex: number | null;
  } | null>(null);
  const hasRestoredScrollRef = useRef(false);
  const pendingScrollRestoreRef = useRef<number | null>(readSavedScrollY());
  const shouldScrollToHighlightedVerseRef = useRef(false);
  const legacyStrongRestoredRef = useRef(false);
  const [isSessionHydrated, setIsSessionHydrated] = useState<boolean>(hasInitialSessionInLs);

  const {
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
    setStudyPanelPosition,
    setGestureAction,
  } = useStudyStore();

  const {
    readingMode,
    fontSizeIndex,
    usePolytonicText,
    studyPanelPosition,
  } = readerSettings;

  const [noteFocusTrigger, setNoteFocusTrigger] = useState(0);
  const {
    dictSearch,
    setDictSearch,
    colorFilter,
    setColorFilter,
    noteDraft,
    setNoteDraft,
  } = useStudyPanelLocalState(activeVerseForNote, notes);

  const currentBook = useMemo(
    () => getBookInfo(selectedBook) ?? BOOKS[0],
    [selectedBook],
  );

  const verses = useMemo(
    () => getChapterVerses(currentBook.name, selectedChapter),
    [currentBook.name, selectedChapter],
  );

  const prevTarget = useMemo(
    () => getAdjacentChapter(currentBook.name, selectedChapter, -1),
    [currentBook.name, selectedChapter],
  );

  const nextTarget = useMemo(
    () => getAdjacentChapter(currentBook.name, selectedChapter, 1),
    [currentBook.name, selectedChapter],
  );

  const searchOutput = useMemo(() => {
    const bookFilter = frequencyScope === 'book' ? currentBook.name : undefined;
    if (searchStrongCode) {
      if (!strongsVerses) {
        return { results: [] as SearchResult[], totalMatches: 0 };
      }
      return searchVersesByIndices(
        strongsVerses[searchStrongCode] ?? [],
        300,
        bookFilter,
      );
    }
    if (searchExactWord) {
      return searchExactGreekWord(searchExactWord, 300, bookFilter);
    }
    return searchVerses(searchQuery, 200, bookFilter);
  }, [
    searchQuery,
    searchStrongCode,
    searchExactWord,
    strongsVerses,
    frequencyScope,
    currentBook.name,
  ]);

  const currentFont = useMemo(() => {
    const size = fontSizeIndex;
    return {
      textStyle: { fontSize: `${size}px`, lineHeight: 1.85 },
      supStyle: { fontSize: `${Math.max(11, Math.round(size * 0.65))}px` },
    };
  }, [fontSizeIndex]);

  const wordFreqTotal = useMemo(() => {
    if (!selectedWord) return null;
    if (selectedWord.strongs && selectedWord.strongs !== '—') {
      if (!wordFrequencies) return null;
      return wordFrequencies[selectedWord.strongs] ?? 0;
    }
    return countWordOccurrences(selectedWord.rawWord);
  }, [selectedWord, wordFrequencies]);

  const wordFreqInBook = useMemo(() => {
    if (!selectedWord) return null;
    if (selectedWord.strongs && selectedWord.strongs !== '—') {
      if (Object.keys(bookTokens).length === 0) return null;
      return countStrongInBookTokens(selectedWord.strongs, bookTokens);
    }
    return countWordOccurrences(selectedWord.rawWord, currentBook.name);
  }, [selectedWord, bookTokens, currentBook.name]);

  // Save last session state accurately (skipping mount overwrite until IDB/Cache hydration finishes)
  useEffect(() => {
    if (!isSessionHydrated) {
      return;
    }
    const payload: SavedSessionData = {
      selectedBook,
      selectedChapter,
      highlightedVerse,
      searchQuery,
      searchStrongCode,
      searchExactWord,
      studyPanelOpen,
      studyTab,
      selectedWord,
      selectedStrongCode:
        selectedWord?.strongs && selectedWord.strongs !== '—'
          ? selectedWord.strongs
          : initialSession.selectedStrongCode ?? null,
      activeVerseForNote,
      frequencyScope,
      gestureSettings,
    };
    saveDurableSlice('session', payload, SESSION_STORAGE_KEY, true);
  }, [
    isSessionHydrated,
    selectedBook,
    selectedChapter,
    highlightedVerse,
    searchQuery,
    searchStrongCode,
    searchExactWord,
    studyPanelOpen,
    studyTab,
    selectedWord,
    activeVerseForNote,
    frequencyScope,
    gestureSettings,
    initialSession.selectedStrongCode,
  ]);

  // Hydrate last opened place & scroll position from IDB/CacheStorage if localStorage was wiped
  useEffect(() => {
    let active = true;
    let restoreTimer: number | undefined;
    let restoreRaf: number | undefined;

    void hydrateDurableSnapshot().then((snapshot) => {
      if (!active) return;

      const restoredSession =
        !isSliceDirty('session') &&
        !hasInitialSessionInLs &&
        snapshot?.session &&
        typeof snapshot.session === 'object'
          ? (snapshot.session as SavedSessionData)
          : null;

      if (restoredSession) {
        if (
          typeof restoredSession.selectedBook === 'string' &&
          BOOKS.some((b) => b.name === restoredSession.selectedBook)
        ) {
          setSelectedBook(restoredSession.selectedBook);
        }
        if (typeof restoredSession.selectedChapter === 'number') {
          setSelectedChapter(restoredSession.selectedChapter);
        }
        if (
          typeof restoredSession.highlightedVerse === 'number' ||
          restoredSession.highlightedVerse === null
        ) {
          setHighlightedVerse(restoredSession.highlightedVerse ?? null);
        }
        if (typeof restoredSession.searchQuery === 'string') {
          setSearchQuery(restoredSession.searchQuery);
        }
        if (
          typeof restoredSession.searchStrongCode === 'string' ||
          restoredSession.searchStrongCode === null
        ) {
          setSearchStrongCode(restoredSession.searchStrongCode ?? null);
        }
        if (
          typeof restoredSession.searchExactWord === 'string' ||
          restoredSession.searchExactWord === null
        ) {
          setSearchExactWord(restoredSession.searchExactWord ?? null);
        }
        if (typeof restoredSession.studyPanelOpen === 'boolean') {
          setStudyPanelOpen(restoredSession.studyPanelOpen);
        }
        if (
          restoredSession.studyTab === 'dictionary' ||
          restoredSession.studyTab === 'bookmarks' ||
          restoredSession.studyTab === 'notes'
        ) {
          setStudyTab(restoredSession.studyTab);
        }
        if (
          restoredSession.selectedWord &&
          typeof restoredSession.selectedWord === 'object' &&
          typeof restoredSession.selectedWord.polytonic === 'string'
        ) {
          setSelectedWord(restoredSession.selectedWord);
        }
        if (
          restoredSession.activeVerseForNote &&
          typeof restoredSession.activeVerseForNote === 'object' &&
          typeof restoredSession.activeVerseForNote.key === 'string'
        ) {
          setActiveVerseForNote(restoredSession.activeVerseForNote);
        }
        if (restoredSession.frequencyScope === 'book' || restoredSession.frequencyScope === 'all') {
          setFrequencyScope(restoredSession.frequencyScope);
        }
        writeLocalJsonSync(SESSION_STORAGE_KEY, restoredSession);
      }

      const restoredScrollY =
        !isSliceDirty('scrollY') &&
        pendingScrollRestoreRef.current === null &&
        typeof snapshot?.scrollY === 'number' &&
        Number.isFinite(snapshot.scrollY) &&
        snapshot.scrollY > 0
          ? snapshot.scrollY
          : null;

      if (restoredScrollY !== null) {
        hasRestoredScrollRef.current = false;
        writeLocalJsonSync(SCROLL_STORAGE_KEY, restoredScrollY);
        restoreRaf = window.requestAnimationFrame(() => {
          window.scrollTo({ top: restoredScrollY, behavior: 'auto' });
          restoreTimer = window.setTimeout(() => {
            window.scrollTo({ top: restoredScrollY, behavior: 'auto' });
            hasRestoredScrollRef.current = true;
          }, 160);
        });
      } else if (pendingScrollRestoreRef.current === null) {
        hasRestoredScrollRef.current = true;
      }

      setIsSessionHydrated(true);
    });

    return () => {
      active = false;
      if (restoreRaf) window.cancelAnimationFrame(restoreRaf);
      if (restoreTimer) window.clearTimeout(restoreTimer);
    };
  }, [hasInitialSessionInLs]);

  // Backward-compatible fallback if an older session saved only selectedStrongCode
  useEffect(() => {
    if (
      !legacyStrongRestoredRef.current &&
      strongsDict &&
      !selectedWord &&
      initialSession.selectedStrongCode
    ) {
      legacyStrongRestoredRef.current = true;
      const hit = lookupStrongByCode(initialSession.selectedStrongCode, strongsDict);
      if (hit) {
        const analysis = buildWordAnalysis(
          hit.entry.l,
          [hit.code, '—', hit.entry.l],
          strongsDict,
          rmacDict,
          `${selectedBook} ${selectedChapter}:1`,
          0,
        );
        setSelectedWord(analysis);
      }
    }
  }, [strongsDict, rmacDict, selectedWord, initialSession.selectedStrongCode, selectedBook, selectedChapter]);

  // Load Strong's, RMAC dictionaries, word frequency map, and Strong's verse index once
  useEffect(() => {
    let active = true;
    const loadCoreDictionaries = () => {
      loadStrongsDictionary()
        .then((d) => active && setStrongsDict(d))
        .catch(() => {});
      loadRmacDictionary()
        .then((d) => active && setRmacDict(d))
        .catch(() => {});
      loadWordFrequencies()
        .then((d) => active && setWordFrequencies(d))
        .catch(() => {});
      loadStrongsVerses()
        .then((d) => active && setStrongsVerses(d))
        .catch(() => {});
    };

    loadCoreDictionaries();

    const warmupTimer = window.setTimeout(() => {
      if (active) {
        void warmOfflineDataCache(BOOKS.map((b) => b.slug));
      }
    }, 1500);

    const handleOnline = () => {
      if (!active) return;
      loadCoreDictionaries();
      void warmOfflineDataCache(BOOKS.map((b) => b.slug));
    };
    window.addEventListener('online', handleOnline);

    return () => {
      active = false;
      window.clearTimeout(warmupTimer);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  // Load per-book word annotations whenever book changes
  useEffect(() => {
    let active = true;
    loadBookTokens(currentBook.slug)
      .then((tokens) => active && setBookTokens(tokens))
      .catch(() => active && setBookTokens({}));
    return () => {
      active = false;
    };
  }, [currentBook.slug]);

  // Load book tokens for books shown in search results (for Strong's/polytonic highlighting)
  useEffect(() => {
    if (!isSearching || searchOutput.results.length === 0) return;
    if (!searchStrongCode && !searchExactWord && !usePolytonicText) return;

    const slugsToLoad = new Set<string>();
    for (const item of searchOutput.results) {
      const info = getBookInfo(item.book);
      if (info && !searchBookTokens[info.slug]) {
        slugsToLoad.add(info.slug);
      }
    }
    if (slugsToLoad.size === 0) return;

    let active = true;
    Promise.all(
      Array.from(slugsToLoad).map(async (slug) => {
        const tokens = await loadBookTokens(slug);
        return [slug, tokens] as const;
      }),
    )
      .then((entries) => {
        if (!active) return;
        setSearchBookTokens((prev) => {
          const next = { ...prev };
          for (const [slug, tokens] of entries) {
            next[slug] = tokens;
          }
          return next;
        });
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [isSearching, searchOutput.results, searchStrongCode, searchExactWord, usePolytonicText, searchBookTokens]);

  // Keyboard shortcut '/' to focus search
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
      if (event.key === 'Escape') {
        setBooksMenuOpen(false);
        setSettingsMenuOpen(false);
        setAboutModalOpen(false);
        setHighlightPickerVerse(null);
        setSelectionPopup(null);
        setHoveredWord(null);
        hoveredByGestureRef.current = false;
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Close settings dropdown on outside click
  useEffect(() => {
    if (!settingsMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (settingsMenuRef.current && !settingsMenuRef.current.contains(e.target as Node)) {
        setSettingsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [settingsMenuOpen]);

  // Restore exact scroll position on initial load and persist scroll changes continuously
  useEffect(() => {
    const targetY = pendingScrollRestoreRef.current;
    let timer1: number | undefined;
    let rafId: number | undefined;

    if (targetY !== null && targetY > 0) {
      rafId = window.requestAnimationFrame(() => {
        window.scrollTo({ top: targetY, behavior: 'auto' });
        timer1 = window.setTimeout(() => {
          window.scrollTo({ top: targetY, behavior: 'auto' });
          hasRestoredScrollRef.current = true;
          pendingScrollRestoreRef.current = null;
        }, 90);
      });
    } else if (targetY !== null || isDurableStateHydrated()) {
      rafId = window.requestAnimationFrame(() => {
        hasRestoredScrollRef.current = true;
        pendingScrollRestoreRef.current = null;
      });
    }

    let scrollSaveTimeout: number | undefined;
    const handleScroll = () => {
      if (!hasRestoredScrollRef.current) return;
      if (scrollSaveTimeout) window.clearTimeout(scrollSaveTimeout);
      scrollSaveTimeout = window.setTimeout(() => {
        writeSavedScrollY(window.scrollY);
      }, 100);
    };

    const handleImmediateSave = () => {
      if (hasRestoredScrollRef.current) {
        writeSavedScrollY(window.scrollY, true);
      }
      flushDurableSnapshotNow();
    };

    const applySessionAndScrollFromSnap = (snap: ReturnType<typeof getLatestSnapshot>) => {
      try {
        if (snap.session && localStorage.getItem(SESSION_STORAGE_KEY) === null) {
          writeLocalJsonSync(SESSION_STORAGE_KEY, snap.session);
        }
        if (
          typeof snap.scrollY === 'number' &&
          localStorage.getItem(SCROLL_STORAGE_KEY) === null
        ) {
          writeLocalJsonSync(SCROLL_STORAGE_KEY, snap.scrollY);
        }
      } catch {
        // Ignore localStorage access errors
      }
    };

    const syncSessionAndScrollFromDurable = () => {
      applySessionAndScrollFromSnap(getLatestSnapshot());
      void recheckDurableStoresOnWake().then((rechecked) => {
        if (rechecked) {
          applySessionAndScrollFromSnap(rechecked);
        }
        flushDurableSnapshotNow();
      });
    };

    const handleVisibilityOrWake = () => {
      if (document.visibilityState === 'hidden') {
        handleImmediateSave();
        return;
      }
      if (document.visibilityState === 'visible') {
        syncSessionAndScrollFromDurable();
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('pagehide', handleImmediateSave);
    window.addEventListener('beforeunload', handleImmediateSave);
    window.addEventListener('pageshow', syncSessionAndScrollFromDurable);
    window.addEventListener('focus', syncSessionAndScrollFromDurable);
    document.addEventListener('freeze', handleImmediateSave);
    document.addEventListener('resume', syncSessionAndScrollFromDurable);
    document.addEventListener('visibilitychange', handleVisibilityOrWake);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (timer1) window.clearTimeout(timer1);
      if (scrollSaveTimeout) window.clearTimeout(scrollSaveTimeout);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('pagehide', handleImmediateSave);
      window.removeEventListener('beforeunload', handleImmediateSave);
      window.removeEventListener('pageshow', syncSessionAndScrollFromDurable);
      window.removeEventListener('focus', syncSessionAndScrollFromDurable);
      document.removeEventListener('freeze', handleImmediateSave);
      document.removeEventListener('resume', syncSessionAndScrollFromDurable);
      document.removeEventListener('visibilitychange', handleVisibilityOrWake);
    };
  }, []);

  // Scroll highlighted verse into view only when explicitly navigating to a verse
  useEffect(() => {
    if (!shouldScrollToHighlightedVerseRef.current || highlightedVerse === null) return;
    shouldScrollToHighlightedVerseRef.current = false;
    const el = document.getElementById(`verse-${highlightedVerse}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlightedVerse, selectedBook, selectedChapter]);

  // Close selection popup when clicking or tapping outside it
  useEffect(() => {
    if (!selectionPopup) return;
    const handleOutsidePointerDown = (e: PointerEvent) => {
      if (selectionPopupRef.current && !selectionPopupRef.current.contains(e.target as Node)) {
        setSelectionPopup(null);
      }
    };
    document.addEventListener('pointerdown', handleOutsidePointerDown);
    return () => document.removeEventListener('pointerdown', handleOutsidePointerDown);
  }, [selectionPopup]);

  // Dismiss gesture-triggered hover tooltip on pointerdown or scroll
  useEffect(() => {
    if (!hoveredWord) return;
    const handleDismiss = () => {
      if (hoveredByGestureRef.current) {
        hoveredByGestureRef.current = false;
        setHoveredWord(null);
      }
    };
    document.addEventListener('pointerdown', handleDismiss);
    window.addEventListener('scroll', handleDismiss, { passive: true });
    return () => {
      document.removeEventListener('pointerdown', handleDismiss);
      window.removeEventListener('scroll', handleDismiss);
    };
  }, [hoveredWord]);

  useEffect(() => {
    const resetTransientGestureState = () => {
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
      if (mouseLongPressTimerRef.current !== null) {
        window.clearTimeout(mouseLongPressTimerRef.current);
        mouseLongPressTimerRef.current = null;
      }
      if (pendingSingleClickTimerRef.current !== null) {
        window.clearTimeout(pendingSingleClickTimerRef.current);
        pendingSingleClickTimerRef.current = null;
      }
      longPressTriggeredRef.current = false;
      suppressNextWordClickRef.current = false;
      touchMovedRef.current = false;
      touchStartRef.current = null;
      lastTapRef.current = null;
      mouseHoldStartRef.current = null;
    };

    window.addEventListener('blur', resetTransientGestureState);
    window.addEventListener('pagehide', resetTransientGestureState);
    window.addEventListener('pageshow', resetTransientGestureState);
    document.addEventListener('visibilitychange', resetTransientGestureState);

    return () => {
      resetTransientGestureState();
      window.removeEventListener('blur', resetTransientGestureState);
      window.removeEventListener('pagehide', resetTransientGestureState);
      window.removeEventListener('pageshow', resetTransientGestureState);
      document.removeEventListener('visibilitychange', resetTransientGestureState);
    };
  }, []);

  const openVerseActionPopup = (
    target: EventTarget | null,
    clientX: number,
    clientY: number,
    explicitVerse?: VerseEntry,
    explicitWordText?: string,
  ): boolean => {
    const targetEl =
      target instanceof HTMLElement ? target : (target as Node | null)?.parentElement;
    let foundVerse = explicitVerse;
    if (!foundVerse) {
      const verseEl = targetEl?.closest('[data-verse-key]') as HTMLElement | null;
      const verseKey = verseEl?.dataset.verseKey;
      if (!verseKey) return false;
      foundVerse = verses.find((v) => v.key === verseKey);
    }
    if (!foundVerse) return false;

    const sel = window.getSelection();
    const selectedText =
      sel && !sel.isCollapsed ? sel.toString().replace(/\s+/g, ' ').trim() : '';
    const wordEl = targetEl?.closest('[data-word-text]') as HTMLElement | null;
    const wordText = wordEl?.dataset.wordText?.trim() || explicitWordText?.trim() || '';
    const text = selectedText.length >= 2 ? selectedText : wordText || foundVerse.text;

    hoveredByGestureRef.current = false;
    setHoveredWord(null);
    setSelectionPopup({
      text,
      verse: foundVerse,
      x: clientX,
      y: clientY,
    });
    return true;
  };

  const executeWordGestureAction = (
    action: WordGestureAction,
    params: {
      verse: VerseEntry;
      rawWord?: string;
      wordIndex?: number | null;
      target?: EventTarget | null;
      clientX: number;
      clientY: number;
      fromGesture?: boolean;
    },
  ) => {
    if (action === 'none') return;

    const {
      verse,
      rawWord,
      wordIndex,
      target,
      clientX,
      clientY,
      fromGesture = true,
    } = params;

    if (action === 'dictionary') {
      if (wordIndex !== null && wordIndex !== undefined && rawWord !== undefined) {
        window.getSelection()?.removeAllRanges();
        setSelectionPopup(null);
        hoveredByGestureRef.current = false;
        setHoveredWord(null);
        const analysis = getWordAnalysis(verse, rawWord, wordIndex);
        setSelectedWord(analysis);
        setActiveVerseForNote(verse);
        setStudyTab('dictionary');
        setStudyPanelOpen(true);
      }
      return;
    }

    if (action === 'bookmarkMenu') {
      window.getSelection()?.removeAllRanges();
      openVerseActionPopup(target ?? null, clientX, clientY, verse, rawWord);
      return;
    }

    if (action === 'hover') {
      if (wordIndex !== null && wordIndex !== undefined && rawWord !== undefined) {
        const analysis = getWordAnalysis(verse, rawWord, wordIndex);
        let posX = clientX;
        let posY = clientY;
        const targetEl =
          target instanceof HTMLElement ? target : (target as Node | null)?.parentElement;
        const wordEl = targetEl?.closest('[data-word-index]') as HTMLElement | null;
        if (wordEl) {
          const rect = wordEl.getBoundingClientRect();
          posX = rect.left + rect.width / 2;
          posY = rect.top;
        }
        setSelectionPopup(null);
        hoveredByGestureRef.current = fromGesture;
        setHoveredWord({
          analysis,
          position: { x: posX, y: posY },
        });
      }
    }
  };

  // Detect text selection inside reading area
  const handleTextSelection = () => {
    if (longPressTriggeredRef.current || suppressNextWordClickRef.current) {
      return;
    }
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) {
      return;
    }
    const text = sel.toString().replace(/\s+/g, ' ').trim();
    if (text.length < 2) {
      return;
    }

    const anchorEl =
      sel.anchorNode?.nodeType === Node.TEXT_NODE
        ? sel.anchorNode.parentElement
        : (sel.anchorNode as HTMLElement | null);
    const verseEl = anchorEl?.closest('[data-verse-key]') as HTMLElement | null;
    const verseKey = verseEl?.dataset.verseKey;
    if (!verseKey) {
      setSelectionPopup(null);
      return;
    }

    const foundVerse = verses.find((v) => v.key === verseKey);
    if (!foundVerse) {
      setSelectionPopup(null);
      return;
    }

    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    setSelectionPopup({
      text,
      verse: foundVerse,
      x: rect.left + rect.width / 2,
      y: rect.top,
    });
  };

  const handleReadingContextMenu = (e: React.MouseEvent) => {
    const targetEl = e.target as HTMLElement | null;
    if (!targetEl?.closest('[data-verse-key]')) return;

    const isRecentTouch = Date.now() - lastTouchTimeRef.current < 850;
    if (longPressTriggeredRef.current || suppressNextWordClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (isRecentTouch) {
      if (gestureSettings.longPress === 'none') {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      if (gestureSettings.longPress === 'bookmarkMenu') {
        openVerseActionPopup(e.target, e.clientX, e.clientY);
      }
      return;
    }

    e.preventDefault();
    e.stopPropagation();
    openVerseActionPopup(e.target, e.clientX, e.clientY);
  };

  const handleReadingMouseDown = (e: React.MouseEvent) => {
    if (mouseLongPressTimerRef.current !== null) {
      window.clearTimeout(mouseLongPressTimerRef.current);
      mouseLongPressTimerRef.current = null;
    }
    if (e.button !== 0) return;
    if (Date.now() - lastTouchTimeRef.current < 850) return;
    if (gestureSettings.longPress === 'none') return;

    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest('button, a, input, textarea')) return;

    const verseEl = targetEl?.closest('[data-verse-key]') as HTMLElement | null;
    const verseKey = verseEl?.dataset.verseKey;
    if (!verseKey) return;

    const foundVerse = verses.find((v) => v.key === verseKey);
    if (!foundVerse) return;

    const wordEl = targetEl?.closest('[data-word-index]') as HTMLElement | null;
    const parsedWordIdx =
      wordEl?.dataset.wordIndex !== undefined ? Number(wordEl.dataset.wordIndex) : NaN;
    const wordIndex = Number.isInteger(parsedWordIdx) ? parsedWordIdx : null;
    const rawWord =
      wordIndex !== null ? foundVerse.text.split(' ')[wordIndex] : undefined;

    const clientX = e.clientX;
    const clientY = e.clientY;
    const target = e.target;

    mouseHoldStartRef.current = { x: clientX, y: clientY };
    mouseLongPressTimerRef.current = window.setTimeout(() => {
      mouseLongPressTimerRef.current = null;
      mouseHoldStartRef.current = null;
      if (pendingSingleClickTimerRef.current !== null) {
        window.clearTimeout(pendingSingleClickTimerRef.current);
        pendingSingleClickTimerRef.current = null;
      }
      longPressTriggeredRef.current = true;
      suppressNextWordClickRef.current = true;
      window.setTimeout(() => {
        suppressNextWordClickRef.current = false;
        longPressTriggeredRef.current = false;
      }, 600);
      executeWordGestureAction(gestureSettings.longPress, {
        verse: foundVerse,
        rawWord,
        wordIndex,
        target,
        clientX,
        clientY,
        fromGesture: true,
      });
    }, 480);
  };

  const handleReadingMouseMove = (e: React.MouseEvent) => {
    if (!mouseHoldStartRef.current || mouseLongPressTimerRef.current === null) return;
    const dist = Math.hypot(
      e.clientX - mouseHoldStartRef.current.x,
      e.clientY - mouseHoldStartRef.current.y,
    );
    if (dist > 6) {
      window.clearTimeout(mouseLongPressTimerRef.current);
      mouseLongPressTimerRef.current = null;
      mouseHoldStartRef.current = null;
    }
  };

  const handleReadingMouseUp = () => {
    if (mouseLongPressTimerRef.current !== null) {
      window.clearTimeout(mouseLongPressTimerRef.current);
      mouseLongPressTimerRef.current = null;
    }
    mouseHoldStartRef.current = null;
    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false;
      return;
    }
    handleTextSelection();
  };

  const handleReadingTouchStart = (e: React.TouchEvent) => {
    lastTouchTimeRef.current = Date.now();
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    if (e.touches.length !== 1) return;

    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest('button, a, input, textarea')) return;

    const verseEl = targetEl?.closest('[data-verse-key]') as HTMLElement | null;
    const verseKey = verseEl?.dataset.verseKey;
    if (!verseKey) return;

    const wordEl = targetEl?.closest('[data-word-index]') as HTMLElement | null;
    const parsedWordIdx =
      wordEl?.dataset.wordIndex !== undefined ? Number(wordEl.dataset.wordIndex) : NaN;
    const wordIndex = Number.isInteger(parsedWordIdx) ? parsedWordIdx : null;

    const touch = e.touches[0];
    const clientX = touch.clientX;
    const clientY = touch.clientY;
    const target = e.target;

    touchMovedRef.current = false;
    longPressTriggeredRef.current = false;
    touchStartRef.current = {
      x: clientX,
      y: clientY,
      time: Date.now(),
      verseKey,
      wordIndex,
      target,
    };

    if (gestureSettings.longPress !== 'none') {
      longPressTimerRef.current = window.setTimeout(() => {
        longPressTimerRef.current = null;
        if (touchMovedRef.current) return;
        const foundVerse = verses.find((v) => v.key === verseKey);
        if (!foundVerse) return;
        const rawWord =
          wordIndex !== null ? foundVerse.text.split(' ')[wordIndex] : undefined;

        if (pendingSingleClickTimerRef.current !== null) {
          window.clearTimeout(pendingSingleClickTimerRef.current);
          pendingSingleClickTimerRef.current = null;
        }
        longPressTriggeredRef.current = true;
        suppressNextWordClickRef.current = true;
        window.setTimeout(() => {
          suppressNextWordClickRef.current = false;
        }, 600);
        window.getSelection()?.removeAllRanges();
        executeWordGestureAction(gestureSettings.longPress, {
          verse: foundVerse,
          rawWord,
          wordIndex,
          target,
          clientX,
          clientY,
          fromGesture: true,
        });
      }, 450);
    }
  };

  const handleReadingTouchMove = (e: React.TouchEvent) => {
    lastTouchTimeRef.current = Date.now();
    if (e.touches.length !== 1 || !touchStartRef.current) {
      touchMovedRef.current = true;
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
      return;
    }
    const touch = e.touches[0];
    const dist = Math.hypot(
      touch.clientX - touchStartRef.current.x,
      touch.clientY - touchStartRef.current.y,
    );
    if (dist > 10) {
      touchMovedRef.current = true;
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
    }
  };

  const handleReadingTouchCancel = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressTriggeredRef.current = false;
    touchMovedRef.current = false;
    touchStartRef.current = null;
  };

  const handleReadingTouchEnd = (e: React.TouchEvent) => {
    lastTouchTimeRef.current = Date.now();
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }

    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false;
      if (e.cancelable) e.preventDefault();
      return;
    }

    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start) return;

    const touch = e.changedTouches[0];
    if (!touch) return;

    if (touchMovedRef.current) {
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      const absDx = Math.abs(dx);
      const absDy = Math.abs(dy);
      const elapsed = Date.now() - start.time;

      if (
        gestureSettings.swipe !== 'none' &&
        start.wordIndex !== null &&
        elapsed <= 650 &&
        absDx >= 18 &&
        absDx <= 180 &&
        absDx > absDy * 1.35 &&
        absDy <= 34
      ) {
        const foundVerse = verses.find((v) => v.key === start.verseKey);
        const words = foundVerse ? foundVerse.text.split(' ') : [];
        const rawWord = words[start.wordIndex];
        if (foundVerse && rawWord) {
          if (pendingSingleClickTimerRef.current !== null) {
            window.clearTimeout(pendingSingleClickTimerRef.current);
            pendingSingleClickTimerRef.current = null;
          }
          suppressNextWordClickRef.current = true;
          window.setTimeout(() => {
            suppressNextWordClickRef.current = false;
          }, 600);
          if (e.cancelable) e.preventDefault();
          executeWordGestureAction(gestureSettings.swipe, {
            verse: foundVerse,
            rawWord,
            wordIndex: start.wordIndex,
            target: start.target,
            clientX: touch.clientX,
            clientY: touch.clientY,
            fromGesture: true,
          });
          return;
        }
      }

      window.setTimeout(() => {
        handleTextSelection();
      }, 60);
      return;
    }

    const now = Date.now();
    const prevTap = lastTapRef.current;
    if (
      gestureSettings.doubleClick !== 'none' &&
      prevTap &&
      now - prevTap.time <= 320 &&
      prevTap.verseKey === start.verseKey &&
      Math.hypot(touch.clientX - prevTap.x, touch.clientY - prevTap.y) <= 32
    ) {
      lastTapRef.current = null;
      if (pendingSingleClickTimerRef.current !== null) {
        window.clearTimeout(pendingSingleClickTimerRef.current);
        pendingSingleClickTimerRef.current = null;
      }
      suppressNextWordClickRef.current = true;
      window.setTimeout(() => {
        suppressNextWordClickRef.current = false;
      }, 600);
      if (e.cancelable) e.preventDefault();
      const foundVerse = verses.find((v) => v.key === start.verseKey);
      if (foundVerse) {
        const resolvedWordIndex = start.wordIndex ?? prevTap.wordIndex;
        const rawWord =
          resolvedWordIndex !== null
            ? foundVerse.text.split(' ')[resolvedWordIndex]
            : undefined;
        executeWordGestureAction(gestureSettings.doubleClick, {
          verse: foundVerse,
          rawWord,
          wordIndex: resolvedWordIndex,
          target: start.target ?? e.target,
          clientX: touch.clientX,
          clientY: touch.clientY,
          fromGesture: true,
        });
      }
      return;
    }

    lastTapRef.current = {
      time: now,
      x: touch.clientX,
      y: touch.clientY,
      verseKey: start.verseKey,
      wordIndex: start.wordIndex,
    };
  };

  const navigateTo = (bookName: string, chapter: number, verse: number | null = null) => {
    shouldScrollToHighlightedVerseRef.current = verse !== null;
    setSelectedBook(bookName);
    setSelectedChapter(chapter);
    setExpandedBookMenu(null);
    setHighlightedVerse(verse);
    setChapterGridOpen(false);
    setBooksMenuOpen(false);
    setSearchQuery('');
    setSearchStrongCode(null);
    setSearchExactWord(null);
    setSelectionPopup(null);
    hoveredByGestureRef.current = false;
    setHoveredWord(null);
    if (verse === null) {
      writeSavedScrollY(0);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleScrollToChapterStart = () => {
    setSearchQuery('');
    setSearchStrongCode(null);
    setSearchExactWord(null);
    setChapterGridOpen(false);
    setBooksMenuOpen(false);
    setSettingsMenuOpen(false);
    setHighlightedVerse(null);
    setSelectionPopup(null);
    writeSavedScrollY(0);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCopyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      // Ignore clipboard error
    }
  };

  const handleCheckAppUpdate = async () => {
    setIsUpdatingApp(true);
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          await reg.update();
          if (reg.waiting) {
            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          }
        }
      }
    } catch {
      // Proceed to reload even if SW update check fails
    }
    window.location.reload();
  };

  const getWordAnalysis = (verse: VerseEntry, rawWord: string, wordIdx: number): WordAnalysis => {
    const cvKey = `${verse.chapter}:${verse.verse}`;
    const tuple = bookTokens[cvKey]?.[wordIdx];
    return buildWordAnalysis(rawWord, tuple, strongsDict, rmacDict, verse.key, wordIdx);
  };

  const handleWordClick = (
    e: React.MouseEvent,
    verse: VerseEntry,
    rawWord: string,
    wordIdx: number,
  ) => {
    if (suppressNextWordClickRef.current) {
      suppressNextWordClickRef.current = false;
      e.stopPropagation();
      return;
    }
    if (longPressTriggeredRef.current) {
      return;
    }
    // Do not hijack drag text selection
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) {
      return;
    }
    e.stopPropagation();

    const action = gestureSettings.singleClick;
    if (action === 'none') {
      return;
    }

    const clientX = e.clientX;
    const clientY = e.clientY;
    const target = e.currentTarget;

    if (pendingSingleClickTimerRef.current !== null) {
      window.clearTimeout(pendingSingleClickTimerRef.current);
      pendingSingleClickTimerRef.current = null;
    }

    if (gestureSettings.doubleClick !== 'none') {
      pendingSingleClickTimerRef.current = window.setTimeout(() => {
        pendingSingleClickTimerRef.current = null;
        executeWordGestureAction(action, {
          verse,
          rawWord,
          wordIndex: wordIdx,
          target,
          clientX,
          clientY,
          fromGesture: true,
        });
      }, 250);
    } else {
      executeWordGestureAction(action, {
        verse,
        rawWord,
        wordIndex: wordIdx,
        target,
        clientX,
        clientY,
        fromGesture: true,
      });
    }
  };

  const handleWordDoubleClick = (
    e: React.MouseEvent,
    verse: VerseEntry,
    rawWord: string,
    wordIdx: number,
  ) => {
    if (suppressNextWordClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    const action = gestureSettings.doubleClick;
    if (action === 'none') {
      return;
    }
    if (pendingSingleClickTimerRef.current !== null) {
      window.clearTimeout(pendingSingleClickTimerRef.current);
      pendingSingleClickTimerRef.current = null;
    }
    e.preventDefault();
    e.stopPropagation();
    window.getSelection()?.removeAllRanges();
    executeWordGestureAction(action, {
      verse,
      rawWord,
      wordIndex: wordIdx,
      target: e.currentTarget,
      clientX: e.clientX,
      clientY: e.clientY,
      fromGesture: true,
    });
  };

  const handleWordHover = (
    e: React.MouseEvent<HTMLElement>,
    verse: VerseEntry,
    rawWord: string,
    wordIdx: number,
  ) => {
    if (!hoverSettings.showStrong && !hoverSettings.showParsing && !hoverSettings.showMeaning) {
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const analysis = getWordAnalysis(verse, rawWord, wordIdx);
    hoveredByGestureRef.current = false;
    setHoveredWord({
      analysis,
      position: {
        x: rect.left + rect.width / 2,
        y: rect.top,
      },
    });
  };

  const handleSelectStrongCode = (code: string) => {
    const hit = lookupStrongByCode(code, strongsDict);
    if (!hit) return;
    setSelectedWord({
      rawWord: hit.entry.l,
      polytonic: hit.entry.l,
      strongs: hit.code,
      rmac: '—',
      parsingUk: 'Словникова форма (лема)',
      lemma: hit.entry.l,
      translit: hit.entry.t,
      meaningUk: hit.entry.m,
      definitionUk: hit.entry.d,
      etymology: hit.entry.e || '',
      verseKey: selectedWord?.verseKey || `${currentBook.name} ${selectedChapter}:1`,
      wordIndex: 0,
    });
    setStudyTab('dictionary');
    setStudyPanelOpen(true);
  };

  const highlightSearchMatch = (text: string, query: string) => {
    const trimmed = query.trim();
    if (!trimmed) return text;
    const normQuery = normalizeGreek(trimmed);
    const normText = normalizeGreek(text);
    const matchIndex = normText.indexOf(normQuery);
    if (matchIndex === -1) return text;

    const start = Math.max(0, Math.min(matchIndex, text.length));
    const end = Math.max(start, Math.min(start + trimmed.length, text.length));
    return (
      <>
        {text.slice(0, start)}
        <mark className="bg-[#357657]/12 text-[#357657] rounded-xs px-0.5 font-semibold">
          {text.slice(start, end)}
        </mark>
        {text.slice(end)}
      </>
    );
  };

  const renderSearchResultText = (item: SearchResult) => {
    const info = getBookInfo(item.book);
    const tokensMap = info ? searchBookTokens[info.slug] : undefined;
    const cvKey = `${item.chapter}:${item.verse}`;
    const tuples = tokensMap?.[cvKey];

    if (searchStrongCode && tuples) {
      const words = item.text.split(' ');
      return words.map((rawWord, idx) => {
        const displayWord = usePolytonicText && tuples[idx]?.[2] ? tuples[idx][2] : rawWord;
        const isMatch = tuples[idx]?.[0] === searchStrongCode;
        return (
          <span key={`${item.key}-sw-${idx}`}>
            {isMatch ? (
              <mark className="bg-[#357657]/12 text-[#357657] rounded-xs px-0.5 font-semibold">
                {displayWord}
              </mark>
            ) : (
              displayWord
            )}
            {idx < words.length - 1 ? ' ' : ''}
          </span>
        );
      });
    }

    if (searchExactWord) {
      const target = normalizeGreek(searchExactWord).replace(/[^\p{L}\p{N}]/gu, '');
      const words = item.text.split(' ');
      return words.map((rawWord, idx) => {
        const displayWord = usePolytonicText && tuples?.[idx]?.[2] ? tuples[idx][2] : rawWord;
        const normWord = normalizeGreek(rawWord).replace(/[^\p{L}\p{N}]/gu, '');
        const isMatch = target.length > 0 && normWord === target;
        return (
          <span key={`${item.key}-ew-${idx}`}>
            {isMatch ? (
              <mark className="bg-[#357657]/12 text-[#357657] rounded-xs px-0.5 font-semibold">
                {displayWord}
              </mark>
            ) : (
              displayWord
            )}
            {idx < words.length - 1 ? ' ' : ''}
          </span>
        );
      });
    }

    return highlightSearchMatch(item.text, searchQuery);
  };

  const renderInteractiveWords = (verse: VerseEntry) => {
    const words = verse.text.split(' ');
    const cvKey = `${verse.chapter}:${verse.verse}`;
    const tuples = bookTokens[cvKey];

    return words.map((rawWord, idx) => {
      const displayWord = usePolytonicText && tuples?.[idx]?.[2] ? tuples[idx][2] : rawWord;
      const isSelectedWord =
        selectedWord?.verseKey === verse.key && selectedWord?.wordIndex === idx;

      return (
        <span key={`${verse.key}-w-${idx}`}>
          <span
            role="button"
            tabIndex={0}
            data-word-text={displayWord}
            data-word-index={idx}
            onClick={(e) => handleWordClick(e, verse, rawWord, idx)}
            onDoubleClick={(e) => handleWordDoubleClick(e, verse, rawWord, idx)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                const analysis = getWordAnalysis(verse, rawWord, idx);
                setSelectedWord(analysis);
                setActiveVerseForNote(verse);
                setStudyTab('dictionary');
                setStudyPanelOpen(true);
              }
            }}
            onMouseEnter={(e) => handleWordHover(e, verse, rawWord, idx)}
            onMouseLeave={() => {
              if (!hoveredByGestureRef.current) {
                setHoveredWord(null);
              }
            }}
            className={`inline rounded-xs px-[1px] transition-colors cursor-pointer touch-pan-y [-webkit-touch-callout:none] hover:bg-[#357657]/10 hover:text-[#357657] focus-visible:outline-2 focus-visible:outline-[#357657] ${
              isSelectedWord ? 'bg-[#357657]/14 text-[#357657] underline decoration-[#357657]/60 underline-offset-4' : ''
            }`}
          >
            {displayWord}
          </span>
          {idx < words.length - 1 ? ' ' : ''}
        </span>
      );
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF9F5] text-[#1C1917]">
      {/* Top Bar: Book/Chapter (scrolls to start) + Prev / Search / Next + Menu */}
      <header className="sticky top-0 z-40 bg-[#FBF9F5]/95 backdrop-blur-xs border-b border-[#E7E2D8]">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 py-2 md:py-0 md:h-16 flex flex-wrap md:flex-nowrap items-center justify-between gap-2 md:gap-4">
          {/* Left: Books Drawer Toggle + Current Book & Chapter (scrolls to chapter start) */}
          <div className="order-1 flex items-center gap-2 sm:gap-2.5 shrink-0 min-w-0 max-w-[68%] md:max-w-[240px] lg:max-w-[290px]">
            <button
              type="button"
              onClick={() => {
                setBooksMenuOpen((v) => {
                  if (!v) setExpandedBookMenu(null);
                  return !v;
                });
              }}
              aria-expanded={booksMenuOpen}
              aria-label="Відкрити зміст книг"
              className="inline-flex items-center gap-1.5 p-2 -ml-1.5 text-[#57534E] hover:text-[#1C1917] hover:bg-[#F1EDE4] rounded-md transition-colors cursor-pointer shrink-0"
            >
              {booksMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <button
              type="button"
              onClick={handleScrollToChapterStart}
              title="Перейти на початок розділу"
              className="font-display text-lg sm:text-xl font-semibold tracking-tight text-[#1C1917] hover:text-[#357657] transition-colors truncate text-left cursor-pointer"
            >
              {currentBook.nameUk} {selectedChapter}
            </button>
          </div>

          {/* Center: Prev Chapter + Search Input + Next Chapter */}
          <div className="order-3 md:order-2 w-full md:w-auto md:flex-1 min-w-0 flex items-center gap-1.5 sm:gap-2 max-w-2xl md:mx-auto">
            <button
              type="button"
              disabled={!prevTarget}
              onClick={() =>
                prevTarget && navigateTo(prevTarget.book, prevTarget.chapter)
              }
              aria-label="Попередній розділ"
              title={
                prevTarget
                  ? `${getBookInfo(prevTarget.book)?.nameUk} ${prevTarget.chapter}`
                  : undefined
              }
              className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs font-medium rounded-md border border-[#D6CEBE] bg-white text-[#292524] hover:bg-[#F1EDE4] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Попередній</span>
            </button>

            <div className="relative flex-1 min-w-0 flex items-center">
              <Search className="w-4 h-4 text-[#78716C] absolute left-3 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchStrongCode(null);
                  setSearchExactWord(null);
                }}
                placeholder="Пошук або посилання (λογος, ів 3 16)..."
                aria-label="Пошук у тексті або за посиланням"
                className="w-full pl-9 pr-8 py-1.5 sm:py-2 text-sm bg-white border border-[#D6CEBE] rounded-md text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus:border-[#357657] transition-colors"
              />
              {isSearching && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSearchStrongCode(null);
                    setSearchExactWord(null);
                  }}
                  aria-label="Очистити пошук"
                  className="absolute right-2 p-1 text-[#78716C] hover:text-[#1C1917] rounded cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={!nextTarget}
              onClick={() =>
                nextTarget && navigateTo(nextTarget.book, nextTarget.chapter)
              }
              aria-label="Наступний розділ"
              title={
                nextTarget
                  ? `${getBookInfo(nextTarget.book)?.nameUk} ${nextTarget.chapter}`
                  : undefined
              }
              className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs font-medium rounded-md border border-[#D6CEBE] bg-white text-[#292524] hover:bg-[#F1EDE4] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="hidden sm:inline">Наступний</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Right: Settings Menu Action */}
          <div ref={settingsMenuRef} className="order-2 md:order-3 relative flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setSettingsMenuOpen((v) => !v)}
              aria-expanded={settingsMenuOpen}
              aria-haspopup="menu"
              className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-1.5 sm:py-2 text-xs font-medium rounded-md border border-[#D6CEBE] bg-white text-[#1C1917] hover:bg-[#F1EDE4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Меню</span>
            </button>

            {settingsMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-full mt-2 w-[min(calc(100vw-24px),304px)] rounded-md border border-[#D6CEBE] bg-[#FBF9F5] shadow-xl p-3 z-50 space-y-2.5 max-h-[85vh] overflow-y-auto"
              >
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-widest text-[#78716C] mb-1.5">
                    Підказка при наведенні
                  </p>
                  <div className="space-y-1.5">
                    <label className="flex items-center justify-between gap-2 text-xs text-[#1C1917] cursor-pointer">
                      <span>Номер Стронга</span>
                      <input
                        type="checkbox"
                        checked={hoverSettings.showStrong}
                        onChange={() => toggleHoverOption('showStrong')}
                        className="accent-[#357657] w-4 h-4 cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 text-xs text-[#1C1917] cursor-pointer">
                      <span>Парсінг слова</span>
                      <input
                        type="checkbox"
                        checked={hoverSettings.showParsing}
                        onChange={() => toggleHoverOption('showParsing')}
                        className="accent-[#357657] w-4 h-4 cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 text-xs text-[#1C1917] cursor-pointer">
                      <span>Основне значення слова</span>
                      <input
                        type="checkbox"
                        checked={hoverSettings.showMeaning}
                        onChange={() => toggleHoverOption('showMeaning')}
                        className="accent-[#357657] w-4 h-4 cursor-pointer"
                      />
                    </label>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-[#E7E2D8] space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-widest text-[#78716C]">
                    Дії та жести по слову
                  </p>
                  {(
                    [
                      ['singleClick', 'Один клік'],
                      ['doubleClick', 'Подвійний клік'],
                      ['longPress', 'Натискання й утримання'],
                      ['swipe', 'Продольний свайп'],
                    ] as [WordGestureType, string][]
                  ).map(([gestureKey, gestureLabel]) => (
                    <label
                      key={gestureKey}
                      className="flex items-center justify-between gap-2 text-xs text-[#1C1917]"
                    >
                      <span className="truncate">{gestureLabel}</span>
                      <select
                        value={gestureSettings[gestureKey]}
                        onChange={(e) =>
                          setGestureAction(
                            gestureKey,
                            e.target.value as WordGestureAction,
                          )
                        }
                        aria-label={gestureLabel}
                        className="w-[102px] shrink-0 text-xs px-2 py-0.5 rounded border border-[#D6CEBE] bg-white text-[#1C1917] focus:outline-none focus:border-[#357657] cursor-pointer"
                      >
                        <option value="dictionary">Словник</option>
                        <option value="bookmarkMenu">Закладки</option>
                        <option value="hover">Ховер</option>
                        <option value="none">Без дії</option>
                      </select>
                    </label>
                  ))}
                </div>

                <div className="pt-2.5 border-t border-[#E7E2D8] space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-widest text-[#78716C]">
                    Текст і розділ
                  </p>
                  <label className="flex items-center justify-between gap-2 text-xs text-[#1C1917] cursor-pointer">
                    <span>Грецькі наголоси (політоніка)</span>
                    <input
                      type="checkbox"
                      checked={usePolytonicText}
                      onChange={togglePolytonicText}
                      className="accent-[#357657] w-4 h-4 cursor-pointer"
                    />
                  </label>

                  <div className="space-y-1">
                    <p className="text-[11px] text-[#78716C]">Формат читання</p>
                    <div
                      role="group"
                      aria-label="Формат читання"
                      className="grid grid-cols-2 gap-1 p-0.5 bg-[#F1EDE4] rounded-md border border-[#E7E2D8]"
                    >
                      <button
                        type="button"
                        onClick={() => setReadingMode('verse')}
                        className={`px-2.5 py-1 text-xs font-medium rounded-xs transition-colors whitespace-nowrap cursor-pointer ${
                          readingMode === 'verse'
                            ? 'bg-white text-[#1C1917] shadow-2xs'
                            : 'text-[#57534E] hover:text-[#1C1917]'
                        }`}
                      >
                        По віршах
                      </button>
                      <button
                        type="button"
                        onClick={() => setReadingMode('paragraph')}
                        className={`px-2.5 py-1 text-xs font-medium rounded-xs transition-colors whitespace-nowrap cursor-pointer ${
                          readingMode === 'paragraph'
                            ? 'bg-white text-[#1C1917] shadow-2xs'
                            : 'text-[#57534E] hover:text-[#1C1917]'
                        }`}
                      >
                        Абзацом
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs text-[#78716C]">
                      <span>Розмір шрифту тексту</span>
                      <span className="font-semibold tabular-nums text-[#1C1917]">{fontSizeIndex}px</span>
                    </div>
                    <input
                      type="range"
                      min={FONT_MIN}
                      max={FONT_MAX}
                      step={1}
                      value={fontSizeIndex}
                      onChange={(e) => setFontSizeIndex(Number(e.target.value))}
                      className="w-full accent-[#357657] cursor-pointer"
                    />
                  </div>

                  <div className="hidden md:block space-y-1">
                    <p className="text-[11px] text-[#78716C]">Положення панелі</p>
                    <div
                      role="group"
                      aria-label="Положення панелі"
                      className="grid grid-cols-2 gap-1 p-0.5 bg-[#F1EDE4] rounded-md border border-[#E7E2D8]"
                    >
                      <button
                        type="button"
                        onClick={() => setStudyPanelPosition('bottom')}
                        className={`px-2.5 py-1 text-xs font-medium rounded-xs transition-colors whitespace-nowrap cursor-pointer ${
                          studyPanelPosition === 'bottom'
                            ? 'bg-white text-[#1C1917] shadow-2xs'
                            : 'text-[#57534E] hover:text-[#1C1917]'
                        }`}
                      >
                        Знизу
                      </button>
                      <button
                        type="button"
                        onClick={() => setStudyPanelPosition('right')}
                        className={`px-2.5 py-1 text-xs font-medium rounded-xs transition-colors whitespace-nowrap cursor-pointer ${
                          studyPanelPosition === 'right'
                            ? 'bg-white text-[#1C1917] shadow-2xs'
                            : 'text-[#57534E] hover:text-[#1C1917]'
                        }`}
                      >
                        Праворуч
                      </button>
                    </div>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-[#E7E2D8] space-y-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSettingsMenuOpen(false);
                      setAboutModalOpen(true);
                    }}
                    className="w-full flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-medium rounded-md border border-[#E7E2D8] bg-white text-[#1C1917] hover:bg-[#F1EDE4] transition-colors cursor-pointer"
                  >
                    <Info className="w-3.5 h-3.5" />
                    <span>Про програму</span>
                  </button>
                  <PWAInstallButton variant="menu" />
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <div className="flex-1 w-full mx-auto flex relative">
        {/* Books Menu Backdrop */}
        {booksMenuOpen && (
          <div
            onClick={() => setBooksMenuOpen(false)}
            className="fixed inset-0 z-30 bg-[#1C1917]/30"
          />
        )}

        {/* Book Index Dropdown / Drawer */}
        <aside
          aria-label="Книги Грецького Нового Завіту"
          className={`fixed top-[100px] md:top-16 left-0 z-30 h-[calc(100dvh-100px)] md:h-[calc(100dvh-4rem)] w-72 sm:w-80 shrink-0 bg-[#F7F4EE] border-r border-[#E7E2D8] shadow-xl overflow-y-auto transition-transform duration-200 pb-24 ${
            booksMenuOpen ? 'translate-x-0' : '-translate-x-full pointer-events-none'
          }`}
        >
          <div className="p-5 sm:p-6 pb-16">
            <div className="space-y-6">
              {CORPUS_SECTIONS.map((section) => {
                const sectionBooks = BOOKS.filter((b) => b.section === section);
                return (
                  <div key={section}>
                    <h2 className="text-[11px] font-semibold uppercase tracking-widest text-[#78716C] mb-2">
                      {SECTION_LABELS_UK[section]}
                    </h2>
                    <ul className="space-y-0.5">
                      {sectionBooks.map((book) => {
                        const isSelected = !isSearching && book.name === currentBook.name;
                        const isExpanded = expandedBookMenu === book.name;
                        return (
                          <li key={book.name}>
                            <button
                              type="button"
                              aria-expanded={isExpanded}
                              onClick={() =>
                                setExpandedBookMenu((prev) =>
                                  prev === book.name ? null : book.name,
                                )
                              }
                              className={`w-full flex items-center justify-between px-2.5 py-2 text-sm rounded-md transition-colors text-left cursor-pointer ${
                                isSelected
                                  ? 'bg-[#EBE6DF] text-[#357657] font-semibold'
                                  : 'text-[#292524] hover:bg-[#F1EDE4]'
                              }`}
                            >
                              <span className="truncate">{book.nameUk}</span>
                              <ChevronDown
                                className={`w-3.5 h-3.5 shrink-0 ml-2 text-[#78716C] transition-transform duration-150 ${
                                  isExpanded ? 'rotate-180 text-[#357657]' : ''
                                }`}
                              />
                            </button>
                            {isExpanded && (
                              <div
                                aria-label={`Розділи книги ${book.nameUk}`}
                                className="grid grid-cols-5 gap-1 pt-1.5 pb-2 pl-2 pr-1"
                              >
                                {book.chapters.map((ch) => {
                                  const isActiveChapter =
                                    !isSearching &&
                                    book.name === currentBook.name &&
                                    ch === selectedChapter;
                                  return (
                                    <button
                                      key={ch}
                                      type="button"
                                      onClick={() => navigateTo(book.name, ch)}
                                      className={`py-1 text-xs font-medium rounded border tabular-nums transition-colors cursor-pointer ${
                                        isActiveChapter
                                          ? 'bg-[#357657] border-[#357657] text-white'
                                          : 'bg-white border-[#E7E2D8] text-[#292524] hover:border-[#357657] hover:text-[#357657]'
                                      }`}
                                    >
                                      {ch}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Main Reading & Search Column */}
        <main
          onMouseDown={handleReadingMouseDown}
          onMouseMove={handleReadingMouseMove}
          onMouseUp={handleReadingMouseUp}
          onContextMenu={handleReadingContextMenu}
          onTouchStart={handleReadingTouchStart}
          onTouchMove={handleReadingTouchMove}
          onTouchEnd={handleReadingTouchEnd}
          onTouchCancel={handleReadingTouchCancel}
          className={`flex-1 min-w-0 px-4 sm:px-6 ${
            studyPanelPosition === 'right' ? 'lg:px-8 xl:px-10 ' : ''
          }py-8 lg:py-10`}
        >
          <div
            className={`w-full mx-auto ${
              studyPanelPosition === 'right'
                ? 'md:max-w-4xl lg:max-w-5xl xl:max-w-6xl'
                : 'md:w-[70%]'
            }`}
          >
            <PWAFirstLoadBanner />

            {isSearching ? (
              /* Search Results View */
              <section aria-label="Результати пошуку">
                <div className="pb-4 mb-6 border-b border-[#E7E2D8] flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="text-xs uppercase tracking-widest text-[#78716C]">
                      {frequencyScope === 'book'
                        ? `Пошук у книзі «${currentBook.nameUk}»`
                        : 'Пошук по всьому тексту'}
                    </p>
                    <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#1C1917] mt-1">
                      Результати для &ldquo;{searchQuery.trim()}&rdquo;
                    </h1>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <div
                      role="group"
                      aria-label="Діапазон пошуку"
                      className="inline-flex rounded-md border border-[#E7E2D8] bg-[#F1EDE4] p-0.5"
                    >
                      <button
                        type="button"
                        onClick={() => setFrequencyScope('all')}
                        className={`px-2.5 py-1 text-xs font-medium rounded-xs transition-colors cursor-pointer whitespace-nowrap ${
                          frequencyScope === 'all'
                            ? 'bg-white text-[#357657] shadow-2xs'
                            : 'text-[#57534E] hover:text-[#1C1917]'
                        }`}
                      >
                        Весь текст
                      </button>
                      <button
                        type="button"
                        onClick={() => setFrequencyScope('book')}
                        className={`px-2.5 py-1 text-xs font-medium rounded-xs transition-colors cursor-pointer whitespace-nowrap ${
                          frequencyScope === 'book'
                            ? 'bg-white text-[#357657] shadow-2xs'
                            : 'text-[#57534E] hover:text-[#1C1917]'
                        }`}
                      >
                        {currentBook.nameUk}
                      </button>
                    </div>
                    <p className="text-xs text-[#57534E] tabular-nums">
                      {searchStrongCode && !strongsVerses
                        ? 'Завантаження...'
                        : searchOutput.totalMatches === 0
                          ? '0 віршів'
                          : searchOutput.totalMatches > searchOutput.results.length
                            ? `Показано ${searchOutput.results.length} із ${searchOutput.totalMatches.toLocaleString()} віршів`
                            : `Знайдено віршів: ${searchOutput.totalMatches.toLocaleString()}`}
                    </p>
                  </div>
                </div>

                {searchStrongCode && !strongsVerses ? (
                  <div className="py-16 text-center border border-[#E7E2D8] rounded-md bg-white/60 px-6">
                    <p className="text-sm text-[#57534E]">Завантаження індексу пошуку...</p>
                  </div>
                ) : searchOutput.results.length === 0 ? (
                  <div className="py-16 text-center border border-[#E7E2D8] rounded-md bg-white/60 px-6">
                    <BookOpen className="w-7 h-7 text-[#A8A29E] mx-auto mb-3" />
                    <p className="text-base font-medium text-[#292524]">
                      За вашим запитом віршів не знайдено
                    </p>
                    <p className="text-sm text-[#78716C] mt-1 max-w-md mx-auto">
                      {frequencyScope === 'book'
                        ? `У книзі «${currentBook.nameUk}» збігів немає. Спробуйте перемкнути діапазон на «Весь текст» або введіть інший запит.`
                        : (
                          <>
                            Спробуйте шукати грецькі слова (наприклад,{' '}
                            <span className="font-greek text-[#1C1917]">θεος</span>,{' '}
                            <span className="font-greek text-[#1C1917]">χριστος</span>,{' '}
                            <span className="font-greek text-[#1C1917]">πιστις</span>) або посилання
                            на зразок <span className="text-[#1C1917]">ів 3 16</span>,{' '}
                            <span className="text-[#1C1917]">мат. 5.3</span> чи{' '}
                            <span className="text-[#1C1917]">об 21:4</span>.
                          </>
                        )}
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-[#E7E2D8]">
                    {searchOutput.results.map((item) => (
                      <div
                        key={item.key}
                        className="py-4 group flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-5"
                      >
                        <button
                          type="button"
                          onClick={() => navigateTo(item.book, item.chapter, item.verse)}
                          className="text-left text-xs font-semibold text-[#357657] hover:underline whitespace-nowrap shrink-0 tabular-nums w-40 cursor-pointer"
                        >
                          {item.bookUk} {item.chapter}:{item.verse}
                        </button>
                        <p
                          onClick={() => navigateTo(item.book, item.chapter, item.verse)}
                          className="font-greek text-[17px] leading-[1.75] text-[#1C1917] cursor-pointer group-hover:text-[#000000]"
                        >
                          {renderSearchResultText(item)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            ) : (
              /* Chapter Reading View */
              <article>
                <header className="pb-5 border-b border-[#E7E2D8]">
                  <h1 className="flex justify-center min-w-0">
                    <button
                      type="button"
                      onClick={() => setChapterGridOpen((v) => !v)}
                      aria-expanded={chapterGridOpen}
                      title={`Обрати розділ книги «${currentBook.nameUk}»`}
                      className="inline-flex items-center justify-center px-3 py-1 rounded-md border border-transparent hover:border-[#D6CEBE] hover:bg-white transition-colors font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#1C1917] cursor-pointer max-w-full"
                    >
                      <span className="truncate">
                        {currentBook.nameUk} {selectedChapter}
                      </span>
                    </button>
                  </h1>

                  {/* Expandable Chapter Grid */}
                  {chapterGridOpen && (
                    <div className="mt-4 p-4 bg-white border border-[#E7E2D8] rounded-md">
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-xs font-medium text-[#57534E]">
                          Оберіть розділ книги «{currentBook.nameUk}»
                        </span>
                        <button
                          type="button"
                          onClick={() => setChapterGridOpen(false)}
                          className="text-xs text-[#78716C] hover:text-[#1C1917] cursor-pointer"
                        >
                          Закрити
                        </button>
                      </div>
                      <div className="grid grid-cols-7 sm:grid-cols-10 gap-1.5">
                        {currentBook.chapters.map((ch) => (
                          <button
                            key={ch}
                            type="button"
                            onClick={() => navigateTo(currentBook.name, ch)}
                            className={`h-9 text-xs font-medium rounded-xs tabular-nums transition-colors cursor-pointer ${
                              ch === selectedChapter
                                ? 'bg-[#357657] text-white'
                                : 'bg-[#F7F4EE] text-[#292524] hover:bg-[#EBE6DF]'
                            }`}
                          >
                            {ch}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </header>

                {/* Verses Body */}
                {readingMode === 'verse' ? (
                  <div className="divide-y divide-[#EFECE4] py-2">
                    {verses.map((v) => {
                      const isJumpTarget = highlightedVerse === v.verse;
                      const verseHighlight = highlights[v.key];
                      const verseNote = notes[v.key];
                      const bookmarked = isVerseBookmarked(v.key);
                      const isCopied = copiedKey === v.key;
                      const pickerOpen = highlightPickerVerse === v.key;

                      const bgClass = verseHighlight
                        ? HIGHLIGHT_SWATCHES[verseHighlight.color].bgClass
                        : isJumpTarget
                          ? 'bg-[#EBE6DF]/70'
                          : 'hover:bg-[#F5F1E8]/60';

                      return (
                        <div
                          key={v.key}
                          id={`verse-${v.verse}`}
                          data-verse-key={v.key}
                          className={`py-4 px-3 -mx-3 rounded-md transition-colors group ${bgClass}`}
                        >
                          <div className="flex items-baseline gap-4">
                            <span className="w-7 shrink-0 text-right font-sans-ui text-xs font-semibold text-[#78716C] tabular-nums select-none">
                              {v.verse}
                            </span>

                            <div className="flex-1 min-w-0">
                              <p
                                className="font-greek text-[#1C1917] [-webkit-touch-callout:none]"
                                style={currentFont.textStyle}
                              >
                                {renderInteractiveWords(v)}
                              </p>

                              {/* Inline saved note preview */}
                              {verseNote && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveVerseForNote(v);
                                    setStudyTab('notes');
                                    setStudyPanelOpen(true);
                                    setNoteFocusTrigger((n) => n + 1);
                                  }}
                                  className="mt-2 inline-flex items-start gap-1.5 text-left text-xs text-[#44403C] bg-[#FBF9F5]/90 border border-[#E7E2D8] rounded-md px-2.5 py-1.5 hover:border-[#D6CEBE] cursor-pointer"
                                >
                                  <StickyNote className="w-3.5 h-3.5 text-[#357657] shrink-0 mt-0.5" />
                                  <span>{verseNote.content}</span>
                                </button>
                              )}
                            </div>

                            {/* Per-verse study & copy actions */}
                            <div className="relative flex items-center gap-0.5 shrink-0">
                              {/* Highlight Color Trigger */}
                              <button
                                type="button"
                                onClick={() =>
                                  setHighlightPickerVerse(pickerOpen ? null : v.key)
                                }
                                title="Виділити вірш"
                                aria-label={`Виділити ${v.bookUk} ${v.chapter}:${v.verse}`}
                                className={`p-1.5 rounded-xs transition-opacity cursor-pointer ${
                                  verseHighlight || pickerOpen
                                    ? 'opacity-100 text-[#9A3412]'
                                    : 'opacity-0 [@media(hover:none)]:opacity-60 group-hover:opacity-100 focus-visible:opacity-100 text-[#78716C] hover:text-[#1C1917]'
                                }`}
                              >
                                <Highlighter className="w-3.5 h-3.5" />
                              </button>

                              {/* Bookmark Trigger */}
                              <button
                                type="button"
                                onClick={() => {
                                  if (bookmarked) {
                                    const match = bookmarks.find((b) => b.key === v.key);
                                    if (match) removeBookmark(match.id);
                                  } else {
                                    addBookmark({
                                      key: v.key,
                                      book: v.book,
                                      bookUk: v.bookUk,
                                      chapter: v.chapter,
                                      verse: v.verse,
                                      text: v.text,
                                      color: verseHighlight?.color,
                                    });
                                  }
                                }}
                                title={bookmarked ? 'Видалити із закладок' : 'Зберегти як закладку'}
                                aria-label={bookmarked ? 'Видалити із закладок' : 'Додати закладку'}
                                className={`p-1.5 rounded-xs transition-opacity cursor-pointer ${
                                  bookmarked
                                    ? 'opacity-100 text-[#357657]'
                                    : 'opacity-0 [@media(hover:none)]:opacity-60 group-hover:opacity-100 focus-visible:opacity-100 text-[#78716C] hover:text-[#1C1917]'
                                }`}
                              >
                                <BookMarked className="w-3.5 h-3.5" />
                              </button>

                              {/* Note Trigger */}
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveVerseForNote(v);
                                  setStudyTab('notes');
                                  setStudyPanelOpen(true);
                                  setNoteFocusTrigger((n) => n + 1);
                                }}
                                title="Додати або змінити примітку"
                                aria-label="Примітка до вірша"
                                className={`p-1.5 rounded-xs transition-opacity cursor-pointer ${
                                  verseNote
                                    ? 'opacity-100 text-[#357657]'
                                    : 'opacity-0 [@media(hover:none)]:opacity-60 group-hover:opacity-100 focus-visible:opacity-100 text-[#78716C] hover:text-[#1C1917]'
                                }`}
                              >
                                <StickyNote className="w-3.5 h-3.5" />
                              </button>

                              {/* Copy Verse */}
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyText(
                                    `${v.bookUk} ${v.chapter}:${v.verse} — ${v.text}`,
                                    v.key,
                                  )
                                }
                                title={`Копіювати ${v.bookUk} ${v.chapter}:${v.verse}`}
                                aria-label={`Копіювати ${v.bookUk} ${v.chapter}:${v.verse}`}
                                className={`p-1.5 rounded-xs transition-opacity cursor-pointer ${
                                  isCopied
                                    ? 'opacity-100 text-[#357657]'
                                    : 'opacity-0 [@media(hover:none)]:opacity-60 group-hover:opacity-100 focus-visible:opacity-100 text-[#78716C] hover:text-[#1C1917]'
                                }`}
                              >
                                {isCopied ? (
                                  <Check className="w-3.5 h-3.5" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>

                              {/* Highlight Color Swatch Popover */}
                              {pickerOpen && (
                                <div className="absolute right-0 top-full mt-1 z-20 flex items-center gap-1.5 rounded-md border border-[#D6CEBE] bg-[#FBF9F5] p-2 shadow-md">
                                  {(Object.keys(HIGHLIGHT_SWATCHES) as HighlightColor[]).map(
                                    (cKey) => (
                                      <button
                                        key={cKey}
                                        type="button"
                                        title={`Виділити (${HIGHLIGHT_SWATCHES[cKey].label})`}
                                        onClick={() => {
                                          setVerseHighlight(
                                            {
                                              key: v.key,
                                              book: v.book,
                                              bookUk: v.bookUk,
                                              chapter: v.chapter,
                                              verse: v.verse,
                                              text: v.text,
                                              color: cKey,
                                            },
                                            false,
                                          );
                                          setHighlightPickerVerse(null);
                                        }}
                                        className={`w-5 h-5 rounded-full ${HIGHLIGHT_SWATCHES[cKey].badgeClass} hover:scale-110 transition-transform cursor-pointer`}
                                      />
                                    ),
                                  )}
                                  <button
                                    type="button"
                                    title="Виділити й зберегти в закладки"
                                    onClick={() => {
                                      setVerseHighlight(
                                        {
                                          key: v.key,
                                          book: v.book,
                                          bookUk: v.bookUk,
                                          chapter: v.chapter,
                                          verse: v.verse,
                                          text: v.text,
                                          color: verseHighlight?.color ?? 'amber',
                                        },
                                        true,
                                      );
                                      setHighlightPickerVerse(null);
                                    }}
                                    className="px-2 py-0.5 text-[11px] font-medium rounded bg-[#357657] text-white whitespace-nowrap cursor-pointer"
                                  >
                                    + Закладка
                                  </button>
                                  {verseHighlight && (
                                    <button
                                      type="button"
                                      title="Зняти виділення"
                                      onClick={() => {
                                        removeVerseHighlight(v.key);
                                        setHighlightPickerVerse(null);
                                      }}
                                      className="p-1 text-[#78716C] hover:text-[#9A3412] cursor-pointer"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="py-8">
                    <p
                      className="font-greek text-[#1C1917] [-webkit-touch-callout:none]"
                      style={currentFont.textStyle}
                    >
                      {verses.map((v, idx) => {
                        const isJumpTarget = highlightedVerse === v.verse;
                        const verseHighlight = highlights[v.key];
                        const bgClass = verseHighlight
                          ? `${HIGHLIGHT_SWATCHES[verseHighlight.color].bgClass} rounded-xs px-0.5`
                          : isJumpTarget
                            ? 'bg-[#EBE6DF]/80 rounded-xs px-1'
                            : undefined;
                        return (
                          <span
                            key={v.key}
                            id={`verse-${v.verse}`}
                            data-verse-key={v.key}
                            className={bgClass}
                          >
                            <sup
                              className="font-sans-ui font-semibold text-[#78716C] tabular-nums mr-1 select-none"
                              style={currentFont.supStyle}
                            >
                              {v.verse}
                            </sup>
                            {renderInteractiveWords(v)}
                            {idx < verses.length - 1 ? ' ' : ''}
                          </span>
                        );
                      })}
                    </p>
                  </div>
                )}

                {/* Bottom Chapter Pagination */}
                <footer className="mt-8 pt-6 border-t border-[#E7E2D8] flex items-center justify-between gap-4">
                  <div>
                    {prevTarget ? (
                      <button
                        type="button"
                        onClick={() => navigateTo(prevTarget.book, prevTarget.chapter)}
                        className="inline-flex items-center gap-2 text-sm font-medium text-[#292524] hover:text-[#357657] transition-colors cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        <span>
                          {getBookInfo(prevTarget.book)?.nameUk} {prevTarget.chapter}
                        </span>
                      </button>
                    ) : (
                      <span />
                    )}
                  </div>

                  <span className="text-xs text-[#78716C] hidden sm:inline">
                    BGreek · Словник Стронга та парсінг
                  </span>

                  <div>
                    {nextTarget ? (
                      <button
                        type="button"
                        onClick={() => navigateTo(nextTarget.book, nextTarget.chapter)}
                        className="inline-flex items-center gap-2 text-sm font-medium text-[#292524] hover:text-[#357657] transition-colors cursor-pointer"
                      >
                        <span>
                          {getBookInfo(nextTarget.book)?.nameUk} {nextTarget.chapter}
                        </span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    ) : (
                      <span />
                    )}
                  </div>
                </footer>
              </article>
            )}
          </div>
        </main>

        {/* Right Study Sidebar (Tablets md+ & Desktop when panelPosition === 'right') */}
        <RightStudyPanel
          activeTab={studyTab}
          onTabChange={setStudyTab}
          panelPosition={studyPanelPosition}
          selectedWord={selectedWord}
          strongsDict={strongsDict}
          onSelectStrongCode={handleSelectStrongCode}
          onSearchInBible={(word) => {
            setSearchQuery(word.lemma || word.polytonic || word.rawWord);
            if (word.strongs && word.strongs !== '—') {
              setSearchStrongCode(word.strongs);
              setSearchExactWord(null);
            } else {
              setSearchStrongCode(null);
              setSearchExactWord(word.rawWord);
            }
            writeSavedScrollY(0);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          currentBookNameUk={currentBook.nameUk}
          wordFreqTotal={wordFreqTotal}
          wordFreqInBook={wordFreqInBook}
          frequencyScope={frequencyScope}
          onFrequencyScopeChange={setFrequencyScope}
          highlights={highlights}
          bookmarks={bookmarks}
          notes={notes}
          activeVerseForNote={activeVerseForNote}
          onJumpToVerse={(book, ch, v) => navigateTo(book, ch, v)}
          onRemoveHighlight={removeVerseHighlight}
          onRemoveBookmark={removeBookmark}
          onSaveNote={saveNote}
          onDeleteNote={deleteNote}
          dictSearch={dictSearch}
          onDictSearchChange={setDictSearch}
          colorFilter={colorFilter}
          onColorFilterChange={setColorFilter}
          noteDraft={noteDraft}
          onNoteDraftChange={setNoteDraft}
          noteFocusTrigger={noteFocusTrigger}
        />
      </div>

      {/* Floating Selection & Touch/Context Toolbar */}
      {selectionPopup && (
        <div
          ref={selectionPopupRef}
          onContextMenu={(e) => e.preventDefault()}
          style={{
            left: `${Math.max(168, Math.min(selectionPopup.x, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 168))}px`,
            top:
              selectionPopup.y < 145
                ? `${Math.min(selectionPopup.y + 18, (typeof window !== 'undefined' ? window.innerHeight : 800) - 90)}px`
                : `${selectionPopup.y - 12}px`,
            transform:
              selectionPopup.y < 145 ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
          }}
          className="fixed z-50 flex flex-wrap items-center justify-center gap-1.5 max-w-[calc(100vw-16px)] rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-2.5 py-1.5 shadow-xl"
        >
          <button
            type="button"
            onClick={() => {
              handleCopyText(selectionPopup.text, 'selection');
              setSelectionPopup(null);
            }}
            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-[#1C1917] hover:bg-[#EFECE4] rounded cursor-pointer whitespace-nowrap"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Копіювати</span>
          </button>

          <span className="h-4 w-px bg-[#E7E2D8]" />

          {(Object.keys(HIGHLIGHT_SWATCHES) as HighlightColor[]).map((colorKey) => (
            <button
              key={colorKey}
              type="button"
              title={`Виділити (${HIGHLIGHT_SWATCHES[colorKey].label})`}
              onClick={() => {
                setVerseHighlight(
                  {
                    key: selectionPopup.verse.key,
                    book: selectionPopup.verse.book,
                    bookUk: selectionPopup.verse.bookUk,
                    chapter: selectionPopup.verse.chapter,
                    verse: selectionPopup.verse.verse,
                    text: selectionPopup.verse.text,
                    selectedText: selectionPopup.text,
                    color: colorKey,
                  },
                  false,
                );
                setSelectionPopup(null);
                window.getSelection()?.removeAllRanges();
              }}
              className={`w-4 h-4 rounded-full ${HIGHLIGHT_SWATCHES[colorKey].badgeClass} hover:scale-110 transition-transform cursor-pointer`}
            />
          ))}

          <span className="h-4 w-px bg-[#E7E2D8]" />

          <button
            type="button"
            onClick={() => {
              setVerseHighlight(
                {
                  key: selectionPopup.verse.key,
                  book: selectionPopup.verse.book,
                  bookUk: selectionPopup.verse.bookUk,
                  chapter: selectionPopup.verse.chapter,
                  verse: selectionPopup.verse.verse,
                  text: selectionPopup.verse.text,
                  selectedText: selectionPopup.text,
                  color: 'amber',
                },
                true,
              );
              setSelectionPopup(null);
              window.getSelection()?.removeAllRanges();
              setStudyTab('bookmarks');
              setStudyPanelOpen(true);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded bg-[#357657] text-white hover:bg-[#2A5F46] cursor-pointer whitespace-nowrap"
          >
            <BookMarked className="w-3.5 h-3.5" />
            <span>В закладки</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveVerseForNote(selectionPopup.verse);
              setSelectionPopup(null);
              window.getSelection()?.removeAllRanges();
              setStudyTab('notes');
              setStudyPanelOpen(true);
              setNoteFocusTrigger((n) => n + 1);
            }}
            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-[#292524] hover:bg-[#EFECE4] rounded cursor-pointer whitespace-nowrap"
          >
            <StickyNote className="w-3.5 h-3.5" />
            <span>Примітка</span>
          </button>
        </div>
      )}

      {/* Word Hover Tooltip (configurable via menu) */}
      <WordHoverCard
        analysis={hoveredWord?.analysis ?? null}
        position={hoveredWord?.position ?? null}
        settings={hoverSettings}
      />

      {/* Docked Bottom Study Panel (Mobile always; Tablet & Desktop when panelPosition === 'bottom') */}
      <BottomStudyPanel
        activeTab={studyTab}
        onTabChange={setStudyTab}
        isOpen={studyPanelOpen}
        onToggleOpen={() => setStudyPanelOpen((v) => !v)}
        panelPosition={studyPanelPosition}
        selectedWord={selectedWord}
        strongsDict={strongsDict}
        onSelectStrongCode={handleSelectStrongCode}
        onSearchInBible={(word) => {
          setSearchQuery(word.lemma || word.polytonic || word.rawWord);
          if (word.strongs && word.strongs !== '—') {
            setSearchStrongCode(word.strongs);
            setSearchExactWord(null);
          } else {
            setSearchStrongCode(null);
            setSearchExactWord(word.rawWord);
          }
          writeSavedScrollY(0);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        currentBookNameUk={currentBook.nameUk}
        wordFreqTotal={wordFreqTotal}
        wordFreqInBook={wordFreqInBook}
        frequencyScope={frequencyScope}
        onFrequencyScopeChange={setFrequencyScope}
        highlights={highlights}
        bookmarks={bookmarks}
        notes={notes}
        activeVerseForNote={activeVerseForNote}
        onJumpToVerse={(book, ch, v) => navigateTo(book, ch, v)}
        onRemoveHighlight={removeVerseHighlight}
        onRemoveBookmark={removeBookmark}
        onSaveNote={saveNote}
        onDeleteNote={deleteNote}
        dictSearch={dictSearch}
        onDictSearchChange={setDictSearch}
        colorFilter={colorFilter}
        onColorFilterChange={setColorFilter}
        noteDraft={noteDraft}
        onNoteDraftChange={setNoteDraft}
      />

      {/* About Program Modal */}
      {aboutModalOpen && (
        <div
          onClick={() => setAboutModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/40 p-4"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="about-dialog-title"
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-lg border border-[#D6CEBE] bg-[#FBF9F5] p-4 sm:p-5 shadow-2xl space-y-2.5"
          >
            <button
              type="button"
              onClick={() => setAboutModalOpen(false)}
              aria-label="Закрити вікно про програму"
              className="absolute right-3 top-3 p-1.5 text-[#78716C] hover:text-[#1C1917] rounded-md hover:bg-[#F1EDE4] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <h2
              id="about-dialog-title"
              className="font-display text-xl sm:text-2xl font-semibold text-[#1C1917] text-center px-8"
            >
              Про програму
            </h2>

            <div className="space-y-1.5 text-xs sm:text-sm text-[#292524] leading-snug">
              <p>
                <strong>BGreek</strong> — це автономний PWA-застосунок для читання та глибокого
                дослідження Грецького Нового Завіту. Програма дозволяє вивчати текст у режимі
                офлайн із перемиканням грецьких наголосів (політоніка / без діакритики), швидко
                знаходити вірші за грецькими словами або скороченими посиланнями, виділяти уривки
                кольорами, зберігати закладки, вести особисті примітки та переглядати лексичне
                значення й граматичний розбір кожного слова.
              </p>

              <p className="font-medium text-[#1C1917]">
                Автор: Олег Лозінський
              </p>
            </div>

            <div className="pt-2.5 border-t border-[#E7E2D8] space-y-1.5 text-xs text-[#44403C] leading-snug">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-[#78716C]">
                Використані джерела
              </p>
              <div>
                <p className="font-semibold text-[#1C1917]">Грецький текст</p>
                <p>
                  Повний корпус Нового Завіту (27 книг, 260 розділів, 7 958 віршів) на основі
                  бази <span className="font-mono">bibleTextGR</span> та політонічної редакції
                  відкритого проєкту OpenGNT (Textus Receptus / Nestle 1904).
                </p>
              </div>
              <div>
                <p className="font-semibold text-[#1C1917]">Словник</p>
                <p>
                  Словник номерів Стронга (G1–G5624) на базі відкритих даних OpenScriptures
                  Greek Strong&apos;s Dictionary та TBESG із перекладом і біблійною лексикою
                  українською мовою (на основі англо-українського словника Є. І. Балли).
                </p>
              </div>
              <div>
                <p className="font-semibold text-[#1C1917]">Парсінг</p>
                <p>
                  Повна пословна морфологічна розмітка (частина мови, відмінок, число, рід, час,
                  стан, спосіб, особа) за системою RMAC (Robinson&apos;s Morphological Analysis
                  Codes) із відкритого корпусу OpenGNT, адаптована українською мовою.
                </p>
              </div>
            </div>

            <div className="pt-2.5 border-t border-[#E7E2D8] flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleCheckAppUpdate}
                disabled={isUpdatingApp}
                className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-medium rounded-md border border-[#D6CEBE] bg-white text-[#1C1917] hover:bg-[#F1EDE4] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isUpdatingApp ? 'animate-spin' : ''}`} />
                <span>{isUpdatingApp ? 'Оновлення...' : 'Оновити'}</span>
              </button>
              <p className="text-xs font-medium text-[#78716C] tabular-nums">
                Версія {APP_VERSION}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
