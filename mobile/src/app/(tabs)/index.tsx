import React, { useCallback, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import {
  Flame,
  Volume2,
  ArrowRight,
  Layers,
  BookOpen,
  CheckCircle2,
} from "lucide-react-native";
import { useSuryoyeTheme } from "../../theme/colors";
import { useAppStore } from "../../store/useAppStore";
import { getLevelProgress } from "../../engine/levels";
import { syncUserStatsFromDb } from "../../engine/tracker";
import {
  getAllLessonsWithProgress,
  LessonWithProgress,
} from "../../db/queries/lessons";
import {
  getVocabularyBreakdown,
  VocabularyBreakdown,
} from "../../db/queries/analytics";
import { getRawSqlite } from "../../db/client";
import { WordRow } from "../../db/schema";
import { suraytAudio } from "../../engine/audio";
import { DualScriptText } from "../../components/typography/DualScriptText";
import { LevelBadge } from "../../components/suryoye-ui/LevelBadge";

function getTimeBasedSuraytGreeting() {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) {
    return {
      serto: "ܒܪܺܝܟ݂ ܨܰܦܪܐ",
      latin: "Brix ṣafro",
      nl: "Goedemorgen",
    };
  }
  if (hour >= 18 || hour < 5) {
    return {
      serto: "ܒܪܺܝܟ݂ ܪܰܡܫܐ",
      latin: "Brix ramšo",
      nl: "Goedenavond",
    };
  }
  return {
    serto: "ܫܠܳܡܐ ܥܰܠܽܘܟ݂",
    latin: "Šlomo ʻalux",
    nl: "Welkom terug",
  };
}

