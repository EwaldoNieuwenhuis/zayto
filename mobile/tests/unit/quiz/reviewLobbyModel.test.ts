import { buildReviewLobbyViewModel } from "../../../src/features/review/reviewLobbyModel";

describe("buildReviewLobbyViewModel", () => {
  test("hides sound toggle and activates empty state when no words are learned", () => {
    const vm = buildReviewLobbyViewModel({
      dueCount: 0,
      learnedCount: 0,
      isScriptPhasePending: false,
    });

    expect(vm.isEmptyState).toBe(true);
    expect(vm.showSoundToggle).toBe(false);
    expect(vm.headerSubtitle.length).toBeGreaterThan(0);
    expect(vm.emptyCopy.ctaLabel).toBe("Naar Leerpad");
  });

  test("shows sound toggle and disables empty state once at least one word is learned", () => {
    const caughtUp = buildReviewLobbyViewModel({
      dueCount: 0,
      learnedCount: 3,
      isScriptPhasePending: false,
    });
    expect(caughtUp.isEmptyState).toBe(false);
    expect(caughtUp.showSoundToggle).toBe(true);

    const dueNow = buildReviewLobbyViewModel({
      dueCount: 2,
      learnedCount: 5,
      isScriptPhasePending: false,
    });
    expect(dueNow.isEmptyState).toBe(false);
    expect(dueNow.showSoundToggle).toBe(true);
  });

  test("adapts unlock hint based on whether the script phase is still pending", () => {
    const pendingScript = buildReviewLobbyViewModel({
      dueCount: 0,
      learnedCount: 0,
      isScriptPhasePending: true,
    });
    const readyForWordLesson = buildReviewLobbyViewModel({
      dueCount: 0,
      learnedCount: 0,
      isScriptPhasePending: false,
    });

    expect(pendingScript.emptyCopy.unlockHint).not.toBe(readyForWordLesson.emptyCopy.unlockHint);
    expect(readyForWordLesson.emptyCopy.unlockHint).toContain("ca. 2 min");
    expect(pendingScript.emptyCopy.unlockHint).toContain("Leerpad");
  });

  test("keeps beginner copy welcoming and free of duplicate wording", () => {
    const vm = buildReviewLobbyViewModel({
      dueCount: 0,
      learnedCount: 0,
      isScriptPhasePending: false,
    });

    expect(vm.emptyCopy.title.toLowerCase()).not.toContain("eerst je eerste");
    expect(vm.emptyCopy.body.toLowerCase()).not.toContain("alleen");
    expect(vm.emptyCopy.body.toLowerCase()).toContain("automatisch");
  });
});
