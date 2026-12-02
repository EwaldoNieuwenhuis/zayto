import { BarChart3, Compass, Home, Layers, Search, type LucideIcon } from "lucide-react-native";

export type AppTabKey = "start" | "learn" | "review" | "dictionary" | "stats";

/**
 * Canonical tab icon registry shared between the bottom navigation bar
 * and empty/header states to preserve visual consistency across the app.
 */
export const TAB_ICONS: Record<AppTabKey, LucideIcon> = {
  start: Home,
  learn: Compass,
  review: Layers,
  dictionary: Search,
  stats: BarChart3,
};
