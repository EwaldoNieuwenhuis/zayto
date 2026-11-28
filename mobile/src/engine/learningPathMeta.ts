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
    promise: "Red je in alledaagse situaties: school, huis, markt en tijd.",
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
];

export const SHORT_LESSON_TITLES: Record<number, string> = {
  1: "Alfabet I",
  2: "Klanken",
  3: "Begroetingen",
  4: "Familie",
  5: "School",
  6: "Het Huis",
  7: "De Markt",
  8: "De Klok",
  9: "Seizoenen",
  10: "Voedsel",
  11: "Kleding",
  12: "Dorpsleven",
  13: "Feestdagen",
  14: "Bij de Dokter",
  15: "Vrije Tijd",
  16: "Huwelijk",
};

export function getShortLessonTitle(orderIndex: number, fallbackTitleNl: string): string {
  return SHORT_LESSON_TITLES[orderIndex] ?? getCleanLessonTitle(fallbackTitleNl);
}

export const LESSON_CAN_DO_PROMISES: Record<number, string> = {
  1: "De letters van het Serto- en Latijnse schrift herkennen",
  2: "Klinkers en typische Aramese klanken juist uitspreken",
  3: "Iemand begroeten, je naam zeggen en vragen hoe het gaat",
  4: "Praten over je ouders, broers, zussen en familieleden",
  5: "Over school, leren, boeken en de klas praten",
  6: "Kamers, spullen en het leven in huis benoemen",
  7: "Boodschappen doen, aantallen noemen en iets vragen",
  8: "Klokkijken, dagdelen benoemen en afspraken maken",
  9: "Dagen van de week, maanden en seizoenen gebruiken",
  10: "Eten, drinken en gastvrijheid aan tafel benoemen",
  11: "Kledingstukken en kleuren beschrijven",
  12: "Natuur, dieren en het dorpsleven in Tur Abdin benoemen",
  13: "Over feestdagen, tradities en wensen praten",
  14: "Lichaamsdelen benoemen en uitleggen hoe je je voelt",
  15: "Over hobby's, sport en je vrije tijd vertellen",
  16: "Praten over relaties, verloving en bruiloftstradities",
};

export function getPhaseForOrderIndex(orderIndex: number): LearningPhase {
  return (
    LEARNING_PHASES.find(
      (p) => orderIndex >= p.minOrder && orderIndex <= p.maxOrder
    ) ?? LEARNING_PHASES[0]
  );
}

export function getLessonCanDo(orderIndex: number): string {
  return (
    LESSON_CAN_DO_PROMISES[orderIndex] ??
    "Nieuwe Surayt-woorden herkennen en uitspreken"
  );
}

/**
 * Verwijdert een eventueel dubbel voorvoegsel zoals "Les 3: " uit de Nederlandse titel.
 */
export function getCleanLessonTitle(titleNl: string): string {
  return titleNl.replace(/^Les\s+\d+\s*:\s*/i, "").trim();
}

export interface LessonRoundMeta {
  totalRounds: number;
  completedRounds: number;
  currentRound: number;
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
