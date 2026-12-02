import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ArrowRight } from "lucide-react-native";
import { ScriptCategoryProgress, ScriptMasteryBreakdown } from "../../../core/db/repositories";
import { useSuryoyeTheme } from "../../../theme/colors";
import { padSertoText, SURAYT_FONTS } from "../../../theme/typography";
import { formatVowelCarrierSerto } from "../../alphabet/engine/alphabetQuiz";

interface ScriptMasteryCardProps {
  mastery: ScriptMasteryBreakdown;
  onPracticeWeak: () => void;
  onOpenAlphabet: () => void;
}

function CategoryBar({
  label,
  progress,
}: {
  label: string;
  progress: ScriptCategoryProgress;
}) {
  const theme = useSuryoyeTheme();
  const safeTotal = Math.max(1, progress.total);
  const masteredPct = (progress.mastered / safeTotal) * 100;
  const learningOnly = Math.max(0, progress.learned - progress.mastered);
  const learningPct = (learningOnly / safeTotal) * 100;

  return (
    <View style={styles.catRow}>
      <View style={styles.catHeader}>
        <Text style={[styles.catLabel, { color: theme.textPrimary }]}>{label}</Text>
        <Text style={[styles.catCount, { color: theme.textSecondary }]}>
          {progress.learned}/{progress.total}
          {progress.mastered > 0 && (
            <Text style={{ color: theme.olive }}> ({progress.mastered} beheerst)</Text>
          )}
        </Text>
      </View>
      <View style={[styles.track, { backgroundColor: theme.surface }]}>
        {masteredPct > 0 && (
          <View
            style={[styles.segment, { width: `${masteredPct}%`, backgroundColor: theme.olive }]}
          />
        )}
        {learningPct > 0 && (
          <View
            style={[styles.segment, { width: `${learningPct}%`, backgroundColor: theme.saffron }]}
          />
        )}
      </View>
    </View>
  );
}

export const ScriptMasteryCard: React.FC<ScriptMasteryCardProps> = ({
  mastery,
  onPracticeWeak,
  onOpenAlphabet,
}) => {
  const theme = useSuryoyeTheme();

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
      ]}
    >
      <View style={styles.cardHeader}>
        <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>Schriftbeheersing</Text>
        <Pressable onPress={onOpenAlphabet} hitSlop={8}>
          <Text style={[styles.cardLink, { color: theme.primary }]}>
            {mastery.learnedTotal}/{mastery.totalItems} tekens
          </Text>
        </Pressable>
      </View>

      <View style={styles.barsWrap}>
        <CategoryBar label="Basisletters" progress={mastery.baseLetters} />
        <CategoryBar label="Klankvarianten (Begadkefat)" progress={mastery.variants} />
        <CategoryBar label="Klinkers (Zow'e)" progress={mastery.vowels} />
      </View>

      {mastery.weakItems.length > 0 && (
        <View style={[styles.weakSection, { borderTopColor: theme.border }]}>
          <Text style={[styles.weakTitle, { color: theme.textSecondary }]}>
            Aandachtstekens uit je SRS
          </Text>
          <View style={styles.weakChipsRow}>
            {mastery.weakItems.map((item) => {
              const displaySerto =
                item.kind === "vowel" ? formatVowelCarrierSerto(item.serto) : item.serto;
              return (
                <View
                  key={item.id}
                  style={[
                    styles.weakChip,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}
                >
                  <Text style={[styles.weakSerto, { color: theme.primary }]}>
                    {padSertoText(displaySerto)}
                  </Text>
                  <Text style={[styles.weakSound, { color: theme.textSecondary }]}>
                    {item.sound}
                  </Text>
                </View>
              );
            })}
          </View>
          <Pressable
            onPress={onPracticeWeak}
            style={({ pressed }) => [
              styles.practiceBtn,
              { backgroundColor: theme.primarySoft, opacity: pressed ? 0.8 : 1 },
            ]}
          >
            <Text style={[styles.practiceBtnText, { color: theme.primary }]}>
              Oefen zwakke tekens (5 vragen)
            </Text>
            <ArrowRight size={15} color={theme.primary} />
          </Pressable>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    marginBottom: 14,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  cardTitle: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 16 },
  cardLink: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 13 },
  barsWrap: { gap: 10 },
  catRow: { gap: 4 },
  catHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  catLabel: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 12 },
  catCount: { fontFamily: SURAYT_FONTS.latinRegular, fontSize: 12 },
  track: {
    height: 8,
    borderRadius: 4,
    overflow: "hidden",
    flexDirection: "row",
  },
  segment: { height: "100%" },
  weakSection: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  weakTitle: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 12 },
  weakChipsRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  weakChip: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignItems: "center",
    minWidth: 48,
  },
  weakSerto: {
    fontFamily: SURAYT_FONTS.sertoRegular,
    fontSize: 22,
    lineHeight: 32,
    paddingHorizontal: 4,
    includeFontPadding: true,
    writingDirection: "rtl",
  },
  weakSound: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 11 },
  practiceBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  practiceBtnText: { fontFamily: SURAYT_FONTS.latinBold, fontSize: 13 },
});
