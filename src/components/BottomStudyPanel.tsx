import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Search,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import {
  StrongsEntry,
  WordAnalysis,
  lookupStrongByCode,
  searchStrongsEntries,
} from '../data/lexicon';
import {
  BookmarkItem,
  HIGHLIGHT_SWATCHES,
  HighlightColor,
  HighlightItem,
  NoteItem,
} from '../hooks/useStudyStore';

export type StudyPanelTab = 'dictionary' | 'bookmarks' | 'notes';

export type FrequencyScope = 'all' | 'book';

function formatOccurrencesUk(count: number | null): string {
  if (count === null) return '...';
  const mod100 = count % 100;
  const mod10 = count % 10;
  if (mod100 >= 11 && mod100 <= 14) return `${count.toLocaleString('uk-UA')} разів`;
  if (mod10 === 1) return `${count.toLocaleString('uk-UA')} раз`;
  if (mod10 >= 2 && mod10 <= 4) return `${count.toLocaleString('uk-UA')} рази`;
  return `${count.toLocaleString('uk-UA')} разів`;
}

interface BottomStudyPanelProps {
  activeTab: StudyPanelTab;
  onTabChange: (tab: StudyPanelTab) => void;
  isOpen: boolean;
  onToggleOpen: () => void;
  selectedWord: WordAnalysis | null;
  strongsDict: Record<string, StrongsEntry> | null;
  onSelectStrongCode: (code: string) => void;
  onSearchInBible: (word: WordAnalysis) => void;
  currentBookNameUk: string;
  wordFreqTotal: number | null;
  wordFreqInBook: number | null;
  frequencyScope: FrequencyScope;
  onFrequencyScopeChange: (scope: FrequencyScope) => void;
  highlights: Record<string, HighlightItem>;
  bookmarks: BookmarkItem[];
  notes: Record<string, NoteItem>;
  activeVerseForNote: {
    key: string;
    book: string;
    bookUk: string;
    chapter: number;
    verse: number;
    text: string;
  } | null;
  onJumpToVerse: (book: string, chapter: number, verse: number) => void;
  onRemoveHighlight: (verseKey: string) => void;
  onRemoveBookmark: (id: string) => void;
  onSaveNote: (payload: {
    key: string;
    book: string;
    bookUk: string;
    chapter: number;
    verse: number;
    content: string;
  }) => void;
  onDeleteNote: (verseKey: string) => void;
}

