export type VocabularyMasteryStatus = "NOT_LEARNED" | "FAMILIAR" | "MASTERED";

export interface VocabularyTopic {
  id: string;
  name: string;
  cardCount: number;
  masteredCount: number;
}

export interface VocabularyCard {
  id: string;
  topicId: string;
  term: string;
  meaning: string | null;
  exampleSentence: string | null;
  partOfSpeech: string | null;
  note: string | null;
  sourceLabel: string | null;
  masteryStatus: VocabularyMasteryStatus;
  createdAt: string;
  lastReviewedAt: string | null;
}

export interface VocabularyNotebook {
  summary: { total: number; notLearned: number; familiar: number; mastered: number };
  topics: VocabularyTopic[];
  cards: VocabularyCard[];
}

export interface SaveVocabularyCardInput {
  topicId?: string | null;
  term: string;
  meaning?: string | null;
  exampleSentence?: string | null;
  partOfSpeech?: string | null;
  note?: string | null;
  sourceLabel?: string | null;
}

export type VocabularyReviewRating = "AGAIN" | "HARD" | "GOOD" | "EASY";
export type VocabularyMemoryState = "NEW" | "LEARNING" | "REVIEW" | "RELEARNING";

export interface VocabularyStudyCard {
  card: VocabularyCard;
  state: VocabularyMemoryState;
  reviewCount: number;
  stability: number | null;
  difficulty: number | null;
  retrievability: number | null;
  dueAt: string | null;
  options: Array<{ rating: VocabularyReviewRating; dueAt: string }>;
}

export interface VocabularyStudyResponse {
  desiredRetention: number;
  dailyNewLimit: number;
  newRemainingToday: number;
  dueCount: number;
  newCount: number;
  missingMeaningCount: number;
  nextDueAt: string | null;
  serverNow: string;
  cards: VocabularyStudyCard[];
}

export interface ReviewVocabularyCardInput {
  reviewId: string;
  rating: VocabularyReviewRating;
  expectedReviewCount: number;
}
