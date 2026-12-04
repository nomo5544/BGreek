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
  CorpusSection,
  SECTION_LABELS_UK,
  VerseEntry,
  getAdjacentChapter,
  getBookInfo,
  getChapterVerses,
  normalizeGreek,
  searchVerses,
} from './data/bible';
import {
  BookTokensMap,
  StrongsEntry,
  WordAnalysis,
  buildWordAnalysis,
  loadBookTokens,
  loadRmacDictionary,
  loadStrongsDictionary,
  lookupStrongByCode,
} from './data/lexicon';
import {
  HIGHLIGHT_SWATCHES,
  HighlightColor,
  useStudyStore,
} from './hooks/useStudyStore';
import { BottomStudyPanel, StudyPanelTab } from './components/BottomStudyPanel';
import { WordHoverCard } from './components/WordHoverCard';
import {
  OfflineIndicator,
  PWAFirstLoadBanner,
  PWAInstallButton,
} from './components/PWAComponents';

const FONT_MIN = 14;
const FONT_MAX = 32;

const SECTION_FIRST_BOOK: Record<CorpusSection, string> = {
  Gospels: 'Matthew',
  History: 'Acts',
  'Pauline Epistles': 'Romans',
  'General Epistles': 'James',
  Prophecy: 'Revelation',
};

interface SelectionPopupState {
  text: string;
  verse: VerseEntry;
  x: number;
  y: number;
}

