// Engine CLI logic. Exit codes: 0 ok, 1 failed check, 2 bad input, 3 skipped (no browser).
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import type { VisualStage } from "@/constants/buildingStages";
import { rawColors } from "@/constants/rawColors";
import { groundAt } from "@/content/village/generated/ground";
import * as content from "@/content/village/generated/index.node";
import { maskOf } from "@/content/village/generated/masks";
import { ANIMALS } from "@/db/crestRules";
import { type BuildingCode, buildingCodes, buildingDefinitions } from "@/db/schema";
import {
  captionAt,
  levelPlan,
  maskTop,
  rankShots,
  ritualBoxes,
  windowsOf,
} from "@/src/engine/behaviour/ritual";
import {
  type Band,
  type Camera,
  cameraLimits,
  clampCamera,
  coverOf,
  frameScene,
  openingAt,
  openingBox,
} from "@/src/engine/core/camera";
import type { Rect } from "@/src/engine/core/projection";
import { drawnStage } from "@/src/engine/scene/buildings";
import { entityId } from "@/src/engine/scene/ids";
import { paintedBox, selectionOf, walking } from "@/src/engine/scene/overlay";
import { skirtGround } from "@/src/engine/scene/skirt";
import { maxLevel } from "@/src/engine/scene/square";
import type {
  BuildingId,
  Crest,
  DayBand,
  Opening,
  Scene,
  SceneInput,
} from "@/src/engine/scene/types";
import { HAUTEUR_BANDEAU } from "@/src/village/tabLayout";
import { checkActor } from "./actors-check";
import { type AgreeDeps, runAgree } from "./agree";
import {
  checkAnchor,
  checkArtNames,
  checkEarnedSlots,
  checkOwner,
  checkPaintings,
  isImageEntry,
} from "./art-check";
import { checkAssets, productionGaps, readAssetInput } from "./assets";
import { atelierBoxes, browserMissing, exitOf, playwrightDir, spawnAtelier } from "./atelier";
import { runBudget } from "./budget-cmd";
import { checkBuilding } from "./building-check";
import { runCheck } from "./check-cmd";
import { baselineArgs, compare, DIFF_LIMIT, decodePng, encodePng } from "./diff";
import { checkBuildingEffects, checkPresets } from "./effects-check";
import { contactSheet, FILM_MAX_FRAMES, filmTimes } from "./film";
import { ROOT } from "./format";
import { walkImages, webpSize } from "./generate";
import { runLife } from "./life-cmd";
import { runMove } from "./move-cmd";
import { runPlace } from "./place-cmd";
import { type Decor, layoutErrors } from "./placement-check";
import { checkPlaces, type LayoutData, type PlaceData } from "./places-check";
import { encodeRaster, png, pngFrames, renderInstalled } from "./png";
import { appUi, buildingPanel, COMPACT_TITLE, type PanelPainting, WALK_SCRIM } from "./png/app-ui";
import { cropTo } from "./png/crop";
import type { Raster } from "./png/draw";
import { decodeArt } from "./png/index";
import { appWave } from "./png/lights";
import { OVERLAY_NAMES, type OverlayName, overlay, scrims } from "./png/overlay";
import { APP_BAND, PHONE_AREA } from "./png/resolve";
import { type ProfileDeps, runProfile } from "./profile-cmd";
import { parseRitual, ritualFrames } from "./ritual-film";
import { runRoads } from "./roads-cmd";
import { scaffold, scaffoldVillager, stubErrors } from "./scaffold";
import {
  bad,
  bandOf,
  type FixtureState,
  flagError,
  flagsOf,
  line,
  maxBases,
  type Result,
  ranksAt,
  STATES,
  sceneCommand,
  sceneOf,
  stateOf,
} from "./scene-cmd";
import { SCHEMAS } from "./schema";
import { checkLife } from "./schema/life-check";
import { checkPlacements } from "./schema/placements-check";
import { stageMapOf } from "./stages";
import { type ContentError, validateContent } from "./validate";
import { runWave } from "./wave-cmd";

const COMMANDS =
  "agree | assets | budget | check | diff | film | inspect | life | move | new | place | png | profile | render | roads | scene | schema | sheet | validate | wave";
const KINDS: readonly string[] = Object.keys(SCHEMAS).sort();
const MAP_DIR = "content/village/map";
const REPO_DIR = "content/village";
// A file under effects is "effects" (families.json aside), under actors "actor" (styles.* aside), under placements "placements", under life "life".
const kindOf = (file: string) => {
  const base = path.basename(file);
  if (path.basename(path.dirname(file)) === "placements") return "placements";
  if (path.basename(path.dirname(file)) === "life") return "life";
  if (path.basename(path.dirname(file)) === "actors")
    return base.split(".")[0] === "styles" ? "styles" : "actor";
  if (path.basename(path.dirname(file)) !== "effects") return base.split(".")[0] ?? "";
  return base === "families.json" ? "families" : "effects";
};
const readJson = (file: string): unknown => JSON.parse(fs.readFileSync(file, "utf8"));

/** Schema errors of one file, then the rules that read other files: the cross-file art and place rules against content/village/map/, the building folder rules. */
function validateFile(file: string): ContentError[] {
  const kind = kindOf(file);
  let data: unknown;
  try {
    data = readJson(file);
  } catch (e) {
    return [{ path: kind, expected: "valid JSON", found: e instanceof Error ? e.message : null }];
  }
  const errors = validateContent(kind, data);
  if (errors.length > 0) return errors;
  if (kind === "building") return checkBuildingFolder(file, data);
  if (kind === "actor") return checkActor(file, data);
  if (kind === "placements") return checkPlacements(data as Parameters<typeof checkPlacements>[0]);
  if (kind === "life") return checkLife(file, data as Parameters<typeof checkLife>[1]);
  if (kind === "effects") return checkPresets(file, data as Parameters<typeof checkPresets>[1]);
  return crossFile(kind, data);
}

/** The rules that read another file from content/village/map/. */
function crossFile(kind: string, data: unknown): ContentError[] {
  if (kind === "art" || kind === "decor") {
    const [decor, art] = kind === "art" ? [mapJson("decor"), data] : [data, mapJson("art")];
    return checkArtNames(decor as Parameters<typeof checkArtNames>[0], art as ArtJson);
  }
  if (kind === "square")
    return [
      ...checkOwner((data as { rampart: { owner: string } }).rampart.owner),
      ...anchors(data, ["rampart", "statue"], "square"),
    ];
  if (kind === "water") return anchors(data, [], "water");
  if (kind === "dressing")
    return checkDressing(data as { kits: Record<string, { pieces: string[] }> });
  if (kind === "layout") {
    return layoutErrors(data as LayoutData, mapJson("decor") as Decor);
  }
  if (kind !== "places") return [];
  const layout = mapJson("layout") as LayoutData;
  const places = data as Parameters<typeof checkEarnedSlots>[0] & {
    cells: Record<string, PlaceData>;
  };
  return [
    ...checkPlaces(places),
    ...checkEarnedSlots(
      places,
      layout,
      mapJson("decor") as Parameters<typeof checkEarnedSlots>[2],
      (mapJson("square") as { vocation: { objects: { cells: number[][] } } }).vocation.objects
        .cells,
    ),
  ];
}

type ArtJson = Record<string, Record<string, unknown>>;

