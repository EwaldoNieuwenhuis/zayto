import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import * as Haptics from "expo-haptics";
import {
  ArrowLeft,
  BookOpen,
  BookText,
  ChevronDown,
  Layers,
  MessageSquareQuote,
  Square,
  Volume2,
  X,
} from "lucide-react-native";
import type { DictionaryWordEntry } from "../../../core/db/repositories/WordRepository";
import type { WordRow } from "../../../db/schema";
import { suraytAudio } from "../../../engine/audio";
import { useAudioPlaybackState } from "../../../engine/useAudioPlaybackState";
import { cleanLatinDisplay, cleanSertoDisplay } from "../../../engine/suraytLinguistics";
import { useSuryoyeTheme } from "../../../theme/colors";
import { getSertoTextStyle, padSertoText, SURAYT_FONTS } from "../../../theme/typography";
import type { WordDetailContext } from "../wordContextGraph";
import { WordDetailChipSection } from "./WordDetailChipSection";
import { WordDetailExpressionCard } from "./WordDetailExpressionCard";
import { WordDetailMetaCard } from "./WordDetailMetaCard";
import { WordDetailSentenceCard } from "./WordDetailSentenceCard";

interface WordDetailModalProps {
  entry: DictionaryWordEntry | null;
  context: WordDetailContext | null;
  previousEntry?: DictionaryWordEntry | null;
  userCefrLevel?: string | null;
  onClose: () => void;
  onNavigateBack?: () => void;
  onOpenConjugations: (word: WordRow) => void;
  onSelectRelatedWord: (wordId: string) => void;
}

const HERO_SERTO_STYLE = getSertoTextStyle("xl", false);

/**
 * Bottom-sheet modal presenting verified dictionary context for a tapped word:
 * vocalized Serto (RTL aligned), Latin transliteration, Dutch meaning, SRS state,
 * verified grammar attributes, conjugations, strictly matched example sentences,
 * and related words with smooth native scrolling and live audio controls.
 */
