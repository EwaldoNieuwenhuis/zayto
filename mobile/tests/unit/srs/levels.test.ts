import {
  getLevelProgress,
  getTierForLevel,
  xpStepForLevel,
} from "../../../src/engine/levels";

describe("Level Engine", () => {
  test("start op level 1 met 0 XP", () => {
    const p = getLevelProgress(0);
    expect(p.level).toBe(1);
    expect(p.tier.titleSuraytLat).toBe("Yolufo");
    expect(p.xpForNextLevel).toBe(xpStepForLevel(1));
  });

  test("stijgt naar level 2 zodra xpStepForLevel(1) bereikt is", () => {
    const step1 = xpStepForLevel(1);
    const p = getLevelProgress(step1);
    expect(p.level).toBe(2);
    expect(p.xpIntoLevel).toBe(0);
  });

  test("koppelt hogere levels aan de juiste Tur Abdin rangen", () => {
    expect(getTierForLevel(1).titleSuraytLat).toBe("Yolufo");
    expect(getTierForLevel(4).titleSuraytLat).toBe("Qaroyo");
    expect(getTierForLevel(7).titleSuraytLat).toBe("Mšamšono");
    expect(getTierForLevel(11).titleSuraytLat).toBe("Sofro");
    expect(getTierForLevel(16).titleSuraytLat).toBe("Malfono");
  });
});
