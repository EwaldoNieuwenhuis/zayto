# Exams, Anti-Cheat Proctoring & SRS Progression

## 1. Exam Formats & Conjunctive Scoring

| Exam Type | Key Format | Questions | Time Limit | Content Composition |
|---|---|---|---|---|
| **Chapter Exam** | `chapter_<lessonId>` | 12 | 240s (4 min) | Up to 50% weakest chapter words (`lapses DESC, avgResponseMs DESC`), 2 spiral review words from earlier chapters (`orderIndex > 1`), remainder from chapter. `>= 50%` open production (`nl_to_surayt_type` + `serto_tile_build` with 2 extra distractor tiles), 3 `serto_only_to_nl`, 3 `audio_only`. |
| **Phase Exam** | `phase_<phaseId>` | 20 | 420s (7 min) | 18 mixed words across the 4 chapters of the phase (`>= 50%` open production) + 2 real `dialogue_listen` sentences (falls back to `audio_only` if fewer than 4 sentences exist). |

**Conjunctive Scoring (`mobile/src/features/exam/engine/examEvaluator.ts`):**
A learner passes **only** if:
- Total score `>= 80%`, **AND**
- Every tested pillar (`serto_reading`, `listening`, `production`) scores `>= 60%`.

Modalities rotate across attempts (`attemptNumber`) and multiple-choice options are never reused within the same exam.

## 2. Defense-in-Depth Proctoring State Machine

Implemented across `useExamController.ts` and `useExamProctoring.ts` (isolated route `exam/[key]` with `gestureEnabled: false`, `selectable={false}`, max 2 audio plays, no `0.75x`, no Latin hints, no mid-exam answer reveals, and 30s per-question inactivity timeout).

```mermaid
stateDiagram-v2
    [*] --> GateCheck
    GateCheck --> RemediationGate : "needsRemediation == true & no active session"
    GateCheck --> Active : "Start new or resume persisted exam_sessions"

    RemediationGate --> RemediationLesson : "User taps 'Oefen mijn fouten (5 vragen)'"
    RemediationLesson --> Active : "5 questions completed -> clearRemediation()"

    Active --> PrivacyShield : "AppState == inactive"
    PrivacyShield --> Active : "AppState == active"

    Active --> BackgroundStrike : "AppState == background"
    BackgroundStrike --> Active : "Strike 1 -> Replace current question & persist"
    BackgroundStrike --> Failed : "Strike 2 -> Forced abort"

    Active --> SplitScreenBlock : "Width delta > 40px OR height < 75% after 350ms without keyboard"
    SplitScreenBlock --> Active : "Full screen restored (question already replaced)"

    Active --> Evaluated : "All questions answered"
    Active --> Failed : "Total timer == 0 OR user confirms Back/Abort"

    Evaluated --> Passed : "totalPct >= 80% AND all pillars >= 60%"
    Evaluated --> Failed : "Conjunctive threshold not met"

    Passed --> [*] : "Record passed, update SRS, award +40 XP"
    Failed --> [*] : "Set needsRemediation = 1, store missedWordIds, update SRS"
```

### Android Keyboard vs. Split-Screen Disambiguation
To prevent false-positive split-screen blocks when opening the keyboard on `nl_to_surayt_type` questions:
1. Width changes (`> 40px`) block immediately (software keyboards never change screen width).
2. Height drops (`< 75%` of initial height) check both `keyboardVisibleRef` and React Native 0.88's synchronous `Keyboard.metrics()?.height`, plus a **350ms grace window** canceled if `keyboardDidShow` fires.

## 3. Chapter Progression & SRS Multi-Channel Mastery Gate

```mermaid
stateDiagram-v2
    state "Chapter State (LessonRepository)" as CS {
        upcoming --> in_progress : "learnedWords >= 1 (repetitions >= 1)"
        in_progress --> ready_for_exam : "learnedWords >= totalWords"
        ready_for_exam --> passed : "Chapter Exam passed"
    }

    state "SRS Card Lifecycle (srs.ts + tracker.ts)" as SRS {
        new --> learning : "1st review"
        learning --> review : "repetitions >= 2"
        review --> mastered : "intervalDays >= 21 AND correctStreak >= 4 AND passedPillars >= 3"
        review --> learning : "lapse (rating == 1)"
        mastered --> learning : "lapse (rating == 1)"
    }
```

Completed (`passed`) chapters open a compact Action Sheet on the Learning Path offering **Snel opfrissen** (`?mode=refresh`, 8 quiz-only questions), **Hoofdstuktoets opnieuw**, and the **Hoofdstuk-woordenlijst** with direct audio playback.
