import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { type BuildingCode, buildingCodes } from "../../db/schema";
import { ART_CELL_PX, CELL_DP } from "../../src/engine/core/projection";
import { FLAME_LIFT } from "../../src/engine/effects/motion";
import { opaque } from "../../src/engine/scene/shadows";
import { ROOT } from "./format";
import {
  type Art,
  artOf,
  checkPlacement,
  type Decor,
  type Mask,
  SHADOW_EXCEPTIONS,
} from "./placement-check";
import { type LayoutData, plotsOf } from "./places-check";
import { type Entry, providerOf } from "./provenance";
import { buildingDefaults, building as buildingSchema } from "./schema/building";
import { reachedStages, stageFor } from "./stages";

// The building validation rules of SPEC.md's table that apply now (C3, What C3 builds, item 1).

export type BuildingRule =
  | "id"
  | "stage"
  | "canvas"
  | "mask"
  | "caption"
  | "provenance"
  | "hand"
  | "plot"
  | "shadow"
  | "sails";
export type BuildingError = { rule: BuildingRule; path: string; message: string };

/**
 * `building` and `hand` are the parsed files. Every other input defaults to the repo's own data (the
 * art of `content/village/buildings/<id>/masks.json`, `locales/*.json`, `content/village/buildings/<id>/provenance.json`,
 * `content/village/licences.json`, the `buildingCodes` list) and exists so a test can pass a mutated copy.
 * Never throws on an unknown id: the art rules are then skipped and only rule "id" reports.
 * `path` is dotted from the file: `building.stages.mythic`, `hand.points.light0`, `locales.de.village.iso.legende.forge.solid`.
 */
export type BuildingInput = {
  building: unknown;
  /** Absent when the folder has no hand.json. */
  hand?: unknown;
  /** The folder's masks.json (canvas, masks, the export's points); read from the repo when absent. */
  art?: Art;
  locales?: Record<string, unknown>;
  ledger?: Record<string, unknown>;
  licences?: { providers: Record<string, { match: string }> };
  codes?: readonly string[];
  layout?: LayoutData;
  decor?: Decor;
};

/**
 * C3, Defaults: five points of other buildings fall outside their first stage's mask today (103 of 108
 * inside). A named list that can only shrink: when a point is moved on its painting, delete its line;
 * the test refuses a line that no longer fails. The forge has none.
 */
export const MASK_EXCEPTIONS: {
  code: string;
  kind: string;
  at: readonly [number, number];
  fromRank: number;
  fromBase?: number;
}[] = [
  { code: "archery_range", kind: "magic", at: [350, 345], fromRank: 10 },
  { code: "heroes_hall", kind: "magic", at: [476, 207], fromRank: 5 },
  { code: "observatory", kind: "magic", at: [470, 150], fromRank: 3, fromBase: 10 },
  { code: "campfire", kind: "smoke", at: [460, 830], fromRank: 1 },
];

export { SHADOW_EXCEPTIONS };

const LOCALES = ["de", "en", "es", "fr", "ru", "zh"];
// C3 O2: only these stages have captions today; the missing legendary and mythic ones are a ratchet in a test.
const CAPTIONED = ["rough", "solid", "grand"];

type Point = [number, number];
type Gate = { rank: number; base?: number };
type Building = {
  id: string;
  footprint: [number, number];
  gag: { slot: string | null; beats: { visual: string }[] };
  scale: number;
  sails?: unknown[];
  images?: Record<string, { day: { w: number; h: number } }>;
  stages: Record<string, { anchor: Point; visual: string }>;
  lights: { at: string; kind?: string; from: Gate }[];
  anchors: { at: string; kind?: string; from: Gate }[];
  effects: { at: string; kind?: string; from?: Gate; until?: Gate; use: string }[];
  teasers: { visual: string }[];
  addOns: { visual: string }[];
  crowns?: {
    visual: string;
    effects: { at: string; use: string }[];
    lights: { at: string; kind: string }[];
  }[];
};
type Hand = { points: Record<string, Point> };
type Preset = { kind: string; particle?: string; size?: number; art?: string };
const readJson = <T>(rel: string): T => JSON.parse(readFileSync(join(ROOT, rel), "utf8"));
const lookup = (tree: unknown, dotted: string): unknown =>
  dotted
    .split(".")
    .reduce<unknown>(
      (n, k) =>
        typeof n === "object" && n !== null ? (n as Record<string, unknown>)[k] : undefined,
      tree,
    );

