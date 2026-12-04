import { sqliteTable, text, integer, real, index, primaryKey } from "drizzle-orm/sqlite-core";

export const appMeta = sqliteTable("app_meta", {
  key: text("key").primaryKey().notNull(),
  value: text("value").notNull(),
});

export const lessons = sqliteTable("lessons", {
  id: text("id").primaryKey().notNull(),
  slug: text("slug").notNull().unique(),
  titleNl: text("title_nl").notNull(),
  titleSuraytLat: text("title_surayt_lat").notNull(),
  titleSuraytSerto: text("title_surayt_serto").notNull(),
  locationTheme: text("location_theme").notNull(),
  cefrLevel: text("cefr_level").notNull().default("A1"),
  orderIndex: integer("order_index").notNull(),
  coursePart: integer("course_part").notNull().default(1),
  sourceSection: text("source_section").notNull().default(""),
  descriptionNl: text("description_nl").notNull(),
});

export const words = sqliteTable(
  "words",
  {
    id: text("id").primaryKey().notNull(),
    lessonId: text("lesson_id").references(() => lessons.id, { onDelete: "set null" }),
    sourceSection: text("source_section"),
    suraytLat: text("surayt_lat").notNull(),
    suraytLatSearch: text("surayt_lat_search").notNull(),
    suraytSerto: text("surayt_serto").notNull(),
    suraytSertoUnvocalized: text("surayt_serto_unvocalized").notNull(),
    rootRadicals: text("root_radicals"),
    partOfSpeech: text("part_of_speech").notNull(),
    gender: text("gender"),
    pluralLat: text("plural_lat"),
    pluralSerto: text("plural_serto"),
    translationNl: text("translation_nl").notNull(),
    translationEn: text("translation_en").notNull(),
    translationDe: text("translation_de").notNull(),
    audioUrl: text("audio_url"),
    audioAltUrl: text("audio_alt_url"),
    audioVerified: integer("audio_verified").notNull().default(0),
    audioLocal: text("audio_local"),
    cefrLevel: text("cefr_level").notNull().default("A1"),
    category: text("category").notNull().default("alledaags"),
  },
  (table) => ({
    latSearchIdx: index("idx_words_lat_search").on(table.suraytLatSearch),
    sertoUnvocIdx: index("idx_words_serto_unvoc").on(table.suraytSertoUnvocalized),
    rootIdx: index("idx_words_root").on(table.rootRadicals),
    categoryIdx: index("idx_words_category").on(table.category),
    lessonIdx: index("idx_words_lesson").on(table.lessonId),
  })
);

export const lessonWords = sqliteTable(
  "lesson_words",
  {
    lessonId: text("lesson_id")
      .notNull()
      .references(() => lessons.id, { onDelete: "cascade" }),
    wordId: text("word_id")
      .notNull()
      .references(() => words.id, { onDelete: "cascade" }),
    sourceSection: text("source_section"),
    contextTranslationNl: text("context_translation_nl"),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.lessonId, table.wordId] }),
    lessonIdx: index("idx_lesson_words_lesson").on(table.lessonId),
    wordIdx: index("idx_lesson_words_word").on(table.wordId),
  })
);

export const verbConjugations = sqliteTable(
  "verb_conjugations",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    wordId: text("word_id")
      .notNull()
      .references(() => words.id, { onDelete: "cascade" }),
    tense: text("tense").notNull(),
    person: text("person").notNull(),
    suraytLat: text("surayt_lat").notNull(),
    suraytSerto: text("surayt_serto").notNull(),
  },
  (table) => ({
    wordIdIdx: index("idx_conj_word_id").on(table.wordId),
  })
);

export const sentences = sqliteTable("sentences", {
  id: text("id").primaryKey().notNull(),
  lessonId: text("lesson_id").references(() => lessons.id, { onDelete: "set null" }),
  sourceSection: text("source_section"),
  suraytLat: text("surayt_lat").notNull(),
  suraytSerto: text("surayt_serto").notNull(),
  suraytSertoUnvocalized: text("surayt_serto_unvocalized").notNull(),
  translationNl: text("translation_nl").notNull(),
  translationEn: text("translation_en").notNull(),
  translationDe: text("translation_de").notNull(),
  cefrLevel: text("cefr_level").notNull().default("A1"),
  category: text("category").notNull(),
  audioUrl: text("audio_url"),
  audioAltUrl: text("audio_alt_url"),
  audioVerified: integer("audio_verified").notNull().default(0),
  audioLocal: text("audio_local"),
  wordTokensJson: text("word_tokens_json").notNull(),
});

