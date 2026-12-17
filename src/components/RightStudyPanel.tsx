import React, { useEffect, useMemo, useRef } from 'react';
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
import { searchStrongsEntries } from '../data/lexicon';
import {
  HIGHLIGHT_SWATCHES,
  HighlightColor,
  StudyPanelPosition,
} from '../hooks/useStudyStore';
import {
  StudyPanelSharedProps,
  StudyPanelTab,
  formatOccurrencesUk,
  renderEtymologyWithLinks,
} from './studyPanelUtils';

interface RightStudyPanelProps extends StudyPanelSharedProps {
  activeTab: StudyPanelTab;
  onTabChange: (tab: StudyPanelTab) => void;
  panelPosition: StudyPanelPosition;
  dictSearch: string;
  onDictSearchChange: (value: string) => void;
  colorFilter: HighlightColor | 'all';
  onColorFilterChange: (value: HighlightColor | 'all') => void;
  noteDraft: string;
  onNoteDraftChange: (value: string) => void;
  noteFocusTrigger: number;
}

export const RightStudyPanel: React.FC<RightStudyPanelProps> = ({
  activeTab,
  onTabChange,
  panelPosition,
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
  dictSearch,
  onDictSearchChange,
  colorFilter,
  onColorFilterChange,
  noteDraft,
  onNoteDraftChange,
  noteFocusTrigger,
}) => {
  const dictBodyRef = useRef<HTMLDivElement>(null);
  const noteTextareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (
      noteFocusTrigger > 0 &&
      panelPosition === 'right' &&
      activeTab === 'notes' &&
      window.innerWidth >= 768
    ) {
      window.requestAnimationFrame(() => {
        noteTextareaRef.current?.focus();
      });
    }
  }, [noteFocusTrigger, panelPosition, activeTab]);

  useEffect(() => {
    if (selectedWord && dictBodyRef.current) {
      dictBodyRef.current.scrollTop = 0;
    }
  }, [selectedWord?.strongs, selectedWord?.polytonic]);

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

  if (panelPosition === 'bottom') {
    return null;
  }

  const totalSavedCount = bookmarks.length + Object.keys(highlights).length;
  const totalNotesCount = Object.keys(notes).length;

  const isDictActive = activeTab === 'dictionary';
  const isBookmarksActive = activeTab === 'bookmarks';
  const isNotesActive = activeTab === 'notes';

  return (
    <aside
      aria-label="Панель словника, закладок та приміток"
      className="hidden md:flex md:flex-col md:sticky md:top-16 md:h-[calc(100dvh-4rem)] md:w-[320px] lg:w-[390px] xl:w-[430px] shrink-0 border-l border-[#E7E2D8] bg-[#F7F4EE] z-10 overflow-hidden"
    >
      {/* Block 1: Dictionary */}
      <section
        aria-label="Словник"
        className={`${
          isDictActive ? 'flex-1 min-h-0' : 'shrink-0'
        } flex flex-col border-b border-[#D6CEBE] overflow-hidden`}
      >
        <button
          type="button"
          onClick={() => onTabChange('dictionary')}
          aria-expanded={isDictActive}
          className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition-colors shrink-0 cursor-pointer ${
            isDictActive
              ? 'bg-white border-b border-[#E7E2D8] text-[#1C1917]'
              : 'bg-[#F7F4EE] text-[#57534E] hover:bg-[#F1EDE4] hover:text-[#1C1917]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen
              className={`w-4 h-4 shrink-0 ${
                isDictActive ? 'text-[#357657]' : 'text-[#78716C]'
              }`}
            />
            <span className="text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
              Словник
            </span>
            {selectedWord && !isDictActive && (
              <span className="font-greek text-xs text-[#78716C] truncate">
                · {selectedWord.polytonic}
              </span>
            )}
          </div>
          {isDictActive ? (
            <ChevronUp className="w-4 h-4 text-[#357657] shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#78716C] shrink-0" />
          )}
        </button>

        {isDictActive && (
          <>
            <div className="px-3.5 pt-2.5 pb-2 border-b border-[#EFECE4] bg-[#F7F4EE] shrink-0">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#78716C] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={dictSearch}
                  onChange={(e) => onDictSearchChange(e.target.value)}
                  placeholder="Пошук у словнику (G26, αγαπη, любов)..."
                  aria-label="Пошук у словнику"
                  className="w-full h-8 pl-8 pr-7 py-1 text-xs bg-white border border-[#E7E2D8] rounded-md text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus:border-[#357657]"
                />
                {dictSearch && (
                  <button
                    type="button"
                    onClick={() => onDictSearchChange('')}
                    aria-label="Очистити пошук словника"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[#78716C] hover:text-[#1C1917] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div
              ref={dictBodyRef}
              className="flex-1 min-h-0 overflow-y-auto px-3.5 py-2.5 space-y-2"
            >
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
                          onDictSearchChange('');
                        }}
                        className="w-full text-left px-3 py-2 hover:bg-[#F7F4EE] transition-colors cursor-pointer"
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
                <div className="bg-white border border-[#E7E2D8] rounded-md px-3 py-2.5 space-y-2.5">
                  <div className="pb-2 border-b border-[#EFECE4] space-y-1.5">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
                      <span className="font-greek text-xl font-semibold text-[#1C1917]">
                        {selectedWord.polytonic}
                      </span>
                      {selectedWord.lemma && (
                        <span className="text-xs text-[#57534E]">
                          Лема:{' '}
                          <strong className="font-greek text-sm text-[#1C1917]">
                            {selectedWord.lemma}
                          </strong>
                        </span>
                      )}
                      {selectedWord.strongs && selectedWord.strongs !== '—' && (
                        <span className="text-xs font-semibold text-[#357657] tabular-nums">
                          {selectedWord.strongs}
                        </span>
                      )}
                      {selectedWord.translit && (
                        <span className="text-xs italic text-[#78716C]">
                          [{selectedWord.translit}]
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-[#57534E] tabular-nums whitespace-nowrap">
                        Частота:{' '}
                        <strong className="font-semibold text-[#1C1917]">
                          {formatOccurrencesUk(
                            frequencyScope === 'all' ? wordFreqTotal : wordFreqInBook,
                          )}
                        </strong>
                      </span>

                      <div
                        role="group"
                        aria-label="Діапазон і пошук у тексті"
                        className="flex flex-wrap items-center gap-1"
                      >
                        <button
                          type="button"
                          onClick={() => onFrequencyScopeChange('book')}
                          className={`px-2 py-0.5 text-[11px] font-medium rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
                          className={`px-2 py-0.5 text-[11px] font-medium rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
                            className="px-2 py-0.5 text-[11px] font-medium rounded border border-[#E7E2D8] bg-[#FBF9F5] text-[#292524] hover:border-[#357657] hover:text-[#357657] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Знайти в тексті
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#57534E]">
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

                  <div className="space-y-2.5">
                    <div>
                      <p className="text-[11px] uppercase tracking-wider text-[#78716C] font-semibold">
                        Словникова стаття
                      </p>
                      <p className="mt-0.5 text-sm sm:text-base text-[#292524] leading-snug">
                        {selectedWord.definitionUk}
                      </p>
                    </div>

                    {selectedWord.etymology && (
                      <div className="pt-2 border-t border-[#EFECE4]">
                        <p className="text-[11px] uppercase tracking-wider text-[#78716C] font-semibold">
                          Етимологія
                        </p>
                        <p className="mt-0.5 text-xs sm:text-sm text-[#57534E] leading-snug">
                          {renderEtymologyWithLinks(
                            selectedWord.etymology,
                            strongsDict,
                            onSelectStrongCode,
                          )}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="bg-white border border-[#E7E2D8] rounded-md p-4 text-center">
                  <p className="text-sm font-medium text-[#292524]">
                    Натисніть на грецьке слово в тексті
                  </p>
                  <p className="text-xs text-[#78716C] mt-1">
                    Тут з&apos;явиться словник українською мовою, частота вживання та граматичний парсінг.
                  </p>
                </div>
              )}
            </div>
          </>
        )}
      </section>

      {/* Block 2: Bookmarks & Highlights */}
      <section
        aria-label="Закладки"
        className={`${
          isBookmarksActive ? 'flex-1 min-h-0' : 'shrink-0'
        } flex flex-col border-b border-[#D6CEBE] overflow-hidden`}
      >
        <button
          type="button"
          onClick={() => onTabChange('bookmarks')}
          aria-expanded={isBookmarksActive}
          className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition-colors shrink-0 cursor-pointer ${
            isBookmarksActive
              ? 'bg-white border-b border-[#E7E2D8] text-[#1C1917]'
              : 'bg-[#F7F4EE] text-[#57534E] hover:bg-[#F1EDE4] hover:text-[#1C1917]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <BookMarked
              className={`w-4 h-4 shrink-0 ${
                isBookmarksActive ? 'text-[#357657]' : 'text-[#78716C]'
              }`}
            />
            <span className="text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
              Закладки
            </span>
            {totalSavedCount > 0 && (
              <span className="text-[11px] text-[#78716C] tabular-nums">
                · {totalSavedCount}
              </span>
            )}
          </div>
          {isBookmarksActive ? (
            <ChevronUp className="w-4 h-4 text-[#357657] shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#78716C] shrink-0" />
          )}
        </button>

        {isBookmarksActive && (
          <>
            <div className="px-3.5 py-2 border-b border-[#EFECE4] flex items-center gap-1.5 flex-wrap shrink-0 bg-[#F7F4EE]">
              <button
                type="button"
                onClick={() => onColorFilterChange('all')}
                className={`px-2 py-0.5 text-xs rounded border transition-colors whitespace-nowrap cursor-pointer ${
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
                  onClick={() => onColorFilterChange(colorKey)}
                  title={HIGHLIGHT_SWATCHES[colorKey].label}
                  aria-label={HIGHLIGHT_SWATCHES[colorKey].label}
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-xs rounded border transition-colors whitespace-nowrap cursor-pointer ${
                    colorFilter === colorKey
                      ? 'bg-white border-[#357657] text-[#1C1917] font-medium'
                      : 'bg-transparent border-[#E7E2D8] text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${HIGHLIGHT_SWATCHES[colorKey].badgeClass}`}
                  />
                  <span className="hidden xl:inline">{HIGHLIGHT_SWATCHES[colorKey].label}</span>
                </button>
              ))}
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-2.5 space-y-3">
              {filteredBookmarks.length === 0 && highlightList.length === 0 ? (
                <div className="bg-white border border-[#E7E2D8] rounded-md p-4 text-center">
                  <p className="text-xs font-medium text-[#292524]">
                    Ще немає збережених закладок чи виділень
                  </p>
                  <p className="text-[11px] text-[#78716C] mt-1">
                    Виділіть фрагмент тексту або натисніть кнопку закладки біля вірша.
                  </p>
                </div>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">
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
                            className="bg-white border border-[#E7E2D8] rounded-md px-2.5 py-1.5 flex items-center justify-between gap-2"
                          >
                            <div className="flex items-baseline gap-2 min-w-0 flex-1">
                              {bm.color && (
                                <span
                                  className={`w-2 h-2 rounded-full shrink-0 self-center ${HIGHLIGHT_SWATCHES[bm.color].badgeClass}`}
                                />
                              )}
                              <button
                                type="button"
                                onClick={() => onJumpToVerse(bm.book, bm.chapter, bm.verse)}
                                className="text-xs font-semibold text-[#357657] hover:underline tabular-nums whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                {bm.bookUk} {bm.chapter}:{bm.verse}
                              </button>
                              <p
                                onClick={() => onJumpToVerse(bm.book, bm.chapter, bm.verse)}
                                title={bm.selectedText || bm.text}
                                className="font-greek text-sm text-[#1C1917] leading-snug truncate min-w-0 cursor-pointer"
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
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">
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
                            className={`border border-[#E7E2D8] rounded-md px-2.5 py-1.5 flex items-center justify-between gap-2 ${HIGHLIGHT_SWATCHES[hl.color].bgClass}`}
                          >
                            <div className="flex items-baseline gap-2 min-w-0 flex-1">
                              <button
                                type="button"
                                onClick={() => onJumpToVerse(hl.book, hl.chapter, hl.verse)}
                                className="text-xs font-semibold text-[#357657] hover:underline tabular-nums whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                {hl.bookUk} {hl.chapter}:{hl.verse}
                              </button>
                              <p
                                onClick={() => onJumpToVerse(hl.book, hl.chapter, hl.verse)}
                                title={hl.selectedText || hl.text}
                                className="font-greek text-sm text-[#1C1917] leading-snug truncate min-w-0 cursor-pointer"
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
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </>
        )}
      </section>

      {/* Block 3: Notes */}
      <section
        aria-label="Примітки"
        className={`${
          isNotesActive ? 'flex-1 min-h-0' : 'shrink-0'
        } flex flex-col overflow-hidden`}
      >
        <button
          type="button"
          onClick={() => onTabChange('notes')}
          aria-expanded={isNotesActive}
          className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition-colors shrink-0 cursor-pointer ${
            isNotesActive
              ? 'bg-white border-b border-[#E7E2D8] text-[#1C1917]'
              : 'bg-[#F7F4EE] text-[#57534E] hover:bg-[#F1EDE4] hover:text-[#1C1917]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <StickyNote
              className={`w-4 h-4 shrink-0 ${
                isNotesActive ? 'text-[#357657]' : 'text-[#78716C]'
              }`}
            />
            <span className="text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
              Примітки
            </span>
            {totalNotesCount > 0 && (
              <span className="text-[11px] text-[#78716C] tabular-nums">
                · {totalNotesCount}
              </span>
            )}
          </div>
          {isNotesActive ? (
            <ChevronUp className="w-4 h-4 text-[#357657] shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#78716C] shrink-0" />
          )}
        </button>

        {isNotesActive && (
          <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-2.5 space-y-3">
            {/* Active Verse Note Editor */}
            <div className="bg-white border border-[#E7E2D8] rounded-md p-3">
              {activeVerseForNote ? (
                <>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-semibold text-[#357657] tabular-nums truncate">
                      {activeVerseForNote.bookUk} {activeVerseForNote.chapter}:
                      {activeVerseForNote.verse}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      {notes[activeVerseForNote.key] && (
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteNote(activeVerseForNote.key);
                            onNoteDraftChange('');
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
                        className="px-3 py-1 text-xs font-medium rounded bg-[#357657] text-white hover:bg-[#2A5F46] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Зберегти
                      </button>
                    </div>
                  </div>
                  <textarea
                    ref={noteTextareaRef}
                    value={noteDraft}
                    onChange={(e) => {
                      const val = e.target.value;
                      onNoteDraftChange(val);
                      try {
                        localStorage.setItem(
                          'bgreek_note_draft_v1',
                          JSON.stringify({ key: activeVerseForNote.key, content: val }),
                        );
                      } catch {}
                    }}
                    rows={4}
                    placeholder="Напишіть коментар, думку або богословську примітку..."
                    className="w-full p-2.5 text-sm bg-[#FBF9F5] border border-[#E7E2D8] rounded-md text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus:border-[#357657]"
                  />
                </>
              ) : (
                <p className="text-xs text-[#78716C]">
                  Натисніть іконку примітки біля будь-якого вірша, щоб додати або відредагувати нотатку.
                </p>
              )}
            </div>

            {/* Saved Notes List */}
            <div className="space-y-1.5">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">
                Усі примітки ({notesList.length})
              </h3>
              {notesList.length === 0 ? (
                <p className="text-xs text-[#78716C] bg-white border border-[#E7E2D8] rounded-md p-3">
                  У вас поки немає збережених приміток.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {notesList.map((note) => (
                    <div
                      key={note.key}
                      className="bg-white border border-[#E7E2D8] rounded-md px-2.5 py-1.5 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-baseline gap-2 min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() =>
                            onJumpToVerse(note.book, note.chapter, note.verse)
                          }
                          className="text-xs font-semibold text-[#357657] hover:underline tabular-nums whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {note.bookUk} {note.chapter}:{note.verse}
                        </button>
                        <p
                          onClick={() =>
                            onJumpToVerse(note.book, note.chapter, note.verse)
                          }
                          title={note.content}
                          className="text-xs sm:text-sm text-[#292524] leading-snug truncate min-w-0 cursor-pointer"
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
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </section>
    </aside>
  );
};