export { artOf, opaque };

type Ctx = {
  input: BuildingInput;
  building: Building;
  /** The export's points, then hand.json's: what a `hand:` reference resolves to. */
  hand: Hand;
  /** Where a point's error points: `hand.points.<name>` when hand.json states it, else `masks.points.<name>`. */
  where: (name: string) => string;
  code: BuildingCode;
  canvas: Point;
  masks: Record<string, Mask>;
  art: Art;
  add: (rule: BuildingRule, path: string, message: string) => void;
};

function stageRule({ building, code, add }: Ctx) {
  for (const s of reachedStages(code))
    if (building.stages[s] === undefined)
      add("stage", `building.stages.${s}`, "the ladder reaches this stage");
}

function canvasRule({ building, hand, where, canvas: [w, h], add }: Ctx) {
  const inside = ([x, y]: Point) => x >= 0 && y >= 0 && x < w && y < h;
  for (const [s, st] of Object.entries(building.stages))
    if (!inside(st.anchor))
      add("canvas", `building.stages.${s}.anchor`, `outside the ${w}x${h} canvas`);
  // offsets are relative to the anchor, not canvas points
  for (const [name, p] of Object.entries(hand.points))
    if (!inside(p)) add("canvas", where(name), `outside the ${w}x${h} canvas`);
}

/** masks.json holds only the names the export writes, and a contact polygon of three pairs or more inside the footprint (grid units from the back corner, integrate.py `contact`). */
export const EXPORT_POINT = /^(door|chimney|hearth|window\w*|clanMark)$/;
function exportRule({ art, building, add }: Ctx) {
  const [w, h] = building.footprint;
  for (const name of Object.keys(art.points ?? {}))
    if (!EXPORT_POINT.test(name))
      add(
        "hand",
        `masks.points.${name}`,
        "the export writes only door, chimney, hearth, window*, clanMark",
      );
  const c = art.contact;
  if (c === undefined) return; // a test's art may leave the contact out
  const pair = (p: unknown) =>
    Array.isArray(p) && p.length === 2 && p[0] >= 0 && p[1] >= 0 && p[0] <= w && p[1] <= h;
  if (c.length < 3 || !c.every(pair))
    add("canvas", "masks.contact", `three [x, y] pairs or more inside the ${w}x${h} footprint`);
}

/** Lights, anchors and effects lie inside the silhouette of the stage they first show on (an effect without `from` shows from rough). */
function maskRule({ building, hand, where, code, masks, add }: Ctx) {
  const refs = [...building.lights, ...building.anchors, ...building.effects];
  if (building.gag.slot !== null) refs.push({ at: building.gag.slot, from: { rank: 0 } });
  for (const g of refs) {
    const name = g.at.slice(5);
    const p = hand.points[name];
    if (p === undefined) {
      add(
        "hand",
        `hand.points.${name}`,
        `${g.at} names a point neither masks.json nor hand.json has`,
      );
      continue;
    }
    if (g.at === building.gag.slot) continue; // a slot is a place, not a lit thing
    const stage = stageFor(code, g.from?.rank ?? 0, g.from?.base ?? 0);
    const mask = masks[stage];
    if (mask === undefined) {
      add("mask", `art.masks.${stage}`, `no silhouette mask for stage ${stage}`);
      continue;
    }
    const excused = MASK_EXCEPTIONS.some(
      (e) =>
        e.code === building.id &&
        e.kind === g.kind &&
        e.at[0] === p[0] &&
        e.at[1] === p[1] &&
        stageFor(code, e.fromRank, e.fromBase ?? 0) === stage,
    );
    const byDesign = "use" in g && besideByDesign(presets()[g.use], p, mask, building, stage);
    if (!excused && !byDesign && !opaque(mask, p[0], p[1]))
      add("mask", where(name), "outside the silhouette of the stage it first shows on");
  }
}