export function App() {
  const [selectedBook, setSelectedBook] = useState<string>(() => {
    try {
      const raw = localStorage.getItem('bgreek_last_session_v1');
      if (raw) {
        const data = JSON.parse(raw);
        if (typeof data.selectedBook === 'string' && BOOKS.some((b) => b.name === data.selectedBook)) {
          return data.selectedBook;
        }
      }
    } catch {}
    return 'Matthew';
  });
  const [selectedChapter, setSelectedChapter] = useState<number>(() => {
    try {
      const raw = localStorage.getItem('bgreek_last_session_v1');
      if (raw) {
        const data = JSON.parse(raw);
        if (typeof data.selectedChapter === 'number') {
          return data.selectedChapter;
        }
      }
    } catch {}
    return 1;
  });
  const [highlightedVerse, setHighlightedVerse] = useState<number | null>(() => {
    try {
      const raw = localStorage.getItem('bgreek_last_session_v1');
      if (raw) {
        const data = JSON.parse(raw);
        if (typeof data.highlightedVerse === 'number') {
          return data.highlightedVerse;
        }
      }
    } catch {}
    return null;
  });

  const [searchQuery, setSearchQuery] = useState<string>('');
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
  const [bookTokens, setBookTokens] = useState<BookTokensMap>({});

  // Hover tooltip state
  const [hoveredWord, setHoveredWord] = useState<{
    analysis: WordAnalysis;
    position: { x: number; y: number };
  } | null>(null);

  // Bottom Study Panel state
  const [studyPanelOpen, setStudyPanelOpen] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem('bgreek_last_session_v1');
      if (raw) {
        const data = JSON.parse(raw);
        return typeof data.studyPanelOpen === 'boolean' ? data.studyPanelOpen : false;
      }
    } catch {}
    return false;
  });
  const [studyTab, setStudyTab] = useState<StudyPanelTab>(() => {
    try {
      const raw = localStorage.getItem('bgreek_last_session_v1');
      if (raw) {
        const data = JSON.parse(raw);
        if (['dictionary', 'bookmarks', 'notes'].includes(data.studyTab)) {
          return data.studyTab;
        }
      }
    } catch {}
    return 'dictionary';
  });
  const [selectedWord, setSelectedWord] = useState<WordAnalysis | null>(null);
  const [activeVerseForNote, setActiveVerseForNote] = useState<VerseEntry | null>(null);

  // Text selection popup state
  const [selectionPopup, setSelectionPopup] = useState<SelectionPopupState | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const settingsMenuRef = useRef<HTMLDivElement>(null);

  const {
    highlights,
    bookmarks,
    notes,
    hoverSettings,
    readerSettings,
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
  } = useStudyStore();

  const { readingMode, fontSizeIndex, usePolytonicText } = readerSettings;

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

  const searchOutput = useMemo(
    () => searchVerses(searchQuery, 100),
    [searchQuery],
  );

  const currentFont = useMemo(() => {
    const size = fontSizeIndex;
    return {
      textStyle: { fontSize: `${size}px`, lineHeight: 1.85 },
      supStyle: { fontSize: `${Math.max(11, Math.round(size * 0.65))}px` },
    };
  }, [fontSizeIndex]);

  // Save last session state (book, chapter, verse, study panel open/tab, selected word Strong's code, fontSizeIndex)
  useEffect(() => {
    try {
      const payload = {
        selectedBook,
        selectedChapter,
        highlightedVerse,
        studyPanelOpen,
        studyTab,
        fontSizeIndex,
        selectedStrongCode: selectedWord?.strongs && selectedWord.strongs !== '—' ? selectedWord.strongs : null,
      };
      localStorage.setItem('bgreek_last_session_v1', JSON.stringify(payload));
    } catch {}
  }, [selectedBook, selectedChapter, highlightedVerse, studyPanelOpen, studyTab, fontSizeIndex, selectedWord]);

  // Restore selectedWord dictionary entry if a strong code was saved in last session
  useEffect(() => {
    if (strongsDict && !selectedWord && studyPanelOpen && studyTab === 'dictionary') {
      try {
        const raw = localStorage.getItem('bgreek_last_session_v1');
        if (raw) {
          const data = JSON.parse(raw);
          if (typeof data.selectedStrongCode === 'string' && data.selectedStrongCode) {
            const hit = lookupStrongByCode(data.selectedStrongCode, strongsDict);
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
        }
      } catch {}
    }
  }, [strongsDict, rmacDict, selectedBook, selectedChapter, studyPanelOpen, studyTab, selectedWord]);

  // Load Strong's & RMAC dictionaries once
  useEffect(() => {
    let active = true;
    loadStrongsDictionary()
      .then((d) => active && setStrongsDict(d))
      .catch(() => {});
    loadRmacDictionary()
      .then((d) => active && setRmacDict(d))
      .catch(() => {});
    return () => {
      active = false;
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

  // Scroll highlighted verse into view
  useEffect(() => {
    if (highlightedVerse === null) return;
    const el = document.getElementById(`verse-${highlightedVerse}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlightedVerse, selectedBook, selectedChapter]);

  // Detect text selection inside reading area
  const handleTextSelection = () => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) {
      setSelectionPopup(null);
      return;
    }
    const text = sel.toString().replace(/\s+/g, ' ').trim();
    if (text.length < 2) {
      setSelectionPopup(null);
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

  const navigateTo = (bookName: string, chapter: number, verse: number | null = null) => {
    setSelectedBook(bookName);
    setSelectedChapter(chapter);
    setExpandedBookMenu(null);
    setHighlightedVerse(verse);
    setChapterGridOpen(false);
    setBooksMenuOpen(false);
    setSearchQuery('');
    setSelectionPopup(null);
    setHoveredWord(null);
    if (verse === null) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleSelectSection = (section: CorpusSection) => {
    const firstBook = SECTION_FIRST_BOOK[section];
    if (firstBook) {
      navigateTo(firstBook, 1);
    }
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

  const handleCopyChapter = () => {
    const header = `${currentBook.nameUk} (${currentBook.name}) ${selectedChapter}`;
    const body = verses.map((v) => `${v.verse} ${v.text}`).join('\n');
    handleCopyText(`${header}\n\n${body}`, 'chapter');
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
    // Do not hijack drag text selection
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) {
      return;
    }
    e.stopPropagation();
    const analysis = getWordAnalysis(verse, rawWord, wordIdx);
    setSelectedWord(analysis);
    setActiveVerseForNote(verse);
    setStudyTab('dictionary');
    setStudyPanelOpen(true);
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
        <mark className="bg-[#1E3A8A]/12 text-[#1E3A8A] rounded-xs px-0.5 font-semibold">
          {text.slice(start, end)}
        </mark>
        {text.slice(end)}
      </>
    );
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
            onClick={(e) => handleWordClick(e, verse, rawWord, idx)}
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
            onMouseLeave={() => setHoveredWord(null)}
            className={`inline rounded-xs px-[1px] transition-colors cursor-pointer hover:bg-[#1E3A8A]/10 hover:text-[#1E3A8A] focus-visible:outline-2 focus-visible:outline-[#1E3A8A] ${
              isSelectedWord ? 'bg-[#1E3A8A]/14 text-[#1E3A8A] underline decoration-[#1E3A8A]/60 underline-offset-4' : ''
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
      {/* Top Bar Contract: 3 zones, single row */}
      <header className="sticky top-0 z-40 bg-[#FBF9F5]/95 backdrop-blur-xs border-b border-[#E7E2D8]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand wordmark */}
          <div className="flex items-center gap-3 shrink-0">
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
              className="inline-flex items-center gap-1.5 p-2 -ml-2 text-[#57534E] hover:text-[#1C1917] hover:bg-[#F1EDE4] rounded-md transition-colors cursor-pointer"
            >
              {booksMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                navigateTo('Matthew', 1);
              }}
              className="font-display text-2xl font-semibold tracking-tight text-[#1C1917] whitespace-nowrap shrink-0"
            >
              BGreek
            </a>
          </div>

          {/* Zone 2: Single-line section navigation links */}
          <nav
            aria-label="Розділи Нового Завіту"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-[#57534E]"
          >
            {CORPUS_SECTIONS.map((section) => {
              const isActive = !isSearching && currentBook.section === section;
              return (
                <button
                  key={section}
                  type="button"
                  onClick={() => handleSelectSection(section)}
                  className={`whitespace-nowrap shrink-0 py-1 border-b transition-colors cursor-pointer ${
                    isActive
                      ? 'text-[#1E3A8A] border-[#1E3A8A]'
                      : 'border-transparent hover:text-[#1C1917] hover:border-[#D6CEBE]'
                  }`}
                >
                  {SECTION_LABELS_UK[section]}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Settings/Menu Action */}
          <div ref={settingsMenuRef} className="relative flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setSettingsMenuOpen((v) => !v)}
              aria-expanded={settingsMenuOpen}
              aria-haspopup="menu"
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md border border-[#D6CEBE] bg-white text-[#1C1917] hover:bg-[#F1EDE4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Меню</span>
            </button>

            {settingsMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-full mt-2 w-80 rounded-md border border-[#D6CEBE] bg-[#FBF9F5] shadow-xl p-4 z-50 space-y-4 max-h-[85vh] overflow-y-auto"
              >
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-widest text-[#78716C] mb-2">
                    Підказка при наведенні
                  </p>
                  <div className="space-y-2">
                    <label className="flex items-center justify-between gap-2 text-xs text-[#1C1917] cursor-pointer">
                      <span>Номер Стронга</span>
                      <input
                        type="checkbox"
                        checked={hoverSettings.showStrong}
                        onChange={() => toggleHoverOption('showStrong')}
                        className="accent-[#1E3A8A] w-4 h-4 cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 text-xs text-[#1C1917] cursor-pointer">
                      <span>Парсінг слова</span>
                      <input
                        type="checkbox"
                        checked={hoverSettings.showParsing}
                        onChange={() => toggleHoverOption('showParsing')}
                        className="accent-[#1E3A8A] w-4 h-4 cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 text-xs text-[#1C1917] cursor-pointer">
                      <span>Основне значення слова</span>
                      <input
                        type="checkbox"
                        checked={hoverSettings.showMeaning}
                        onChange={() => toggleHoverOption('showMeaning')}
                        className="accent-[#1E3A8A] w-4 h-4 cursor-pointer"
                      />
                    </label>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E7E2D8] space-y-3">
                  <p className="text-[11px] font-semibold uppercase tracking-widest text-[#78716C]">
                    Текст і розділ
                  </p>
                  <label className="flex items-center justify-between gap-2 text-xs text-[#1C1917] cursor-pointer">
                    <span>Грецькі наголоси (політоніка)</span>
                    <input
                      type="checkbox"
                      checked={usePolytonicText}
                      onChange={togglePolytonicText}
                      className="accent-[#1E3A8A] w-4 h-4 cursor-pointer"
                    />
                  </label>

                  <div className="space-y-1.5">
                    <p className="text-[11px] text-[#78716C]">Формат читання</p>
                    <div
                      role="group"
                      aria-label="Формат читання"
                      className="grid grid-cols-2 gap-1 p-0.5 bg-[#F1EDE4] rounded-md border border-[#E7E2D8]"
                    >
                      <button
                        type="button"
                        onClick={() => setReadingMode('verse')}
                        className={`px-2.5 py-1.5 text-xs font-medium rounded-xs transition-colors whitespace-nowrap cursor-pointer ${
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
                        className={`px-2.5 py-1.5 text-xs font-medium rounded-xs transition-colors whitespace-nowrap cursor-pointer ${
                          readingMode === 'paragraph'
                            ? 'bg-white text-[#1C1917] shadow-2xs'
                            : 'text-[#57534E] hover:text-[#1C1917]'
                        }`}
                      >
                        Абзацом
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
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
                      className="w-full accent-[#1E3A8A] cursor-pointer"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      handleCopyChapter();
                      setSettingsMenuOpen(false);
                    }}
                    className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-md border border-[#E7E2D8] bg-white text-[#1C1917] hover:bg-[#F1EDE4] transition-colors cursor-pointer"
                  >
                    {copiedKey === 'chapter' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#1E3A8A]" />
                        <span>Розділ скопійовано</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Копіювати весь розділ</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="pt-3 border-t border-[#E7E2D8] space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSettingsMenuOpen(false);
                      setAboutModalOpen(true);
                    }}
                    className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-md border border-[#E7E2D8] bg-white text-[#1C1917] hover:bg-[#F1EDE4] transition-colors cursor-pointer"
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
          className={`fixed top-16 left-0 z-30 h-[calc(100dvh-4rem)] w-72 sm:w-80 shrink-0 bg-[#F7F4EE] border-r border-[#E7E2D8] shadow-xl overflow-y-auto transition-transform duration-200 pb-24 ${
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
                                  ? 'bg-[#EBE6DF] text-[#1E3A8A] font-semibold'
                                  : 'text-[#292524] hover:bg-[#F1EDE4]'
                              }`}
                            >
                              <span className="truncate">{book.nameUk}</span>
                              <ChevronDown
                                className={`w-3.5 h-3.5 shrink-0 ml-2 text-[#78716C] transition-transform duration-150 ${
                                  isExpanded ? 'rotate-180 text-[#1E3A8A]' : ''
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
                                          ? 'bg-[#1E3A8A] border-[#1E3A8A] text-white'
                                          : 'bg-white border-[#E7E2D8] text-[#292524] hover:border-[#1E3A8A] hover:text-[#1E3A8A]'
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
          onMouseUp={handleTextSelection}
          className="flex-1 min-w-0 px-4 sm:px-6 py-8 lg:py-10"
        >
          <div className="w-full md:w-[70%] mx-auto">
            <PWAFirstLoadBanner />

            {/* Integrated Search Bar */}
            <div className="mb-8">
              <div className="relative flex items-center">
                <Search className="w-4 h-4 text-[#78716C] absolute left-3.5 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Пошук у грецькому тексті або посилання (напр. λογος, ів 3 16, мат. 5.3, об 21) — натисніть /"
                  aria-label="Пошук у тексті або за посиланням"
                  className="w-full pl-10 pr-10 py-2.5 text-sm bg-white border border-[#E7E2D8] rounded-md text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus:border-[#1E3A8A] transition-colors"
                />
                {isSearching && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Очистити пошук"
                    className="absolute right-2.5 p-1 text-[#78716C] hover:text-[#1C1917] rounded cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {isSearching ? (
              /* Search Results View */
              <section aria-label="Результати пошуку">
                <div className="pb-4 mb-6 border-b border-[#E7E2D8] flex flex-wrap items-baseline justify-between gap-4">
                  <div>
                    <p className="text-xs uppercase tracking-widest text-[#78716C]">
                      Пошук по тексту
                    </p>
                    <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#1C1917] mt-1">
                      Результати для &ldquo;{searchQuery.trim()}&rdquo;
                    </h1>
                  </div>
                  <p className="text-xs text-[#57534E] tabular-nums">
                    {searchOutput.totalMatches === 0
                      ? '0 збігів'
                      : searchOutput.totalMatches > searchOutput.results.length
                        ? `Показано ${searchOutput.results.length} із ${searchOutput.totalMatches.toLocaleString()} збігів`
                        : `Знайдено віршів: ${searchOutput.totalMatches.toLocaleString()}`}
                  </p>
                </div>

                {searchOutput.results.length === 0 ? (
                  <div className="py-16 text-center border border-[#E7E2D8] rounded-md bg-white/60 px-6">
                    <BookOpen className="w-7 h-7 text-[#A8A29E] mx-auto mb-3" />
                    <p className="text-base font-medium text-[#292524]">
                      За вашим запитом віршів не знайдено
                    </p>
                    <p className="text-sm text-[#78716C] mt-1 max-w-md mx-auto">
                      Спробуйте шукати грецькі слова (наприклад,{' '}
                      <span className="font-greek text-[#1C1917]">θεος</span>,{' '}
                      <span className="font-greek text-[#1C1917]">χριστος</span>,{' '}
                      <span className="font-greek text-[#1C1917]">πιστις</span>) або посилання
                      на зразок <span className="text-[#1C1917]">ів 3 16</span>,{' '}
                      <span className="text-[#1C1917]">мат. 5.3</span> чи{' '}
                      <span className="text-[#1C1917]">об 21:4</span>.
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
                          className="text-left text-xs font-semibold text-[#1E3A8A] hover:underline whitespace-nowrap shrink-0 tabular-nums w-40 cursor-pointer"
                        >
                          {item.bookUk} {item.chapter}:{item.verse}
                        </button>
                        <p
                          onClick={() => navigateTo(item.book, item.chapter, item.verse)}
                          className="font-greek text-[17px] leading-[1.75] text-[#1C1917] cursor-pointer group-hover:text-[#000000]"
                        >
                          {highlightSearchMatch(item.text, searchQuery)}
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
                  <div className="grid grid-cols-[auto_1fr_auto] items-center gap-1.5 sm:gap-4">
                    <button
                      type="button"
                      disabled={!prevTarget}
                      onClick={() =>
                        prevTarget && navigateTo(prevTarget.book, prevTarget.chapter)
                      }
                      className="inline-flex items-center gap-1 px-2 sm:px-3 py-1.5 text-xs font-medium rounded-md border border-[#E7E2D8] bg-white text-[#292524] hover:border-[#D6CEBE] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>Попередній</span>
                    </button>

                    <h1 className="flex justify-center min-w-0">
                      <button
                        type="button"
                        onClick={() => setChapterGridOpen((v) => !v)}
                        aria-expanded={chapterGridOpen}
                        title={`Обрати розділ книги «${currentBook.nameUk}»`}
                        className="inline-flex items-center justify-center px-2 sm:px-3 py-1 rounded-md border border-transparent hover:border-[#D6CEBE] hover:bg-white transition-colors font-display text-xl sm:text-3xl font-semibold tracking-tight text-[#1C1917] cursor-pointer max-w-full"
                      >
                        <span className="truncate">
                          {currentBook.nameUk} {selectedChapter}
                        </span>
                      </button>
                    </h1>

                    <button
                      type="button"
                      disabled={!nextTarget}
                      onClick={() =>
                        nextTarget && navigateTo(nextTarget.book, nextTarget.chapter)
                      }
                      className="inline-flex items-center gap-1 px-2 sm:px-3 py-1.5 text-xs font-medium rounded-md border border-[#E7E2D8] bg-white text-[#292524] hover:border-[#D6CEBE] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>Наступний</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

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
                                ? 'bg-[#1E3A8A] text-white'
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
                              <p className="font-greek text-[#1C1917]" style={currentFont.textStyle}>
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
                                  }}
                                  className="mt-2 inline-flex items-start gap-1.5 text-left text-xs text-[#44403C] bg-[#FBF9F5]/90 border border-[#E7E2D8] rounded-md px-2.5 py-1.5 hover:border-[#D6CEBE] cursor-pointer"
                                >
                                  <StickyNote className="w-3.5 h-3.5 text-[#1E3A8A] shrink-0 mt-0.5" />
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
                                    : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100 text-[#78716C] hover:text-[#1C1917]'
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
                                    ? 'opacity-100 text-[#1E3A8A]'
                                    : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100 text-[#78716C] hover:text-[#1C1917]'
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
                                }}
                                title="Додати або змінити примітку"
                                aria-label="Примітка до вірша"
                                className={`p-1.5 rounded-xs transition-opacity cursor-pointer ${
                                  verseNote
                                    ? 'opacity-100 text-[#1E3A8A]'
                                    : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100 text-[#78716C] hover:text-[#1C1917]'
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
                                    ? 'opacity-100 text-[#1E3A8A]'
                                    : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100 text-[#78716C] hover:text-[#1C1917]'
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
                                    className="px-2 py-0.5 text-[11px] font-medium rounded bg-[#1E3A8A] text-white whitespace-nowrap cursor-pointer"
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
                    <p className="font-greek text-[#1C1917]" style={currentFont.textStyle}>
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
                        className="inline-flex items-center gap-2 text-sm font-medium text-[#292524] hover:text-[#1E3A8A] transition-colors cursor-pointer"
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
                        className="inline-flex items-center gap-2 text-sm font-medium text-[#292524] hover:text-[#1E3A8A] transition-colors cursor-pointer"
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
      </div>

      {/* Floating Selection Toolbar (when user highlights/selects Greek text) */}
      {selectionPopup && (
        <div
          style={{
            left: `${Math.max(140, Math.min(selectionPopup.x, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 160))}px`,
            top: `${Math.max(76, selectionPopup.y - 12)}px`,
            transform: 'translate(-50%, -100%)',
          }}
          className="fixed z-40 flex items-center gap-1.5 rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-2.5 py-1.5 shadow-xl"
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
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded bg-[#1E3A8A] text-white hover:bg-[#172D6B] cursor-pointer whitespace-nowrap"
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

      {/* Docked Bottom Study Panel: Dictionary tab + Bookmarks/Highlights + Notes */}
      <BottomStudyPanel
        activeTab={studyTab}
        onTabChange={setStudyTab}
        isOpen={studyPanelOpen}
        onToggleOpen={() => setStudyPanelOpen((v) => !v)}
        selectedWord={selectedWord}
        strongsDict={strongsDict}
        onSelectStrongCode={handleSelectStrongCode}
        onSearchInBible={(greekWord) => {
          setSearchQuery(normalizeGreek(greekWord));
        }}
        highlights={highlights}
        bookmarks={bookmarks}
        notes={notes}
        activeVerseForNote={activeVerseForNote}
        onJumpToVerse={(book, ch, v) => navigateTo(book, ch, v)}
        onRemoveHighlight={removeVerseHighlight}
        onRemoveBookmark={removeBookmark}
        onSaveNote={saveNote}
        onDeleteNote={deleteNote}
      />

      <OfflineIndicator />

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
            className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-lg border border-[#D6CEBE] bg-[#FBF9F5] p-6 shadow-2xl space-y-4"
          >
            <button
              type="button"
              onClick={() => setAboutModalOpen(false)}
              aria-label="Закрити вікно про програму"
              className="absolute right-4 top-4 p-1.5 text-[#78716C] hover:text-[#1C1917] rounded-md hover:bg-[#F1EDE4] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <h2
              id="about-dialog-title"
              className="font-display text-2xl sm:text-3xl font-semibold text-[#1C1917] text-center px-8"
            >
              Про програму
            </h2>

            <div className="space-y-3 text-sm text-[#292524] leading-relaxed">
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

            <div className="pt-3 border-t border-[#E7E2D8] space-y-2.5 text-xs text-[#44403C] leading-relaxed">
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

            <div className="pt-4 border-t border-[#E7E2D8] space-y-3">
              <p className="text-center text-xs font-medium text-[#78716C] tabular-nums">
                Версія {APP_VERSION}
              </p>
              <div className="flex justify-start">
                <button
                  type="button"
                  onClick={handleCheckAppUpdate}
                  disabled={isUpdatingApp}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md border border-[#D6CEBE] bg-white text-[#1C1917] hover:bg-[#F1EDE4] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isUpdatingApp ? 'animate-spin' : ''}`} />
                  <span>{isUpdatingApp ? 'Оновлення...' : 'Оновити'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
