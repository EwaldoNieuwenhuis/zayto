# Contributing to Šlomo Surayt

Thank you for contributing to **Šlomo Surayt**. This guide covers practical setup, architectural conventions, testing, and documentation standards. For the concise checklist of hard engineering invariants (also enforced by AI coding agents), see [AGENTS.md](AGENTS.md).

## 1. Local Setup

### Mobile App (`mobile/`)
Requires **Node 20+** (tested on Node 24) and Expo Go (SDK 58) on your phone or an emulator.
```bash
cd mobile
npm install
npm start            # Starts Expo Metro bundler (use --clear after config changes)
```

### Scraper & Data Pipeline (`scraper/`)
Requires **Python 3.11+** (`3.11.15` in `.venv`) and `ffmpeg` on `PATH` for audio silence audits.
```bash
cd scraper
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

## 2. Code Organization & OOP Conventions

- **Thin Expo Router Routes:** Keep files in `mobile/src/app/` minimal (< 50 lines). Place feature screens, hooks, and sub-components under `mobile/src/features/<feature>/`.
- **Keep Modules Focused:** Avoid monolithic files (> 400 lines; strictly no 1,000+ line files). Split state/controllers into custom hooks (`use*Controller.ts`) and UI into focused components.
- **Drizzle ORM + OOP Repositories:** Add new queries to the appropriate repository class in `mobile/src/core/db/repositories/` extending `BaseRepository`. Do not write raw SQLite queries in UI components or engines.
- **OOP Sessions:** Extend `BaseQuizSession<TStep>` (`mobile/src/features/quiz/sessions/BaseQuizSession.ts`) when adding new practice or review modes.
- **Styling:** Use React Native `StyleSheet.create` with tokens from `useSuryoyeTheme()` (`mobile/src/theme/colors.ts`). NativeWind/Tailwind is intentionally not used (see [ADR-003](docs/decisions.md)).

## 3. Language & UI Policy

| Area | Language |
|---|---|
| Source code, comments, JSDoc, Python docstrings, logs, test titles, `README.md`, `docs/` | **English** |
| Learner-facing UI text (labels, buttons, alerts, banners) and `surayt.db` Dutch translations | **Dutch** |

- **No emojis** anywhere in the UI, source code, or documentation. Use `lucide-react-native` icons or custom SVGs.

## 4. Working with Western Syriac (Serto) & Database Content

- **Typography Checklist:** Always render Serto via `DualScriptText` or `NotoSansSyriacWestern-Regular` wrapped in `padSertoText()` with `paddingHorizontal` and `includeFontPadding: true`. Never use `NotoSansSyriacWestern-Bold` and never interpolate Serto inside a Latin `NotoSans` `<Text>`. See [Serto Typography & Linguistics](docs/serto-typography-and-linguistics.md).
- **Updating `surayt.db`:** Always bump `--version` when rebuilding the bundled SQLite database so existing installs trigger the non-destructive `content_version` UPSERT without losing user SRS or exam progress:
  ```bash
  cd scraper
  python processors/db_builder.py --version <NEXT_VERSION>
  python verify_audio.py
  python audit_silence.py
  ```
- **Archiving Old Scripts:** Place retired Python scripts in the gitignored `scraper/archive/` directory rather than deleting them silently.

## 5. Testing & Verification

Every pull request or change must pass all three automated checks:
```bash
# 1. Frontend TypeScript check
cd mobile && npm run typecheck

# 2. Frontend Jest unit & in-memory Drizzle sql.js integration tests
cd mobile && npm test

# 3. Backend / Scraper pytest suite (isolated tmp_path SQLite fixtures)
cd scraper && .\.venv\Scripts\pytest.exe -v
```

- Place pure logic tests in `mobile/tests/unit/`, Drizzle repository tests in `mobile/tests/integration/` (using `createTestDrizzleDb()`), and scraper tests in `scraper/tests/`.
- Never write tests that mutate `mobile/assets/database/surayt.db` directly.

## 6. Documentation & ADRs

- Keep documentation **diagram-first and zero-slop**: prefer Mermaid flowcharts, ER diagrams, class diagrams, and `stateDiagram-v2` over file-by-file prose summaries.
- When making a significant architectural, UX, or pedagogical trade-off, add a short ADR (*Context -> Decision -> Consequences*) to [docs/decisions.md](docs/decisions.md).
