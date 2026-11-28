# System Architecture

Šlomo Surayt is structured as a **layered, feature-oriented Expo Router application** backed by **Drizzle ORM OOP Repositories** and an **OOP Quiz Session hierarchy**. Route files under `mobile/src/app/` are thin wrappers that delegate to feature screens under `mobile/src/features/`.

## Layered Component Flow

```mermaid
flowchart TD
    Routes["Expo Router Routes (src/app/)"] --> Features["Feature Screens & Hooks (src/features/)"]
    Features --> SharedUI["Shared Quiz & Typography UI (QuizOptionList, DualScriptText, SertoTileBuilder)"]
    Features --> Sessions["OOP Quiz Sessions (BaseQuizSession & Subclasses)"]
    Features --> Engines["Domain Engines (srs, levels, tracker, examEngine, suraytLinguistics)"]
    Features --> Store["Zustand Store (useAppStore - UI & Hydrated Stats)"]
    Engines --> Repos["Drizzle ORM OOP Repositories (src/core/db/repositories/)"]
    Features --> Repos
    Repos --> Drizzle["Drizzle ORM (src/db/schema.ts)"]
    Drizzle --> NativeDB["Native: expo-sqlite (Persistent, Offline-First)"]
    Drizzle --> WebDB["Web / Jest: sql.js (In-Memory WASM)"]
```

## Drizzle ORM OOP Repository Layer

All application database queries run through type-safe Drizzle ORM repositories extending `BaseRepository` (`mobile/src/core/db/repositories/BaseRepository.ts`). `BaseRepository` accepts an optional injected `SuraytDrizzleDb` instance so integration tests run against an offline in-memory `sql.js` database without mocking SQL strings.

```mermaid
classDiagram
    class BaseRepository {
        <<abstract>>
        -injectedDb?: SuraytDrizzleDb
        #db: SuraytDrizzleDb
        +constructor(db?: SuraytDrizzleDb)
    }
    class LessonRepository {
        +getById(lessonId) LessonRow | null
        +getByPhaseRange(minOrder, maxOrder) LessonRow[]
        +getLatestLessonIdForPhase(minOrder, maxOrder) string
        +getAllWithProgress() LessonWithProgress[]
        +getWordsOrderedByWeakness(lessonIds) WordRow[]
        +getDialogueSentencesForLessons(lessonIds, limit) SentenceRow[]
        +getRoundData(lessonId, batchSize) LessonRoundData | null
        +getRefreshWords(lessonId, limit) RefreshWordsResult
    }
    class WordRepository {
        +getByIds(wordIds) WordRow[]
        +getForLesson(lessonId) WordRow[]
        +getDistractorPool(limit) WordRow[]
        +getExtraPoolByCefr(excludeLessonId, cefrLevel, limit) WordRow[]
        +getSpiralReviewWords(maxOrderIndex, limit) WordRow[]
        +getWordOfTheDay(date) WordRow | null
        +searchDictionary(query, categoryFilter, limit) WordRow[]
    }
    class ExamRepository {
        +getResult(examKey) ExamResultRow | null
        +getAllResults() Record~string, ExamResultRow~
        +recordOutcome(params) ExamResultRow
        +clearRemediation(examKey) void
        +getActiveSession(examKey) PersistedExamSession | null
        +saveActiveSession(session) void
        +clearActiveSession(examKey) void
    }
    class AnalyticsRepository {
        +getDueReviewQueue(limit, nowMs) DueReviewCard[]
        +getVocabularyBreakdown(nowMs) VocabularyBreakdown
        +getStruggleWords(limit) StruggleWordItem[]
        +getYearlyActivityHeatmap(daysCount) HeatmapDayCell[]
    }

    BaseRepository <|-- LessonRepository
    BaseRepository <|-- WordRepository
    BaseRepository <|-- ExamRepository
    BaseRepository <|-- AnalyticsRepository
```

`mobile/src/db/queries/*.ts` acts as a thin backwards-compatible facade delegating directly to the repository singletons exported by `src/core/db/repositories/index.ts`.

## OOP Quiz Session Hierarchy

Lesson rounds, completed-chapter refresh sessions, post-exam remediation, and SRS review queues share a single step model (`LessonStep`) built through `BaseQuizSession<TStep>` (`mobile/src/features/quiz/sessions/BaseQuizSession.ts`).

```mermaid
classDiagram
    class BaseQuizSession~TStep~ {
        <<abstract>>
        #steps: TStep[]
        +getSteps() TStep[]
        +totalSteps: number
        +getProgressPercent(currentIndex, isAnswered) number
    }
    class LessonQuizSession {
        +constructor(batchWords, distractorPool, dialogueSentences)
    }
    class RefreshQuizSession {
        +constructor(words, distractorPool)
    }
    class RemediationQuizSession {
        +constructor(missedWords, distractorPool)
    }
    class ReviewQuizSession {
        +constructor(dueCards, distractorPool)
    }

    BaseQuizSession <|-- LessonQuizSession
    BaseQuizSession <|-- RefreshQuizSession
    BaseQuizSession <|-- RemediationQuizSession
    BaseQuizSession <|-- ReviewQuizSession
```

## State, Audio & Keyboard Boundaries

- **Single Source of Truth (`SQLite` -> `Zustand`):** `useAppStore` (`mobile/src/store/useAppStore.ts`) holds only transient UI state (`pendingLevelUp`, `showLevelUpModal`) and hydrated stats (`totalXp`, `todayXp`, `currentStreak`, `longestStreak`) synchronized from `daily_activity` via `syncUserStatsFromDb()` on launch and foreground transitions.
- **Audio (`mobile/src/engine/audio.ts`):** `SuraytAudioService` wraps `expo-audio`, caching remote MP3 files locally in `Paths.cache` on native and supporting `0.75x` slow playback for learning steps (disabled in exams).
- **Cross-Platform Keyboard Lift (`mobile/src/hooks/useKeyboardHeight.ts`):** Uses `keyboardWillShow` (iOS) and `keyboardDidShow` (Android) with Reanimated `SharedValue` `paddingBottom` instead of Android `KeyboardAvoidingView`, ensuring the primary **Controleer** button remains directly above the keyboard on Android 15+ edge-to-edge screens.
