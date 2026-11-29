import React, { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ArrowLeft, BookOpen, Globe } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import {
  CultureNoteItem,
  GrammarSectionItem,
  lessonRepository,
  studyContentRepository,
} from "../../core/db/repositories";
import { getShortLessonTitle } from "../../engine/learningPathMeta";
import { useSuryoyeTheme } from "../../theme/colors";
import { padSertoText, SURAYT_FONTS } from "../../theme/typography";
import { StudyTableCard } from "./components/StudyTableCard";

type NotesTab = "grammar" | "culture";

/**
 * Displays structured Dutch grammar explanations, culture notes, numbers (1.8.4),
 * and clock tables (1.8.5) for a specific course chapter.
 */
export default function ChapterStudyNotesScreen() {
  const theme = useSuryoyeTheme();
  const router = useRouter();
  const { lessonId } = useLocalSearchParams<{ lessonId: string }>();

  const lesson = useMemo(() => {
    if (!lessonId) return null;
    return lessonRepository.getAllWithProgress().find((l) => l.id === lessonId) ?? null;
  }, [lessonId]);

  const grammarSections = useMemo<GrammarSectionItem[]>(
    () => (lessonId ? studyContentRepository.getGrammarByLessonId(lessonId) : []),
    [lessonId]
  );

  const cultureNotes = useMemo<CultureNoteItem[]>(
    () => (lessonId ? studyContentRepository.getCultureByLessonId(lessonId) : []),
    [lessonId]
  );

  const defaultTab: NotesTab =
    grammarSections.length > 0 ? "grammar" : cultureNotes.length > 0 ? "culture" : "grammar";
  const [activeTab, setActiveTab] = useState<NotesTab>(defaultTab);

  const titleLabel = lesson
    ? `Les ${lesson.orderIndex}: ${getShortLessonTitle(lesson.orderIndex, lesson.titleNl)}`
    : "Lesmateriaal";

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={["top"]}>
      <View style={[styles.topBar, { borderBottomColor: theme.border }]}>
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel="Terug">
          <ArrowLeft size={22} color={theme.textPrimary} />
        </Pressable>
        <View style={styles.titleWrap}>
          <Text style={[styles.screenTitle, { color: theme.textPrimary }]} numberOfLines={1}>
            {titleLabel}
          </Text>
          <Text style={[styles.screenSub, { color: theme.textSecondary }]}>
            Grammatica & Cultuur
          </Text>
        </View>
      </View>

      {grammarSections.length > 0 && cultureNotes.length > 0 && (
        <View style={styles.tabRow}>
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              setActiveTab("grammar");
            }}
            style={[
              styles.tabBtn,
              {
                backgroundColor: activeTab === "grammar" ? theme.primary : theme.surfaceElevated,
                borderColor: activeTab === "grammar" ? theme.primary : theme.border,
              },
            ]}
          >
            <BookOpen size={14} color={activeTab === "grammar" ? "#FFFFFF" : theme.textSecondary} />
            <Text
              style={[
                styles.tabLabel,
                { color: activeTab === "grammar" ? "#FFFFFF" : theme.textSecondary },
              ]}
            >
              Grammatica ({grammarSections.length})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              setActiveTab("culture");
            }}
            style={[
              styles.tabBtn,
              {
                backgroundColor: activeTab === "culture" ? theme.primary : theme.surfaceElevated,
                borderColor: activeTab === "culture" ? theme.primary : theme.border,
              },
            ]}
          >
            <Globe size={14} color={activeTab === "culture" ? "#FFFFFF" : theme.textSecondary} />
            <Text
              style={[
                styles.tabLabel,
                { color: activeTab === "culture" ? "#FFFFFF" : theme.textSecondary },
              ]}
            >
              Cultuur & Thema ({cultureNotes.length})
            </Text>
          </Pressable>
        </View>
      )}

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {activeTab === "grammar" &&
          grammarSections.map((section) => (
            <View
              key={section.id}
              style={[
                styles.sectionCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <View style={styles.sectionHeader}>
                <View style={styles.sectionTitleCol}>
                  <Text style={[styles.sectionKicker, { color: theme.primary }]}>
                    SECTIE {section.sourceSection}
                  </Text>
                  <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>
                    {section.titleNl}
                  </Text>
                </View>
                {Boolean(section.titleSuraytSerto) && (
                  <Text style={[styles.sectionSerto, { color: theme.textSecondary }]}>
                    {padSertoText(section.titleSuraytSerto)}
                  </Text>
                )}
              </View>

              {section.blocks.paragraphs.map((para, idx) => (
                <Text
                  key={`${section.id}_p_${idx}`}
                  style={[styles.paragraph, { color: theme.textPrimary }]}
                >
                  {para}
                </Text>
              ))}

              {section.blocks.tables.map((tbl, idx) => (
                <StudyTableCard
                  key={`${section.id}_t_${idx}`}
                  table={tbl}
                  tableKey={`${section.id}_t_${idx}`}
                />
              ))}
            </View>
          ))}

        {activeTab === "culture" &&
          cultureNotes.map((note) => (
            <View
              key={note.id}
              style={[
                styles.sectionCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.sectionKicker, { color: theme.olive }]}>
                SECTIE {note.sourceSection}
              </Text>
              <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>
                {note.titleNl}
              </Text>
              {Boolean(note.bodyNl) && (
                <Text style={[styles.paragraph, { color: theme.textPrimary }]}>{note.bodyNl}</Text>
              )}
              {note.tables.map((tbl, idx) => (
                <StudyTableCard
                  key={`${note.id}_t_${idx}`}
                  table={tbl}
                  tableKey={`${note.id}_t_${idx}`}
                />
              ))}
            </View>
          ))}

        {grammarSections.length === 0 && cultureNotes.length === 0 && (
          <View style={styles.emptyWrap}>
            <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
              Voor dit hoofdstuk is nog geen aanvullend grammatica- of cultuurmateriaal beschikbaar.
            </Text>
          </View>
        )}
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
  titleWrap: { flex: 1 },
  screenTitle: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 17 },
  screenSub: { fontFamily: SURAYT_FONTS.latinRegular, fontSize: 12, marginTop: 1 },
  tabRow: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 6,
  },
  tabBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 9,
  },
  tabLabel: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 13 },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
    gap: 14,
  },
  sectionCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 8,
  },
  sectionTitleCol: { flex: 1 },
  sectionKicker: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 10,
    letterSpacing: 0.9,
  },
  sectionTitle: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 17,
    marginTop: 2,
  },
  sectionSerto: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 22,
    lineHeight: 34,
    paddingHorizontal: 6,
    includeFontPadding: true,
    writingDirection: "rtl",
  },
  paragraph: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 14,
    lineHeight: 21,
    marginTop: 8,
  },
  emptyWrap: {
    paddingVertical: 48,
    alignItems: "center",
  },
  emptyText: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 14,
    textAlign: "center",
  },
});
