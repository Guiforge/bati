// `check building <id>` / `check actor <id>`: the validate, budget delta and look rows of one content id.
import fs from "node:fs";
import path from "node:path";
import * as nodeContent from "@/content/village/generated/index.node";
import { shadowsOf } from "@/content/village/generated/shadows";
import { tileAt } from "@/src/engine/core/projection";
import { budget, type CostSum, type RenderEnv } from "@/src/engine/scene/budget";
import { maxLevel } from "@/src/engine/scene/square";
import type { Entity, Scene } from "@/src/engine/scene/types";
import { ROOT } from "./format";
import {
  cornersClosed,
  largestFlat,
  nearBlack,
  type Rgba,
  type Row,
  TARGETS,
  valueRange,
  villageWidth,
  warmAccent,
  worse,
} from "./look";
import { actorsAt } from "./png/actors";
import { encodeRaster, pngFrames, renderInstalled } from "./png/index";
import { appWave } from "./png/lights";
import { bad, flagError, flagsOf, line, type Result, STATES, sceneOf, stateOf } from "./scene-cmd";
import type { ContentError } from "./validate";

const content = { ...nodeContent, shadowsOf };
const LIGHTS = ["day", "night"] as const;
type Light = (typeof LIGHTS)[number];
type Rows = Record<Exclude<Row, "villageWidth" | "cornersClosed">, number | boolean>;
type Flag = (name: string) => string | null;
type Drawn = { scene: Scene; map: boolean };

export type CheckDeps = {
  /** Path of look.json; default docs/architecture/engine/look.json. */
  look?: string;
  renderDir?: string;
  /** run.ts's png helpers and validator, passed in because run.ts imports this file. */
  kit: {
    scene: (
      flag: Flag,
      target: { building: null; rank: null },
      light: Light,
      asJson: boolean,
      scale: number,
    ) => Result | Drawn;
    input: (
      flag: Flag,
      drawn: Drawn,
      light: Light,
      scale: number,
    ) => Parameters<typeof pngFrames>[0] & { t: number };
    validate: (file: string) => ContentError[];
  };
};

// Fairphone 6, as budget-cmd: the reference device.
const ENV = { density: 2.625, viewport: { w: 425, h: 946 } };
const ACTOR_BOX = { w: 140, h: 180 };
const LOOK = path.join(ROOT, "docs/architecture/engine/look.json");
const sorted = (_: string, v: unknown) =>
  v !== null && typeof v === "object" && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
    : v;
const actorIds = () =>
  fs
    .readdirSync(path.join(ROOT, "content/village/actors"))
    .filter((f) => f.endsWith(".json") && f !== "styles.json")
    .map((f) => f.slice(0, -5));

/** True when the ground layer holds a skirt owned by `entityId`. */
export function skirtOf(scene: Scene, entityId: string): boolean {
  return scene.layers.ground.some((e) => e.kind === "skirt" && e.owner === entityId);
}
type Layout = { origin: number; ground: readonly (readonly string[])[] };
/**
 * Count of the entities that float: on the objects layer, in the image, every footprint cell bare (no ground or water)
 * and under no skirt. `painted` names the decor that decor.json puts off the island (`offIsland`): it stands on the
 * painted ground the layout does not describe, so it never floats.
 */
export function floatingIn(
  scene: Scene,
  layout: Layout,
  painted: ReadonlySet<string> = new Set(),
): number {
  const { x, y, w, h } = scene.bounds;
  const skirts = scene.layers.ground.filter((e) => e.kind === "skirt").map((e) => e.footprint);
  const bare = (c: readonly [number, number]) =>
    ["", "water"].includes(layout.ground[c[1] - layout.origin]?.[c[0] - layout.origin] ?? "") &&
    !skirts.some(
      (s) =>
        c[0] >= s.corner[0] &&
        c[0] < s.corner[0] + s.size[0] &&
        c[1] >= s.corner[1] &&
        c[1] < s.corner[1] + s.size[1],
    );
  return (scene.layers.objects as readonly Entity[]).filter((e) => {
    const { pose, footprint: f } = e;
    if (e.kind === "bridge" || e.kind === "inhabitant" || painted.has(e.id)) return false;
    if (pose.x >= x + w || pose.x + pose.w <= x || pose.y >= y + h || pose.y + pose.h <= y)
      return false;
    const cells = Array.from(
      { length: f.size[0] * f.size[1] },
      (_, i) => [f.corner[0] + (i % f.size[0]), f.corner[1] + Math.floor(i / f.size[0])] as const,
    );
    // No cell to stand on (a skirt piece): it cannot float.
    return cells.length > 0 && cells.every(bare);
  }).length;
}