export const BottomStudyPanel: React.FC<BottomStudyPanelProps> = ({
  activeTab,
  onTabChange,
  isOpen,
  onToggleOpen,
  selectedWord,
  strongsDict,
  onSelectStrongCode,
  onSearchInBible,
  currentBookNameUk,
  wordFreqTotal,
  wordFreqInBook,
  frequencyScope,
  onFrequencyScopeChange,
  highlights,
  bookmarks,
  notes,
  activeVerseForNote,
  onJumpToVerse,
  onRemoveHighlight,
  onRemoveBookmark,
  onSaveNote,
  onDeleteNote,
}) => {
  const [dictSearch, setDictSearch] = useState(() => {
    try {
      return localStorage.getItem('bgreek_dict_search_v1') || '';
    } catch {
      return '';
    }
  });
  const [colorFilter, setColorFilter] = useState<HighlightColor | 'all'>(() => {
    try {
      const saved = localStorage.getItem('bgreek_color_filter_v1');
      if (saved === 'all' || saved === 'amber' || saved === 'sage' || saved === 'lapis' || saved === 'rose') {
        return saved;
      }
    } catch {}
    return 'all';
  });
  const [noteDraft, setNoteDraft] = useState('');
  const panelScrollRef = useRef<HTMLDivElement>(null);
  const hasRestoredPanelScrollRef = useRef(false);

  useEffect(() => {
    try {
      localStorage.setItem('bgreek_dict_search_v1', dictSearch);
    } catch {}
  }, [dictSearch]);

  useEffect(() => {
    try {
      localStorage.setItem('bgreek_color_filter_v1', colorFilter);
    } catch {}
  }, [colorFilter]);

  useEffect(() => {
    if (activeVerseForNote) {
      try {
        const draftRaw = localStorage.getItem('bgreek_note_draft_v1');
        if (draftRaw) {
          const parsed = JSON.parse(draftRaw) as { key?: string; content?: string };
          if (parsed.key === activeVerseForNote.key && typeof parsed.content === 'string') {
            setNoteDraft(parsed.content);
            return;
          }
        }
      } catch {}
      setNoteDraft(notes[activeVerseForNote.key]?.content ?? '');
    }
  }, [activeVerseForNote, notes]);

  useEffect(() => {
    if (!isOpen || !panelScrollRef.current) return;
    if (!hasRestoredPanelScrollRef.current) {
      hasRestoredPanelScrollRef.current = true;
      try {
        const raw = localStorage.getItem('bgreek_panel_scroll_v1');
        if (raw !== null) {
          const val = Number(raw);
          if (Number.isFinite(val) && val > 0) {
            window.requestAnimationFrame(() => {
              if (panelScrollRef.current) panelScrollRef.current.scrollTop = val;
            });
          }
        }
      } catch {}
    }
  }, [isOpen, activeTab]);

  const dictSearchResults = useMemo(() => {
    if (!dictSearch.trim()) return [];
    return searchStrongsEntries(dictSearch, strongsDict, 25);
  }, [dictSearch, strongsDict]);

  const highlightList = useMemo(() => {
    const arr = Object.values(highlights).sort((a, b) => b.updatedAt - a.updatedAt);
    if (colorFilter === 'all') return arr;
    return arr.filter((h) => h.color === colorFilter);
  }, [highlights, colorFilter]);

  const filteredBookmarks = useMemo(() => {
    if (colorFilter === 'all') return bookmarks;
    return bookmarks.filter((b) => b.color === colorFilter);
  }, [bookmarks, colorFilter]);

  const notesList = useMemo(
    () => Object.values(notes).sort((a, b) => b.updatedAt - a.updatedAt),
    [notes],
  );

  const renderEtymologyWithLinks = (etym: string) => {
    const parts = etym.split(/(G\d{1,4})/g);
    return parts.map((part, idx) => {
      if (/^G\d{1,4}$/.test(part)) {
        const hit = lookupStrongByCode(part, strongsDict);
        if (hit) {
          return (
            <button
              key={`${part}-${idx}`}
              type="button"
              onClick={() => onSelectStrongCode(hit.code)}
              className="text-[#357657] font-semibold hover:underline cursor-pointer mx-0.5"
            >
              {part}
            </button>
          );
        }
      }
      return <span key={idx}>{part}</span>;
    });
  };

  const totalSavedCount = bookmarks.length + Object.keys(highlights).length;
  const totalNotesCount = Object.keys(notes).length;

  return (
    <section
      aria-label="Панель словника, закладок та приміток"
      className="sticky bottom-0 z-20 bg-[#F7F4EE] border-t border-[#D6CEBE] shadow-[0_-4px_20px_rgba(28,25,23,0.06)]"
    >
      {/* Bottom Tab Header Bar */}
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 h-11 flex items-center justify-between gap-2 sm:gap-3 border-b border-[#E7E2D8]">
        <div role="tablist" className="flex items-center gap-1 overflow-x-auto shrink-0">
          <button
            role="tab"
            type="button"
            aria-selected={isOpen && activeTab === 'dictionary'}
            onClick={() => {
              onTabChange('dictionary');
              if (!isOpen) onToggleOpen();
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isOpen && activeTab === 'dictionary'
                ? 'bg-white text-[#357657] border border-[#E7E2D8]'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Словник</span>
          </button>

          <button
            role="tab"
            type="button"
            aria-selected={isOpen && activeTab === 'bookmarks'}
            onClick={() => {
              onTabChange('bookmarks');
              if (!isOpen) onToggleOpen();
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isOpen && activeTab === 'bookmarks'
                ? 'bg-white text-[#357657] border border-[#E7E2D8]'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            <BookMarked className="w-3.5 h-3.5" />
            <span>Закладки</span>
            {totalSavedCount > 0 && (
              <span className="hidden sm:inline text-[11px] text-[#78716C] tabular-nums">
                · {totalSavedCount}
              </span>
            )}
          </button>

          <button
            role="tab"
            type="button"
            aria-selected={isOpen && activeTab === 'notes'}
            onClick={() => {
              onTabChange('notes');
              if (!isOpen) onToggleOpen();
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isOpen && activeTab === 'notes'
                ? 'bg-white text-[#357657] border border-[#E7E2D8]'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            <StickyNote className="w-3.5 h-3.5" />
            <span>Примітки</span>
            {totalNotesCount > 0 && (
              <span className="hidden sm:inline text-[11px] text-[#78716C] tabular-nums">
                · {totalNotesCount}
              </span>
            )}
          </button>
        </div>

        {/* Tablet & Desktop inline Dictionary Search between tabs and Collapse button */}
        {isOpen && activeTab === 'dictionary' && (
          <div className="hidden sm:flex items-center flex-1 min-w-0 mx-2 relative">
            <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={dictSearch}
              onChange={(e) => setDictSearch(e.target.value)}
              placeholder="Пошук у словнику (G26, αγαπη, любов)..."
              aria-label="Пошук у словнику"
              className="w-full h-9 pl-9 pr-8 py-1.5 text-sm bg-white border border-[#E7E2D8] rounded-md text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus:border-[#357657]"
            />
            {dictSearch && (
              <button
                type="button"
                onClick={() => setDictSearch('')}
                aria-label="Очистити пошук словника"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#78716C] hover:text-[#1C1917] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        {/* Bookmark Color Filters in one row between Notes tab and Collapse button (visible only when Bookmarks is active) */}
        {isOpen && activeTab === 'bookmarks' && (
          <div className="flex items-center gap-1 sm:gap-1.5 flex-1 min-w-0 overflow-x-auto mx-1 sm:mx-2">
            <button
              type="button"
              onClick={() => setColorFilter('all')}
              className={`px-2 sm:px-2.5 py-1 text-xs rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                colorFilter === 'all'
                  ? 'bg-white border-[#357657] text-[#357657] font-medium'
                  : 'bg-transparent border-[#E7E2D8] text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              Усі ({totalSavedCount})
            </button>
            {(Object.keys(HIGHLIGHT_SWATCHES) as HighlightColor[]).map((colorKey) => (
              <button
                key={colorKey}
                type="button"
                onClick={() => setColorFilter(colorKey)}
                title={HIGHLIGHT_SWATCHES[colorKey].label}
                aria-label={HIGHLIGHT_SWATCHES[colorKey].label}
                className={`inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1 text-xs rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  colorFilter === colorKey
                    ? 'bg-white border-[#357657] text-[#1C1917] font-medium'
                    : 'bg-transparent border-[#E7E2D8] text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                <span
                  className={`w-2.5 h-2.5 rounded-full shrink-0 ${HIGHLIGHT_SWATCHES[colorKey].badgeClass}`}
                />
                <span className="hidden sm:inline">{HIGHLIGHT_SWATCHES[colorKey].label}</span>
              </button>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={onToggleOpen}
          aria-label={isOpen ? 'Згорнути панель' : 'Розгорнути панель'}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#57534E] hover:text-[#1C1917] rounded-md hover:bg-[#EBE6DF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isOpen ? (
            <>
              <ChevronDown className="w-4 h-4" />
              <span className="hidden sm:inline">Згорнути</span>
            </>
          ) : (
            <>
              <ChevronUp className="w-4 h-4" />
              <span className="hidden sm:inline">Розгорнути</span>
            </>
          )}
        </button>
      </div>

      {/* Expandable Bottom Content */}
      {isOpen && (
        <div
          ref={panelScrollRef}
          onScroll={(e) => {
            try {
              localStorage.setItem(
                'bgreek_panel_scroll_v1',
                String(Math.round(e.currentTarget.scrollTop)),
              );
            } catch {}
          }}
          className="max-w-[1440px] mx-auto overflow-y-auto px-2.5 sm:px-5 lg:px-6 py-2 max-h-56 sm:max-h-60"
        >
          {activeTab === 'dictionary' && (
            <div className="max-w-6xl mx-auto space-y-2 text-base">
              {/* Mobile Lexicon Search (shown below bar only on mobile) */}
              <div className="sm:hidden flex items-center">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={dictSearch}
                    onChange={(e) => setDictSearch(e.target.value)}
                    placeholder="Пошук у словнику (G26, αγαπη, любов)..."
                    className="w-full h-9 pl-9 pr-8 py-1.5 text-sm bg-white border border-[#E7E2D8] rounded-md text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus:border-[#357657]"
                  />
                  {dictSearch && (
                    <button
                      type="button"
                      onClick={() => setDictSearch('')}
                      aria-label="Очистити пошук словника"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#78716C] hover:text-[#1C1917] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {dictSearch.trim() ? (
                <div className="bg-white border border-[#E7E2D8] rounded-md divide-y divide-[#EFECE4]">
                  {dictSearchResults.length === 0 ? (
                    <p className="p-3 text-xs text-[#78716C]">
                      За запитом «{dictSearch.trim()}» нічого не знайдено у словнику Стронга.
                    </p>
                  ) : (
                    dictSearchResults.map(({ code, entry }) => (
                      <button
                        key={code}
                        type="button"
                        onClick={() => {
                          onSelectStrongCode(code);
                          setDictSearch('');
                        }}
                        className="w-full text-left px-3 py-2 hover:bg-[#F7F4EE] transition-colors flex items-baseline justify-between gap-3 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <span className="text-xs font-semibold text-[#357657] tabular-nums mr-2">
                            {code}
                          </span>
                          <span className="font-greek text-sm font-semibold text-[#1C1917] mr-2">
                            {entry.l}
                          </span>
                          <span className="text-xs text-[#78716C] mr-2">
                            {entry.t}
                          </span>
                          <span className="text-xs text-[#292524]">{entry.m}</span>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              ) : selectedWord ? (
                <div className="bg-white border border-[#E7E2D8] rounded-md px-3 py-2 sm:px-4 sm:py-2.5">
                  <div className="pb-1.5 border-b border-[#EFECE4]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 min-w-0">
                        <span className="font-greek text-xl sm:text-2xl font-semibold text-[#1C1917]">
                          {selectedWord.polytonic}
                        </span>
                        {selectedWord.lemma && (
                          <span className="text-sm text-[#57534E]">
                            Лема:{' '}
                            <strong className="font-greek text-[#1C1917]">
                              {selectedWord.lemma}
                            </strong>
                          </span>
                        )}
                        {selectedWord.translit && (
                          <span className="text-xs italic text-[#78716C]">
                            [{selectedWord.translit}]
                          </span>
                        )}
                      </div>

                      <div
                        role="group"
                        aria-label="Діапазон і пошук у тексті"
                        className="flex flex-wrap items-center gap-1.5 shrink-0"
                      >
                        <button
                          type="button"
                          onClick={() => onFrequencyScopeChange('book')}
                          className={`px-2 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            frequencyScope === 'book'
                              ? 'border-[#357657] bg-[#357657]/12 text-[#357657]'
                              : 'border-[#E7E2D8] bg-[#FBF9F5] text-[#292524] hover:border-[#D6CEBE]'
                          }`}
                        >
                          {currentBookNameUk}
                        </button>
                        <button
                          type="button"
                          onClick={() => onFrequencyScopeChange('all')}
                          className={`px-2 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            frequencyScope === 'all'
                              ? 'border-[#357657] bg-[#357657]/12 text-[#357657]'
                              : 'border-[#E7E2D8] bg-[#FBF9F5] text-[#292524] hover:border-[#D6CEBE]'
                          }`}
                        >
                          Весь текст
                        </button>
                        {selectedWord.lemma && (
                          <button
                            type="button"
                            onClick={() => onSearchInBible(selectedWord)}
                            className="px-2 py-1 text-xs font-medium rounded-md border border-[#E7E2D8] bg-[#FBF9F5] text-[#292524] hover:border-[#357657] hover:text-[#357657] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Знайти в тексті
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-[#57534E]">
                      <span>Парсінг: {selectedWord.parsingUk}</span>
                      {selectedWord.rmac !== '—' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-xs text-[#78716C]">
                            {selectedWord.rmac}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="mt-2 grid grid-cols-1 md:grid-cols-3 gap-2.5 sm:gap-3">
                    <div className="md:col-span-2 space-y-1.5">
                      <div>
                        <p className="text-[11px] uppercase tracking-wider text-[#78716C] font-semibold">
                          Основне значення
                        </p>
                        <p className="mt-0.5 text-base sm:text-lg font-semibold text-[#1C1917] leading-snug">
                          {selectedWord.meaningUk}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] uppercase tracking-wider text-[#78716C] font-semibold">
                          Словникова стаття
                        </p>
                        <p className="mt-0.5 text-base sm:text-lg text-[#292524] leading-snug">
                          {selectedWord.definitionUk}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1.5 md:border-l md:border-[#EFECE4] md:pl-3">
                      <div className="flex items-baseline gap-2 flex-wrap">
                        <p className="text-[11px] uppercase tracking-wider text-[#78716C] font-semibold">
                          Частота слова:
                        </p>
                        <p className="text-xs sm:text-sm font-semibold text-[#1C1917] tabular-nums leading-snug">
                          {formatOccurrencesUk(
                            frequencyScope === 'all' ? wordFreqTotal : wordFreqInBook,
                          )}
                        </p>
                      </div>

                      {selectedWord.etymology && (
                        <div>
                          <p className="text-[11px] uppercase tracking-wider text-[#78716C] font-semibold">
                            Етимологія / походження
                          </p>
                          <p className="mt-0.5 text-sm sm:text-base text-[#57534E] leading-snug">
                            {renderEtymologyWithLinks(selectedWord.etymology)}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="bg-white border border-[#E7E2D8] rounded-md p-4 text-center">
                  <p className="text-base font-medium text-[#292524]">
                    Натисніть на будь-яке грецьке слово в тексті вище
                  </p>
                  <p className="text-sm text-[#78716C] mt-0.5">
                    У цій вкладці відкриється словник українською мовою, частота вживання та граматичний парсінг слова.
                  </p>
                </div>
              )}
            </div>
          )}

          {activeTab === 'bookmarks' && (
            <div className="max-w-4xl mx-auto space-y-2">
              {filteredBookmarks.length === 0 && highlightList.length === 0 ? (
                <div className="bg-white border border-[#E7E2D8] rounded-md p-4 text-center">
                  <p className="text-sm font-medium text-[#292524]">
                    Ще немає збережених закладок чи виділень
                  </p>
                  <p className="text-xs text-[#78716C] mt-1">
                    Виділіть фрагмент тексту мишкою або натисніть кнопку закладки біля будь-якого вірша.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {/* Bookmarks Column */}
                  <div className="space-y-1.5">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#78716C]">
                      Закладки ({filteredBookmarks.length})
                    </h3>
                    {filteredBookmarks.length === 0 ? (
                      <p className="text-xs text-[#78716C] bg-white border border-[#E7E2D8] rounded-md p-2.5">
                        Закладок з таким фільтром немає.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {filteredBookmarks.map((bm) => (
                          <div
                            key={bm.id}
                            className="bg-white border border-[#E7E2D8] rounded-md px-2.5 py-1 flex items-center justify-between gap-2"
                          >
                            <div className="flex items-baseline gap-2 min-w-0 flex-1">
                              {bm.color && (
                                <span
                                  className={`w-2.5 h-2.5 rounded-full shrink-0 self-center ${HIGHLIGHT_SWATCHES[bm.color].badgeClass}`}
                                />
                              )}
                              <button
                                type="button"
                                onClick={() => onJumpToVerse(bm.book, bm.chapter, bm.verse)}
                                className="text-sm font-semibold text-[#357657] hover:underline tabular-nums whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                {bm.bookUk} {bm.chapter}:{bm.verse}
                              </button>
                              <p
                                onClick={() => onJumpToVerse(bm.book, bm.chapter, bm.verse)}
                                title={bm.selectedText || bm.text}
                                className="font-greek text-base sm:text-lg text-[#1C1917] leading-snug truncate min-w-0 cursor-pointer"
                              >
                                {bm.selectedText || bm.text}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => onRemoveBookmark(bm.id)}
                              aria-label="Видалити закладку"
                              className="p-1 text-[#78716C] hover:text-[#9A3412] shrink-0 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Highlights Column */}
                  <div className="space-y-1.5">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#78716C]">
                      Виділені уривки ({highlightList.length})
                    </h3>
                    {highlightList.length === 0 ? (
                      <p className="text-xs text-[#78716C] bg-white border border-[#E7E2D8] rounded-md p-2.5">
                        Виділених віршів з таким фільтром немає.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {highlightList.map((hl) => (
                          <div
                            key={hl.key}
                            className={`border border-[#E7E2D8] rounded-md px-2.5 py-1 flex items-center justify-between gap-2 ${HIGHLIGHT_SWATCHES[hl.color].bgClass}`}
                          >
                            <div className="flex items-baseline gap-2 min-w-0 flex-1">
                              <button
                                type="button"
                                onClick={() => onJumpToVerse(hl.book, hl.chapter, hl.verse)}
                                className="text-sm font-semibold text-[#357657] hover:underline tabular-nums whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                {hl.bookUk} {hl.chapter}:{hl.verse}
                              </button>
                              <p
                                onClick={() => onJumpToVerse(hl.book, hl.chapter, hl.verse)}
                                title={hl.selectedText || hl.text}
                                className="font-greek text-base sm:text-lg text-[#1C1917] leading-snug truncate min-w-0 cursor-pointer"
                              >
                                {hl.selectedText || hl.text}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => onRemoveHighlight(hl.key)}
                              aria-label="Зняти виділення"
                              className="p-1 text-[#57534E] hover:text-[#9A3412] shrink-0 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'notes' && (
            <div className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Active Verse Note Editor */}
              <div className="bg-white border border-[#E7E2D8] rounded-md p-3">
                {activeVerseForNote ? (
                  <>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-sm font-semibold text-[#357657] tabular-nums truncate">
                        {activeVerseForNote.bookUk} {activeVerseForNote.chapter}:
                        {activeVerseForNote.verse}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        {notes[activeVerseForNote.key] && (
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteNote(activeVerseForNote.key);
                              setNoteDraft('');
                              try {
                                localStorage.removeItem('bgreek_note_draft_v1');
                              } catch {}
                            }}
                            className="text-xs text-[#9A3412] hover:underline cursor-pointer"
                          >
                            Видалити
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            try {
                              localStorage.removeItem('bgreek_note_draft_v1');
                            } catch {}
                            onSaveNote({
                              key: activeVerseForNote.key,
                              book: activeVerseForNote.book,
                              bookUk: activeVerseForNote.bookUk,
                              chapter: activeVerseForNote.chapter,
                              verse: activeVerseForNote.verse,
                              content: noteDraft,
                            });
                          }}
                          className="px-3 py-1 text-xs font-medium rounded-md bg-[#357657] text-white hover:bg-[#2A5F46] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Зберегти
                        </button>
                      </div>
                    </div>
                    <textarea
                      value={noteDraft}
                      onChange={(e) => {
                        const val = e.target.value;
                        setNoteDraft(val);
                        try {
                          localStorage.setItem(
                            'bgreek_note_draft_v1',
                            JSON.stringify({ key: activeVerseForNote.key, content: val }),
                          );
                        } catch {}
                      }}
                      rows={4}
                      placeholder="Напишіть коментар, думку або богословську примітку..."
                      className="w-full p-2.5 text-base bg-[#FBF9F5] border border-[#E7E2D8] rounded-md text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus:border-[#357657]"
                    />
                  </>
                ) : (
                  <p className="text-sm text-[#78716C]">
                    Натисніть іконку примітки біля будь-якого вірша, щоб додати або відредагувати нотатку.
                  </p>
                )}
              </div>

              {/* Saved Notes List */}
              <div className="space-y-1.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#78716C]">
                  Усі примітки ({notesList.length})
                </h3>
                {notesList.length === 0 ? (
                  <p className="text-sm text-[#78716C] bg-white border border-[#E7E2D8] rounded-md p-3">
                    У вас поки немає збережених приміток.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {notesList.map((note) => (
                      <div
                        key={note.key}
                        className="bg-white border border-[#E7E2D8] rounded-md px-2.5 py-1 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-baseline gap-2 min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() =>
                              onJumpToVerse(note.book, note.chapter, note.verse)
                            }
                            className="text-sm font-semibold text-[#357657] hover:underline tabular-nums whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {note.bookUk} {note.chapter}:{note.verse}
                          </button>
                          <p
                            onClick={() =>
                              onJumpToVerse(note.book, note.chapter, note.verse)
                            }
                            title={note.content}
                            className="text-base sm:text-lg text-[#292524] leading-snug truncate min-w-0 cursor-pointer"
                          >
                            {note.content}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteNote(note.key)}
                          aria-label="Видалити примітку"
                          className="p-1 text-[#78716C] hover:text-[#9A3412] shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