/** Every kit piece names an art.json decor entry; every ground kind a placed building's skirt stands on has a kit. */
function checkDressing(data: { kits: Record<string, { pieces: string[] }> }): ContentError[] {
  const decor = (mapJson("art") as ArtJson).decor ?? {};
  const errors = Object.entries(data.kits).flatMap(([kit, { pieces }]) =>
    pieces.flatMap((name, i): ContentError[] =>
      Object.hasOwn(decor, name)
        ? []
        : [
            {
              path: `dressing.kits.${kit}.pieces.${i}`,
              expected: "a decor entry of art.json",
              found: JSON.stringify(name),
            },
          ],
    ),
  );
  const layout = mapJson("layout") as LayoutData;
  const needed = new Set(
    layout.placements.flatMap((p) => {
      const file = path.join(ROOT, REPO_DIR, "buildings", p.building, "masks.json");
      if (!fs.existsSync(file)) return [];
      const { contact } = readJson(file) as { contact?: [number, number][] };
      return contact ? [skirtGround(layout, p.at, contact)] : [];
    }),
  );
  for (const g of [...needed].sort())
    if (!Object.hasOwn(data.kits, g))
      errors.push({
        path: `dressing.kits.${g}`,
        expected: "a kit for the ground a placed building stands on",
        found: null,
      });
  return errors;
}
const mapJson = (name: string): unknown => readJson(`${MAP_DIR}/${name}.json`);

/** checkAnchor on every image entry (day, night, production) under the given keys, sized from the webp headers; a missing or unreadable webp is an error at its key. */
function anchors(data: unknown, keys: string[], root?: string): ContentError[] {
  const size = (key: string) => {
    try {
      return { l: webpSize(key, fs.readFileSync(path.join(ROOT, key))) };
    } catch {
      return null; // no such file, or not a webp: reported as the entry's error below
    }
  };
  // once per entry: the day canvas first, the night one only when day passes
  const entry = (e: Record<string, unknown>, at: string): ContentError[] => {
    for (const side of ["day", "night"] as const) {
      const found = size(e[side] as string);
      if (!found)
        return [
          { path: `${at}.${side}`, expected: "an existing webp", found: JSON.stringify(e[side]) },
        ];
      const bad = checkAnchor(at, e.anchor as [number, number], found.l.w, found.l.h);
      if (bad.length > 0) return bad.slice(0, 1);
    }
    return [];
  };
  const walk = (v: unknown, at: string): ContentError[] => {
    if (typeof v !== "object" || v === null || Array.isArray(v)) return [];
    const e = v as Record<string, unknown>;
    if (isImageEntry(e)) return entry(e, at);
    return Object.entries(e).flatMap(([k, x]) => walk(x, at ? `${at}.${k}` : k));
  };
  const d = data as Record<string, unknown>;
  return root && keys.length === 0
    ? walk(d, root)
    : keys.flatMap((k) => walk(d[k], root ? `${root}.${k}` : k));
}

/** The painting rule, for a building folder of the repo or any folder holding paintings (a scaffold or a tmp copy holds none yet). */
function paintings(dir: string, building: unknown): ContentError[] {
  const images = walkImages(path.relative(ROOT, dir));
  const inRepo = path.dirname(path.resolve(dir)) === path.join(ROOT, REPO_DIR, "buildings");
  const stages = (building as { stages: Record<string, { visual: string }> }).stages;
  return inRepo || Object.keys(images).length > 0 ? checkPaintings(stages, images) : [];
}

/** The building rules, over a building.json and the hand.json beside it (its own errors are reported when that file is validated). */
function checkBuildingFolder(file: string, building: unknown): ContentError[] {
  const handFile = path.join(path.dirname(file), "hand.json");
  if (!fs.existsSync(handFile))
    return [{ path: "hand", expected: "a hand.json beside building.json", found: null }];
  const hand = readJson(handFile);
  if (validateContent("hand", hand).length > 0) return [];
  const dir = path.dirname(file);
  return [
    ...paintings(dir, building),
    ...checkBuilding({ building, hand }).map((e) => ({
      path: e.path,
      expected: e.message,
      found: null,
    })),
    ...checkBuildingEffects(building as Parameters<typeof checkBuildingEffects>[0]),
  ];
}

const jsonIn = (dir: string) =>
  fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json") && KINDS.includes(kindOf(path.join(dir, f))))
    .sort()
    .map((f) => path.join(dir, f));

/** Every content kind file under content/village/, at any depth, except the generated folder. */
const repoFiles = () =>
  fs
    .readdirSync(REPO_DIR, { recursive: true, encoding: "utf8" })
    .filter((f) => !f.split(path.sep).includes("generated") && f.endsWith(".json"))
    .map((f) => path.join(REPO_DIR, f))
    .filter((f) => KINDS.includes(kindOf(f)))
    .sort();

/** The files `validate` reads, or null when the target holds no content kind (bad input). */
function filesFor(target: string | undefined): string[] | null {
  if (target === undefined) return repoFiles();
  if (!fs.statSync(target).isDirectory()) return KINDS.includes(kindOf(target)) ? [target] : null;
  const files = jsonIn(target);
  return files.length > 0 ? files : null;
}

function runSchema(target: string | undefined, asJson: boolean): Result {
  if (target === undefined) return { code: 0, stdout: line({ kinds: KINDS }), stderr: "" };
  const schema = (SCHEMAS as Record<string, z.ZodType>)[target];
  if (schema === undefined) return bad("kind", KINDS.join(" | "), target, asJson);
  return { code: 0, stdout: line(z.toJSONSchema(schema)), stderr: "" };
}

function runValidate(target: string | undefined, asJson: boolean): Result {
  if (target !== undefined && !fs.existsSync(target)) {
    return bad("path", "an existing file or folder", target, asJson);
  }
  const files = filesFor(target);
  if (files === null) {
    return bad("path", `a file or folder of ${KINDS.join(" | ")}`, target ?? null, asJson);
  }
  const errors = [...files.flatMap(validateFile), ...(target === undefined ? stubErrors(".") : [])];
  return {
    code: errors.length > 0 ? 1 : 0,
    stdout: line({ ok: errors.length === 0, errors }),
    stderr: "",
  };
}

function runAssets(production: boolean): Result {
  const input = readAssetInput();
  if (production) {
    const list = productionGaps(input.index);
    // a listing, not a check: non-empty is the normal state until the legacy renderer goes
    return { code: 0, stdout: line({ ok: list.length === 0, production: list }), stderr: "" };
  }
  const errors = checkAssets(input);
  return {
    code: errors.length > 0 ? 1 : 0,
    stdout: line({ ok: errors.length === 0, errors }),
    stderr: "",
  };
}

const VILLAGER_AS = ["trade", "inhabitant", "animal"] as const;

function runNew(
  kind: string | undefined,
  [id, extra]: string[],
  asJson: boolean,
  as: string | null,
): Result {
  if (kind !== "building" && kind !== "actor" && kind !== "animal" && kind !== "villager")
    return bad("kind", "building | actor | animal | villager", kind ?? null, asJson);
  if (extra !== undefined) return bad("argument", "a kind and an id, nothing after", extra, asJson);
  const kindAs = VILLAGER_AS.find((a) => a === as);
  const r =
    kind !== "villager" ? scaffold(".", kind, id) : kindAs && scaffoldVillager(".", id, kindAs);
  if (!r) return bad("as", VILLAGER_AS.join(" | "), as, asJson);
  if ("error" in r) return bad(r.error.path, r.error.expected, r.error.found, asJson);
  return { code: 0, stdout: line({ ok: true, created: r.created }), stderr: "" };
}

const PNG_FLAGS = [
  "--level",
  "--light",
  "--out",
  "--t",
  "--building",
  "--stage",
  "--scale",
  "--crop",
  "--overlay",
  "--day",
  "--wave",
  "--view",
  "--ui",
  "--state",
  "--open-zoom",
  "--zoom",
  "--focus",
  "--ready",
  "--title",
  "--selected",
  "--crest",
  "--stage-map",
  "--band",
];
const PNG_FLAG_LIST = ["--json", ...PNG_FLAGS].join(" | ");
/** The village level of a `--building` render: the CLI's map default, the building alone changes nothing else. */
const SINGLE_LEVEL = 6;

type BuildingLadder = { stage: string; from: { rank: number; base?: number } }[];
type Flag = (name: string) => string | null;

/** JSON.stringify replacer: object keys in sorted order, so the legend file is stable. */
const sortedKeys = (_: string, v: unknown) =>
  v !== null && typeof v === "object" && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
    : v;