const topMap = content.mapAt(maxLevel(content));
/** The decor ids decor.json stands off the island, on the painted ground. */
export const offIslandDecor = (m: {
  decor: { props: readonly { id: string; offIsland?: boolean | null }[] };
}) => new Set(m.decor.props.filter((p) => p.offIsland === true).map((p) => p.id));
const rowsOf = (img: Rgba, scene: Scene, skirt: boolean, extra: number): Rows => ({
  valueRange: valueRange(img),
  nearBlack: nearBlack(img),
  warmAccent: warmAccent(img),
  largestFlat: largestFlat(img),
  skirt,
  floating: floatingIn(scene, topMap.layout, offIslandDecor(topMap)) + extra,
});

const total = (scene: Scene, plan: Parameters<typeof budget>[1]) => {
  const { steps } = content.mapMeta.zoom;
  const env: RenderEnv = {
    light: "day",
    ...ENV,
    zoomLevel: steps.length - 1,
    zone: scene.bounds,
    villageLevel: maxLevel(content),
  };
  return budget(scene, plan, "standard", env, content);
};

/** The budget with the id and without it, and the difference per field. */
function budgetOf(
  scene: Scene,
  plan: Parameters<typeof budget>[1],
  less: Parameters<typeof budget>[1],
  skip: (e: Entity) => boolean,
) {
  const withIt = total(scene, plan);
  const layers = Object.fromEntries(
    Object.entries(scene.layers).map(([k, es]) => [k, es.filter((e) => !skip(e))]),
  ) as unknown as Scene["layers"];
  const out = total({ ...scene, layers }, less);
  const delta = Object.fromEntries(
    (Object.keys(withIt.total) as (keyof CostSum)[]).map((k) => [
      k,
      withIt.total[k] - out.total[k],
    ]),
  );
  return { ok: withIt.ok, delta };
}

type Plan = ReturnType<typeof appWave>;
type Target = { kind: "building" | "actor"; id: string; entityId: string; n: number; out: string };
type Shot = { rows: Rows; image: string; plan: Plan | null };

/** Actor `id` at the middle of its first walk in waves 0..7 (on a path, in the open, not acting behind its workshop), else at the start of the first wave that draws it; its foot there. */
function planned(id: string, light: Light, n: number) {
  const actor = `trader:${id}`;
  let first: { w: number; plan: Plan; at: number; foot: readonly [number, number] } | null = null;
  for (let w = 0; w < 8; w++) {
    const plan = appWave(n, light, 1, w);
    const walk = plan.actors.find((a) => a.id === actor)?.segments.find((s) => s.state === "walk");
    const at = walk ? Math.round(walk.t0 + walk.durationMs / 2) : 0;
    const d = actorsAt(plan, light, plan.startMs + at).find((a) => a.id === actor);
    if (d && walk) return { w, plan, at, foot: d.foot };
    first ??= d ? { w, plan, at, foot: d.foot } : null;
  }
  return first;
}

/** The building the skirt row reads: the id itself, or an actor's home. */
function homeOf(t: Target): string {
  if (t.kind === "building") return t.id;
  const file = path.join(ROOT, `content/village/actors/${t.id}.json`);
  return (JSON.parse(fs.readFileSync(file, "utf8")) as { home: string }).home.replace(
    "building:",
    "",
  );
}

