import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ArrowRight, Lock } from "lucide-react-native";
import { useSuryoyeTheme } from "../../../theme/colors";

interface ExamGateViewProps {
  examTitle: string;
  onStartRemediation: () => void;
  onBack: () => void;
}

export const ExamGateView: React.FC<ExamGateViewProps> = ({
  examTitle,
  onStartRemediation,
  onBack,
}) => {
  const theme = useSuryoyeTheme();

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.background }]}
      edges={["top", "bottom"]}
    >
      <View style={styles.gateWrapper}>
        <View style={[styles.gateIcon, { backgroundColor: theme.primarySoft }]}>
          <Lock size={32} color={theme.primary} />
        </View>
        <Text style={[styles.gateTitle, { color: theme.textPrimary }]}>
          Eerst even je fouten oefenen
        </Text>
        <Text style={[styles.gateBody, { color: theme.textSecondary }]}>
          Je vorige poging voor {examTitle} was nog niet gehaald. Rond eerst een
          korte gerichte oefensessie van 5 vragen af om de toets weer vrij te
          spelen.
        </Text>

        <Pressable
          onPress={onStartRemediation}
          style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
        >
          <Text style={styles.primaryBtnText}>Oefen mijn fouten (5 vragen)</Text>
          <ArrowRight size={18} color="#FFFFFF" />
        </Pressable>

        <Pressable
          onPress={onBack}
          style={[
            styles.secondaryBtn,
            { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
          ]}
        >
          <Text style={[styles.secondaryBtnText, { color: theme.textPrimary }]}>
            Terug naar Leerpad
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  gateWrapper: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 26,
    maxWidth: 480,
    alignSelf: "center",
    width: "100%",
  },
  gateIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },
  gateTitle: {
    fontFamily: "NotoSans-Bold",
    fontSize: 22,
    textAlign: "center",
    marginBottom: 10,
  },
  gateBody: {
    fontFamily: "NotoSans-Regular",
    fontSize: 15,
    textAlign: "center",
    lineHeight: 22,
    marginBottom: 26,
  },
  primaryBtn: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 15,
    borderRadius: 14,
  },
  primaryBtnText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 15,
    color: "#FFFFFF",
  },
  secondaryBtn: {
    width: "100%",
    borderWidth: 1,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 10,
  },
  secondaryBtnText: {
    fontFamily: "NotoSans-Bold",
    fontSize: 15,
  },
});