/** The ladder of a content building, or the bad `building`. */
function ladderOf(building: string | null, asJson: boolean): Result | BuildingLadder {
  const found =
    building !== null && (content.buildingIds as readonly string[]).includes(building)
      ? content.buildingOf(building)
      : undefined;
  return found?.ladder ?? bad("building", "an id of content buildings", building, asJson);
}

type Target =
  | { building: null; rank: null; base?: undefined }
  | { building: string; rank: number; base: number };

/** --building and --stage go together and replace --level (the rank of that stage) and --crop, else --level: the error, or the target. */
function pngTarget(flag: Flag, asJson: boolean): Result | Target {
  const [level, building, stage] = [flag("--level"), flag("--building"), flag("--stage")];
  if (building === null && stage === null) {
    const max = maxLevel(content);
    return /^\d+$/.test(String(level)) && Number(level) >= 1 && Number(level) <= max
      ? { building: null, rank: null }
      : bad("level", `an integer from 1 to ${max}`, level, asJson);
  }
  const ladder = ladderOf(building, asJson);
  if ("code" in ladder) return ladder;
  const entry = ladder.find((l) => l.stage === stage);
  if (!entry) return bad("stage", ladder.map((l) => l.stage).join(" | "), stage, asJson);
  if (level !== null) return bad("level", "absent with --building", level, asJson);
  const crop = flag("--crop");
  if (crop !== null) return bad("crop", "absent with --building", crop, asJson);
  return { building: String(building), rank: entry.from.rank, base: entry.from.base ?? 0 };
}

/** --band names the wash of a day light: dawn, day or dusk (the night has none). */
function bandError(band: string | null, light: string | null, asJson: boolean): Result | null {
  const ok = band === null || (light === "day" && ["dawn", "day", "dusk"].includes(band));
  return ok ? null : bad("band", "dawn | day | dusk, with --light day", band, asJson);
}

/** The checks of --light, --t, --day, --wave, --scale, --overlay and --out, in that order: the error, or null. */
function pngOptions(flag: Flag, asJson: boolean): Result | null {
  const [light = null, t = null, day = null, wave = null, scale = null, names = null, out = null] =
    ["--light", "--t", "--day", "--wave", "--scale", "--overlay", "--out"].map(flag);
  if (light !== "day" && light !== "night") return bad("light", "day | night", light, asJson);
  if (t !== null && !(Number(t) >= 0 && Number.isFinite(Number(t))))
    return bad("t", "a finite non-negative number", t, asJson);
  for (const [path, value] of [
    ["day", day],
    ["wave", wave],
  ] as const)
    if (value !== null && !/^\d+$/.test(value))
      return bad(path, "a non-negative integer", value, asJson);
  if (scale !== null && !(Number(scale) > 0 && Number.isFinite(Number(scale))))
    return bad("scale", "a number above 0", scale, asJson);
  const badName = names?.split(",").find((n) => !(OVERLAY_NAMES as readonly string[]).includes(n));
  if (badName !== undefined) return bad("overlay", OVERLAY_NAMES.join(" | "), badName, asJson);
  if (out !== null && !fs.existsSync(path.dirname(out)))
    return bad("out", "a writable file path", out, asJson);
  return pngView(flag, asJson);
}

/** The checks of --view, --ui and --open-zoom: `--view app` is the default map box, `--ui scrims` (only with it, and only on a whole map) draws the interface over it. */
function pngView(flag: Flag, asJson: boolean): Result | null {
  const [view, ui, state] = [flag("--view"), flag("--ui"), flag("--state")];
  if (stateOf(state) === null) return bad("state", STATES.join(" | "), state, asJson);
  if (view !== null && view !== "app") return bad("view", "app", view, asJson);
  if (ui !== null && ui !== "scrims" && ui !== "app") return bad("ui", "scrims | app", ui, asJson);
  if (ui !== null && view === null) return bad("ui", "absent without --view app", ui, asJson);
  const alone = flag("--building") ?? flag("--crop");
  if (view !== null && alone !== null)
    return bad("view", "absent with --building or --crop", view, asJson);
  const k = flag("--open-zoom");
  if (k !== null && !(Number(k) > 0 && Number.isFinite(Number(k))))
    return bad("open-zoom", "a number above 0", k, asJson);
  return pngClose(flag, asJson) ?? pngApp(flag, asJson) ?? pngStageMap(flag, asJson);
}

/** G8L-64's --zoom (a close view, with --view app, not with --open-zoom) and --focus (a building, with --zoom). */
function pngClose(flag: Flag, asJson: boolean): Result | null {
  const z = flag("--zoom");
  if (z !== null && !(Number(z) > 0 && Number.isFinite(Number(z))))
    return bad("zoom", "a number above 0", z, asJson);
  if (z !== null && (flag("--view") === null || flag("--open-zoom") !== null))
    return bad("zoom", "with --view app, without --open-zoom", z, asJson);
  const focus = flag("--focus");
  if (focus !== null && (z === null || !(content.buildingIds as readonly string[]).includes(focus)))
    return bad("focus", "an id of content buildings, with --zoom", focus, asJson);
  return null;
}

/** G8L-77's --stage-map: four rising ranks, on a map only. */
function pngStageMap(flag: Flag, asJson: boolean): Result | null {
  const map = flag("--stage-map");
  if (map !== null && stageMapOf(map) === null)
    return bad(
      "stage-map",
      "old, or four rising ranks a-b-c-d under 10 (the app's is 2-4-6-8)",
      map,
      asJson,
    );
  if (map !== null && flag("--building") !== null)
    return bad("stage-map", "absent with --building", map, asJson);
  return null;
}

/** The checks of G8L-52's --ready (a map's claims waiting) and --title compact (with --ui app only). */
function pngApp(flag: Flag, asJson: boolean): Result | null {
  const [view, ui] = [flag("--view"), flag("--ui")];
  const ready = flag("--ready");
  if (ready !== null && !/^\d+$/.test(ready))
    return bad("ready", "a non-negative integer", ready, asJson);
  if (ready !== null && view === null)
    return bad("ready", "absent without --view app", ready, asJson);
  const selected = flag("--selected");
  if (selected !== null && !(content.buildingIds as readonly string[]).includes(selected))
    return bad("selected", "an id of content buildings", selected, asJson);
  if (selected !== null && view === null)
    return bad("selected", "absent without --view app", selected, asJson);
  const crest = flag("--crest");
  if (crest !== null && crestOf(crest) === null)
    return bad("crest", `<${ANIMALS.join("|")}>:<${CREST_STAGES.join("|")}>`, crest, asJson);
  const title = flag("--title");
  if (title !== null && title !== "compact") return bad("title", "compact", title, asJson);
  if (title !== null && ui !== "app") return bad("title", "absent without --ui app", title, asJson);
  return null;
}

const CREST_STAGES = ["young", "adult", "venerable", "legendary"] as const;
/** G8L-71's `--crest <animal>:<stage>`: the hero's crest, or null when the value names none. */
function crestOf(raw: string): Crest | null {
  const [animal = "", stage] = raw.split(":");
  const st = CREST_STAGES.find((s) => s === stage);
  return (ANIMALS as readonly string[]).includes(animal) && st ? { animal, stage: st } : null;
}

/** The floor the app paints under the cover (World.tsx), over `area`: png's canvas (a map's framed cover, or a crop's box), the ground area for agree's whole-island draw. */
const floorOf = (level: number, area: Rect) => ({
  area,
  colour:
    (rawColors as Record<string, string>)[
      content.mapAt(level).ambiances.biomes.default.world.colours.forestGround
    ] ?? "",
});

/** `r` snapped outward to whole pixels at `scale`, so the canvas (ceil) holds no unpainted last row or column. */
function wholePixels(r: Rect, scale: number): Rect {
  const [x0, y0] = [Math.floor(r.x * scale), Math.floor(r.y * scale)];
  const [x1, y1] = [Math.ceil((r.x + r.w) * scale - 1e-6), Math.ceil((r.y + r.h) * scale - 1e-6)];
  return { x: x0 / scale, y: y0 / scale, w: (x1 - x0) / scale, h: (y1 - y0) / scale };
}

