import {
  ExamAnswer,
  ExamEvaluation,
  ExamPillar,
  ExamQuestion,
  PillarScore,
} from "../../../engine/examEngine";

const PILLAR_LABELS: Record<ExamPillar, string> = {
  serto_reading: "Serto lezen",
  listening: "Luisteren",
  production: "Productie",
};

/**
 * Conjunctieve beoordeling voor hoofdstuk- en fasetoetsen:
 * Geslaagd bij >= 80% totaalscore EN >= 60% op elke getoetste pijler.
 */
export function evaluateExam(
  questions: ExamQuestion[],
  answers: ExamAnswer[]
): ExamEvaluation {
  const answerByQ = new Map<string, ExamAnswer>();
  for (const a of answers) {
    answerByQ.set(a.questionId, a);
  }

  const pillars: ExamPillar[] = ["serto_reading", "listening", "production"];
  const pillarTotals: Record<ExamPillar, { correct: number; total: number }> = {
    serto_reading: { correct: 0, total: 0 },
    listening: { correct: 0, total: 0 },
    production: { correct: 0, total: 0 },
  };

  let totalCorrect = 0;
  const missedWordSet = new Set<string>();
  const missedQuestions: ExamQuestion[] = [];

  for (const q of questions) {
    const ans = answerByQ.get(q.id);
    const ok = Boolean(ans?.isCorrect);
    pillarTotals[q.pillar].total += 1;
    if (ok) {
      totalCorrect += 1;
      pillarTotals[q.pillar].correct += 1;
    } else {
      missedQuestions.push(q);
      if (q.type !== "dialogue_listen") {
        missedWordSet.add(q.word.id);
      }
    }
  }

  const totalQuestions = questions.length;
  const totalPct =
    totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : 0;

  const pillarScores: PillarScore[] = pillars.map((p) => {
    const { correct, total } = pillarTotals[p];
    const pct = total > 0 ? Math.round((correct / total) * 100) : 100;
    return {
      pillar: p,
      label: PILLAR_LABELS[p],
      correct,
      total,
      pct,
      passed: total === 0 || pct >= 60,
    };
  });

  const passed = totalPct >= 80 && pillarScores.every((p) => p.passed);

  return {
    totalCorrect,
    totalQuestions,
    totalPct,
    passed,
    pillarScores,
    missedWordIds: Array.from(missedWordSet),
    missedQuestions,
  };
}
