export type SqliteParam = string | number | null;

export interface SyncSqliteExecutor {
  getAllSync<T = Record<string, unknown>>(source: string, params: SqliteParam[]): T[];
  getFirstSync<T = Record<string, unknown>>(source: string, params: SqliteParam[]): T | null;
  runSync(source: string, params: SqliteParam[]): unknown;
}

export interface SeedWordRecord {
  id: string;
  lesson_id: string | null;
  source_section?: string | null;
  surayt_lat: string;
  surayt_lat_search: string;
  surayt_serto: string;
  surayt_serto_unvocalized: string;
  root_radicals?: string | null;
  part_of_speech: string;
  gender?: string | null;
  plural_lat?: string | null;
  plural_serto?: string | null;
  translation_nl: string;
  translation_en: string;
  translation_de: string;
  audio_url?: string | null;
  audio_alt_url?: string | null;
  audio_verified?: number | null;
  audio_local?: string | null;
  cefr_level: string;
  category: string;
}

export interface WordReconciliationSummary {
  upserted: number;
  deletedUntouched: number;
  migratedStudied: number;
  preservedStudied: number;
}

interface ExistingWordWithCardRow {
  id: string;
  lesson_id: string | null;
  surayt_lat_search: string;
  surayt_serto_unvocalized: string;
  card_item_id: string | null;
  status: string | null;
  easiness_factor: number | null;
  stability: number | null;
  difficulty: number | null;
  interval_days: number | null;
  repetitions: number | null;
  lapses: number | null;
  correct_streak: number | null;
  total_reviews: number | null;
  total_correct: number | null;
  avg_response_ms: number | null;
  last_reviewed_at: number | null;
  next_review_at: number | null;
}

interface SrsCardRow {
  item_id: string;
  status: string;
  easiness_factor: number;
  stability: number;
  difficulty: number;
  interval_days: number;
  repetitions: number;
  lapses: number;
  correct_streak: number;
  total_reviews: number;
  total_correct: number;
  avg_response_ms: number;
  last_reviewed_at: number | null;
  next_review_at: number;
}

const SRS_STATUS_RANK: Record<string, number> = {
  new: 0,
  learning: 1,
  review: 2,
  mastered: 3,
};

function isCardStudied(card: {
  status: string | null;
  repetitions: number | null;
  total_reviews: number | null;
}): boolean {
  return card.status !== "new" || (card.repetitions ?? 0) > 0 || (card.total_reviews ?? 0) > 0;
}

function mergeStudiedCards(
  oldCard: ExistingWordWithCardRow,
  targetCard: SrsCardRow | null
): Omit<SrsCardRow, "item_id"> {
  const oldStatus = oldCard.status ?? "learning";
  const oldEf = oldCard.easiness_factor ?? 2.5;
  const oldStability = oldCard.stability ?? 0;
  const oldDifficulty = oldCard.difficulty ?? 5;
  const oldInterval = oldCard.interval_days ?? 0;
  const oldReps = oldCard.repetitions ?? 0;
  const oldLapses = oldCard.lapses ?? 0;
  const oldStreak = oldCard.correct_streak ?? 0;
  const oldReviews = oldCard.total_reviews ?? 0;
  const oldCorrect = oldCard.total_correct ?? 0;
  const oldAvgMs = oldCard.avg_response_ms ?? 0;
  const oldLastReviewed = oldCard.last_reviewed_at ?? null;
  const oldNextReview = oldCard.next_review_at ?? 0;

  if (!targetCard || !isCardStudied(targetCard)) {
    return {
      status: oldStatus,
      easiness_factor: oldEf,
      stability: oldStability,
      difficulty: oldDifficulty,
      interval_days: oldInterval,
      repetitions: oldReps,
      lapses: oldLapses,
      correct_streak: oldStreak,
      total_reviews: oldReviews,
      total_correct: oldCorrect,
      avg_response_ms: oldAvgMs,
      last_reviewed_at: oldLastReviewed,
      next_review_at: oldNextReview,
    };
  }

  const oldRank = SRS_STATUS_RANK[oldStatus] ?? 0;
  const targetRank = SRS_STATUS_RANK[targetCard.status] ?? 0;
  const combinedReviews = oldReviews + targetCard.total_reviews;
  const mergedAvgMs =
    combinedReviews > 0
      ? Math.round(
          (oldAvgMs * oldReviews + targetCard.avg_response_ms * targetCard.total_reviews) /
            combinedReviews
        )
      : Math.max(oldAvgMs, targetCard.avg_response_ms);

  const lastReviewed =
    oldLastReviewed !== null && targetCard.last_reviewed_at !== null
      ? Math.max(oldLastReviewed, targetCard.last_reviewed_at)
      : (oldLastReviewed ?? targetCard.last_reviewed_at);

  let nextReview: number;
  if (oldNextReview > 0 && targetCard.next_review_at > 0) {
    nextReview = Math.min(oldNextReview, targetCard.next_review_at);
  } else {
    nextReview = Math.max(oldNextReview, targetCard.next_review_at);
  }

  return {
    status: oldRank >= targetRank ? oldStatus : targetCard.status,
    easiness_factor: Math.max(oldEf, targetCard.easiness_factor),
    stability: Math.max(oldStability, targetCard.stability),
    difficulty: Math.min(oldDifficulty, targetCard.difficulty),
    interval_days: Math.max(oldInterval, targetCard.interval_days),
    repetitions: Math.max(oldReps, targetCard.repetitions),
    lapses: oldLapses + targetCard.lapses,
    correct_streak: Math.max(oldStreak, targetCard.correct_streak),
    total_reviews: combinedReviews,
    total_correct: oldCorrect + targetCard.total_correct,
    avg_response_ms: mergedAvgMs,
    last_reviewed_at: lastReviewed,
    next_review_at: nextReview,
  };
}

