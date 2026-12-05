import React, { useCallback, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import {
  ArrowLeft,
  BookOpen,
  BookText,
  CheckCircle2,
  ChevronRight,
  FileText,
  Search,
  Volume2,
  X,
} from "lucide-react-native";
import * as Haptics from "expo-haptics";
import {
  GrammarSectionItem,
  ReadingTextItem,
  studyContentRepository,
} from "../../core/db/repositories";
import { useSuryoyeTheme } from "../../theme/colors";
import { padSertoText, SURAYT_FONTS } from "../../theme/typography";

type LibraryTab = "readings" | "surcofo";

interface SurcofoGroup {
  key: string;
  labelNl: string;
  sections: GrammarSectionItem[];
}

function classifySurcofoGroup(sourceSection: string): "basis" | "verbs" | "calendar" {
  const minor = Number.parseInt(sourceSection.split(".")[1] ?? "0", 10);
  if (minor <= 2) return "basis";
  if (minor >= 11) return "calendar";
  return "verbs";
}

/**
 * Reading & Grammar library hub surfacing Qëryono stories (10 texts) and
 * Surcofo grammar reference topics (12 sections), both navigating to dedicated
 * full-width detail pages with real-time search and thematic grouping.
 */
export default function ReadingLibraryScreen() {
  const theme = useSuryoyeTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { tab } = useLocalSearchParams<{ tab?: string }>();

  const [activeTab, setActiveTab] = useState<LibraryTab>(() =>
    tab === "surcofo" ? "surcofo" : "readings"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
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
    () => studyContentRepository.getSurcofoSections(),
    []
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredReadings = useMemo(() => {
    if (!normalizedQuery) return readings;
    return readings.filter((story) => {
      const hay = `${story.titleNl} ${story.titleSuraytLat} ${story.titleSuraytSerto}`.toLowerCase();
      return hay.includes(normalizedQuery);
    });
  }, [readings, normalizedQuery]);

  const surcofoGroups = useMemo<SurcofoGroup[]>(() => {
    const filtered = normalizedQuery
      ? surcofoSections.filter((sec) => {
          const hay = `${sec.titleNl} ${sec.summaryNl} ${sec.sourceSection}`.toLowerCase();
          return hay.includes(normalizedQuery);
        })
      : surcofoSections;

    const groups: SurcofoGroup[] = [
      { key: "basis", labelNl: "Basisgrammatica", sections: [] },
      { key: "verbs", labelNl: "Werkwoorden en tijden", sections: [] },
      { key: "calendar", labelNl: "Cijfers en kalender", sections: [] },
    ];
    for (const sec of filtered) {
      const bucket = classifySurcofoGroup(sec.sourceSection);
      const target = groups.find((g) => g.key === bucket);
      target?.sections.push(sec);
    }
    return groups.filter((g) => g.sections.length > 0);
  }, [surcofoSections, normalizedQuery]);

  const headerSerto = activeTab === "readings" ? "ܩܷܪܝܳܢܐ" : "ܣܘܪܥܳܦܐ";

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={["top"]}>
      <View style={[styles.topBar, { borderBottomColor: theme.border }]}>
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel="Terug">
          <ArrowLeft size={22} color={theme.textPrimary} />
        </Pressable>
        <View style={styles.titleWrap}>
          <Text style={[styles.title, { color: theme.textPrimary }]}>Bibliotheek</Text>
          <Text style={[styles.titleSerto, { color: theme.primary }]}>
            {padSertoText(headerSerto)}
          </Text>
        </View>
      </View>

      <View style={styles.tabRow}>
        <Pressable
          onPress={() => {
            Haptics.selectionAsync();
            setActiveTab("readings");
            setSearchQuery("");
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
            Verhalen ({readings.length})
          </Text>
        </Pressable>
        <Pressable
          onPress={() => {
            Haptics.selectionAsync();
            setActiveTab("surcofo");
            setSearchQuery("");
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
            Grammatica ({surcofoSections.length})
          </Text>
        </Pressable>
      </View>

      <View style={styles.searchWrap}>
        <View
          style={[
            styles.searchBox,
            {
              backgroundColor: theme.surfaceElevated,
              borderColor: searchFocused ? theme.primary : theme.border,
            },
          ]}
        >
          <Search size={15} color={theme.textMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
            placeholder={
              activeTab === "readings" ? "Zoek een verhaal..." : "Zoek op onderwerp..."
            }
            placeholderTextColor={theme.textMuted}
            style={[styles.searchInput, { color: theme.textPrimary }]}
            returnKeyType="search"
          />
          {searchQuery.length > 0 && (
            <Pressable
              onPress={() => setSearchQuery("")}
              hitSlop={8}
              accessibilityLabel="Zoekveld wissen"
            >
              <X size={15} color={theme.textMuted} />
            </Pressable>
          )}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 24, 38) },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {activeTab === "readings" ? (
          <>
            <Text style={[styles.introText, { color: theme.textSecondary }]}>
              Qëryono: lees volledige Surayt-verhalen in Serto en Latijns schrift, met audio waar
              beschikbaar, toelichting en begripsvragen.
            </Text>
            {filteredReadings.length === 0 ? (
              <Text style={[styles.emptyState, { color: theme.textMuted }]}>
                Geen verhalen gevonden voor deze zoekterm.
              </Text>
            ) : (
              filteredReadings.map((story, idx) => {
                const totalParas = story.paragraphs.length;
                const audioCount = story.paragraphs.filter((p) =>
                  Boolean(p.audioUrl || p.audioAltUrl)
                ).length;
                const isCompleted = completedIds.has(story.id);
                const showDistinctNl =
                  Boolean(story.titleNl.trim()) &&
                  story.titleNl.trim().toLowerCase() !== story.titleSuraytLat.trim().toLowerCase();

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
                          {story.orderIndex || idx + 1}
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
                      {showDistinctNl && (
                        <Text style={[styles.storyNl, { color: theme.textSecondary }]}>
                          {story.titleNl}
                        </Text>
                      )}
                      <View style={styles.metaRow}>
                        <Text style={[styles.metaChip, { color: theme.textMuted }]}>
                          {totalParas} alinea&apos;s
                        </Text>
                        {audioCount > 0 ? (
                          <View style={styles.audioMeta}>
                            <Volume2 size={12} color={theme.olive} />
                            <Text style={[styles.metaChip, { color: theme.olive }]}>
                              {audioCount}/{totalParas} audio
                            </Text>
                          </View>
                        ) : (
                          <View style={styles.audioMeta}>
                            <FileText size={12} color={theme.textMuted} />
                            <Text style={[styles.metaChip, { color: theme.textMuted }]}>
                              Alleen tekst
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
              })
            )}
          </>
        ) : (
          <>
            <Text style={[styles.introText, { color: theme.textSecondary }]}>
              Surcofo: naslagwerk voor Surayt-grammatica, werkwoordvervoegingen, tijden, cijfers en
              kalender. Tik op een onderwerp om de volledige pagina te openen.
            </Text>
            {surcofoGroups.length === 0 ? (
              <Text style={[styles.emptyState, { color: theme.textMuted }]}>
                Geen grammaticaonderwerpen gevonden voor deze zoekterm.
              </Text>
            ) : (
              surcofoGroups.map((group) => (
                <View key={group.key} style={styles.groupBlock}>
                  <Text style={[styles.groupHeader, { color: theme.textSecondary }]}>
                    {group.labelNl}
                  </Text>
                  <View style={styles.groupList}>
                    {group.sections.map((sec) => {
                      const tableCount =
                        sec.blocks.subSections.length > 0
                          ? sec.blocks.subSections.reduce((sum, sub) => sum + sub.tables.length, 0)
                          : sec.blocks.tables.filter((t) => !(t.length === 1 && t[0]?.length === 1))
                              .length;
                      return (
                        <Pressable
                          key={sec.id}
                          onPress={() => {
                            Haptics.selectionAsync();
                            router.push(`/surcofo/${sec.id}` as any);
                          }}
                          style={({ pressed }) => [
                            styles.surcofoRowCard,
                            {
                              backgroundColor: theme.surfaceElevated,
                              borderColor: theme.border,
                              opacity: pressed ? 0.84 : 1,
                            },
                          ]}
                        >
                          <View style={styles.surcofoTextWrap}>
                            <Text style={[styles.surcofoTitle, { color: theme.textPrimary }]}>
                              {sec.titleNl}
                            </Text>
                            <Text style={[styles.surcofoSub, { color: theme.textMuted }]}>
                              {tableCount} {tableCount === 1 ? "overzicht" : "overzichten"}
                            </Text>
                          </View>
                          <ChevronRight size={20} color={theme.textMuted} />
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ))
            )}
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
    paddingBottom: 8,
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
  searchWrap: {
    paddingHorizontal: 16,
    paddingBottom: 6,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  searchInput: {
    flex: 1,
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 14,
    paddingVertical: 0,
  },
  scrollContent: {
    padding: 16,
    gap: 12,
  },
  introText: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 4,
  },
  emptyState: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 14,
    textAlign: "center",
    paddingVertical: 28,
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
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  orderBadgeText: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 14 },
  storyMeta: { flex: 1 },
  storySerto: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 21,
    lineHeight: 34,
    paddingHorizontal: 4,
    includeFontPadding: true,
    writingDirection: "rtl",
    textAlign: "right",
    marginBottom: 2,
  },
  storyLatin: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 15 },
  storyNl: { fontFamily: SURAYT_FONTS.latinRegular, fontSize: 13, marginTop: 2 },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 6,
  },
  audioMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  metaChip: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 11 },
  groupBlock: {
    gap: 8,
    marginTop: 4,
  },
  groupHeader: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 12,
    letterSpacing: 0.6,
    textTransform: "uppercase",
    paddingHorizontal: 2,
  },
  groupList: {
    gap: 10,
  },
  surcofoRowCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 13,
    gap: 12,
  },
  surcofoTextWrap: {
    flex: 1,
  },
  surcofoTitle: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 15,
    lineHeight: 20,
  },
  surcofoSub: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 12,
    marginTop: 2,
  },
});
