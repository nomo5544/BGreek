import React, { useEffect, useState } from 'react';
import {
  StrongsEntry,
  WordAnalysis,
  lookupStrongByCode,
} from '../data/lexicon';
import { translateEtymologyUk } from '../data/etymologyUk';
import {
  BookmarkItem,
  HighlightColor,
  HighlightItem,
  NoteItem,
} from '../hooks/useStudyStore';

export type StudyPanelTab = 'dictionary' | 'bookmarks' | 'notes';
export type FrequencyScope = 'all' | 'book';

export interface ActiveVerseForNote {
  key: string;
  book: string;
  bookUk: string;
  chapter: number;
  verse: number;
  text: string;
}

export interface StudyPanelSharedProps {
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
  activeVerseForNote: ActiveVerseForNote | null;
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

export function formatOccurrencesUk(count: number | null): string {
  if (count === null) return '...';
  return `${count.toLocaleString('uk-UA')} р`;
}

export function renderEtymologyWithLinks(
  etym: string,
  strongsDict: Record<string, StrongsEntry> | null,
  onSelectStrongCode: (code: string) => void,
): React.ReactNode[] {
  const translated = translateEtymologyUk(etym);
  const parts = translated.split(/(G\d{1,4})/g);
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
}

export function useStudyPanelLocalState(
  activeVerseForNote: ActiveVerseForNote | null,
  notes: Record<string, NoteItem>,
) {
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
      if (
        saved === 'all' ||
        saved === 'amber' ||
        saved === 'sage' ||
        saved === 'lapis' ||
        saved === 'rose'
      ) {
        return saved;
      }
    } catch {}
    return 'all';
  });

  const [noteDraft, setNoteDraft] = useState('');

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

  return {
    dictSearch,
    setDictSearch,
    colorFilter,
    setColorFilter,
    noteDraft,
    setNoteDraft,
  };
}
