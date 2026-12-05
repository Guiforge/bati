// Whether the iso village demo (app/dev-iso.tsx, bati://dev-iso) may open: in dev, and in the
// `.perf` release build the team measures on. Never in a published build (F-Droid, GitHub, Play);
// the engine flags below are a separate rule.
//
// The `.perf` build has no __DEV__ and no environment variable (scripts/iso/team/gradle-perf.sh
// only passes -PbatiLocalId=.perf, which becomes the application id suffix; see
// plugins/withAndroidLocalAppId.js). The application id is read at run time from the app's own
// files directory, /data/user/<n>/com.guiforge.bati.perf/files/, through expo-file-system, which is
// already installed. A published build is exactly com.guiforge.bati, so the test below is false.

import { Paths } from "expo-file-system";

/** A `.perf` or other local build (application id with a suffix); the published id is exactly com.guiforge.bati. */
export function estBuildLocal(uri: string): boolean {
  return /\/com\.guiforge\.bati\.[^/]+\//.test(uri);
}

function estBuildPerf(): boolean {
  try {
    return estBuildLocal(Paths.document.uri);
  } catch {
    // No files directory to read (web, a test without the native module): not the .perf build.
    return false;
  }
}

export const ISO_POC: boolean = __DEV__ || estBuildPerf();

// The engine flags are on in every build, published ones included (release 3.0.0), and off under
// jest so the suites keep seeing the pre-engine values. `process.env.NODE_ENV` is a literal Babel
// inlines ("test" under jest), not a dynamic env read.
const ENGINE_ON: boolean = process.env.NODE_ENV !== "test";

// Whether the village tab draws the iso map (components/village/iso/IsoVillage.tsx) in place of the
// painted scene. On in every build, published ones included (3.0.0), off under jest.
// shortcut: a source rule, no setting or remote switch; ship a kill switch only if a field bug needs one.
export const INTEGRATION: boolean = ENGINE_ON;

// The buildings engine (components/village/buildingState.ts): on in every build, off under
// jest. It also carries the two things that ride with it, the upgrade rule B
// (constants/buildingStages.ts) and the pending marker on every rank (montee.ts).
export const BATIMENT_MOTEUR: boolean = ENGINE_ON;

// The Contre-jour upgrade moment (components/village/iso/moment.ts, IsoCroissance.tsx): off in every
// build, because of its known bugs (docs/designs/village/life/summary-1.md). Off, an upgrade is the
// clean swap that reduced motion plays. Jest keeps it on, so its suites still pin the moment.
// shortcut: a source rule; the GAME track flips it to `true` once it has fixed those bugs on the emulator.
export const MOMENT_CONTRE_JOUR: boolean = process.env.NODE_ENV === "test";

// The change ritual (G8L-24, src/engine/behaviour/ritual.ts): a building that ranks up and a village that
// levels up are played on the first opening of the Village tab after the change, under scaffold, dust and a
// warm reveal. On in every build, off under jest.
// shortcut: a source rule like INTEGRATION; Guillaume judged it on a phone.
export const RITUEL: boolean = ENGINE_ON;

// How the iso map lives (PROMPT-EQUIPE-V1.md §6). `continu` (Guillaume, 01/11): the one clock runs
// while the screen has the focus and stops 60 s after the last touch, with reduced motion, under a
// screen reader and in the frozen/E2E mode: an exception to performance.md, written there.
// `vagues`: 15 to 20 s on open and on touch, then the screen rests (the old rule).
export const MODE_VIE: "vagues" | "continu" = "continu";

/** How long the iso clock keeps running after the focus or the last touch, ms (a test shortens it: 60 s of fake time costs gigabytes). */
export const DUREE_VIE_MS = 60000;

/** The painted surroundings' layers (docs/designs/village-surroundings, stage 5), each behind its own flag. */
export const COUCHES_ALENTOURS = ["sol", "foret", "decor"] as const;
export type Alentours = Readonly<Record<(typeof COUCHES_ALENTOURS)[number], boolean>>;

// Read in release too, like INTEGRATION, all on (judged on device): `sol` the painted
// terrain under the vector paths and fields, `foret` the painted masses in groups round the island
// (in place of the vector forest tiles and the lisiere's round trees), `decor` the painted props and
// stories. No screen-fixed foreground plane: it is gone for good (loupe BC, G03).
// app/dev-iso.tsx turns them on for a capture with `?peint=sol,foret,decor` (or `?peint=tout`).
// shortcut: source rule, like INTEGRATION: all on in every build, off under jest.
export const ALENTOURS: Alentours = {
  sol: ENGINE_ON,
  foret: ENGINE_ON,
  decor: ENGINE_ON,
};

// The painted buildings of the buildings track (docs/designs/village-buildings), each behind its
// own flag: its paintings, its stages, teasers, gag and anchors go through the engine. On in every
// build like INTEGRATION; off under jest, so the suites see Bati as before.
// shortcut: source rule, one line per building the integration script (scripts/bld/integrate.py)
// has wired; a building judged on device is on.
export const BLD_PEINTS: Readonly<Record<string, boolean>> = {
  fountain: ENGINE_ON,
  well: ENGINE_ON,
  farm: ENGINE_ON,
  druid_grove: ENGINE_ON,
  tent: ENGINE_ON,
  windmill: ENGINE_ON,
  champion_arena: ENGINE_ON,
  heroes_hall: ENGINE_ON,
  dragon_lair: ENGINE_ON,
  castle_wall: ENGINE_ON,
  quarry: ENGINE_ON,
  barn: ENGINE_ON,
  armory: ENGINE_ON,
  forge: ENGINE_ON,
  watchtower: ENGINE_ON,
  archery_range: ENGINE_ON,
  high_road: ENGINE_ON,
  wizard_tower: ENGINE_ON,
  training_dummy: ENGINE_ON,
  observatory: ENGINE_ON,
  campfire: ENGINE_ON,
};