/**
 * G8L-54: the claimed bases (rule B) png draws with. A max hero has claimed every base up to n, so the stages that need
 * one (castle wall, armory's legendary and mythic) show; a --stage render claims the base its stage names. Player and
 * film keep none.
 */
function claimedBases(
  n: number,
  state: FixtureState,
  building: string | null,
  base: number | undefined,
  ranks: Record<string, number> | undefined,
): Record<string, number> | undefined {
  if (building !== null) return { [building]: base ?? 0 };
  if (state === "hero" && !ranks) {
    // G8L-77: a hero who taps every claim the screen offers has claimed each upgrade at its prerequisite's rank
    const at = ranksAt(n, "hero");
    return Object.fromEntries(
      Object.keys(at).flatMap((id) => {
        const up = Object.hasOwn(buildingDefinitions, id)
          ? buildingDefinitions[id as BuildingCode].prerequisiteBuilding
          : null;
        return up && at[up] ? [[id, at[up]]] : [];
      }),
    );
  }
  if (state !== "max" || ranks) return undefined;
  return maxBases(n);
}

/** `--band`, checked by bandError before: the app's band for the scene and the plan, absent the light's own. */
const bandFlag = (flag: Flag) => bandOf(flag("--band")) ?? undefined;

/** The scene to draw and its ground: the building alone with no ground, or the level's map; cut to the `--crop` entity (or the building) when there is one. */
function pngScene(
  flag: Flag,
  { building, rank, base }: Target,
  light: "day" | "night",
  asJson: boolean,
  scale: number,
  /** film --ritual: the level and ranks of one side of the change, and the bounds both sides share. */
  over: { n?: number; ranks?: Record<string, number>; bounds?: Rect } = {},
): Result | { scene: Scene; map: boolean; zoom?: number; opening?: number } {
  const n = building === null ? (over.n ?? Number(flag("--level"))) : SINGLE_LEVEL;
  const single: [string, number] | null = building === null ? null : [building, rank];
  // a building render has no plan, so --day changes nothing there
  const day = building === null ? Number(flag("--day") ?? 1) : 1;
  const state = stateOf(flag("--state")) ?? "max";
  const bases = claimedBases(n, state, building, base, over.ranks);
  const scene = sceneOf(
    {
      n,
      light,
      quality: "standard",
      day,
      band: bandFlag(flag),
      state,
      ranks: over.ranks,
      growth: readyGrowth(Number(flag("--ready") ?? 0), { ...ranksAt(n, state), ...over.ranks }),
      bases,
      crest: crestOf(flag("--crest") ?? ""),
      ...(flag("--stage-map") !== null && {
        stageMap: stageMapOf(flag("--stage-map") ?? "") ?? undefined,
      }),
    },
    single,
  );
  const band = uiBand(flag);
  const around = building === null ? flag("--crop") : `building:${building}`;
  if (around === null) {
    // a map is drawn as the app opens it: the framed cover of the tab's map box under its scrims, not the whole island;
    // --open-zoom k places the opening at k times its zoom instead (G8L-38's sweep)
    const box = openingBox(scene);
    const frame = frameOf(flag, scene, box, band);
    const bounds = over.bounds ?? wholePixels(coverOf(frame, PHONE_AREA, scene.bounds), scale);
    // the app sizes the veil to the mount (Ambiance's cover), so the whole canvas is veiled
    const ambiance = scene.layers.ambiance.map((e) =>
      e.configId === "veil" ? { ...e, pose: bounds } : e,
    );
    return {
      scene: { ...scene, bounds, layers: { ...scene.layers, ambiance } },
      map: true,
      zoom: frame.zoom,
      // G8L-81: the opening rule's zoom, whatever --zoom asked: the coins and the title read the camera against it
      opening: frameScene(box, PHONE_AREA, content.mapMeta.zoom, band).zoom,
    };
  }
  const cut = cropTo(scene, around, light, content);
  if (!cut) return bad("crop", "an entity id of the scene", around, asJson);
  return { scene: cut, map: building === null };
}

/** The map's camera: the opening rule's, --open-zoom k times closer by the same rule, or G8L-64's --zoom close view. */
function frameOf(flag: Flag, scene: Scene, box: Opening, band: Band) {
  const z = flag("--zoom");
  if (z !== null) return closeFrame(scene, box, band, Number(z), flag("--focus"));
  const rule = frameScene(box, PHONE_AREA, content.mapMeta.zoom, band);
  const k = Number(flag("--open-zoom") ?? 1);
  return k === 1 ? rule : openingAt(box, PHONE_AREA, band, rule.zoom * k).cam;
}

/**
 * G8L-64: `--zoom z` frames the map at camera zoom z, as a player who pinched in: on the building `--focus` names (its
 * painted box's middle in the middle of the free band), else where the opening rule places that zoom.
 */
function closeFrame(scene: Scene, box: Opening, band: Band, z: number, focus: string | null) {
  const e = focus && scene.layers.objects.find((o) => o.id === entityId("building", focus));
  // the app's clamp, so a still frames only what a player can (camera.ts clampCamera)
  const limits = cameraLimits(scene.bounds, PHONE_AREA, content.mapMeta.zoom.steps, 0, 0);
  // G8L-93: no focus, a pinch centred on the built box: its middle on the visible map's (the title folded)
  if (!e) {
    const mid = (band.top + PHONE_AREA.h - WALK_SCRIM) / 2;
    const at = {
      zoom: z,
      x: box.x + box.w / 2,
      y: box.y + box.h / 2 - (mid - PHONE_AREA.h / 2) / z,
    };
    return clampCamera(at, limits);
  }
  const b = paintedBox(e, content);
  const free = band.top + (PHONE_AREA.h - band.top - band.bottom) / 2;
  const at = { zoom: z, x: b.x + b.w / 2, y: b.y + b.h / 2 - (free - PHONE_AREA.h / 2) / z };
  return clampCamera(at, limits);
}

/** The band the interface covers: the app's, or with `--title compact` the sketch's smaller title block (G8L-52). */
const uiBand = (flag: Flag): Band =>
  flag("--title") === "compact" ? { top: APP_BAND.top, bottom: COMPACT_TITLE + 24 } : APP_BAND;

/**
 * `--ready N`: the growth view the app holds after a session that left N claims waiting, the first N standing buildings
 * in content order (a rankless one, the monument or the keep, is never claimable); idle, so the first four glow (overlay.ts). Null for 0.
 */
function readyGrowth(n: number, ranks: Readonly<Record<string, number>>): SceneInput["growth"] {
  if (n === 0) return null;
  const ready = content.buildingIds
    .filter((id) => (buildingCodes as readonly string[]).includes(id) && (ranks[id] ?? 0) >= 1)
    .slice(0, n);
  return { masked: [], sites: [], phase: "idle", ready: ready as BuildingId[] };
}

/** The map's plan for --day and --wave (none for a building alone) and the clock drawn: its start plus --t. */
function waveOf(flag: Flag, map: boolean, level: number, light: "day" | "night") {
  if (!map) return { input: {}, t: Number(flag("--t") ?? 0) };
  const plan = appWave(
    level,
    light,
    Number(flag("--day") ?? 1),
    Number(flag("--wave") ?? 0),
    bandFlag(flag),
  );
  return { input: { level, plan }, t: plan.startMs + Number(flag("--t") ?? 0) };
}

