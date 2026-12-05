import { asc, eq, like } from "drizzle-orm";
import {
  cultureNotes,
  CultureNoteRow,
  grammarSections,
  GrammarSectionRow,
  lessonExercises,
  LessonExerciseRow,
  readingTexts,
  ReadingTextRow,
  studyMilestones,
  StudyMilestoneStatus,
  verbConjugations,
  VerbConjugationRow,
} from "../../../db/schema";
import { BaseRepository } from "./BaseRepository";

export interface ScriptLessonProgressEntry {
  status: StudyMilestoneStatus;
  bestScore: number;
}

export interface StudyTableCell {
  text: string;
  audios: string[];
  highlight?: string | null;
  imgs?: string[];
  colspan?: number;
  rowspan?: number;
  isHeader?: boolean;
}

export type GrammarBlockItem =
  | { kind: "paragraph"; text: string }
  | { kind: "table"; rows: StudyTableCell[][] };

export interface GrammarSubSection {
  id: string;
  title: string;
  sourceRef: string | null;
  paragraphs: string[];
  tables: StudyTableCell[][][];
  items: GrammarBlockItem[];
}

export interface GrammarBlocksData {
  paragraphs: string[];
  tables: StudyTableCell[][][];
  subSections: GrammarSubSection[];
}

export interface GrammarSectionItem {
  id: string;
  lessonId: string | null;
  sourceSection: string;
  orderIndex: number;
  titleNl: string;
  titleSuraytLat: string;
  titleSuraytSerto: string;
  summaryNl: string;
  blocks: GrammarBlocksData;
}

export interface CultureNoteItem {
  id: string;
  lessonId: string | null;
  sourceSection: string;
  category: string;
  titleNl: string;
  bodyNl: string;
  tables: StudyTableCell[][][];
  audioUrls: string[];
  images: string[];
}

export interface ReadingParagraphItem {
  serto: string;
  latin: string;
  nl: string;
  audioUrl: string | null;
  audioAltUrl: string | null;
  audioVerified: boolean;
}

export interface ExerciseRowItem {
  cells: string[];
  audioCandidates: string[];
}

export interface LessonExerciseItem {
  id: string;
  lessonId: string | null;
  sourceSection: string;
  exerciseNumber: number;
  instructionNl: string;
  items: ExerciseRowItem[];
}

export interface ReadingTextItem {
  id: string;
  orderIndex: number;
  sourceSection: string;
  titleSuraytLat: string;
  titleSuraytSerto: string;
  titleNl: string;
  paragraphs: ReadingParagraphItem[];
  commentaryNl: string;
  exercises: LessonExerciseItem[];
}

function safeJsonParse<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function normalizeTables(raw: unknown): StudyTableCell[][][] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(Array.isArray).map((table) =>
    table.filter(Array.isArray).map((row) =>
      row.map((cell) => {
        if (cell && typeof cell === "object") {
          const obj = cell as Record<string, unknown>;
          return {
            text: String(obj.text ?? ""),
            audios: Array.isArray(obj.audios) ? obj.audios.map(String) : [],
            highlight: typeof obj.highlight === "string" ? obj.highlight : null,
            imgs: Array.isArray(obj.imgs) ? obj.imgs.map(String) : [],
            colspan: typeof obj.colspan === "number" ? obj.colspan : 1,
            rowspan: typeof obj.rowspan === "number" ? obj.rowspan : 1,
            isHeader: Boolean(obj.is_header ?? obj.isHeader),
          };
        }
        return {
          text: String(cell ?? ""),
          audios: [],
          highlight: null,
          imgs: [],
          colspan: 1,
          rowspan: 1,
          isHeader: false,
        };
      })
    )
  );
}

function normalizeSubSectionItems(
  rawItems: unknown,
  fallbackParas: string[],
  fallbackTables: StudyTableCell[][][]
): GrammarBlockItem[] {
  if (Array.isArray(rawItems) && rawItems.length > 0) {
    const out: GrammarBlockItem[] = [];
    for (const item of rawItems) {
      if (!item || typeof item !== "object") continue;
      const obj = item as Record<string, unknown>;
      if (obj.kind === "paragraph" && typeof obj.text === "string" && obj.text.trim()) {
        out.push({ kind: "paragraph", text: obj.text });
      } else if (obj.kind === "table" && Array.isArray(obj.rows)) {
        const normalized = normalizeTables([obj.rows])[0];
        if (normalized && normalized.length > 0) {
          out.push({ kind: "table", rows: normalized });
        }
      }
    }
    if (out.length > 0) return out;
  }
  return [
    ...fallbackParas.map((text): GrammarBlockItem => ({ kind: "paragraph", text })),
    ...fallbackTables.map((rows): GrammarBlockItem => ({ kind: "table", rows })),
  ];
}

