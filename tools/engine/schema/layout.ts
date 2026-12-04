import { z } from "zod";
import { at0 } from "../at0";

const cell = z.tuple([z.int(), z.int()]);
const pair = z.tuple([z.number(), z.number()]);
const rect = z.tuple([z.number(), z.number(), z.number(), z.number()]);
export const ground = z.enum([
  "grass",
  "path",
  "bridge",
  "water",
  "waterfall",
  "tree",
  "rocks",
  "grove",
]);
const level = z.int().min(1).max(12).nullable();
const perLevel = z.array(z.int()).length(12);

// `params.found` is read by validate.ts: the JSON text of what the rule saw.
type Ctx = z.RefinementCtx;
const fail = (ctx: Ctx, path: (string | number)[], message: string, found: unknown) =>
  ctx.addIssue({ code: "custom", path, message, params: { found: JSON.stringify(found) } });

function checkGrid(
  ctx: Ctx,
  key: "ground" | "levels",
  rows: readonly (readonly unknown[])[],
  size: number,
) {
  if (rows.length !== size) fail(ctx, [key], `${size} rows`, rows.length);
  rows.forEach((row, i) => {
    if (row.length !== size) fail(ctx, [key, i], `${size} cells`, row.length);
  });
}

const definition = z
  .strictObject({
    origin: z.int(),
    size: z.int().positive(),
    ground: z.array(z.array(ground)),
    levels: z.array(z.array(level)),
    placements: z.array(z.strictObject({ building: z.string(), at: cell })),
    steps: z.record(z.string(), z.int().min(1).max(12)),
    island: z.strictObject({
      aheadMargin: z.int().nonnegative(),
      access: z.record(z.string(), z.array(cell)),
    }),
    rampart: z.array(cell),
    terrain: z
      .array(
        z.strictObject({
          tile: cell,
          art: z.string(),
          rect: z.strictObject({
            x: z.number(),
            y: z.number(),
            w: z.number().positive(),
            h: z.number().positive(),
          }),
          variants: z
            .array(z.strictObject({ fromLevel: z.int().min(1).max(12), art: z.string() }))
            .optional(),
        }),
      )
      .default([]),
    fields: z.array(rect),
    parcels: z.strictObject({ wheat: rect, vegetables: rect, pasture: rect }),
    fieldWaterGx: pair,
    northStreet: z.strictObject({
      option: z.string(),
      level: z.int().min(1).max(12),
      cells: z.array(cell),
    }),
    grandRoute: z.strictObject({ row: z.int(), gate: cell, cells: z.array(cell) }),
    roofPoints: z.record(z.string(), pair),
    fireflies: z.strictObject({
      gx: pair,
      gy: pair,
      avoid: z.array(z.tuple([z.number(), z.number(), z.number()])),
    }),
    zoom: z.strictObject({
      steps: z.array(z.number().positive()).min(2),
      decode: z.array(z.number().positive()),
      hysteresis: z.number().min(0).lt(1),
      frameMargin: z.number().gt(0).lte(1),
      /** Per village level, the map dp the opening frames across at most (G8L-09b); absent: the whole built extent. */
      openingSpan: z.array(z.number().positive()).optional(),
      /** Per village level, the screen dp the opening raises the town by, as far as nothing it frames gets cut (G8L-82: the front corner of 10 to 12 out of the title's gradient). */
      openingLift: z.array(z.number().min(0)).optional(),
      /** Per village level, the farthest the opening may pull back (camera.ts OPENING_FLOOR when absent): the village of the last levels opens wider than 0.69 allows, never past 0.57. */
      openingFloor: z.array(z.number().min(0.57).max(1)).optional(),
      /** Decor the opening frames whole like a building, and the cover check counts as a trophy (G8L-26: the monument). */
      landmarks: z.array(z.string().min(1)).optional(),
      groundPxPerDp: z.int().positive(),
      /** PLAN 1.2: the share of the zoom decode the 12 world tiles take, linear; absent: 1 each (decode.ts worldScale). */
      worldDecode: z
        .strictObject({
          outer: z.number().positive().lte(1),
          inner: z.number().positive().lte(1),
          innerNight: z.number().positive().lte(1),
        })
        .optional(),
    }),
    districts: z.strictObject({
      total: perLevel,
      rampart: perLevel,
      reach: z.number(),
      vocationRadius: z.number(),
      trade: z.record(z.string(), z.string()),
      vocation: z.record(z.string(), z.strictObject({ family: z.string(), anchor: z.string() })),
    }),
  })
  .superRefine((l, ctx) => {
    checkGrid(ctx, "ground", l.ground, l.size);
    checkGrid(ctx, "levels", l.levels, l.size);
    const hi = l.origin + l.size;
    const inside = (n: number) => n >= l.origin && n < hi;
    const placed = new Set<string>();
    l.placements.forEach((p, i) => {
      if (!(inside(p.at[0]) && inside(p.at[1])))
        fail(ctx, ["placements", i, "at"], "a corner inside the grid", p.at);
      if (placed.has(p.building))
        fail(ctx, ["placements", i, "building"], "a building placed once", p.building);
      placed.add(p.building);
    });
    const known = (path: (string | number)[], code: string, v: unknown) => {
      if (!placed.has(code)) fail(ctx, path, "a building of placements", v);
    };
    const within = (path: (string | number)[], cells: readonly (readonly number[])[]) => {
      cells.forEach((c, i) => {
        if (!(inside(c[0] ?? Number.NaN) && inside(c[1] ?? Number.NaN)))
          fail(ctx, [...path, i], "a cell inside the grid", c);
      });
    };
    for (const [code, v] of Object.entries(l.steps)) known(["steps", code], code, v);
    for (const [code, v] of Object.entries(l.districts.trade))
      known(["districts", "trade", code], code, v);
    for (const [code, cells] of Object.entries(l.island.access)) {
      known(["island", "access", code], code, cells);
      within(["island", "access", code], cells);
      if (placed.has(code)) onPaths(ctx, l, code, cells, inside);
    }
    within(["rampart"], l.rampart);
    within(["northStreet", "cells"], l.northStreet.cells);
    l.zoom.steps.forEach((s, i) => {
      if (i > 0 && s <= at0(l.zoom.steps, i - 1)) fail(ctx, ["zoom", "steps", i], "increasing", s);
    });
    if (l.zoom.decode.length !== l.zoom.steps.length)
      fail(ctx, ["zoom", "decode"], `${l.zoom.steps.length} factors`, l.zoom.decode);
    if (!inside(l.grandRoute.gate[0]) || !inside(l.grandRoute.gate[1]))
      fail(ctx, ["grandRoute", "gate"], "a cell inside the grid", l.grandRoute.gate);
  });