/** What png draws of `drawn`, at the clock `--t` names: the same for every frame of `film`, whose cells equal png's. */
function pngInput(
  flag: Flag,
  { scene, map, zoom, opening }: { scene: Scene; map: boolean; zoom?: number; opening?: number },
  light: "day" | "night",
  scale: number,
) {
  const sel = flag("--selected") as BuildingId | null;
  const selected = selectionOf(scene.layers.objects, sel);
  const level = Number(flag("--level"));
  // the ground is the scene's baked tile entities, drawn like any entity image
  const wave = waveOf(flag, map, level, light);
  const floor = map ? floorOf(level, scene.bounds) : undefined;
  return {
    light,
    ...(flag("--band") !== null && { band: flag("--band") as DayBand }),
    ground: [],
    stream: [],
    roads: [],
    floor,
    ...wave.input,
    scene,
    scale,
    t: wave.t,
    zoom,
    opening,
    selected,
    // G8L-90: the app passes its folded title's scrim to the coins whatever the zoom (they are gone at the opening)
    ...(flag("--ui") !== null && { scrim: WALK_SCRIM }),
  };
}

/** G8L-78: the panel's portrait (Portrait.tsx): the stage the map draws for this rank (an upgrade's base rank
 * included), its day painting decoded; G8L-70's next-stage silhouette is gone. */
function panelPainting(
  id: BuildingId,
  ranks: Record<string, number>,
  renderDir: string | undefined,
): PanelPainting | null {
  const up = buildingDefinitions[id as BuildingCode]?.prerequisiteBuilding;
  const drawn = drawnStage(
    content.buildingOf(id),
    ranks[id] ?? 0,
    up ? (ranks[up] ?? 0) : 0,
    "day",
  );
  if (!drawn) return null;
  const image = decodeArt(new Set([drawn.img.key]), { renderDir }).get(drawn.img.key) ?? null;
  return { stage: drawn.stage as VisualStage, image };
}

/** What `--ui app` draws over a map: the selected building's panel (G8L-64), or G8L-81's folded title while walking. */
function uiState(flag: Flag, drawn: { zoom?: number; opening?: number }) {
  const level = Number(flag("--level"));
  const sel = flag("--selected") as BuildingId | null;
  const ranks = ranksAt(level, stateOf(flag("--state")) ?? "max");
  const rank = sel ? (ranks[sel] ?? 0) : 0;
  const panel = sel !== null && rank > 0;
  // pinched in from the opening, the app folds its title to one line over a shorter scrim
  const walk =
    flag("--ui") === "app" && !panel && walking(drawn.zoom ?? 1, drawn.opening ?? drawn.zoom ?? 1);
  return { level, sel, ranks, rank, panel, walk };
}

/** `png --level N | --building B --stage S`, `--light day|night --day d --wave n --t ms --scale k --crop id --overlay names --view app --ui scrims --open-zoom k --out file`: the live scene of the CLI's default village, drawn without a browser. A map draws day `--day` (default 1) and the wave `--wave` (default 0) the app plans in a chain; `--t` is ms into that wave, so the clock drawn is its startMs + t. `--wave` and `--day` are ignored with `--building` (no plan); png plans at standard quality as the app does, unlike `wave` (rich). A map is the player's first view, the village tab's map box framed under its scrims (PHONE_AREA, APP_BAND); `--view app` names it and changes nothing else since G8L-09; `--ui scrims` adds the title scrims over it and the drawer strip and tab bar as flat bands below. `--open-zoom k` frames the opening k times closer, placed by the same rule (G8L-38). G8L-52: `--ui app` adds a static mock of the title block, the strip and the tab bar (png/app-ui.ts); `--ready N` leaves N claims waiting, so the hammers and the first four glows are drawn; `--title compact` is the sketch of a 96 dp title block, its band fed to the frame rule. G8L-53: the markers keep MARKER_DP screen dp at the frame's zoom; `--selected <building>` draws that building's ring and brightens it, as while its panel is open. G8L-57: the first three ready buildings carry a light column and are brightened. G8L-61: with `--selected` the whole map is desaturated and dimmed, the halo drawn whole over it and the building again over that, brightened with a warm rim; a column rises from its building's foot through its pin. G8L-71: `--crest <animal>:<stage>` gives the hero that crest (the heroes hall's emblem, and with `--ui app` the title's shield and crest line); absent, none yet. G8L-77: `--state hero` draws the golden hero's ranks at the level's floor (heroRanks.ts) with its claimed bases; `--stage-map a-b-c-d` draws each ten-rank building at the app rank showing the stage that what-if map gives it, `--stage-map old` the map before G8L-77 (stills only). */
function runPng(argv: readonly string[], renderDir: string | undefined): Result {
  const asJson = argv.includes("--json");
  const parsed = flagsOf(argv, PNG_FLAGS);
  const badFlag = flagError(parsed, asJson, PNG_FLAG_LIST, "png");
  if (badFlag) return badFlag;
  const { values } = parsed;
  const flag: Flag = (name) => values.get(name) ?? null;
  const out = flag("--out");
  if (out === null) return bad("out", "a file path", null, asJson);
  const target = pngTarget(flag, asJson);
  if ("code" in target) return target;
  const failed = pngOptions(flag, asJson) ?? bandError(flag("--band"), flag("--light"), asJson);
  if (failed) return failed;
  const light = flag("--light") === "day" ? "day" : "night"; // pngOptions accepted it
  const scale = Number(flag("--scale") ?? 1);
  const drawn = pngScene(flag, target, light, asJson, scale);
  if ("code" in drawn) return drawn;
  if (!renderInstalled(renderDir)) {
    const skipped = "tools/render is not installed, run npm run render:setup";
    return { code: 3, stdout: line({ ok: false, skipped }), stderr: "" };
  }
  const { scene } = drawn;
  const names = flag("--overlay")?.split(",") as OverlayName[] | undefined;
  const legends: unknown[] = [];
  const after =
    names &&
    ((r: Raster) => legends.push(overlay(r, scene, names, { scale, within: scene.bounds })));
  const base = pngInput(flag, drawn, light, scale);
  const ui = flag("--ui");
  const px = scale / (drawn.zoom ?? 1);
  const band = uiBand(flag);
  const framed = () => {
    const map = pngFrames(base, [base.t], { renderDir, after })[0] as Raster;
    const { level, sel, ranks, rank, panel, walk } = uiState(flag, drawn);
    const out = scrims(map, px, walk ? { ...band, bottom: WALK_SCRIM } : band);
    if (ui === "app") {
      appUi(
        out,
        px,
        map.h,
        level,
        flag("--title") === "compact",
        crestOf(flag("--crest") ?? ""),
        !panel,
        walk,
      );
      if (panel && sel)
        buildingPanel(
          out,
          px,
          map.h / px + HAUTEUR_BANDEAU,
          { code: sel, rank, level },
          panelPainting(sel, ranks, renderDir),
        );
    }
    return out;
  };
  const bytes = ui === null ? png(base, { renderDir, after }) : encodeRaster(framed(), renderDir);
  try {
    // the legend first, and on any failure neither file stays: a picture and its legend always come together
    if (names) fs.writeFileSync(`${out}.json`, `${JSON.stringify(legends[0], sortedKeys, 2)}\n`);
    else fs.rmSync(`${out}.json`, { force: true });
    fs.writeFileSync(out, bytes);
  } catch {
    fs.rmSync(`${out}.json`, { force: true });
    return bad("out", "a writable file path", out, asJson); // a folder, or no write access
  }
  const dims = { w: bytes.readUInt32BE(16), h: bytes.readUInt32BE(20) };
  return { code: 0, stdout: line({ ok: true, out, ...dims }), stderr: "" };
}

/** The scene a preview or feast image draws; `overlays: false` drops the rank plaques and badges, UI markers a painting must not carry. */
export function previewScene(
  level: number,
  light: "day" | "night",
  scale: number,
  overlays = true,
) {
  const flag: Flag = (name) => (name === "--level" ? String(level) : null);
  const drawn = pngScene(flag, { building: null, rank: null }, light, false, scale);
  if ("code" in drawn) throw new Error(`preview: no scene for level ${level}`);
  if (overlays) return { flag, drawn };
  // overlay entities live in the overlay layer (plaques, ready badges)
  const layers = { ...drawn.scene.layers, overlay: [] };
  return { flag, drawn: { ...drawn, scene: { ...drawn.scene, layers } } };
}

