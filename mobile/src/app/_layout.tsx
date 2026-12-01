import React, { useEffect, useState } from "react";
import { ActivityIndicator, AppState, Image, StyleSheet, Text, View } from "react-native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { initializeDatabase } from "../db/client";
import { applyDevExperienceOnStartup } from "../dev/applyDevExperience";
import { syncUserStatsFromDb } from "../engine/tracker";
import { useSuryoyeTheme } from "../theme/colors";
import { LevelUpModal } from "../components/suryoye-ui/LevelUpModal";

export default function RootLayout() {
  const theme = useSuryoyeTheme();
  const [dbReady, setDbReady] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);

  const [fontsLoaded] = useFonts({
    "NotoSansSyriacWestern-Regular": require("../../assets/fonts/NotoSansSyriacWestern-Regular.ttf"),
    "NotoSansSyriacWestern-Bold": require("../../assets/fonts/NotoSansSyriacWestern-Bold.ttf"),
    "NotoSans-Regular": require("../../assets/fonts/NotoSans-Regular.ttf"),
    "NotoSans-Bold": require("../../assets/fonts/NotoSans-Bold.ttf"),
  });

  useEffect(() => {
    let mounted = true;
    initializeDatabase()
      .then(() => {
        if (__DEV__) {
          try {
            applyDevExperienceOnStartup();
          } catch (seedErr) {
            console.warn("Failed to apply developer startup experience:", seedErr);
          }
        }
        try {
          syncUserStatsFromDb();
        } catch (syncErr) {
          console.warn("Failed to sync user stats from SQLite:", syncErr);
        }
        if (mounted) setDbReady(true);
      })
      .catch((err) => {
        console.error("Failed to initialize surayt.db:", err);
        if (mounted) setDbError(String(err));
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Automatic midnight & foreground sync of todayXp, totalXp, and streak
  useEffect(() => {
    if (!dbReady) return;
    const sub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        try {
          syncUserStatsFromDb();
        } catch {}
      }
    });
    return () => sub.remove();
  }, [dbReady]);

  if (dbError) {
    return (
      <View style={[styles.centerScreen, { backgroundColor: theme.background }]}>
        <Text style={{ color: theme.error, fontSize: 16, textAlign: "center", padding: 24 }}>
          Database fout: {dbError}
        </Text>
      </View>
    );
  }

  if (!fontsLoaded || !dbReady) {
    return (
      <View style={[styles.centerScreen, { backgroundColor: theme.background }]}>
        <Image
          source={require("../../assets/images/splash-icon.png")}
          style={styles.splashLogo}
          resizeMode="contain"
        />
        <ActivityIndicator size="small" color={theme.primary} style={styles.spinner} />
        <Text style={[styles.loadingTitle, { color: theme.textPrimary }]}>
          Zayto wordt geladen...
        </Text>
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: theme.background }}>
      <StatusBar style={theme.isDark ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.background },
          animation: "fade_from_bottom",
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="exam/[key]" options={{ headerShown: false, gestureEnabled: false }} />
      </Stack>
      <LevelUpModal />
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  centerScreen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  splashLogo: {
    width: 144,
    height: 144,
    marginBottom: 16,
  },
  spinner: {
    marginTop: 4,
  },
  loadingTitle: {
    marginTop: 14,
    fontSize: 15,
    fontWeight: "600",
  },
});
