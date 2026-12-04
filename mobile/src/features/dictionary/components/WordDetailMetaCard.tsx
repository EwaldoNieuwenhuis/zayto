import React from "react";
import { StyleSheet, Text, View } from "react-native";
import type { DictionaryWordEntry } from "../../../core/db/repositories/WordRepository";
import { cleanLatinDisplay, cleanSertoDisplay } from "../../../engine/suraytLinguistics";
import type { SuryoyeTheme } from "../../../theme/colors";
import { getSertoTextStyle, padSertoText, SURAYT_FONTS } from "../../../theme/typography";
import {
  formatCefrContextNl,
  formatGenderNl,
  formatLessonSectionTitle,
  formatWordTypeNl,
} from "../dictionaryFormatters";

interface WordDetailMetaCardProps {
  entry: DictionaryWordEntry;
  userCefrLevel?: string | null;
  theme: SuryoyeTheme;
}

const DETAIL_SERTO_STYLE = getSertoTextStyle("sm", false);

/**
 * Displays verified grammar attributes (word type, gender, plural forms, root radicals),
 * CEFR level context, and curriculum lesson occurrences for a dictionary entry.
 */
export const WordDetailMetaCard: React.FC<WordDetailMetaCardProps> = ({
  entry,
  userCefrLevel,
  theme,
}) => {
  const { word, lessonTitleNl, lessonOrderIndex, hasConjugations } = entry;
  const wordTypeLabel = formatWordTypeNl(word, hasConjugations);
  const genderLabel = formatGenderNl(word.gender);
  const cefrLabel = formatCefrContextNl(word.cefrLevel, userCefrLevel);
  const lessonLabel =
    lessonOrderIndex !== null ? formatLessonSectionTitle(lessonTitleNl, lessonOrderIndex) : null;

  return (
    <View
      style={[
        styles.metaCard,
        { backgroundColor: theme.surface, borderColor: theme.border },
      ]}
    >
      {wordTypeLabel && (
        <View style={styles.metaLine}>
          <Text style={[styles.metaKey, { color: theme.textMuted }]}>Type</Text>
          <Text style={[styles.metaVal, { color: theme.textPrimary }]}>{wordTypeLabel}</Text>
        </View>
      )}

      {genderLabel && (
        <View style={styles.metaLine}>
          <Text style={[styles.metaKey, { color: theme.textMuted }]}>Geslacht</Text>
          <Text style={[styles.metaVal, { color: theme.textPrimary }]}>{genderLabel}</Text>
        </View>
      )}

      {Boolean(word.pluralLat || word.pluralSerto) && (
        <View style={styles.metaLine}>
          <Text style={[styles.metaKey, { color: theme.textMuted }]}>Meervoud</Text>
          <View style={styles.pluralValue}>
            {word.pluralLat ? (
              <Text style={[styles.metaVal, { color: theme.textPrimary }]}>
                {cleanLatinDisplay(word.pluralLat)}
              </Text>
            ) : null}
            {word.pluralSerto ? (
              <Text style={[DETAIL_SERTO_STYLE, { color: theme.textPrimary }]}>
                {padSertoText(cleanSertoDisplay(word.pluralSerto))}
              </Text>
            ) : null}
          </View>
        </View>
      )}

      {Boolean(word.rootRadicals) && (
        <View style={styles.metaLine}>
          <Text style={[styles.metaKey, { color: theme.textMuted }]}>Wortel</Text>
          <Text style={[styles.metaVal, { color: theme.textPrimary }]}>{word.rootRadicals}</Text>
        </View>
      )}

      <View style={styles.metaLine}>
        <Text style={[styles.metaKey, { color: theme.textMuted }]}>Niveau</Text>
        <Text style={[styles.metaVal, styles.metaValRight, { color: theme.textPrimary }]}>
          {cefrLabel}
        </Text>
      </View>

      {entry.lessons.length > 1 ? (
        <View style={styles.metaLessonsBlock}>
          <Text style={[styles.metaKey, { color: theme.textMuted }]}>Lessen</Text>
          <View style={styles.lessonChipsWrap}>
            {entry.lessons.map((ref) => (
              <View
                key={ref.lessonId}
                style={[
                  styles.lessonChip,
                  { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                ]}
              >
                <Text style={[styles.lessonChipText, { color: theme.textPrimary }]}>
                  Les {ref.orderIndex}
                </Text>
              </View>
            ))}
          </View>
        </View>
      ) : (
        lessonLabel && (
          <View style={styles.metaLine}>
            <Text style={[styles.metaKey, { color: theme.textMuted }]}>Les</Text>
            <Text
              style={[styles.metaVal, styles.metaValRight, { color: theme.textPrimary }]}
              numberOfLines={2}
            >
              {lessonLabel}
            </Text>
          </View>
        )
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  metaCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  metaLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  metaKey: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 12,
  },
  metaVal: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 13,
  },
  metaValRight: {
    flex: 1,
    textAlign: "right",
  },
  pluralValue: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  metaLessonsBlock: {
    gap: 6,
  },
  lessonChipsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  lessonChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
  },
  lessonChipText: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 11,
  },
});
