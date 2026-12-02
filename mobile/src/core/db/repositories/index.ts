import { AlphabetRepository } from "./AlphabetRepository";
import { AnalyticsRepository } from "./AnalyticsRepository";
import { DevSeedRepository } from "./DevSeedRepository";
import { ExamRepository } from "./ExamRepository";
import { LessonRepository } from "./LessonRepository";
import { StudyContentRepository } from "./StudyContentRepository";
import { WordRepository } from "./WordRepository";

export { BaseRepository, SuraytDrizzleDb } from "./BaseRepository";
export { DevSeedRepository, DevSeedApplySummary } from "./DevSeedRepository";
export {
  AlphabetRepository,
  AlphabetAudioKind,
  AlphabetExampleItem,
  AlphabetLetterItem,
  AlphabetVowelItem,
  AlphabetVowelSystem,
} from "./AlphabetRepository";
export {
  StudyContentRepository,
  StudyTableCell,
  GrammarBlocksData,
  GrammarSectionItem,
  CultureNoteItem,
  ReadingParagraphItem,
  ExerciseRowItem,
  LessonExerciseItem,
  ReadingTextItem,
  ScriptLessonProgressEntry,
} from "./StudyContentRepository";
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
  ScriptCategoryProgress,
  ScriptMasteryItem,
  ScriptMasteryBreakdown,
} from "./AnalyticsRepository";

export const alphabetRepository = new AlphabetRepository();
export const studyContentRepository = new StudyContentRepository();
export const examRepository = new ExamRepository();
export const wordRepository = new WordRepository();
export const lessonRepository = new LessonRepository();
export const analyticsRepository = new AnalyticsRepository();
export const devSeedRepository = new DevSeedRepository();
