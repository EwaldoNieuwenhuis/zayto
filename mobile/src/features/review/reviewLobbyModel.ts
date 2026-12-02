export interface ReviewLobbySignals {
  dueCount: number;
  learnedCount: number;
  isScriptPhasePending: boolean;
}

export interface ReviewEmptyCopy {
  title: string;
  body: string;
  unlockHint: string;
  ctaLabel: string;
}

export interface ReviewLobbyViewModel {
  isEmptyState: boolean;
  showSoundToggle: boolean;
  headerSubtitle: string;
  emptyCopy: ReviewEmptyCopy;
}

/**
 * Resolves visibility flags and learner-facing Dutch copy for the Practice (Oefenen)
 * lobby screen based on SRS mastery counts and script-phase status.
 */
export function buildReviewLobbyViewModel(signals: ReviewLobbySignals): ReviewLobbyViewModel {
  const isEmptyState = signals.dueCount === 0 && signals.learnedCount === 0;

  const unlockHint = signals.isScriptPhasePending
    ? "Start op het Leerpad: zodra je je eerste woordles afrondt, staan je woorden hier klaar."
    : "Rond je eerste korte woordles af (ca. 2 min) om je eerste herhaalronde vrij te spelen.";

  return {
    isEmptyState,
    showSoundToggle: signals.learnedCount > 0,
    headerSubtitle: "Herhaal en onthoud wat je in lessen leert",
    emptyCopy: {
      title: "Jouw herhaallijst wacht op je",
      body: "Woorden die je in lessen op het Leerpad leert, verschijnen hier automatisch om op het juiste moment te herhalen.",
      unlockHint,
      ctaLabel: "Naar Leerpad",
    },
  };
}
