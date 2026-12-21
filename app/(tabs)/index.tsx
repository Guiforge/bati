import { useCallback, useState } from "react";
import { ScrollView } from "react-native";
import { YStack } from "tamagui";
import { useScreenGuide } from "@/components/chorus/screenCues";
import { VillagerLine } from "@/components/chorus/VillagerLine";
import { dragCancelsPress } from "@/components/common/dragCancelsPress";
import { HomeHeader } from "@/components/home/HomeHeader";
import { HomeStage } from "@/components/home/HomeStage";
import { NoticeSlot } from "@/components/home/NoticeSlot";
import { QuickActions } from "@/components/home/QuickActions";
import { type Disclosure, disclosure } from "@/db/disclosure";
import { useReloadOnChange } from "@/hooks/useReloadOnChange";

/**
 * THESIS: Home is the hero's HUD. One strip of status, one scene to walk into, one row of doors.
 * The chrome is a 52 dp strip and the tab bar; the scene takes everything else, full bleed, with
 * the only filled button on the screen. Gold only for what progresses: XP, flame, the oath's rungs.
 * FIRST VIEWPORT: all of it, without scrolling, down to 360x640.
 * SOURCE: the "Bati Home Redesign" design, direction 2d (scene and thumb row from B, the strip
 * that absorbs the village from C).
 * GONE, on purpose: the village band (the tab under it said the same; the strip keeps a crest) and
 * the lifetime stats line (a journal fact, neither an action nor a direction).
 */
export default function HomeScreen() {
  useScreenGuide("guide_home");
  // What the journal says Home may show yet, read once and handed down; null while it loads.
  const [disclosed, setDisclosed] = useState<Disclosure | null>(null);
  useReloadOnChange(
    "home.disclosure",
    useCallback(() => disclosure().then(setDisclosed), []),
  );

  // Bumped when the light week is accepted or ended: the note and the tiles price their rounds off
  // it, and are keyed on it so they read it again instead of waiting for the next focus.
  const [weekRev, setWeekRev] = useState(0);
  const weekChanged = useCallback(() => setWeekRev((r) => r + 1), []);

  return (
    <YStack testID="home-screen" flex={1} bg="background" {...dragCancelsPress}>
      {/* The whole top chrome: identity, level, XP, streak, village. Owns the top inset. */}
      <HomeHeader showLevel={disclosed?.level ?? null} />
      <VillagerLine owner="home" />

      {/* Grows to the viewport and scrolls only past it: the scene takes what the strip and the
          quick actions leave, and a recovery card above it pushes the column rather than crushing
          the scene. */}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ flexGrow: 1 }}
        showsVerticalScrollIndicator={false}
      >
        {/* One notice at a time, the first in noticeOrder.ts: an interrupted session outranks
            sync, the notes, an update, the backup and the reminders. Keyed on the week: an
            answer must re-read the slot, and the React Compiler drops a dependency the focus
            callback does not read, so a prop in its deps never re-ran it. */}
        <NoticeSlot key={`notice-${weekRev}`} onLightWeekAnswered={weekChanged} />

        {/* Tonight's scene, one action that starts it, the rest advice and the oath under it */}
        <HomeStage key={`stage-${weekRev}`} oathStrip={disclosed?.oathStrip ?? null} />

        {/* The doors out, and the last quest again, in the thumb's reach */}
        <QuickActions key={`actions-${weekRev}`} />
      </ScrollView>
    </YStack>
  );
}
