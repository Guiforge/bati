import { type ComponentProps, useEffect, useRef, useState } from "react";
import { StyleSheet, View, type ViewInstance } from "react-native";
import { captureRef } from "react-native-view-shot";
import { CapturedContext } from "@/components/village/engine/runtime/captured";
import {
  borrowVillageRuntime,
  ReducedMotionContext,
} from "@/components/village/engine/runtime/villageRuntime";
import type { VillageMap } from "@/components/village/engine/VillageMap";
import { INTEGRATION } from "@/constants/isoPoc";
import { chronicleVillage } from "@/db/chronicleVillage";
import type { VillageTier } from "@/db/village";
import { deviceMemory } from "@/modules/bati-save";
import type { SceneInput } from "@/src/engine/scene/types";
import { reportError } from "@/src/reportError";

/** Without the marks laid over the map, and without what only passes by. */
const SHOWN = ["world", "ground", "paintedForest", "ambiance", "objects"] as const;
const STILL = { focused: false, reducedMotion: true, fige: true, e2e: false, paused: false };
/** Wider than the card, which shows it smaller: at a card's own width the map opens on a few roofs. */
const MAP = { width: 620, height: 480 };
/** The map fades in over 220 ms once it is painted. */
const FADED_MS = 400;
/** A map that never settles must not hold the send for good. */
const GIVE_UP_MS = 20_000;
/** The first card lands, its picture plays and the pile nudges before a map takes the threads: drawn under them, it froze frames. */
const OPENING_MS = 2_400;
/** The pictures drawn since the app started, by all the map draws from: reopening draws nothing. */
const drawn = new Map<string, string>();

export type VillageShot = { at: Date; tier: VillageTier };
/** The picture's file, null when there is none to be had, undefined while it is being drawn. */
export type VillagePicture = string | null | undefined;

// Required on render, like the tab's: the engine map drags in the generated image table.
function LazyMap(props: ComponentProps<typeof VillageMap>) {
  const { VillageMap: Carte } = require("@/components/village/engine/VillageMap") as {
    VillageMap: typeof VillageMap;
  };
  return <Carte {...props} />;
}

function Still({ shot, onPicture }: { shot: VillageShot; onPicture: (p: string | null) => void }) {
  const box = useRef<ViewInstance>(null);
  const [input, setInput] = useState<SceneInput | null>(null);
  const told = useRef(false);
  const key = useRef("");
  const tell = (picture: string | null) => {
    if (told.current) return;
    told.current = true;
    onPicture(picture);
  };
  const fail = (error: unknown) => {
    reportError("chronicle.village", error);
    tell(null);
  };

  // An effect and not a render: the still before this one has given the runtime back by then.
  // biome-ignore lint/correctness/useExhaustiveDependencies: one shot per mount
  useEffect(() => {
    const giveBack = borrowVillageRuntime();
    const late = setTimeout(() => fail(new Error("the village took too long")), GIVE_UP_MS);
    // Android's own low-memory phones have no room for a second map: they keep the painting.
    if (deviceMemory().lowRam) tell(null);
    else {
      chronicleVillage(shot.at, shot.tier).then((scene) => {
        key.current = JSON.stringify(scene);
        const kept = drawn.get(key.current);
        if (kept) tell(kept);
        else setInput(scene);
      }, fail);
    }
    return () => {
      clearTimeout(late);
      giveBack();
    };
  }, []);

  if (!input) return null;
  return (
    <View ref={box} collapsable={false} style={styles.map}>
      <CapturedContext.Provider value>
        <ReducedMotionContext.Provider value>
          <LazyMap
            input={input}
            life={STILL}
            shown={SHOWN}
            onPainted={() => {
              setTimeout(() => {
                captureRef(box, { format: "jpg", quality: 0.92, result: "tmpfile" }).then(
                  (picture) => {
                    drawn.set(key.current, picture);
                    tell(picture);
                  },
                  fail,
                );
              }, FADED_MS);
            }}
          />
        </ReducedMotionContext.Provider>
      </CapturedContext.Provider>
    </View>
  );
}

/**
 * The hero's own village on the days asked for, drawn by the map's engine and handed over as
 * pictures, one after the other. A map lives only for as long as its picture takes: the panels are
 * turned and sent, and the tab's own map is already in memory. Draws nothing the hero sees.
 */
export function VillagePictures({
  shots,
  waits,
  onPicture,
}: {
  shots: readonly VillageShot[];
  /** The village is not on the first card: that card's opening plays before anything is drawn. */
  waits: boolean;
  onPicture: (index: number, picture: string | null) => void;
}) {
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(waits);
  const shot = shots[index];
  useEffect(() => {
    const opened = setTimeout(() => setHeld(false), OPENING_MS);
    return () => clearTimeout(opened);
  }, []);
  // Off with the map itself, under jest: every picture is then the tier's painting.
  // biome-ignore lint/correctness/useExhaustiveDependencies: said once
  useEffect(() => {
    if (!INTEGRATION) for (const i of shots.keys()) onPicture(i, null);
  }, []);
  if (!shot || held || !INTEGRATION) return null;
  return (
    <View
      style={styles.backstage}
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <Still
        key={index}
        shot={shot}
        onPicture={(picture) => {
          onPicture(index, picture);
          setIndex(index + 1);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  backstage: { position: "absolute", top: 0, left: 0, width: 1, height: 1, overflow: "hidden" },
  map: { position: "absolute", top: 0, left: 0, ...MAP, overflow: "hidden" },
});
