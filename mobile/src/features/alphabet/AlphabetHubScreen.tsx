import React, { useCallback, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { ArrowLeft, ArrowUpDown, Play, Volume2 } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import {
  AlphabetLetterItem,
  alphabetRepository,
  AlphabetVowelItem,
  studyContentRepository,
} from "../../core/db/repositories";
import { suraytAudio } from "../../engine/audio";
import { useSuryoyeTheme } from "../../theme/colors";
import { padSertoText, SURAYT_FONTS } from "../../theme/typography";
import { LetterDetailModal } from "./components/LetterDetailModal";
import { VowelTabView } from "./components/VowelTabView";

type HubTab = "letters" | "vowels";
type SortOrder = "syriac" | "latin";

/**
 * Interactive Surayt Alphabet hub (Olafbeṯ I & II) covering all 31 letters,
 * joining forms, Begadkefat pairs, 20 vowels (Zow'e), and direct entry to alphabet practice.
 */
export default function AlphabetHubScreen() {
  const theme = useSuryoyeTheme();
  const router = useRouter();
  const { tab } = useLocalSearchParams<{ tab?: string }>();

  const [activeTab, setActiveTab] = useState<HubTab>(() =>
    tab === "vowels" ? "vowels" : "letters"
  );
  const [sortOrder, setSortOrder] = useState<SortOrder>("syriac");
  const [selectedLetter, setSelectedLetter] = useState<AlphabetLetterItem | null>(null);
  const [bestQuizScore, setBestQuizScore] = useState<number | null>(() =>
    studyContentRepository.getAlphabetQuizBestScore()
  );

  useFocusEffect(
    useCallback(() => {
      setBestQuizScore(studyContentRepository.getAlphabetQuizBestScore());
    }, [])
  );

  const letters = useMemo<AlphabetLetterItem[]>(
    () => alphabetRepository.getAllLetters(sortOrder),
    [sortOrder]
  );
  const vowels = useMemo<AlphabetVowelItem[]>(() => alphabetRepository.getAllVowels(), []);

  const toggleSortOrder = () => {
    Haptics.selectionAsync();
    setSortOrder((prev) => (prev === "syriac" ? "latin" : "syriac"));
  };

  const openPractice = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push("/alphabet/practice" as any);
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={["top"]}>
      <View style={[styles.topBar, { borderBottomColor: theme.border }]}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={10}
          style={styles.backBtn}
          accessibilityLabel="Terug"
        >
          <ArrowLeft size={22} color={theme.textPrimary} />
        </Pressable>
        <View style={styles.titleWrap}>
          <Text style={[styles.title, { color: theme.textPrimary }]}>Alfabet & Zow&apos;e</Text>
          <Text style={[styles.titleSerto, { color: theme.primary }]}>
            {padSertoText("ܐܳܠܰܦܒܶܝܬ݂")}
          </Text>
        </View>
        <Pressable
          onPress={openPractice}
          style={({ pressed }) => [
            styles.practicePill,
            { backgroundColor: theme.primary, opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <Play size={13} color="#FFFFFF" fill="#FFFFFF" />
          <Text style={styles.practicePillText}>
            {bestQuizScore !== null ? `Oefenen · ${bestQuizScore}%` : "Oefenen"}
          </Text>
        </Pressable>
      </View>

      <View style={styles.tabRow}>
        <Pressable
          onPress={() => {
            Haptics.selectionAsync();
            setActiveTab("letters");
          }}
          style={[
            styles.tabBtn,
            {
              backgroundColor: activeTab === "letters" ? theme.primary : theme.surfaceElevated,
              borderColor: activeTab === "letters" ? theme.primary : theme.border,
            },
          ]}
        >
          <Text
            style={[
              styles.tabLabel,
              { color: activeTab === "letters" ? "#FFFFFF" : theme.textSecondary },
            ]}
          >
            Letters ({letters.length})
          </Text>
        </Pressable>
        <Pressable
          onPress={() => {
            Haptics.selectionAsync();
            setActiveTab("vowels");
          }}
          style={[
            styles.tabBtn,
            {
              backgroundColor: activeTab === "vowels" ? theme.primary : theme.surfaceElevated,
              borderColor: activeTab === "vowels" ? theme.primary : theme.border,
            },
          ]}
        >
          <Text
            style={[
              styles.tabLabel,
              { color: activeTab === "vowels" ? "#FFFFFF" : theme.textSecondary },
            ]}
          >
            Klinkers ({vowels.length})
          </Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {activeTab === "letters" ? (
          <>
            <View style={styles.controlsRow}>
              <Text style={[styles.helperText, { color: theme.textSecondary }]}>
                Tik op een kaart voor vormen, of op de luidspreker voor audio.
              </Text>
              <Pressable
                onPress={toggleSortOrder}
                style={({ pressed }) => [
                  styles.sortPill,
                  {
                    backgroundColor: theme.surfaceElevated,
                    borderColor: theme.border,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <ArrowUpDown size={13} color={theme.primary} />
                <Text style={[styles.sortLabel, { color: theme.textPrimary }]}>
                  {sortOrder === "syriac" ? "Aramees" : "Latijn A–Ž"}
                </Text>
              </Pressable>
            </View>

            <View style={styles.letterGrid}>
              {letters.map((letter) => {
                const isRightOnly = letter.joiningType === "right_only";
                const isExampleWordAudio = letter.audioKind === "example_word";
                return (
                  <Pressable
                    key={letter.id}
                    onPress={() => {
                      Haptics.selectionAsync();
                      setSelectedLetter(letter);
                    }}
                    style={({ pressed }) => [
                      styles.letterCard,
                      {
                        backgroundColor: theme.surfaceElevated,
                        borderColor: theme.border,
                        opacity: pressed ? 0.82 : 1,
                      },
                    ]}
                  >
                    <View style={styles.cardTopRow}>
                      <Text style={[styles.latinChar, { color: theme.primary }]}>
                        {letter.latinChar}
                      </Text>
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          suraytAudio.playPronunciation(
                            letter.id,
                            letter.audioUrl,
                            1.0,
                            letter.audioAltUrl
                          );
                        }}
                        hitSlop={8}
                        style={[
                          styles.miniAudioBtn,
                          {
                            backgroundColor: isExampleWordAudio
                              ? theme.terracottaSoft
                              : theme.primarySoft,
                          },
                        ]}
                        accessibilityLabel={
                          isExampleWordAudio
                            ? `Beluister voorbeeldwoord voor ${letter.nameLat}`
                            : `Beluister letternaam ${letter.nameLat}`
                        }
                      >
                        <Volume2
                          size={13}
                          color={isExampleWordAudio ? theme.terracotta : theme.primary}
                        />
                      </Pressable>
                    </View>

                    <Text style={[styles.cardSerto, { color: theme.textPrimary }]}>
                      {padSertoText(letter.sertoIsolated)}
                    </Text>

                    <Text
                      style={[styles.cardName, { color: theme.textSecondary }]}
                      numberOfLines={1}
                    >
                      {letter.nameLat}
                    </Text>

                    <View
                      style={[
                        styles.joinDot,
                        { backgroundColor: isRightOnly ? theme.terracotta : theme.olive },
                      ]}
                    />
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.legendRow}>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: theme.olive }]} />
                <Text style={[styles.legendText, { color: theme.textMuted }]}>
                  Tweezijdig verbindend
                </Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: theme.terracotta }]} />
                <Text style={[styles.legendText, { color: theme.textMuted }]}>
                  Alleen rechts verbindend
                </Text>
              </View>
            </View>
            <Text style={[styles.audioLegendNote, { color: theme.textMuted }]}>
              Rode luidspreker = letternaam · Oranje luidspreker = voorbeeldwoord (uitgebreide
              Surayt-letter)
            </Text>
          </>
        ) : (
          <VowelTabView vowels={vowels} />
        )}
      </ScrollView>

      <LetterDetailModal letter={selectedLetter} onClose={() => setSelectedLetter(null)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 10,
  },
  backBtn: {
    padding: 4,
  },
  titleWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  title: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 18,
  },
  titleSerto: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 22,
    lineHeight: 34,
    paddingHorizontal: 6,
    includeFontPadding: true,
    writingDirection: "rtl",
  },
  practicePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
  },
  practicePillText: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 13,
    color: "#FFFFFF",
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
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 9,
    alignItems: "center",
  },
  tabLabel: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 13,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 36,
  },
  controlsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 12,
  },
  helperText: {
    flex: 1,
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 12,
    lineHeight: 17,
  },
  sortPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  sortLabel: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 12,
  },
  letterGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  letterCard: {
    width: "31.2%",
    borderRadius: 16,
    borderWidth: 1,
    paddingTop: 8,
    paddingBottom: 10,
    paddingHorizontal: 8,
    alignItems: "center",
    position: "relative",
  },
  cardTopRow: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  latinChar: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 13,
  },
  miniAudioBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  cardSerto: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 36,
    lineHeight: 54,
    paddingHorizontal: 8,
    includeFontPadding: true,
    writingDirection: "rtl",
    marginVertical: 2,
  },
  cardName: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 11,
  },
  joinDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 6,
  },
  legendRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 18,
    marginTop: 18,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 12,
  },
  audioLegendNote: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 11,
    textAlign: "center",
    marginTop: 8,
  },
});
