import {
  ChapterState,
  LessonRoundData,
  lessonRepository,
  LessonWithProgress,
  wordRepository,
} from "../../core/db/repositories";
import { WordRow } from "../schema";

export type { ChapterState, LessonWithProgress, LessonRoundData };

export async function getAllLessonsWithProgress(): Promise<LessonWithProgress[]> {
  return lessonRepository.getAllWithProgress();
}

export async function getLessonRoundData(
  lessonId: string,
  batchSize = 4
): Promise<LessonRoundData | null> {
  return lessonRepository.getRoundData(lessonId, batchSize);
}

export function getRefreshWordsForLesson(
  lessonId: string,
  limit = 8
): { words: WordRow[]; pool: WordRow[] } {
  return lessonRepository.getRefreshWords(lessonId, limit);
}

export function getWordsForLesson(lessonId: string): WordRow[] {
  return wordRepository.getForLesson(lessonId);
}

export async function searchDictionary(
  query: string,
  categoryFilter?: string | null,
  limit = 60
): Promise<WordRow[]> {
  return wordRepository.searchDictionary(query, categoryFilter, limit);
}
