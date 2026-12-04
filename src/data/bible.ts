import rawBibleText from '../../bibleTextGR.json';

export type CorpusSection =
  | 'Gospels'
  | 'History'
  | 'Pauline Epistles'
  | 'General Epistles'
  | 'Prophecy';

export interface VerseEntry {
  key: string;
  book: string;
  bookUk: string;
  chapter: number;
  verse: number;
  text: string;
}

export interface BookInfo {
  index: number;
  name: string;
  nameUk: string;
  shortUk: string;
  slug: string;
  section: CorpusSection;
  sectionUk: string;
  chapters: number[];
  verseCount: number;
}

export interface SearchResult extends VerseEntry {
  bookIndex: number;
}

export const SECTION_LABELS_UK: Record<CorpusSection, string> = {
  Gospels: 'Євангелія',
  History: 'Історія',
  'Pauline Epistles': 'Послання Павла',
  'General Epistles': 'Соборні послання',
  Prophecy: 'Пророцтво',
};

const BOOK_META_UK: Record<string, { nameUk: string; shortUk: string; section: CorpusSection }> = {
  Matthew: { nameUk: 'Від Матвія', shortUk: 'Мт', section: 'Gospels' },
  Mark: { nameUk: 'Від Марка', shortUk: 'Мр', section: 'Gospels' },
  Luke: { nameUk: 'Від Луки', shortUk: 'Лк', section: 'Gospels' },
  John: { nameUk: 'Від Івана', shortUk: 'Ів', section: 'Gospels' },
  Acts: { nameUk: 'Дії апостолів', shortUk: 'Дії', section: 'History' },
  Romans: { nameUk: 'До римлян', shortUk: 'Рим', section: 'Pauline Epistles' },
  '1 Corinthians': { nameUk: '1 До коринтян', shortUk: '1 Кор', section: 'Pauline Epistles' },
  '2 Corinthians': { nameUk: '2 До коринтян', shortUk: '2 Кор', section: 'Pauline Epistles' },
  Galatians: { nameUk: 'До галатів', shortUk: 'Гал', section: 'Pauline Epistles' },
  Ephesians: { nameUk: 'До ефесян', shortUk: 'Еф', section: 'Pauline Epistles' },
  Philippians: { nameUk: 'До филип’ян', shortUk: 'Флп', section: 'Pauline Epistles' },
  Colossians: { nameUk: 'До колосян', shortUk: 'Кол', section: 'Pauline Epistles' },
  '1 Thessalonians': { nameUk: '1 До солунян', shortUk: '1 Сол', section: 'Pauline Epistles' },
  '2 Thessalonians': { nameUk: '2 До солунян', shortUk: '2 Сол', section: 'Pauline Epistles' },
  '1 Timothy': { nameUk: '1 До Тимофія', shortUk: '1 Тим', section: 'Pauline Epistles' },
  '2 Timothy': { nameUk: '2 До Тимофія', shortUk: '2 Тим', section: 'Pauline Epistles' },
  Titus: { nameUk: 'До Тита', shortUk: 'Тит', section: 'Pauline Epistles' },
  Philemon: { nameUk: 'До Филимона', shortUk: 'Флм', section: 'Pauline Epistles' },
  Hebrews: { nameUk: 'До євреїв', shortUk: 'Євр', section: 'Pauline Epistles' },
  James: { nameUk: 'Послання Якова', shortUk: 'Як', section: 'General Epistles' },
  '1 Peter': { nameUk: '1 Послання Петра', shortUk: '1 Пет', section: 'General Epistles' },
  '2 Peter': { nameUk: '2 Послання Петра', shortUk: '2 Пет', section: 'General Epistles' },
  '1 John': { nameUk: '1 Послання Івана', shortUk: '1 Ів', section: 'General Epistles' },
  '2 John': { nameUk: '2 Послання Івана', shortUk: '2 Ів', section: 'General Epistles' },
  '3 John': { nameUk: '3 Послання Івана', shortUk: '3 Ів', section: 'General Epistles' },
  Jude: { nameUk: 'Послання Юди', shortUk: 'Юд', section: 'General Epistles' },
  Revelation: { nameUk: 'Одкровення', shortUk: 'Одкр', section: 'Prophecy' },
};

export const CORPUS_SECTIONS: CorpusSection[] = [
  'Gospels',
  'History',
  'Pauline Epistles',
  'General Epistles',
  'Prophecy',
];

const rawRecord = rawBibleText as Record<string, string>;

const parsedVerses: VerseEntry[] = [];
const booksMap = new Map<string, { chapters: Set<number>; verseCount: number }>();
const chapterMap = new Map<string, VerseEntry[]>();

