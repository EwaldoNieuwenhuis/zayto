import { SrsCardRow } from "../../../src/db/schema";
import {
  calculateNextSrsState,
  deriveRatingFromPerformance,
} from "../../../src/engine/srs";

function makeCard(overrides: Partial<SrsCardRow> = {}): SrsCardRow {
  return {
    itemId: "w_slomo",
    itemType: "word",
    status: "new",
    easinessFactor: 2.5,
    stability: 0,
    difficulty: 5,
    intervalDays: 0,
    repetitions: 0,
    lapses: 0,
    correctStreak: 0,
    totalReviews: 0,
    totalCorrect: 0,
    avgResponseMs: 0,
    lastReviewedAt: null,
    nextReviewAt: 0,
    ...overrides,
  };
}

describe("SRS Engine", () => {
  test("deriveRatingFromPerformance maps accuracy and response latency to ratings 1-4", () => {
    expect(deriveRatingFromPerformance(false, 1200)).toBe(1);
    expect(deriveRatingFromPerformance(true, 1800)).toBe(4);
    expect(deriveRatingFromPerformance(true, 4500)).toBe(3);
    expect(deriveRatingFromPerformance(true, 9000)).toBe(2);
  });

  test("new card progresses through learning -> review -> mastered", () => {
    const now = 1_700_000_000_000;
    const r1 = calculateNextSrsState({
      card: makeCard(),
      rating: 4,
      responseTimeMs: 1800,
      nowMs: now,
    });
    expect(r1.status).toBe("learning");
    expect(r1.repetitions).toBe(1);
    expect(r1.intervalDays).toBe(3);

    const r2 = calculateNextSrsState({
      card: makeCard({ ...r1 }),
      rating: 4,
      responseTimeMs: 1700,
      nowMs: now,
    });
    expect(r2.status).toBe("review");
    expect(r2.repetitions).toBe(2);
    expect(r2.intervalDays).toBe(7);

    const r3 = calculateNextSrsState({
      card: makeCard({ ...r2 }),
      rating: 4,
      responseTimeMs: 1600,
      nowMs: now,
    });
    expect(r3.intervalDays).toBeGreaterThanOrEqual(21);

    const r4 = calculateNextSrsState({
      card: makeCard({ ...r3 }),
      rating: 4,
      responseTimeMs: 1600,
      nowMs: now,
    });
    expect(r4.status).toBe("mastered");
  });

  test("incorrect answer resets repetitions and correctStreak and increments lapses", () => {
    const r = calculateNextSrsState({
      card: makeCard({
        status: "review",
        repetitions: 3,
        correctStreak: 3,
        intervalDays: 14,
        lapses: 1,
      }),
      rating: 1,
      responseTimeMs: 5000,
      nowMs: 1_700_000_000_000,
    });
    expect(r.status).toBe("learning");
    expect(r.repetitions).toBe(0);
    expect(r.correctStreak).toBe(0);
    expect(r.lapses).toBe(2);
    expect(r.intervalDays).toBe(0);
  });
});