function normalizeSubSections(raw: unknown): GrammarSubSection[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === "object"))
    .map((entry, idx) => {
      const paragraphs = Array.isArray(entry.paragraphs) ? entry.paragraphs.map(String) : [];
      const tables = normalizeTables(entry.tables);
      return {
        id: String(entry.id ?? `sub_${idx + 1}`),
        title: String(entry.title ?? ""),
        sourceRef:
          typeof entry.source_ref === "string"
            ? entry.source_ref
            : typeof entry.sourceRef === "string"
              ? entry.sourceRef
              : null,
        paragraphs,
        tables,
        items: normalizeSubSectionItems(entry.items, paragraphs, tables),
      };
    });
}

function normalizeExerciseItems(raw: unknown): ExerciseRowItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry): entry is Record<string, unknown> =>
      Boolean(entry && typeof entry === "object")
    )
    .map((entry) => ({
      cells: Array.isArray(entry.cells) ? entry.cells.map(String) : [],
      audioCandidates: Array.isArray(entry.audio_candidates)
        ? entry.audio_candidates.map(String)
        : Array.isArray(entry.audioCandidates)
          ? entry.audioCandidates.map(String)
          : [],
    }));
}

function mapGrammarRow(row: GrammarSectionRow): GrammarSectionItem {
  const parsed = safeJsonParse<Record<string, unknown>>(row.blocksJson, {});
  return {
    id: row.id,
    lessonId: row.lessonId ?? null,
    sourceSection: row.sourceSection,
    orderIndex: row.orderIndex,
    titleNl: row.titleNl,
    titleSuraytLat: row.titleSuraytLat,
    titleSuraytSerto: row.titleSuraytSerto,
    summaryNl: row.summaryNl,
    blocks: {
      paragraphs: Array.isArray(parsed.paragraphs) ? parsed.paragraphs.map(String) : [],
      tables: normalizeTables(parsed.tables),
      subSections: normalizeSubSections(parsed.sub_sections ?? parsed.subSections),
    },
  };
}

function mapCultureRow(row: CultureNoteRow): CultureNoteItem {
  const parsedTables = safeJsonParse<unknown>(row.tablesJson, []);
  const parsedAudios = safeJsonParse<unknown>(row.audioUrlsJson, []);
  const parsedImages = safeJsonParse<unknown>(row.imagesJson, []);
  return {
    id: row.id,
    lessonId: row.lessonId ?? null,
    sourceSection: row.sourceSection,
    category: row.category,
    titleNl: row.titleNl,
    bodyNl: row.bodyNl,
    tables: normalizeTables(parsedTables),
    audioUrls: Array.isArray(parsedAudios) ? parsedAudios.map(String) : [],
    images: Array.isArray(parsedImages) ? parsedImages.map(String) : [],
  };
}

function mapExerciseRow(row: LessonExerciseRow): LessonExerciseItem {
  const parsedItems = safeJsonParse<unknown>(row.itemsJson, []);
  return {
    id: row.id,
    lessonId: row.lessonId ?? null,
    sourceSection: row.sourceSection,
    exerciseNumber: row.exerciseNumber,
    instructionNl: row.instructionNl,
    items: normalizeExerciseItems(parsedItems),
  };
}

function mapReadingRow(row: ReadingTextRow): ReadingTextItem {
  const rawParagraphs = safeJsonParse<unknown[]>(row.paragraphsJson, []);
  const paragraphs: ReadingParagraphItem[] = Array.isArray(rawParagraphs)
    ? rawParagraphs
        .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === "object"))
        .map((p) => ({
          serto: String(p.serto ?? ""),
          latin: String(p.latin ?? ""),
          nl: String(p.nl ?? ""),
          audioUrl: typeof p.audio_url === "string" ? p.audio_url : null,
          audioAltUrl: typeof p.audio_alt_url === "string" ? p.audio_alt_url : null,
          audioVerified: Boolean(p.audio_verified),
        }))
    : [];

  const rawExercises = safeJsonParse<unknown[]>(row.exercisesJson, []);
  const exercises: LessonExerciseItem[] = Array.isArray(rawExercises)
    ? rawExercises
        .filter((ex): ex is Record<string, unknown> => Boolean(ex && typeof ex === "object"))
        .map((ex, idx) => ({
          id: String(ex.id ?? `${row.id}_ex_${idx + 1}`),
          lessonId: typeof ex.lesson_id === "string" ? ex.lesson_id : null,
          sourceSection: String(ex.source_section ?? row.sourceSection),
          exerciseNumber: Number(ex.exercise_number ?? idx + 1),
          instructionNl: String(ex.instruction_nl ?? `Oefening ${idx + 1}`),
          items: normalizeExerciseItems(ex.items),
        }))
    : [];

  return {
    id: row.id,
    orderIndex: row.orderIndex,
    sourceSection: row.sourceSection,
    titleSuraytLat: row.titleSuraytLat,
    titleSuraytSerto: row.titleSuraytSerto,
    titleNl: row.titleNl,
    paragraphs,
    commentaryNl: row.commentaryNl,
    exercises,
  };
}

