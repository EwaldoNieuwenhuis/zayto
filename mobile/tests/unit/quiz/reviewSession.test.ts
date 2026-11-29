import { DueReviewCard } from "../../../src/core/db/repositories";
import { ReviewQuizSession } from "../../../src/features/quiz/sessions/BaseQuizSession";
import { SAMPLE_WORDS } from "../../fixtures/words.fixture";

function makeDueCard(idx: number, overrides: Partial<DueReviewCard> = {}): DueReviewCard {
  return {
    word: SAMPLE_WORDS[idx % SAMPLE_WORDS.length],
    status: "learning",
    easinessFactor: 2.5,
    intervalDays: 1,
    repetitions: 1,
    lapses: 0,
    avgResponseMs: 1200,
    passedPillars: ["vocabulary"],
    ...overrides,
  };
}

describe("ReviewQuizSession (modality & silent mode)", () => {
  test("selects audio_only when listening pillar is not yet passed and silentMode is false", () => {
    const cards = [makeDueCard(0, { passedPillars: ["vocabulary"] })];
    const session = new ReviewQuizSession(cards, SAMPLE_WORDS, false);
    const steps = session.getSteps();

    expect(steps).toHaveLength(1);
    expect(steps[0].type).toBe("audio_only");
  });

  test("never generates audio_only steps when silentMode is true", () => {
    const cards = [
      makeDueCard(0, { passedPillars: ["vocabulary"] }),
      makeDueCard(1, {
        repetitions: 4,
        passedPillars: ["vocabulary", "listening", "serto_reading", "grammar_roots"],
      }),
    ];
    const session = new ReviewQuizSession(cards, SAMPLE_WORDS, true);
    const steps = session.getSteps();

    expect(steps).toHaveLength(2);
    for (const step of steps) {
      expect(step.type).not.toBe("audio_only");
    }
  });
});