/** G8L-35: each crown has a silhouette mask, and its effects and lights stand inside it on named points. */
function crownRule({ building, hand, where, masks, add }: Ctx) {
  (building.crowns ?? []).forEach((c, i) => {
    const mask = masks[c.visual];
    if (mask === undefined) {
      add("mask", `art.masks.${c.visual}`, `no silhouette mask for crown ${c.visual}`);
      return;
    }
    for (const g of [...c.effects, ...c.lights]) {
      const name = g.at.slice(5);
      const p = hand.points[name];
      if (p === undefined)
        add("hand", `hand.points.${name}`, `crowns.${i} names a point hand.json does not have`);
      else if (!opaque(mask, p[0], p[1]))
        add("mask", where(name), `outside the silhouette of crown ${c.visual}`);
    }
  });
}

/** How far over the sprite a smoke point may start, art px: the plume rises from a roof or a chimney mouth (G8L-27). */
export const CHIMNEY_REACH = 56;
/** How far from the sprite a turning part's hub may be, art px: the axle stands out of the cap toward the viewer. */
export const HUB_REACH = 12;
let presetsCache: Record<string, Preset | undefined> | undefined;
const presets = () =>
  (presetsCache ??= readJson<Record<string, Preset>>("content/village/effects/presets.json"));

/**
 * G8L-27: the points outside the silhouette by design. Smoke starts over the roof: the sprite's opaque pixels lie
 * straight below it within CHIMNEY_REACH. A worker (a rig) stands on the ground in front: its feet, read on the ground
 * plane from the stage's front corner, are past the footprint's front edges by at most one cell, and within a cell of
 * it sideways. A turning part's hub (the windmill's sails, a rotate effect since G8L-27) is within HUB_REACH of the
 * sprite. Every other point stays inside.
 */
export function besideByDesign(
  preset: Preset | undefined,
  [x, y]: Point,
  mask: Mask,
  building: Pick<Building, "footprint" | "scale" | "stages">,
  stage: string,
): boolean {
  if (preset?.kind === "particles" && preset.particle === "smoke")
    return Array.from({ length: CHIMNEY_REACH }, (_, d) => d + 1).some((d) =>
      opaque(mask, x, y + d),
    );
  if (preset?.kind === "rotate") {
    const r = HUB_REACH;
    return Array.from({ length: (2 * r + 1) ** 2 }, (_, i) => [
      (i % (2 * r + 1)) - r,
      Math.floor(i / (2 * r + 1)) - r,
    ])
      .filter(([dx = 0, dy = 0]) => Math.hypot(dx, dy) <= r)
      .some(([dx = 0, dy = 0]) => opaque(mask, x + dx, y + dy));
  }
  // a flip-book cloth flies from its pole into the sky: its point hangs where the renderer puts it (the cell's centre
  // lowered by FLAME_LIFT), so the cell it draws, not the point, meets the silhouette (the fun lot's streamers)
  if (preset?.kind === "particles" && preset.particle === "flame" && preset.art && preset.size) {
    const side = preset.size / ((CELL_DP / ART_CELL_PX) * building.scale);
    const cy = y - FLAME_LIFT * side;
    return Array.from({ length: 17 * 17 }, (_, i) => [
      x + ((i % 17) / 16 - 0.5) * side,
      cy + (Math.floor(i / 17) / 16 - 0.5) * side,
    ]).some(([px = 0, py = 0]) => opaque(mask, px, py));
  }
  const anchor = building.stages[stage]?.anchor;
  if (preset?.kind !== "rig" || anchor === undefined) return false;
  const cell = ART_CELL_PX / building.scale;
  const u = (x - anchor[0]) / cell;
  const v = (2 * (y - anchor[1])) / cell;
  const [gx, gy] = [v + u, v - u];
  const out = Math.max(gx, gy);
  // beside its corners too (a sparring partner at the dummy's side), but no further than a cell around it
  return (
    gx >= -building.footprint[0] - 1 && gy >= -building.footprint[1] - 1 && out > 0 && out <= 1
  );
}

const MAP = "content/village/map";

/** `plot` and `footprint` lie on the island, overlap nothing and the shadows and the door fit: checkPlacement's rules at the building's own cell. */
/** A building turns its sails as `rotate` effects (G8L-27): `sails` stays empty, the legacy converter (donneesContenu.ts)
 * throws on any entry, at the Village tab's import. */