for (const [key, rawText] of Object.entries(rawRecord)) {
  const match = key.match(/^(.+?)\s+(\d+):(\d+)$/);
  if (!match) continue;

  const book = match[1];
  const chapter = Number(match[2]);
  const verse = Number(match[3]);
  const text = rawText.replace(/\s+/g, ' ').trim();
  const bookUk = BOOK_META_UK[book]?.nameUk ?? book;

  const entry: VerseEntry = { key, book, bookUk, chapter, verse, text };
  parsedVerses.push(entry);

  let bookMeta = booksMap.get(book);
  if (!bookMeta) {
    bookMeta = { chapters: new Set<number>(), verseCount: 0 };
    booksMap.set(book, bookMeta);
  }
  bookMeta.chapters.add(chapter);
  bookMeta.verseCount += 1;

  const chapterKey = `${book}::${chapter}`;
  let chapterList = chapterMap.get(chapterKey);
  if (!chapterList) {
    chapterList = [];
    chapterMap.set(chapterKey, chapterList);
  }
  chapterList.push(entry);
}

export const BOOKS: BookInfo[] = Array.from(booksMap.entries()).map(([name, meta], idx) => {
  const ukMeta = BOOK_META_UK[name] ?? {
    nameUk: name,
    shortUk: name.slice(0, 4),
    section: 'General Epistles' as CorpusSection,
  };
  return {
    index: idx + 1,
    name,
    nameUk: ukMeta.nameUk,
    shortUk: ukMeta.shortUk,
    slug: `${String(idx + 1).padStart(2, '0')}-${name.toLowerCase().replace(/\s+/g, '-')}`,
    section: ukMeta.section,
    sectionUk: SECTION_LABELS_UK[ukMeta.section],
    chapters: Array.from(meta.chapters).sort((a, b) => a - b),
    verseCount: meta.verseCount,
  };
});

export const TOTAL_VERSES = parsedVerses.length;
export const TOTAL_CHAPTERS = BOOKS.reduce((sum, b) => sum + b.chapters.length, 0);

const bookIndexLookup = new Map<string, number>(BOOKS.map((b) => [b.name, b.index]));

export function getBookInfo(bookName: string): BookInfo | undefined {
  return BOOKS.find((b) => b.name === bookName);
}

export function getChapterVerses(bookName: string, chapter: number): VerseEntry[] {
  return chapterMap.get(`${bookName}::${chapter}`) ?? [];
}

export function getAdjacentChapter(
  bookName: string,
  chapter: number,
  direction: -1 | 1,
): { book: string; chapter: number } | null {
  const currentBookIdx = BOOKS.findIndex((b) => b.name === bookName);
  if (currentBookIdx === -1) return null;

  const currentBook = BOOKS[currentBookIdx];
  const currentChapIdx = currentBook.chapters.indexOf(chapter);
  if (currentChapIdx === -1) return null;

  const nextChapIdx = currentChapIdx + direction;
  if (nextChapIdx >= 0 && nextChapIdx < currentBook.chapters.length) {
    return { book: currentBook.name, chapter: currentBook.chapters[nextChapIdx] };
  }

  const nextBookIdx = currentBookIdx + direction;
  if (nextBookIdx >= 0 && nextBookIdx < BOOKS.length) {
    const nextBook = BOOKS[nextBookIdx];
    const targetChapter =
      direction === 1 ? nextBook.chapters[0] : nextBook.chapters[nextBook.chapters.length - 1];
    return { book: nextBook.name, chapter: targetChapter };
  }

  return null;
}

export function normalizeGreek(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ς/g, 'σ')
    .toLowerCase()
    .trim();
}

export function searchVerses(query: string, limit = 100): { results: SearchResult[]; totalMatches: number } {
  const trimmed = query.trim();
  if (!trimmed) return { results: [], totalMatches: 0 };

  const normalizedQuery = normalizeGreek(trimmed);
  const lowerRefQuery = trimmed.toLowerCase();

  const matches: SearchResult[] = [];
  let totalMatches = 0;

  for (const entry of parsedVerses) {
    const keyLower = entry.key.toLowerCase();
    const ukRefLower = `${entry.bookUk} ${entry.chapter}:${entry.verse}`.toLowerCase();
    const textNormalized = normalizeGreek(entry.text);

    if (
      keyLower.includes(lowerRefQuery) ||
      ukRefLower.includes(lowerRefQuery) ||
      textNormalized.includes(normalizedQuery)
    ) {
      totalMatches += 1;
      if (matches.length < limit) {
        matches.push({
          ...entry,
          bookIndex: bookIndexLookup.get(entry.book) ?? 1,
        });
      }
    }
  }

  return { results: matches, totalMatches };
}
