# Architecture Decision Records (ADRs)

| ID | Decision | Status |
|---|---|---|
| ADR-001 | Offline-First SQLite (`expo-sqlite` Native + `sql.js` Web) with Drizzle ORM & OOP Repositories | Accepted |
| ADR-002 | JS `withTransactionSync` `content_version` UPSERT instead of `ATTACH DATABASE` | Accepted |
| ADR-003 | React Native `StyleSheet` + `SuryoyePalette` instead of NativeWind | Accepted |
| ADR-004 | Always `NotoSansSyriacWestern-Regular` + `padSertoText` (`\u2009`) + 1.45x/1.55x Scaling | Accepted |
| ADR-005 | 2-3 Letter Contextual Syllable Chunking (`buildSertoTileChunks`) with ZWJ | Accepted |
| ADR-006 | Conjunctive Exam Scoring (`>= 80%` Overall AND `>= 60%` per Pillar) | Accepted |
| ADR-007 | Defense-in-Depth Proctoring with 350ms Split-Screen Grace Window & Effort-Gated Retry | Accepted |
| ADR-008 | Hybrid SM-2/FSRS with Multi-Channel Mastery Gate & Local A/B Shadowing instead of ASR/ML | Accepted |
| ADR-009 | Unified Part 1 (Het Schrift · Pre-A1) Progression & 80% Placement Gate | Accepted |

---

## ADR-001: Offline-First SQLite with Drizzle ORM & OOP Repositories
- **Context:** The app must work offline on mobile devices with 1,329+ words and relational SRS/exam tables while remaining fast to test in CI/local Jest without an emulator.
- **Decision:** Use `expo-sqlite` on native and `sql.js` on web/Jest, accessed exclusively through Drizzle ORM inside OOP repositories (`BaseRepository` subclasses in `mobile/src/core/db/repositories/`). Zero raw SQLite queries exist outside `client.ts`/`client.web.ts` bootstrap DDL.
- **Consequences:** Full compile-time type safety, zero manual row mappers, and fast offline repository integration tests (`Repositories.test.ts`). Trade-off: the web preview (`client.web.ts`) fetches `sql-wasm.wasm` from jsDelivr CDN and runs in-memory (non-persistent across reloads).

## ADR-002: JS `withTransactionSync` UPSERT instead of `ATTACH DATABASE`
- **Context:** Updating bundled `surayt.db` content on existing installs must preserve user SRS cards, streaks, and exam results.
- **Decision:** Read rows from a temporary imported seed DB (`surayt_seed_tmp.db`) and execute UPSERTs inside `db.withTransactionSync()` (`mobile/src/db/client.ts`) whenever `bundledVersion > localVersion`.
- **Consequences:** Eliminates Android/iOS path resolution failures encountered with SQLite `ATTACH DATABASE` while guaranteeing atomic, non-destructive content updates.

## ADR-003: React Native `StyleSheet` + `SuryoyePalette` instead of NativeWind
- **Context:** NativeWind v4 added Metro/Tailwind build overhead and CSS interop quirks while `className=` was unused across all screens.
- **Decision:** Remove NativeWind/Tailwind completely and standardize on React Native `StyleSheet.create` with typed theme tokens (`mobile/src/theme/colors.ts`, `typography.ts`).
- **Consequences:** Faster Metro builds on Expo SDK 58 / RN 0.88, fewer dependencies, and deterministic control over Syriac RTL text metrics.

## ADR-004: Always `NotoSansSyriacWestern-Regular` + `padSertoText` (`\u2009`)
- **Context:** `NotoSansSyriacWestern-Bold` collapses fine Serto loops and Zow'e vowel marks, and Android Skia clips cursive negative sidebearings at `<Text>` bounds.
- **Decision:** Force `NotoSansSyriacWestern-Regular` in `getSertoTextStyle()` (`SERTO_FONT_SCALE = 1.45`, `SERTO_LINE_HEIGHT_SCALE = 1.55`, `paddingHorizontal: 6`) and wrap displayed Serto text with Unicode Thin Spaces (`\u2009`) via `padSertoText()`.
- **Consequences:** Crisp, unclipped Serto glyphs across all Android and iOS viewports, with no accidental system Estrangelo fallback.