/** The map of village level `level` as the app opens it (png's frame, `--scale` k), for the loading preview: one drawn Raster. */
export function previewRaster(
  level: number,
  light: "day" | "night",
  scale: number,
  overlays = true,
): Raster {
  const { flag, drawn } = previewScene(level, light, scale, overlays);
  const input = pngInput(flag, drawn, light, scale);
  return pngFrames(input, [input.t])[0] as Raster;
}

const FILM_FLAGS = [
  "--level",
  "--light",
  "--day",
  "--wave",
  "--from",
  "--to",
  "--step",
  "--scale",
  "--crop",
  "--ritual",
  "--caption",
  "--out",
];

/** A film error names its flag at the top of the JSON, `path`, besides `errors`. */
function withPath(r: Result): Result {
  if (r.code !== 2 || r.stdout === "") return r;
  const j = JSON.parse(r.stdout) as { errors: { path: string }[] };
  return { ...r, stdout: line({ ...j, path: j.errors[0]?.path }) };
}

/** `film --level N --from a --to b --step s`, `--light --day --wave --scale --crop id --out file`: one contact sheet of png's view at --wave's start plus a, a + s, ... up to b ms, each cell labelled with its ms. Same flags and cells as `png --t` (default --scale 0.5, not 1); at most FILM_MAX_FRAMES. */
function runFilm(argv: readonly string[], renderDir: string | undefined): Result {
  const asJson = argv.includes("--json");
  const parsed = flagsOf(argv, FILM_FLAGS);
  const badFlag = flagError(parsed, asJson, ["--json", ...FILM_FLAGS].join(" | "), "film");
  if (badFlag) return badFlag;
  const flag: Flag = (name) => parsed.values.get(name) ?? (name === "--light" ? "day" : null);
  return withPath(filmSheet(flag, asJson, renderDir));
}

/** film's default --scale: 20 frames of level 12 draw in under 5 s (scale 1 takes about 9 s, mostly blending). */
const FILM_SCALE = 0.5;

function filmSheet(flag: Flag, asJson: boolean, renderDir: string | undefined): Result {
  const out = flag("--out");
  if (out === null) return bad("out", "a file path", null, asJson);
  const [from, to, step] = [flag("--from"), flag("--to"), flag("--step")];
  const whole = (v: string | null) => /^\d+$/.test(String(v));
  if (!whole(from)) return bad("from", "a non-negative integer", from, asJson);
  if (!whole(to) || Number(to) < Number(from))
    return bad("to", "an integer from --from up", to, asJson);
  if (!whole(step) || Number(step) < 1) return bad("step", "an integer from 1", step, asJson);
  const times = filmTimes(Number(from), Number(to), Number(step));
  if (times.length > FILM_MAX_FRAMES)
    return bad("step", `a step giving at most ${FILM_MAX_FRAMES} frames`, step, asJson);
  const target = pngTarget(flag, asJson);
  if ("code" in target) return target;
  const failed = pngOptions(flag, asJson);
  if (failed) return failed;
  const light = flag("--light") === "day" ? "day" : "night";
  const scale = Number(flag("--scale") ?? FILM_SCALE);
  const drawn = pngScene(flag, target, light, asJson, scale);
  if ("code" in drawn) return drawn;
  if (!renderInstalled(renderDir)) {
    const skipped = "tools/render is not installed, run npm run render:setup";
    return { code: 3, stdout: line({ ok: false, skipped }), stderr: "" };
  }
  const input = pngInput(flag, drawn, light, scale);
  const frames = filmFrames(flag, { drawn, input, light, scale, times, asJson, renderDir });
  if (!Array.isArray(frames)) return frames;
  const sheet = contactSheet(frames, times.map(String));
  try {
    fs.writeFileSync(out, encodeRaster(sheet, renderDir));
  } catch {
    return bad("out", "a writable file path", out, asJson); // a folder, or no write access
  }
  return {
    code: 0,
    stdout: line({ ok: true, out, w: sheet.w, h: sheet.h, frames: times.length }),
    stderr: "",
  };
}

type FilmArgs = {
  drawn: { scene: Scene; map: boolean };
  input: ReturnType<typeof pngInput>;
  light: "day" | "night";
  scale: number;
  times: readonly number[];
  asJson: boolean;
  renderDir: string | undefined;
};

/** film's frames: png's at each instant, or the ritual's with --ritual. */
function filmFrames(flag: Flag, a: FilmArgs): Result | Raster[] {
  const ritual = flag("--ritual");
  return ritual === null
    ? pngFrames(
        a.input,
        a.times.map((t) => a.input.t + t),
        a,
      )
    : ritualFilm(flag, ritual, a);
}

/** film --ritual: the old and the new village drawn by png at the same instants, the ritual laid over them. */
function ritualFilm(flag: Flag, raw: string, a: FilmArgs): Result | Raster[] {
  const spec = parseRitual(raw);
  const level = Number(flag("--level"));
  if (!spec || !a.drawn.map || (spec.kind === "level" && level < 2))
    return bad("ritual", "<building>:<from>-<to> or level (from level 2), on a map", raw, a.asJson);
  const bounds = a.drawn.scene.bounds;
  const side = (over: { ranks: Record<string, number> }) => {
    const s = pngScene(flag, { building: null, rank: null }, a.light, a.asJson, a.scale, {
      ...over,
      bounds,
    });
    if ("code" in s) return s;
    const input = pngInput(flag, s, a.light, a.scale);
    return {
      scene: s.scene,
      frames: pngFrames(
        input,
        a.times.map((t) => input.t + t),
        a,
      ),
    };
  };
  const opening = frameScene(openingBox(a.drawn.scene), PHONE_AREA, content.mapMeta.zoom, APP_BAND);
  if (spec.kind === "rank") return rankFilm(flag, spec, side, opening, raw, a);
  // a level: the new level drawn without its new pieces, and with them; each piece fades in at its beat
  const old = pngScene(flag, { building: null, rank: null }, a.light, a.asJson, a.scale, {
    n: level - 1,
    bounds,
  });
  if ("code" in old) return old;
  const { starts, shots, main } = levelPlan(old.scene, a.drawn.scene, opening, PHONE_AREA);
  const head = main ? a.drawn.scene.layers.objects.find((e) => e.id === main.id) : undefined;
  const headStart = head ? starts.get(head.id) : undefined;
  // the main piece's peak: its windows at the rank the level draws it
  const rank = head?.configId
    ? (ranksAt(level, stateOf(flag("--state")) ?? "max")[head.configId] ?? 1)
    : 1;
  const played = new Map<string, RitualStartOf>(starts);
  if (head && headStart)
    played.set(head.id, { ...headStart, windows: windowsOf(head, content, rank) });
  const without = { ...a.drawn, scene: withoutIds(a.drawn.scene, starts) };
  const frames = (d: { scene: Scene; map: boolean }) => {
    const input = pngInput(flag, d, a.light, a.scale);
    return pngFrames(
      input,
      a.times.map((t) => input.t + t),
      a,
    );
  };
  const fade = (t: number) =>
    main
      ? Math.min(1, Math.max(0, (t - main.at) / 300), Math.max(0, (main.at + main.ms - t) / 300))
      : 0;
  return ritualFrames({
    ...a,
    ts: a.times,
    scene: a.drawn.scene,
    starts: played,
    shots,
    opening,
    before: frames(without),
    after: frames(a.drawn),
    caption: captionArt(flag, fade),
  });
}

/** --caption: the line the app draws at the peak, pre-drawn (tracks/g8l-24b/caption.py), at screen dp scale. */
function captionArt(flag: Flag, at: (t: number) => number) {
  const file = flag("--caption");
  if (file === null) return undefined;
  const art = decodeArt(new Set([file])).get(file);
  // the caption is drawn at 2 px per dp; the frame is the phone's map box, PHONE_AREA.w dp across
  return art ? { art, at, area: PHONE_AREA.w } : undefined;
}

