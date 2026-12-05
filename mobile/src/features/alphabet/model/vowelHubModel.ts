import { AlphabetExampleItem, AlphabetVowelItem } from "../../../core/db/repositories";
import { formatVowelCarrierSerto } from "../engine/alphabetQuiz";

export interface SuraytVowelCardModel {
  id: string;
  nameLat: string;
  plainSoundNl: string;
  shortLabelNl: string;
  displayCarrierSerto: string;
  positionLabelNl: string;
  groupKey: "above" | "below" | "letter";
  audioExample: AlphabetExampleItem | null;
}

export interface SuraytVowelGroup {
  key: "above" | "below" | "letter";
  titleNl: string;
  subtitleNl: string;
  items: SuraytVowelCardModel[];
}

export interface ClassicalVowelCardModel {
  id: string;
  nameLat: string;
  latinValue: string;
  displayCarrierSerto: string;
}

export interface PhoneticVowelGroupModel {
  id: string;
  titleNl: string;
  subtitleNl: string;
  examples: AlphabetExampleItem[];
}

export interface VowelHubModel {
  suraytVowelCount: number;
  suraytGroups: SuraytVowelGroup[];
  classicalVowels: ClassicalVowelCardModel[];
  phoneticGroups: PhoneticVowelGroupModel[];
}

interface SuraytVowelMetadata {
  shortLabelNl: string;
  plainSoundNl: string;
  groupKey: "above" | "below" | "letter";
  positionLabelNl: string;
  audioGroupId: string;
  audioExampleIndex: number;
}

const SURAYT_VOWEL_META: Record<string, SuraytVowelMetadata> = {
  vowel_surayt_06: {
    shortLabelNl: "a",
    plainSoundNl: "a (als in 'naam')",
    groupKey: "above",
    positionLabelNl: "Boven de letter",
    audioGroupId: "vowel_phon_13",
    audioExampleIndex: 0,
  },
  vowel_surayt_07: {
    shortLabelNl: "o",
    plainSoundNl: "o (als in 'boot')",
    groupKey: "above",
    positionLabelNl: "Boven de letter",
    audioGroupId: "vowel_phon_15",
    audioExampleIndex: 1,
  },
  vowel_surayt_08: {
    shortLabelNl: "e",
    plainSoundNl: "e (als in 'peer')",
    groupKey: "above",
    positionLabelNl: "Boven de letter",
    audioGroupId: "vowel_phon_14",
    audioExampleIndex: 0,
  },
  vowel_surayt_09: {
    shortLabelNl: "korte a",
    plainSoundNl: "korte a (als in 'bak')",
    groupKey: "below",
    positionLabelNl: "Onder de letter",
    audioGroupId: "vowel_phon_18",
    audioExampleIndex: 0,
  },
  vowel_surayt_10: {
    shortLabelNl: "korte e",
    plainSoundNl: "korte e (als in 'de')",
    groupKey: "below",
    positionLabelNl: "Onder de letter",
    audioGroupId: "vowel_phon_19",
    audioExampleIndex: 0,
  },
  vowel_letter_11: {
    shortLabelNl: "i",
    plainSoundNl: "i (als in 'dier')",
    groupKey: "letter",
    positionLabelNl: "Klinkerletter",
    audioGroupId: "vowel_phon_14",
    audioExampleIndex: 1,
  },
  vowel_letter_12: {
    shortLabelNl: "oe",
    plainSoundNl: "oe (als in 'boek')",
    groupKey: "letter",
    positionLabelNl: "Klinkerletter",
    audioGroupId: "vowel_phon_16",
    audioExampleIndex: 1,
  },
};

const PHONETIC_GROUP_LABELS: Record<string, { titleNl: string; subtitleNl: string }> = {
  vowel_phon_13: {
    titleNl: "Klinker a (Ftoḥo)",
    subtitleNl: "Open a-klank boven de letter",
  },
  vowel_phon_14: {
    titleNl: "Klinkers e en i (Rboṣo en Ḥboṣo)",
    subtitleNl: "Vergelijk de e boven de letter met de klinkerletter i",
  },
  vowel_phon_15: {
    titleNl: "Klinker o (Zqofo)",
    subtitleNl: "Ronde o-klank boven de letter",
  },
  vowel_phon_16: {
    titleNl: "Klinker u / oe (Cṣoṣo)",
    subtitleNl: "Klinkerletter oe in Surayt-woorden",
  },
  vowel_phon_17: {
    titleNl: "Klinkers in gesloten lettergrepen",
    subtitleNl: "Luister hoe klinkers klinken voor een eindmedeklinker",
  },
  vowel_phon_18: {
    titleNl: "Korte a (Ftoḥo karyo)",
    subtitleNl: "Korte, lichte a-klank onder de letter",
  },
  vowel_phon_19: {
    titleNl: "Korte e (Rboṣo karyo)",
    subtitleNl: "Korte, doffe e-klank (zoals in 'de') onder de letter",
  },
  vowel_phon_20: {
    titleNl: "Uitspraakvariaties (vergelijk paren)",
    subtitleNl: "Hoor hoe klinkers in dialect en spreektaal kunnen verschuiven",
  },
};