## ADR-005: 2-3 Letter Contextual Syllable Chunking (`buildSertoTileChunks`)
- **Context:** Long Serto words (5–9 letters) rendered as single-letter tiles caused tiny dot-like glyphs (e.g. isolated Yodh/Waw) and cramped multi-row grids.
- **Decision:** Keep 1-letter contextual tiles for short words (`<= 4` graphemes) and group longer words (`>= 5` graphemes) into 2-3 letter connected chunks using ZWJ (`\u200D`) respecting `SYRIAC_RIGHT_JOIN_ONLY`.
- **Consequences:** Readable, authentic cursive keycaps (`minWidth: 92, minHeight: 80`) that reinforce real Syriac syllable recognition.

## ADR-006: Conjunctive Exam Scoring (`>= 80%` Overall AND `>= 60%` per Pillar)
- **Context:** Simple total-percentage pass thresholds allow learners to pass a chapter by guessing multiple-choice recognition questions while failing active production or Serto reading.
- **Decision:** Require both `totalPct >= 80%` and `>= 60%` on each of the 3 exam pillars (`serto_reading`, `listening`, `production`) in `evaluateExam()`.
- **Consequences:** Honest chapter mastery (`chapterState = "passed"`) and actionable per-pillar diagnostic end reports.

## ADR-007: Defense-in-Depth Proctoring & Effort-Gated Retry
- **Context:** Learners can attempt to bypass exams via app switching, split-screen lookups, force-closing to reroll questions, or manipulating device clocks to skip cooldowns.
- **Decision:** Persist active sessions per question in `exam_sessions` (force-close proof), apply `AppState` blur-shield + 2-strike background termination with live question replacement, enforce split-screen blocking with a 350ms grace window + `Keyboard.metrics()` check, add 2 extra distractor tiles in `SertoTileBuilder`, and gate retries behind a mandatory 5-question remediation session (`needsRemediation`).
- **Consequences:** Clock-manipulation-proof exam integrity without hostile UX or false positives when opening the software keyboard.

## ADR-008: Hybrid SM-2/FSRS with Multi-Channel Mastery Gate & Local A/B Shadowing
- **Context:** No production-grade ASR model exists for Surayt (Turoyo), and cloud ML would break the offline-first architecture.
- **Decision:** Combine SM-2 easiness with FSRS-inspired difficulty/fluency modifiers (`srs.ts`), require passing `>= 3` distinct `SkillPillar` channels before `mastered` (`tracker.ts`), and implement speaking practice via local hold-to-record A/B audio comparison (`useShadowRecorder.ts` + `expo-audio`).
- **Consequences:** 100% offline-first, zero external API cost, and balanced reading, listening, and production retention.

---

## ADR-006: Full 5-Part Dutch Textbook Pipeline, Acoustic Verification & Schema v2
- **Context:** The original scraper targeted legacy `/Level%20A/` pages and missed Alphabet I & II theory/letters/vowels, all Grammar & Culture sections (including Numbers `1.8.4` and Clock `1.8.5`), Part 2 (`2.1`–`2.8`), Part 3 Qëryono stories (`3.1`–`3.10`), Part 4 Surcofo verb paradigms (`4.1`–`4.12`), and Part 5 Kunoš mele. Furthermore, many scraped MP3 candidates across Latin/Serto columns had dead links or silent recordings, and extended Surayt letters lacked standalone letter-name MP3s.
- **Decision:**
  1. Replaced the legacy scraper (archived to gitignored `scraper/archive/`) with a modular 5-part Dutch crawler (`scraper/scrapers/full_course_scraper.py`) plus cached `ffmpeg` acoustic verification (`volumedetect` + `silencedetect`) picking verified-audible primary (`audio_url`) and fallback (`audio_alt_url`) recordings.
  2. Upgraded SQLite + Drizzle ORM non-destructively to Schema v2 (`PRAGMA user_version = 2`, `content_version = 4`) via idempotent `ensureSchemaV2()` and `withTransactionSync` UPSERTs, adding `alphabet_letters` (with explicit `audio_kind: "letter_name" | "example_word"` and `audio_example_label`), `alphabet_vowels`, `grammar_sections`, `culture_notes`, `reading_texts`, and `lesson_exercises` while preserving all user SRS/exam tables.
  3. Kept all 2,652 core offline MP3s (~114 MB) dynamically staged during Android builds via `scraper/bundle_offline_audio.py` (0 MB committed in Git) with `AlphabetRepository` and `StudyContentRepository` as 100% Drizzle ORM access layers.
- **Consequences:** Complete offline Dutch Surayt curriculum (24 chapters, 31 letters, 20 vowels, 10 Qëryono stories, 1,222 Surcofo verb forms) with zero user-progress loss on upgrade and transparent distinction between letter-name and example-word audio.