export const WordDetailModal: React.FC<WordDetailModalProps> = ({
  entry,
  context,
  previousEntry,
  userCefrLevel,
  onClose,
  onNavigateBack,
  onOpenConjugations,
  onSelectRelatedWord,
}) => {
  const theme = useSuryoyeTheme();
  const audioState = useAudioPlaybackState();
  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const [viewportHeight, setViewportHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const [scrollOffsetY, setScrollOffsetY] = useState(0);

  const wordId = entry?.word.id ?? null;

  useEffect(() => {
    setScrollOffsetY(0);
    scrollViewRef.current?.scrollTo({ y: 0, animated: false });
    suraytAudio.stop();
    return () => {
      suraytAudio.stop();
    };
  }, [wordId]);

  const handleClose = useCallback(() => {
    suraytAudio.stop();
    onClose();
  }, [onClose]);

  const handleScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    setScrollOffsetY(event.nativeEvent.contentOffset.y);
  }, []);

  if (!entry) return null;

  const { word, learningState, repetitions, hasConjugations } = entry;
  const sertoDisplay = padSertoText(cleanSertoDisplay(word.suraytSerto));
  const latinDisplay = cleanLatinDisplay(word.suraytLat);

  const statusLabel =
    learningState === "mastered"
      ? `Beheerst (${repetitions}x herhaald)`
      : learningState === "learning"
        ? `In oefening (${repetitions}x herhaald)`
        : "Nog niet geoefend";

  const statusColors =
    learningState === "mastered"
      ? { bg: theme.oliveSoft, text: theme.success }
      : learningState === "learning"
        ? { bg: theme.goldSoft, text: theme.terracotta }
        : { bg: theme.surface, text: theme.textMuted };

  const isWordLoading = audioState.activeItemId === word.id && audioState.status === "loading";
  const isWordPlaying = audioState.activeItemId === word.id && audioState.status === "playing";
  const hasWordAudioError = audioState.errorItemId === word.id && audioState.status === "error";

  const hasMoreBelow =
    contentHeight > viewportHeight + 16 && scrollOffsetY + viewportHeight < contentHeight - 16;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={handleClose}>
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={handleClose}
          accessibilityRole="button"
          accessibilityLabel="Sluit woorddetails"
        />

        <View
          style={[
            styles.sheet,
            { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
          ]}
        >
          <View style={[styles.dragHandle, { backgroundColor: theme.border }]} />

          <View style={styles.topRow}>
            {previousEntry && onNavigateBack ? (
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  suraytAudio.stop();
                  onNavigateBack();
                }}
                accessibilityRole="button"
                accessibilityLabel={`Terug naar ${previousEntry.word.translationNl}`}
                style={({ pressed }) => [
                  styles.backPill,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <ArrowLeft size={13} color={theme.primary} />
                <Text style={[styles.backPillText, { color: theme.primary }]} numberOfLines={1}>
                  Terug naar {previousEntry.word.translationNl}
                </Text>
              </Pressable>
            ) : (
              <View style={[styles.statusBadge, { backgroundColor: statusColors.bg }]}>
                <Text style={[styles.statusBadgeText, { color: statusColors.text }]}>
                  {statusLabel}
                </Text>
              </View>
            )}

            <View style={styles.topActions}>
              {Boolean(word.audioUrl || word.audioAltUrl) && (
                <Pressable
                  onPress={() => {
                    suraytAudio.togglePronunciation(
                      word.id,
                      word.audioUrl,
                      1.0,
                      word.audioAltUrl
                    );
                  }}
                  style={[
                    styles.audioBtn,
                    { backgroundColor: isWordPlaying ? theme.primary : theme.primarySoft },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={isWordPlaying ? "Stop uitspraak" : "Beluister uitspraak"}
                >
                  {isWordLoading ? (
                    <ActivityIndicator size="small" color={theme.primary} />
                  ) : isWordPlaying ? (
                    <Square size={14} color="#FFFFFF" fill="#FFFFFF" />
                  ) : (
                    <Volume2 size={18} color={theme.primary} />
                  )}
                </Pressable>
              )}
              <Pressable
                onPress={handleClose}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Sluiten"
              >
                <X size={22} color={theme.textSecondary} />
              </Pressable>
            </View>
          </View>

          {hasWordAudioError && (
            <Text style={[styles.audioErrorBanner, { color: theme.terracotta }]}>
              Audio niet beschikbaar
            </Text>
          )}

          <ScrollView
            ref={scrollViewRef}
            style={styles.scrollView}
            contentContainerStyle={styles.body}
            showsVerticalScrollIndicator
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            onLayout={(e) => setViewportHeight(e.nativeEvent.layout.height)}
            onContentSizeChange={(_w, h) => setContentHeight(h)}
            onScroll={handleScroll}
            scrollEventThrottle={32}
          >
            <View style={styles.heroBlock}>
              {sertoDisplay.length > 0 && (
                <Text style={[HERO_SERTO_STYLE, styles.heroSerto, { color: theme.textPrimary }]}>
                  {sertoDisplay}
                </Text>
              )}
              <Text style={[styles.heroLatin, { color: theme.textSecondary }]}>{latinDisplay}</Text>
              <Text style={[styles.heroNl, { color: theme.textPrimary }]}>
                {word.translationNl}
              </Text>
            </View>

            <WordDetailMetaCard entry={entry} userCefrLevel={userCefrLevel} theme={theme} />

            {previousEntry && (
              <View style={styles.inlineStatusRow}>
                <View style={[styles.statusBadge, { backgroundColor: statusColors.bg }]}>
                  <Text style={[styles.statusBadgeText, { color: statusColors.text }]}>
                    {statusLabel}
                  </Text>
                </View>
              </View>
            )}

            {hasConjugations && (
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  suraytAudio.stop();
                  onOpenConjugations(word);
                }}
                accessibilityRole="button"
                accessibilityLabel="Bekijk vervoegingen"
                style={({ pressed }) => [
                  styles.conjugationBtn,
                  {
                    backgroundColor: theme.oliveSoft,
                    borderColor: theme.olive,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <BookText size={16} color={theme.olive} />
                <Text style={[styles.conjugationBtnText, { color: theme.olive }]}>
                  Bekijk werkwoordvervoegingen
                </Text>
              </Pressable>
            )}

            {context && (
              <WordDetailChipSection
                title="Opgebouwd uit"
                icon={<Layers size={14} color={theme.primary} />}
                entries={context.componentWords}
                showStatusDot
                theme={theme}
                onSelectWord={onSelectRelatedWord}
              />
            )}

            {context && context.expressions.length > 0 && (
              <View style={styles.sectionBlock}>
                <View style={styles.sectionTitleRow}>
                  <MessageSquareQuote size={14} color={theme.primary} />
                  <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>
                    In uitdrukkingen
                  </Text>
                </View>
                {context.expressions.map((exprEntry) => (
                  <WordDetailExpressionCard
                    key={exprEntry.word.id}
                    expressionEntry={exprEntry}
                    targetWord={word}
                    theme={theme}
                    audioState={audioState}
                    onPress={onSelectRelatedWord}
                  />
                ))}
              </View>
            )}

            {context && context.exampleSentences.length > 0 && (
              <View style={styles.sectionBlock}>
                <View style={styles.sectionTitleRow}>
                  <BookOpen size={14} color={theme.primary} />
                  <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>
                    Voorbeeldzinnen
                  </Text>
                </View>
                {context.exampleSentences.map((sentence) => (
                  <WordDetailSentenceCard
                    key={sentence.id}
                    sentence={sentence}
                    word={word}
                    theme={theme}
                    audioState={audioState}
                  />
                ))}
              </View>
            )}

            {context && (
              <WordDetailChipSection
                title="Verwante woorden"
                entries={context.relatedWords}
                theme={theme}
                onSelectWord={onSelectRelatedWord}
              />
            )}
          </ScrollView>

          {hasMoreBelow && (
            <View
              pointerEvents="none"
              style={[
                styles.scrollHintBar,
                { borderTopColor: theme.border, backgroundColor: theme.surfaceElevated },
              ]}
            >
              <ChevronDown size={14} color={theme.textMuted} />
              <Text style={[styles.scrollHintText, { color: theme.textMuted }]}>
                Scroll voor meer
              </Text>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.48)",
    justifyContent: "flex-end",
  },
  sheet: {
    maxHeight: "86%",
    flexShrink: 1,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    paddingTop: 10,
    paddingHorizontal: 18,
    paddingBottom: 20,
  },
  dragHandle: {
    width: 38,
    height: 4,
    borderRadius: 999,
    alignSelf: "center",
    marginBottom: 10,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  statusBadge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusBadgeText: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 11,
  },
  topActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  audioBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  audioErrorBanner: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 11,
    marginBottom: 6,
    textAlign: "right",
  },
  scrollView: {
    flexShrink: 1,
  },
  body: {
    paddingBottom: 18,
    gap: 14,
  },
  heroBlock: {
    alignItems: "stretch",
    gap: 3,
  },
  heroSerto: {
    alignSelf: "stretch",
    textAlign: "right",
  },
  heroLatin: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 16,
  },
  heroNl: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 20,
    marginTop: 2,
  },
  conjugationBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  conjugationBtnText: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 13,
  },
  sectionBlock: {
    gap: 8,
  },
  sectionTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  sectionTitle: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 13,
  },
  scrollHintBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 6,
    marginTop: 4,
  },
  scrollHintText: {
    fontFamily: SURAYT_FONTS.latinRegular,
    fontSize: 11,
  },
  backPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: "68%",
  },
  backPillText: {
    fontFamily: SURAYT_FONTS.latinBold,
    fontSize: 12,
    flexShrink: 1,
  },
  inlineStatusRow: {
    flexDirection: "row",
    alignItems: "center",
  },
});
