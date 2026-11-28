# Zayto (`ܙܰܝܬܳܐ`)

Offline-first mobile application (Dutch learner UI) for learning **Surayt (Turoyo / Western Syriac)** with authentic Dual-Script rendering (vocalized Serto + Latin transliteration), hybrid SM-2/FSRS spaced repetition, hold-to-record A/B pronunciation shadowing, and proctored chapter and phase exams.

## Architecture Overview

```text
zayto/
├── docs/                          # High-signal technical documentation & ADRs
├── mobile/                        # Expo SDK 58 / React Native 0.88 app
│   ├── assets/
│   │   ├── database/surayt.db     # Pre-seeded SQLite DB (16 lessons, 1,329 words, 183 sentences)
│   │   └── fonts/                 # Noto Sans & Noto Sans Syriac Western
│   ├── src/
│   │   ├── app/                   # Thin Expo Router routes
│   │   ├── core/db/repositories/  # Drizzle ORM OOP repositories
│   │   ├── db/                    # Drizzle schema, native/web clients, query facades
│   │   ├── engine/                # SRS, XP/levels, linguistics, audio, exam generator
│   │   ├── features/              # Feature modules (lesson, exam, review, learning-path, quiz, dashboard, stats)
│   │   ├── components/            # Shared typography & exercise components
│   │   ├── hooks/                 # Cross-platform keyboard & UI hooks
│   │   ├── store/                 # Zustand store hydrated from SQLite
│   │   └── theme/                 # SuryoyePalette colors & Serto typography scale
│   └── tests/                     # Jest unit & in-memory Drizzle sql.js integration tests
└── scraper/                       # Python 3.11+ data pipeline, audio QA tools & pytest suite
    ├── core/                      # Shared AsyncAudioClient
    ├── processors/                # Unicode normalizer & idempotent SQLite builder
    ├── scrapers/                  # Playwright scraper & audio downloader
    └── tests/                     # Isolated pytest unit & SQLite integration tests
```

## Tech Stack

| Layer | Technology |
|---|---|
| Mobile Framework | Expo SDK 58 (`^58.1.0`), React Native `0.88.1`, React `19.3.0`, Expo Router `~58` |
| Language & Styling | TypeScript `~6.0.3`, React Native `StyleSheet` + `SuryoyePalette` |
| Persistence & ORM | `expo-sqlite` (native), `sql.js` (web/tests), Drizzle ORM (`^0.38.3`) |
| State & Audio | Zustand (`^5.0.3`), `expo-audio` (`~58.0.12`), `react-native-reanimated` (`4.7.1`) |
| Frontend Testing | Jest, `jest-expo`, `@testing-library/react-native`, offline `sql.js` Drizzle fixtures |
| Data Pipeline & QA | Python `3.11+`, Playwright, BeautifulSoup4, `httpx`, Pandas, `pytest` |

## Quick Start (Mobile)

```bash
cd mobile
npm install
npm start            # Start Expo Metro bundler
npm run typecheck    # TypeScript check (tsc --noEmit)
npm test             # Run all Jest unit & repository integration tests
npm run test:unit    # Run unit tests only
npm run test:integration
```

## Data Pipeline & Tests (Scraper)

```bash
cd scraper
# Activate virtual environment (Windows PowerShell)
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt

# Run isolated pytest suite (never mutates mobile/assets/database/surayt.db)
pytest -v

# Rebuild/update bundled SQLite database with a bumped content_version
python processors/db_builder.py --version 3
```

## Technical Documentation

All deep technical specifications, Mermaid diagrams, and Architecture Decision Records live in `docs/`:

- [Architecture](docs/architecture.md) — Layered feature architecture, Drizzle ORM OOP repositories, and `BaseQuizSession` hierarchy.
- [Database & Pipeline](docs/database-and-pipeline.md) — 10-table SQLite ER diagram, non-destructive `content_version` UPSERT sync, and scraper/audio QA pipeline.
- [Serto Typography & Linguistics](docs/serto-typography-and-linguistics.md) — Western Syriac Unicode normalization, Android Skia overhang prevention, 2-3 letter tile chunking, and phonetic typing evaluation.
- [Exams & Anti-Cheat](docs/exams-and-anticheat.md) — Chapter/Phase exams, Conjunctive Scoring, Defense-in-Depth proctoring state machine, Effort-Gated Retry, and SRS mastery gates.
- [DevOps & Releases](docs/devops-and-releases.md) — Branch protection ruleset, CI/CD GitHub Actions workflows, offline Android APK/AAB signing, and optional EAS Free iOS releases.
- [Architecture Decision Records](docs/decisions.md) — Concise ADRs (ADR-001 to ADR-008) documenting key technical decisions and trade-offs.
- [Contributing Guide](CONTRIBUTING.md) & [Agent Rules](AGENTS.md) — Developer workflow, coding standards, Serto invariants, and mandatory verification gates.

## Attribution

- **Linguistic Corpus & Audio:** [Šlomo Surayt Online Course](https://textbook.surayt.com) (Freie Universität Berlin / Aramäisch-Online).
- **Fonts:** Google Noto Sans & Noto Sans Syriac Western (SIL Open Font License).
