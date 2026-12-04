import React from "react";
import { View } from "react-native";
import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TAB_ICONS } from "../../theme/navigationIcons";
import * as Haptics from "expo-haptics";
import { useSuryoyeTheme } from "../../theme/colors";

const {
  start: StartIcon,
  learn: LearnIcon,
  review: ReviewIcon,
  dictionary: DictionaryIcon,
  stats: StatsIcon,
} = TAB_ICONS;

function TabIcon({
  focused,
  activeBg,
  children,
}: {
  focused: boolean;
  activeBg: string;
  children: React.ReactNode;
}) {
  return (
    <View
      style={{
        paddingHorizontal: 14,
        paddingVertical: 6,
        borderRadius: 14,
        backgroundColor: focused ? activeBg : "transparent",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {children}
    </View>
  );
}

export default function TabsLayout() {
  const theme = useSuryoyeTheme();
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, 10);

  return (
    <Tabs
      screenListeners={{
        tabPress: () => {
          Haptics.selectionAsync();
        },
      }}
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: true,
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.textMuted,
        tabBarLabelStyle: {
          fontFamily: "NotoSans-Bold",
          fontSize: 10,
          marginTop: 2,
        },
        tabBarStyle: {
          backgroundColor: theme.surfaceElevated,
          borderTopColor: theme.border,
          borderTopWidth: 1,
          height: 62 + bottomInset,
          paddingTop: 6,
          paddingBottom: bottomInset,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Start",
          tabBarAccessibilityLabel: "Start",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon focused={focused} activeBg={theme.primarySoft}>
              <StartIcon size={21} color={color} strokeWidth={focused ? 2.4 : 2} />
            </TabIcon>
          ),
        }}
      />
      <Tabs.Screen
        name="learn"
        options={{
          title: "Leerpad",
          tabBarAccessibilityLabel: "Leerpad",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon focused={focused} activeBg={theme.primarySoft}>
              <LearnIcon size={21} color={color} strokeWidth={focused ? 2.4 : 2} />
            </TabIcon>
          ),
        }}
      />
      <Tabs.Screen
        name="review"
        options={{
          title: "Oefenen",
          tabBarAccessibilityLabel: "Oefenen",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon focused={focused} activeBg={theme.primarySoft}>
              <ReviewIcon size={21} color={color} strokeWidth={focused ? 2.4 : 2} />
            </TabIcon>
          ),
        }}
      />
      <Tabs.Screen
        name="dictionary"
        options={{
          title: "Naslag",
          tabBarAccessibilityLabel: "Naslag en woordenboek",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon focused={focused} activeBg={theme.primarySoft}>
              <DictionaryIcon size={21} color={color} strokeWidth={focused ? 2.4 : 2} />
            </TabIcon>
          ),
        }}
      />
      <Tabs.Screen
        name="stats"
        options={{
          title: "Voortgang",
          tabBarAccessibilityLabel: "Voortgang",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon focused={focused} activeBg={theme.primarySoft}>
              <StatsIcon size={21} color={color} strokeWidth={focused ? 2.4 : 2} />
            </TabIcon>
          ),
        }}
      />
    </Tabs>
  );
}
