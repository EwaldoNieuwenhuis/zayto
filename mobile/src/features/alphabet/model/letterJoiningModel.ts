import { AlphabetLetterItem } from "../../../core/db/repositories";

export interface LetterJoiningFormCard {
  key: "isolated" | "initial" | "medial" | "final" | "isolated_initial" | "medial_final";
  labelNl: string;
  stepNumber: number;
  glyphSerto: string;
  contextSerto: string;
  contextCaptionNl: string;
  breaksAfter: boolean;
}

export interface LetterJoiningModel {
  isRightOnly: boolean;
  introExplanationNl: string;
  ruleSummaryNl: string;
  cards: LetterJoiningFormCard[];
}

const ZWJ = "\u200D";

export const JOINING_CONCEPT_EXPLANATION_NL =
  "In Serto zitten letters aan elkaar vast. Daardoor verandert de vorm per plek in het woord.";

/**
 * Deterministically builds clean, unbroken Serto joining forms in natural Dutch
 * learning order (1 -> 2 for right-only letters, 1 -> 2 -> 3 -> 4 for dual-joining).
 * Context strings are rendered unbroken so Android HarfBuzz cursive shaping stays intact.
 */
export function buildLetterJoiningForms(
  letter: Pick<AlphabetLetterItem, "sertoIsolated" | "joiningType">
): LetterJoiningModel {
  const glyph = letter.sertoIsolated.trim();
  const isRightOnly = letter.joiningType === "right_only";
  const neighbor = glyph.startsWith("ܒ") ? "ܡ" : "ܒ";

  if (isRightOnly) {
    return {
      isRightOnly: true,
      introExplanationNl: JOINING_CONCEPT_EXPLANATION_NL,
      ruleSummaryNl:
        "Deze letter sluit alleen aan op de vorige letter (rechts) en laat los voor de volgende letter (links).",
      cards: [
        {
          key: "isolated_initial",
          labelNl: "Los / Begin",
          stepNumber: 1,
          glyphSerto: glyph,
          contextSerto: `${glyph}${neighbor}`,
          contextCaptionNl: "Begint rechts, laat links los",
          breaksAfter: true,
        },
        {
          key: "medial_final",
          labelNl: "Midden / Einde",
          stepNumber: 2,
          glyphSerto: `${ZWJ}${glyph}`,
          contextSerto: `${neighbor}${glyph}${neighbor}`,
          contextCaptionNl: "Sluit rechts aan, laat links los",
          breaksAfter: true,
        },
      ],
    };
  }

  return {
    isRightOnly: false,
    introExplanationNl: JOINING_CONCEPT_EXPLANATION_NL,
    ruleSummaryNl:
      "Deze letter verbindt aan beide kanten: met de vorige letter (rechts) en de volgende letter (links).",
    cards: [
      {
        key: "isolated",
        labelNl: "Los",
        stepNumber: 1,
        glyphSerto: glyph,
        contextSerto: glyph,
        contextCaptionNl: "Alleenstaand",
        breaksAfter: false,
      },
      {
        key: "initial",
        labelNl: "Begin (rechts)",
        stepNumber: 2,
        glyphSerto: `${glyph}${ZWJ}`,
        contextSerto: `${glyph}${neighbor}`,
        contextCaptionNl: "Verbindt naar links",
        breaksAfter: false,
      },
      {
        key: "medial",
        labelNl: "Midden",
        stepNumber: 3,
        glyphSerto: `${ZWJ}${glyph}${ZWJ}`,
        contextSerto: `${neighbor}${glyph}${neighbor}`,
        contextCaptionNl: "Verbindt beide kanten",
        breaksAfter: false,
      },
      {
        key: "final",
        labelNl: "Einde (links)",
        stepNumber: 4,
        glyphSerto: `${ZWJ}${glyph}`,
        contextSerto: `${neighbor}${glyph}`,
        contextCaptionNl: "Sluit rechts aan",
        breaksAfter: false,
      },
    ],
  };
}