/** One light's image written and measured; a Result when the actor is never planned or the crop fails. */
function shoot(t: Target, light: Light, deps: CheckDeps, asJson: boolean): Result | Shot {
  const scene = sceneOf({ n: t.n, light, quality: "standard", day: 1 });
  const flags = new Map([
    ["--level", String(t.n)],
    ["--day", "1"],
  ]);
  let drawn: Drawn;
  let extra = 0;
  let plan: Plan | null = null;
  if (t.kind === "building") {
    const flag = (k: string) => (k === "--crop" ? t.entityId : (flags.get(k) ?? null));
    const r = deps.kit.scene(flag, { building: null, rank: null }, light, asJson, 1);
    if ("code" in r) return r;
    drawn = r;
  } else {
    const found = planned(t.id, light, t.n);
    if (!found) {
      const errors = [{ path: "actor", expected: "planned in waves 0 to 7", found: null }];
      return { code: 1, stdout: line({ ok: false, id: t.entityId, errors }), stderr: "" };
    }
    plan = found.plan;
    flags.set("--wave", String(found.w));
    flags.set("--t", String(found.at));
    const [fx, fy] = found.foot;
    const bounds = { x: fx - ACTOR_BOX.w / 2, y: fy - ACTOR_BOX.h / 2, ...ACTOR_BOX };
    drawn = { scene: { ...scene, bounds }, map: true };
    const { layout } = content.mapAt(t.n);
    const [gx, gy] = tileAt([fx, fy]);
    const kind = layout.ground[gy - layout.origin]?.[gx - layout.origin] ?? "";
    extra = ["", "water"].includes(kind) ? 1 : 0;
  }
  const input = deps.kit.input((k) => flags.get(k) ?? null, drawn, light, 1);
  const [raster] = pngFrames(input, [input.t], { renderDir: deps.renderDir });
  if (!raster) throw new Error("no frame");
  const image = path.join(t.out, `${t.kind}-${t.id}-${light}.png`);
  fs.writeFileSync(image, encodeRaster(raster, deps.renderDir));
  const skirt = skirtOf(scene, `building:${homeOf(t)}`);
  return { rows: rowsOf(raster, drawn.scene, skirt, extra), image, plan };
}

/** What the id adds to the budget: its building and skirt, or its actor in the day's plan. */
function budgetFor(t: Target, plan: Plan | null) {
  const day = sceneOf({ n: t.n, light: "day", quality: "standard", day: 1 });
  if (t.kind === "building")
    return budgetOf(
      day,
      null,
      null,
      (e) => e.id === t.entityId || (e.kind === "skirt" && e.owner === t.entityId),
    );
  const actor = `trader:${t.id}`;
  const less = plan && {
    ...plan,
    actors: plan.actors.filter((a) => a.id !== actor),
    walkers: plan.walkers.filter((w) => w !== actor),
  };
  return budgetOf(day, plan, less ?? null, () => false);
}

type Look = Record<string, Partial<Record<Light, Partial<Rows>>>>;
const isResult = (x: Look | Result): x is Result => typeof x.code === "number";
/** look.json as an object, or the exit 2 when it is not one. */
function readLook(file: string, asJson: boolean): Look | Result {
  const expected = "a JSON object of id → {day, night} rows";
  if (!fs.existsSync(file)) return {};
  let data: unknown;
  try {
    data = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return bad("look", expected, file, asJson);
  }
  return data !== null && typeof data === "object" && !Array.isArray(data)
    ? (data as Look)
    : bad("look", expected, file, asJson);
}

/** The exit 2 for a kind or id that is not in the content, else null. */
function unknownId(
  kind: string | undefined,
  id: string | undefined,
  asJson: boolean,
): Result | null {
  if (kind !== "building" && kind !== "actor")
    return bad("kind", "building | actor", kind ?? null, asJson);
  const known = kind === "building" ? (content.buildingIds as readonly string[]) : actorIds();
  return id !== undefined && known.includes(id)
    ? null
    : bad("id", `a ${kind} id of the content`, id ?? null, asJson);
}

