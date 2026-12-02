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
    expect(model.footerMetaNl).toBe("Min. 80% om te slagen");
    expect(model.ctaLabelNl).toBe("Start toets");
    expect(model.progressPercent).toBeUndefined();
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
    expect(model.ctaLabelNl).toBe("Oefen fouten");
  });

  it("builds in-progress lesson card with cleaned Serto text, Latin subtitle, and round progress", () => {
    const model = buildChapterActiveCardModel({
      orderIndex: 14,
      shortTitle: SHORT_LESSON_TITLES[14],
      titleSuraytSerto: "ܐܳܣܝܳܐ (ܐܬܹ)",
      titleSuraytLat: "osyo",
      learnedWords: 6,
      totalWords: 16,
      progressPercent: 38,
      roundMeta: { totalRounds: 4, completedRounds: 1, currentRound: 2 },
      isReadyForExam: false,
      isNeedsRemediation: false,
    });

    expect(model.tone).toBe("primary");
    expect(model.kickerNl).toBe("HOOFDSTUK 14");
    expect(model.titleNl).toBe("Bij de Dokter");
    expect(model.sertoText).toBe("ܐܳܣܝܳܐ");
    expect(model.latinSubtitleNl).toBe("(osyo)");
    expect(model.progressPercent).toBe(38);
    expect(model.footerMetaNl).toBe("Ronde 2/4 (6/16)");
    expect(model.ctaLabelNl).toBe("Ga verder");
  });

  it("builds upcoming lesson card with word count footer and Start les CTA", () => {
    const model = buildChapterActiveCardModel({
      orderIndex: 1,
      shortTitle: SHORT_LESSON_TITLES[1],
      titleSuraytSerto: "ܫܠܳܡܳܐ",
      titleSuraytLat: "shlomo",
      learnedWords: 0,
      totalWords: 12,
      progressPercent: 0,
      roundMeta: { totalRounds: 3, completedRounds: 0, currentRound: 1 },
      isReadyForExam: false,
      isNeedsRemediation: false,
    });

    expect(model.progressPercent).toBeUndefined();
    expect(model.footerMetaNl).toBe("12 woorden in dit hoofdstuk");
    expect(model.ctaLabelNl).toBe("Start les");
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
    expect(regular.ctaLabelNl).toBe("Start toets");

    const scriptRemediation = buildPhaseExamActiveCardModel({
      displayPhaseNum: 1,
      phaseTitle: "Het Schrift",
      needsRemediation: true,
      isScriptPhase: true,
    });
    expect(scriptRemediation.tone).toBe("terracotta");
    expect(scriptRemediation.kickerNl).toBe("FASETOETS 1: FOUTEN OEFENEN");
    expect(scriptRemediation.titleNl).toBe("Het Schrift");
    expect(scriptRemediation.ctaLabelNl).toBe("Oefen fouten");
  });

  it("builds script lesson active card with order kicker and Serto preview", () => {
    const model = buildScriptLessonActiveCardModel({
      order: 2,
      dashboardTitleNl: "Zow'e klinkers",
      roundMetaNl: "5 klinkers, herken en lees",
      sertoPreview: "ܰ ܶ ܺ ܳ ܽ",
    });

    expect(model.kickerNl).toBe("SCHRIFTLES S2");
    expect(model.titleNl).toBe("Zow'e klinkers");
    expect(model.sertoText).toBe("ܰ ܶ ܺ ܳ ܽ");
    expect(model.footerMetaNl).toBe("Deel 1 (Het Schrift)");
  });

  it("never emits forbidden UI punctuation across all 24 chapters and all phases", () => {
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
        expect(model.kickerNl).toContain(String(orderIndex));
        for (const text of [
          model.kickerNl,
          model.titleNl,
          model.subtitleNl ?? "",
          model.footerMetaNl,
          model.ctaLabelNl,
        ]) {
          expect(text).not.toMatch(FORBIDDEN_UI_CHARS);
        }
      }
    }
  });
});
