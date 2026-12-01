export type LevelEmblemId =
  "olive_branch" | "scroll_quill" | "qantro_arch" | "calligraphy_star" | "golden_crown";

export interface LevelTier {
  id: number;
  emblem: LevelEmblemId;
  titleSuraytLat: string;
  titleSuraytSerto: string;
  titleNl: string;
  minLevel: number;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
}

export const LEVEL_TIERS: LevelTier[] = [
  {
    id: 1,
    emblem: "olive_branch",
    titleSuraytLat: "Yolufo",
    titleSuraytSerto: "ܝܳܠܽܘܦܐ",
    titleNl: "Leerling",
    minLevel: 1,
    primaryColor: "#4A5D4E",
    secondaryColor: "#7A8F7D",
    accentColor: "#E8EFE9",
  },
  {
    id: 2,
    emblem: "scroll_quill",
    titleSuraytLat: "Qaroyo",
    titleSuraytSerto: "ܩܰܪܳܝܐ",
    titleNl: "Voorlezer",
    minLevel: 4,
    primaryColor: "#A85A3A",
    secondaryColor: "#D4845E",
    accentColor: "#FAF0EA",
  },
  {
    id: 3,
    emblem: "qantro_arch",
    titleSuraytLat: "Mšamšono",
    titleSuraytSerto: "ܡܫܰܡܫܳܢܐ",
    titleNl: "Hoeder",
    minLevel: 7,
    primaryColor: "#B8860B",
    secondaryColor: "#E0B646",
    accentColor: "#FDF7E2",
  },
  {
    id: 4,
    emblem: "calligraphy_star",
    titleSuraytLat: "Sofro",
    titleSuraytSerto: "ܣܳܦܪܐ",
    titleNl: "Kalligraaf",
    minLevel: 11,
    primaryColor: "#8C1D24",
    secondaryColor: "#D4AF37",
    accentColor: "#FCECEF",
  },
  {
    id: 5,
    emblem: "golden_crown",
    titleSuraytLat: "Malfono",
    titleSuraytSerto: "ܡܰܠܦܳܢܐ",
    titleNl: "Meester",
    minLevel: 16,
    primaryColor: "#6B1D45",
    secondaryColor: "#F2C94C",
    accentColor: "#FFF6D6",
  },
];

/**
 * Required XP to advance from `level` to `level + 1`.
 * Smooth unbounded curve: Lvl 1->2 = 90 XP, 2->3 = 210 XP, 3->4 = 360 XP, etc.
 */
export function xpStepForLevel(level: number): number {
  const safeLevel = Math.max(1, level);
  return Math.round((90 * Math.pow(safeLevel, 1.25)) / 10) * 10;
}

/**
 * Returns the cumulative minimum total XP required to reach `targetLevel`.
 * Level 1 requires 0 XP, Level 2 requires 90 XP, Level 3 requires 300 XP, etc.
 */
export function totalXpForLevel(targetLevel: number): number {
  const safeTarget = Math.max(1, Math.floor(targetLevel));
  let xp = 0;
  for (let lvl = 1; lvl < safeTarget; lvl++) {
    xp += xpStepForLevel(lvl);
  }
  return xp;
}

export function getTierForLevel(level: number): LevelTier {
  for (let i = LEVEL_TIERS.length - 1; i >= 0; i--) {
    if (level >= LEVEL_TIERS[i].minLevel) {
      return LEVEL_TIERS[i];
    }
  }
  return LEVEL_TIERS[0];
}

export interface LevelProgress {
  level: number;
  tier: LevelTier;
  totalXp: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  xpRemaining: number;
  progressPercent: number;
}

export function getLevelProgress(totalXp: number): LevelProgress {
  const safeXp = Math.max(0, Math.floor(totalXp));
  let level = 1;
  let remaining = safeXp;

  while (true) {
    const step = xpStepForLevel(level);
    if (remaining < step) {
      const progressPercent = Math.min(100, Math.round((remaining / step) * 100));
      return {
        level,
        tier: getTierForLevel(level),
        totalXp: safeXp,
        xpIntoLevel: remaining,
        xpForNextLevel: step,
        xpRemaining: step - remaining,
        progressPercent,
      };
    }
    remaining -= step;
    level += 1;
  }
}

export interface LevelUpEvent {
  fromLevel: number;
  toLevel: number;
  tier: LevelTier;
  totalXp: number;
}
