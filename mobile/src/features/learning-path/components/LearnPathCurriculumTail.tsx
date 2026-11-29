import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { BookOpen, BookText, Check, ChevronRight, Volume2 } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { ReadingTextItem } from "../../../core/db/repositories";
import { useSuryoyeTheme } from "../../../theme/colors";
import { SURAYT_FONTS } from "../../../theme/typography";

interface LearnPathCurriculumTailProps {
  readings: ReadingTextItem[];
  completedReadingIds: Set<string>;
  surcofoCount: number;
  onOpenReading: (readingId: string) => void;
  onOpenAllReadings: () => void;
  onOpenSurcofo: () => void;
}

/**
 * Renders Part 3 (Qëryono stories, B1+) and Part 4 (Surcofo grammar reference)
 * directly on the vertical learning path rail below Part 2, with persistent read checkmarks.
 */
export const LearnPathCurriculumTail: React.FC<LearnPathCurriculumTailProps> = ({
  readings,
  completedReadingIds,
  surcofoCount,
  onOpenReading,
  onOpenAllReadings,
  onOpenSurcofo,
}) => {
  const theme = useSuryoyeTheme();
  const readCount = readings.filter((r) => completedReadingIds.has(r.id)).length;

  return (
    <View style={styles.container}>
      {readings.length > 0 && (
        <View style={styles.section}>
          <View style={styles.partHeaderRow}>
            <Text style={[styles.partHeader, { color: theme.primary }]}>
              DEEL 3 · QËRYONO LEESTEKSTEN (B1+)
            </Text>
            <Text style={[styles.progressTag, { color: theme.olive }]}>
              {readCount} / {readings.length} gelezen
            </Text>
          </View>
          <Text style={[styles.sectionSub, { color: theme.textSecondary }]}>
            Korte Surayt-verhalen met toelichting en begripsvragen.
          </Text>

          {readings.map((story, idx) => {
            const isRead = completedReadingIds.has(story.id);
            const isFirst = idx === 0;
            const isLast = idx === readings.length - 1;
            const hasAudio = story.paragraphs.some((p) => Boolean(p.audioUrl || p.audioAltUrl));

            return (
              <View key={story.id} style={styles.stopRow}>
                <View style={styles.railCol}>
                  <View
                    style={[
                      styles.railHalf,
                      {
                        backgroundColor: isFirst
                          ? "transparent"
                          : isRead
                            ? theme.olive
                            : theme.border,
                      },
                    ]}
                  />
                  <View
                    style={[
                      styles.node,
                      {
                        backgroundColor: isRead ? theme.olive : theme.background,
                        borderColor: isRead ? theme.olive : theme.border,
                      },
                    ]}
                  >
                    {isRead ? (
                      <Check size={12} color="#FFFFFF" strokeWidth={3} />
                    ) : (
                      <BookOpen size={11} color={theme.textMuted} />
                    )}
                  </View>
                  <View
                    style={[
                      styles.railHalf,
                      {
                        backgroundColor: isLast
                          ? "transparent"
                          : isRead
                            ? theme.olive
                            : theme.border,
                      },
                    ]}
                  />
                </View>

                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync();
                    onOpenReading(story.id);
                  }}
                  style={({ pressed }) => [styles.rowContent, { opacity: pressed ? 0.72 : 1 }]}
                >
                  <View style={styles.titleCol}>
                    <Text style={[styles.rowTitle, { color: theme.textPrimary }]} numberOfLines={1}>
                      {story.sourceSection} · {story.titleNl}
                    </Text>
                    <Text style={[styles.rowSub, { color: theme.textMuted }]} numberOfLines={1}>
                      {story.titleSuraytLat}
                    </Text>
                  </View>

                  {hasAudio && (
                    <View style={[styles.audioPill, { backgroundColor: theme.oliveSoft }]}>
                      <Volume2 size={11} color={theme.olive} />
                      <Text style={[styles.audioPillText, { color: theme.olive }]}>Audio</Text>
                    </View>
                  )}
                  <ChevronRight size={16} color={theme.textMuted} />
                </Pressable>
              </View>
            );
          })}

          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              onOpenAllReadings();
            }}
            style={({ pressed }) => [
              styles.outlineBtn,
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: theme.border,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <BookOpen size={15} color={theme.primary} />
            <Text style={[styles.outlineBtnText, { color: theme.textPrimary }]}>
              Open volledige leesbibliotheek
            </Text>
          </Pressable>
        </View>
      )}

      {surcofoCount > 0 && (
        <View style={styles.section}>
          <Text style={[styles.partHeader, { color: theme.primary }]}>
            DEEL 4 · SURCOFO GRAMMATICA (B1–B2)
          </Text>
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              onOpenSurcofo();
            }}
            style={({ pressed }) => [
              styles.surcofoCard,
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: theme.border,
                opacity: pressed ? 0.82 : 1,
              },
            ]}
          >
            <View style={[styles.surcofoIcon, { backgroundColor: theme.primarySoft }]}>
              <BookText size={20} color={theme.primary} />
            </View>
            <View style={styles.surcofoMeta}>
              <Text style={[styles.surcofoTitle, { color: theme.textPrimary }]}>
                Surcofo werkwoord- & grammaticagids
              </Text>
              <Text style={[styles.surcofoSub, { color: theme.textSecondary }]}>
                {surcofoCount} overzichtstabellen voor werkwoordstammen & tijden
              </Text>
            </View>
            <ChevronRight size={18} color={theme.textMuted} />
          </Pressable>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginTop: 8,
    gap: 22,
  },
  section: {
    gap: 6,
  },
  partHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  partHeader: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 11,
    letterSpacing: 1.2,
  },
  progressTag: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 11,
  },
  sectionSub: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 12,
    marginBottom: 4,
  },
  stopRow: {
    flexDirection: "row",
    alignItems: "stretch",
  },
  railCol: {
    width: 34,
    alignItems: "center",
    marginRight: 10,
  },
  railHalf: {
    width: 2,
    flex: 1,
  },
  node: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  rowContent: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    gap: 8,
  },
  titleCol: { flex: 1 },
  rowTitle: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 14 },
  rowSub: { fontFamily: SURAYT_FONTS.latinRegular, fontSize: 12, marginTop: 1 },
  audioPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  audioPillText: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 10 },
  outlineBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 10,
    marginTop: 6,
  },
  outlineBtnText: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 13 },
  surcofoCard: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 12,
    marginTop: 4,
  },
  surcofoIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  surcofoMeta: { flex: 1 },
  surcofoTitle: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 14 },
  surcofoSub: { fontFamily: SURAYT_FONTS.latinRegular, fontSize: 12, marginTop: 2 },
});