export function buildVowelHubModel(vowels: readonly AlphabetVowelItem[]): VowelHubModel {
  const phoneticById = new Map<string, AlphabetVowelItem>();
  const phoneticRaw: AlphabetVowelItem[] = [];
  const classicalRaw: AlphabetVowelItem[] = [];
  const suraytRaw: AlphabetVowelItem[] = [];

  for (const v of vowels) {
    if (v.system === "phonetic") {
      phoneticById.set(v.id, v);
      phoneticRaw.push(v);
    } else if (v.system === "classical") {
      classicalRaw.push(v);
    } else {
      suraytRaw.push(v);
    }
  }

  const aboveItems: SuraytVowelCardModel[] = [];
  const belowItems: SuraytVowelCardModel[] = [];
  const letterItems: SuraytVowelCardModel[] = [];

  for (const v of suraytRaw) {
    const meta = SURAYT_VOWEL_META[v.id];
    const groupKey: "above" | "below" | "letter" =
      meta?.groupKey ??
      (v.position === "letter"
        ? "letter"
        : v.position === "below" || v.isShort
          ? "below"
          : "above");

    const audioGroup = meta ? phoneticById.get(meta.audioGroupId) : undefined;
    const candidateEx =
      audioGroup?.examples[meta?.audioExampleIndex ?? 0] ??
      audioGroup?.examples.find((ex) => Boolean(ex.audioUrl || ex.audioAltUrl)) ??
      null;
    const audioExample =
      candidateEx && (candidateEx.audioUrl || candidateEx.audioAltUrl) ? candidateEx : null;

    const card: SuraytVowelCardModel = {
      id: v.id,
      nameLat: v.nameLat,
      plainSoundNl: meta?.plainSoundNl ?? v.latinValue,
      shortLabelNl: meta?.shortLabelNl ?? v.latinValue,
      displayCarrierSerto: formatVowelCarrierSerto(v.symbolSerto),
      positionLabelNl: meta?.positionLabelNl ?? "Boven de letter",
      groupKey,
      audioExample,
    };

    if (groupKey === "above") aboveItems.push(card);
    else if (groupKey === "below") belowItems.push(card);
    else letterItems.push(card);
  }

  const suraytGroups: SuraytVowelGroup[] = [
    {
      key: "above" as const,
      titleNl: "NORMALE KLINKERS (BOVEN DE LETTER)",
      subtitleNl: "Staan boven de medeklinker voor heldere a-, o- en e-klanken.",
      items: aboveItems,
    },
    {
      key: "below" as const,
      titleNl: "KORTE KLINKERS (ONDER DE LETTER)",
      subtitleNl: "Staan onder de medeklinker voor korte, snelle klanken.",
      items: belowItems,
    },
    {
      key: "letter" as const,
      titleNl: "KLINKERLETTERS",
      subtitleNl: "In modern Surayt worden i en oe als losse letter geschreven.",
      items: letterItems,
    },
  ].filter((group) => group.items.length > 0);

  const classicalVowels: ClassicalVowelCardModel[] = classicalRaw.map((v) => ({
    id: v.id,
    nameLat: v.nameLat,
    latinValue: v.latinValue,
    displayCarrierSerto: formatVowelCarrierSerto(v.symbolSerto),
  }));

  const phoneticGroups: PhoneticVowelGroupModel[] = phoneticRaw
    .filter((g) => g.examples.length > 0)
    .map((g) => {
      const mapped = PHONETIC_GROUP_LABELS[g.id];
      return {
        id: g.id,
        titleNl: mapped?.titleNl ?? g.latinValue ?? g.nameLat,
        subtitleNl: mapped?.subtitleNl ?? g.explanationNl,
        examples: g.examples,
      };
    });

  return {
    suraytVowelCount: suraytRaw.length,
    suraytGroups,
    classicalVowels,
    phoneticGroups,
  };
}
