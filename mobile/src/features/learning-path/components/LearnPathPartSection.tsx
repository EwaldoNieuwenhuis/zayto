import React, { useCallback, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ChevronUp } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { LessonWithProgress } from "../../../core/db/repositories";
import { ChapterLockInfo } from "../../../engine/learningProgress";
import { useSuryoyeTheme } from "../../../theme/colors";
import { SURAYT_FONTS } from "../../../theme/typography";
import {
  buildPartMilestoneSubtitle,
  CurriculumPartSummary,
  shouldCollapsePartByDefault,
} from "../engine/learnPathLayoutModel";
import { CompletedPartAnchorCard } from "./CompletedPartAnchorCard";
import { LearnPathPhaseSection } from "./LearnPathPhaseSection";

interface LearnPathPartSectionProps {
  part: CurriculumPartSummary;
  chapterLocks: Record<string, ChapterLockInfo>;
  activeLessonId: string | null;
  activePhaseExamKey: string | null;
  isScriptGateActive: boolean;
  onTapChapter: (lesson: LessonWithProgress) => void;
  onTapPhaseExam: (
    phaseExamKey: string,
    isPhaseExamUnlocked: boolean,
    lockMessageNl: string | null,
    needsRemediation: boolean,
    lastPhaseLessonId: string
  ) => void;
  onMeasurePartLayout?: (partNumber: 2 | 3, y: number) => void;
  onMeasureActiveInPart?: (partNumber: 2 | 3, yRelativeToPart: number, height: number) => void;
}

/**
 * Renders a full curriculum part (Part 2: Basiscursus or Part 3: Verdieping).
 * Automatically collapses completed parts into a uniform CompletedPartAnchorCard
 * with milestone metrics, matching Part 1's behavior.
 */
export const LearnPathPartSection: React.FC<LearnPathPartSectionProps> = ({
  part,
  chapterLocks,
  activeLessonId,
  activePhaseExamKey,
  isScriptGateActive,
  onTapChapter,
  onTapPhaseExam,
  onMeasurePartLayout,
  onMeasureActiveInPart,
}) => {
  const theme = useSuryoyeTheme();
  const isAnchorByDefault = shouldCollapsePartByDefault(part);
  const [manualExpanded, setManualExpanded] = useState(false);

  const phaseYMapRef = useRef<Record<number, number>>({});
  const activeRowRef = useRef<{ phaseId: number; y: number; height: number } | null>(null);

  const emitActivePosition = useCallback(() => {
    const active = activeRowRef.current;
    if (!active) return;
    const phaseY = phaseYMapRef.current[active.phaseId];
    if (typeof phaseY !== "number") return;
    onMeasureActiveInPart?.(part.partNumber, phaseY + active.y, active.height);
  }, [onMeasureActiveInPart, part.partNumber]);

  const handleMeasurePhase = useCallback(
    (phaseId: number, y: number) => {
      phaseYMapRef.current[phaseId] = y;
      emitActivePosition();
    },
    [emitActivePosition]
  );

  const handleMeasureActiveRow = useCallback(
    (phaseId: number, y: number, height: number) => {
      activeRowRef.current = { phaseId, y, height };
      emitActivePosition();
    },
    [emitActivePosition]
  );

  const isExpanded = !isAnchorByDefault || manualExpanded;

  if (!isExpanded) {
    return (
      <View onLayout={(e) => onMeasurePartLayout?.(part.partNumber, e.nativeEvent.layout.y)}>
        <CompletedPartAnchorCard
          titleNl={`${part.titleNl} (Deel ${part.partNumber})`}
          subtitleNl={buildPartMilestoneSubtitle(part)}
          onExpand={() => setManualExpanded(true)}
        />
      </View>
    );
  }

  return (
    <View
      style={styles.partWrap}
      onLayout={(e) => onMeasurePartLayout?.(part.partNumber, e.nativeEvent.layout.y)}
    >
      <View style={styles.partHeaderRow}>
        <Text style={[styles.partHeader, { color: theme.primary }]}>{part.headerNl}</Text>
        {isAnchorByDefault && (
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              setManualExpanded(false);
            }}
            hitSlop={8}
            style={styles.collapseBtn}
          >
            <Text style={[styles.collapseBtnText, { color: theme.textSecondary }]}>Inklappen</Text>
            <ChevronUp size={14} color={theme.textSecondary} />
          </Pressable>
        )}
      </View>

      {part.phases.map((phaseSummary) => (
        <LearnPathPhaseSection
          key={phaseSummary.phase.id}
          phaseSummary={phaseSummary}
          chapterLocks={chapterLocks}
          activeLessonId={activeLessonId}
          activePhaseExamKey={activePhaseExamKey}
          isScriptGateActive={isScriptGateActive}
          onTapChapter={onTapChapter}
          onTapPhaseExam={onTapPhaseExam}
          onMeasurePhaseLayout={handleMeasurePhase}
          onMeasureActiveRow={handleMeasureActiveRow}
        />
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  partWrap: {
    marginBottom: 8,
  },
  partHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
    paddingLeft: 4,
  },
  partHeader: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 11,
    letterSpacing: 1.4,
  },
  collapseBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  collapseBtnText: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 12,
  },
});
