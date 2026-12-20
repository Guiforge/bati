// The iso village demo, for the team and for qa's captures. Opens with bati://dev-iso in a dev
// build and in the `.perf` release build (constants/isoPoc.ts); anywhere else it sends the hero home.
// It draws the engine's VillageMap on the CLI's default village. Dev-only copy, no i18n.

import { Redirect, useIsFocused, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, StatusBar } from "react-native";
import { XStack, YStack } from "tamagui";
import { AppButton } from "@/components/common/AppButton";
import { FlameFlicker } from "@/components/common/FlameFlicker";
import { ScreenBackButton } from "@/components/common/ScreenBackButton";
import { Text } from "@/components/common/Text";
import * as content from "@/components/village/engine/content";
import { writeDump } from "@/components/village/engine/dev/logDump";
import { ClaimedBasesContext } from "@/components/village/engine/runtime/useScene";
import { villageRuntime } from "@/components/village/engine/runtime/villageRuntime";
import { VillageMap } from "@/components/village/engine/VillageMap";
import { trainingOf } from "@/components/village/training";
import { ISO_POC } from "@/constants/isoPoc";
import { ANIMALS } from "@/db/crestRules";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { JOUR_SEUL } from "@/src/distribution";
import { project } from "@/src/engine/core/projection";
import { composeScene } from "@/src/engine/scene/compose";
import { standingAt } from "@/src/engine/scene/ground";
import { LAYERS } from "@/src/engine/scene/kinds";
import type { BuildingId, SceneInput } from "@/src/engine/scene/types";
import { reportError } from "@/src/reportError";
import { APP_BAND, PHONE_AREA } from "@/src/village/appFrame";
import { bandAt, lightOf } from "@/src/village/light";

/**
 * The link's params, all optional strings.
 * - `palier`: village level 1..12 (12 when absent or invalid).
 * - `ambiance`: `jour`|`day` or `nuit`|`night` forces the light; otherwise the clock decides.
 * - `jourseul`: `1` pins the light to day, as the Play build does.
 * - `fige`: `1` freezes the life (no ambient motion).
 * - `nu`: `1` hides the control bar.
 * - `bld` and `rang`: draw one building alone at that rank (`bld` a content id, `rang` an integer).
 * - `base`: with `bld`, the rule B base claimed for it (an upgrade's legendary and mythic need one; 0 when absent).
 * - `peint`: comma list of `sol`, `foret`, `decor` (or `tout`) painted layers; absent turns all three on (G8-04: the new map's painted layers default on).
 * - `dump`: a name; writes the composed scene as ISO_DUMP lines once after mount.
 * - `hide`: comma list of LayerId to switch off, as `engine profile --without`; unknown names ignored with a dev warning.
 * - `quality`: `rich` (default), `standard` or `lite`.
 * - `zoom`: a camera zoom, or `max` for the last zoom step; the map opens there, centred on the scene,
 *   instead of the opening framing (perf.sh's pan-max: adb cannot pinch).
 * - `at`: `gx,gy`, with `zoom`: centres the zoomed view on that grid cell's projection instead of the scene's middle.
 * - `cadre`: `app` lays the map out in the app's map area (PHONE_AREA, 412 x 775 dp, top left) with the app's band
 *   (APP_BAND), as the village tab shows it; absent, the map fills the screen with no band.
 * - `bande`: `dawn`, `day`, `dusk` or `night` forces the time band (and its light), so the guardian's pose and spot of that
 *   band show; with `jour` (the day number) the opening is fully chosen.
 * - `flamme`: `0` to `5`, the hero's flame tier, which the campfire's lights follow (0 a low warm glow, 1-2 the fire, 3+ the fire and the
 *   hearth's light); absent, the lights stand as authored.
 * - `crest`: `<animal>.<stage>` (`bear.adult`, `salmon.legendary`): the hero's crest, so its guardian shows; absent or invalid, none.
 * - `probe`: comma list of measurement switches, off by default: `noshadow` (no soft shadow on map hosts),
 *   `nofilter` (no CSS filter on night figures), `nofar` (far set off, every host decodes at the level),
 *   `blurshadow` (the outset shadows as blurred boxShadow, the pre-gradient look; gradients are the default).
 */
export type DevIsoParams = Partial<
  Record<
    | "palier"
    | "ambiance"
    | "jourseul"
    | "fige"
    | "nu"
    | "bld"
    | "rang"
    | "base"
    | "peint"
    | "dump"
    | "hide"
    | "quality"
    | "zoom"
    | "at"
    | "cadre"
    | "probe"
    | "crest"
    | "bande"
    | "flamme"
    | "jour",
    string
  >
