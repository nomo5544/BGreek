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

export function countWordOccurrences(rawWord: string, bookName?: string): number {
  const target = normalizeGreek(rawWord).replace(/[^\p{L}\p{N}]/gu, '');
  if (!target) return 0;

  let count = 0;
  for (const entry of parsedVerses) {
    if (bookName && entry.book !== bookName) continue;
    const words = entry.text.split(' ');
    for (const w of words) {
      const norm = normalizeGreek(w).replace(/[^\p{L}\p{N}]/gu, '');
      if (norm === target) count += 1;
    }
  }
  return count;
}

const BOOK_ALIASES: Record<string, string[]> = {
  Matthew: ['мт', 'мф', 'мтф', 'мат', 'матв', 'матф', 'матвій', 'матвія', 'матфея', 'від матвія', 'від матфея', 'mt', 'mat', 'matt', 'matthew'],
  Mark: ['мр', 'мк', 'мрк', 'мар', 'марк', 'марка', 'від марка', 'mk', 'mr', 'mrk', 'mark'],
  Luke: ['лк', 'лук', 'лука', 'луки', 'від луки', 'lk', 'lu', 'luk', 'luke'],
  John: ['ів', 'ін', 'іо', 'іоан', 'іоана', 'іван', 'івана', 'від івана', 'йоан', 'йоана', 'jn', 'joh', 'jhn', 'john'],
  Acts: ['дії', 'діян', 'діяння', 'дії ап', 'дії апостолів', 'дн', 'ді', 'дія', 'ac', 'act', 'acts'],
  Romans: ['рим', 'римл', 'римлян', 'до римлян', 'рм', 'rm', 'rom', 'romans'],
  '1 Corinthians': ['1кор', '1 кор', '1к', '1 к', '1корінтян', '1 корінтян', '1 коринтян', '1 коринфян', '1 до коринтян', '1 до коринфян', '1cor', '1 cor', '1 corinthians'],
  '2 Corinthians': ['2кор', '2 кор', '2к', '2 к', '2корінтян', '2 корінтян', '2 коринтян', '2 коринфян', '2 до коринтян', '2 до коринфян', '2cor', '2 cor', '2 corinthians'],
  Galatians: ['гал', 'галат', 'галатів', 'галатян', 'до галатів', 'гл', 'ga', 'gal', 'galatians'],
  Ephesians: ['еф', 'ефес', 'ефесян', 'до ефесян', 'єф', 'ep', 'eph', 'ephesians'],
  Philippians: ['флп', 'філ', 'фил', 'фп', 'филип', 'филипян', 'филип’ян', 'філіп', 'філіп’ян', 'філіппійців', 'до филипян', 'до филип’ян', 'до филип’ян', 'ph', 'php', 'phil', 'philippians'],
  Colossians: ['кол', 'колос', 'колосян', 'до колосян', 'кл', 'co', 'col', 'colossians'],
  '1 Thessalonians': ['1сол', '1 сол', '1сл', '1 сл', '1солунян', '1 солунян', '1 до солунян', '1фес', '1 фес', '1фс', '1 фессалонікійців', '1th', '1 thess', '1 thessalonians'],
  '2 Thessalonians': ['2сол', '2 сол', '2сл', '2 сл', '2солунян', '2 солунян', '2 до солунян', '2фес', '2 фес', '2фс', '2 фессалонікійців', '2th', '2 thess', '2 thessalonians'],
  '1 Timothy': ['1тим', '1 тим', '1тм', '1 тм', '1тимофія', '1 тимофія', '1 тимофея', '1 до тимофія', '1ti', '1 tim', '1 timothy'],
  '2 Timothy': ['2тим', '2 тим', '2тм', '2 тм', '2тимофія', '2 тимофія', '2 тимофея', '2 до тимофія', '2ti', '2 tim', '2 timothy'],
  Titus: ['тит', 'тита', 'до тита', 'тт', 'ti', 'tit', 'titus'],
  Philemon: ['флм', 'філм', 'фм', 'филимон', 'филимона', 'філімона', 'до филимона', 'phm', 'philem', 'philemon'],
  Hebrews: ['євр', 'евр', 'єв', 'євреїв', 'евреїв', 'до євреїв', 'heb', 'hebrews'],
  James: ['як', 'яків', 'якова', 'яков', 'послання якова', 'иак', 'jas', 'jam', 'james'],
  '1 Peter': ['1пет', '1 пет', '1пт', '1 пт', '1петр', '1петра', '1 петра', '1 послання петра', '1pe', '1 pet', '1 peter'],
  '2 Peter': ['2пет', '2 пет', '2пт', '2 пт', '2петр', '2петра', '2 петра', '2 послання петра', '2pe', '2 pet', '2 peter'],
  '1 John': ['1ів', '1 ів', '1ін', '1 ін', '1іо', '1 іо', '1іван', '1івана', '1 івана', '1 послання івана', '1jn', '1 jn', '1 john'],
  '2 John': ['2ів', '2 ів', '2ін', '2 ін', '2іо', '2 іо', '2іван', '2івана', '2 івана', '2 послання івана', '2jn', '2 jn', '2 john'],
  '3 John': ['3ів', '3 ів', '3ін', '3 ін', '3іо', '3 іо', '3іван', '3івана', '3 івана', '3 послання івана', '3jn', '3 jn', '3 john'],
  Jude: ['юд', 'юда', 'юди', 'послання юди', 'иуд', 'jud', 'jude'],
  Revelation: ['об', 'обяв', 'обявлення', 'об’яв', 'об’явлення', 'одкр', 'одкров', 'одкровення', 'откр', 'ап', 'апок', 'апокаліпсис', 'rev', 'revelation'],
};

