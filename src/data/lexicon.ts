export interface StrongsEntry {
  l: string; // Greek lemma
  t: string; // Transliteration
  m: string; // Concise Ukrainian primary meaning
  d: string; // Full Ukrainian definition/senses
  e?: string; // Derivation / etymology
}

export type WordTuple = [string, string, string]; // [strongs, rmac, polytonicForm]
export type BookTokensMap = Record<string, WordTuple[]>; // "chapter:verse" -> tokens

export interface WordAnalysis {
  rawWord: string;
  polytonic: string;
  strongs: string;
  rmac: string;
  parsingUk: string;
  lemma: string;
  translit: string;
  meaningUk: string;
  definitionUk: string;
  etymology: string;
  verseKey: string;
  wordIndex: number;
}

let strongsCache: Record<string, StrongsEntry> | null = null;
let strongsPromise: Promise<Record<string, StrongsEntry>> | null = null;

let rmacCache: Record<string, string> | null = null;
let rmacPromise: Promise<Record<string, string>> | null = null;

const bookTokensCache = new Map<string, BookTokensMap>();
const bookTokensPromises = new Map<string, Promise<BookTokensMap>>();

const BASE_URL = import.meta.env.BASE_URL.endsWith('/')
  ? import.meta.env.BASE_URL
  : `${import.meta.env.BASE_URL}/`;

export async function loadStrongsDictionary(): Promise<Record<string, StrongsEntry>> {
  if (strongsCache) return strongsCache;
  if (!strongsPromise) {
    strongsPromise = fetch(`${BASE_URL}data/strongs-uk.json`)
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load Strongs dictionary');
        return res.json();
      })
      .then((data: Record<string, StrongsEntry>) => {
        strongsCache = data;
        return data;
      })
      .catch((err) => {
        strongsPromise = null;
        throw err;
      });
  }
  return strongsPromise;
}

export async function loadRmacDictionary(): Promise<Record<string, string>> {
  if (rmacCache) return rmacCache;
  if (!rmacPromise) {
    rmacPromise = fetch(`${BASE_URL}data/rmac-uk.json`)
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load RMAC parsing dictionary');
        return res.json();
      })
      .then((data: Record<string, string>) => {
        rmacCache = data;
        return data;
      })
      .catch((err) => {
        rmacPromise = null;
        throw err;
      });
  }
  return rmacPromise;
}

let wordFreqCache: Record<string, number> | null = null;
let wordFreqPromise: Promise<Record<string, number>> | null = null;

export async function loadWordFrequencies(): Promise<Record<string, number>> {
  if (wordFreqCache) return wordFreqCache;
  if (!wordFreqPromise) {
    wordFreqPromise = fetch(`${BASE_URL}data/word-freq.json`)
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load word frequencies');
        return res.json();
      })
      .then((data: Record<string, number>) => {
        wordFreqCache = data;
        return data;
      })
      .catch((err) => {
        wordFreqPromise = null;
        throw err;
      });
  }
  return wordFreqPromise;
}

let strongsVersesCache: Record<string, number[]> | null = null;
let strongsVersesPromise: Promise<Record<string, number[]>> | null = null;

export async function loadStrongsVerses(): Promise<Record<string, number[]>> {
  if (strongsVersesCache) return strongsVersesCache;
  if (!strongsVersesPromise) {
    strongsVersesPromise = fetch(`${BASE_URL}data/strongs-verses.json`)
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load Strongs verse index');
        return res.json();
      })
      .then((data: Record<string, number[]>) => {
        strongsVersesCache = data;
        return data;
      })
      .catch((err) => {
        strongsVersesPromise = null;
        throw err;
      });
  }
  return strongsVersesPromise;
}

export function countStrongInBookTokens(strongs: string, bookTokens: BookTokensMap): number {
  if (!strongs || strongs === '—') return 0;
  let count = 0;
  for (const tokens of Object.values(bookTokens)) {
    for (const tuple of tokens) {
      if (tuple[0] === strongs) count += 1;
    }
  }
  return count;
}

