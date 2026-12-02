import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  ClipboardCheck,
  Clock,
  Layers,
  Lock,
  RotateCcw,
} from "lucide-react-native";
import { useSuryoyeTheme } from "../../../theme/colors";
import { padSertoText, SURAYT_FONTS } from "../../../theme/typography";
import { DualScriptText } from "../../../components/typography/DualScriptText";
import { LearningNextAction } from "../../../engine/learningProgress";
import {
  estimateRoundMinutes,
  getDisplayPhaseNumber,
  getLessonRoundMeta,
  getShortLessonTitle,
} from "../../../engine/learningPathMeta";
import { LessonWithProgress } from "../../../core/db/repositories";
import { ScriptLessonId } from "../../alphabet/engine/scriptCurriculum";

interface DashboardHeroCardProps {
  action: LearningNextAction;
  onOpenLesson: (lessonId: string, query?: string) => void;
  onOpenExam: (examKey: string) => void;
  onOpenReview: () => void;
  onOpenScriptLesson: (lessonId: ScriptLessonId) => void;
}

function formatRemaining(sec: number): string {
  const clamped = Math.max(0, Math.floor(sec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

export const DashboardHeroCard: React.FC<DashboardHeroCardProps> = ({
  action,
  onOpenLesson,
  onOpenExam,
  onOpenReview,
  onOpenScriptLesson,
}) => {
  const theme = useSuryoyeTheme();

  const renderSecondaryLessonLink = (
    secondaryLesson: LessonWithProgress | null,
    darkInk = false,
    lockNoteNl: string | null = null
  ) => {
    if (!secondaryLesson) {
      if (!lockNoteNl) return null;
      return (
        <View
          style={[
            styles.secondaryEscapeRow,
            {
              borderTopColor: darkInk ? "rgba(35, 31, 28, 0.16)" : "rgba(255, 255, 255, 0.2)",
            },
          ]}
        >
          <View style={styles.kickerRow}>
            <Lock size={12} color={darkInk ? "#231F1C" : "rgba(255, 255, 255, 0.82)"} />
            <Text
              style={[
                styles.secondaryEscapeText,
                { color: darkInk ? "rgba(35, 31, 28, 0.84)" : "rgba(255, 255, 255, 0.86)" },
              ]}
              numberOfLines={2}
            >
              {lockNoteNl}
            </Text>
          </View>
        </View>
      );
    }
    const shortTitle = getShortLessonTitle(secondaryLesson.orderIndex, secondaryLesson.titleNl);
    return (
      <Pressable
        onPress={() => onOpenLesson(secondaryLesson.id)}
        hitSlop={6}
        style={({ pressed }) => [
          styles.secondaryEscapeRow,
          {
            borderTopColor: darkInk ? "rgba(35, 31, 28, 0.16)" : "rgba(255, 255, 255, 0.2)",
            opacity: pressed ? 0.72 : 1,
          },
        ]}
      >
        <Text
          style={[
            styles.secondaryEscapeText,
            { color: darkInk ? "rgba(35, 31, 28, 0.84)" : "rgba(255, 255, 255, 0.86)" },
          ]}
          numberOfLines={1}
        >
          Of ga alvast verder met {shortTitle}
        </Text>
        <ArrowRight size={13} color={darkInk ? "#231F1C" : "rgba(255, 255, 255, 0.9)"} />
      </Pressable>
    );
  };

  switch (action.kind) {
    case "resume_exam":
      return (
        <View style={[styles.heroCard, { backgroundColor: theme.error, shadowColor: theme.error }]}>
          <Pressable
            onPress={() => onOpenExam(action.session.examKey)}
            style={({ pressed }) => ({ opacity: pressed ? 0.94 : 1 })}
          >
            <View style={styles.heroTopRow}>
              <View style={styles.kickerRow}>
                <Clock size={13} color="#FFFFFF" />
                <Text style={styles.heroKicker}>TOETS LOOPT</Text>
              </View>
              <View style={styles.heroPill}>
                <Text style={styles.heroPillText}>{formatRemaining(action.remainingSec)} over</Text>
              </View>
            </View>

            <Text style={styles.heroMainTitle} numberOfLines={2}>
              {action.titleNl}
            </Text>
            <Text style={styles.heroSubText} numberOfLines={1}>
              {action.subtitleNl} (vraag {action.session.currentIndex + 1} van{" "}
              {action.session.totalQuestions})
            </Text>

            <View style={styles.heroFooterRow}>
              <Text style={styles.heroHint} numberOfLines={1}>
                De klok loopt door
              </Text>
              <View style={styles.heroCtaBtn}>
                <Text style={[styles.heroCtaText, { color: theme.error }]}>Hervat toets</Text>
                <ArrowRight size={15} color={theme.error} />
              </View>
            </View>
          </Pressable>
        </View>
      );

    case "expired_exam":
      return (
        <View
          style={[
            styles.heroCard,
            { backgroundColor: theme.terracotta, shadowColor: theme.terracotta },
          ]}
        >
          <Pressable
            onPress={() => onOpenExam(action.session.examKey)}
            style={({ pressed }) => ({ opacity: pressed ? 0.94 : 1 })}
          >
            <View style={styles.heroTopRow}>
              <View style={styles.kickerRow}>
                <AlertTriangle size={13} color="#FFFFFF" />
                <Text style={styles.heroKicker}>TOETS VERLOPEN</Text>
              </View>
            </View>

            <Text style={styles.heroMainTitle} numberOfLines={2}>
              {action.titleNl}
            </Text>
            <Text style={styles.heroSubText} numberOfLines={2}>
              De tijd is verlopen. Bekijk je uitslag en aandachtspunten.
            </Text>

            <View style={styles.heroFooterRow}>
              <Text style={styles.heroHint} numberOfLines={1}>
                {action.subtitleNl}
              </Text>
              <View style={styles.heroCtaBtn}>
                <Text style={[styles.heroCtaText, { color: theme.terracotta }]}>
                  Bekijk uitslag
                </Text>
                <ArrowRight size={15} color={theme.terracotta} />
              </View>
            </View>
          </Pressable>
        </View>
      );

    case "script_lesson": {
      const { lesson, completedCount, totalCount } = action;
      const extraCount = Math.max(0, lesson.previewTotalCount - lesson.previewPairs.length);

      return (
        <Pressable
          onPress={() => onOpenScriptLesson(lesson.id)}
          style={({ pressed }) => [
            styles.heroCard,
            {
              backgroundColor: theme.primary,
              shadowColor: theme.primary,
              opacity: pressed ? 0.94 : 1,
              transform: [{ scale: pressed ? 0.985 : 1 }],
            },
          ]}
        >
          <View style={styles.heroTopRow}>
            <Text style={styles.heroKicker}>
              LES {lesson.order} VAN {totalCount}
            </Text>
            <View style={styles.heroPill}>
              <Text style={styles.heroPillText}>Fase 1: Het Schrift</Text>
            </View>
          </View>

          <View style={styles.scriptTilesRow}>
            {lesson.previewPairs.map((pair) => (
              <View key={`${lesson.id}_${pair.serto}`} style={styles.scriptPreviewTile}>
                <Text style={styles.scriptPreviewGlyph}>{padSertoText(pair.serto)}</Text>
                <Text style={styles.scriptPreviewSound}>{pair.sound}</Text>
              </View>
            ))}
            {extraCount > 0 && (
              <View style={styles.scriptPreviewMore}>
                <Text style={styles.scriptPreviewMoreText}>+{extraCount}</Text>
              </View>
            )}
          </View>

          <Text style={styles.scriptHeroTitle} numberOfLines={1}>
            {lesson.dashboardTitleNl}
          </Text>
          <Text style={styles.scriptHeroActivity} numberOfLines={1}>
            {lesson.shortActivityNl}
          </Text>

          <View style={styles.heroCtaFull}>
            <Text style={[styles.heroCtaText, { color: theme.primary }]}>
              {completedCount > 0 ? `Ga verder met les ${lesson.order}` : `Start les ${lesson.order}`}
            </Text>
            <ArrowRight size={16} color={theme.primary} />
          </View>
        </Pressable>
      );
    }

    case "script_phase_exam": {
      const darkInk = "#231F1C";
      const isRem = action.needsRemediation;
      return (
        <View
          style={[
            styles.heroCard,
            {
              backgroundColor: isRem ? theme.terracotta : theme.saffron,
              shadowColor: isRem ? theme.terracotta : theme.saffron,
            },
          ]}
        >
          <Pressable
            onPress={() => onOpenExam(action.examKey)}
            style={({ pressed }) => ({ opacity: pressed ? 0.94 : 1 })}
          >
            <View style={styles.heroTopRow}>
              <View style={styles.kickerRow}>
                {isRem ? <Lock size={13} color="#FFFFFF" /> : <Award size={13} color={darkInk} />}
                <Text style={[styles.heroKicker, { color: isRem ? "#FFFFFF" : darkInk }]}>
                  {isRem ? "HERKANSING VEREIST" : "FASETOETS 1 KLAAR"}
                </Text>
              </View>
              <View
                style={[
                  styles.heroPill,
                  { backgroundColor: isRem ? "rgba(255,255,255,0.22)" : "rgba(35,31,28,0.12)" },
                ]}
              >
                <Text style={[styles.heroPillText, { color: isRem ? "#FFFFFF" : darkInk }]}>
                  {isRem ? "5 fouten" : "20 vragen"}
                </Text>
              </View>
            </View>

            <Text style={[styles.heroMainTitle, { color: isRem ? "#FFFFFF" : darkInk }]}>
              Fasetoets 1: Het Schrift
            </Text>
            <Text
              style={[
                styles.heroSubText,
                { color: isRem ? "rgba(255,255,255,0.9)" : "rgba(35,31,28,0.8)" },
              ]}
            >
              {isRem
                ? "Oefen eerst je gemiste tekens om Fasetoets 1 opnieuw te doen."
                : "Bewijs je schriftbeheersing op 4 pijlers en ontgrendel Deel 2."}
            </Text>

            <View style={styles.heroFooterRow}>
              <Text
                style={[
                  styles.heroHint,
                  { color: isRem ? "rgba(255,255,255,0.84)" : "rgba(35,31,28,0.72)" },
                ]}
              >
                Min. 80% totaal, 60% per pijler
              </Text>
              <View
                style={[styles.heroCtaBtn, { backgroundColor: isRem ? "#FFFFFF" : darkInk }]}
              >
                <Text
                  style={[styles.heroCtaText, { color: isRem ? theme.terracotta : "#FAF6F0" }]}
                >
                  {isRem ? "Fouten oefenen" : "Start toets"}
                </Text>
                <ArrowRight size={15} color={isRem ? theme.terracotta : "#FAF6F0"} />
              </View>
            </View>
          </Pressable>
        </View>
      );
    }

    case "phase_exam": {
      const darkInk = "#231F1C";
      const displayPhaseNum = getDisplayPhaseNumber(action.phase.id);
      const targetRoute = action.needsRemediation
        ? () =>
            onOpenLesson(
              action.remediationTargetLessonId,
              `mode=remediation&examKey=${encodeURIComponent(action.examKey)}`
            )
        : () => onOpenExam(action.examKey);

      return (
        <View
          style={[styles.heroCard, { backgroundColor: theme.saffron, shadowColor: theme.saffron }]}
        >
          <Pressable
            onPress={targetRoute}
            style={({ pressed }) => ({ opacity: pressed ? 0.94 : 1 })}
          >
            <View style={styles.heroTopRow}>
              <View style={styles.kickerRow}>
                <Award size={14} color={darkInk} />
                <Text style={[styles.heroKicker, { color: "rgba(35, 31, 28, 0.8)" }]}>
                  {action.needsRemediation
                    ? `FASETOETS ${displayPhaseNum}: FOUTEN OEFENEN`
                    : `FASETOETS ${displayPhaseNum} KLAAR`}
                </Text>
              </View>
              <View style={[styles.heroPill, { backgroundColor: "rgba(35, 31, 28, 0.14)" }]}>
                <Text style={[styles.heroPillText, { color: darkInk }]}>
                  {action.phase.cefrLabel}
                </Text>
              </View>
            </View>

            <Text style={[styles.heroMainTitle, { color: darkInk }]} numberOfLines={2}>
              Fase {displayPhaseNum}: {action.phase.title}
            </Text>
            <Text
              style={[styles.heroSubText, { color: "rgba(35, 31, 28, 0.82)" }]}
              numberOfLines={2}
            >
              {action.needsRemediation
                ? "Rond 5 fouten af om de fasetoets opnieuw vrij te spelen."
                : action.phase.promise}
            </Text>

            <View style={styles.heroFooterRow}>
              <Text
                style={[styles.heroHint, { color: "rgba(35, 31, 28, 0.78)" }]}
                numberOfLines={1}
              >
                {action.needsRemediation ? "5 gerichte vragen" : "20 vragen (min. 80%)"}
              </Text>
              <View style={[styles.heroCtaBtn, { backgroundColor: darkInk }]}>
                <Text style={[styles.heroCtaText, { color: "#FAF6F0" }]}>
                  {action.needsRemediation ? "Oefen fouten" : "Start Fasetoets"}
                </Text>
                <ArrowRight size={15} color="#FAF6F0" />
              </View>
            </View>
          </Pressable>

          {renderSecondaryLessonLink(action.secondaryLesson, true)}
        </View>
      );
    }

    case "remediate_exam": {
      const { lesson, examKey } = action;
      return (
        <View
          style={[
            styles.heroCard,
            { backgroundColor: theme.terracotta, shadowColor: theme.terracotta },
          ]}
        >
          <Pressable
            onPress={() =>
              onOpenLesson(lesson.id, `mode=remediation&examKey=${encodeURIComponent(examKey)}`)
            }
            style={({ pressed }) => ({ opacity: pressed ? 0.94 : 1 })}
          >
            <View style={styles.heroTopRow}>
              <View style={styles.kickerRow}>
                <Lock size={13} color="#FFFFFF" />
                <Text style={styles.heroKicker}>FOUTEN OEFENEN</Text>
              </View>
              <View style={styles.heroPill}>
                <Text style={styles.heroPillText}>{lesson.cefrLevel}</Text>
              </View>
            </View>

            <DualScriptText
              serto={lesson.titleSuraytSerto}
              latin={lesson.titleSuraytLat}
              variant="xl"
              bold
              color="#FFFFFF"
              subtitleColor="rgba(255, 255, 255, 0.82)"
            />

            <Text style={styles.heroTitleNl} numberOfLines={1}>
              {lesson.titleNl}
            </Text>

            <View style={styles.recoveryStepsRow}>
              <View style={styles.recoveryStepActive}>
                <Text style={[styles.recoveryStepNum, { color: theme.terracotta }]}>1</Text>
              </View>
              <Text style={styles.recoveryStepLabel} numberOfLines={1}>
                5 fouten oefenen
              </Text>
              <ArrowRight size={12} color="rgba(255, 255, 255, 0.65)" />
              <View style={styles.recoveryStepLocked}>
                <Text style={styles.recoveryStepLockedNum}>2</Text>
              </View>
              <Text style={styles.recoveryStepMuted} numberOfLines={1}>
                Herkansing
              </Text>
            </View>

            <View style={styles.heroFooterRow}>
              <Text style={styles.heroHint} numberOfLines={1}>
                Speel je toets weer vrij
              </Text>
              <View style={styles.heroCtaBtn}>
                <Text style={[styles.heroCtaText, { color: theme.terracotta }]}>Oefen fouten</Text>
                <ArrowRight size={15} color={theme.terracotta} />
              </View>
            </View>
          </Pressable>

          {renderSecondaryLessonLink(action.secondaryLesson, false, action.lockNoteNl)}
        </View>
      );
    }

    case "chapter_exam": {
      const { lesson, examKey } = action;
      return (
        <View
          style={[styles.heroCard, { backgroundColor: theme.primary, shadowColor: theme.primary }]}
        >
          <Pressable
            onPress={() => onOpenExam(examKey)}
            style={({ pressed }) => ({ opacity: pressed ? 0.94 : 1 })}
          >
            <View style={styles.heroTopRow}>
              <View style={styles.kickerRow}>
                <ClipboardCheck size={14} color="#FFFFFF" />
                <Text style={styles.heroKicker}>HOOFDSTUKTOETS KLAAR</Text>
              </View>
              <View style={styles.heroPill}>
                <Text style={styles.heroPillText}>{lesson.cefrLevel}</Text>
              </View>
            </View>

            <DualScriptText
              serto={lesson.titleSuraytSerto}
              latin={lesson.titleSuraytLat}
              variant="xl"
              bold
              color="#FFFFFF"
              subtitleColor="rgba(255, 255, 255, 0.8)"
            />

            <Text style={styles.heroTitleNl} numberOfLines={1}>
              {lesson.titleNl}
            </Text>

            <View style={styles.heroFooterRowSpaced}>
              <Text style={styles.heroHint} numberOfLines={1}>
                12 vragen (min. 80% nodig)
              </Text>
              <View style={styles.heroCtaBtn}>
                <Text style={[styles.heroCtaText, { color: theme.primary }]}>Start Toets</Text>
                <ArrowRight size={15} color={theme.primary} />
              </View>
            </View>
          </Pressable>

          {renderSecondaryLessonLink(action.secondaryLesson, false, action.lockNoteNl)}
        </View>
      );
    }

    case "lesson": {
      const { lesson } = action;
      const roundMeta = getLessonRoundMeta(lesson.learnedWords, lesson.totalWords, 4);
      const shortTitle = getShortLessonTitle(lesson.orderIndex, lesson.titleNl);
      const estMinutes = estimateRoundMinutes(lesson.totalWords, lesson.learnedWords, 4);

      return (
        <Pressable
          onPress={() => onOpenLesson(lesson.id)}
          style={({ pressed }) => [
            styles.heroCard,
            {
              backgroundColor: theme.primary,
              shadowColor: theme.primary,
              opacity: pressed ? 0.94 : 1,
              transform: [{ scale: pressed ? 0.985 : 1 }],
            },
          ]}
        >
          <View style={styles.heroTopRow}>
            <Text style={styles.heroKicker}>
              {lesson.learnedWords > 0 ? "GA VERDER" : "VOLGENDE LES"}
            </Text>
            <View style={styles.heroPill}>
              <Text style={styles.heroPillText}>{lesson.cefrLevel}</Text>
            </View>
          </View>

          <DualScriptText
            serto={lesson.titleSuraytSerto}
            latin={lesson.titleSuraytLat}
            variant="xl"
            bold
            color="#FFFFFF"
            subtitleColor="rgba(255, 255, 255, 0.8)"
          />

          <Text style={styles.heroTitleNl} numberOfLines={1}>
            Les {lesson.orderIndex}: {shortTitle}
          </Text>

          <View style={styles.heroProgressWrap}>
            <View style={styles.heroProgressTrack}>
              <View style={[styles.heroProgressFill, { width: `${lesson.progressPercent}%` }]} />
            </View>
            <View style={styles.heroProgressMetaRow}>
              <Text style={styles.heroProgressMeta}>
                Ronde {roundMeta.currentRound} van {roundMeta.totalRounds}
              </Text>
              <View style={styles.heroProgressDuration}>
                <Clock size={11} color="rgba(255, 255, 255, 0.85)" />
                <Text style={styles.heroProgressMeta}>± {estMinutes} min</Text>
              </View>
            </View>
          </View>

          <View style={styles.heroFooterRow}>
            <Text style={styles.heroHint} numberOfLines={1}>
              {lesson.learnedWords > 0
                ? `${lesson.learnedWords} van ${lesson.totalWords} woorden`
                : `${lesson.totalWords} nieuwe woorden`}
            </Text>
            <View style={styles.heroCtaBtn}>
              <Text style={[styles.heroCtaText, { color: theme.primary }]}>
                {lesson.learnedWords > 0 ? "Ga verder" : "Start Les"}
              </Text>
              <ArrowRight size={15} color={theme.primary} />
            </View>
          </View>
        </Pressable>
      );
    }

    case "completed": {
      const refreshTitle = action.refreshLesson
        ? getShortLessonTitle(action.refreshLesson.orderIndex, action.refreshLesson.titleNl)
        : null;

      return (
        <View style={[styles.heroCard, { backgroundColor: theme.olive, shadowColor: theme.olive }]}>
          <Pressable
            onPress={onOpenReview}
            style={({ pressed }) => ({ opacity: pressed ? 0.94 : 1 })}
          >
            <View style={styles.heroTopRow}>
              <View style={styles.kickerRow}>
                <Award size={14} color="#FFFFFF" />
                <Text style={styles.heroKicker}>CURSUS VOLTOOID</Text>
              </View>
              <View style={styles.heroPill}>
                <Text style={styles.heroPillText}>
                  {action.passedChapters}/{action.totalChapters}
                </Text>
              </View>
            </View>

            <Text style={styles.heroMainTitle}>Alle hoofdstukken gehaald</Text>
            <Text style={styles.heroSubText} numberOfLines={2}>
              {action.passedPhases}/{action.totalPhases} fasetoetsen behaald. Houd je Surayt scherp
              met gespreide herhaling.
            </Text>

            <View style={styles.heroFooterRow}>
              <Text style={styles.heroHint} numberOfLines={1}>
                Blijf op niveau
              </Text>
              <View style={styles.heroCtaBtn}>
                <Layers size={14} color={theme.olive} />
                <Text style={[styles.heroCtaText, { color: theme.olive }]}>Oefen flashcards</Text>
              </View>
            </View>
          </Pressable>

          {action.refreshLesson && refreshTitle && (
            <Pressable
              onPress={() => onOpenLesson(action.refreshLesson!.id, "mode=refresh")}
              hitSlop={6}
              style={({ pressed }) => [
                styles.secondaryEscapeRow,
                {
                  borderTopColor: "rgba(255, 255, 255, 0.2)",
                  opacity: pressed ? 0.72 : 1,
                },
              ]}
            >
              <View style={styles.kickerRow}>
                <RotateCcw size={12} color="rgba(255, 255, 255, 0.86)" />
                <Text style={styles.secondaryEscapeText} numberOfLines={1}>
                  Fris {refreshTitle} op
                </Text>
              </View>
              <ArrowRight size={13} color="rgba(255, 255, 255, 0.9)" />
            </Pressable>
          )}
        </View>
      );
    }
  }
};

const styles = StyleSheet.create({
  heroCard: {
    borderRadius: 22,
    padding: 18,
    marginBottom: 14,
    elevation: 4,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 12,
  },
  heroTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
    gap: 8,
  },
  kickerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 1,
  },
  heroKicker: {
    fontFamily: "NotoSans-Bold",
    fontSize: 11,
    letterSpacing: 1.1,
    color: "rgba(255, 255, 255, 0.84)",
    flexShrink: 1,
  },
  heroPill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    flexShrink: 0,
  },
  heroPillText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 12,
    color: "#FFFFFF",
  },
  heroMainTitle: {
    fontFamily: "NotoSans-Bold",
    fontSize: 20,
    color: "#FFFFFF",
    marginTop: 2,
  },
  heroSubText: {
    fontFamily: "NotoSans-Regular",
    fontSize: 13,
    lineHeight: 19,
    color: "rgba(255, 255, 255, 0.86)",
    marginTop: 4,
    marginBottom: 16,
  },
  scriptTilesRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 4,
    marginBottom: 14,
  },
  scriptPreviewTile: {
    minWidth: 48,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: "rgba(255, 255, 255, 0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  scriptPreviewGlyph: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 22,
    lineHeight: 32,
    color: "#FFFFFF",
    paddingHorizontal: 4,
    includeFontPadding: true,
    writingDirection: "rtl",
  },
  scriptPreviewSound: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 11,
    color: "rgba(255, 255, 255, 0.86)",
    marginTop: -2,
  },
  scriptPreviewMore: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: "rgba(255, 255, 255, 0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  scriptPreviewMoreText: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 12,
    color: "rgba(255, 255, 255, 0.88)",
  },
  scriptHeroTitle: {
    fontFamily: "NotoSans-Bold",
    fontSize: 21,
    color: "#FFFFFF",
  },
  scriptHeroActivity: {
    fontFamily: "NotoSans-Regular",
    fontSize: 13,
    color: "rgba(255, 255, 255, 0.86)",
    marginTop: 3,
    marginBottom: 16,
  },
  heroCtaFull: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
    minHeight: 46,
    backgroundColor: "#FFFFFF",
    borderRadius: 999,
    gap: 8,
  },
  heroTitleNl: {
    fontFamily: "NotoSans-Bold",
    fontSize: 16,
    color: "#FFFFFF",
    marginTop: 8,
  },
  heroProgressWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 12,
    marginBottom: 16,
  },
  heroProgressTrack: {
    flex: 1,
    height: 6,
    borderRadius: 999,
    backgroundColor: "rgba(255, 255, 255, 0.25)",
    overflow: "hidden",
  },
  heroProgressFill: {
    height: "100%",
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
  },
  heroProgressMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  heroProgressDuration: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  heroProgressMeta: {
    fontFamily: "NotoSans-Bold",
    fontSize: 11,
    color: "rgba(255, 255, 255, 0.92)",
    flexShrink: 0,
  },
  recoveryStepsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 12,
    marginBottom: 16,
  },
  recoveryStepActive: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  recoveryStepNum: {
    fontFamily: "NotoSans-Bold",
    fontSize: 10,
  },
  recoveryStepLabel: {
    fontFamily: "NotoSans-Bold",
    fontSize: 12,
    color: "#FFFFFF",
    flexShrink: 1,
  },
  recoveryStepLocked: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "rgba(255, 255, 255, 0.22)",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  recoveryStepLockedNum: {
    fontFamily: "NotoSans-Bold",
    fontSize: 10,
    color: "rgba(255, 255, 255, 0.85)",
  },
  recoveryStepMuted: {
    fontFamily: "NotoSans-Regular",
    fontSize: 12,
    color: "rgba(255, 255, 255, 0.76)",
    flexShrink: 1,
  },
  heroFooterRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
  },
  heroFooterRowSpaced: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
    marginTop: 16,
  },
  heroHint: {
    fontFamily: "NotoSans-Regular",
    fontSize: 12,
    color: "rgba(255, 255, 255, 0.8)",
    flex: 1,
    flexShrink: 1,
  },
  heroCtaBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: 999,
    gap: 6,
    flexShrink: 0,
  },
  heroCtaText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 13,
  },
  secondaryEscapeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 14,
    paddingTop: 11,
    borderTopWidth: 1,
    gap: 8,
  },
  secondaryEscapeText: {
    fontFamily: "NotoSans-Regular",
    fontSize: 12,
    color: "rgba(255, 255, 255, 0.86)",
    flexShrink: 1,
  },
});