// ponytail: z.output claims `plots`, which `parse` does not return; nothing reads parse output today. The cast types the generated index,
// whose `plots` (generate.ts rebuilds it from placements) is every building's one cell; it goes the day a tool reads parse output as a layout.
export const layout = definition as unknown as z.ZodType<
  Omit<z.output<typeof definition>, "placements"> & { plots: Record<string, [number, number]> },
  z.input<typeof definition>
>;

/** The app's isoLayout refuses at import an access path off the drawn paths or with a gap (G8L-18b: 123 suites). A cell outside the grid is reported by the caller. */
function onPaths(
  ctx: Ctx,
  l: { origin: number; ground: readonly (readonly string[])[] },
  code: string,
  cells: readonly (readonly number[])[],
  inside: (n: number) => boolean,
) {
  cells.forEach((c, i) => {
    const [x = Number.NaN, y = Number.NaN] = c;
    if (!(inside(x) && inside(y))) return;
    const k = l.ground[y - l.origin]?.[x - l.origin];
    if (k !== "path" && k !== "bridge")
      fail(ctx, ["island", "access", code, i], "a path or bridge cell of ground", k ?? c);
    const [px, py] = cells[i - 1] ?? [];
    if (px !== undefined && py !== undefined && Math.abs(px - x) + Math.abs(py - y) !== 1)
      fail(ctx, ["island", "access", code, i], "a cell next to the one before", c);
  });
}