export async function loadBookTokens(slug: string): Promise<BookTokensMap> {
  const cached = bookTokensCache.get(slug);
  if (cached) return cached;

  const existing = bookTokensPromises.get(slug);
  if (existing) return existing;

  const promise = fetch(`${BASE_URL}data/books/${slug}.json`)
    .then((res) => {
      if (!res.ok) throw new Error(`Failed to load book tokens for ${slug}`);
      return res.json();
    })
    .then((data: BookTokensMap) => {
      bookTokensCache.set(slug, data);
      bookTokensPromises.delete(slug);
      return data;
    })
    .catch((err) => {
      bookTokensPromises.delete(slug);
      throw err;
    });

  bookTokensPromises.set(slug, promise);
  return promise;
}

const OFFLINE_DATA_CACHE_NAME = 'bgreek-data-cache';
let offlineWarmupStarted = false;

export async function warmOfflineDataCache(bookSlugs: string[]): Promise<void> {
  if (offlineWarmupStarted) return;
  if (typeof window === 'undefined' || !('caches' in window)) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;

  offlineWarmupStarted = true;
  try {
    const cache = await caches.open(OFFLINE_DATA_CACHE_NAME);
    const urls = [
      `${BASE_URL}data/strongs-uk.json`,
      `${BASE_URL}data/rmac-uk.json`,
      `${BASE_URL}data/word-freq.json`,
      `${BASE_URL}data/strongs-verses.json`,
      ...bookSlugs.map((slug) => `${BASE_URL}data/books/${slug}.json`),
    ];

    for (const url of urls) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        offlineWarmupStarted = false;
        return;
      }
      const existing = (await caches.match(url)) ?? (await cache.match(url));
      if (existing) continue;
      try {
        const res = await fetch(url);
        if (res.ok) {
          await cache.put(url, res);
        }
      } catch {
        // Ignore single fetch failure; can retry on next load/online event
      }
    }
  } catch {
    offlineWarmupStarted = false;
  }
}

export function buildWordAnalysis(
  rawWord: string,
  tuple: WordTuple | undefined,
  strongsDict: Record<string, StrongsEntry> | null,
  rmacDict: Record<string, string> | null,
  verseKey: string,
  wordIndex: number,
): WordAnalysis {
  const [strongs, rmac, polytonic] = tuple ?? ['', '', rawWord];
  const strongsEntry = strongs && strongsDict ? strongsDict[strongs] : undefined;
  const parsingUk = rmac && rmacDict ? rmacDict[rmac] ?? rmac : '';

  return {
    rawWord,
    polytonic: polytonic || rawWord,
    strongs: strongs || '—',
    rmac: rmac || '—',
    parsingUk: parsingUk || 'Невизначена морфологічна форма',
    lemma: strongsEntry?.l || polytonic || rawWord,
    translit: strongsEntry?.t || '',
    meaningUk: strongsEntry?.m || 'Значення відсутнє у словнику',
    definitionUk: strongsEntry?.d || 'Детальний опис для цього слова не знайдено.',
    etymology: strongsEntry?.e || '',
    verseKey,
    wordIndex,
  };
}

export function lookupStrongByCode(
  code: string,
  strongsDict: Record<string, StrongsEntry> | null,
): { code: string; entry: StrongsEntry } | null {
  if (!strongsDict) return null;
  const clean = code.trim().toUpperCase();
  const normalized = clean.startsWith('G') ? clean : `G${clean.replace(/^0+/, '')}`;
  const entry = strongsDict[normalized];
  if (!entry) return null;
  return { code: normalized, entry };
}

export function searchStrongsEntries(
  query: string,
  strongsDict: Record<string, StrongsEntry> | null,
  limit = 30,
): Array<{ code: string; entry: StrongsEntry }> {
  if (!strongsDict) return [];
  const q = query.trim().toLowerCase();
  if (!q) return [];

  const exact = lookupStrongByCode(q, strongsDict);
  if (exact) return [exact];

  const results: Array<{ code: string; entry: StrongsEntry }> = [];
  for (const [code, entry] of Object.entries(strongsDict)) {
    if (
      code.toLowerCase() === q ||
      entry.l.toLowerCase().includes(q) ||
      entry.t.toLowerCase().includes(q) ||
      entry.m.toLowerCase().includes(q) ||
      entry.d.toLowerCase().includes(q)
    ) {
      results.push({ code, entry });
      if (results.length >= limit) break;
    }
  }
  return results;
}
