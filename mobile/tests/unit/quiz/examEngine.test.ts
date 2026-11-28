import {
  evaluateExam,
  ExamAnswer,
  ExamQuestion,
} from "../../../src/engine/examEngine";
import { SAMPLE_WORDS } from "../../fixtures/words.fixture";

function makeQuestions(): ExamQuestion[] {
  return [
    {
      id: "q1",
      type: "serto_only_to_nl",
      pillar: "serto_reading",
      word: SAMPLE_WORDS[0],
      options: [],
    },
    {
      id: "q2",
      type: "serto_only_to_nl",
      pillar: "serto_reading",
      word: SAMPLE_WORDS[1],
      options: [],
    },
    {
      id: "q3",
      type: "audio_only",
      pillar: "listening",
      word: SAMPLE_WORDS[2],
      options: [],
    },
    {
      id: "q4",
      type: "audio_only",
      pillar: "listening",
      word: SAMPLE_WORDS[3],
      options: [],
    },
    {
      id: "q5",
      type: "nl_to_surayt_type",
      pillar: "production",
      word: SAMPLE_WORDS[0],
      options: [],
    },
    {
      id: "q6",
      type: "serto_tile_build",
      pillar: "production",
      word: SAMPLE_WORDS[1],
      options: [],
    },
  ];
}

describe("examEngine.evaluateExam (Conjunctive Scoring)", () => {
  test("passes when total score >= 80% and every pillar >= 60%", () => {
    const questions = makeQuestions();
    const answers: ExamAnswer[] = questions.map((q) => ({
      questionId: q.id,
      wordId: q.word.id,
      pillar: q.pillar,
      isCorrect: true,
      responseTimeMs: 2000,
    }));

    const res = evaluateExam(questions, answers);
    expect(res.passed).toBe(true);
    expect(res.totalPct).toBe(100);
    expect(res.missedWordIds).toHaveLength(0);
  });

  test("fails when one pillar drops below 60% despite high scores on other pillars", () => {
    const questions = makeQuestions();
    // 4/6 = 67% overall, and listening = 0/2 = 0%
    const answers: ExamAnswer[] = questions.map((q) => ({
      questionId: q.id,
      wordId: q.word.id,
      pillar: q.pillar,
      isCorrect: q.pillar !== "listening",
      responseTimeMs: 2500,
    }));

    const res = evaluateExam(questions, answers);
    expect(res.passed).toBe(false);
    const listening = res.pillarScores.find((p) => p.pillar === "listening");
    expect(listening?.passed).toBe(false);
    expect(res.missedWordIds).toEqual(
      expect.arrayContaining(["w_mes", "w_televisie"])
    );
  });
});