export const alphabetLetters = sqliteTable("alphabet_letters", {
  id: text("id").primaryKey().notNull(),
  orderSyriac: integer("order_syriac").notNull(),
  orderLatin: integer("order_latin").notNull(),
  nameLat: text("name_lat").notNull(),
  latinChar: text("latin_char").notNull(),
  latinUpper: text("latin_upper").notNull(),
  phoneticValue: text("phonetic_value").notNull(),
  sertoIsolated: text("serto_isolated").notNull(),
  sertoInitial: text("serto_initial").notNull().default(""),
  sertoMedial: text("serto_medial").notNull().default(""),
  sertoFinal: text("serto_final").notNull().default(""),
  joiningType: text("joining_type").notNull().default("dual"),
  exampleInitialSerto: text("example_initial_serto").notNull().default(""),
  exampleMedialSerto: text("example_medial_serto").notNull().default(""),
  exampleFinalSerto: text("example_final_serto").notNull().default(""),
  isBegadkefat: integer("is_begadkefat").notNull().default(0),
  begadkefatJson: text("begadkefat_json").notNull().default("[]"),
  pronunciationNoteNl: text("pronunciation_note_nl").notNull().default(""),
  examplesJson: text("examples_json").notNull().default("[]"),
  audioUrl: text("audio_url"),
  audioAltUrl: text("audio_alt_url"),
  audioVerified: integer("audio_verified").notNull().default(0),
  audioKind: text("audio_kind").notNull().default("letter_name"),
  audioExampleLabel: text("audio_example_label").notNull().default(""),
});

export const alphabetVowels = sqliteTable("alphabet_vowels", {
  id: text("id").primaryKey().notNull(),
  orderIndex: integer("order_index").notNull(),
  system: text("system").notNull(),
  nameLat: text("name_lat").notNull(),
  latinValue: text("latin_value").notNull(),
  symbolSerto: text("symbol_serto").notNull().default(""),
  position: text("position").notNull().default("above"),
  isShort: integer("is_short").notNull().default(0),
  explanationNl: text("explanation_nl").notNull().default(""),
  examplesJson: text("examples_json").notNull().default("[]"),
  audioUrl: text("audio_url"),
  audioAltUrl: text("audio_alt_url"),
  audioVerified: integer("audio_verified").notNull().default(0),
});

export const grammarSections = sqliteTable("grammar_sections", {
  id: text("id").primaryKey().notNull(),
  lessonId: text("lesson_id").references(() => lessons.id, { onDelete: "set null" }),
  sourceSection: text("source_section").notNull(),
  orderIndex: integer("order_index").notNull(),
  titleNl: text("title_nl").notNull(),
  titleSuraytLat: text("title_surayt_lat").notNull().default(""),
  titleSuraytSerto: text("title_surayt_serto").notNull().default(""),
  summaryNl: text("summary_nl").notNull().default(""),
  blocksJson: text("blocks_json").notNull().default("{}"),
});

export const cultureNotes = sqliteTable("culture_notes", {
  id: text("id").primaryKey().notNull(),
  lessonId: text("lesson_id").references(() => lessons.id, { onDelete: "set null" }),
  sourceSection: text("source_section").notNull(),
  category: text("category").notNull().default("culture"),
  titleNl: text("title_nl").notNull(),
  bodyNl: text("body_nl").notNull().default(""),
  tablesJson: text("tables_json").notNull().default("[]"),
  audioUrlsJson: text("audio_urls_json").notNull().default("[]"),
  imagesJson: text("images_json").notNull().default("[]"),
});

export const readingTexts = sqliteTable("reading_texts", {
  id: text("id").primaryKey().notNull(),
  orderIndex: integer("order_index").notNull(),
  sourceSection: text("source_section").notNull(),
  titleSuraytLat: text("title_surayt_lat").notNull(),
  titleSuraytSerto: text("title_surayt_serto").notNull().default(""),
  titleNl: text("title_nl").notNull(),
  paragraphsJson: text("paragraphs_json").notNull().default("[]"),
  commentaryNl: text("commentary_nl").notNull().default(""),
  exercisesJson: text("exercises_json").notNull().default("[]"),
});

export const lessonExercises = sqliteTable("lesson_exercises", {
  id: text("id").primaryKey().notNull(),
  lessonId: text("lesson_id").references(() => lessons.id, { onDelete: "set null" }),
  sourceSection: text("source_section").notNull(),
  exerciseNumber: integer("exercise_number").notNull(),
  instructionNl: text("instruction_nl").notNull(),
  itemsJson: text("items_json").notNull().default("[]"),
});

export type SrsStatus = "new" | "learning" | "review" | "mastered";
export type SrsItemType = "word" | "sentence" | "conjugation" | "letter" | "vowel";
export type SkillPillar = "serto_reading" | "listening" | "vocabulary" | "grammar_roots";