type RitualStartOf =
  Parameters<typeof ritualFrames>[0]["starts"] extends ReadonlyMap<string, infer S> ? S : never;

type Side = (over: {
  ranks: Record<string, number>;
}) => Result | { scene: Scene; frames: Raster[] };

/** film --ritual on one building: its old and new rank, and the ground bare of it for the glint's mask. */
function rankFilm(
  flag: Flag,
  spec: { id: string; from: number; to: number },
  side: Side,
  opening: Camera,
  raw: string,
  a: FilmArgs,
): Result | Raster[] {
  // an id that is no building has no definition for the training marks to read
  if (!(buildingCodes as readonly string[]).includes(spec.id))
    return bad("ritual", "a building standing at --level", raw, a.asJson);
  const before = side({ ranks: { [spec.id]: spec.from } });
  const after = side({ ranks: { [spec.id]: spec.to } });
  if ("code" in before) return before;
  if ("code" in after) return after;
  const id = `building:${spec.id}`;
  const [old, now] = [before, after].map((x) => x.scene.layers.objects.find((e) => e.id === id));
  if (!old || !now) return bad("ritual", "a building standing at --level", raw, a.asJson);
  const tops = [old, now].map((e) =>
    maskTop(e.pose, maskOf(spec.id)[e.slot.find((p) => p.part === "body")?.visual ?? ""]),
  );
  const top = Math.min(...tops.map((y) => y ?? Number.POSITIVE_INFINITY));
  const at = Number.isFinite(top) ? top : undefined;
  const starts = new Map([
    [id, { delay: 0, kind: "rank" as const, top: at, windows: windowsOf(now, content, spec.to) }],
  ]);
  return ritualFrames({
    ...a,
    ts: a.times,
    scene: after.scene,
    starts,
    shots: rankShots(ritualBoxes(now, at).focus, PHONE_AREA, opening),
    caption: captionArt(flag, captionAt),
    opening,
    before: before.frames,
    after: after.frames,
  });
}

/** `scene` with the entities of `ids` taken out of its objects. */
const withoutIds = (scene: Scene, ids: ReadonlyMap<string, unknown>): Scene => ({
  ...scene,
  layers: { ...scene.layers, objects: scene.layers.objects.filter((e) => !ids.has(e.id)) },
});

const RENDER_FLAGS = ["--level", "--light", "--out", "--t", "--at", "--building", "--stage"];
const RENDER_BOOLS = ["--map", "--day-only", "--keep"];
const SHEET_FLAGS = ["--out"];
const SHEET_BOOLS = ["--keep"];
const LIGHTS: Record<"day" | "night", string> = { day: "jour", night: "nuit" };

/** The checks of `render`'s --light, --t, --at and --day-only: the error, or null. */
function renderOptions(flag: Flag, dayOnly: boolean, asJson: boolean): Result | null {
  const [light, t, at] = [flag("--light"), flag("--t"), flag("--at")];
  if (light !== null && light !== "day" && light !== "night")
    return bad("light", "day | night", light, asJson);
  if (t !== null && !(Number(t) >= 0 && Number.isFinite(Number(t))))
    return bad("t", "a finite non-negative number", t, asJson);
  if (at !== null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(at))
    return bad("at", "HH:MM, 24 hours", at, asJson);
  // the dev route lets ambiance win over jourseul, so --day-only beside --light would be silently ignored
  if (dayOnly && light !== null)
    return bad("day-only", "absent with --light", "--day-only", asJson);
  return null;
}

/** The checks of `render`'s --map or --building, --light, --t and --at, in that order: the error, or the atelier's argv up to --at. */
function renderArgs(
  flag: Flag,
  map: boolean,
  dayOnly: boolean,
  asJson: boolean,
): Result | string[] {
  const [building, stage] = [flag("--building"), flag("--stage")];
  if (map === (building !== null || stage !== null))
    return bad("map", "--map or --building with --stage", building, asJson);
  const target = pngTarget(flag, asJson);
  if ("code" in target) return target;
  const failed = renderOptions(flag, dayOnly, asJson);
  if (failed) return failed;
  const [light, t, at] = [flag("--light"), flag("--t"), flag("--at")];
  return [
    ...(target.building === null
      ? ["--tier", String(flag("--level"))]
      : ["--bld", target.building, "--rang", String(target.rank)]),
    ...(light === null ? [] : ["--light", LIGHTS[light === "day" ? "day" : "night"]]),
    ...(t === null ? [] : ["--t", t]),
    ...(at === null ? [] : ["--at", at]),
  ];
}

/** The result of a finished atelier: its own exit status when it failed, else a check that it wrote the capture. */
function atelierResult(status: number | null, out: string, file: string): Result {
  const code = exitOf(status);
  const fail = (path: string, expected: string, found: string): Result => ({
    code: 1,
    stdout: line({ ok: false, errors: [{ path, expected, found }] }),
    stderr: "",
  });
  if (code === 3)
    return {
      code,
      stdout: line({ ok: false, skipped: "no browser: the atelier found none" }),
      stderr: "",
    };
  if (code === 1) return fail("atelier", "exit 0", String(status));
  if (!fs.existsSync(file) || fs.statSync(file).size === 0)
    return fail("out", "a capture written by the atelier", out);
  return { code, stdout: line({ ok: true, out }), stderr: "" };
}

/** `render --map --level N | --building B --stage S` and `sheet <building>`: the atelier's images, drawn in a headless browser; exit 3 when there is none. */
function runAtelier(argv: readonly string[], atelier: (args: readonly string[]) => number | null) {
  const asJson = argv.includes("--json");
  const command = argv.find((a) => !a.startsWith("-")) ?? "";
  const render = command === "render";
  const [names, bools] = render ? [RENDER_FLAGS, RENDER_BOOLS] : [SHEET_FLAGS, SHEET_BOOLS];
  const parsed = flagsOf(
    argv.filter((a) => !bools.includes(a)),
    names,
    render ? 1 : 2,
  );
  const list = ["--json", ...[...names, ...bools].sort()].join(" | ");
  const badFlag = flagError(parsed, asJson, list, command);
  if (badFlag) return badFlag;
  const flag: Flag = (name) => parsed.values.get(name) ?? null;
  const out = flag("--out");
  if (out === null) return bad("out", "a file path", null, asJson);
  const has = (name: string) => (argv.includes(name) ? [name] : []);
  let args: string[];
  if (render) {
    const mapped = renderArgs(flag, argv.includes("--map"), argv.includes("--day-only"), asJson);
    if ("code" in mapped) return mapped;
    args = ["render", ...mapped, ...has("--day-only"), ...has("--keep")];
  } else {
    const id = parsed.positional[1] ?? null;
    const ladder = ladderOf(id, asJson);
    if ("code" in ladder) return ladder;
    const ranks = ladder.map((l) => l.from.rank).join(",");
    args = ["sheet", String(id), "--light", "jour,nuit", "--rangs", ranks, ...has("--keep")];
  }
  const skipped = browserMissing(playwrightDir());
  if (skipped !== null)
    return { code: 3, stdout: line({ ok: false, skipped: `no browser: ${skipped}` }), stderr: "" };
  const file = path.resolve(out);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.rmSync(file, { force: true }); // a capture from an earlier run must never pass for this one
  const status = atelier([...args, "--file", file]);
  return atelierResult(status, out, file);
}

const DIFF_FLAGS = ["--json", "--keep", "--update"];
const PNG_SHAPE = "an 8-bit RGB or RGBA PNG, not interlaced";
const NAME_SHAPE = "level-<n>-<day|night>[-HHMM].png";

type DiffImage = { file: string; changedShare: number; diffImage: string };

