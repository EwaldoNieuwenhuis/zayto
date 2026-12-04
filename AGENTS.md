# AGENTS.md — Repository Engineering Rules

This file defines mandatory constraints for AI coding agents working in **Zayto** (`zayto`). Follow every rule below without exception. For deeper architectural diagrams and ADRs, read `docs/architecture.md` and `docs/decisions.md`.

## 1. Language & Style Policy
- **English only** for all code, comments, JSDoc, Python docstrings, developer logs (`console.*`, `logger.*`), error messages, test descriptions, `README.md`, and `docs/`.
- **Dutch only** for learner-facing app UI strings (buttons, headings, prompts, alerts, exam banners, pillar labels) and Dutch translations in `surayt.db`.
- **Strictly zero emojis** anywhere (UI, code, comments, docs, commits, or replies). Use `lucide-react-native` icons or custom SVGs (`LevelBadge`).
- **No middle dots (`·`, U+00B7) or em dashes (`—`, U+2014)** anywhere in code or app UI strings. Use colons (`:`) for hierarchical titles/labels, parentheses `(...)` for secondary metadata/CEFR/translations, arrows (`→`) for actions/progression, natural Dutch phrasing (`,`, `;`, `in`, `met`), or visual layout separation (pills, `lucide-react-native` icons, color contrast, stacked lines, or flex alignment).

## 2. Architecture, ORM & Dependencies
- **100% Drizzle ORM + OOP Repositories:** All application queries must go through Drizzle ORM inside `mobile/src/core/db/repositories/` (`BaseRepository` subclasses). Never call `getRawSqlite()` or write raw SQLite queries in screens, hooks, or engines — `getRawSqlite()` is restricted exclusively to `mobile/src/db/client.ts` and `client.web.ts` bootstrap/DDL.
- **Offline-First SQLite Single Source of Truth:** Store all persistent user state (XP, streaks, SRS cards, review logs, exam results, active exam sessions) in SQLite. Never reintroduce `react-native-mmkv` (fails silently in Expo Go). Keep `useAppStore` (Zustand) strictly for transient UI state and SQLite-hydrated stats.
- **Non-Destructive DB Upgrades:** Always sync bundled `surayt.db` updates via JS `withTransactionSync` UPSERTs (`content_version`), never via SQLite `ATTACH DATABASE`.
- **Feature-Based Structure & File Size Limits:** Keep Expo Router files in `mobile/src/app/` as thin route wrappers (< 50 LOC) delegating to `mobile/src/features/`. Never create 1,000+ LOC files; target < 300–400 LOC per module.
- **No NativeWind / Tailwind CSS:** Use React Native `StyleSheet.create` and `SuryoyePalette` (`mobile/src/theme/colors.ts`) exclusively.
- **No Cloud ASR or ML:** Keep pronunciation practice 100% offline via local hold-to-record A/B shadowing (`expo-audio` + `useShadowRecorder`).
- **Archive Legacy Python Scripts:** Do not permanently delete unused Python scraper/utility scripts without explicit user approval; move them to the gitignored `scraper/archive/` directory.

## 3. Western Syriac (Serto) Typography & Keyboard Invariants
- **Always `NotoSansSyriacWestern-Regular`:** Never use `NotoSansSyriacWestern-Bold` (collapses fine Serto curves and Zow'e vowel marks). Maintain `SERTO_FONT_SCALE = 1.45` and `SERTO_LINE_HEIGHT_SCALE = 1.55`.
- **Prevent Android Clipping & Estrangelo Fallback:**
  - Always wrap displayed Serto text with `padSertoText()` (Unicode Thin Space `\u2009`) and keep `paddingHorizontal` + `includeFontPadding: true` on the `<Text>` element itself.
  - Never interpolate Serto directly inside a Latin `NotoSans` `<Text>` (Android falls back to system Estrangelo). Always use `DualScriptText` or a nested `<Text>` with `fontFamily: "NotoSansSyriacWestern-Regular"`.
  - Strip Syriac parenthetical annotations such as `(ܐܬܹ)` via `cleanSertoDisplay()`.
  - Use `buildSertoTileChunks()` (2–3 letter ZWJ chunks respecting `SYRIAC_RIGHT_JOIN_ONLY`) for words with `>= 5` graphemes.
- **Cross-Platform Keyboard UX:** Never rely on Android `KeyboardAvoidingView` (`behavior={undefined}`). Use `useKeyboardHeight()` (`Animated.View` `paddingBottom`), top-anchored typing layouts, short non-truncating placeholders, explicit focus borders, WCAG AA disabled button contrast, and `Keyboard.dismiss()` on submit (unless `keepKeyboardOpen` is true for consecutive exam typing questions).

## 4. Progression, Exams & Anti-Cheat Invariants
- **Honest Progression:** A word counts as learned only when `repetitions >= 1`; `mastered` requires `intervalDays >= 21`, `correctStreak >= 4`, and `>= 3` passed `SkillPillar` channels (`getPassedPillarsForItem`). A chapter is `passed` only after passing its Chapter Exam.
- **Conjunctive Exam Scoring:** Passing requires `totalPct >= 80%` AND `>= 60%` on every tested pillar (`serto_reading`, `listening`, `production`).
- **Proctoring & Effort-Gated Retry:** Persist active sessions per question in `exam_sessions`; preserve `AppState` blur-shield, 2-strike background termination with live question replacement, 350ms split-screen grace window + `Keyboard.metrics()`, 2 extra distractor tiles in `SertoTileBuilder`, and mandatory 5-question remediation (`needsRemediation`) on failure.

## 5. Mandatory Verification Gate
Before completing any code change, run and verify all checks pass with zero errors:
```bash
cd mobile && npm run typecheck && npm test
cd scraper && .\.venv\Scripts\pytest.exe -v
```
- Scraper tests must always use isolated `tmp_path` or `:memory:` SQLite fixtures and must **never** mutate `mobile/assets/database/surayt.db`.
- Keep documentation high-signal (diagram-heavy + ADRs in `docs/`); update `docs/decisions.md` whenever making a significant architectural decision.
- **Visual Device Verification (UI / Layout / Typography Changes):** When modifying screens, Serto typography, keyboard handling, or responsive layouts, run the multi-device visual verification harness (`cd mobile && npm run verify:devices -- --headless`, or `npm run verify:android` / `npm run verify:ios`) and inspect the resulting PNG screenshots and `report.json` in `.verify/latest/` across Android Phone, Android Tablet, iPhone, and iPad (when the local macOS simulator host is active).