export default function DashboardScreen() {
  const theme = useSuryoyeTheme();
  const router = useRouter();

  const totalXp = useAppStore((s) => s.totalXp);
  const todayXp = useAppStore((s) => s.todayXp);
  const dailyGoalXp = useAppStore((s) => s.dailyGoalXp);
  const currentStreak = useAppStore((s) => s.currentStreak);

  const [nextLesson, setNextLesson] = useState<LessonWithProgress | null>(null);
  const [breakdown, setBreakdown] = useState<VocabularyBreakdown | null>(null);
  const [wordOfTheDay, setWordOfTheDay] = useState<WordRow | null>(null);

  const levelProg = getLevelProgress(totalXp);
  const greeting = getTimeBasedSuraytGreeting();

  useFocusEffect(
    useCallback(() => {
      let active = true;
      try {
        syncUserStatsFromDb();
      } catch {}
      (async () => {
        const allLessons = await getAllLessonsWithProgress();
        const vocStats = getVocabularyBreakdown();

        // Kies de eerste les die nog niet 100% voltooid is
        const recommended =
          allLessons.find((l) => l.progressPercent < 100) ?? allLessons[0] ?? null;

        // Kies een deterministisch 'Woord van de Dag' uit de database
        const rawDb = getRawSqlite();
        const daySeed = new Date().getDate() + new Date().getMonth() * 31;
        const wotdRow = rawDb.getFirstSync<any>(
          `SELECT * FROM words ORDER BY id LIMIT 1 OFFSET ?`,
          [daySeed % Math.max(1, vocStats.total)]
        );

        if (active) {
          setNextLesson(recommended);
          setBreakdown(vocStats);
          if (wotdRow) {
            setWordOfTheDay({
              id: wotdRow.id,
              lessonId: wotdRow.lesson_id,
              suraytLat: wotdRow.surayt_lat,
              suraytLatSearch: wotdRow.surayt_lat_search,
              suraytSerto: wotdRow.surayt_serto,
              suraytSertoUnvocalized: wotdRow.surayt_serto_unvocalized,
              rootRadicals: wotdRow.root_radicals,
              partOfSpeech: wotdRow.part_of_speech,
              gender: wotdRow.gender,
              pluralLat: wotdRow.plural_lat,
              pluralSerto: wotdRow.plural_serto,
              translationNl: wotdRow.translation_nl,
              translationEn: wotdRow.translation_en,
              translationDe: wotdRow.translation_de,
              audioUrl: wotdRow.audio_url,
              audioLocal: wotdRow.audio_local,
              cefrLevel: wotdRow.cefr_level,
              category: wotdRow.category,
            });
          }
        }
      })();
      return () => {
        active = false;
      };
    }, [])
  );

  const dailyGoalReached = todayXp >= dailyGoalXp;
  const dueCount = breakdown?.dueNowCount ?? 0;
  const totalWords = breakdown?.total ?? 1329;

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* 1. Compacte Top Header: Begroeting + Streak & Unieke Level Badge */}
        <View style={styles.heroHeader}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={[styles.greetingNl, { color: theme.textMuted }]}>
              {greeting.nl.toUpperCase()}
            </Text>
            <DualScriptText
              serto={greeting.serto}
              latin={greeting.latin}
              variant="xl"
              bold
              interactiveToggle
            />
          </View>

          <View style={styles.headerPills}>
            <View
              style={[
                styles.statPill,
                {
                  backgroundColor: dailyGoalReached ? theme.oliveSoft : theme.goldSoft,
                  borderColor: dailyGoalReached ? theme.olive : theme.gold,
                },
              ]}
            >
              <Flame
                size={15}
                color={dailyGoalReached ? theme.olive : theme.saffron}
                fill={dailyGoalReached ? theme.olive : theme.saffron}
              />
              <Text style={[styles.statPillText, { color: theme.textPrimary }]}>
                {currentStreak}
              </Text>
            </View>

            <View
              style={[
                styles.statPill,
                {
                  backgroundColor: theme.surfaceElevated,
                  borderColor: levelProg.tier.primaryColor,
                  paddingLeft: 4,
                  paddingRight: 10,
                  paddingVertical: 3,
                },
              ]}
            >
              <LevelBadge tier={levelProg.tier} size={24} />
              <Text style={[styles.statPillText, { color: theme.textPrimary }]}>
                Lvl {levelProg.level}
              </Text>
            </View>
          </View>
        </View>

        {/* Zuivere Level-Voortgangsstrip (nooit meer overvol op dagdoel!) */}
        <View style={styles.dailyStrip}>
          <View style={styles.dailyStripRow}>
            <Text style={[styles.dailyRankLabel, { color: theme.textSecondary }]}>
              {levelProg.tier.titleSuraytLat} · {levelProg.tier.titleNl}
            </Text>
            <Text style={[styles.dailyXpLabel, { color: levelProg.tier.primaryColor }]}>
              {levelProg.xpIntoLevel} / {levelProg.xpForNextLevel} XP
            </Text>
          </View>
          <View style={[styles.dailyTrack, { backgroundColor: theme.surface }]}>
            <View
              style={[
                styles.dailyFill,
                {
                  width: `${Math.max(levelProg.progressPercent, levelProg.xpIntoLevel > 0 ? 3 : 0)}%`,
                  backgroundColor: levelProg.tier.primaryColor,
                },
              ]}
            />
          </View>
        </View>

        {/* 2. HERO LES-KAART (Volledig karmozijnrood — dé primaire actie) */}
        {nextLesson && (
          <Pressable
            onPress={async () => {
              await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.push(`/lesson/${nextLesson.id}` as any);
            }}
            style={({ pressed }) => [
              styles.heroCard,
              {
                backgroundColor: theme.primary,
                opacity: pressed ? 0.94 : 1,
                transform: [{ scale: pressed ? 0.985 : 1 }],
              },
            ]}
          >
            <View style={styles.heroTopRow}>
              <Text style={styles.heroKicker}>VOLGENDE LES</Text>
              <View style={styles.heroCefrPill}>
                <Text style={styles.heroCefrText}>{nextLesson.cefrLevel}</Text>
              </View>
            </View>

            <DualScriptText
              serto={nextLesson.titleSuraytSerto}
              latin={nextLesson.titleSuraytLat}
              variant="xl"
              bold
              color="#FFFFFF"
              subtitleColor="rgba(255, 255, 255, 0.8)"
            />

            <Text style={styles.heroTitleNl}>{nextLesson.titleNl}</Text>

            {/* Voortgang binnen deze les */}
            <View style={styles.heroProgressWrap}>
              <View style={styles.heroProgressTrack}>
                <View
                  style={[
                    styles.heroProgressFill,
                    { width: `${nextLesson.progressPercent}%` },
                  ]}
                />
              </View>
              <Text style={styles.heroProgressMeta}>
                {nextLesson.learnedWords}/{nextLesson.totalWords} woorden
              </Text>
            </View>

            {/* Contrasterende witte CTA knop */}
            <View style={styles.heroFooterRow}>
              <Text style={styles.heroLocationHint} numberOfLines={1}>
                {nextLesson.locationTheme}
              </Text>
              <View style={styles.heroCtaBtn}>
                <Text style={[styles.heroCtaText, { color: theme.primary }]}>
                  Start Les
                </Text>
                <ArrowRight size={15} color={theme.primary} />
              </View>
            </View>
          </Pressable>
        )}

        {/* 3. 2-KOLOMS BENTO GRID (Herhalen + Woordenboek naast elkaar) */}
        <View style={styles.bentoRow}>
          {/* Links: SRS Herhalen (Olijf-accent) */}
          <Pressable
            onPress={async () => {
              await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.push("/(tabs)/review" as any);
            }}
            style={({ pressed }) => [
              styles.bentoTile,
              {
                backgroundColor: theme.oliveSoft,
                borderColor: theme.olive,
                opacity: pressed ? 0.9 : 1,
                transform: [{ scale: pressed ? 0.97 : 1 }],
              },
            ]}
          >
            <View style={[styles.bentoIconWrap, { backgroundColor: theme.olive }]}>
              {dueCount > 0 ? (
                <Layers size={18} color="#FFFFFF" />
              ) : (
                <CheckCircle2 size={18} color="#FFFFFF" />
              )}
            </View>

            <Text style={[styles.bentoMetric, { color: theme.textPrimary }]}>
              {dueCount > 0 ? dueCount : "Klaar"}
            </Text>
            <Text style={[styles.bentoTitle, { color: theme.textPrimary }]}>
              Oefenen
            </Text>
            <Text style={[styles.bentoSub, { color: theme.textSecondary }]}>
              {dueCount > 0 ? "woorden klaar" : "Flashcards"}
            </Text>
          </Pressable>

          {/* Rechts: Woordenboek (Goud-accent) */}
          <Pressable
            onPress={async () => {
              await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.push("/(tabs)/dictionary" as any);
            }}
            style={({ pressed }) => [
              styles.bentoTile,
              {
                backgroundColor: theme.goldSoft,
                borderColor: theme.gold,
                opacity: pressed ? 0.9 : 1,
                transform: [{ scale: pressed ? 0.97 : 1 }],
              },
            ]}
          >
            <View style={[styles.bentoIconWrap, { backgroundColor: theme.saffron }]}>
              <BookOpen size={18} color="#FFFFFF" />
            </View>

            <Text style={[styles.bentoMetric, { color: theme.textPrimary }]}>
              {totalWords.toLocaleString("nl-NL")}
            </Text>
            <Text style={[styles.bentoTitle, { color: theme.textPrimary }]}>
              Woordenboek
            </Text>
            <Text style={[styles.bentoSub, { color: theme.textSecondary }]}>
              Zoek & luister
            </Text>
          </Pressable>
        </View>

        {/* 4. WOORD VAN DE DAG — Audio Spotlight Kaart (Terracotta linker-accent) */}
        {wordOfTheDay && (
          <View
            style={[
              styles.wotdCard,
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: theme.border,
                borderLeftColor: theme.terracotta,
              },
            ]}
          >
            <View style={styles.wotdTopRow}>
              <Text style={[styles.wotdKicker, { color: theme.terracotta }]}>
                WOORD VAN DE DAG · {wordOfTheDay.category.toUpperCase()}
              </Text>
              <Text style={[styles.wotdCefr, { color: theme.textMuted }]}>
                {wordOfTheDay.cefrLevel}
              </Text>
            </View>

            <View style={styles.wotdMainRow}>
              <View style={{ flex: 1, paddingRight: 12 }}>
                <DualScriptText
                  serto={wordOfTheDay.suraytSerto}
                  sertoUnvocalized={wordOfTheDay.suraytSertoUnvocalized}
                  latin={wordOfTheDay.suraytLat}
                  variant="2xl"
                  bold
                  interactiveToggle
                />
              </View>

              <Pressable
                onPress={async () => {
                  await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  suraytAudio.playPronunciation(
                    wordOfTheDay.id,
                    wordOfTheDay.audioUrl
                  );
                }}
                style={({ pressed }) => [
                  styles.audioCircleBtn,
                  {
                    backgroundColor: theme.terracotta,
                    opacity: pressed ? 0.85 : 1,
                    transform: [{ scale: pressed ? 0.94 : 1 }],
                  },
                ]}
              >
                <Volume2 size={22} color="#FFFFFF" />
              </Pressable>
            </View>

            <View
              style={[
                styles.wotdFooter,
                { backgroundColor: theme.surface, borderTopColor: theme.border },
              ]}
            >
              <Text style={[styles.wotdTranslation, { color: theme.textPrimary }]}>
                {wordOfTheDay.translationNl}
              </Text>
              {wordOfTheDay.rootRadicals && (
                <Text style={[styles.wotdRoot, { color: theme.terracotta }]}>
                  Wortel: {wordOfTheDay.rootRadicals}
                </Text>
              )}
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 28,
  },

  /* 1. Header & Inline Daily Strip */
  heroHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  greetingNl: {
    fontFamily: "NotoSans-Bold",
    fontSize: 11,
    letterSpacing: 1.1,
    marginBottom: 2,
  },
  headerPills: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  statPill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    gap: 5,
  },
  statPillText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 13,
  },
  dailyStrip: {
    marginBottom: 16,
  },
  dailyStripRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  dailyRankLabel: {
    fontFamily: "NotoSans-Regular",
    fontSize: 12,
  },
  dailyXpLabel: {
    fontFamily: "NotoSans-Bold",
    fontSize: 12,
  },
  dailyTrack: {
    height: 6,
    borderRadius: 999,
    overflow: "hidden",
  },
  dailyFill: {
    height: "100%",
    borderRadius: 999,
  },

  /* 2. Hero Lesson Card (Full Crimson) */
  heroCard: {
    borderRadius: 22,
    padding: 18,
    marginBottom: 14,
    elevation: 4,
    shadowColor: "#8C1D24",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 12,
  },
  heroTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  heroKicker: {
    fontFamily: "NotoSans-Bold",
    fontSize: 11,
    letterSpacing: 1.2,
    color: "rgba(255, 255, 255, 0.78)",
  },
  heroCefrPill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
  },
  heroCefrText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 12,
    color: "#FFFFFF",
  },
  heroTitleNl: {
    fontFamily: "NotoSans-Bold",
    fontSize: 16,
    color: "#FFFFFF",
    marginTop: 8,
  },
  heroProgressWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 12,
    marginBottom: 16,
  },
  heroProgressTrack: {
    flex: 1,
    height: 6,
    borderRadius: 999,
    backgroundColor: "rgba(255, 255, 255, 0.25)",
    overflow: "hidden",
  },
  heroProgressFill: {
    height: "100%",
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
  },
  heroProgressMeta: {
    fontFamily: "NotoSans-Bold",
    fontSize: 12,
    color: "rgba(255, 255, 255, 0.9)",
  },
  heroFooterRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  heroLocationHint: {
    fontFamily: "NotoSans-Regular",
    fontSize: 12,
    color: "rgba(255, 255, 255, 0.78)",
    flex: 1,
    paddingRight: 10,
  },
  heroCtaBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
    gap: 6,
  },
  heroCtaText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 13,
  },

  /* 3. 2-Column Bento Grid */
  bentoRow: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 14,
  },
  bentoTile: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1,
    padding: 15,
  },
  bentoIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  bentoMetric: {
    fontFamily: "NotoSans-Bold",
    fontSize: 22,
    marginBottom: 2,
  },
  bentoTitle: {
    fontFamily: "NotoSans-Bold",
    fontSize: 14,
  },
  bentoSub: {
    fontFamily: "NotoSans-Regular",
    fontSize: 12,
    marginTop: 2,
  },

  /* 4. Word of the Day — Audio Spotlight Card */
  wotdCard: {
    borderRadius: 18,
    borderWidth: 1,
    borderLeftWidth: 4,
    overflow: "hidden",
  },
  wotdTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 6,
  },
  wotdKicker: {
    fontFamily: "NotoSans-Bold",
    fontSize: 11,
    letterSpacing: 1,
  },
  wotdCefr: {
    fontFamily: "NotoSans-Bold",
    fontSize: 11,
  },
  wotdMainRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  audioCircleBtn: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: "center",
    justifyContent: "center",
    elevation: 2,
  },
  wotdFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderTopWidth: 1,
  },
  wotdTranslation: {
    fontFamily: "NotoSans-Bold",
    fontSize: 15,
    flex: 1,
  },
  wotdRoot: {
    fontFamily: "NotoSans-Bold",
    fontSize: 12,
    marginLeft: 10,
  },
});