/**
 * Drizzle ORM repository for Schema v2 study content: grammar sections, culture notes,
 * Qëryono reading texts, structured lesson exercises, and Surcofo verb conjugations.
 */
export class StudyContentRepository extends BaseRepository {
  public getGrammarByLessonId(lessonId: string): GrammarSectionItem[] {
    const rows = this.db
      .select()
      .from(grammarSections)
      .where(eq(grammarSections.lessonId, lessonId))
      .orderBy(asc(grammarSections.orderIndex))
      .all();
    return rows.map(mapGrammarRow);
  }

  public getAllGrammarSections(): GrammarSectionItem[] {
    const rows = this.db
      .select()
      .from(grammarSections)
      .orderBy(asc(grammarSections.sourceSection), asc(grammarSections.orderIndex))
      .all();
    return rows.map(mapGrammarRow);
  }

  public getSurcofoSections(): GrammarSectionItem[] {
    const rows = this.db
      .select()
      .from(grammarSections)
      .where(like(grammarSections.sourceSection, "4.%"))
      .all();
    const parseMinor = (sec: string): number => {
      const parts = sec.split(".");
      const n = Number.parseInt(parts[1] ?? "0", 10);
      return Number.isFinite(n) ? n : 999;
    };
    return rows
      .map(mapGrammarRow)
      .sort((a, b) => parseMinor(a.sourceSection) - parseMinor(b.sourceSection));
  }

  public getGrammarSectionById(id: string): GrammarSectionItem | null {
    const row = this.db.select().from(grammarSections).where(eq(grammarSections.id, id)).get();
    return row ? mapGrammarRow(row) : null;
  }

  public getCultureByLessonId(lessonId: string): CultureNoteItem[] {
    const rows = this.db
      .select()
      .from(cultureNotes)
      .where(eq(cultureNotes.lessonId, lessonId))
      .orderBy(asc(cultureNotes.sourceSection))
      .all();
    return rows.map(mapCultureRow);
  }

  public getAllCultureNotes(): CultureNoteItem[] {
    const rows = this.db.select().from(cultureNotes).orderBy(asc(cultureNotes.sourceSection)).all();
    return rows.map(mapCultureRow);
  }

  public getAllReadingTexts(): ReadingTextItem[] {
    const rows = this.db.select().from(readingTexts).orderBy(asc(readingTexts.orderIndex)).all();
    return rows.map(mapReadingRow);
  }

  public getReadingTextById(id: string): ReadingTextItem | null {
    const row = this.db.select().from(readingTexts).where(eq(readingTexts.id, id)).get();
    return row ? mapReadingRow(row) : null;
  }

  public getExercisesByLessonId(lessonId: string): LessonExerciseItem[] {
    const rows = this.db
      .select()
      .from(lessonExercises)
      .where(eq(lessonExercises.lessonId, lessonId))
      .orderBy(asc(lessonExercises.sourceSection), asc(lessonExercises.exerciseNumber))
      .all();
    return rows.map(mapExerciseRow);
  }

  public getVerbConjugationsByWordId(wordId: string): VerbConjugationRow[] {
    return this.db
      .select()
      .from(verbConjugations)
      .where(eq(verbConjugations.wordId, wordId))
      .orderBy(asc(verbConjugations.id))
      .all();
  }

  public getWordIdsWithConjugations(): Set<string> {
    const rows = this.db.select({ wordId: verbConjugations.wordId }).from(verbConjugations).all();
    return new Set(rows.map((r) => r.wordId));
  }

