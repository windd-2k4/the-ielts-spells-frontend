"use client";

import { apiFetch } from "@/lib/api";

export type DictionaryDirection = "AUTO" | "EN_VI" | "VI_EN";

export interface DictionarySuggestItem {
  headword: string;
  direction: "EN_VI" | "VI_EN";
  ipa: string | null;
  cefrLevel: string | null;
  partOfSpeech: string | null;
  summary: string | null;
}

export interface DictionaryExampleItem {
  text: string;
  translation: string;
}

export interface DictionaryMeaningItem {
  meaning: string;
  examples: DictionaryExampleItem[];
}

export interface DictionaryMeaningGroup {
  partOfSpeech: string;
  items: DictionaryMeaningItem[];
}

export interface DictionaryIeltsDefinition {
  partOfSpeech: string;
  definitionEn: string;
  definitionVi: string;
  exampleEn: string;
  exampleVi: string;
  synonyms: string[];
  antonyms: string[];
}

export interface DictionaryWordFamilyItem {
  word: string;
  pos: string;
  meaningVi: string;
}

export interface DictionaryLookupResponse {
  headword: string;
  direction: "EN_VI" | "VI_EN";
  ipa: string | null;
  phoneticUk: string | null;
  phoneticUs: string | null;
  audioUrl: string | null;
  cefrLevel: string | null;
  partOfSpeech: string | null;
  summary: string | null;
  meanings: DictionaryMeaningGroup[];
  ieltsDefinitions: DictionaryIeltsDefinition[];
  wordFamily: DictionaryWordFamilyItem[];
  etymology: string | null;
  source: string;
  savedInNotebook: boolean;
  fromLocalCache?: boolean;
}

export interface TranslateTextResponse {
  sourceText: string;
  translatedText: string;
  sourceLang: string;
  targetLang: string;
  provider: string;
  ieltsTip: string | null;
  keyVocabulary: Array<{
    term: string;
    meaning: string;
    partOfSpeech: string;
  }>;
}

export interface SavedDictionaryWordResponse {
  id: string;
  topicId: string;
  term: string;
  meaning: string | null;
  masteryStatus: string;
}

const CACHE_KEY = "ielts_dict_web_cache_v1";
const RECENT_KEY = "ielts_dict_web_recent_v1";

function readCacheMap(): Record<string, DictionaryLookupResponse> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(window.localStorage.getItem(CACHE_KEY) || "{}") as Record<string, DictionaryLookupResponse>;
  } catch {
    return {};
  }
}

function writeCacheEntry(entry: DictionaryLookupResponse) {
  if (typeof window === "undefined") return;
  try {
    const map = readCacheMap();
    const key = `${entry.direction}::${entry.headword.toLowerCase()}`;
    map[key] = entry;
    const keys = Object.keys(map);
    if (keys.length > 300) {
      delete map[keys[0]];
    }
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(map));

    const recent = getRecentQueries().filter((w) => w.toLowerCase() !== entry.headword.toLowerCase());
    recent.unshift(entry.headword);
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(recent.slice(0, 16)));
  } catch {
    // ignore storage quota
  }
}

export function getRecentQueries(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(RECENT_KEY) || "[]");
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function getCachedEntry(word: string): DictionaryLookupResponse | null {
  const map = readCacheMap();
  const lower = word.trim().toLowerCase();
  for (const dir of ["EN_VI", "VI_EN"] as const) {
    const found = map[`${dir}::${lower}`];
    if (found) return { ...found, fromLocalCache: true };
  }
  return null;
}

export function suggestWords(query: string, direction: DictionaryDirection = "AUTO", limit = 10) {
  const params = new URLSearchParams({
    q: query.trim(),
    direction,
    limit: String(limit),
  });
  return apiFetch<DictionarySuggestItem[]>(`/dictionary/suggest?${params.toString()}`);
}

export async function lookupWord(word: string, direction: DictionaryDirection = "AUTO"): Promise<DictionaryLookupResponse> {
  const params = new URLSearchParams({ word: word.trim(), direction });
  try {
    const res = await apiFetch<DictionaryLookupResponse>(`/dictionary/lookup?${params.toString()}`);
    writeCacheEntry(res);
    return res;
  } catch (err) {
    const cached = getCachedEntry(word);
    if (cached) return cached;
    throw err;
  }
}

export function translateText(input: {
  text: string;
  sourceLang: string;
  targetLang: string;
  includeIeltsTip: boolean;
}) {
  return apiFetch<TranslateTextResponse>("/dictionary/translate", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function saveDictionaryWord(input: {
  headword: string;
  meaning?: string | null;
  exampleSentence?: string | null;
  partOfSpeech?: string | null;
  ipa?: string | null;
}) {
  return apiFetch<SavedDictionaryWordResponse>("/dictionary/save-to-notebook", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function speakText(text: string, lang = "en-US") {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.rate = 0.95;
    window.speechSynthesis.speak(utterance);
  } catch {
    // ignore speech errors
  }
}
