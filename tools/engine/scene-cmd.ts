// `scene` and `inspect`: the CLI's default village as JSON, and one of its entities with its resolved content.

import { BEST_MAX, bestOf, trainingOf } from "@/components/village/training";
import * as content from "@/content/village/generated/index.node";
import { maskOf } from "@/content/village/generated/masks";
import { staticOrder } from "@/content/village/generated/order";
import { roadsAt } from "@/content/village/generated/roads";
import { shadowsOf } from "@/content/village/generated/shadows";
import { type BuildingCode, buildingDefinitions } from "@/db/schema";
import { drawnStage } from "@/src/engine/scene/buildings";
import { composeScene } from "@/src/engine/scene/compose";
import { imageHosts } from "@/src/engine/scene/decode";
import { GROUND_RASTER } from "@/src/engine/scene/ground";
import { maxLevel } from "@/src/engine/scene/square";
import type {
  BuildingId,
  Crest,
  DayBand,
  Entity,
  Scene,
  SceneInput,
} from "@/src/engine/scene/types";
import { lightOf } from "@/src/village/light";
import { type FixtureState, ranksIn, STATES } from "./ranks";
import { BANDS } from "./schema/band";
import { drawnRank, type StageMap } from "./stages";

export type Result = { code: number; stdout: string; stderr: string };

export const line = (value: unknown) => `${JSON.stringify(value)}\n`;

// Bad input: exit 2, one envelope on stdout under --json (or `json`), the same line on stderr otherwise.
export function bad(path: string, expected: string, found: string | null, json: boolean): Result {
  const error = { path, expected, found };
  return json
    ? { code: 2, stdout: line({ ok: false, errors: [error] }), stderr: "" }
    : { code: 2, stdout: "", stderr: line(error) };
}

type Flags = {
  values: Map<string, string>;
  /** The arguments that are no flag, the command first. */
  positional: string[];
  unknown?: string;
  /** A flag with no value (a value starting with `--` is none): what stood after it. */
  missing?: { name: string; found: string | null };
};

/** The value of each of `names`, the positionals (at most `allowed`), or the first argument that is none of them or the first flag with no value. */
export function flagsOf(argv: readonly string[], names: readonly string[], allowed = 1): Flags {
  const values = new Map<string, string>();
  const positional: string[] = [];
  const skip = argv.findIndex((a) => !a.startsWith("-")); // the command itself: a flag's value is never one
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] ?? "";
    const next = argv[i + 1];
    if (names.includes(a)) {
      if (next === undefined || next.startsWith("--")) {
        return {
          values,
          positional,
          missing: { name: a, found: next ?? null },
        };
      }
      values.set(a, next);
      i++;
    } else if (
      !a.startsWith("-") &&
      positional.length < allowed &&
      (i === skip || positional.length > 0)
    ) {
      positional.push(a);
    } else if (a !== "--json") {
      return { values, positional, unknown: a };
    }
  }
  return { values, positional };
}

/** An unknown flag or argument, or a flag with no value, as the exit 2 result; null when the flags parse. */
export function flagError(
  { unknown, missing }: Flags,
  asJson: boolean,
  list: string,
  after: string,
): Result | null {
  if (missing) {
    const expected = missing.name === "--out" ? "a file path" : "a value";
    return bad(missing.name.slice(2), expected, missing.found, true); // as for an unknown flag: a mistyped --json may have meant it
  }
  if (unknown?.startsWith("-")) return bad("flag", list, unknown, true);
  if (unknown !== undefined) return bad("argument", `no argument after ${after}`, unknown, asJson);
  return null;
}

export { type FixtureState, STATES };

/** The rank of every building standing at level n in a fixture state (ranks.ts). */
export const ranksAt = (n: number, state: FixtureState): Record<string, number> =>
  ranksIn(content, n, state);

/**
 * G8L-90: the roof coins the opening showed at level n - 1 in the same fixture state, as a player who climbed there
 * (training.ts bestOf keeps a building tied for third): each level's three are the previous level's held through ties.
 */
function heldAt(n: number, state: FixtureState): BuildingId[] {
  let held: BuildingId[] = [];
  for (let k = 1; k < n; k++)
    held = bestOf(ranksAt(k, state) as SceneInput["drawn"], held).slice(0, BEST_MAX);
  return held;
}

/** The CLI's default village (scene, inspect, png and budget build it with this): every building standing at level n, at rank n, or one building alone at `single`'s rank; a later `--state` may replace it. */
export function villageInput(
  n: number,
  light: "day" | "night",
  single: [string, number] | null,
  quality: SceneInput["quality"],
  day: number,
  band: DayBand = light === "night" ? "night" : "day",
  state: FixtureState = "max",
  ranks: Readonly<Record<string, number>> = {},
  growth: SceneInput["growth"] = null,
  crest: Crest | null = null,
): SceneInput {
  const standing = (
    single ? { [single[0]]: single[1] } : { ...ranksAt(n, state), ...ranks }
  ) as SceneInput["drawn"];
  return {
    village: {
      schemaVersion: 1,
      villageLevel: n,
      buildings: standing,
      crest,
      vocation: null,
      seed: 1,
      earned: [],
      residents: [],
    },
    drawn: standing,
    growth,
    ...(single ? {} : { training: trainingOf(standing, heldAt(n, state)) }),
    light,
    band,
    season: null,
    event: null,
    biome: "default",
    layers: { paintedGround: true, paintedForest: true, paintedDecor: true },
    mode: single ? { single: single[0] as never } : "map",
    quality,
    day,
    partyGathering: false,
  };
}