/** Every row of either light that is worse than the reference; a light or row the reference lacks is not compared. */
const worseOf = (rows: Record<Light, Rows>, reference: Look[string]) =>
  LIGHTS.flatMap((light) =>
    (Object.keys(rows[light]) as (keyof Rows)[]).flatMap((row) => {
      const ref = reference[light]?.[row];
      return ref !== undefined && worse(row, rows[light][row], ref, light)
        ? [{ light, row, found: rows[light][row], reference: ref }]
        : [];
    }),
  );

/** The exit 3 when tools/render is missing, else null. */
function noRender(deps: CheckDeps): Result | null {
  if (renderInstalled(deps.renderDir)) return null;
  const skipped = "tools/render is not installed, run npm run render:setup";
  return { code: 3, stdout: line({ ok: false, skipped }), stderr: "" };
}

type MapRows = Record<
  "largestFlat" | "nearBlack" | "valueRange" | "warmAccent" | "villageWidth" | "cornersClosed",
  number
>;
/** The opening frame of level `n` drawn and written to `out`, with its six measured rows. */
function mapShot(
  n: number,
  light: Light,
  state: string,
  out: string,
  asJson: boolean,
  deps: CheckDeps,
) {
  const flags = new Map([
    ["--level", String(n)],
    ["--day", "1"],
    ["--state", state],
  ]);
  const r = deps.kit.scene(
    (k) => flags.get(k) ?? null,
    { building: null, rank: null },
    light,
    asJson,
    1,
  );
  if ("code" in r) return r;
  const input = deps.kit.input((k) => flags.get(k) ?? null, r, light, 1);
  const [raster] = pngFrames(input, [input.t], { renderDir: deps.renderDir });
  if (!raster) throw new Error("no frame");
  fs.mkdirSync(out, { recursive: true });
  const image = path.join(out, `map-${n}-${light}.png`);
  fs.writeFileSync(image, encodeRaster(raster, deps.renderDir));
  const values: MapRows = {
    cornersClosed: cornersClosed(r.scene),
    largestFlat: largestFlat(raster),
    nearBlack: nearBlack(raster),
    valueRange: valueRange(raster),
    villageWidth: villageWidth(r.scene),
    warmAccent: warmAccent(raster),
  };
  return { values, image };
}

/** Each row with its band and reference, and whether none is worse than its reference. */
function mapRows(values: MapRows, ref: Partial<MapRows>, light: Light) {
  const keys = Object.keys(values) as (keyof MapRows)[];
  const rows = Object.fromEntries(
    keys.map((row) => {
      const [lo, hi] = TARGETS[light][row];
      const value = values[row];
      const meets = value >= lo && value <= hi;
      return [row, { value, target: [lo, hi], meets, reference: ref[row] ?? null }];
    }),
  );
  const ok = keys.every(
    (row) => ref[row] === undefined || !worse(row, values[row], ref[row], light),
  );
  return { rows, ok };
}

/** The level and light of `check map`, or the exit 2 naming the bad flag. */
function mapArgs(
  values: Map<string, string>,
  asJson: boolean,
): Result | { n: number; light: Light; state: string } {
  const level = values.get("--level") ?? null;
  const light = values.get("--light") ?? null;
  const n = Number(level);
  if (!Number.isInteger(n) || n < 1 || n > maxLevel(content))
    return bad("level", `an integer from 1 to ${maxLevel(content)}`, level, asJson);
  if (light !== "day" && light !== "night") return bad("light", "day | night", light, asJson);
  const state = values.get("--state") ?? null;
  if (stateOf(state) === null) return bad("state", STATES.join(" | "), state, asJson);
  return { n, light, state: state ?? "max" };
}

