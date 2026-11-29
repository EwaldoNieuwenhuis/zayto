import React, { useCallback, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import {
  ArrowLeft,
  BookOpen,
  BookText,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Volume2,
} from "lucide-react-native";
import * as Haptics from "expo-haptics";
import {
  GrammarSectionItem,
  ReadingTextItem,
  studyContentRepository,
} from "../../core/db/repositories";
import { useSuryoyeTheme } from "../../theme/colors";
import { padSertoText, SURAYT_FONTS } from "../../theme/typography";
import { StudyTableCard } from "../study-notes/components/StudyTableCard";

type LibraryTab = "readings" | "surcofo";

/**
 * Reading library hub surfacing Part 3 Qëryono stories (10 texts with paragraph audio)
 * and Part 4 Surcofo verb & grammar reference sections.
 */
export default function ReadingLibraryScreen() {
  const theme = useSuryoyeTheme();
  const router = useRouter();
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const [activeTab, setActiveTab] = useState<LibraryTab>(() =>
    tab === "surcofo" ? "surcofo" : "readings"
  );
  const [expandedSurcofoId, setExpandedSurcofoId] = useState<string | null>(null);
  const [completedIds, setCompletedIds] = useState<Set<string>>(() =>
    studyContentRepository.getCompletedReadingIds()
  );

  useFocusEffect(
    useCallback(() => {
      setCompletedIds(studyContentRepository.getCompletedReadingIds());
    }, [])
  );

  const readings = useMemo<ReadingTextItem[]>(
    () => studyContentRepository.getAllReadingTexts(),
    []
  );

  const surcofoSections = useMemo<GrammarSectionItem[]>(
    () =>
      studyContentRepository
        .getAllGrammarSections()
        .filter((s) => s.sourceSection.startsWith("4.")),
    []
  );

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={["top"]}>
      <View style={[styles.topBar, { borderBottomColor: theme.border }]}>
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel="Terug">
          <ArrowLeft size={22} color={theme.textPrimary} />
        </Pressable>
        <View style={styles.titleWrap}>
          <Text style={[styles.title, { color: theme.textPrimary }]}>Bibliotheek</Text>
          <Text style={[styles.titleSerto, { color: theme.primary }]}>{padSertoText("ܩܷܪܝܳܢܐ")}</Text>
        </View>
      </View>

      <View style={styles.tabRow}>
        <Pressable
          onPress={() => {
            Haptics.selectionAsync();
            setActiveTab("readings");
          }}
          style={[
            styles.tabBtn,
            {
              backgroundColor: activeTab === "readings" ? theme.primary : theme.surfaceElevated,
              borderColor: activeTab === "readings" ? theme.primary : theme.border,
            },
          ]}
        >
          <BookOpen size={14} color={activeTab === "readings" ? "#FFFFFF" : theme.textSecondary} />
          <Text
            style={[
              styles.tabLabel,
              { color: activeTab === "readings" ? "#FFFFFF" : theme.textSecondary },
            ]}
          >
            Qëryono ({readings.length})
          </Text>
        </Pressable>
        <Pressable
          onPress={() => {
            Haptics.selectionAsync();
            setActiveTab("surcofo");
          }}
          style={[
            styles.tabBtn,
            {
              backgroundColor: activeTab === "surcofo" ? theme.primary : theme.surfaceElevated,
              borderColor: activeTab === "surcofo" ? theme.primary : theme.border,
            },
          ]}
        >
          <BookText size={14} color={activeTab === "surcofo" ? "#FFFFFF" : theme.textSecondary} />
          <Text
            style={[
              styles.tabLabel,
              { color: activeTab === "surcofo" ? "#FFFFFF" : theme.textSecondary },
            ]}
          >
            Surcofo ({surcofoSections.length})
          </Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {activeTab === "readings" ? (
          <>
            <Text style={[styles.introText, { color: theme.textSecondary }]}>
              Deel 3 (Qëryono): lees volledige Surayt-verhalen in Serto en Latijns schrift, met
              audio per alinea, toelichting en begripsvragen.
            </Text>
            {readings.map((story) => {
              const audioCount = story.paragraphs.filter((p) =>
                Boolean(p.audioUrl || p.audioAltUrl)
              ).length;
              const isCompleted = completedIds.has(story.id);
              return (
                <Pressable
                  key={story.id}
                  onPress={() => {
                    Haptics.selectionAsync();
                    router.push(`/reading/${story.id}` as any);
                  }}
                  style={({ pressed }) => [
                    styles.storyCard,
                    {
                      backgroundColor: theme.surfaceElevated,
                      borderColor: isCompleted ? theme.olive : theme.border,
                      opacity: pressed ? 0.84 : 1,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.orderBadge,
                      { backgroundColor: isCompleted ? theme.oliveSoft : theme.primarySoft },
                    ]}
                  >
                    {isCompleted ? (
                      <CheckCircle2 size={20} color={theme.olive} />
                    ) : (
                      <Text style={[styles.orderBadgeText, { color: theme.primary }]}>
                        {story.sourceSection}
                      </Text>
                    )}
                  </View>
                  <View style={styles.storyMeta}>
                    {Boolean(story.titleSuraytSerto) && (
                      <Text style={[styles.storySerto, { color: theme.textPrimary }]}>
                        {padSertoText(story.titleSuraytSerto)}
                      </Text>
                    )}
                    <Text style={[styles.storyLatin, { color: theme.textPrimary }]}>
                      {story.titleSuraytLat}
                    </Text>
                    <Text style={[styles.storyNl, { color: theme.textSecondary }]}>
                      {story.titleNl}
                    </Text>
                    <View style={styles.metaRow}>
                      <Text style={[styles.metaChip, { color: theme.textMuted }]}>
                        {story.paragraphs.length} alinea&apos;s
                      </Text>
                      {audioCount > 0 && (
                        <View style={styles.audioMeta}>
                          <Volume2 size={12} color={theme.olive} />
                          <Text style={[styles.metaChip, { color: theme.olive }]}>
                            {audioCount} audio
                          </Text>
                        </View>
                      )}
                      {isCompleted && (
                        <Text style={[styles.metaChip, { color: theme.olive }]}>Gelezen</Text>
                      )}
                    </View>
                  </View>
                  <ChevronRight size={20} color={theme.textMuted} />
                </Pressable>
              );
            })}
          </>
        ) : (
          <>
            <Text style={[styles.introText, { color: theme.textSecondary }]}>
              Deel 4 (Surcofo): naslagwerk voor Surayt-werkwoordvervoegingen en stammen. Tik op een
              sectie om de uitleg en tabellen te openen.
            </Text>
            {surcofoSections.map((sec) => {
              const isOpen = expandedSurcofoId === sec.id;
              return (
                <View
                  key={sec.id}
                  style={[
                    styles.surcofoCard,
                    { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                  ]}
                >
                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync();
                      setExpandedSurcofoId(isOpen ? null : sec.id);
                    }}
                    style={styles.surcofoHeader}
                  >
                    <View style={styles.surcofoTitleWrap}>
                      <Text style={[styles.surcofoKicker, { color: theme.primary }]}>
                        SURCOFO {sec.sourceSection}
                      </Text>
                      <Text style={[styles.surcofoTitle, { color: theme.textPrimary }]}>
                        {sec.titleNl}
                      </Text>
                    </View>
                    {isOpen ? (
                      <ChevronUp size={18} color={theme.textSecondary} />
                    ) : (
                      <ChevronDown size={18} color={theme.textSecondary} />
                    )}
                  </Pressable>

                  {isOpen && (
                    <View style={styles.surcofoBody}>
                      {sec.blocks.paragraphs.map((p, idx) => (
                        <Text
                          key={`${sec.id}_p_${idx}`}
                          style={[styles.surcofoPara, { color: theme.textPrimary }]}
                        >
                          {p}
                        </Text>
                      ))}
                      {sec.blocks.tables.map((tbl, idx) => (
                        <StudyTableCard
                          key={`${sec.id}_t_${idx}`}
                          table={tbl}
                          tableKey={`${sec.id}_t_${idx}`}
                        />
                      ))}
                    </View>
                  )}
                </View>
              );
            })}
          </>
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
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 10,
  },
  titleWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  title: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 18 },
  titleSerto: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 22,
    lineHeight: 34,
    paddingHorizontal: 6,
    includeFontPadding: true,
    writingDirection: "rtl",
  },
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
    paddingBottom: 38,
    gap: 12,
  },
  introText: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 4,
  },
  storyCard: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  orderBadge: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  orderBadgeText: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 13 },
  storyMeta: { flex: 1 },
  storySerto: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 21,
    lineHeight: 34,
    paddingHorizontal: 4,
    includeFontPadding: true,
    writingDirection: "rtl",
    textAlign: "left",
  },
  storyLatin: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 15 },
  storyNl: { fontFamily: SURAYT_FONTS.latinRegular, fontSize: 13, marginTop: 2 },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 6,
  },
  audioMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  metaChip: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 11 },
  surcofoCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  surcofoHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  surcofoTitleWrap: { flex: 1 },
  surcofoKicker: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 10,
    letterSpacing: 0.8,
  },
  surcofoTitle: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 15,
    marginTop: 2,
  },
  surcofoBody: {
    marginTop: 10,
  },
  surcofoPara: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 13,
    lineHeight: 20,
    marginTop: 6,
  },
});
