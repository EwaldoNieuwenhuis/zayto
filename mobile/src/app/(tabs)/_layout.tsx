import React from "react";
import { View } from "react-native";
import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Home,
  Compass,
  Layers,
  Search,
  BarChart3,
} from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { useSuryoyeTheme } from "../../theme/colors";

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
        tabBarShowLabel: false,
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.textMuted,
        tabBarStyle: {
          backgroundColor: theme.surfaceElevated,
          borderTopColor: theme.border,
          borderTopWidth: 1,
          height: 54 + bottomInset,
          paddingTop: 8,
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
              <Home size={23} color={color} strokeWidth={focused ? 2.4 : 2} />
            </TabIcon>
          ),
        }}
      />
      <Tabs.Screen
        name="learn"
        options={{
          title: "Lessen",
          tabBarAccessibilityLabel: "Lessen",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon focused={focused} activeBg={theme.primarySoft}>
              <Compass size={23} color={color} strokeWidth={focused ? 2.4 : 2} />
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
              <Layers size={23} color={color} strokeWidth={focused ? 2.4 : 2} />
            </TabIcon>
          ),
        }}
      />
      <Tabs.Screen
        name="dictionary"
        options={{
          title: "Woordenboek",
          tabBarAccessibilityLabel: "Woordenboek",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon focused={focused} activeBg={theme.primarySoft}>
              <Search size={23} color={color} strokeWidth={focused ? 2.4 : 2} />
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
              <BarChart3 size={23} color={color} strokeWidth={focused ? 2.4 : 2} />
            </TabIcon>
          ),
        }}
      />
    </Tabs>
  );
}
