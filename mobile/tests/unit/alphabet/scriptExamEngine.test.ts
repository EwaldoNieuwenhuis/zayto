import { AlphabetLetterItem, AlphabetVowelItem } from "../../../src/core/db/repositories";
import {
  buildScriptReplacementQuestion,
  evaluateScriptExam,
  generateScriptPhaseExam,
  generateScriptPlacementExam,
  SCRIPT_PHASE_EXAM_KEY,
  SCRIPT_PHASE_EXAM_QUESTIONS,
  SCRIPT_PLACEMENT_EXAM_QUESTIONS,
  ScriptExamAnswer,
} from "../../../src/features/alphabet/engine/scriptExamEngine";
import {
  buildScriptRemediationDeck,
  resolveScriptPhaseSummary,
  SCRIPT_LESSONS,
} from "../../../src/features/alphabet/engine/scriptCurriculum";

function makeLetters(): AlphabetLetterItem[] {
  const orders = [
    1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26,
    27, 28, 29, 30, 31,
  ];
  return orders.map((order) => ({
    id: `let_${order}`,
    orderSyriac: order,
    orderLatin: order,
    nameLat: `Letter${order}`,
    latinChar: `c${order}`,
    latinUpper: `C${order}`,
    phoneticValue: `p${order}`,
    sertoIsolated: String.fromCharCode(0x0710 + (order % 22)),
    sertoInitial: String.fromCharCode(0x0710 + (order % 22)) + "\u200d",
    sertoMedial: "\u200d" + String.fromCharCode(0x0710 + (order % 22)) + "\u200d",
    sertoFinal: "\u200d" + String.fromCharCode(0x0710 + (order % 22)),
    joiningType: order % 4 === 0 ? "right_only" : "dual",
    exampleInitialSerto: "",
    exampleMedialSerto: "",
    exampleFinalSerto: "",
    isBegadkefat: [3, 5, 6, 8, 12, 17, 24, 29, 31].includes(order),
    begadkefatExamples: [],
    pronunciationNoteNl: "",
    examples: [],
    audioUrl: `audio/let_${order}.mp3`,
    audioAltUrl: null,
    audioVerified: true,
    audioKind: "letter_name",
    audioExampleLabel: "",
  }));
}

function makeVowels(): AlphabetVowelItem[] {
  const specs = [
    { id: "v_a", nameLat: "Ftoho", latinValue: "a", symbolSerto: "\u0732" },
    { id: "v_o", nameLat: "Zqofo", latinValue: "o", symbolSerto: "\u0735" },
    { id: "v_e", nameLat: "Rboso", latinValue: "e", symbolSerto: "\u0738" },
    { id: "v_i", nameLat: "Hboso", latinValue: "i", symbolSerto: "\u073c" },
    { id: "v_u", nameLat: "Esoso", latinValue: "u", symbolSerto: "\u073f" },
    { id: "v_oe", nameLat: "Short e", latinValue: "ë", symbolSerto: "\u0737" },
    { id: "v_aa", nameLat: "Long a", latinValue: "ā", symbolSerto: "\u0730" },
  ];
  return specs.map((s, idx) => ({
    id: s.id,
    orderIndex: idx + 1,
    system: "surayt",
    nameLat: s.nameLat,
    latinValue: s.latinValue,
    symbolSerto: s.symbolSerto,
    position: "above",
    isShort: idx >= 5,
    explanationNl: "Test vowel",
    examples: [],
    audioUrl: null,
    audioAltUrl: null,
    audioVerified: false,
  }));
}