>;

const QUALITIES = ["rich", "standard", "lite"] as const;
const CREST_STAGES = ["young", "adult", "venerable", "legendary"] as const;
const BANDS = ["dawn", "day", "dusk", "night"] as const;

/** `crest=bear.adult`: an animal of db/crestRules and a stage, else no crest. */
function devCrest(raw: string | undefined): SceneInput["village"]["crest"] {
  const [, animal = "", stage] = /^([a-z]+)\.([a-z]+)$/.exec(raw ?? "") ?? [];
  const s = CREST_STAGES.find((x) => x === stage);
  return (ANIMALS as readonly string[]).includes(animal) && s ? { animal, stage: s } : null;
}

// Own keys only: `"toString" in buildings` is true.
const isBuilding = (id: string): id is BuildingId => Object.hasOwn(content.buildings, id);

const forcedLight = (ambiance: string | undefined): "day" | "night" | null =>
  ambiance === "jour" || ambiance === "day"
    ? "day"
    : ambiance === "nuit" || ambiance === "night"
      ? "night"
      : null;

// biome-ignore lint/style/useComponentExportOnlyModules: the route's pure input builder is part of its contract and its tests import it from here.
export function devSceneInput(
  params: DevIsoParams,
  clock: { now: Date; dayOnly: boolean },
): SceneInput {
  const level = /^(?:[1-9]|1[0-2])$/.test(params.palier ?? "") ? Number(params.palier) : 12;
  const bld = params.bld;
  const single =
    bld !== undefined && isBuilding(bld) && /^\d+$/.test(params.rang ?? "")
      ? ([bld, Number(params.rang)] as const)
      : null;
  // `drawn` is typed as every building but holds only the standing ones, as the CLI's does.
  const standing = Object.fromEntries(standingAt(content, level).map((id) => [id, level]));
  // G8L-81: each building's ceiling (its coin's number or star), and every rank clamped by it as the CLI's max state is
  const { ceiling } = trainingOf(standing as SceneInput["drawn"]);
  const drawn = (
    single
      ? { [single[0]]: single[1] }
      : Object.fromEntries(
          Object.keys(standing).map((id) => [
            id,
            Math.min(level, ceiling[id as BuildingId] ?? level),
          ]),
        )
  ) as SceneInput["drawn"];
  const band =
    BANDS.find((b) => b === params.bande) ??
    forcedLight(params.ambiance) ??
    bandAt(clock.now, { dayOnly: clock.dayOnly || params.jourseul === "1" });
  const light = lightOf(band);
  const named = params.peint?.split(",");
  const on = (k: "sol" | "foret" | "decor") =>
    named ? named.includes(k) || named.includes("tout") : true;
  return {
    village: {
      schemaVersion: 1,
      villageLevel: level,
      buildings: drawn,
      crest: devCrest(params.crest),
      vocation: null,
      seed: 1,
      earned: [],
      residents: [],
    },
    drawn,
    // no medals in the dev route (agree compares its boxes with png's), only the ceilings
    ...(single ? {} : { training: { best: [], muscle: {}, ceiling } }),
    growth: null,
    light,
    band,
    season: null,
    event: null,
    biome: "default",
    layers: { paintedGround: on("sol"), paintedForest: on("foret"), paintedDecor: on("decor") },
    mode: single ? { single: single[0] } : "map",
    quality: QUALITIES.find((q) => q === params.quality) ?? "rich",
    ...(/^[0-5]$/.test(params.flamme ?? "") && { flame: Number(params.flamme) }),
    // `jour`: the day number the inhabitants' daily draw is seeded by (which stories play), 1 unless given
    day: /^\d+$/.test(params.jour ?? "") ? Number(params.jour) : 1,
    partyGathering: false,
  };
}

/**
 * The rule B bases the route draws with: the map claims every building's base at the village level, as `png`'s max
 * state does, so an upgrade shows its legendary and mythic at the tiers that earn them instead of its own rank-3
 * painting at every tier (loop R2-PRO-04); `bld` claims `base`.
 */
// biome-ignore lint/style/useComponentExportOnlyModules: a pure helper of the route, beside devSceneInput.
export function devBases(
  params: DevIsoParams,
  input: SceneInput,
): Partial<Record<BuildingId, number>> {
  if (typeof input.mode === "object") return { [input.mode.single]: Number(params.base) || 0 };
  const n = input.village.villageLevel;
  return Object.fromEntries(Object.keys(input.drawn).map((id) => [id, n]));
}

