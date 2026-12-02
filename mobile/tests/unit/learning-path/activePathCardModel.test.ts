import {
  buildChapterActiveCardModel,
  buildPhaseExamActiveCardModel,
  buildScriptLessonActiveCardModel,
} from "../../../src/features/learning-path/components/activePathCardModel";
import { LEARNING_PHASES, SHORT_LESSON_TITLES } from "../../../src/engine/learningPathMeta";

const FORBIDDEN_UI_CHARS = /[\u00B7\u2014]/;

describe("activePathCardModel", () => {
  it("separates task type and chapter number into kicker so chapter exam title never gets a prefix", () => {
    const model = buildChapterActiveCardModel({
      orderIndex: 13,
      shortTitle: SHORT_LESSON_TITLES[13],
      titleSuraytSerto: "ܥܺܐܕ݂ܶܐ",
      titleSuraytLat: "ide",
      learnedWords: 16,
      totalWords: 16,
      progressPercent: 100,
      roundMeta: { totalRounds: 4, completedRounds: 4, currentRound: 4 },
      isReadyForExam: true,
      isNeedsRemediation: false,
    });

    expect(model.tone).toBe("primary");
    expect(model.kickerNl).toBe("HOOFDSTUK 13: TOETS");
    expect(model.titleNl).toBe("Feestdagen");
    expect(model.subtitleNl).toBe("12 vragen, bewijs je beheersing");
    expect(model.metaNl).toBeUndefined();
    expect(model.progressPercent).toBeUndefined();
    expect(model.accessibilityActionNl).toBe("Start toets");
  });

  it("builds terracotta remediation card with chapter number in kicker", () => {
    const model = buildChapterActiveCardModel({
      orderIndex: 18,
      shortTitle: SHORT_LESSON_TITLES[18],
      titleSuraytSerto: "ܡܰܝ̈ܶܐ",
      titleSuraytLat: "maye",
      learnedWords: 16,
      totalWords: 16,
      progressPercent: 100,
      roundMeta: { totalRounds: 4, completedRounds: 4, currentRound: 4 },
      isReadyForExam: true,
      isNeedsRemediation: true,
    });

    expect(model.tone).toBe("terracotta");
    expect(model.kickerNl).toBe("HOOFDSTUK 18: FOUTEN OEFENEN");
    expect(model.titleNl).toBe("Klimaat & Water");
    expect(model.subtitleNl).toBe("5 fouten oefenen voor herkansing");
    expect(model.accessibilityActionNl).toBe("Oefen fouten");
  });

  it("omits duplicate chapter-number kicker on regular in-progress lessons", () => {
    const model = buildChapterActiveCardModel({
      orderIndex: 1,
      shortTitle: SHORT_LESSON_TITLES[1],
      titleSuraytSerto: "ܐܳܠܰܦܒܶܝܬ ܐ (ܐܬܹ)",
      titleSuraytLat: "Olafbet I",
      learnedWords: 8,
      totalWords: 17,
      progressPercent: 47,
      roundMeta: { totalRounds: 5, completedRounds: 2, currentRound: 3 },
      isReadyForExam: false,
      isNeedsRemediation: false,
    });

    expect(model.tone).toBe("primary");
    expect(model.kickerNl).toBeUndefined();
    expect(model.titleNl).toBe("Eerste Woorden");
    expect(model.sertoText).toBe("ܐܳܠܰܦܒܶܝܬ ܐ");
    expect(model.latinSubtitleNl).toBe("(Olafbet I)");
    expect(model.metaNl).toBe("Ronde 3/5 (8/17)");
    expect(model.progressPercent).toBe(47);
    expect(model.accessibilityActionNl).toBe("Ga verder met les");
  });

  it("keeps upcoming lesson card minimal with no kicker or progress line", () => {
    const model = buildChapterActiveCardModel({
      orderIndex: 2,
      shortTitle: SHORT_LESSON_TITLES[2],
      titleSuraytSerto: "ܫܠܳܡܳܐ",
      titleSuraytLat: "shlomo",
      learnedWords: 0,
      totalWords: 12,
      progressPercent: 0,
      roundMeta: { totalRounds: 3, completedRounds: 0, currentRound: 1 },
      isReadyForExam: false,
      isNeedsRemediation: false,
    });

    expect(model.kickerNl).toBeUndefined();
    expect(model.metaNl).toBeUndefined();
    expect(model.progressPercent).toBeUndefined();
    expect(model.accessibilityActionNl).toBe("Start les");
  });

  it("builds phase exam cards cleanly for regular and script phases", () => {
    const regular = buildPhaseExamActiveCardModel({
      displayPhaseNum: 5,
      phaseTitle: LEARNING_PHASES[3].title,
      needsRemediation: false,
    });
    expect(regular.tone).toBe("saffron");
    expect(regular.kickerNl).toBe("FASETOETS 5");
    expect(regular.titleNl).toBe("Gesprekken");
    expect(regular.accessibilityActionNl).toBe("Start fasetoets");

    const scriptRemediation = buildPhaseExamActiveCardModel({
      displayPhaseNum: 1,
      phaseTitle: "Het Schrift",
      needsRemediation: true,
      isScriptPhase: true,
    });
    expect(scriptRemediation.tone).toBe("terracotta");
    expect(scriptRemediation.kickerNl).toBe("FASETOETS 1: FOUTEN OEFENEN");
    expect(scriptRemediation.titleNl).toBe("Het Schrift");
    expect(scriptRemediation.accessibilityActionNl).toBe("Oefen fouten");
  });

  it("omits duplicate S-number kicker on script lessons", () => {
    const model = buildScriptLessonActiveCardModel({
      order: 2,
      dashboardTitleNl: "Zow'e klinkers",
      roundMetaNl: "5 klinkers, herken en lees",
      sertoPreview: "ܰ ܶ ܺ ܳ ܽ",
    });

    expect(model.kickerNl).toBeUndefined();
    expect(model.titleNl).toBe("Zow'e klinkers");
    expect(model.sertoText).toBe("ܰ ܶ ܺ ܳ ܽ");
    expect(model.accessibilityActionNl).toBe("Start schriftles S2");
  });

  it("never emits forbidden UI punctuation across all 24 chapters and all states", () => {
    for (const [orderStr, shortTitle] of Object.entries(SHORT_LESSON_TITLES)) {
      const orderIndex = Number(orderStr);
      for (const state of [
        { isReadyForExam: false, isNeedsRemediation: false, learnedWords: 0 },
        { isReadyForExam: false, isNeedsRemediation: false, learnedWords: 4 },
        { isReadyForExam: true, isNeedsRemediation: false, learnedWords: 16 },
        { isReadyForExam: true, isNeedsRemediation: true, learnedWords: 16 },
      ]) {
        const model = buildChapterActiveCardModel({
          orderIndex,
          shortTitle,
          titleSuraytSerto: "ܫܠܳܡܳܐ",
          titleSuraytLat: "shlomo",
          learnedWords: state.learnedWords,
          totalWords: 16,
          progressPercent: Math.round((state.learnedWords / 16) * 100),
          roundMeta: { totalRounds: 4, completedRounds: 1, currentRound: 2 },
          isReadyForExam: state.isReadyForExam,
          isNeedsRemediation: state.isNeedsRemediation,
        });

        expect(model.titleNl).toBe(shortTitle);
        if (state.isReadyForExam) {
          expect(model.kickerNl).toContain(String(orderIndex));
        } else {
          expect(model.kickerNl).toBeUndefined();
        }

        for (const text of [
          model.kickerNl ?? "",
          model.titleNl,
          model.subtitleNl ?? "",
          model.metaNl ?? "",
          model.accessibilityActionNl,
        ]) {
          expect(text).not.toMatch(FORBIDDEN_UI_CHARS);
        }
      }
    }
  });
});