describe("scriptExamEngine", () => {
  const letters = makeLetters();
  const vowels = makeVowels();
  const deterministicRng = () => 0.42;

  test("generates 20 balanced Fasetoets 1 questions across all 4 pillars", () => {
    const exam = generateScriptPhaseExam(letters, vowels, { rng: deterministicRng });
    expect(exam.examKey).toBe(SCRIPT_PHASE_EXAM_KEY);
    expect(exam.questions).toHaveLength(SCRIPT_PHASE_EXAM_QUESTIONS);

    const counts: Record<string, number> = {};
    for (const q of exam.questions) {
      counts[q.pillar] = (counts[q.pillar] ?? 0) + 1;
    }
    expect(counts.base_letters).toBe(5);
    expect(counts.joining_forms).toBe(5);
    expect(counts.variants).toBe(5);
    expect(counts.vowels).toBe(5);
  });

  test("enforces conjunctive scoring: fails if one pillar is below 60% even with >= 80% total", () => {
    const exam = generateScriptPhaseExam(letters, vowels, { rng: deterministicRng });
    // Miss 3 of 5 vowel questions (40% on vowels), get all 15 other questions right -> 17/20 = 85% total
    let vowelMisses = 0;
    const answers: ScriptExamAnswer[] = exam.questions.map((q) => {
      let isCorrect = true;
      if (q.pillar === "vowels" && vowelMisses < 3) {
        isCorrect = false;
        vowelMisses += 1;
      }
      return {
        questionId: q.id,
        itemId: q.itemId,
        itemType: q.itemType,
        pillar: q.pillar,
        skillPillar: q.skillPillar,
        isCorrect,
        responseTimeMs: 1200,
      };
    });

    const evalRes = evaluateScriptExam(exam.questions, answers, "phase");
    expect(evalRes.totalPct).toBe(85);
    expect(evalRes.passed).toBe(false);
    expect(evalRes.pillarScores.find((p) => p.pillar === "vowels")?.passed).toBe(false);
    expect(evalRes.missedItemIds.length).toBeGreaterThan(0);
  });

  test("passes Fasetoets 1 when total >= 80% and every pillar >= 60%", () => {
    const exam = generateScriptPhaseExam(letters, vowels, { rng: deterministicRng });
    const answers: ScriptExamAnswer[] = exam.questions.map((q) => ({
      questionId: q.id,
      itemId: q.itemId,
      itemType: q.itemType,
      pillar: q.pillar,
      skillPillar: q.skillPillar,
      isCorrect: true,
      responseTimeMs: 1000,
    }));

    const evalRes = evaluateScriptExam(exam.questions, answers, "phase");
    expect(evalRes.totalPct).toBe(100);
    expect(evalRes.passed).toBe(true);
  });

  test("diagnostic placement exam generates 24 questions and credits individually passed blocks", () => {
    const exam = generateScriptPlacementExam(letters, vowels, { rng: deterministicRng });
    expect(exam.questions).toHaveLength(SCRIPT_PLACEMENT_EXAM_QUESTIONS);

    // Pass base_letters (6/6), fail vowels (0/6), pass others (6/6) -> 18/24 = 75% total (fails overall)
    const answers: ScriptExamAnswer[] = exam.questions.map((q) => ({
      questionId: q.id,
      itemId: q.itemId,
      itemType: q.itemType,
      pillar: q.pillar,
      skillPillar: q.skillPillar,
      isCorrect: q.pillar !== "vowels",
      responseTimeMs: 1000,
    }));

    const evalRes = evaluateScriptExam(exam.questions, answers, "placement");
    expect(evalRes.passed).toBe(false);
    expect(evalRes.creditedLessonIds).toContain("script_01_letters_a");
    expect(evalRes.creditedLessonIds).toContain("script_04_forms_begadkefat");
    expect(evalRes.creditedLessonIds).not.toContain("script_05_vowels_zowe");
  });

  test("replaces current question cleanly for proctoring strike and builds 5-question remediation deck", () => {
    const exam = generateScriptPhaseExam(letters, vowels, { rng: deterministicRng });
    const replacement = buildScriptReplacementQuestion(
      exam.questions[0],
      exam.questions,
      letters,
      vowels,
      { rng: () => 0.77 }
    );
    expect(replacement.pillar).toBe(exam.questions[0].pillar);

    const remediation = buildScriptRemediationDeck(["let_1", "let_2", "v_a"], letters, vowels, {
      rng: deterministicRng,
      count: 5,
    });
    expect(remediation).toHaveLength(5);
  });

  test("resolveScriptPhaseSummary requires Fasetoets 1 passed for isPhaseFullyPassed", () => {
    const allCompleted = Object.fromEntries(
      SCRIPT_LESSONS.map((l) => [l.id, { status: "completed" as const, bestScore: 100 }])
    );
    const beforeExam = resolveScriptPhaseSummary(allCompleted, false, null);
    expect(beforeExam.isCompleted).toBe(true);
    expect(beforeExam.isPhaseExamReady).toBe(true);
    expect(beforeExam.isPhaseFullyPassed).toBe(false);

    const afterExam = resolveScriptPhaseSummary(allCompleted, false, {
      examKey: SCRIPT_PHASE_EXAM_KEY,
      examType: "script_phase",
      passed: true,
      bestScore: 90,
      attempts: 1,
      needsRemediation: false,
      remediationWordIds: [],
      passedAt: Date.now(),
    });
    expect(afterExam.isPhaseFullyPassed).toBe(true);
    expect(afterExam.isPhaseExamReady).toBe(false);
  });
});
