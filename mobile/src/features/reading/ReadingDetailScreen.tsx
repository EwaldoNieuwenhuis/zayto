import React, { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Volume2,
} from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { ReadingTextItem, studyContentRepository } from "../../core/db/repositories";
import { suraytAudio } from "../../engine/audio";
import { useSuryoyeTheme } from "../../theme/colors";
import { containsSyriacScript, padSertoText, SURAYT_FONTS } from "../../theme/typography";

type ScriptMode = "both" | "serto" | "latin";

/**
 * Interactive Qëryono story reader with script toggle (Both / Serto / Latin),
 * per-paragraph 1.0x and 0.75x audio playback, collapsible commentary, and exercises.
 */
export default function ReadingDetailScreen() {
  const theme = useSuryoyeTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();

  const story = useMemo<ReadingTextItem | null>(
    () => (id ? studyContentRepository.getReadingTextById(id) : null),
    [id]
  );

  const [scriptMode, setScriptMode] = useState<ScriptMode>("both");
  const [showCommentary, setShowCommentary] = useState(false);
  const [showExercises, setShowExercises] = useState(false);
  const [isCompleted, setIsCompleted] = useState<boolean>(() =>
    id ? studyContentRepository.getCompletedReadingIds().has(id) : false
  );

  const handleToggleCompleted = () => {
    if (!story) return;
    const next = studyContentRepository.toggleReadingCompleted(story.id);
    setIsCompleted(next);
    if (next) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      Haptics.selectionAsync();
    }
  };

  if (!story) {
    return (
      <SafeAreaView
        style={[styles.safeArea, { backgroundColor: theme.background }]}
        edges={["top"]}
      >
        <View style={styles.emptyWrap}>
          <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
            Leestekst niet gevonden.
          </Text>
          <Pressable
            onPress={() => router.back()}
            style={[styles.backPill, { backgroundColor: theme.primary }]}
          >
            <Text style={styles.backPillText}>Terug</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const modeOptions: { key: ScriptMode; label: string }[] = [
    { key: "both", label: "Beide" },
    { key: "serto", label: "Alleen Serto" },
    { key: "latin", label: "Alleen Latijn" },
  ];

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={["top"]}>
      <View style={[styles.topBar, { borderBottomColor: theme.border }]}>
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel="Terug">
          <ArrowLeft size={22} color={theme.textPrimary} />
        </Pressable>
        <View style={styles.headerMeta}>
          <Text style={[styles.kicker, { color: theme.primary }]}>
            QËRYONO {story.sourceSection}
          </Text>
          <Text style={[styles.headerTitle, { color: theme.textPrimary }]} numberOfLines={1}>
            {story.titleNl || story.titleSuraytLat}
          </Text>
        </View>
      </View>

      <View style={styles.modeRow}>
        {modeOptions.map((opt) => {
          const active = scriptMode === opt.key;
          return (
            <Pressable
              key={opt.key}
              onPress={() => {
                Haptics.selectionAsync();
                setScriptMode(opt.key);
              }}
              style={[
                styles.modeBtn,
                {
                  backgroundColor: active ? theme.primary : theme.surfaceElevated,
                  borderColor: active ? theme.primary : theme.border,
                },
              ]}
            >
              <Text style={[styles.modeLabel, { color: active ? "#FFFFFF" : theme.textSecondary }]}>
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 24, 38) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {story.paragraphs.map((para, idx) => {
          const hasAudio = Boolean(para.audioUrl || para.audioAltUrl);
          return (
            <View
              key={`${story.id}_p_${idx}`}
              style={[
                styles.paraCard,
                { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
              ]}
            >
              {(scriptMode === "both" || scriptMode === "serto") && Boolean(para.serto) && (
                <Text style={[styles.paraSerto, { color: theme.textPrimary }]}>
                  {padSertoText(para.serto)}
                </Text>
              )}

              {(scriptMode === "both" || scriptMode === "latin") && Boolean(para.latin) && (
                <Text style={[styles.paraLatin, { color: theme.textSecondary }]}>{para.latin}</Text>
              )}

              {Boolean(para.nl) && (
                <Text style={[styles.paraNl, { color: theme.textMuted }]}>{para.nl}</Text>
              )}

              {hasAudio && (
                <View style={styles.audioRow}>
                  <Pressable
                    onPress={() =>
                      suraytAudio.playPronunciation(
                        `${story.id}_p_${idx}`,
                        para.audioUrl,
                        1.0,
                        para.audioAltUrl
                      )
                    }
                    style={({ pressed }) => [
                      styles.audioBtn,
                      { backgroundColor: theme.primarySoft, opacity: pressed ? 0.78 : 1 },
                    ]}
                  >
                    <Volume2 size={15} color={theme.primary} />
                    <Text style={[styles.audioBtnText, { color: theme.primary }]}>Beluister</Text>
                  </Pressable>
                  <Pressable
                    onPress={() =>
                      suraytAudio.playPronunciation(
                        `${story.id}_p_${idx}`,
                        para.audioUrl,
                        0.75,
                        para.audioAltUrl
                      )
                    }
                    style={({ pressed }) => [
                      styles.slowBtn,
                      {
                        backgroundColor: theme.surface,
                        borderColor: theme.border,
                        opacity: pressed ? 0.78 : 1,
                      },
                    ]}
                  >
                    <Text style={[styles.slowBtnText, { color: theme.textSecondary }]}>0.75x</Text>
                  </Pressable>
                </View>
              )}
            </View>
          );
        })}

        {Boolean(story.commentaryNl) && (
          <View
            style={[
              styles.accordionCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                setShowCommentary((prev) => !prev);
              }}
              style={styles.accordionHeader}
            >
              <Text style={[styles.accordionTitle, { color: theme.textPrimary }]}>
                Toelichting bij het verhaal
              </Text>
              {showCommentary ? (
                <ChevronUp size={18} color={theme.textSecondary} />
              ) : (
                <ChevronDown size={18} color={theme.textSecondary} />
              )}
            </Pressable>
            {showCommentary && (
              <Text style={[styles.commentaryText, { color: theme.textPrimary }]}>
                {story.commentaryNl}
              </Text>
            )}
          </View>
        )}

        {story.exercises.length > 0 && (
          <View
            style={[
              styles.accordionCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                setShowExercises((prev) => !prev);
              }}
              style={styles.accordionHeader}
            >
              <Text style={[styles.accordionTitle, { color: theme.textPrimary }]}>
                Begripsoefeningen ({story.exercises.length})
              </Text>
              {showExercises ? (
                <ChevronUp size={18} color={theme.textSecondary} />
              ) : (
                <ChevronDown size={18} color={theme.textSecondary} />
              )}
            </Pressable>
            {showExercises && (
              <View style={styles.exerciseList}>
                {story.exercises.map((ex) => (
                  <View key={ex.id} style={styles.exerciseBlock}>
                    <Text style={[styles.exerciseHeading, { color: theme.primary }]}>
                      {ex.instructionNl}
                    </Text>
                    {ex.items.map((row, rIdx) => (
                      <View
                        key={`${ex.id}_r_${rIdx}`}
                        style={[styles.exerciseRow, { borderColor: theme.border }]}
                      >
                        {row.cells.map((cell, cIdx) => {
                          const isSerto = containsSyriacScript(cell);
                          return (
                            <Text
                              key={`${ex.id}_r_${rIdx}_c_${cIdx}`}
                              style={[
                                isSerto ? styles.exSerto : styles.exLatin,
                                { color: theme.textPrimary },
                              ]}
                            >
                              {isSerto ? padSertoText(cell) : cell}
                            </Text>
                          );
                        })}
                      </View>
                    ))}
                  </View>
                ))}
              </View>
            )}
          </View>
        )}

        <Pressable
          onPress={handleToggleCompleted}
          style={({ pressed }) => [
            styles.completeBtn,
            {
              backgroundColor: isCompleted ? theme.oliveSoft : theme.primary,
              borderColor: isCompleted ? theme.olive : theme.primary,
              opacity: pressed ? 0.85 : 1,
            },
          ]}
        >
          {isCompleted ? (
            <CheckCircle2 size={18} color={theme.olive} />
          ) : (
            <Circle size={18} color="#FFFFFF" />
          )}
          <Text style={[styles.completeBtnText, { color: isCompleted ? theme.olive : "#FFFFFF" }]}>
            {isCompleted ? "Verhaal gelezen (tik om te wijzigen)" : "Markeer verhaal als gelezen"}
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 12,
  },
  headerMeta: { flex: 1 },
  kicker: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 10, letterSpacing: 0.9 },
  headerTitle: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 17, marginTop: 1 },
  modeRow: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 6,
  },
  modeBtn: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 7,
    alignItems: "center",
  },
  modeLabel: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 12 },
  scrollContent: {
    padding: 16,
    paddingBottom: 42,
    gap: 12,
  },
  paraCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  paraSerto: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 23,
    lineHeight: 38,
    paddingHorizontal: 6,
    includeFontPadding: true,
    writingDirection: "rtl",
    textAlign: "right",
  },
  paraLatin: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 15,
    lineHeight: 23,
  },
  paraNl: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 13,
    lineHeight: 19,
  },
  audioRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 2,
  },
  audioBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  audioBtnText: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 12 },
  slowBtn: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  slowBtnText: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 11 },
  accordionCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  accordionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  accordionTitle: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 15 },
  commentaryText: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 14,
    lineHeight: 21,
    marginTop: 10,
  },
  exerciseList: {
    marginTop: 10,
    gap: 12,
  },
  exerciseBlock: { gap: 6 },
  exerciseHeading: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 13 },
  exerciseRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 6,
    gap: 4,
  },
  exLatin: { fontFamily: SURAYT_FONTS.latinRegular, fontSize: 13, lineHeight: 19 },
  exSerto: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 20,
    lineHeight: 32,
    paddingHorizontal: 6,
    includeFontPadding: true,
    writingDirection: "rtl",
    textAlign: "right",
  },
  emptyWrap: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 14,
    padding: 24,
  },
  emptyText: { fontFamily: SURAYT_FONTS.latinRegular, fontSize: 15 },
  backPill: { borderRadius: 12, paddingHorizontal: 20, paddingVertical: 10 },
  backPillText: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 14, color: "#FFFFFF" },
  completeBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 13,
    paddingHorizontal: 16,
    marginTop: 6,
  },
  completeBtnText: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 14,
  },
});
