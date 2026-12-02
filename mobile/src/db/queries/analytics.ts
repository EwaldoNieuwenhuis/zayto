import {
  analyticsRepository,
  DueReviewCard,
  HeatmapDayCell,
  ScriptMasteryBreakdown,
  ScriptMasteryItem,
  StruggleWordItem,
  VocabularyBreakdown,
  wordRepository,
} from "../../core/db/repositories";
import { WordRow } from "../schema";

export type {
  DueReviewCard,
  VocabularyBreakdown,
  StruggleWordItem,
  HeatmapDayCell,
  ScriptMasteryBreakdown,
  ScriptMasteryItem,
};

export function getScriptMasteryBreakdown(): ScriptMasteryBreakdown {
  return analyticsRepository.getScriptMasteryBreakdown();
}

export function getReviewDistractorPool(limit = 80): WordRow[] {
  return wordRepository.getDistractorPool(limit);
}

export function getDueReviewQueue(limit = 25): DueReviewCard[] {
  return analyticsRepository.getDueReviewQueue(limit);
}

export function getVocabularyBreakdown(): VocabularyBreakdown {
  return analyticsRepository.getVocabularyBreakdown();
}

export function getStruggleWords(limit = 10): StruggleWordItem[] {
  return analyticsRepository.getStruggleWords(limit);
}

export function getYearlyActivityHeatmap(daysCount = 140): HeatmapDayCell[] {
  return analyticsRepository.getYearlyActivityHeatmap(daysCount);
}