function sailsRule({ building, add }: Ctx) {
  (building.sails ?? []).forEach((_, i) => {
    add(
      "sails",
      `building.sails.${i}`,
      "empty: a turning part is a rotate effect, the legacy converter refuses sails",
    );
  });
}

function placementRules({ input, building, hand, art, add }: Ctx) {
  const layout = input.layout ?? readJson<LayoutData>(`${MAP}/layout.json`);
  const decor = input.decor ?? readJson<Decor>(`${MAP}/decor.json`);
  const cell = plotsOf(layout)[building.id];
  if (cell === undefined) {
    add("plot", "layout.placements", `no placement for ${building.id}`);
    return;
  }
  const at = `layout.placements.${layout.placements.findIndex((p) => p.building === building.id)}.at`;
  for (const e of checkPlacement(building.id, cell, { layout, decor }, at, {
    building,
    hand: hand.points,
    art,
    door: false,
    stagePath: (stage) => `building.stages.${stage}`,
  }))
    add(e.rule as BuildingRule, e.path, e.message);
}

function captionRule({ input, building, add }: Ctx) {
  const keys = [`village.buildings.${building.id}`].concat(
    CAPTIONED.filter((s) => building.stages[s]).map(
      (s) => `village.iso.legende.${building.id}.${s}`,
    ),
  );
  for (const l of LOCALES) {
    const tree = input.locales?.[l] ?? readJson(`locales/${l}.json`);
    for (const k of keys)
      if (typeof lookup(tree, k) !== "string") add("caption", `locales.${l}.${k}`, "missing");
  }
}

function provenanceRule({ input, building, add }: Ctx) {
  const folderFile = `content/village/buildings/${building.id}/provenance.json`;
  // no file yet: every image reports below, validate never crashes
  const ledger =
    input.ledger ??
    (existsSync(join(ROOT, folderFile)) ? readJson<Record<string, Entry>>(folderFile) : {});
  const { providers } =
    input.licences ??
    readJson<NonNullable<BuildingInput["licences"]>>("content/village/licences.json");
  const named = [
    ...Object.values(building.stages).map((s) => s.visual),
    ...building.gag.beats.map((b) => b.visual),
    ...building.teasers.map((t) => t.visual),
    ...building.addOns.map((a) => a.visual),
    ...(building.crowns ?? []).map((c) => c.visual),
  ];
  for (const visual of named)
    for (const time of ["jour", "nuit"]) {
      const image = `content/village/buildings/${building.id}/${visual}.${time}.webp`;
      if (providerOf(image, ledger as Record<string, Entry>, { providers }) === null)
        add("provenance", image, "no entry with a licensed provider");
    }
}

export function checkBuilding(input: BuildingInput): BuildingError[] {
  // Parsed as generate.ts reads it; a file off its schema (validate reports it) still gets the defaults.
  const building = (buildingSchema.safeParse(input.building).data ?? {
    ...(JSON.parse(JSON.stringify(buildingDefaults)) as object),
    ...(input.building as object),
  }) as Building;
  const errors: BuildingError[] = [];
  const add: Ctx["add"] = (rule, path, message) => {
    if (!errors.some((e) => e.rule === rule && e.path === path))
      errors.push({ rule, path, message });
  };
  // G8L-48: a building with no player rank (the monument) has crowns and no stage, and no game code
  const rankless = Object.keys(building.stages).length === 0 && (building.crowns ?? []).length > 0;
  if (!rankless && !(input.codes ?? buildingCodes).includes(building.id)) {
    add("id", "building.id", `"${building.id}" is not in buildingCodes`);
    return errors;
  }
  const art = input.art ?? artOf(building.id);
  if (art === null) return errors;
  // hand.json is optional: it only overrides or adds to the export's points.
  const picked = (input.hand as Hand | undefined)?.points ?? {};
  const ctx: Ctx = {
    input,
    building,
    hand: { points: { ...art.points, ...picked } },
    where: (name) => `${name in picked ? "hand" : "masks"}.points.${name}`,
    code: building.id as BuildingCode,
    canvas: art.canvas,
    masks: art.masks,
    art,
    add,
  };
  for (const rule of [
    stageRule,
    canvasRule,
    exportRule,
    maskRule,
    crownRule,
    sailsRule,
    placementRules,
    captionRule,
    provenanceRule,
  ])
    rule(ctx);
  return errors;
}
