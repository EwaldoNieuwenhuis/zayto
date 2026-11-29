import { AnalyticsRepository } from "./AnalyticsRepository";
import { ExamRepository } from "./ExamRepository";
import { LessonRepository } from "./LessonRepository";
import { WordRepository } from "./WordRepository";

export { BaseRepository, SuraytDrizzleDb } from "./BaseRepository";
export {
  ExamRepository,
  ExamResultRow,
  PersistedExamSession,
  ActiveExamSessionSummary,
} from "./ExamRepository";
export { WordRepository } from "./WordRepository";
export {
  LessonRepository,
  ChapterState,
  LessonWithProgress,
  LessonRoundData,
} from "./LessonRepository";
export {
  AnalyticsRepository,
  DueReviewCard,
  VocabularyBreakdown,
  StruggleWordItem,
  HeatmapDayCell,
} from "./AnalyticsRepository";

export const examRepository = new ExamRepository();
export const wordRepository = new WordRepository();
export const lessonRepository = new LessonRepository();
export const analyticsRepository = new AnalyticsRepository();