/** A `--band` value: null when absent, undefined when not a band. */
export const bandOf = (raw: string | null): DayBand | null | undefined =>
  raw === null ? null : BANDS.find((b) => b === raw);

const LIST = "--json | --level | --light | --quality | --day | --band";
const NAMES = LIST.split(" | ").slice(1);
const QUALITIES = ["rich", "standard", "lite"] as const;

type Opts = {
  n: number;
  light: "day" | "night";
  quality: SceneInput["quality"];
  day: number;
  /** Absent: the light's band, night or day. */
  band?: DayBand;
  /** Absent: max, every building at rank n. */
  state?: FixtureState;
  /** Ranks that replace the state's (film --ritual's old and new building). */
  ranks?: Readonly<Record<string, number>>;
  /** Claimed rule-B bases, as the screen provides them (the skirt bake walks them, G8L-41). */
  bases?: Readonly<Record<string, number>>;
  /** png --ready: the claim overlay's state (absent: none, as every still before G8L-52). */
  growth?: SceneInput["growth"];
  /** png --crest (G8L-71): the hero's animal and stage; absent, none yet, as every still before. */
  crest?: Crest | null;
  /** png --stage-map (G8L-77): the what-if ten-rank map the ladders are read with; absent, the app's. */
  stageMap?: StageMap;
};

/** Ranks and bases drawn so each building shows the stage `map` gives it (stages.ts drawnRank). */
function underMap(
  ranks: Readonly<Record<string, number>>,
  bases: Readonly<Record<string, number>> | undefined,
  map: StageMap,
) {
  const prereq = (id: string) =>
    Object.hasOwn(buildingDefinitions, id)
      ? buildingDefinitions[id as BuildingCode].prerequisiteBuilding
      : null;
  return {
    ranks: Object.fromEntries(Object.entries(ranks).map(([id, r]) => [id, drawnRank(id, r, map)])),
    bases:
      bases &&
      Object.fromEntries(
        Object.entries(bases).map(([id, b]) => [id, drawnRank(prereq(id) ?? "", b, map)]),
      ),
  };
}

/** `--light` and `--band` together: the band is night exactly when the light is, as bandAt and lightAt agree in the app. */
function lightAndBand(
  light: "day" | "night" | null,
  raw: string | null,
  asJson: boolean,
): Result | { light: "day" | "night"; band: DayBand } {
  const b = bandOf(raw);
  if (b === undefined) return bad("band", BANDS.join(" | "), raw, asJson);
  const lit = light ?? lightOf(b ?? "day");
  if (b !== null && (b === "night") !== (lit === "night"))
    return bad("band", `a band of the ${lit} light`, raw, asJson);
  return { light: lit, band: b ?? (lit === "night" ? "night" : "day") };
}

/** The shared flags of `scene` and `inspect`, checked in the order level, light, quality, day, band. */
function options(parsed: Flags, asJson: boolean): Result | Opts {
  const flag = (name: string) => parsed.values.get(name) ?? null;
  const [level, light, quality, day, band] = [
    flag("--level"),
    flag("--light"),
    flag("--quality"),
    flag("--day"),
    flag("--band"),
  ];
  const max = maxLevel(content);
  const n = level === null ? max : Number(level);
  if (!(/^\d+$/.test(level ?? "1") && n >= 1 && n <= max))
    return bad("level", `an integer from 1 to ${max}`, level, asJson);
  if (light !== null && light !== "day" && light !== "night")
    return bad("light", "day | night", light, asJson);
  const q = QUALITIES.find((x) => x === (quality ?? "standard"));
  if (!q) return bad("quality", QUALITIES.join(" | "), quality, asJson);
  if (!/^\d+$/.test(day ?? "1")) return bad("day", "a non-negative integer", day, asJson);
  const lit = lightAndBand(light, band, asJson);
  return "code" in lit ? lit : { n, quality: q, day: day === null ? 1 : Number(day), ...lit };
}

/** The one composer of the CLI's default village. */
/** A max hero's claimed bases (rule B): every base up to n, so the stages that need one show (png's max state, dev-iso, agree). */
export function maxBases(n: number): Record<string, number> {
  return Object.fromEntries(Object.keys(ranksAt(n, "max")).map((id) => [id, n]));
}

export function sceneOf(
  { n, light, quality, day, band, state, ranks, bases, growth, crest, stageMap }: Opts,
  single: [string, number] | null = null,
): Scene {
  const shown =
    stageMap && !single
      ? underMap({ ...ranksAt(n, state ?? "max"), ...ranks }, bases, stageMap)
      : { ranks, bases };
  return composeScene(
    villageInput(n, light, single, quality, day, band, state, shown.ranks, growth, crest),
    content,
    {
      roads: roadsAt,
      shadows: shadowsOf,
      order: staticOrder(),
      masks: maskOf,
      ...(shown.bases && { bases: shown.bases as never }),
    },
  );
}