const PALIERS = Array.from({ length: 12 }, (_, i) => i + 1);
// The guardian bar's choices: the crest animals (db/crestRules) and stages, the time bands. Dev-only copy, no i18n.
const GUARDIANS: readonly [string, string][] = [
  ["", "Aucun"],
  ["bear", "Ours"],
  ["stag", "Cerf"],
  ["horse", "Cheval"],
  ["ermine", "Hermine"],
  ["boar", "Sanglier"],
  ["salmon", "Saumon"],
];
const STAGE_NAMES: Readonly<Record<(typeof CREST_STAGES)[number], string>> = {
  young: "Jeune",
  adult: "Adulte",
  venerable: "Vénérable",
  legendary: "Légendaire",
};
const BAND_NAMES: Readonly<Record<(typeof BANDS)[number], string>> = {
  dawn: "Aube",
  day: "Jour",
  dusk: "Soir",
  night: "Nuit",
};

/** One compact choice of the dev bars: the selected one filled, the others outlined. */
function Choice(p: { testID: string; on: boolean; label: string; onPress: () => void }) {
  return (
    <AppButton
      testID={p.testID}
      fullWidth={false}
      size="2"
      variant={p.on ? "primary" : "outline"}
      onPress={p.onPress}
    >
      <Text>{p.label}</Text>
    </AppButton>
  );
}

