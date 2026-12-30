import { useLocalSearchParams, useNavigation } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { YStack } from "tamagui";
import { dismissVillagerOnTouch } from "@/components/chorus/cameoTouch";
import { useAmbientVisit, useScreenGuide } from "@/components/chorus/screenCues";
import { useCueOwner } from "@/components/chorus/useCueOwner";
import { DockReturn, HomeDock } from "@/components/home/HomeDock";
import { VillageTour } from "@/components/onboarding/VillageTour";
import { VillageScene } from "@/components/village/VillageScene";
import { villageCameoBand } from "@/components/village/villageArt";
import { type Disclosure, disclosure } from "@/db/disclosure";
import { useReloadOnChange } from "@/hooks/useReloadOnChange";
import { HAUTEUR_BARRE } from "@/src/village/tabLayout";
import { pushVillage, usePushedVillage } from "@/stores/pushedVillage";
import { useSessionStore } from "@/stores/session";
import { useUserStore } from "@/stores/user";

export default function HomeScreen() {
  // The opening tab mounts behind the splash before the root layout sends a new hero to the first
  // screen: the map loaded for nothing there, and the Sage's one line was said to nobody.
  const entered = useUserStore((s) => s.hasFinishedOnboarding);
  return entered ? <VillageHome /> : null;
}

/**
 * THESIS: the village is the home. It fills the screen; what the hero can do now is laid at its
 * foot, in the thumb's reach, and what the village is stands over it in one strip.
 * A new hero meets it with the Sage (`VillageTour`) and gets the sessions when he is done.
 */
function VillageHome() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const tour = useUserStore((s) => s.tour);
  // What the journal says this screen may show yet, read once and handed down; null while loading.
  const [disclosed, setDisclosed] = useState<Disclosure | null>(null);
  useReloadOnChange(
    "home.disclosure",
    useCallback(() => disclosure().then(setDisclosed), []),
  );
  // A building's panel or a growth is playing: the dock gives the map its foot back.
  const [mapBusy, setMapBusy] = useState(false);
  // Pinched in, the hero is looking at the village: only the strip stays, the dock comes back with the
  // opening view.
  const [walking, setWalking] = useState(false);
  // The Village button always shows the village: a drag can leave the map on the woods around it,
  // and coming back from another tab found them there still.
  const [recentre, setRecentre] = useState(0);
  const navigation = useNavigation();
  useEffect(
    () => navigation.addListener("tabPress" as never, () => setRecentre((n) => n + 1)),
    [navigation],
  );
  // "See your village" lays this page over the victory screen (`grown`), which waits for its way
  // back: a session started from here would take its place, and the note typed on it with it.
  const { grown } = useLocalSearchParams<{ grown?: string }>();
  const overVictory = useSessionStore((s) => s.status === "finished") && !!grown;
  // This village, or the home it was pushed over: only one of the two holds a map.
  const pushed = !!grown;
  useEffect(() => (pushed ? pushVillage() : undefined), [pushed]);
  const under = usePushedVillage((s) => s.count > 0) && !pushed;

  // No cue on a window with no room for the figure: a guide marked seen and never drawn is a
  // tutorial burnt unread. None during the tour either, the Sage is already speaking.
  const canShow = !tour && villageCameoBand(width, height, insets.top) !== null;
  // "Your first session is ready": only while that is true, the tour may have started it already.
  useScreenGuide("guide_home", { enabled: canShow && disclosed?.level === false });
  // "You built it by training" waits until that is true, and never talks over the first guide.
  useScreenGuide("guide_village", { enabled: canShow && disclosed?.level === true });
  useAmbientVisit("village_visit", { enabled: canShow && disclosed?.level === true });
  // This page outlives the scene (a skeleton while it loads), so it, not the figure, owns the cue.
  useCueOwner("village");

  return (
    // Watches every touch on its way down, never takes one: a touch anywhere but on the villager
    // reaches the screen as usual, and the villager leaves too.
    <View
      testID="village-touch-watch"
      style={{ flex: 1 }}
      onStartShouldSetResponderCapture={dismissVillagerOnTouch}
    >
      <YStack testID="home-screen" flex={1}>
        {under ? null : (
          <VillageScene
            home={{ tour, disclosed, recentre, onBusy: setMapBusy, onWalk: setWalking }}
          />
        )}
        {tour ? (
          <VillageTour bottomInset={HAUTEUR_BARRE + insets.bottom} hidden={mapBusy} />
        ) : (
          <>
            <HomeDock
              hidden={mapBusy || overVictory || walking}
              programmes={disclosed?.level ?? false}
            />
            {walking && !mapBusy && !overVictory ? (
              <DockReturn onPress={() => setRecentre((n) => n + 1)} />
            ) : null}
          </>
        )}
      </YStack>
    </View>
  );
}
