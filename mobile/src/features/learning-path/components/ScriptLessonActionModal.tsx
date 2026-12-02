import React, { useMemo, useState } from "react";
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { Award, BookOpen, RefreshCw, Volume2, X } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { alphabetRepository } from "../../../core/db/repositories";
import { suraytAudio } from "../../../engine/audio";
import { useSuryoyeTheme } from "../../../theme/colors";
import { padSertoText, SURAYT_FONTS } from "../../../theme/typography";
import { ScriptLessonStatusItem } from "../../alphabet/engine/scriptCurriculum";
import { formatVowelCarrierSerto } from "../../alphabet/engine/alphabetQuiz";

interface ScriptLessonActionModalProps {
  item: ScriptLessonStatusItem | null;
  isPhaseExamUnlocked: boolean;
  onClose: () => void;
  onRepeatLesson: (lessonId: ScriptLessonStatusItem["lesson"]["id"]) => void;
  onOpenPhaseExam: () => void;
}

interface PreviewEntry {
  id: string;
  serto: string;
  sound: string;
  nameLat: string;
  formsLabel?: string;
  audioUrl: string | null;
  audioAltUrl: string | null;
}

export const ScriptLessonActionModal: React.FC<ScriptLessonActionModalProps> = ({
  item,
  isPhaseExamUnlocked,
  onClose,
  onRepeatLesson,
  onOpenPhaseExam,
}) => {
  const theme = useSuryoyeTheme();
  const [listMode, setListMode] = useState(false);

  const entries = useMemo<PreviewEntry[]>(() => {
    if (!item) return [];
    if (item.lesson.mode === "vowels") {
      const vowels = alphabetRepository
        .getAllVowels()
        .filter((v) => v.system === "surayt" && Boolean(v.symbolSerto && v.latinValue));
      return vowels.map((v) => ({
        id: v.id,
        serto: formatVowelCarrierSerto(v.symbolSerto),
        sound: v.latinValue,
        nameLat: v.nameLat,
        audioUrl: v.audioUrl,
        audioAltUrl: v.audioAltUrl,
      }));
    }
    const targetSet = new Set(item.lesson.targetOrderSyriac);
    const letters = alphabetRepository
      .getAllLetters("syriac")
      .filter((l) => targetSet.has(l.orderSyriac));
    return letters.map((l) => ({
      id: l.id,
      serto: l.sertoIsolated,
      sound: l.latinChar,
      nameLat: l.nameLat,
      formsLabel:
        l.joiningType === "right_only" ? "Verbindt alleen rechts" : "Verbindt twee kanten op",
      audioUrl: l.audioUrl,
      audioAltUrl: l.audioAltUrl,
    }));
  }, [item]);

  const handleClose = () => {
    setListMode(false);
    onClose();
  };

  return (
    <Modal visible={item !== null} transparent animationType="fade" onRequestClose={handleClose}>
      <Pressable style={styles.backdrop} onPress={handleClose}>
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={[
            styles.sheetCard,
            { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
          ]}
        >
          {item && !listMode && (
            <>
              <View style={styles.header}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.title, { color: theme.textPrimary }]}>
                    {item.lesson.dashboardTitleNl}
                  </Text>
                  <View style={styles.subRow}>
                    <Text style={[styles.sub, { color: theme.textSecondary }]}>
                      S{item.lesson.order}: {item.lesson.roundMetaNl}
                    </Text>
                    {item.bestScore !== null && (
                      <View style={[styles.scorePill, { backgroundColor: theme.oliveSoft }]}>
                        <Text style={[styles.scorePillText, { color: theme.olive }]}>
                          Beste {item.bestScore}%
                        </Text>
                      </View>
                    )}
                  </View>
                </View>
                <Pressable onPress={handleClose} hitSlop={10}>
                  <X size={20} color={theme.textSecondary} />
                </Pressable>
              </View>

              <Pressable
                onPress={() => {
                  handleClose();
                  onRepeatLesson(item.lesson.id);
                }}
                style={({ pressed }) => [
                  styles.actionRow,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <RefreshCw size={20} color={theme.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.actionTitle, { color: theme.textPrimary }]}>
                    Schriftles herhalen
                  </Text>
                  <Text style={[styles.actionSub, { color: theme.textSecondary }]}>
                    Oefen alle tekens en klanken opnieuw voor je SRS
                  </Text>
                </View>
              </Pressable>

              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  setListMode(true);
                }}
                style={({ pressed }) => [
                  styles.actionRow,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <BookOpen size={20} color={theme.olive} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.actionTitle, { color: theme.textPrimary }]}>
                    Tekens & audio uit deze les
                  </Text>
                  <Text style={[styles.actionSub, { color: theme.textSecondary }]}>
                    Bekijk alle {entries.length} tekens met uitspraak
                  </Text>
                </View>
              </Pressable>

              {isPhaseExamUnlocked && (
                <Pressable
                  onPress={() => {
                    handleClose();
                    onOpenPhaseExam();
                  }}
                  style={({ pressed }) => [
                    styles.actionRow,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.border,
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <Award size={20} color={theme.saffron} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.actionTitle, { color: theme.textPrimary }]}>
                      Fasetoets 1: Het Schrift
                    </Text>
                    <Text style={[styles.actionSub, { color: theme.textSecondary }]}>
                      20 vragen, test je volledige schriftbeheersing
                    </Text>
                  </View>
                </Pressable>
              )}
            </>
          )}

          {item && listMode && (
            <>
              <View style={styles.header}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.title, { color: theme.textPrimary }]}>
                    Tekens: {item.lesson.dashboardTitleNl}
                  </Text>
                  <Text style={[styles.sub, { color: theme.textSecondary }]}>
                    Tik op een teken om de uitspraak te horen
                  </Text>
                </View>
                <Pressable onPress={() => setListMode(false)} hitSlop={10}>
                  <X size={20} color={theme.textSecondary} />
                </Pressable>
              </View>

              <FlatList
                data={entries}
                keyExtractor={(e) => e.id}
                style={{ maxHeight: 360 }}
                renderItem={({ item: entry }) => {
                  const hasAudio = Boolean(entry.audioUrl || entry.audioAltUrl);
                  return (
                    <Pressable
                      onPress={() => {
                        if (!hasAudio) return;
                        Haptics.selectionAsync();
                        suraytAudio.playPronunciation(
                          entry.id,
                          entry.audioUrl,
                          1.0,
                          entry.audioAltUrl
                        );
                      }}
                      style={({ pressed }) => [
                        styles.entryRow,
                        {
                          borderBottomColor: theme.border,
                          opacity: pressed && hasAudio ? 0.72 : 1,
                        },
                      ]}
                    >
                      <Text style={[styles.entrySerto, { color: theme.primary }]}>
                        {padSertoText(entry.serto)}
                      </Text>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.entryName, { color: theme.textPrimary }]}>
                          {`${entry.nameLat} ("${entry.sound}")`}
                        </Text>
                        {entry.formsLabel && (
                          <Text style={[styles.entrySub, { color: theme.textMuted }]}>
                            {entry.formsLabel}
                          </Text>
                        )}
                      </View>
                      {hasAudio && <Volume2 size={16} color={theme.textSecondary} />}
                    </Pressable>
                  );
                }}
              />
            </>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
    padding: 16,
  },
  sheetCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 18,
    gap: 10,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    marginBottom: 4,
  },
  title: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 17 },
  subRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 3,
  },
  sub: { fontFamily: SURAYT_FONTS.latinRegular, fontSize: 12 },
  scorePill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  scorePillText: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 11 },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  actionTitle: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 14 },
  actionSub: { fontFamily: SURAYT_FONTS.latinRegular, fontSize: 12, marginTop: 1 },
  entryRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  entrySerto: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 30,
    lineHeight: 44,
    width: 48,
    textAlign: "center",
    paddingHorizontal: 4,
    includeFontPadding: true,
    writingDirection: "rtl",
  },
  entryName: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 14 },
  entrySub: { fontFamily: SURAYT_FONTS.latinRegular, fontSize: 11, marginTop: 1 },
});
