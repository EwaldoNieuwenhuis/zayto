export interface LearningPhase {
  id: number;
  title: string;
  cefrLabel: string;
  promise: string;
  minOrder: number;
  maxOrder: number;
}

export const LEARNING_PHASES: LearningPhase[] = [
  {
    id: 1,
    title: "Basis",
    cefrLabel: "A1",
    promise: "Herken het alfabet, begroet mensen en praat over je familie.",
    minOrder: 1,
    maxOrder: 4,
  },
  {
    id: 2,
    title: "Dagelijks leven",
    cefrLabel: "A1",
    promise: "Red je in alledaagse situaties: school, huis, lichaam en tijd.",
    minOrder: 5,
    maxOrder: 8,
  },
  {
    id: 3,
    title: "Tur Abdin",
    cefrLabel: "A2",
    promise: "Vertel over eten, kleding, seizoenen en het leven in Tur Abdin.",
    minOrder: 9,
    maxOrder: 12,
  },
  {
    id: 4,
    title: "Gesprekken",
    cefrLabel: "A2–B1",
    promise: "Voer rijkere gesprekken over feestdagen, gezondheid, hobby's en liefde.",
    minOrder: 13,
    maxOrder: 16,
  },
  {
    id: 5,
    title: "Reizen & Wereld",
    cefrLabel: "B1",
    promise: "Reis naar Tur Abdin, praat over klimaat, studie en de diaspora.",
    minOrder: 17,
    maxOrder: 20,
  },
  {
    id: 6,
    title: "Maatschappij",
    cefrLabel: "B2",
    promise: "Spreek vloeiend over verkeer, vrije tijd, eten en communicatie.",
    minOrder: 21,
    maxOrder: 24,
  },
];

export const SHORT_LESSON_TITLES: Record<number, string> = {
  1: "Eerste Woorden",
  2: "Klankwoorden",
  3: "Begroetingen",
  4: "Familie",
  5: "School",
  6: "Het Huis",
  7: "Het Lichaam",
  8: "De Klok",
  9: "Seizoenen",
  10: "Voedsel",
  11: "Kleding",
  12: "Dorpsleven",
  13: "Feestdagen",
  14: "Bij de Dokter",
  15: "Vrije Tijd",
  16: "Huwelijk",
  17: "Reis Tur Abdin",
  18: "Klimaat & Water",
  19: "Naar Berlijn",
  20: "Studie",
  21: "Rijbewijs",
  22: "Vrije Tijd II",
  23: "Eten & Drinken",
  24: "Communicatie",
};

export function getShortLessonTitle(orderIndex: number, fallbackTitleNl: string): string {
  return SHORT_LESSON_TITLES[orderIndex] ?? getCleanLessonTitle(fallbackTitleNl);
}

/**
 * Removes an optional duplicate prefix like "Les 3: " from the Dutch lesson title.
 */
export function getCleanLessonTitle(titleNl: string): string {
  return titleNl.replace(/^Les\s+\d+\s*:\s*/i, "").trim();
}

export interface LessonRoundMeta {
  totalRounds: number;
  completedRounds: number;
  currentRound: number;
}

export function getDisplayPhaseNumber(phaseId: number): number {
  return phaseId + 1;
}

export function estimateRoundMinutes(
  totalWords: number,
  learnedWords: number,
  batchSize = 4
): number {
  const remaining = Math.max(1, totalWords - learnedWords);
  const roundSize = Math.min(batchSize, remaining);
  return Math.max(2, Math.min(5, Math.ceil(roundSize * 0.75)));
}

export function getLessonRoundMeta(
  learnedWords: number,
  totalWords: number,
  batchSize = 4
): LessonRoundMeta {
  const totalRounds = Math.max(1, Math.ceil(totalWords / batchSize));
  const completedRounds =
    totalWords > 0 && learnedWords >= totalWords
      ? totalRounds
      : Math.min(totalRounds - 1, Math.floor(learnedWords / batchSize));
  const currentRound = Math.min(totalRounds, completedRounds + 1);
  return { totalRounds, completedRounds, currentRound };
}