function cleanAlias(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/['’ʼ`.]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function matchBooksByPrefix(rawBookPart: string): string[] {
  const cleaned = cleanAlias(rawBookPart);
  if (!cleaned) return [];
  const compact = cleaned.replace(/\s+/g, '');

  const exactMatches: string[] = [];
  for (const [bookName, aliases] of Object.entries(BOOK_ALIASES)) {
    for (const alias of aliases) {
      const aClean = cleanAlias(alias);
      if (aClean === cleaned || aClean.replace(/\s+/g, '') === compact) {
        exactMatches.push(bookName);
        break;
      }
    }
  }
  if (exactMatches.length > 0) return exactMatches;

  const prefixMatches: string[] = [];
  if (compact.length >= 2) {
    for (const [bookName, aliases] of Object.entries(BOOK_ALIASES)) {
      const hit = aliases.some((alias) => {
        const aClean = cleanAlias(alias);
        return aClean.startsWith(cleaned) || aClean.replace(/\s+/g, '').startsWith(compact);
      });
      if (hit) prefixMatches.push(bookName);
    }
  }
  return prefixMatches;
}

export function searchVerses(
  query: string,
  limit = 100,
  bookFilter?: string,
): { results: SearchResult[]; totalMatches: number } {
  const trimmed = query.trim();
  if (!trimmed) return { results: [], totalMatches: 0 };

  // Structured reference parsing:
  // Supports "ів 3:16", "ів 3 16", "ів 3.16", "мат. 5.3", "1 кор 13 4", "1. кор 13.4", "об 21", "1ів 4.8"
  const refMatch = trimmed.match(
    /^([1-3]?(?:\.?\s*)?[^\d\s.:,]+(?:\s+[^\d\s.:,]+)*)\.?\s*(\d+)(?:[\s:.,]+(\d+))?$/,
  );

  if (refMatch) {
    const [, bookQuery, chapStr, verseStr] = refMatch;
    const matchedBooks = matchBooksByPrefix(bookQuery);
    if (matchedBooks.length > 0) {
      const targetChapter = Number(chapStr);
      const targetVerse = verseStr ? Number(verseStr) : null;
      const matches: SearchResult[] = [];
      let totalMatches = 0;

      for (const entry of parsedVerses) {
        if (
          matchedBooks.includes(entry.book) &&
          entry.chapter === targetChapter &&
          (targetVerse === null || entry.verse === targetVerse)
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

      if (totalMatches > 0) {
        return { results: matches, totalMatches };
      }
    }
  }

  const normalizedQuery = normalizeGreek(trimmed);
  const lowerRefQuery = trimmed.toLowerCase();

  const matches: SearchResult[] = [];
  let totalMatches = 0;

  for (const entry of parsedVerses) {
    if (bookFilter && entry.book !== bookFilter) continue;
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

export function searchVersesByIndices(
  indices: number[],
  limit = 250,
  bookFilter?: string,
): { results: SearchResult[]; totalMatches: number } {
  const matches: SearchResult[] = [];
  let totalMatches = 0;

  for (const idx of indices) {
    const entry = parsedVerses[idx];
    if (!entry) continue;
    if (bookFilter && entry.book !== bookFilter) continue;
    totalMatches += 1;
    if (matches.length < limit) {
      matches.push({
        ...entry,
        bookIndex: bookIndexLookup.get(entry.book) ?? 1,
      });
    }
  }

  return { results: matches, totalMatches };
}

export function searchExactGreekWord(
  rawWord: string,
  limit = 250,
  bookFilter?: string,
): { results: SearchResult[]; totalMatches: number } {
  const target = normalizeGreek(rawWord).replace(/[^\p{L}\p{N}]/gu, '');
  if (!target) return { results: [], totalMatches: 0 };

  const matches: SearchResult[] = [];
  let totalMatches = 0;

  for (const entry of parsedVerses) {
    if (bookFilter && entry.book !== bookFilter) continue;
    const words = entry.text.split(' ');
    const hasMatch = words.some(
      (w) => normalizeGreek(w).replace(/[^\p{L}\p{N}]/gu, '') === target,
    );
    if (hasMatch) {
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
