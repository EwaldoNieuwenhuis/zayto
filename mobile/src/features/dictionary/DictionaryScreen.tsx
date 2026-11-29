import React, { useCallback, useMemo, useState } from "react";
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { BookOpen, BookText, Languages, Search, Volume2 } from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { DualScriptText } from "../../components/typography/DualScriptText";
import { studyContentRepository, wordRepository } from "../../core/db/repositories";
import { VerbConjugationRow, WordRow } from "../../db/schema";
import { suraytAudio } from "../../engine/audio";
import { useSuryoyeTheme } from "../../theme/colors";
import { SURAYT_FONTS } from "../../theme/typography";
import { VerbConjugationModal } from "./components/VerbConjugationModal";

/**
 * Offline Surayt-Dutch dictionary with instant search, verified pronunciation playback,
 * and Surcofo verb conjugation sheets for conjugated verbs.
 */
export default function DictionaryScreen() {
  const theme = useSuryoyeTheme();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [onlyVerbs, setOnlyVerbs] = useState(false);
  const [results, setResults] = useState<WordRow[]>(() => wordRepository.searchDictionary(""));
  const [selectedVerb, setSelectedVerb] = useState<WordRow | null>(null);
  const [selectedConjugations, setSelectedConjugations] = useState<VerbConjugationRow[]>([]);

  const conjugatedWordIds = useMemo(() => studyContentRepository.getWordIdsWithConjugations(), []);

  const handleSearch = useCallback((text: string) => {
    setQuery(text);
    setResults(wordRepository.searchDictionary(text));
  }, []);

  useFocusEffect(
    useCallback(() => {
      setResults(wordRepository.searchDictionary(query));
    }, [query])
  );

  const displayedResults = useMemo(() => {
    const withAudio = results.filter((w) => Boolean(w.audioUrl));
    if (!onlyVerbs) return withAudio;
    return withAudio.filter((w) => conjugatedWordIds.has(w.id));
  }, [results, onlyVerbs, conjugatedWordIds]);

  const handlePlayAudio = (word: WordRow) => {
    Haptics.selectionAsync();
    suraytAudio.playPronunciation(word.id, word.audioUrl, 1.0, word.audioAltUrl);
  };

  const handleOpenConjugations = (word: WordRow) => {
    Haptics.selectionAsync();
    setSelectedConjugations(studyContentRepository.getVerbConjugationsByWordId(word.id));
    setSelectedVerb(word);
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <Text style={[styles.kicker, { color: theme.textSecondary }]}>
          OFFLINE SURAYT NASLAGWERK
        </Text>
        <Text style={[styles.screenTitle, { color: theme.textPrimary }]}>Woordenboek</Text>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.refModeRow}
        >
          <View
            style={[styles.refChip, { backgroundColor: theme.primary, borderColor: theme.primary }]}
          >
            <Search size={13} color="#FFFFFF" />
            <Text style={[styles.refChipText, { color: "#FFFFFF" }]}>Woorden</Text>
          </View>
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              router.push("/alphabet" as any);
            }}
            style={({ pressed }) => [
              styles.refChip,
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: theme.border,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Languages size={13} color={theme.primary} />
            <Text style={[styles.refChipText, { color: theme.textPrimary }]}>Alfabet</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              router.push("/reading" as any);
            }}
            style={({ pressed }) => [
              styles.refChip,
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: theme.border,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <BookOpen size={13} color={theme.primary} />
            <Text style={[styles.refChipText, { color: theme.textPrimary }]}>Verhalen</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              router.push("/reading?tab=surcofo" as any);
            }}
            style={({ pressed }) => [
              styles.refChip,
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: theme.border,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <BookText size={13} color={theme.primary} />
            <Text style={[styles.refChipText, { color: theme.textPrimary }]}>Surcofo</Text>
          </Pressable>
        </ScrollView>

        <View
          style={[
            styles.searchBox,
            { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
          ]}
        >
          <Search size={18} color={theme.textMuted} />
          <TextInput
            value={query}
            onChangeText={handleSearch}
            placeholder="Zoek woord (bijv. slomo, bayto, water)..."
            placeholderTextColor={theme.textMuted}
            style={[styles.searchInput, { color: theme.textPrimary }]}
            autoCapitalize="none"
            autoCorrect={false}
          />
        </View>

        <View style={styles.filterRow}>
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              setOnlyVerbs((prev) => !prev);
            }}
            style={[
              styles.filterChip,
              {
                backgroundColor: onlyVerbs ? theme.primary : theme.surfaceElevated,
                borderColor: onlyVerbs ? theme.primary : theme.border,
              },
            ]}
          >
            <BookText size={13} color={onlyVerbs ? "#FFFFFF" : theme.primary} />
            <Text
              style={[styles.filterLabel, { color: onlyVerbs ? "#FFFFFF" : theme.textPrimary }]}
            >
              Werkwoorden met vervoegingen ({conjugatedWordIds.size})
            </Text>
          </Pressable>
        </View>
      </View>

      <FlatList
        data={displayedResults}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => {
          const hasConjugations = conjugatedWordIds.has(item.id);
          return (
            <View
              style={[
                styles.wordCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <View style={styles.wordInfo}>
                <DualScriptText
                  serto={item.suraytSerto}
                  sertoUnvocalized={item.suraytSertoUnvocalized}
                  latin={item.suraytLat}
                  variant="md"
                />
                <Text style={[styles.translation, { color: theme.textSecondary }]}>
                  {item.translationNl}
                </Text>
                {item.rootRadicals && (
                  <Text style={[styles.root, { color: theme.textMuted }]}>
                    Wortel: {item.rootRadicals}
                  </Text>
                )}
                {hasConjugations && (
                  <Pressable
                    onPress={() => handleOpenConjugations(item)}
                    style={({ pressed }) => [
                      styles.conjPill,
                      {
                        backgroundColor: theme.oliveSoft,
                        opacity: pressed ? 0.8 : 1,
                      },
                    ]}
                  >
                    <BookText size={12} color={theme.olive} />
                    <Text style={[styles.conjPillText, { color: theme.olive }]}>Vervoegingen</Text>
                  </Pressable>
                )}
              </View>

              {Boolean(item.audioUrl || item.audioAltUrl) && (
                <Pressable
                  onPress={() => handlePlayAudio(item)}
                  style={[styles.audioBtn, { backgroundColor: theme.surfaceElevated }]}
                >
                  <Volume2 size={20} color={theme.primary} />
                </Pressable>
              )}
            </View>
          );
        }}
      />

      <VerbConjugationModal
        word={selectedVerb}
        conjugations={selectedConjugations}
        onClose={() => setSelectedVerb(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  header: { padding: 16, paddingBottom: 8 },
  kicker: {
    fontSize: 11,
    fontFamily: SURAYT_FONTS.latinBold,
    letterSpacing: 1.2,
    textTransform: "uppercase",
  },
  screenTitle: { fontSize: 24, fontFamily: SURAYT_FONTS.latinBold, marginVertical: 6 },
  refModeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingTop: 4,
    paddingBottom: 6,
  },
  refChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  refChipText: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 12,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 8,
  },
  searchInput: { flex: 1, marginLeft: 8, fontSize: 15, fontFamily: SURAYT_FONTS.latinRegular },
  filterRow: {
    flexDirection: "row",
    marginTop: 10,
  },
  filterChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  filterLabel: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 12,
  },
  listContent: { padding: 16, paddingTop: 8 },
  wordCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 10,
  },
  wordInfo: { flex: 1, marginRight: 12 },
  translation: { fontSize: 14, fontFamily: SURAYT_FONTS.latinRegular, marginTop: 4 },
  root: { fontSize: 11, fontFamily: SURAYT_FONTS.latinRegular, marginTop: 2 },
  conjPill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  conjPillText: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 11,
  },
  audioBtn: { padding: 10, borderRadius: 10 },
});
