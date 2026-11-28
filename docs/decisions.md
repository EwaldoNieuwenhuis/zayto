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
