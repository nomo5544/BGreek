import React, { useEffect, useMemo, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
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

interface BottomStudyPanelProps {
  activeTab: StudyPanelTab;
  onTabChange: (tab: StudyPanelTab) => void;
  isOpen: boolean;
  onToggleOpen: () => void;
  selectedWord: WordAnalysis | null;
  strongsDict: Record<string, StrongsEntry> | null;
  onSelectStrongCode: (code: string) => void;
  onSearchInBible: (greekWord: string) => void;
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
  const [dictSearch, setDictSearch] = useState('');
  const [copiedStrong, setCopiedStrong] = useState(false);
  const [colorFilter, setColorFilter] = useState<HighlightColor | 'all'>('all');
  const [noteDraft, setNoteDraft] = useState('');

  useEffect(() => {
    if (activeVerseForNote) {
      setNoteDraft(notes[activeVerseForNote.key]?.content ?? '');
    }
  }, [activeVerseForNote, notes]);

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

  const handleCopyStrongEntry = async () => {
    if (!selectedWord) return;
    const summary = `${selectedWord.polytonic} (${selectedWord.lemma}) — ${selectedWord.strongs}\n${selectedWord.parsingUk}\nЗначення: ${selectedWord.meaningUk}\n${selectedWord.definitionUk}`;
    try {
      await navigator.clipboard.writeText(summary);
      setCopiedStrong(true);
      window.setTimeout(() => setCopiedStrong(false), 1600);
    } catch {
      // Ignore clipboard error
    }
  };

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
              className="text-[#1E3A8A] font-semibold hover:underline cursor-pointer mx-0.5"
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
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-11 flex items-center justify-between gap-4 border-b border-[#E7E2D8]">
        <div role="tablist" className="flex items-center gap-1 overflow-x-auto">
          <button
            role="tab"
            type="button"
            aria-selected={isOpen && activeTab === 'dictionary'}
            onClick={() => {
              onTabChange('dictionary');
              if (!isOpen) onToggleOpen();
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isOpen && activeTab === 'dictionary'
                ? 'bg-white text-[#1E3A8A] border border-[#E7E2D8]'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Словник</span>
            {selectedWord && selectedWord.strongs !== '—' && (
              <span className="text-[11px] text-[#1E3A8A] tabular-nums font-semibold">
                · {selectedWord.strongs}
              </span>
            )}
          </button>

          <button
            role="tab"
            type="button"
            aria-selected={isOpen && activeTab === 'bookmarks'}
            onClick={() => {
              onTabChange('bookmarks');
              if (!isOpen) onToggleOpen();
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isOpen && activeTab === 'bookmarks'
                ? 'bg-white text-[#1E3A8A] border border-[#E7E2D8]'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            <BookMarked className="w-3.5 h-3.5" />
            <span>Закладки та виділення</span>
            {totalSavedCount > 0 && (
              <span className="text-[11px] text-[#78716C] tabular-nums">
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
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isOpen && activeTab === 'notes'
                ? 'bg-white text-[#1E3A8A] border border-[#E7E2D8]'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            <StickyNote className="w-3.5 h-3.5" />
            <span>Примітки</span>
            {totalNotesCount > 0 && (
              <span className="text-[11px] text-[#78716C] tabular-nums">
                · {totalNotesCount}
              </span>
            )}
          </button>
        </div>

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
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-4 h-72 sm:h-80 overflow-y-auto">
          {activeTab === 'dictionary' && (
            <div className="max-w-4xl mx-auto space-y-4">
              {/* Quick Lexicon Search */}
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-3.5 h-3.5 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={dictSearch}
                    onChange={(e) => setDictSearch(e.target.value)}
                    placeholder="Пошук у словнику Стронга (напр. G26, αγαπη, любов)..."
                    className="w-full pl-8 pr-8 py-1.5 text-xs bg-white border border-[#E7E2D8] rounded-md text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus:border-[#1E3A8A]"
                  />
                  {dictSearch && (
                    <button
                      type="button"
                      onClick={() => setDictSearch('')}
                      aria-label="Очистити пошук словника"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#78716C] hover:text-[#1C1917] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {dictSearch.trim() ? (
                <div className="bg-white border border-[#E7E2D8] rounded-md divide-y divide-[#EFECE4]">
                  {dictSearchResults.length === 0 ? (
                    <p className="p-4 text-xs text-[#78716C]">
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
                        className="w-full text-left px-4 py-2.5 hover:bg-[#F7F4EE] transition-colors flex items-baseline justify-between gap-4 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <span className="text-xs font-semibold text-[#1E3A8A] tabular-nums mr-2.5">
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
                <div className="bg-white border border-[#E7E2D8] rounded-md p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4 pb-3 border-b border-[#EFECE4]">
                    <div>
                      <div className="flex flex-wrap items-baseline gap-2.5">
                        <span className="font-greek text-2xl font-semibold text-[#1C1917]">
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
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#57534E]">
                        <span className="font-semibold text-[#1E3A8A] tabular-nums">
                          Стронг: {selectedWord.strongs}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>Парсінг: {selectedWord.parsingUk}</span>
                        {selectedWord.rmac !== '—' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-[11px] text-[#78716C]">
                              {selectedWord.rmac}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {selectedWord.lemma && (
                        <button
                          type="button"
                          onClick={() => onSearchInBible(selectedWord.lemma)}
                          className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-[#E7E2D8] bg-[#FBF9F5] text-[#292524] hover:border-[#D6CEBE] transition-colors whitespace-nowrap cursor-pointer"
                        >
                          Знайти в тексті
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleCopyStrongEntry}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-[#E7E2D8] bg-[#FBF9F5] text-[#292524] hover:border-[#D6CEBE] transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {copiedStrong ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#1E3A8A]" />
                            <span>Скопійовано</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Копіювати статтю</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="md:col-span-2 space-y-2">
                      <div>
                        <p className="text-[11px] uppercase tracking-wider text-[#78716C] font-medium">
                          Основне значення
                        </p>
                        <p className="mt-0.5 text-sm font-semibold text-[#1C1917]">
                          {selectedWord.meaningUk}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] uppercase tracking-wider text-[#78716C] font-medium">
                          Словникова стаття (Стронг)
                        </p>
                        <p className="mt-0.5 text-sm text-[#292524] leading-relaxed">
                          {selectedWord.definitionUk}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2 md:border-l md:border-[#EFECE4] md:pl-4">
                      <div>
                        <p className="text-[11px] uppercase tracking-wider text-[#78716C] font-medium">
                          Граматичний розбір (Парсінг)
                        </p>
                        <p className="mt-0.5 text-xs text-[#292524] leading-relaxed">
                          {selectedWord.parsingUk}
                        </p>
                      </div>
                      {selectedWord.etymology && (
                        <div>
                          <p className="text-[11px] uppercase tracking-wider text-[#78716C] font-medium">
                            Етимологія / походження
                          </p>
                          <p className="mt-0.5 text-xs text-[#57534E] leading-relaxed">
                            {renderEtymologyWithLinks(selectedWord.etymology)}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="bg-white border border-[#E7E2D8] rounded-md p-6 text-center">
                  <p className="text-sm font-medium text-[#292524]">
                    Натисніть на будь-яке грецьке слово в тексті вище
                  </p>
                  <p className="text-xs text-[#78716C] mt-1">
                    У цій вкладці відкриється словник Стронга українською мовою, номер Стронга та повний граматичний парсінг слова.
                  </p>
                </div>
              )}
            </div>
          )}

          {activeTab === 'bookmarks' && (
            <div className="max-w-4xl mx-auto space-y-4">
              {/* Color Filter */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setColorFilter('all')}
                    className={`px-2.5 py-1 text-xs rounded-md border transition-colors cursor-pointer ${
                      colorFilter === 'all'
                        ? 'bg-white border-[#1E3A8A] text-[#1E3A8A] font-medium'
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
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-md border transition-colors cursor-pointer ${
                        colorFilter === colorKey
                          ? 'bg-white border-[#1E3A8A] text-[#1C1917] font-medium'
                          : 'bg-transparent border-[#E7E2D8] text-[#57534E] hover:text-[#1C1917]'
                      }`}
                    >
                      <span
                        className={`w-2.5 h-2.5 rounded-full ${HIGHLIGHT_SWATCHES[colorKey].badgeClass}`}
                      />
                      <span>{HIGHLIGHT_SWATCHES[colorKey].label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {filteredBookmarks.length === 0 && highlightList.length === 0 ? (
                <div className="bg-white border border-[#E7E2D8] rounded-md p-6 text-center">
                  <p className="text-sm font-medium text-[#292524]">
                    Ще немає збережених закладок чи виділень
                  </p>
                  <p className="text-xs text-[#78716C] mt-1">
                    Виділіть фрагмент тексту мишкою або натисніть кнопку закладки біля будь-якого вірша.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Bookmarks Column */}
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#78716C]">
                      Закладки ({filteredBookmarks.length})
                    </h3>
                    {filteredBookmarks.length === 0 ? (
                      <p className="text-xs text-[#78716C] bg-white border border-[#E7E2D8] rounded-md p-3">
                        Закладок з таким фільтром немає.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {filteredBookmarks.map((bm) => (
                          <div
                            key={bm.id}
                            className="bg-white border border-[#E7E2D8] rounded-md p-3 flex items-start justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                {bm.color && (
                                  <span
                                    className={`w-2 h-2 rounded-full shrink-0 ${HIGHLIGHT_SWATCHES[bm.color].badgeClass}`}
                                  />
                                )}
                                <button
                                  type="button"
                                  onClick={() => onJumpToVerse(bm.book, bm.chapter, bm.verse)}
                                  className="text-xs font-semibold text-[#1E3A8A] hover:underline tabular-nums cursor-pointer"
                                >
                                  {bm.bookUk} {bm.chapter}:{bm.verse}
                                </button>
                              </div>
                              <p className="mt-1 font-greek text-sm text-[#1C1917] line-clamp-2">
                                {bm.selectedText || bm.text}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => onRemoveBookmark(bm.id)}
                              aria-label="Видалити закладку"
                              className="p-1 text-[#78716C] hover:text-[#9A3412] shrink-0 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Highlights Column */}
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#78716C]">
                      Виділені уривки ({highlightList.length})
                    </h3>
                    {highlightList.length === 0 ? (
                      <p className="text-xs text-[#78716C] bg-white border border-[#E7E2D8] rounded-md p-3">
                        Виділених віршів з таким фільтром немає.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {highlightList.map((hl) => (
                          <div
                            key={hl.key}
                            className={`border border-[#E7E2D8] rounded-md p-3 flex items-start justify-between gap-3 ${HIGHLIGHT_SWATCHES[hl.color].bgClass}`}
                          >
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => onJumpToVerse(hl.book, hl.chapter, hl.verse)}
                                className="text-xs font-semibold text-[#1E3A8A] hover:underline tabular-nums cursor-pointer"
                              >
                                {hl.bookUk} {hl.chapter}:{hl.verse}
                              </button>
                              <p className="mt-1 font-greek text-sm text-[#1C1917] line-clamp-2">
                                {hl.selectedText || hl.text}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => onRemoveHighlight(hl.key)}
                              aria-label="Зняти виділення"
                              className="p-1 text-[#57534E] hover:text-[#9A3412] shrink-0 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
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
            <div className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Active Verse Note Editor */}
              <div className="bg-white border border-[#E7E2D8] rounded-md p-4">
                {activeVerseForNote ? (
                  <>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-xs font-semibold text-[#1E3A8A] tabular-nums">
                        Примітка до {activeVerseForNote.bookUk} {activeVerseForNote.chapter}:
                        {activeVerseForNote.verse}
                      </span>
                      {notes[activeVerseForNote.key] && (
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteNote(activeVerseForNote.key);
                            setNoteDraft('');
                          }}
                          className="text-xs text-[#9A3412] hover:underline cursor-pointer"
                        >
                          Видалити
                        </button>
                      )}
                    </div>
                    <p className="font-greek text-xs text-[#57534E] line-clamp-2 mb-2.5">
                      {activeVerseForNote.text}
                    </p>
                    <textarea
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      rows={4}
                      placeholder="Напишіть коментар, думку або богословську примітку..."
                      className="w-full p-2.5 text-sm bg-[#FBF9F5] border border-[#E7E2D8] rounded-md text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus:border-[#1E3A8A]"
                    />
                    <div className="mt-2.5 flex justify-end">
                      <button
                        type="button"
                        onClick={() =>
                          onSaveNote({
                            key: activeVerseForNote.key,
                            book: activeVerseForNote.book,
                            bookUk: activeVerseForNote.bookUk,
                            chapter: activeVerseForNote.chapter,
                            verse: activeVerseForNote.verse,
                            content: noteDraft,
                          })
                        }
                        className="px-3.5 py-1.5 text-xs font-medium rounded-md bg-[#1E3A8A] text-white hover:bg-[#172D6B] transition-colors cursor-pointer"
                      >
                        Зберегти примітку
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-[#78716C]">
                    Натисніть іконку примітки біля будь-якого вірша, щоб додати або відредагувати нотатку.
                  </p>
                )}
              </div>

              {/* Saved Notes List */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#78716C]">
                  Усі примітки ({notesList.length})
                </h3>
                {notesList.length === 0 ? (
                  <p className="text-xs text-[#78716C] bg-white border border-[#E7E2D8] rounded-md p-4">
                    У вас поки немає збережених приміток.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {notesList.map((note) => (
                      <div
                        key={note.key}
                        className="bg-white border border-[#E7E2D8] rounded-md p-3 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() =>
                              onJumpToVerse(note.book, note.chapter, note.verse)
                            }
                            className="text-xs font-semibold text-[#1E3A8A] hover:underline tabular-nums cursor-pointer"
                          >
                            {note.bookUk} {note.chapter}:{note.verse}
                          </button>
                          <p className="mt-1 text-xs text-[#292524] whitespace-pre-wrap">
                            {note.content}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteNote(note.key)}
                          aria-label="Видалити примітку"
                          className="p-1 text-[#78716C] hover:text-[#9A3412] shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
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
