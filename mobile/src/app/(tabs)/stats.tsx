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
  BookCheck,
  Check,
  Flame,
  Play,
  Volume2,
} from "lucide-react-native";
import { useSuryoyeTheme } from "../../theme/colors";
import { useAppStore } from "../../store/useAppStore";
import { getLevelProgress } from "../../engine/levels";
import { syncUserStatsFromDb } from "../../engine/tracker";
import {
  getStruggleWords,
  getVocabularyBreakdown,
  getYearlyActivityHeatmap,
  HeatmapDayCell,
  StruggleWordItem,
  VocabularyBreakdown,
} from "../../db/queries/analytics";
import { suraytAudio } from "../../engine/audio";
import { DualScriptText } from "../../components/typography/DualScriptText";
import { LevelBadge } from "../../components/suryoye-ui/LevelBadge";

const DAY_LABELS_NL = ["Zo", "Ma", "Di", "Wo", "Do", "Vr", "Za"];

function getShortDayNl(dateIso: string): string {
  const [y, m, d] = dateIso.split("-").map(Number);
  if (!y || !m || !d) return "";
  const dt = new Date(y, m - 1, d);
  return DAY_LABELS_NL[dt.getDay()] ?? "";
}

export default function ProgressScreen() {
  const theme = useSuryoyeTheme();
  const router = useRouter();

  const currentStreak = useAppStore((s) => s.currentStreak);
  const longestStreak = useAppStore((s) => s.longestStreak);
  const totalXp = useAppStore((s) => s.totalXp);

  const [weekCells, setWeekCells] = useState<HeatmapDayCell[]>([]);
  const [breakdown, setBreakdown] = useState<VocabularyBreakdown>({
    total: 1345,
    newCount: 1345,
    learningCount: 0,
    reviewCount: 0,
    masteredCount: 0,
    dueNowCount: 0,
    avgFluencyMs: 0,
  });
  const [struggleWords, setStruggleWords] = useState<StruggleWordItem[]>([]);

  useFocusEffect(
    useCallback(() => {
      try {
        syncUserStatsFromDb();
      } catch {}
      setWeekCells(getYearlyActivityHeatmap(7));
      setBreakdown(getVocabularyBreakdown());
      setStruggleWords(getStruggleWords(5));
    }, [])
  );

  const levelProg = getLevelProgress(totalXp);

  const learnedTotal =
    breakdown.learningCount + breakdown.reviewCount + breakdown.masteredCount;
  const inProgressCount = breakdown.learningCount + breakdown.reviewCount;
  const safeTotal = Math.max(1, breakdown.total);
  const masteredPct = (breakdown.masteredCount / safeTotal) * 100;
  const inProgressPct = (inProgressCount / safeTotal) * 100;
  const activeDaysThisWeek = weekCells.filter((c) => c.intensity > 0).length;

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.background }]}
      edges={["top"]}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.screenTitle, { color: theme.textPrimary }]}>
          Voortgang
        </Text>

        {/* 1. 3 Compacte Kerncijfers naast elkaar */}
        <View style={styles.kpiRow}>
          <View
            style={[
              styles.kpiCard,
              { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
            ]}
          >
            <BookCheck size={18} color={theme.olive} />
            <Text style={[styles.kpiValue, { color: theme.textPrimary }]}>
              {learnedTotal}
            </Text>
            <Text style={[styles.kpiLabel, { color: theme.textSecondary }]}>
              Geleerd
            </Text>
          </View>

          <View
            style={[
              styles.kpiCard,
              { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
            ]}
          >
            <Flame size={18} color={theme.saffron} />
            <Text style={[styles.kpiValue, { color: theme.textPrimary }]}>
              {currentStreak}d
            </Text>
            <Text style={[styles.kpiLabel, { color: theme.textSecondary }]}>
              Streak · Max {longestStreak}d
            </Text>
          </View>

          <View
            style={[
              styles.kpiCard,
              { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
            ]}
          >
            <LevelBadge tier={levelProg.tier} size={24} />
            <Text style={[styles.kpiValue, { color: theme.textPrimary }]}>
              Lvl {levelProg.level}
            </Text>
            <Text style={[styles.kpiLabel, { color: theme.textSecondary }]}>
              {totalXp} XP
            </Text>
          </View>
        </View>

        {/* 2. Deze Week (7 simpele dagen) */}
        <View
          style={[
            styles.card,
            { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
          ]}
        >
          <View style={styles.cardHeader}>
            <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
              Deze week
            </Text>
            <Text style={[styles.cardMeta, { color: theme.primary }]}>
              {activeDaysThisWeek} / 7 dagen
            </Text>
          </View>

          <View style={styles.weekRow}>
            {weekCells.map((cell, idx) => {
              const active = cell.intensity > 0;
              const isToday = idx === weekCells.length - 1;
              return (
                <View key={cell.dateIso} style={styles.dayCol}>
                  <View
                    style={[
                      styles.dayCircle,
                      {
                        backgroundColor: active ? theme.primary : theme.surface,
                        borderColor: isToday
                          ? theme.primary
                          : active
                          ? theme.primary
                          : theme.border,
                        borderWidth: isToday ? 2 : 1,
                      },
                    ]}
                  >
                    {active && <Check size={15} color="#FFFFFF" strokeWidth={3} />}
                  </View>
                  <Text
                    style={[
                      styles.dayLabel,
                      {
                        color: isToday ? theme.textPrimary : theme.textMuted,
                        fontFamily: isToday ? "NotoSans-Bold" : "NotoSans-Regular",
                      },
                    ]}
                  >
                    {getShortDayNl(cell.dateIso)}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>

        {/* 3. Woordenschat Voortgang (1 gesegmenteerde balk) */}
        <View
          style={[
            styles.card,
            { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
          ]}
        >
          <View style={styles.cardHeader}>
            <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
              Woordenschat
            </Text>
            <Text style={[styles.cardMeta, { color: theme.textSecondary }]}>
              {learnedTotal} / {breakdown.total.toLocaleString("nl-NL")}
            </Text>
          </View>

          <View style={[styles.progressTrack, { backgroundColor: theme.surface }]}>
            {masteredPct > 0 && (
              <View
                style={[
                  styles.progressSegment,
                  { width: `${masteredPct}%`, backgroundColor: theme.olive },
                ]}
              />
            )}
            {inProgressPct > 0 && (
              <View
                style={[
                  styles.progressSegment,
                  { width: `${inProgressPct}%`, backgroundColor: theme.saffron },
                ]}
              />
            )}
          </View>

          <View style={styles.legendRow}>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: theme.olive }]} />
              <View>
                <Text style={[styles.legendCount, { color: theme.textPrimary }]}>
                  {breakdown.masteredCount}
                </Text>
                <Text style={[styles.legendLabel, { color: theme.textSecondary }]}>
                  Beheerst
                </Text>
              </View>
            </View>

            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: theme.saffron }]} />
              <View>
                <Text style={[styles.legendCount, { color: theme.textPrimary }]}>
                  {inProgressCount}
                </Text>
                <Text style={[styles.legendLabel, { color: theme.textSecondary }]}>
                  Aan het leren
                </Text>
              </View>
            </View>

            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: theme.border }]} />
              <View>
                <Text style={[styles.legendCount, { color: theme.textPrimary }]}>
                  {breakdown.newCount}
                </Text>
                <Text style={[styles.legendLabel, { color: theme.textSecondary }]}>
                  Nieuw
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* 4. Moeilijke Woorden (Top 5, zonder jargon) */}
        <View
          style={[
            styles.card,
            { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
          ]}
        >
          <View style={styles.cardHeader}>
            <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
              Moeilijke woorden
            </Text>
            {struggleWords.length > 0 && (
              <Text style={[styles.cardMeta, { color: theme.terracotta }]}>
                Top {struggleWords.length}
              </Text>
            )}
          </View>

          {struggleWords.length === 0 ? (
            <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
              Nog geen moeilijke woorden. Zodra je woordjes oefent, verschijnen de lastigste hier vanzelf zodat je ze gericht kunt herhalen.
            </Text>
          ) : (
            <View>
              <Pressable
                onPress={async () => {
                  await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  router.push("/(tabs)/review?mode=struggle" as any);
                }}
                style={({ pressed }) => [
                  styles.practiceBtn,
                  { backgroundColor: theme.primary, opacity: pressed ? 0.9 : 1 },
                ]}
              >
                <Play size={14} color="#FFFFFF" fill="#FFFFFF" />
                <Text style={styles.practiceBtnText}>Oefen deze woorden</Text>
              </Pressable>

              {struggleWords.map((item, idx) => (
                <View
                  key={item.id}
                  style={[
                    styles.wordRow,
                    idx < struggleWords.length - 1 && {
                      borderBottomWidth: 1,
                      borderBottomColor: theme.border,
                    },
                  ]}
                >
                  <View style={{ flex: 1, paddingRight: 10 }}>
                    <DualScriptText
                      serto={item.suraytSerto}
                      latin={item.suraytLat}
                      variant="md"
                      bold
                    />
                    <Text
                      style={[styles.wordTrans, { color: theme.textSecondary }]}
                    >
                      {item.translationNl}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.missPill,
                      { backgroundColor: theme.primarySoft },
                    ]}
                  >
                    <Text style={[styles.missText, { color: theme.primary }]}>
                      {Math.max(1, item.lapses)}x fout
                    </Text>
                  </View>

                  <Pressable
                    onPress={async () => {
                      await Haptics.selectionAsync();
                      suraytAudio.playPronunciation(item.id, item.audioUrl);
                    }}
                    style={[
                      styles.audioBtn,
                      { backgroundColor: theme.surface, borderColor: theme.border },
                    ]}
                  >
                    <Volume2 size={16} color={theme.primary} />
                  </Pressable>
                </View>
              ))}
            </View>
          )}
        </View>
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
    paddingTop: 12,
    paddingBottom: 32,
  },
  screenTitle: {
    fontFamily: "NotoSans-Bold",
    fontSize: 24,
    marginBottom: 16,
  },
  kpiRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 14,
  },
  kpiCard: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: "center",
  },
  kpiValue: {
    fontFamily: "NotoSans-Bold",
    fontSize: 20,
    marginTop: 6,
  },
  kpiLabel: {
    fontFamily: "NotoSans-Regular",
    fontSize: 11,
    marginTop: 2,
    textAlign: "center",
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    marginBottom: 14,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 14,
  },
  cardTitle: {
    fontFamily: "NotoSans-Bold",
    fontSize: 16,
  },
  cardMeta: {
    fontFamily: "NotoSans-Bold",
    fontSize: 12,
  },
  weekRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  dayCol: {
    alignItems: "center",
    gap: 6,
  },
  dayCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  dayLabel: {
    fontSize: 11,
  },
  progressTrack: {
    height: 10,
    borderRadius: 999,
    overflow: "hidden",
    flexDirection: "row",
    marginBottom: 16,
  },
  progressSegment: {
    height: "100%",
  },
  legendRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendCount: {
    fontFamily: "NotoSans-Bold",
    fontSize: 15,
  },
  legendLabel: {
    fontFamily: "NotoSans-Regular",
    fontSize: 11,
  },
  emptyText: {
    fontFamily: "NotoSans-Regular",
    fontSize: 13,
    lineHeight: 20,
  },
  practiceBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 11,
    borderRadius: 12,
    gap: 8,
    marginBottom: 10,
  },
  practiceBtnText: {
    fontFamily: "NotoSans-Bold",
    color: "#FFFFFF",
    fontSize: 13,
  },
  wordRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    gap: 8,
  },
  wordTrans: {
    fontFamily: "NotoSans-Regular",
    fontSize: 13,
    marginTop: 2,
  },
  missPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  missText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 11,
  },
  audioBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
