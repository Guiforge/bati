// Per-weight subpaths, never the package root: the barrel index requires every weight it ships,
// so `from "@expo-google-fonts/noto-sans"` put all 18 Noto files in the APK for the 2 used here
// (24 .ttf, 5.9 MB compressed, measured on the v1.13.0 APK).
import { Alegreya_400Regular } from "@expo-google-fonts/alegreya/400Regular";
import { Alegreya_700Bold } from "@expo-google-fonts/alegreya/700Bold";
import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_500Medium } from "@expo-google-fonts/inter/500Medium";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { NotoSans_400Regular } from "@expo-google-fonts/noto-sans/400Regular";
import { NotoSans_700Bold } from "@expo-google-fonts/noto-sans/700Bold";
import { useFonts } from "expo-font";
import { DefaultTheme, Stack, ThemeProvider, useRouter, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import { LogBox } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider, Theme } from "tamagui";

import { ErrorBoundary } from "@/components/common/ErrorBoundary";
import { ToastProvider } from "@/components/common/Toast";
import { DatabaseProvider } from "@/components/DatabaseProvider";
import { LanguageWatch } from "@/components/LanguageWatch";
import { SyncPrompt } from "@/components/SyncPrompt";
import { INTEGRATION } from "@/constants/isoPoc";
import { CONTENT_MAX_WIDTH } from "@/constants/layout";
import { installCrashHandler, recordCrash } from "@/src/crashLog";
import { keepHealthExportInStep, syncHealthConnectQuietly } from "@/src/healthExport/inStep";
import { keepRemindersInStep, replanRemindersNow } from "@/src/reminders";
import { reportError } from "@/src/reportError";
import { AppBackground } from "@/src/ui/AppBackground";
import { noteFirstLaunch } from "@/src/vaultUpdateDelay";
import { colonneLibre } from "@/src/village/tabLayout";
import { requestWidgetsUpdate } from "@/src/widget";
import { useChorusStore } from "@/stores/chorus";
import { useSettingsStore } from "@/stores/settings";
import { useUserStore } from "@/stores/user";
import "../i18n";
import { rawColors } from "@/constants/rawColors";
import config from "../tamagui.config";

LogBox.ignoreLogs(["Expo AV has been deprecated"]);

// Module scope, so it is armed before the first component renders — a crash during startup is
// the one most worth having a trace of. Writes to the local database only; see src/crashLog.ts.
installCrashHandler();

SplashScreen.preventAutoHideAsync().catch((e) => reportError("splash.preventAutoHide", e));

// Custom Navigation Theme to force Cream background. Module scope: built from static tokens,
// and a fresh object per render would invalidate the ThemeProvider context for the whole
// navigator tree on every navigation.
const MyTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: rawColors.bgOverlay,
    card: rawColors.surface,
    text: rawColors.text,
    border: rawColors.borderStrong,
  },
};

// Outside the component: the React Compiler cannot lower an import() in a component body.
const loadImageCache = () => import("@/components/village/engine/runtime/imageCache");

