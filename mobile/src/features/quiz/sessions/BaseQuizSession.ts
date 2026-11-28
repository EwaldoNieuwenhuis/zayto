import { SentenceRow, WordRow } from "../../../db/schema";
import { DueReviewCard } from "../../../core/db/repositories";
import {
  buildLessonSteps,
  buildOptionsForWord,
  buildReviewStepForCard,
  LessonStep,
  LessonStepType,
} from "../../../engine/lessonSession";
import { splitSertoGraphemes } from "../../../engine/suraytLinguistics";

/**
 * Abstract OOP base class for all practice sessions (Lesson, Refresh, Remediation, Review).
 */
export abstract class BaseQuizSession<TStep = LessonStep> {
  protected steps: TStep[];

  constructor(steps: TStep[]) {
    this.steps = steps;
  }

  getSteps(): TStep[] {
    return this.steps;
  }

  get totalSteps(): number {
    return this.steps.length;
  }

  getProgressPercent(currentIndex: number, isAnswered: boolean): number {
    if (this.steps.length === 0) return 0;
    return Math.round(
      ((currentIndex + (isAnswered ? 1 : 0)) / this.steps.length) * 100
    );
  }
}

export function buildQuizOnlySteps(
  targetWords: WordRow[],
  distractorPool: WordRow[]
): LessonStep[] {
  return targetWords.map((word, idx) => {
    const graphemes = splitSertoGraphemes(word.suraytSerto);
    const cycle: LessonStepType[] = [
      word.audioUrl ? "audio_only" : "serto_only_to_nl",
      "serto_only_to_nl",
      graphemes.length >= 2 && graphemes.length <= 9
        ? "serto_tile_build"
        : "nl_to_surayt_type",
      "nl_to_surayt_type",
    ];
    const type = cycle[idx % cycle.length];
    if (type === "serto_tile_build" || type === "nl_to_surayt_type") {
      return {
        stepKey: `quiz_${idx}_${type}_${word.id}`,
        type,
        word,
        options: [],
        skillPillar: "grammar_roots",
        repetitions: 1,
      };
    }
    const isAudio = type === "audio_only";
    return {
      stepKey: `quiz_${idx}_${type}_${word.id}`,
      type,
      word,
      options: buildOptionsForWord(word, distractorPool, "nl", isAudio),
      skillPillar: isAudio ? "listening" : "serto_reading",
      repetitions: 1,
    };
  });
}

export class LessonQuizSession extends BaseQuizSession<LessonStep> {
  constructor(
    batchWords: WordRow[],
    distractorPool: WordRow[],
    dialogueSentences: SentenceRow[]
  ) {
    super(buildLessonSteps(batchWords, distractorPool, dialogueSentences));
  }
}

export class RefreshQuizSession extends BaseQuizSession<LessonStep> {
  constructor(words: WordRow[], distractorPool: WordRow[]) {
    super(buildQuizOnlySteps(words, distractorPool));
  }
}

export class RemediationQuizSession extends BaseQuizSession<LessonStep> {
  constructor(missedWords: WordRow[], distractorPool: WordRow[]) {
    super(buildQuizOnlySteps(missedWords.slice(0, 5), distractorPool));
  }
}

export class ReviewQuizSession extends BaseQuizSession<LessonStep> {
  constructor(dueCards: DueReviewCard[], distractorPool: WordRow[]) {
    super(
      dueCards.map((card, idx) =>
        buildReviewStepForCard(card, distractorPool, idx + 1)
      )
    );
  }
}
