import React from "react";
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { BookOpen, BookText, ClipboardCheck, RefreshCw, Volume2, X } from "lucide-react-native";
import { useSuryoyeTheme } from "../../../theme/colors";
import { padSertoText } from "../../../theme/typography";
import { LessonWithProgress } from "../../../core/db/repositories";
import { WordRow } from "../../../db/schema";
import { getShortLessonTitle } from "../../../engine/learningPathMeta";
import { cleanLatinDisplay, cleanSertoDisplay } from "../../../engine/suraytLinguistics";
import { suraytAudio } from "../../../engine/audio";

interface ChapterActionModalProps {
  chapter: LessonWithProgress | null;
  wordListMode: boolean;
  chapterWords: WordRow[];
  hasStudyNotes?: boolean;
  alphabetActionLabel?: string | null;
  alphabetActionSub?: string | null;
  onClose: () => void;
  onRefresh: (lessonId: string) => void;
  onRetakeExam: (lessonId: string) => void;
  onOpenWordList: () => void;
  onOpenStudyNotes?: (lessonId: string) => void;
  onOpenAlphabet?: () => void;
}

export const ChapterActionModal: React.FC<ChapterActionModalProps> = ({
  chapter,
  wordListMode,
  chapterWords,
  hasStudyNotes = false,
  alphabetActionLabel = null,
  alphabetActionSub = null,
  onClose,
  onRefresh,
  onRetakeExam,
  onOpenWordList,
  onOpenStudyNotes,
  onOpenAlphabet,
}) => {
  const theme = useSuryoyeTheme();

  return (
    <Modal visible={chapter !== null} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.modalBackdrop} onPress={onClose}>
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={[
            styles.sheetCard,
            { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
          ]}
        >
          {chapter && !wordListMode && (
            <>
              <View style={styles.sheetHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.sheetTitle, { color: theme.textPrimary }]}>
                    {getShortLessonTitle(chapter.orderIndex, chapter.titleNl)}
                  </Text>
                  <View style={styles.sheetSubRow}>
                    <Text style={[styles.sheetSub, { color: theme.textSecondary }]}>
                      Hoofdstuk {chapter.orderIndex} ({chapter.totalWords} woorden)
                    </Text>
                    {chapter.bestExamScore !== null && (
                      <View style={[styles.scorePill, { backgroundColor: theme.oliveSoft }]}>
                        <Text style={[styles.scorePillText, { color: theme.olive }]}>
                          Record {chapter.bestExamScore}%
                        </Text>
                      </View>
                    )}
                  </View>
                </View>
                <Pressable onPress={onClose} hitSlop={10}>
                  <X size={20} color={theme.textSecondary} />
                </Pressable>
              </View>

              <Pressable
                onPress={() => onRefresh(chapter.id)}
                style={({ pressed }) => [
                  styles.sheetAction,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <RefreshCw size={20} color={theme.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.sheetActionTitle, { color: theme.textPrimary }]}>
                    Snel opfrissen
                  </Text>
                  <Text style={[styles.sheetActionSub, { color: theme.textSecondary }]}>
                    8 vragen zonder intro-kaarten
                  </Text>
                </View>
              </Pressable>

              <Pressable
                onPress={() => onRetakeExam(chapter.id)}
                style={({ pressed }) => [
                  styles.sheetAction,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <ClipboardCheck size={20} color={theme.olive} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.sheetActionTitle, { color: theme.textPrimary }]}>
                    Hoofdstuktoets opnieuw
                  </Text>
                  <Text style={[styles.sheetActionSub, { color: theme.textSecondary }]}>
                    {chapter.bestExamScore !== null
                      ? `Huidig record: ${chapter.bestExamScore}%`
                      : "12 vragen, verbeter je score"}
                  </Text>
                </View>
              </Pressable>

              <Pressable
                onPress={onOpenWordList}
                style={({ pressed }) => [
                  styles.sheetAction,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <BookOpen size={20} color={theme.textSecondary} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.sheetActionTitle, { color: theme.textPrimary }]}>
                    Woordenlijst van dit hoofdstuk
                  </Text>
                  <Text style={[styles.sheetActionSub, { color: theme.textSecondary }]}>
                    Bekijk alle {chapter.totalWords} woorden met audio
                  </Text>
                </View>
              </Pressable>

              {alphabetActionLabel && onOpenAlphabet && (
                <Pressable
                  onPress={onOpenAlphabet}
                  style={({ pressed }) => [
                    styles.sheetAction,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.border,
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <BookOpen size={20} color={theme.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.sheetActionTitle, { color: theme.textPrimary }]}>
                      {alphabetActionLabel}
                    </Text>
                    <Text style={[styles.sheetActionSub, { color: theme.textSecondary }]}>
                      {alphabetActionSub ?? "Letters, verbindingsvormen, klinkers & audio"}
                    </Text>
                  </View>
                </Pressable>
              )}

              {hasStudyNotes && onOpenStudyNotes && (
                <Pressable
                  onPress={() => onOpenStudyNotes(chapter.id)}
                  style={({ pressed }) => [
                    styles.sheetAction,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.border,
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <BookText size={20} color={theme.terracotta} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.sheetActionTitle, { color: theme.textPrimary }]}>
                      Grammatica & Cultuur
                    </Text>
                    <Text style={[styles.sheetActionSub, { color: theme.textSecondary }]}>
                      Uitleg, tabellen, getallen en cultuurnotities
                    </Text>
                  </View>
                </Pressable>
              )}
            </>
          )}

          {chapter && wordListMode && (
            <View style={styles.wordListContainer}>
              <View style={styles.sheetHeader}>
                <Text style={[styles.sheetTitle, { color: theme.textPrimary }]}>
                  Woordenlijst: {getShortLessonTitle(chapter.orderIndex, chapter.titleNl)}
                </Text>
                <Pressable onPress={onClose} hitSlop={10}>
                  <X size={20} color={theme.textSecondary} />
                </Pressable>
              </View>

              <FlatList
                data={chapterWords}
                keyExtractor={(item) => item.id}
                showsVerticalScrollIndicator={false}
                renderItem={({ item }) => (
                  <View style={[styles.wordRow, { borderBottomColor: theme.border }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.wordNl, { color: theme.textPrimary }]}>
                        {item.translationNl}
                      </Text>
                      <Text style={[styles.wordLat, { color: theme.textSecondary }]}>
                        {cleanLatinDisplay(item.suraytLat)}
                      </Text>
                    </View>

                    <Text style={[styles.wordSerto, { color: theme.textPrimary }]}>
                      {padSertoText(cleanSertoDisplay(item.suraytSerto))}
                    </Text>

                    {item.audioUrl && (
                      <Pressable
                        onPress={() => suraytAudio.playPronunciation(item.id, item.audioUrl)}
                        style={[styles.wordAudioBtn, { backgroundColor: theme.primarySoft }]}
                      >
                        <Volume2 size={16} color={theme.primary} />
                      </Pressable>
                    )}
                  </View>
                )}
              />
            </View>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.45)",
    justifyContent: "flex-end",
  },
  sheetCard: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    padding: 20,
    paddingBottom: 28,
    maxHeight: "82%",
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
    gap: 12,
  },
  sheetTitle: { fontFamily: "NotoSans-Bold", fontSize: 18 },
  sheetSubRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 3,
  },
  sheetSub: { fontFamily: "NotoSans-Regular", fontSize: 13 },
  scorePill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  scorePillText: { fontFamily: "NotoSans-Bold", fontSize: 11 },
  sheetAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 15,
    borderRadius: 15,
    borderWidth: 1,
    marginBottom: 10,
  },
  sheetActionTitle: { fontFamily: "NotoSans-Bold", fontSize: 15 },
  sheetActionSub: { fontFamily: "NotoSans-Regular", fontSize: 12, marginTop: 2 },
  wordListContainer: { maxHeight: 460 },
  wordRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  wordNl: { fontFamily: "NotoSans-Bold", fontSize: 14 },
  wordLat: { fontFamily: "NotoSans-Regular", fontSize: 12, marginTop: 2 },
  wordSerto: {
    fontFamily: "NotoSansSyriacWestern-Regular",
    fontSize: 22,
    lineHeight: 38,
    writingDirection: "rtl",
    includeFontPadding: true,
    paddingHorizontal: 8,
    flexShrink: 0,
  },
  wordAudioBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
});