  public recordAlphabetQuizScore(scorePct: number): number {
    const clamped = Math.max(0, Math.min(100, Math.round(scorePct)));
    const existing = this.db
      .select()
      .from(studyMilestones)
      .where(eq(studyMilestones.key, "alphabet_quiz"))
      .get();
    const nextBest = Math.max(existing?.bestScore ?? 0, clamped);
    const nowMs = Date.now();
    this.db
      .insert(studyMilestones)
      .values({
        key: "alphabet_quiz",
        status: "completed",
        bestScore: nextBest,
        completedAt: nowMs,
      })
      .onConflictDoUpdate({
        target: studyMilestones.key,
        set: {
          status: "completed",
          bestScore: nextBest,
          completedAt: nowMs,
        },
      })
      .run();
    return nextBest;
  }

  public getAlphabetQuizBestScore(): number | null {
    const row = this.db
      .select({ bestScore: studyMilestones.bestScore })
      .from(studyMilestones)
      .where(eq(studyMilestones.key, "alphabet_quiz"))
      .get();
    return row?.bestScore ?? null;
  }

  public toggleReadingCompleted(readingId: string): boolean {
    const key = `reading_${readingId}`;
    const existing = this.db
      .select()
      .from(studyMilestones)
      .where(eq(studyMilestones.key, key))
      .get();
    if (existing) {
      this.db.delete(studyMilestones).where(eq(studyMilestones.key, key)).run();
      return false;
    }
    this.db
      .insert(studyMilestones)
      .values({
        key,
        status: "completed",
        bestScore: 100,
        completedAt: Date.now(),
      })
      .run();
    return true;
  }

  public getCompletedReadingIds(): Set<string> {
    const rows = this.db
      .select({ key: studyMilestones.key })
      .from(studyMilestones)
      .where(like(studyMilestones.key, "reading_%"))
      .all();
    return new Set(rows.map((r) => r.key.replace(/^reading_/, "")));
  }

  public recordScriptLessonCompletion(
    lessonId: string,
    scorePct: number,
    passThresholdPct = 80
  ): { passed: boolean; bestScore: number } {
    const key = `script_lesson_${lessonId}`;
    const clamped = Math.max(0, Math.min(100, Math.round(scorePct)));
    const existing = this.db
      .select()
      .from(studyMilestones)
      .where(eq(studyMilestones.key, key))
      .get();

    const nextBest = Math.max(existing?.bestScore ?? 0, clamped);
    const alreadyCompleted = existing?.status === "completed";
    const passed = alreadyCompleted || clamped >= passThresholdPct;
    const nextStatus: StudyMilestoneStatus = passed ? "completed" : "in_progress";
    const nowMs = Date.now();

    this.db
      .insert(studyMilestones)
      .values({
        key,
        status: nextStatus,
        bestScore: nextBest,
        completedAt: nowMs,
      })
      .onConflictDoUpdate({
        target: studyMilestones.key,
        set: {
          status: nextStatus,
          bestScore: nextBest,
          completedAt: nowMs,
        },
      })
      .run();

    return { passed, bestScore: nextBest };
  }

  public getScriptLessonProgress(): Record<string, ScriptLessonProgressEntry> {
    const rows = this.db
      .select({
        key: studyMilestones.key,
        status: studyMilestones.status,
        bestScore: studyMilestones.bestScore,
      })
      .from(studyMilestones)
      .where(like(studyMilestones.key, "script_lesson_%"))
      .all();

    const result: Record<string, ScriptLessonProgressEntry> = {};
    for (const row of rows) {
      const lessonId = row.key.replace(/^script_lesson_/, "");
      result[lessonId] = {
        status: row.status,
        bestScore: row.bestScore ?? 0,
      };
    }
    return result;
  }

  public isScriptPhaseSkipped(): boolean {
    const row = this.db
      .select({ key: studyMilestones.key })
      .from(studyMilestones)
      .where(eq(studyMilestones.key, "script_phase_skipped"))
      .get();
    return Boolean(row);
  }

  public setScriptPhaseSkipped(skipped: boolean): void {
    const key = "script_phase_skipped";
    if (!skipped) {
      this.db.delete(studyMilestones).where(eq(studyMilestones.key, key)).run();
      return;
    }
    const nowMs = Date.now();
    this.db
      .insert(studyMilestones)
      .values({
        key,
        status: "completed",
        bestScore: 100,
        completedAt: nowMs,
      })
      .onConflictDoUpdate({
        target: studyMilestones.key,
        set: {
          status: "completed",
          completedAt: nowMs,
        },
      })
      .run();
  }
}