/**
 * Upserts bundled seed words and explicitly reconciles existing local words
 * against seed membership so removed words never leave orphaned SRS cards:
 * - Untouched removed words (glossary, unverified, or legacy cross-matched) are deleted
 *   along with their untouched SRS cards and conjugations.
 * - Studied removed words are migrated onto a matching verified seed word when one exists
 *   (preserving SRS progress and re-pointing review logs), or preserved in-place with
 *   unverified/stale audio scrubbed so studied cards remain usable and non-orphaned.
 */
export function syncAndReconcileWords(
  db: SyncSqliteExecutor,
  seedWords: SeedWordRecord[]
): WordReconciliationSummary {
  const summary: WordReconciliationSummary = {
    upserted: 0,
    deletedUntouched: 0,
    migratedStudied: 0,
    preservedStudied: 0,
  };

  if (seedWords.length === 0) {
    return summary;
  }

  const seedWordIds = new Set<string>();
  const seedByLatSearch = new Map<string, SeedWordRecord[]>();
  const seedBySertoUnvoc = new Map<string, SeedWordRecord[]>();

  for (const w of seedWords) {
    db.runSync(
      `INSERT INTO words (id, lesson_id, source_section, surayt_lat, surayt_lat_search, surayt_serto, surayt_serto_unvocalized, root_radicals, part_of_speech, gender, plural_lat, plural_serto, translation_nl, translation_en, translation_de, audio_url, audio_alt_url, audio_verified, audio_local, cefr_level, category)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         lesson_id = excluded.lesson_id,
         source_section = COALESCE(excluded.source_section, words.source_section),
         surayt_lat = excluded.surayt_lat,
         surayt_lat_search = excluded.surayt_lat_search,
         surayt_serto = excluded.surayt_serto,
         surayt_serto_unvocalized = excluded.surayt_serto_unvocalized,
         root_radicals = COALESCE(excluded.root_radicals, words.root_radicals),
         part_of_speech = excluded.part_of_speech,
         gender = COALESCE(excluded.gender, words.gender),
         plural_lat = COALESCE(excluded.plural_lat, words.plural_lat),
         plural_serto = COALESCE(excluded.plural_serto, words.plural_serto),
         translation_nl = excluded.translation_nl,
         translation_en = excluded.translation_en,
         translation_de = excluded.translation_de,
         audio_url = excluded.audio_url,
         audio_alt_url = excluded.audio_alt_url,
         audio_verified = excluded.audio_verified,
         audio_local = excluded.audio_local,
         cefr_level = excluded.cefr_level,
         category = excluded.category`,
      [
        w.id,
        w.lesson_id,
        w.source_section ?? null,
        w.surayt_lat,
        w.surayt_lat_search,
        w.surayt_serto,
        w.surayt_serto_unvocalized,
        w.root_radicals ?? null,
        w.part_of_speech,
        w.gender ?? null,
        w.plural_lat ?? null,
        w.plural_serto ?? null,
        w.translation_nl,
        w.translation_en,
        w.translation_de,
        w.audio_url ?? null,
        w.audio_alt_url ?? null,
        w.audio_verified ?? 0,
        w.audio_local ?? null,
        w.cefr_level,
        w.category,
      ]
    );
    db.runSync(
      `INSERT OR IGNORE INTO srs_cards (item_id, item_type, status, next_review_at) VALUES (?, 'word', 'new', 0)`,
      [w.id]
    );

    seedWordIds.add(w.id);
    const latKey = (w.surayt_lat_search ?? "").trim().toLowerCase();
    if (latKey) {
      const list = seedByLatSearch.get(latKey) ?? [];
      list.push(w);
      seedByLatSearch.set(latKey, list);
    }
    const sertoKey = (w.surayt_serto_unvocalized ?? "").trim();
    if (sertoKey) {
      const list = seedBySertoUnvoc.get(sertoKey) ?? [];
      list.push(w);
      seedBySertoUnvoc.set(sertoKey, list);
    }
    summary.upserted += 1;
  }

  const existingRows = db.getAllSync<ExistingWordWithCardRow>(
    `SELECT
       w.id,
       w.lesson_id,
       w.surayt_lat_search,
       w.surayt_serto_unvocalized,
       c.item_id AS card_item_id,
       c.status,
       c.easiness_factor,
       c.stability,
       c.difficulty,
       c.interval_days,
       c.repetitions,
       c.lapses,
       c.correct_streak,
       c.total_reviews,
       c.total_correct,
       c.avg_response_ms,
       c.last_reviewed_at,
       c.next_review_at
     FROM words w
     LEFT JOIN srs_cards c ON c.item_id = w.id AND c.item_type = 'word'`,
    []
  );

  for (const row of existingRows) {
    if (seedWordIds.has(row.id)) {
      continue;
    }

    const studied = row.card_item_id !== null && isCardStudied(row);

    if (!studied) {
      db.runSync(`DELETE FROM srs_cards WHERE item_id = ? AND item_type = 'word'`, [row.id]);
      db.runSync(`DELETE FROM verb_conjugations WHERE word_id = ?`, [row.id]);
      db.runSync(`DELETE FROM words WHERE id = ?`, [row.id]);
      summary.deletedUntouched += 1;
      continue;
    }

    const latKey = (row.surayt_lat_search ?? "").trim().toLowerCase();
    const sertoKey = (row.surayt_serto_unvocalized ?? "").trim();
    const candidates = [
      ...(latKey ? (seedByLatSearch.get(latKey) ?? []) : []),
      ...(sertoKey ? (seedBySertoUnvoc.get(sertoKey) ?? []) : []),
    ];
    const target =
      candidates.find((c) => row.lesson_id !== null && c.lesson_id === row.lesson_id) ??
      candidates[0] ??
      null;

    if (target) {
      const targetCard = db.getFirstSync<SrsCardRow>(
        `SELECT item_id, status, easiness_factor, stability, difficulty, interval_days, repetitions, lapses, correct_streak, total_reviews, total_correct, avg_response_ms, last_reviewed_at, next_review_at
         FROM srs_cards
         WHERE item_id = ? AND item_type = 'word'`,
        [target.id]
      );
      const merged = mergeStudiedCards(row, targetCard);

      db.runSync(
        `INSERT INTO srs_cards (item_id, item_type, status, easiness_factor, stability, difficulty, interval_days, repetitions, lapses, correct_streak, total_reviews, total_correct, avg_response_ms, last_reviewed_at, next_review_at)
         VALUES (?, 'word', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(item_id) DO UPDATE SET
           status = excluded.status,
           easiness_factor = excluded.easiness_factor,
           stability = excluded.stability,
           difficulty = excluded.difficulty,
           interval_days = excluded.interval_days,
           repetitions = excluded.repetitions,
           lapses = excluded.lapses,
           correct_streak = excluded.correct_streak,
           total_reviews = excluded.total_reviews,
           total_correct = excluded.total_correct,
           avg_response_ms = excluded.avg_response_ms,
           last_reviewed_at = excluded.last_reviewed_at,
           next_review_at = excluded.next_review_at`,
        [
          target.id,
          merged.status,
          merged.easiness_factor,
          merged.stability,
          merged.difficulty,
          merged.interval_days,
          merged.repetitions,
          merged.lapses,
          merged.correct_streak,
          merged.total_reviews,
          merged.total_correct,
          merged.avg_response_ms,
          merged.last_reviewed_at,
          merged.next_review_at,
        ]
      );
      db.runSync(`UPDATE srs_review_logs SET item_id = ? WHERE item_id = ?`, [target.id, row.id]);
      db.runSync(`UPDATE OR IGNORE verb_conjugations SET word_id = ? WHERE word_id = ?`, [
        target.id,
        row.id,
      ]);
      db.runSync(`DELETE FROM srs_cards WHERE item_id = ? AND item_type = 'word'`, [row.id]);
      db.runSync(`DELETE FROM verb_conjugations WHERE word_id = ?`, [row.id]);
      db.runSync(`DELETE FROM words WHERE id = ?`, [row.id]);
      summary.migratedStudied += 1;
    } else {
      // Preserve studied word and card together so learner state is never orphaned,
      // while clearing any unverified or legacy cross-matched audio.
      db.runSync(
        `UPDATE words
         SET audio_url = NULL,
             audio_alt_url = NULL,
             audio_verified = 0,
             audio_local = NULL
         WHERE id = ?`,
        [row.id]
      );
      summary.preservedStudied += 1;
    }
  }

  // Clean up any pre-existing untouched orphaned word SRS cards
  db.runSync(
    `DELETE FROM srs_cards
     WHERE item_type = 'word'
       AND status = 'new'
       AND repetitions = 0
       AND total_reviews = 0
       AND item_id NOT IN (SELECT id FROM words)`,
    []
  );

  return summary;
}
