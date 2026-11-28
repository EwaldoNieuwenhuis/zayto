# Database Schema & Scraper Pipeline

## SQLite Entity-Relationship Diagram

The bundled `mobile/assets/database/surayt.db` ships with **8 build-time tables** (16 lessons, 1,329 words, 183 sentences, 1,329 pre-seeded `srs_cards`, `content_version = 2`). Two additional tables (`exam_results` and `exam_sessions`) are ensured at runtime via `CREATE TABLE IF NOT EXISTS` in `mobile/src/db/client.ts` and `mobile/src/db/client.web.ts`.

```mermaid
erDiagram
    app_meta {
        TEXT key PK
        TEXT value
    }
    lessons {
        TEXT id PK
        TEXT slug UK
        TEXT title_nl
        TEXT title_surayt_lat
        TEXT title_surayt_serto
        TEXT location_theme
        TEXT cefr_level
        INTEGER order_index
        TEXT description_nl
    }
    words {
        TEXT id PK
        TEXT lesson_id FK
        TEXT surayt_lat
        TEXT surayt_lat_search
        TEXT surayt_serto
        TEXT surayt_serto_unvocalized
        TEXT root_radicals
        TEXT part_of_speech
        TEXT gender
        TEXT plural_lat
        TEXT plural_serto
        TEXT translation_nl
        TEXT translation_en
        TEXT translation_de
        TEXT audio_url
        TEXT audio_local
        TEXT cefr_level
        TEXT category
    }
    verb_conjugations {
        INTEGER id PK
        TEXT word_id FK
        TEXT tense
        TEXT person
        TEXT surayt_lat
        TEXT surayt_serto
    }
    sentences {
        TEXT id PK
        TEXT lesson_id FK
        TEXT surayt_lat
        TEXT surayt_serto
        TEXT surayt_serto_unvocalized
        TEXT translation_nl
        TEXT translation_en
        TEXT translation_de
        TEXT cefr_level
        TEXT category
        TEXT audio_url
        TEXT audio_local
        TEXT word_tokens_json
    }
    srs_cards {
        TEXT item_id PK
        TEXT item_type
        TEXT status
        REAL easiness_factor
        REAL stability
        REAL difficulty
        INTEGER interval_days
        INTEGER repetitions
        INTEGER lapses
        INTEGER correct_streak
        INTEGER total_reviews
        INTEGER total_correct
        INTEGER avg_response_ms
        INTEGER last_reviewed_at
        INTEGER next_review_at
    }
    srs_review_logs {
        INTEGER id PK
        TEXT item_id
        TEXT skill_pillar
        INTEGER rating
        INTEGER is_correct
        INTEGER response_time_ms
        INTEGER reviewed_at
    }
    daily_activity {
        TEXT date_iso PK
        INTEGER study_seconds
        INTEGER reviews_completed
        INTEGER lessons_completed
        INTEGER xp_earned
    }
    exam_results {
        TEXT exam_key PK
        TEXT exam_type
        INTEGER passed
        INTEGER best_score
        INTEGER attempts
        INTEGER needs_remediation
        TEXT remediation_word_ids_json
        INTEGER passed_at
    }
    exam_sessions {
        TEXT exam_key PK
        TEXT exam_type
        TEXT questions_json
        TEXT answers_json
        INTEGER current_index
        INTEGER leave_warnings
        INTEGER started_at
        INTEGER time_limit_sec
        TEXT status
    }

    lessons ||--o{ words : "contains"
    lessons ||--o{ sentences : "contains"
    words ||--o{ verb_conjugations : "conjugates"
    words ||--o| srs_cards : "tracked_by"
    srs_cards ||--o{ srs_review_logs : "logged_in"
```

## Native vs. Web Database Initialization & `content_version` Sync

- **Native (`mobile/src/db/client.ts`):** 100% offline-first and persistent via `expo-sqlite` (`WAL` mode, foreign keys enabled). On app upgrades where the bundled `surayt.db` has a higher `content_version` in `app_meta`, `syncBundledContentIfNeeded()` executes a JS-driven `withTransactionSync` UPSERT that refreshes static content (`lessons`, `words`, `sentences`, `verb_conjugations`) and inserts missing `srs_cards` via `INSERT OR IGNORE`, preserving all user progress (`srs_cards`, `srs_review_logs`, `daily_activity`, `exam_results`, `exam_sessions`).
- **Web (`mobile/src/db/client.web.ts`):** Loads `sql-wasm.wasm` from jsDelivr CDN matching the installed `sql.js` version and initializes `surayt.db` into an **in-memory** `sql.js` database (intended for browser preview; non-persistent across full page reloads).

```mermaid
sequenceDiagram
    participant App as RootLayout
    participant Client as client.ts (Native)
    participant LocalDB as Local surayt.db
    participant SeedDB as Bundled surayt.db

    App->>Client: initializeDatabase()
    Client->>LocalDB: Check if lessons table exists
    alt First install or empty DB
        Client->>LocalDB: importDatabaseFromAssetAsync(forceOverwrite: true)
    else Existing populated DB
        Client->>SeedDB: Read app_meta.content_version
        Client->>LocalDB: Read app_meta.content_version
        alt bundledVersion > localVersion
            Client->>LocalDB: withTransactionSync()
            Note over Client,LocalDB: UPSERT lessons, words, sentences, conjugations
            Note over Client,LocalDB: INSERT OR IGNORE new srs_cards
            Note over Client,LocalDB: Preserve existing SRS, streaks & exam_results
            Client->>LocalDB: Update app_meta.content_version
        end
    end
    Client->>LocalDB: Ensure exam_results & exam_sessions tables
    Client-->>App: Return Drizzle ORM instance
```

## Python Data & Audio QA Pipeline

```mermaid
flowchart LR
    Source["textbook.surayt.com"] --> Scraper["slomo_surayt_scraper.py (Playwright)"]
    Scraper --> Seed["surayt_seed.json"]
    Seed --> Norm["unicode_normalizer.py (NFC + West Zow'e)"]
    Norm --> Builder["db_builder.py (Idempotent UPSERT)"]
    Builder --> DB["mobile/assets/database/surayt.db"]
    Seed --> QA1["verify_audio.py (HTTP 200 check)"]
    Seed --> QA2["audit_silence.py (ffmpeg dB check)"]
```

### Runbook Commands

```bash
cd scraper
.\.venv\Scripts\Activate.ps1

# Run unit & isolated SQLite integration tests (safe, uses tmp_path)
pytest -v

# Rebuild bundled SQLite DB from surayt_seed.json
python processors/db_builder.py --version 3

# Verify all remote MP3 URLs return HTTP 200 and contain audible speech
python verify_audio.py
python audit_silence.py
```
