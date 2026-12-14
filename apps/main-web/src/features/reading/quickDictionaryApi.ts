"use client";
import { apiFetch } from "@/lib/api";
import { ApiClientError } from "@ielts/api-client";
import type { SpeakingVocabLookupResponse } from "@ielts/contracts";

interface DictionaryEntry {
  headword: string; ipa: string | null; partOfSpeech: string | null; summary: string | null;
  phoneticUk?: string | null; phoneticUs?: string | null;
  meanings: Array<{ partOfSpeech: string; items: Array<{ meaning: string; examples: Array<{ text: string; translation: string }> }> }>;
  ieltsDefinitions: Array<{ definitionVi: string; exampleEn: string; exampleVi: string; synonyms: string[] }>;
}

export async function lookupQuickDictionary(query: string): Promise<SpeakingVocabLookupResponse> {
  let phonetic = "", partOfSpeech = "";
  if (!query.includes(" ")) {
    try {
      const entry = await apiFetch<DictionaryEntry>(`/dictionary/lookup?word=${encodeURIComponent(query)}&direction=EN_VI`);
      phonetic = entry.ipa || entry.phoneticUk || entry.phoneticUs || "";
      partOfSpeech = entry.partOfSpeech ?? "";
      const item = entry.meanings?.flatMap(group => group.items ?? [])[0];
      const meaning = item?.meaning || entry.summary || entry.ieltsDefinitions?.[0]?.definitionVi;
      if (meaning) return { query, direction: "EN_VI", mainTranslation: meaning,
        phonetic, partOfSpeech, synonyms: entry.ieltsDefinitions?.flatMap(value => value.synonyms ?? []) ?? [],
        examples: item?.examples?.map(value => ({ english: value.text, vietnamese: value.translation })) ?? [], };
    } catch (failure) {
      if (!(failure instanceof ApiClientError) || failure.status !== 404) throw failure;
    }
  }
  const translated = await apiFetch<{ translatedText: string }>("/dictionary/translate", {
    method: "POST", body: JSON.stringify({ text: query, sourceLang: "en", targetLang: "vi", includeIeltsTip: false }),
  });
  return { query, direction: "EN_VI", mainTranslation: translated.translatedText, phonetic, partOfSpeech, synonyms: [], examples: [] };
}