## ADR-009: Unified Part 1 (Het Schrift · Pre-A1) Progression & 80% Placement Gate
- **Context:** Previously, the 5-lesson Serto script track sat outside `resolveLearningProgress()` as a small white card above a much larger red `Les 1: Alfabet I` hero card (`0/24` progress strip above 4 segments), creating two competing tracks, visual hierarchy inversion, naming overlap, and accidental bypassing of the script before vocabulary chapters.
- **Decision:**
  1. Promote *Het Schrift* into Part 1 (`Pre-A1`) inside `resolveLearningProgress()` (`kind: "script_lesson"`), gating upcoming regular chapters behind `script_phase_incomplete` for brand-new learners without retroactively locking learners who already started regular chapters.
  2. Replace the 1-tap `Overslaan` skip with an interactive 10-question placement check (`AlphabetPracticeScreen?mode=placement`, `>= 80%` threshold) accessible from both the Start hero card and the Learning Path.
  3. Shift display phase numbers (`getDisplayPhaseNumber(phase.id) => phase.id + 1`) so Part 2 (`Basis`, `A1`) through Part 3 (`Maatschappij`, `B2`) follow Part 1 cleanly while keeping internal `phase_1..phase_6` SQLite exam keys unchanged.
- **Consequences:** Single primary CTA on Start, matching phase-level segment progress (`0/5 lessen` or `passedChapters/totalChapters`), honest empty state on the Review tile, progressive greeting scaffolding (`latin_first` -> `serto_first`), and zero breaking SQLite migrations.

---

## ADR-010: Part 1 Phase Exam (Fasetoets 1), Script SRS Tracking & Single-Active-Card LearnPath
- **Context:** Even after ADR-009, Part 1 (*Het Schrift*) lacked a formal proctored phase exam, framed script lessons as quick `± 2-3 min` tasks with a collapsible onboarding header, allowed a light 10-question placement bypass, omitted individual SRS tracking for the 31 letters and 7 Zow'e vowels, and rendered two competing red active cards on `LearnPathScreen` whenever a learner already had progress in Part 2.
- **Decision:**
  1. Introduced **Fasetoets 1 · Het Schrift** (`examKey: "phase_script"`, `examType: "script_phase"`) in `scriptExamEngine.ts` + `ScriptExamScreen.tsx` using the same proctoring (`useExamProctoring`), `exam_sessions` persistence, conjunctive scoring (`>= 80%` total and `>= 60%` across 4 pillars: `base_letters`, `joining_forms`, `variants`, `vowels`), and mandatory 5-mistake remediation as Part 2+ phase exams.
  2. Upgraded the placement check to a 24-question diagnostic exam (`/alphabet/exam?mode=placement`, 6 questions per pillar, `>= 80%` total and `>= 67%` per pillar) with partial per-block lesson credit.
  3. Extended `SrsItemType` non-destructively with `"letter" | "vowel"`, recording per-character attempts via `recordExerciseAttempt()`, isolating `getVocabularyBreakdown()` to `"word"`, and surfacing `ScriptMasteryCard` on the Progress screen.
  4. Unified `LearnPathScriptPhase` with `S1..S5` badges, round/item metadata (no minute labels), joining forms from Lesson 1, vocalized syllable decoding in Lesson 5, a closing `Fasetoets 1` medal row, `ScriptLessonActionModal`, a permanent post-pass anchor card, and a strict single-active-card invariant across Part 1 and Part 2.
- **Consequences:** Part 1 is now a true mastery-gated foundation with zero destructive SQLite migrations, honest character-level SRS retention, and visual/structural parity with all subsequent phases.

---

## ADR-011: Android-Only Automated Device Verification
- **Context:** The local macOS VM + Xcode iOS Simulator + SSH/Metro tunnel setup for automated iOS device verification proved too slow and fragile to maintain compared to testing directly on a physical iPhone.
- **Decision:** Removed `mobile/scripts/verify/ios-driver.mjs`, `verify:ios`, and the macOS/LAN Metro plumbing from `verify-devices.mjs` and `metro-manager.mjs`. The automated `verify:devices` / `verify:android` harness now targets Android emulators only; iOS layouts are verified manually on a physical iPhone.
- **Consequences:** Simpler, faster local verification without VM/SSH/firewall maintenance, while preserving all EAS iOS build/release configuration and `Platform.OS === "ios"` runtime code.