function DevIso({ params }: { params: DevIsoParams }) {
  const focused = useIsFocused();
  const reducedMotion = useReducedMotion();
  // shortcut: `now` is fixed at mount, so the light does not switch at 20:00 while the route
  // stays open; upgrade when the Village tab owns a live clock.
  const [now] = useState(() => new Date());
  const [level, setLevel] = useState(() =>
    String(devSceneInput(params, { now, dayOnly: JOUR_SEUL }).village.villageLevel),
  );
  const [ambiance, setAmbiance] = useState(params.ambiance);
  // The guardian bar drives the same state as the crest=, bande= and jour= params (kept for the atelier).
  const [crest, setCrest] = useState(params.crest);
  const [bande, setBande] = useState(params.bande);
  const [jour, setJour] = useState(params.jour);
  const [guardianBar, setGuardianBar] = useState(false);
  const input = devSceneInput(
    { ...params, palier: level, ambiance, crest, bande, jour },
    { now, dayOnly: JOUR_SEUL },
  );
  const shownCrest = input.village.crest;
  // a choice redraws the map from a fresh mount: the guardian's spot and pose are drawn once per opening
  const choose = (f: () => void) => {
    villageRuntime.drawnInput = null;
    f();
  };
  const night = input.light === "night";
  // Seeded once before the map mounts: useCamera starts from villageRuntime.camera (clamped) when set.
  useState(() => {
    villageRuntime.probe = new Set((params.probe ?? "").split(",").filter(Boolean));
    const steps = content.mapMeta.zoom.steps;
    const zoom = params.zoom === "max" ? steps[steps.length - 1] : Number(params.zoom);
    if (params.zoom === undefined || zoom === undefined || !(zoom > 0)) return;
    const b = composeScene(input, content).bounds;
    const [gx, gy] = (params.at ?? "").split(",").map(Number);
    const cell =
      params.at !== undefined && Number.isFinite(gx) && Number.isFinite(gy)
        ? project([gx ?? 0, gy ?? 0])
        : null;
    villageRuntime.camera = { zoom, x: cell?.[0] ?? b.x + b.w / 2, y: cell?.[1] ?? b.y + b.h / 2 };
  });
  const hidden = (params.hide ?? "").split(",").filter(Boolean);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `hidden` is derived from the param, which is the trigger.
  useEffect(() => {
    for (const n of hidden.filter((n) => !(LAYERS as readonly string[]).includes(n)))
      reportError("dev-iso hide", new Error(`unknown layer ${n}`));
  }, [params.hide]);
  const name = params.dump?.replace(/[^\w.-]/g, "") || undefined;
  // shortcut: the dump is the Scene, not the legacy sprite list scripts/iso/loupe_checks.py and
  // loupe_crop.py read; update or retire those loupe scripts before G8.

  // biome-ignore lint/correctness/useExhaustiveDependencies: the dump is of the first input only, once after mount.
  useEffect(() => {
    if (name) {
      writeDump(
        name,
        composeScene(input, content, {
          bases: devBases(params, input),
          roads: content.roadsAt,
          shadows: content.shadowsOf,
          masks: content.maskOf,
          order: content.staticOrder(),
        }),
      );
    }
  }, []);

  // the status bar's height, not the safe-area hook: tests import this route's devSceneInput in node, where that module does not load
  return (
    <YStack flex={1} bg="background" pt={params.nu === "1" ? 0 : (StatusBar.currentHeight ?? 0)}>
      {params.nu === "1" ? null : (
        <XStack testID="dev-iso-barre" items="center">
          <ScreenBackButton />
          <ScrollView horizontal>
            {PALIERS.map((n) => (
              <AppButton
                key={n}
                testID={`dev-iso-palier-${n}`}
                fullWidth={false}
                size="2"
                variant={String(n) === level ? "primary" : "outline"}
                onPress={() => {
                  villageRuntime.drawnInput = null;
                  setLevel(String(n));
                }}
              >
                <Text>{n}</Text>
              </AppButton>
            ))}
            <AppButton
              testID="dev-iso-ambiance"
              fullWidth={false}
              size="2"
              variant="outline"
              onPress={() => {
                villageRuntime.drawnInput = null;
                setBande(undefined);
                setAmbiance(night ? "jour" : "nuit");
              }}
            >
              <Text>{night ? "Jour" : "Nuit"}</Text>
            </AppButton>
            <Choice
              testID="dev-iso-gardien"
              on={guardianBar}
              label="Gardien"
              onPress={() => setGuardianBar(!guardianBar)}
            />
          </ScrollView>
        </XStack>
      )}
      {params.nu === "1" || !guardianBar ? null : (
        <YStack testID="dev-iso-gardiens">
          <ScrollView horizontal>
            {GUARDIANS.map(([animal, label]) => (
              <Choice
                key={animal || "none"}
                testID={`dev-iso-gardien-${animal || "aucun"}`}
                on={(shownCrest?.animal ?? "") === animal}
                label={label}
                onPress={() =>
                  choose(() =>
                    setCrest(animal ? `${animal}.${shownCrest?.stage ?? "adult"}` : undefined),
                  )
                }
              />
            ))}
          </ScrollView>
          <ScrollView horizontal>
            {/* before the 8th session there is no crest: only the two eyes watch from cover */}
            <Choice
              testID="dev-iso-stade-yeux"
              on={!shownCrest}
              label="Avant (yeux)"
              onPress={() => choose(() => setCrest(undefined))}
            />
            {CREST_STAGES.map((stage) => (
              <Choice
                key={stage}
                testID={`dev-iso-stade-${stage}`}
                on={shownCrest?.stage === stage}
                label={STAGE_NAMES[stage]}
                onPress={() => choose(() => setCrest(`${shownCrest?.animal ?? "bear"}.${stage}`))}
              />
            ))}
          </ScrollView>
          <ScrollView horizontal>
            {BANDS.map((b) => (
              <Choice
                key={b}
                testID={`dev-iso-bande-${b}`}
                on={input.band === b}
                label={BAND_NAMES[b]}
                onPress={() => choose(() => setBande(b))}
              />
            ))}
            <Choice
              testID="dev-iso-jour-suivant"
              on={false}
              label={`Jour ${input.day} +1`}
              onPress={() => choose(() => setJour(String(input.day + 1)))}
            />
          </ScrollView>
        </YStack>
      )}
      <YStack
        {...(params.cadre === "app" ? { width: PHONE_AREA.w, height: PHONE_AREA.h } : { flex: 1 })}
      >
        {/* remounted per level and light, with drawnInput cleared on press: the map holds a change until its next wave, too slow for an audit */}
        <ClaimedBasesContext.Provider value={devBases(params, input)}>
          <VillageMap
            key={`${level}-${input.light}-${crest}-${input.band}-${input.day}`}
            input={input}
            {...(params.cadre === "app" ? { band: APP_BAND } : {})}
            shown={LAYERS.filter((l) => !hidden.includes(l))}
            life={{ focused, reducedMotion, fige: params.fige === "1", e2e: false, paused: false }}
            waiting={<FlameFlicker />}
          />
        </ClaimedBasesContext.Provider>
      </YStack>
    </YStack>
  );
}

// The guard sits outside the screen so no hook runs conditionally (React Compiler).
export default function DevIsoRoute() {
  const params = useLocalSearchParams<DevIsoParams>();
  if (!ISO_POC) return <Redirect href="/" />;
  return <DevIso params={params} />;
}