/** `check map --level n --light day|night`: the opening frame's six rows against look.json["map:n:light"]. */
function checkMap(
  parsed: { values: Map<string, string> },
  update: boolean,
  asJson: boolean,
  deps: CheckDeps,
): Result {
  const args = mapArgs(parsed.values, asJson);
  if ("code" in args) return args;
  const { n, light, state } = args;
  // the references in look.json are the max fixture's: a player state is only read against them
  if (update && state !== "max")
    return bad("update", "absent with --state player", "--update", asJson);
  const skipped = noRender(deps);
  if (skipped) return skipped;
  const lookFile = deps.look ?? LOOK;
  const all = readLook(lookFile, asJson);
  if (isResult(all)) return all;
  const shot = mapShot(n, light, state, parsed.values.get("--out") ?? ".cache/check", asJson, deps);
  if ("code" in shot) return shot;
  const { values, image } = shot;
  const id = `map:${n}:${light}`;
  const ref = (update ? values : (all[id] ?? {})) as Partial<MapRows>;
  const { rows, ok } = mapRows(values, ref, light);
  if (update)
    fs.writeFileSync(lookFile, `${JSON.stringify({ ...all, [id]: values }, sorted, 2)}\n`);
  return { code: ok ? 0 : 1, stdout: line({ ok, id, rows, images: [image] }), stderr: "" };
}

/** `check building|actor <id> [--out dir] [--update] [--json]`. */
export function runCheck(argv: readonly string[], deps: CheckDeps): Result {
  const update = argv.includes("--update");
  const args = argv.filter((a) => a !== "--update");
  const asJson = args.includes("--json");
  // shortcut: kind is the second non-dash word, so `check --out map x` misreads it; fine until a flag value can be a kind
  const isMap = args.filter((a) => !a.startsWith("-"))[1] === "map";
  const parsed = flagsOf(
    args,
    isMap ? ["--out", "--level", "--light", "--state"] : ["--out"],
    isMap ? 2 : 3,
  );
  const failed = flagError(
    parsed,
    asJson,
    isMap ? "--json | --out | --update | --level | --light | --state" : "--json | --out | --update",
    "check",
  );
  if (failed) return failed;
  return parsed.positional[1] === "map"
    ? checkMap(parsed, update, asJson, deps)
    : checkNamed(parsed, update, asJson, deps);
}

/** `check building|actor <id>` once its flags parsed. */
function checkNamed(
  parsed: { values: Map<string, string>; positional: readonly string[] },
  update: boolean,
  asJson: boolean,
  deps: CheckDeps,
): Result {
  const [, kind, id] = parsed.positional;
  const wrong = unknownId(kind, id, asJson);
  if (wrong) return wrong;
  const skipped = noRender(deps);
  if (skipped) return skipped;
  const out = parsed.values.get("--out") ?? ".cache/check";
  fs.mkdirSync(out, { recursive: true });
  const t: Target = {
    kind: kind as Target["kind"],
    id: id as string,
    entityId: `${kind}:${id}`,
    n: maxLevel(content),
    out,
  };
  const file =
    kind === "building"
      ? `content/village/buildings/${t.id}/building.json`
      : `content/village/actors/${t.id}.json`;
  const errors = deps.kit.validate(path.join(ROOT, file));
  const day = shoot(t, "day", deps, asJson);
  if ("code" in day) return day;
  const night = shoot(t, "night", deps, asJson);
  if ("code" in night) return night;
  const rows = { day: day.rows, night: night.rows };
  const lookFile = deps.look ?? LOOK;
  const read = readLook(lookFile, asJson);
  if (isResult(read)) return read;
  const all = read;
  const reference = update ? rows : (all[t.entityId] ?? null);
  const worseRows = reference ? worseOf(rows, reference) : [];
  const budgetRes = budgetFor(t, day.plan);
  const report = {
    ok: errors.length === 0 && budgetRes.ok && worseRows.length === 0,
    id: t.entityId,
    errors,
    budget: budgetRes,
    rows,
    reference,
    worse: worseRows,
    images: [day.image, night.image],
  };
  fs.writeFileSync(path.join(out, `${kind}-${id}.json`), line(report));
  if (update)
    fs.writeFileSync(lookFile, `${JSON.stringify({ ...all, [t.entityId]: rows }, sorted, 2)}\n`);
  return { code: report.ok ? 0 : 1, stdout: line(report), stderr: "" };
}