export default function RootLayout() {
  // Selector subscriptions: the root layout re-renders the entire tree, so it must not
  // subscribe to whole stores (any settings write would re-render every screen).
  const hasFinishedOnboarding = useUserStore((s) => s.hasFinishedOnboarding);
  const userLoaded = useUserStore((s) => s.isLoaded);
  const loadUserFromDatabase = useUserStore((s) => s.loadFromDatabase);
  const settingsLoaded = useSettingsStore((s) => s.isLoaded);
  const loadSettingsFromDatabase = useSettingsStore((s) => s.loadFromDatabase);
  const hydrateChorus = useChorusStore((s) => s.hydrate);

  // Typed as `string[]` rather than expo-router's tuple, which is built from the route types
  // generated into .expo/types by a dev server run. CI has never run one, so there the tuple is
  // `[string]` and reading `segments[1]` below is a compile error — green locally, red in CI,
  // for eight runs. The values are plain strings either way.
  const segments = useSegments() as string[];
  const router = useRouter();

  // NEW_STYLE: force dark-only theme across the whole app.
  // We keep loading settings for other preferences, but the UI theme is always dark.
  const colorScheme = "dark";

  const [isNavigationReady, setIsNavigationReady] = useState(false);

  // The families tamagui.config.ts has always declared, loaded for the first time. The keys
  // match its `face` maps exactly; the bare family names cover unspecified weights. On a load
  // error the app ships system fonts rather than hanging on the splash.
  const [fontsLoaded, fontError] = useFonts({
    Alegreya: Alegreya_400Regular,
    Alegreya_400Regular,
    Alegreya_700Bold,
    NotoSans: NotoSans_400Regular,
    NotoSans_400Regular,
    NotoSans_700Bold,
    // Inter, the Journal's type (the `nocturne` font in tamagui.config.ts). Three weights:
    // body, the heading/number weight, and the one emphasis inside a sentence.
    Inter: Inter_400Regular,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
  });
  const fontsReady = fontsLoaded || fontError != null;

  // Called when database migrations are complete
  const handleDatabaseReady = useCallback(() => {
    loadUserFromDatabase();
    loadSettingsFromDatabase();
    // The streak window can roll over while the app is closed (e.g. midnight passing),
    // so a cold start is another moment the widgets need a redraw.
    // Non-blocking: never hold up the app over a widget redraw.
    requestWidgetsUpdate().catch((e) => reportError("widget.update", e));
    // A cold start is where a merge or a restore lands (both end in a reload), and where a tap on
    // a reminder is marked opened. Non-blocking, like the widgets.
    replanRemindersNow().catch((e) => reportError("reminders.replan", e));
    // Sessions owed to Health Connect since the last run: a write refused or cut short, a merge, a
    // restore. Silent and non-blocking.
    syncHealthConnectQuietly();
    // The "lines said recently" ring, so the first rest of a fresh session is not where the
    // repetition shows. Nothing waits on it: an unhydrated ring costs one possible repeat.
    hydrateChorus().catch((e) => reportError("chorus.hydrate", e));
    // Starts the 14 days a format 2 vault is left alone (src/vaultUpdateDelay.ts). Noted once and
    // never throws, so nothing waits on it.
    noteFirstLaunch().catch((e) => reportError("vault.firstSeen", e));
    // A same-version install over new sprites would show the old ones (components/village/engine/runtime/imageCache.ts).
    // Only local builds reinstall at one versionCode (a release bumps it, and Glide keys on it), so
    // published builds never load the content index at launch for this.
    // shortcut: local builds still evaluate the index here; a generated module holding only the
    // fingerprint needs tools/engine/content-main.ts (docs/architecture/engine/questions/G5-19.md).
    if (INTEGRATION)
      loadImageCache()
        .then((m) => m.viderCacheSiSpritesChanges())
        .catch((e) => reportError("village.imageCache", e));
  }, [loadUserFromDatabase, loadSettingsFromDatabase, hydrateChorus]);

  useEffect(() => {
    // Wait for first render to complete
    setIsNavigationReady(true);
  }, []);

  // A session starting or ending, and anything written while the app was open, plans the
  // reminders again.
  useEffect(() => {
    const subscription = keepRemindersInStep();
    return () => subscription.remove();
  }, []);

  // A saved session, and the app coming back or going away, bring Health Connect in line.
  useEffect(() => {
    const subscription = keepHealthExportInStep();
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!(isNavigationReady && userLoaded && settingsLoaded && fontsReady)) return;

    const inOnboardingGroup = segments[0] === "onboarding";
    // Onboarding is marked finished one step before this offer screen on purpose (see
    // app/onboarding/first-session.tsx docstring), so it must stay reachable even though
    // hasFinishedOnboarding is already true — only stale re-entries into the rest of the
    // onboarding group should be kicked back to "/".
    const isPostOnboardingOffer = segments[1] === "first-session";

    // A quest file a friend sent is often why Bati was installed: the preview opens before
    // onboarding, and onboarding follows the import (the quest screen is not in its group).
    const inQuestImport = segments[0] === "quest-import";

    // The question step links to the safety page, one screen before onboarding is finished.
    const inSafety = segments[0] === "safety";

    if (!hasFinishedOnboarding && !inOnboardingGroup && !inQuestImport && !inSafety) {
      router.replace("/onboarding");
    } else if (hasFinishedOnboarding && inOnboardingGroup && !isPostOnboardingOffer) {
      router.replace("/");
    }

    // A rejection here leaves the splash up forever, which reads as a frozen app. It must be
    // reported, not swallowed.
    SplashScreen.hideAsync().catch((e) => reportError("splash.hide", e));
  }, [
    hasFinishedOnboarding,
    isNavigationReady,
    router,
    segments,
    settingsLoaded,
    userLoaded,
    fontsReady,
  ]);

  if (!isNavigationReady) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StatusBar style="light" />
      <SafeAreaProvider>
        <TamaguiProvider config={config} defaultTheme={colorScheme}>
          <Theme name={colorScheme}>
            <ThemeProvider value={MyTheme}>
              {/* No PortalProvider here: TamaguiProvider already mounts one, and nesting a
                  second root host is what the "hydration mismatches" warning was about. */}
              <DatabaseProvider onReady={handleDatabaseReady}>
                <ToastProvider>
                  <ErrorBoundary onError={(error) => recordCrash("render", error)}>
                    <AppBackground />
                    {/*
                      A Stack, not a Slot.
                      `Slot` renders the matched route with no navigator, so the root had no
                      history: every screen that lives outside `(tabs)` - the recap, settings,
                      the oath, an exercise, the credits - was pushed onto nothing, and its back
                      button had nothing to pop and landed on Home. Back *inside* a tab always
                      worked, because `(tabs)/quests`, `journal` and `adventures` each mount
                      their own Stack, which is exactly why this looked like a bug in one screen
                      rather than in the root.

                      `headerShown: false` because every screen here draws its own header, with
                      its own chevron; a native header would sit on top of them.
                    */}
                    <Stack
                      screenOptions={({ route }) => ({
                        headerShown: false,
                        // One content column, whatever the window: see constants/layout.ts.
                        // Here rather than on the tab navigator because Settings, the oath, the
                        // session and the recap are routes of *this* stack, and capping only the
                        // tabs left a 520 dp Quests screen next to an 800 dp Settings on the
                        // same tablet. The gutters take `AppBackground`, which is mounted
                        // outside this stack and still fills the window.
                        contentStyle: {
                          width: "100%",
                          // Flag on, the tabs keep the column themselves, all but the Village
                          // scene, whose iso map takes the whole window (L6-T21). Per screen, so
                          // a route pushed over the tabs does not shrink them underneath.
                          maxWidth: colonneLibre(route.name, INTEGRATION)
                            ? undefined
                            : CONTENT_MAX_WIDTH,
                          alignSelf: "center",
                        },
                      })}
                    />
                    {/* Offers another device's newer version after a sync. Renders nothing. */}
                    <SyncPrompt />
                    {/* Follows a language picked in Android's settings. Renders nothing. */}
                    <LanguageWatch />
                  </ErrorBoundary>
                </ToastProvider>
              </DatabaseProvider>
            </ThemeProvider>
          </Theme>
        </TamaguiProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