export const srsCards = sqliteTable(
  "srs_cards",
  {
    itemId: text("item_id").primaryKey().notNull(),
    itemType: text("item_type").$type<SrsItemType>().notNull().default("word"),
    status: text("status").$type<SrsStatus>().notNull().default("new"),
    easinessFactor: real("easiness_factor").notNull().default(2.5),
    stability: real("stability").notNull().default(0.0),
    difficulty: real("difficulty").notNull().default(5.0),
    intervalDays: integer("interval_days").notNull().default(0),
    repetitions: integer("repetitions").notNull().default(0),
    lapses: integer("lapses").notNull().default(0),
    correctStreak: integer("correct_streak").notNull().default(0),
    totalReviews: integer("total_reviews").notNull().default(0),
    totalCorrect: integer("total_correct").notNull().default(0),
    avgResponseMs: integer("avg_response_ms").notNull().default(0),
    lastReviewedAt: integer("last_reviewed_at"),
    nextReviewAt: integer("next_review_at").notNull(),
  },
  (table) => ({
    nextReviewIdx: index("idx_srs_next_review").on(table.nextReviewAt),
    statusIdx: index("idx_srs_status").on(table.status),
  })
);

export const srsReviewLogs = sqliteTable(
  "srs_review_logs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    itemId: text("item_id").notNull(),
    skillPillar: text("skill_pillar").$type<SkillPillar>().notNull(),
    rating: integer("rating").notNull(), // 1 = Again, 2 = Hard, 3 = Good, 4 = Easy
    isCorrect: integer("is_correct").notNull(), // 1 or 0
    responseTimeMs: integer("response_time_ms").notNull(),
    reviewedAt: integer("reviewed_at").notNull(), // Unix timestamp in ms
  },
  (table) => ({
    reviewedAtIdx: index("idx_logs_reviewed_at").on(table.reviewedAt),
    itemIdIdx: index("idx_logs_item_id").on(table.itemId),
  })
);

export const dailyActivity = sqliteTable("daily_activity", {
  dateIso: text("date_iso").primaryKey().notNull(), // YYYY-MM-DD
  studySeconds: integer("study_seconds").notNull().default(0),
  reviewsCompleted: integer("reviews_completed").notNull().default(0),
  lessonsCompleted: integer("lessons_completed").notNull().default(0),
  xpEarned: integer("xp_earned").notNull().default(0),
});

export type ExamType = "chapter" | "phase" | "script_phase";
export type ExamSessionStatus = "in_progress" | "abandoned" | "completed";

export const examResults = sqliteTable("exam_results", {
  examKey: text("exam_key").primaryKey().notNull(),
  examType: text("exam_type").$type<ExamType>().notNull(),
  passed: integer("passed").notNull().default(0),
  bestScore: integer("best_score").notNull().default(0),
  attempts: integer("attempts").notNull().default(0),
  needsRemediation: integer("needs_remediation").notNull().default(0),
  remediationWordIdsJson: text("remediation_word_ids_json").notNull().default("[]"),
  passedAt: integer("passed_at"),
});

export const examSessions = sqliteTable("exam_sessions", {
  examKey: text("exam_key").primaryKey().notNull(),
  examType: text("exam_type").$type<ExamType>().notNull(),
  questionsJson: text("questions_json").notNull(),
  answersJson: text("answers_json").notNull().default("[]"),
  currentIndex: integer("current_index").notNull().default(0),
  leaveWarnings: integer("leave_warnings").notNull().default(0),
  startedAt: integer("started_at").notNull(),
  timeLimitSec: integer("time_limit_sec").notNull(),
  status: text("status").$type<ExamSessionStatus>().notNull().default("in_progress"),
});

export type StudyMilestoneStatus = "in_progress" | "completed";

export const studyMilestones = sqliteTable("study_milestones", {
  key: text("key").primaryKey().notNull(),
  status: text("status").$type<StudyMilestoneStatus>().notNull().default("completed"),
  bestScore: integer("best_score"),
  completedAt: integer("completed_at").notNull(),
});

export type LessonRow = typeof lessons.$inferSelect;
export type WordRow = typeof words.$inferSelect;
export type LessonWordRow = typeof lessonWords.$inferSelect;
export type VerbConjugationRow = typeof verbConjugations.$inferSelect;
export type SentenceRow = typeof sentences.$inferSelect;
export type AlphabetLetterRow = typeof alphabetLetters.$inferSelect;
export type AlphabetVowelRow = typeof alphabetVowels.$inferSelect;
export type GrammarSectionRow = typeof grammarSections.$inferSelect;
export type CultureNoteRow = typeof cultureNotes.$inferSelect;
export type ReadingTextRow = typeof readingTexts.$inferSelect;
export type LessonExerciseRow = typeof lessonExercises.$inferSelect;
export type SrsCardRow = typeof srsCards.$inferSelect;
export type ExamResultDbRow = typeof examResults.$inferSelect;
export type ExamSessionDbRow = typeof examSessions.$inferSelect;
export type StudyMilestoneRow = typeof studyMilestones.$inferSelect;