/** One baseline rendered and compared: its share and diff image, or the code and body fields that stop the run. */
function diffOne(
  file: string,
  baselinesDir: string,
  cache: string,
  argv: readonly string[],
  atelier: (args: readonly string[]) => number | null,
): DiffImage | { code: number; rest: object } {
  const capture = path.join(cache, file);
  const keep = argv.includes("--keep") ? ["--keep"] : [];
  const rendered = runAtelier(
    ["render", ...(baselineArgs(file) ?? []), "--out", capture, ...keep, "--json"],
    atelier,
  );
  if (rendered.code !== 0) {
    const { ok: _ok, ...rest } = JSON.parse(rendered.stdout);
    return { code: rendered.code, rest };
  }
  try {
    const { changedShare, diff } = compare(
      decodePng(fs.readFileSync(path.join(baselinesDir, file))),
      decodePng(fs.readFileSync(capture)),
    );
    const diffImage = path.join(cache, file.replace(/\.png$/, ".diff.png"));
    fs.writeFileSync(diffImage, encodePng(diff));
    return { file, changedShare, diffImage };
  } catch (e) {
    const found = e instanceof Error ? e.message : String(e);
    return { code: 1, rest: { errors: [{ path: file, expected: PNG_SHAPE, found }] } };
  }
}

/** `diff [--update] [--keep]`: every baseline PNG rendered again through `render` and compared; exit 3 when there is no browser. */
function runDiff(
  argv: readonly string[],
  atelier: (args: readonly string[]) => number | null,
  baselinesDir = path.join(ROOT, "docs/architecture/engine/baselines/engine"),
): Result {
  const unknown = argv.find((a) => a.startsWith("-") && !DIFF_FLAGS.includes(a));
  if (unknown !== undefined)
    return bad("flag", DIFF_FLAGS.slice().sort().join(" | "), unknown, true);
  const stop = (code: number, images: unknown[], rest: object): Result => ({
    code,
    stdout: line({ ok: false, images, ...rest }),
    stderr: "",
  });
  const skipped = browserMissing(playwrightDir());
  if (skipped !== null) return stop(3, [], { skipped: `no browser: ${skipped}` });
  const files = fs.existsSync(baselinesDir)
    ? fs
        .readdirSync(baselinesDir)
        .filter((f) => f.endsWith(".png"))
        .sort()
    : [];
  // the folder is gitignored (the stored set went stale, removed 2026-12-04): baselines are made on demand, locally
  if (files.length === 0)
    return stop(1, [], {
      errors: [{ path: path.relative(ROOT, baselinesDir), expected: NAME_SHAPE, found: "none" }],
      hint: `no baseline to compare: make one with \`npm run engine -- render --map --level 6 --light night --out ${path.relative(ROOT, baselinesDir)}/level-6-night.png\` before the change, then rerun diff`,
    });
  const badName = files.find((f) => baselineArgs(f) === null);
  if (badName !== undefined)
    return stop(1, [], { errors: [{ path: badName, expected: NAME_SHAPE, found: badName }] });
  const cache = path.join(process.env.ENGINE_CACHE ?? path.join(ROOT, ".cache"), "engine-diff");
  const images: DiffImage[] = [];
  for (const file of files) {
    const one = diffOne(file, baselinesDir, cache, argv, atelier);
    if ("code" in one) return stop(one.code, images, one.rest);
    images.push(one);
  }
  // only once every render succeeded, so a failed run never leaves a half-updated set
  if (argv.includes("--update"))
    for (const file of files)
      fs.copyFileSync(path.join(cache, file), path.join(baselinesDir, file));
  const ok = argv.includes("--update") || images.every((i) => i.changedShare <= DIFF_LIMIT);
  return { code: ok ? 0 : 1, stdout: line({ ok, images }), stderr: "" };
}

/** ponytail: jest cannot draw for real (no tools/render in CI); the `agree` run itself is the check. */
/* istanbul ignore next */
function drawLevel(level: number): string | null {
  if (!renderInstalled()) return null;
  const scene = sceneOf({ n: level, light: "day", quality: "standard", day: 1 });
  const dir = path.join(process.env.ENGINE_CACHE ?? path.join(ROOT, ".cache"), "agree");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `level-${level}.png`);
  fs.writeFileSync(
    file,
    png({
      light: "day",
      ground: [],
      stream: [],
      roads: [],
      level,
      floor: floorOf(level, groundAt(level).area),
      scene,
    }),
  );
  return file;
}
const realAgreeDeps: AgreeDeps = { appBoxes: atelierBoxes, draw: drawLevel };

type Deps = {
  renderDir?: string;
  baselines?: string;
  atelier?: (args: readonly string[]) => number | null;
  agree?: AgreeDeps;
  look?: string;
  profile?: ProfileDeps;
};

const ARGV_ONLY = new Map<string, (argv: readonly string[]) => Result>([
  ["budget", runBudget],
  ["life", runLife],
  ["roads", runRoads],
  ["move", runMove],
  ["place", runPlace],
  ["wave", runWave],
]);

/** The commands with flags of their own (png, budget, render, sheet), or null for any other. */
function ownCommand(argv: readonly string[], deps: Deps): Result | null {
  const first = argv.find((a) => !a.startsWith("-"));
  if (first === "png") return runPng(argv, deps.renderDir);
  if (first === "film") return runFilm(argv, deps.renderDir);
  if (first === "agree")
    return runAgree(
      argv.filter((a) => a !== "agree"),
      deps.agree ?? realAgreeDeps,
    );
  if (first === "check")
    return runCheck(argv, {
      ...deps,
      kit: { scene: pngScene, input: pngInput, validate: validateFile },
    });
  if (first === "profile") return runProfile(argv, deps.profile);
  const own = ARGV_ONLY.get(first ?? "");
  if (own) return own(argv);
  if (first === "diff") return runDiff(argv, deps.atelier ?? spawnAtelier, deps.baselines);
  if (first === "render" || first === "sheet")
    return runAtelier(argv, deps.atelier ?? spawnAtelier);
  return null;
}

/** `--as <kind>` belongs to `new villager`, whose value is not a positional: takes it out of `extra`. */
function villagerAs(
  argv: readonly string[],
  command?: string,
  target?: string,
  extra: string[] = [],
) {
  const asAt = command === "new" && target === "villager" ? argv.indexOf("--as") : -1;
  const next = asAt < 0 ? null : (argv[asAt + 1] ?? null);
  const asValue = next?.startsWith("-") ? null : next;
  const at = asValue === null ? -1 : extra.indexOf(asValue);
  if (at >= 0) extra.splice(at, 1);
  return { asAt, asValue };
}

export function run(argv: readonly string[], deps: Deps = {}): Result {
  const early = ownCommand(argv, deps);
  if (early) return early;
  const other = sceneCommand(argv, COMMANDS, PNG_FLAGS);
  if (other) return other;
  const asJson = argv.includes("--json");
  const [command, target, ...extra] = argv.filter((a) => !a.startsWith("-"));
  const { asAt, asValue } = villagerAs(argv, command, target, extra);
  const unknownFlag = argv.find(
    (a) =>
      a.startsWith("-") &&
      a !== "--json" &&
      !(a === "--as" && asAt >= 0) &&
      !(a === "--production" && command === "assets"),
  );

  if (unknownFlag !== undefined) {
    return bad(
      "flag",
      command === "assets" ? "--json | --production" : "--json",
      unknownFlag,
      true,
    ); // a mistyped --json may have meant it: stay machine-readable
  }
  if (command === "new") return runNew(target, extra, asJson, asValue);
  if (extra.length > 0) {
    return bad("argument", "at most one argument after the command", extra[0] ?? null, asJson);
  }
  if (command === "schema") return runSchema(target, asJson);
  if (command === "validate") return runValidate(target, asJson);
  if (command === "assets" && target !== undefined)
    return bad("argument", "no argument after assets", target, asJson); // it checks the whole repo, never one path
  if (command === "assets") return runAssets(argv.includes("--production"));
  return bad("command", COMMANDS, command ?? null, asJson);
}
