import { Tabs, useSegments } from "expo-router";
import type { ComponentType } from "react";
import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "tamagui";
import { TabLabel } from "@/components/common/TabLabel";
import { interceptTabPress } from "@/components/common/useTabLeaveGuard";
import { Castle, Dumbbell, Scroll } from "@/components/icons";
import { INTEGRATION } from "@/constants/isoPoc";
import { CONTENT_MAX_WIDTH } from "@/constants/layout";
import { colonneOnglets, HAUTEUR_BARRE } from "@/src/village/tabLayout";

// Flag on, the root stack leaves the content column to the tabs (colonneLibre): the bar and every
// scene but the Village one keep it here, so only the iso map takes the whole window (L6-T21).
const colonne = colonneOnglets(INTEGRATION, CONTENT_MAX_WIDTH);

// The app opens on the village, and back from any tab returns to it, though its button is the middle one.
// biome-ignore lint/style/useComponentExportOnlyModules: expo-router reads this export by name
export const unstable_settings = { initialRouteName: "index" };

function TabIcon({
  icon: Icon,
  on,
  size = 20,
}: {
  icon: ComponentType<Parameters<typeof Castle>[0]>;
  on: boolean;
  size?: number;
}) {
  const theme = useTheme();
  return (
    <Icon
      color={`${on ? "primaryText" : "text"}`}
      fill={on ? theme.primaryText?.val : "none"}
      opacity={on ? 1 : 0.55}
      size={size}
      strokeWidth={2.5}
    />
  );
}

export default function TabsLayout() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const lit = theme.primaryText?.val ?? "";
  // Typed as `string[]`: the generated route tuple is absent in CI (see app/_layout.tsx).
  const training = (useSegments() as string[])[1] === "quests";

  return (
    <Tabs
      backBehavior="initialRoute"
      screenListeners={({ navigation, route }) => ({
        // `popToTopOnBlur` only runs after a tab-bar transition, so a deep link (bati://village)
        // left a dirty editor mounted under the next visit. Unwind whatever moved the tab.
        blur: () => {
          if (route.name !== "quests" && route.name !== "adventures") return;
          const tabs = navigation.getState();
          // A root screen pushed over the tabs blurs this tab too; only a real tab change unwinds.
          if (tabs.routes[tabs.index]?.key === route.key) return;
          const key = tabs.routes.find(
            (r: { key: string; state?: { key?: string } }) => r.key === route.key,
          )?.state?.key;
          // Plain action: importing StackActions pulls @react-navigation/native, which Expo Router 56+ refuses.
          if (key) navigation.dispatch({ type: "POP_TO_TOP", target: key });
        },
        // An open editor with unsaved edits asks before another tab takes over (see the hook).
        tabPress: (e) => interceptTabPress(e, navigation),
      })}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.primaryText?.val,
        tabBarInactiveTintColor: theme.color?.val,
        tabBarLabel: ({ color, children }) => <TabLabel color={color} label={children} />,
        sceneStyle: colonne,
        tabBarStyle: {
          ...colonne,
          backgroundColor: theme.bgLight?.val,
          borderTopWidth: 1,
          borderTopColor: theme.borderStrong?.val,
          // The labels need their own margin above the inset: with 3-button navigation the system
          // bar below is scrimmed darker than the tab bar, and 4 dp read as text cut off at its edge.
          height: HAUTEUR_BARRE + insets.bottom,
          paddingBottom: insets.bottom + 6,
          paddingTop: 3,
        },
      }}
    >
      <Tabs.Screen
        name="adventures"
        options={{
          tabBarButtonTestID: "tab-train",
          title: t("tabs.train"),
          // Entered from outside itself: the home's cards and every adventure step push
          // /quests/{id}. Without this the detail stays on the stack, so tapping the tab later
          // dropped the hero straight back into a quest instead of the gallery. The tab is a
          // section, and a section opens on its index.
          popToTopOnBlur: true,
          // One door for the two galleries, and it opens on the programmes: they carry a goal and a
          // next session. It stays lit on the sessions, which have no button.
          tabBarLabel: ({ color, children }) => (
            <TabLabel color={training ? lit : color} label={children} />
          ),
          tabBarIcon: ({ focused }) => <TabIcon icon={Dumbbell} on={focused || training} />,
        }}
      />
      {/* The sessions: a tab with no button, reached by the switch at the head of the programmes
          (`TrainSwitch`). Its own stack, so a quest's page still opens over its gallery. */}
      <Tabs.Screen name="quests" options={{ href: null, popToTopOnBlur: true }} />
      <Tabs.Screen
        name="index"
        options={{
          tabBarButtonTestID: "tab-home",
          title: t("tabs.village"),
          // The iso map's whole window; with the flag off the root column already holds it.
          sceneStyle: undefined,
          tabBarIcon: ({ focused }) => <TabIcon icon={Castle} on={focused} size={24} />,
        }}
      />
      <Tabs.Screen
        name="journal"
        options={{
          tabBarButtonTestID: "tab-journal",
          title: t("tabs.journal"),
          // Same answer as the sessions: a page left open here made the tab reopen on it instead
          // of the Journal (audit 2026-11-20, F10).
          popToTopOnBlur: true,
          tabBarIcon: ({ focused }) => <TabIcon icon={Scroll} on={focused} />,
        }}
      />
    </Tabs>
  );
}
