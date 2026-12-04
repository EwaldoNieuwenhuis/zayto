import { createTestDrizzleDb } from "../../setup/createTestDrizzleDb";
import {
  AlphabetRepository,
  AnalyticsRepository,
  ExamRepository,
  LessonRepository,
  StudyContentRepository,
  WordRepository,
} from "../../../src/core/db/repositories";
import {
  alphabetLetters,
  alphabetVowels,
  cultureNotes,
  grammarSections,
  lessonExercises,
  lessons,
  readingTexts,
  sentences,
  srsCards,
  srsReviewLogs,
  verbConjugations,
  words,
} from "../../../src/db/schema";
import { SAMPLE_WORDS } from "../../fixtures/words.fixture";
import { buildWordDetailContext } from "../../../src/features/dictionary/wordContextGraph";

describe("Drizzle ORM OOP Repositories (in-memory sql.js)", () => {
  test("ExamRepository persists and resumes sessions and tracks bestScore and remediation", async () => {
    const { db } = await createTestDrizzleDb();
    const repo = new ExamRepository(db as any);

    repo.saveActiveSession({
      examKey: "chapter_lesson_01",
      examType: "chapter",
      questionsJson: "[]",
      answersJson: "[]",
      currentIndex: 3,
      leaveWarnings: 1,
      startedAt: 1_700_000_000_000,
      timeLimitSec: 240,
      status: "in_progress",
    });

    const resumed = repo.getActiveSession("chapter_lesson_01");
    expect(resumed?.currentIndex).toBe(3);
    expect(resumed?.leaveWarnings).toBe(1);

    // 1st attempt failed -> needsRemediation = true, active session cleared
    const failOutcome = repo.recordOutcome({
      examKey: "chapter_lesson_01",
      examType: "chapter",
      passed: false,
      scorePct: 65,
      missedWordIds: ["w_slomo", "w_mes"],
    });
    expect(failOutcome.passed).toBe(false);
    expect(failOutcome.needsRemediation).toBe(true);
    expect(failOutcome.remediationWordIds).toEqual(["w_slomo", "w_mes"]);
    expect(repo.getActiveSession("chapter_lesson_01")).toBeNull();

    // Completing remediation unlocks the exam
    repo.clearRemediation("chapter_lesson_01");
    expect(repo.getResult("chapter_lesson_01")?.needsRemediation).toBe(false);

    // 2nd attempt passed -> passed = true, bestScore = 92
    const passOutcome = repo.recordOutcome({
      examKey: "chapter_lesson_01",
      examType: "chapter",
      passed: true,
      scorePct: 92,
      missedWordIds: [],
    });
    expect(passOutcome.passed).toBe(true);
    expect(passOutcome.bestScore).toBe(92);
    expect(passOutcome.attempts).toBe(2);

    // 3rd attempt (voluntary retake of already-passed exam) failed -> passed stays true, no remediation lock
    const voluntaryRetakeFail = repo.recordOutcome({
      examKey: "chapter_lesson_01",
      examType: "chapter",
      passed: false,
      scorePct: 70,
      missedWordIds: ["w_slomo"],
    });
    expect(voluntaryRetakeFail.passed).toBe(true);
    expect(voluntaryRetakeFail.bestScore).toBe(92);
    expect(voluntaryRetakeFail.needsRemediation).toBe(false);
    expect(voluntaryRetakeFail.remediationWordIds).toEqual([]);
  });

  test("ExamRepository.getActiveSessionSummaries projects lightweight metadata and question counts", async () => {
    const { db } = await createTestDrizzleDb();
    const repo = new ExamRepository(db as any);

    repo.saveActiveSession({
      examKey: "chapter_lesson_02",
      examType: "chapter",
      questionsJson: JSON.stringify([{ id: "q1" }, { id: "q2" }, { id: "q3" }]),
      answersJson: "[]",
      currentIndex: 1,
      leaveWarnings: 0,
      startedAt: 1_700_000_000_000,
      timeLimitSec: 240,
      status: "in_progress",
    });

    const summaries = repo.getActiveSessionSummaries();
    expect(summaries).toHaveLength(1);
    expect(summaries[0]).toMatchObject({
      examKey: "chapter_lesson_02",
      examType: "chapter",
      currentIndex: 1,
      totalQuestions: 3,
      startedAt: 1_700_000_000_000,
      timeLimitSec: 240,
    });
  });

  test("LessonRepository and WordRepository compute honest chapterState via Drizzle ORM", async () => {
    const { db } = await createTestDrizzleDb();
    const lessonRepo = new LessonRepository(db as any);
    const wordRepo = new WordRepository(db as any);
    const examRepo = new ExamRepository(db as any);

    db.insert(lessons)
      .values({
        id: "lesson_01",
        slug: "les-1",
        titleNl: "Les 1: Alfabet",
        titleSuraytLat: "Olafbiṯ",
        titleSuraytSerto: "ܐܳܠܰܦܒܺܝܬ݂",
        locationTheme: "Midyat",
        cefrLevel: "A1",
        orderIndex: 1,
        descriptionNl: "Testles",
      })
      .run();

    for (const w of SAMPLE_WORDS) {
      db.insert(words).values(w).run();
      db.insert(srsCards)
        .values({
          itemId: w.id,
          itemType: "word",
          status: "learning",
          repetitions: 1,
          nextReviewAt: Date.now() + 86400000,
        })
        .run();
    }

    // All 4 words have repetitions >= 1, exam not yet passed -> ready_for_exam
    expect(wordRepo.getTotalWordCount()).toBe(SAMPLE_WORDS.length);
    const beforeExam = lessonRepo.getAllWithProgress();
    expect(beforeExam).toHaveLength(1);
    expect(beforeExam[0].learnedWords).toBe(4);
    expect(beforeExam[0].chapterState).toBe("ready_for_exam");

    // Failed first exam attempt -> needs_remediation
    examRepo.recordOutcome({
      examKey: "chapter_lesson_01",
      examType: "chapter",
      passed: false,
      scorePct: 50,
      missedWordIds: ["w_slomo"],
    });
    expect(lessonRepo.getAllWithProgress()[0].chapterState).toBe("needs_remediation");

    // Clearing remediation unlocks ready_for_exam again
    examRepo.clearRemediation("chapter_lesson_01");
    expect(lessonRepo.getAllWithProgress()[0].chapterState).toBe("ready_for_exam");

    // After passing the chapter exam -> passed
    examRepo.recordOutcome({
      examKey: "chapter_lesson_01",
      examType: "chapter",
      passed: true,
      scorePct: 90,
      missedWordIds: [],
    });
    const afterExam = lessonRepo.getAllWithProgress();
    expect(afterExam[0].chapterState).toBe("passed");
    expect(afterExam[0].bestExamScore).toBe(90);

    // WordRepository dictionary search
    const found = wordRepo.searchDictionary("slomo");
    expect(found.map((w) => w.id)).toContain("w_slomo");
  });

  test("AnalyticsRepository excludes unseen 'new' cards from due queue and hydrates struggle cards", async () => {
    const { db } = await createTestDrizzleDb();
    const analyticsRepo = new AnalyticsRepository(db as any);

    for (const w of SAMPLE_WORDS) {
      db.insert(words).values(w).run();
    }

    const nowMs = 1_700_000_000_000;
    // Card 0: unseen 'new' card with nextReviewAt = 0 -> must NEVER appear in due or learned queues
    db.insert(srsCards)
      .values({
        itemId: SAMPLE_WORDS[0].id,
        itemType: "word",
        status: "new",
        repetitions: 0,
        lapses: 0,
        totalReviews: 0,
        totalCorrect: 0,
        nextReviewAt: 0,
      })
      .run();

    // Card 1: learned card, due now, with lapses and 1 passed pillar
    db.insert(srsCards)
      .values({
        itemId: SAMPLE_WORDS[1].id,
        itemType: "word",
        status: "learning",
        repetitions: 2,
        lapses: 3,
        totalReviews: 5,
        totalCorrect: 2,
        nextReviewAt: nowMs - 1000,
      })
      .run();

    db.insert(srsReviewLogs)
      .values({
        itemId: SAMPLE_WORDS[1].id,
        skillPillar: "vocabulary",
        rating: 3,
        isCorrect: 1,
        responseTimeMs: 1200,
        reviewedAt: nowMs - 5000,
      })
      .run();

    // Card 2: learned card, NOT due yet (future nextReviewAt)
    db.insert(srsCards)
      .values({
        itemId: SAMPLE_WORDS[2].id,
        itemType: "word",
        status: "review",
        repetitions: 4,
        lapses: 0,
        totalReviews: 4,
        totalCorrect: 4,
        nextReviewAt: nowMs + 86_400_000,
      })
      .run();

    const breakdown = analyticsRepo.getVocabularyBreakdown(nowMs);
    const dueQueue = analyticsRepo.getDueReviewQueue(25, nowMs);
    const learnedQueue = analyticsRepo.getLearnedPracticeQueue(25);
    const struggleCards = analyticsRepo.getStruggleReviewCards(10);

    expect(breakdown.dueNowCount).toBe(1);
    expect(dueQueue.map((c) => c.word.id)).toEqual([SAMPLE_WORDS[1].id]);
    expect(learnedQueue.map((c) => c.word.id)).toEqual([SAMPLE_WORDS[1].id, SAMPLE_WORDS[2].id]);
    expect(struggleCards).toHaveLength(1);
    expect(struggleCards[0].word.id).toBe(SAMPLE_WORDS[1].id);
    expect(struggleCards[0].lapses).toBe(3);
    expect(struggleCards[0].passedPillars).toEqual(["vocabulary"]);
  });

  test("AlphabetRepository returns letters sorted by Syriac/Latin order and parses nested examples", async () => {
    const { db } = await createTestDrizzleDb();
    const alphaRepo = new AlphabetRepository(db as any);

    db.insert(alphabetLetters)
      .values([
        {
          id: "alpha_01_a",
          orderSyriac: 1,
          orderLatin: 1,
          nameLat: "Olaf",
          latinChar: "a",
          latinUpper: "A",
          phoneticValue: "a",
          sertoIsolated: "ܐ",
          sertoInitial: "ܐ",
          sertoMedial: "",
          sertoFinal: "ـܐ",
          joiningType: "right_only",
          exampleInitialSerto: "ܐܰܒܐ",
          exampleMedialSerto: "",
          exampleFinalSerto: "ܒܰܒܐ",
          isBegadkefat: 0,
          begadkefatJson: "[]",
          pronunciationNoteNl: "Eerste letter.",
          examplesJson: JSON.stringify([
            {
              surayt_lat: "abro",
              surayt_serto: "ܐܰܒܪܐ",
              translation_nl: "zoon",
              audio_url: "https://textbook.surayt.com/files/14209.mp3",
              audio_verified: 1,
            },
          ]),
          audioUrl: "https://textbook.surayt.com/files/14209.mp3",
          audioAltUrl: null,
          audioVerified: 1,
        },
        {
          id: "alpha_02_b",
          orderSyriac: 2,
          orderLatin: 2,
          nameLat: "Beṯ",
          latinChar: "b",
          latinUpper: "B",
          phoneticValue: "b / v",
          sertoIsolated: "ܒ",
          sertoInitial: "ܒـ",
          sertoMedial: "ـܒـ",
          sertoFinal: "ـܒ",
          joiningType: "dual",
          exampleInitialSerto: "ܒܰܝܬܐ",
          exampleMedialSerto: "ܐܰܒܪܐ",
          exampleFinalSerto: "ܠܶܒ",
          isBegadkefat: 1,
          begadkefatJson: JSON.stringify([
            {
              surayt_lat: "bayto",
              surayt_serto: "ܒ݁ܰܝܬܐ",
              translation_nl: "huis",
              audio_url: "https://textbook.surayt.com/files/14209.mp3",
              audio_alt_url: "https://textbook.surayt.com/files/14260.mp3",
              audio_verified: 1,
            },
          ]),
          pronunciationNoteNl: "Begadkefat-letter.",
          examplesJson: "[]",
          audioUrl: "https://textbook.surayt.com/files/14210.mp3",
          audioAltUrl: null,
          audioVerified: 1,
        },
      ])
      .run();

    db.insert(alphabetVowels)
      .values([
        {
          id: "vowel_classic_01",
          orderIndex: 1,
          system: "classical",
          nameLat: "Pṯoḥo",
          latinValue: "a",
          symbolSerto: "ܰ",
          position: "above",
          isShort: 0,
          explanationNl: "Klassieke a-klinker.",
          examplesJson: "[]",
          audioUrl: null,
          audioAltUrl: null,
          audioVerified: 0,
        },
        {
          id: "vowel_phon_13",
          orderIndex: 13,
          system: "phonetic",
          nameLat: "a",
          latinValue: "a",
          symbolSerto: "",
          position: "phonetic",
          isShort: 0,
          explanationNl: "Klinkt als a.",
          examplesJson: JSON.stringify([
            {
              surayt_lat: "barko",
              surayt_serto: "ܒܰܪܟܐ",
              translation_nl: "knie",
              audio_url: "https://textbook.surayt.com/files/15998.mp3",
              audio_verified: 1,
            },
          ]),
          audioUrl: "https://textbook.surayt.com/files/15998.mp3",
          audioAltUrl: null,
          audioVerified: 1,
        },
      ])
      .run();

    const syriacOrder = alphaRepo.getAllLetters("syriac");
    expect(syriacOrder.map((l) => l.id)).toEqual(["alpha_01_a", "alpha_02_b"]);
    expect(syriacOrder[0].joiningType).toBe("right_only");
    expect(syriacOrder[0].examples[0].suraytLat).toBe("abro");
    expect(syriacOrder[1].isBegadkefat).toBe(true);
    expect(syriacOrder[1].begadkefatExamples[0].audioAltUrl).toBe(
      "https://textbook.surayt.com/files/14260.mp3"
    );

    const single = alphaRepo.getLetterById("alpha_02_b");
    expect(single?.nameLat).toBe("Beṯ");

    const phoneticVowels = alphaRepo.getAllVowels("phonetic");
    expect(phoneticVowels).toHaveLength(1);
    expect(phoneticVowels[0].examples[0].translationNl).toBe("knie");
  });

  test("StudyContentRepository hydrates grammar, culture, readings, exercises, and conjugations", async () => {
    const { db } = await createTestDrizzleDb();
    const contentRepo = new StudyContentRepository(db as any);

    db.insert(lessons)
      .values({
        id: "lesson_08_zabno",
        slug: "zabno",
        titleNl: "Les 8: Tijd & De Klok",
        titleSuraytLat: "Zabno",
        titleSuraytSerto: "ܙܰܒܢܐ",
        locationTheme: "Ḥaḥ",
        cefrLevel: "A1",
        orderIndex: 8,
        coursePart: 1,
        sourceSection: "1.8",
        descriptionNl: "Tijd en getallen",
      })
      .run();

    db.insert(words).values(SAMPLE_WORDS[0]).run();
    db.insert(verbConjugations)
      .values({
        wordId: SAMPLE_WORDS[0].id,
        tense: "Presens",
        person: "3. m.",
        suraytLat: "goraš",
        suraytSerto: "ܓܳܪܰܫ",
      })
      .run();

    db.insert(grammarSections)
      .values({
        id: "gram_1_8_3",
        lessonId: "lesson_08_zabno",
        sourceSection: "1.8.3",
        orderIndex: 1,
        titleNl: "Grammatica",
        titleSuraytLat: "Turọṣ mamlo",
        titleSuraytSerto: "ܬܘܪܳܨ ܡܰܡܠܐ",
        summaryNl: "Uitleg over tijd.",
        blocksJson: JSON.stringify({
          paragraphs: ["Uitleg over tijd."],
          tables: [[[{ text: "ḥa", audios: ["https://textbook.surayt.com/files/1.mp3"] }]]],
        }),
      })
      .run();

    db.insert(cultureNotes)
      .values({
        id: "cult_1_8_4",
        lessonId: "lesson_08_zabno",
        sourceSection: "1.8.4",
        category: "numbers",
        titleNl: "Getallen",
        bodyNl: "Tellen van 1 tot 10.",
        tablesJson: JSON.stringify([[[{ text: "1", audios: [] }]]]),
        audioUrlsJson: JSON.stringify(["https://textbook.surayt.com/files/1.mp3"]),
        imagesJson: "[]",
      })
      .run();

    db.insert(readingTexts)
      .values({
        id: "read_3_1",
        orderIndex: 1,
        sourceSection: "3.1",
        titleSuraytLat: "I tašciṯo",
        titleSuraytSerto: "ܐܝ ܬܰܫܥܝܬ݂ܐ",
        titleNl: "Het verhaal",
        paragraphsJson: JSON.stringify([
          {
            serto: "ܟܷܬܘܰܐ ܚܕ݂ܐ ܩܰܫܬܐ",
            latin: "Këtwa ḥḏo qašto",
            nl: "Er was een oude vrouw",
            audio_url: "https://textbook.surayt.com/files/9001.mp3",
            audio_alt_url: null,
            audio_verified: 1,
          },
        ]),
        commentaryNl: "Toelichting.",
        exercisesJson: JSON.stringify([
          {
            id: "ex_3_1_01",
            source_section: "3.1.2",
            exercise_number: 1,
            instruction_nl: "Beantwoord de vragen",
            items: [{ cells: ["Vraag 1"], audio_candidates: [] }],
          },
        ]),
      })
      .run();

    db.insert(lessonExercises)
      .values({
        id: "ex_1_8_6_01",
        lessonId: "lesson_08_zabno",
        sourceSection: "1.8.6",
        exerciseNumber: 1,
        instructionNl: "Oefening 1",
        itemsJson: JSON.stringify([{ cells: ["1", "ḥa"], audio_candidates: [] }]),
      })
      .run();

    const gram = contentRepo.getGrammarByLessonId("lesson_08_zabno");
    expect(gram).toHaveLength(1);
    expect(gram[0].blocks.paragraphs).toEqual(["Uitleg over tijd."]);
    expect(gram[0].blocks.tables[0][0][0].text).toBe("ḥa");

    const cult = contentRepo.getCultureByLessonId("lesson_08_zabno");
    expect(cult).toHaveLength(1);
    expect(cult[0].audioUrls).toEqual(["https://textbook.surayt.com/files/1.mp3"]);

    const reading = contentRepo.getReadingTextById("read_3_1");
    expect(reading?.paragraphs[0].audioVerified).toBe(true);
    expect(reading?.exercises[0].instructionNl).toBe("Beantwoord de vragen");

    expect(contentRepo.getExercisesByLessonId("lesson_08_zabno")).toHaveLength(1);
    expect(contentRepo.getVerbConjugationsByWordId(SAMPLE_WORDS[0].id)).toHaveLength(1);
    expect(contentRepo.getWordIdsWithConjugations().has(SAMPLE_WORDS[0].id)).toBe(true);
  });

  test("StudyContentRepository persists alphabet quiz best score and reading milestones", async () => {
    const { db } = await createTestDrizzleDb();
    const contentRepo = new StudyContentRepository(db as any);

    expect(contentRepo.getAlphabetQuizBestScore()).toBeNull();
    expect(contentRepo.recordAlphabetQuizScore(70)).toBe(70);
    expect(contentRepo.recordAlphabetQuizScore(90)).toBe(90);
    // Lower subsequent score preserves the historical highest score
    expect(contentRepo.recordAlphabetQuizScore(80)).toBe(90);
    expect(contentRepo.getAlphabetQuizBestScore()).toBe(90);

    expect(contentRepo.getCompletedReadingIds().size).toBe(0);
    expect(contentRepo.toggleReadingCompleted("read_3_1")).toBe(true);
    expect(contentRepo.toggleReadingCompleted("read_3_2")).toBe(true);
    expect(Array.from(contentRepo.getCompletedReadingIds()).sort()).toEqual([
      "read_3_1",
      "read_3_2",
    ]);

    // Toggling an already completed reading marks it unread
    expect(contentRepo.toggleReadingCompleted("read_3_1")).toBe(false);
    expect(Array.from(contentRepo.getCompletedReadingIds())).toEqual(["read_3_2"]);

    // Script lesson milestones: < 80% stays in_progress, >= 80% completes and preserves bestScore
    const failRun = contentRepo.recordScriptLessonCompletion("script_01_letters_a", 65);
    expect(failRun).toEqual({ passed: false, bestScore: 65 });
    expect(contentRepo.getScriptLessonProgress()["script_01_letters_a"]).toEqual({
      status: "in_progress",
      bestScore: 65,
    });

    const passRun = contentRepo.recordScriptLessonCompletion("script_01_letters_a", 92);
    expect(passRun).toEqual({ passed: true, bestScore: 92 });

    // Lower voluntary retake preserves completed status and historical bestScore
    const lowerRetake = contentRepo.recordScriptLessonCompletion("script_01_letters_a", 70);
    expect(lowerRetake).toEqual({ passed: true, bestScore: 92 });
    expect(contentRepo.getScriptLessonProgress()["script_01_letters_a"]).toEqual({
      status: "completed",
      bestScore: 92,
    });

    // Skip flag persistence
    expect(contentRepo.isScriptPhaseSkipped()).toBe(false);
    contentRepo.setScriptPhaseSkipped(true);
    expect(contentRepo.isScriptPhaseSkipped()).toBe(true);
    contentRepo.setScriptPhaseSkipped(false);
    expect(contentRepo.isScriptPhaseSkipped()).toBe(false);
  });

  test("WordRepository.getDictionaryCatalog and getCandidateExampleSentences enrich words with SRS, lessons, and examples", async () => {
    const { db } = await createTestDrizzleDb();
    const wordRepo = new WordRepository(db as any);

    db.insert(lessons)
      .values({
        id: "lesson_dict_1",
        slug: "begroetingen",
        titleNl: "Begroetingen",
        titleSuraytLat: "Šlomo",
        titleSuraytSerto: "ܫܠܳܡܳܐ",
        locationTheme: "Midyat",
        cefrLevel: "A1",
        orderIndex: 1,
        coursePart: 1,
        sourceSection: "1.1",
        descriptionNl: "Eerste begroetingen",
      })
      .run();

    const w1 = {
      ...SAMPLE_WORDS[0],
      id: "w_dict_1",
      lessonId: "lesson_dict_1",
      suraytLat: "almanoyo",
      suraytLatSearch: "almanoyo",
      audioUrl: "https://example.com/1.mp3",
    };
    const w2 = {
      ...SAMPLE_WORDS[1],
      id: "w_dict_2",
      lessonId: "lesson_dict_1",
      suraytLat: "almanya",
      suraytLatSearch: "almanya",
      audioUrl: "https://example.com/2.mp3",
    };
    const w3 = {
      ...SAMPLE_WORDS[2],
      id: "w_dict_3",
      lessonId: "lesson_dict_1",
      suraytLat: "kotaw",
      suraytLatSearch: "kotaw",
      partOfSpeech: "verb",
      audioUrl: "https://example.com/3.mp3",
    };

    db.insert(words).values([w1, w2, w3]).run();

    db.insert(verbConjugations)
      .values({
        wordId: "w_dict_3",
        tense: "Presens",
        person: "1s",
        suraytLat: "koṯawno",
        suraytSerto: "ܟܳܬ݂ܰܘܢܳܐ",
      })
      .run();

    db.insert(srsCards)
      .values([
        {
          itemId: "w_dict_2",
          itemType: "word",
          status: "learning",
          repetitions: 2,
          nextReviewAt: 1_700_000_000_000,
        },
        {
          itemId: "w_dict_3",
          itemType: "word",
          status: "mastered",
          repetitions: 5,
          nextReviewAt: 1_700_000_000_000,
        },
      ])
      .run();

    db.insert(sentences)
      .values([
        {
          id: "sent_dict_1",
          lessonId: "lesson_dict_1",
          sourceSection: "1.1",
          suraytLat: "U almanoyo towo yo.",
          suraytSerto: "ܐܽܘ ܐܰܠܡܳܢܳܝܳܐ ܛܳܒܳܐ ܝܳܐ.",
          suraytSertoUnvocalized: "ܐܘ ܐܠܡܢܝܐ ܛܒܐ ܝܐ",
          translationNl: "Het Duits is goed.",
          translationEn: "German is good.",
          translationDe: "Deutsch ist gut.",
          cefrLevel: "A1",
          category: "dialoog",
          audioUrl: "https://example.com/s1.mp3",
          wordTokensJson: "[]",
        },
        {
          id: "sent_dict_heading",
          lessonId: "lesson_dict_1",
          sourceSection: "1.0",
          suraytLat: "Almanoyo bu Swed",
          suraytSerto: "ܐܰܠܡܳܢܳܝܳܐ ܒܽܘ ܣܘܶܕ",
          suraytSertoUnvocalized: "ܐܠܡܢܝܐ ܒܘ ܣܘܕ",
          translationNl: "",
          translationEn: "",
          translationDe: "",
          cefrLevel: "A1",
          category: "titel",
          audioUrl: "https://example.com/s0.mp3",
          wordTokensJson: "[]",
        },
      ])
      .run();

    const catalog = wordRepo.getDictionaryCatalog();
    expect(catalog).toHaveLength(3);

    const byId = new Map(catalog.map((c) => [c.word.id, c]));
    expect(byId.get("w_dict_1")?.learningState).toBe("new");
    expect(byId.get("w_dict_1")?.lessonOrderIndex).toBe(1);
    expect(byId.get("w_dict_2")?.learningState).toBe("learning");
    expect(byId.get("w_dict_3")?.learningState).toBe("mastered");
    expect(byId.get("w_dict_3")?.hasConjugations).toBe(true);

    // Direct match returns only translated multi-word sentence, never the blank-translation heading
    const detail = buildWordDetailContext(
      w1,
      catalog,
      wordRepo.getCandidateExampleSentences(w1)
    );
    expect(detail.exampleSentences.map((s) => s.id)).toEqual(["sent_dict_1"]);
    expect(detail.relatedWords.map((r) => r.word.id)).toContain("w_dict_2");
    expect(detail.relatedWords.map((r) => r.word.id)).not.toContain("w_dict_1");
    expect(detail.relatedWords.map((r) => r.word.id)).not.toContain("w_dict_3");

    // Word in the same lesson with no matching sentence must NOT fall back to unrelated lesson sentences
    const noMatchDetail = buildWordDetailContext(
      w2,
      catalog,
      wordRepo.getCandidateExampleSentences(w2)
    );
    expect(noMatchDetail.exampleSentences).toEqual([]);
  });
});