/** `scene --level N --light day|night --quality q --day d --band dawn|day|dusk|night`: the composed scene of the CLI's default village. */
export function runScene(argv: readonly string[]): Result {
  const asJson = argv.includes("--json");
  const parsed = flagsOf(argv, NAMES);
  const failed = flagError(parsed, asJson, LIST, "scene") ?? options(parsed, asJson);
  return "code" in failed ? failed : { code: 0, stdout: line(sceneOf(failed)), stderr: "" };
}

/** The content an entity is drawn from, by kind; null for a kind with none. */
export function configOf({ kind, configId }: Entity, villageLevel: number): unknown {
  const at = (t: unknown) => (t as Record<string, unknown>)[configId ?? ""];
  switch (kind) {
    case "building":
      return (content.buildingIds as readonly string[]).includes(configId ?? "")
        ? content.buildingOf(configId ?? "")
        : undefined;
    case "decor":
      return configId?.startsWith("district.")
        ? content.mapAt(villageLevel).layout.districts
        : (at(content.decorConfig()) ?? at(content.campConfig()));
    case "forest":
      return at(content.forestConfig());
    case "terrain":
      return at(content.worldConfig());
    case "wall":
      return content.rampartConfig();
    case "bridge":
      return content.waterConfig().pieces.bridge;
    case "water":
      return content.waterConfig();
    case "inhabitant":
      return at(content.actorsConfig());
    case "statue":
      return content.statueConfig();
    case "ambiance":
      return content.mapAt(villageLevel).ambiances;
    case "field":
    case "hedge":
      return content.mapAt(villageLevel).layout.fields;
    case "road":
      return content.mapAt(villageLevel).roads;
    case "skirt":
    case "skirtPiece":
      return content.mapAt(villageLevel).dressing;
    case "ground":
      if (configId === GROUND_RASTER) return { pxPerDp: content.mapMeta.zoom.groundPxPerDp };
      return configId === "water.ribbon" ? content.waterConfig().ribbon : null;
    default:
      return null;
  }
}

function inspection(scene: Scene, entity: Entity, layer: string, rank: number, opts: Opts) {
  const { id, traits } = entity;
  const body = entity.slot.find((p) => p.part === "body");
  const host = imageHosts(scene, content, opts.light).find(
    (h) => h.entity === id && h.asset !== null && h.source !== null,
  );
  const def = configOf(entity, opts.n);
  const stage =
    entity.kind === "building" && def
      ? (drawnStage(def as never, opts.n, 0, opts.light)?.stage ?? null)
      : null;
  const image = host?.source ? { key: host.asset, w: host.source.w, h: host.source.h } : null;
  return {
    ok: true,
    id,
    layer,
    rank,
    entity,
    config: def ?? null,
    visual: { stage, visual: body?.visual ?? null, image },
    slot: entity.slot,
    shadow: traits.shadow ?? null,
    lights: traits.lights ?? [],
    effects: traits.effects ?? [],
  };
}

/** `inspect <entity id>` with the scene flags: where the entity sits in the scene and the content behind it. */
export function runInspect(argv: readonly string[]): Result {
  const asJson = argv.includes("--json");
  const parsed = flagsOf(argv, NAMES, 2);
  const failed = flagError(parsed, asJson, LIST, "the entity id");
  if (failed) return failed;
  const id = parsed.positional[1];
  const opts = options(parsed, asJson);
  if ("code" in opts) return opts;
  const scene = sceneOf(opts);
  for (const [layer, list] of Object.entries(scene.layers)) {
    const rank = list.findIndex((e) => e.id === id);
    const entity = list[rank];
    if (entity)
      return { code: 0, stdout: line(inspection(scene, entity, layer, rank, opts)), stderr: "" };
  }
  return bad("entityId", "an entity id of the scene", id ?? null, asJson);
}

/** The first word before any flag value: the command, or the value flag that stands where it should. */
function commandOf(argv: readonly string[], valueFlags: readonly string[]): string | undefined {
  return argv.find((a) => valueFlags.includes(a) || !a.startsWith("-"));
}

/** scene and inspect, or the command error of a value flag with no command before it; null for any other command. `pngFlags` are the value flags of png. */
export function sceneCommand(
  argv: readonly string[],
  commands: string,
  pngFlags: readonly string[],
): Result | null {
  const command = commandOf(argv, [...NAMES, ...pngFlags]);
  if (command === "scene") return runScene(argv);
  if (command === "inspect") return runInspect(argv);
  return command?.startsWith("-")
    ? bad("command", commands, command, argv.includes("--json"))
    : null;
}

/** A `--state` value: max when absent, null when not a state. */
export const stateOf = (raw: string | null): FixtureState | null =>
  STATES.find((s) => s === (raw ?? "max")) ?? null;
