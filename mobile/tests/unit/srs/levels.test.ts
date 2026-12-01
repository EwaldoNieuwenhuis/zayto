import {
  getLevelProgress,
  getTierForLevel,
  totalXpForLevel,
  xpStepForLevel,
} from "../../../src/engine/levels";

describe("Level Engine", () => {
  test("starts at level 1 with 0 XP", () => {
    const p = getLevelProgress(0);
    expect(p.level).toBe(1);
    expect(p.tier.titleSuraytLat).toBe("Yolufo");
    expect(p.xpForNextLevel).toBe(xpStepForLevel(1));
  });

  test("advances to level 2 once xpStepForLevel(1) is reached", () => {
    const step1 = xpStepForLevel(1);
    const p = getLevelProgress(step1);
    expect(p.level).toBe(2);
    expect(p.xpIntoLevel).toBe(0);
  });

  test("maps higher levels to the expected Tur Abdin rank tiers", () => {
    expect(getTierForLevel(1).titleSuraytLat).toBe("Yolufo");
    expect(getTierForLevel(4).titleSuraytLat).toBe("Qaroyo");
    expect(getTierForLevel(7).titleSuraytLat).toBe("Mšamšono");
    expect(getTierForLevel(11).titleSuraytLat).toBe("Sofro");
    expect(getTierForLevel(16).titleSuraytLat).toBe("Malfono");
  });

  test("totalXpForLevel round-trips cleanly with getLevelProgress for levels 1..25", () => {
    expect(totalXpForLevel(0)).toBe(0);
    expect(totalXpForLevel(1)).toBe(0);
    for (let lvl = 1; lvl <= 25; lvl++) {
      const xp = totalXpForLevel(lvl);
      const prog = getLevelProgress(xp);
      expect(prog.level).toBe(lvl);
      expect(prog.xpIntoLevel).toBe(0);
    }
  });
});
