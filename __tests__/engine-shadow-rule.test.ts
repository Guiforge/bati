/** @jest-environment node */
// The shadow-spacing rule of `checkBuilding`: no stage's largest shadow touches another building or decor.

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { type BuildingCode, buildingCodes } from "@/db/schema";
import { checkBuilding, SHADOW_EXCEPTIONS } from "@/tools/engine/building-check";
import { stageShadowsGrid } from "@/tools/engine/generate-shadows";
import { type LayoutData, plotsOf } from "@/tools/engine/places-check";

const ROOT = join(__dirname, "..");
const read = (p: string): string => readFileSync(join(ROOT, p), "utf8");
const dir = (code: string) => `content/village/buildings/${code}`;
const STAGES = ["rough", "solid", "grand", "legendary", "mythic"];

type Layout = LayoutData;
const layout = (): Layout => JSON.parse(read("content/village/map/layout.json"));
// G7-11: a building's cell is its entry in layout.placements, not a field of its definition.
const forgePlot = plotsOf(layout()).forge as [number, number];

/** The forge's input; `building` may carry more (sails, images). */
function forge(extra: Record<string, unknown> = {}) {
  return {
    building: { ...JSON.parse(read(`${dir("forge")}/building.json`)), ...extra },
    hand: JSON.parse(read(`${dir("forge")}/hand.json`)),
  };
}
const shadowErrors = (input: Parameters<typeof checkBuilding>[0]) =>
  checkBuilding(input).filter((e) => e.rule === "shadow");
/** A layout with only the named buildings, so nothing else can overlap. */
const only = (plots: Record<string, [number, number]>): Layout => {
  const rest = layout();
  const placements = Object.entries(plots).map(([building, at]) => ({ building, at }));
  return { ...rest, placements } as unknown as Layout;
};
const noDecor = { props: [], edge: [] };
const withDecor = (props: unknown[]) => ({ props, edge: [] }) as unknown as { props: never[] };
const prop = (id: string, cell: [number, number], building: string | null = null) => ({
  id,
  cell,
  footprint: [1, 1],
  building,
});
/** The rule must really run: the pure grid helper works for the forge. */
const rulesRun = () =>
  expect(
    Object.keys(
      stageShadowsGrid(
        { ...JSON.parse(read(`${dir("forge")}/building.json`)), plot: forgePlot },
        JSON.parse(read(`${dir("forge")}/masks.json`)).masks,
      ),
    ),
  ).toEqual(STAGES);
const STAGE_PATHS = STAGES.map((s) => `building.stages.${s}`);

describe("the shadow rule on the forge", () => {
  test("the forge's cell is its entry in layout.placements", () => {
    const raw = layout() as unknown as { placements: { building: string; at: number[] }[] };
    expect(raw.placements.find((p) => p.building === "forge")).toEqual({
      building: "forge",
      at: forgePlot,
    });
  });

  test("the real forge has no shadow error", () => {
    rulesRun();
    expect(shadowErrors(forge())).toEqual([]);
  });

  test("another building's plot moved onto the forge's cells gives one error per stage", () => {
    rulesRun();
    const errors = shadowErrors({
      ...forge(),
      layout: only({ forge: forgePlot, armory: forgePlot }),
      decor: noDecor,
    });
    expect(errors.map((e) => e.path)).toEqual(STAGES.map((s) => `building.stages.${s}`));
    for (const e of errors) expect(e.message).toContain("building:armory");
  });

  test("a decor prop on a cell the shadow covers gives one error per stage naming the decor", () => {
    rulesRun();
    const errors = shadowErrors({
      ...forge(),
      layout: only({ forge: forgePlot }),
      decor: withDecor([prop("decor:test@1,1", forgePlot)]),
    });
    expect(errors.map((e) => e.path)).toEqual(STAGES.map((s) => `building.stages.${s}`));
    for (const e of errors) expect(e.message).toContain("decor:test@1,1");
  });

  test("a decor edge cell counts too", () => {
    rulesRun();
    const edge = [{ id: "decor:edge@1,1", cell: forgePlot, building: null }];
    const errors = shadowErrors({
      ...forge(),
      layout: only({ forge: forgePlot }),
      decor: { props: [], edge } as unknown as { props: never[] },
    });
    expect(errors).toHaveLength(STAGES.length);
    expect(errors[0]?.message).toContain("decor:edge@1,1");
  });

  test("a decor prop tied to ANOTHER building, outside its footprint, counts and is named", () => {
    const far: [number, number] = [forgePlot[0] + 20, forgePlot[1] + 20];
    const errors = shadowErrors({
      ...forge(),
      layout: only({ forge: forgePlot, armory: far }),
      decor: withDecor([prop("decor:tied@x", forgePlot, "armory")]),
    });
    expect(errors.map((e) => e.path)).toEqual(STAGE_PATHS);
    for (const e of errors) expect(e.message).toBe("the shadow overlaps decor:tied@x");
  });

  test("a decor prop inside another counted building's footprint is not named separately", () => {
    const errors = shadowErrors({
      ...forge(),
      layout: only({ forge: forgePlot, armory: forgePlot }),
      decor: withDecor([prop("decor:inside@x", forgePlot, "armory")]),
    });
    expect(errors.map((e) => e.path)).toEqual(STAGE_PATHS);
    for (const e of errors) expect(e.message).toBe("the shadow overlaps building:armory");
  });

  test("a decor tied to the forge itself is ignored", () => {
    rulesRun();
    expect(
      shadowErrors({
        ...forge(),
        layout: only({ forge: forgePlot }),
        decor: withDecor([prop("decor:own@1,1", forgePlot, "forge")]),
      }),
    ).toEqual([]);
  });

  test("a neighbour on the +gy side, which the -0.08 push never reaches, gives no error", () => {
    rulesRun();
    expect(
      shadowErrors({
        ...forge(),
        layout: only({ forge: forgePlot, armory: [forgePlot[0], forgePlot[1] + 2] }),
        decor: noDecor,
      }),
    ).toEqual([]);
  });

  test("a forge moved by its placement is checked at its NEW plot", () => {
    const moved: [number, number] = [forgePlot[0] + 20, forgePlot[1]];
    const input = (cell: [number, number]) => ({
      ...forge(),
      layout: only({ forge: moved }),
      decor: withDecor([prop("decor:test@x", cell)]),
    });
    expect(shadowErrors(input(forgePlot))).toEqual([]);
    expect(shadowErrors(input(moved)).map((e) => e.path)).toEqual(STAGE_PATHS);
  });

  test("a stage overlapping several others names them all, buildings then props then edge", () => {
    const errors = shadowErrors({
      ...forge(),
      layout: only({ forge: forgePlot, armory: forgePlot, barn: forgePlot }),
      decor: {
        props: [prop("decor:a@p", forgePlot)],
        edge: [{ id: "decor:e@e", cell: forgePlot, building: null }],
      } as unknown as { props: never[] },
    });
    expect(errors.map((e) => e.path)).toEqual(STAGE_PATHS);
    for (const e of errors)
      expect(e.message).toBe(
        "the shadow overlaps building:armory, building:barn, decor:a@p, decor:e@e",
      );
  });
});

describe("sails count in the rule", () => {
  // G8L-27: a turning part is a rotate effect; its preset's art is the sheet the sweep is sized from
  const sheet = "elements/sails_rough";
  const images = { [sheet]: { day: { w: 1600, h: 1600 }, night: { w: 1600, h: 1600 } } };
  const own = forge().building.effects as unknown[];
  const sailPath = `building.effects.${own.length}.use`;
  /** The forge with a rotate effect at a point of its own, and `extra` on its building. */
  const withSail = (extra: Record<string, unknown>) => {
    const f = forge({
      effects: [...own, { at: "hand:turn0", from: { rank: 1 }, use: "sails.rough" }],
      ...extra,
    });
    return { ...f, hand: { ...f.hand, points: { ...f.hand.points, turn0: [448, 500] } } };
  };
  // Forge 2x2: the sweep runs from the centre (gx+s, gy-s) about 3.7 cells each way; this cell is s in [2, 3).
  const far: [number, number] = [forgePlot[0] + 3, forgePlot[1] - 2];
  const at = (input: ReturnType<typeof forge>) => ({
    ...input,
    layout: only({ forge: forgePlot, armory: far }),
    decor: noDecor,
  });

  test("a sail sweep that reaches a neighbour is an error that disappears without the sail", () => {
    rulesRun();
    expect(shadowErrors(at(forge()))).toEqual([]);
    const errors = shadowErrors(at(withSail({ images })));
    expect(errors.map((e) => e.path)).toEqual(STAGES.map((s) => `building.stages.${s}`));
    for (const e of errors) expect(e.message).toContain("building:armory");
  });

  // G8L-27: a sail sweeps only the stages it turns on (the mythic mill has none)
  test("a sail that stops at rank 3 sweeps the stages of ranks 1 and 2 only", () => {
    const f = withSail({ images });
    const effects = (f.building.effects as { until?: unknown }[]).map((e, i) =>
      i === own.length ? { ...e, until: { rank: 3 } } : e,
    );
    const errors = shadowErrors(at({ ...f, building: { ...f.building, effects } }));
    expect(errors.map((e) => e.path)).toEqual(["building.stages.rough"]);
  });

  test("a sail whose sheet is missing is an error on its effect", () => {
    const input = {
      ...withSail({ images: {} }),
      layout: only({ forge: forgePlot }),
      decor: noDecor,
    };
    expect(shadowErrors(input)).toEqual([
      { rule: "shadow", path: sailPath, message: `no sheet for ${sheet}` },
    ]);
    expect(
      shadowErrors({
        ...input,
        building: { ...input.building, images: { [sheet]: { night: { w: 1, h: 1 } } } },
      }).map((e) => e.path),
    ).toEqual([sailPath]);
  });

  test("without images given, the sheet is the generated index's: the windmill's sails are found", () => {
    const mill = (f: string) => JSON.parse(read(`${dir("windmill")}/${f}`));
    const errors = checkBuilding({ building: mill("building.json"), hand: mill("hand.json") });
    expect(errors.filter((e) => e.message.startsWith("no sheet"))).toEqual([]);
  });

  // G8L-27: a building.json `sails` entry made the legacy converter throw at the Village tab's import
  test("a building.json sails entry is an error: turning parts are rotate effects", () => {
    const errors = checkBuilding(
      forge({ sails: [{ visual: sheet, pivot: [1, 1], from: { rank: 1 } }] }),
    );
    expect(errors.filter((e) => e.rule === "sails").map((e) => e.path)).toEqual([
      "building.sails.0",
    ]);
    expect(checkBuilding(forge()).filter((e) => e.rule === "sails")).toEqual([]);
  });
});

// The lines of the rule as audited (decor tied to another building counts). Delete a line here when its pair stops overlapping; never add one.
// G8L-26: the sacred grove's five went with its move to [0,-6].
// G8L-54: the castle wall's mythic shadow (repainted top stage, G8L-54 sheet) no longer reaches the rocks at 18,10.
const PINNED = [
  "armory rough building:castle_wall",
  "armory solid building:castle_wall",
  "armory grand building:castle_wall",
  "armory legendary building:castle_wall",
  "armory mythic building:castle_wall",
  "castle_wall rough decor:rochers_a@18,10",
  "castle_wall solid decor:rochers_a@18,10",
  "castle_wall grand decor:rochers_a@18,10",
  "castle_wall legendary decor:rochers_a@18,10",
  "high_road rough decor:bosquet_b@19,10",
  "high_road solid decor:bosquet_b@19,10",
  "high_road grand decor:bosquet_b@19,10",
  "high_road legendary decor:bosquet_b@19,10",
  "high_road mythic decor:bosquet_b@19,10",
];

describe("SHADOW_EXCEPTIONS (shrink only)", () => {
  const all = () =>
    readdirSync(join(ROOT, "content/village/buildings")).filter((c) =>
      (buildingCodes as readonly string[]).includes(c),
    );
  const runFor = (code: string) =>
    shadowErrors({
      building: JSON.parse(read(`${dir(code)}/building.json`)),
      hand: JSON.parse(read(`${dir(code)}/hand.json`)),
    });

  test("every building in content passes the shadow rule with the list applied", () => {
    rulesRun();
    // Not vacuous: with the list emptied the castle wall does fail, against the rocks at 18,10 (the armory's five lines
    // left the list when 2f6982457 moved it off the gatehouse).
    const kept = [...SHADOW_EXCEPTIONS];
    SHADOW_EXCEPTIONS.length = 0;
    try {
      expect(runFor("castle_wall").map((e) => e.message)).toContain(
        "the shadow overlaps decor:rochers_a@18,10",
      );
    } finally {
      SHADOW_EXCEPTIONS.splice(0, 0, ...kept);
    }
    const bad = all().flatMap((code) => runFor(code).map((e) => `${code} ${e.path} ${e.message}`));
    expect(bad).toEqual([]);
  });

  // G8L-18b: the farm and the windmill no longer stand side by side; its three lines left the list
  test("the farm's stages pass the shadow rule with the list emptied, and no line names it", () => {
    const kept = [...SHADOW_EXCEPTIONS];
    expect(kept.filter((e) => e.code === "farm")).toEqual([]);
    SHADOW_EXCEPTIONS.length = 0;
    try {
      expect(runFor("farm")).toEqual([]);
    } finally {
      SHADOW_EXCEPTIONS.splice(0, 0, ...kept);
    }
  });

  test("the list only shrinks: every line is in the pinned set and none was added", () => {
    const now = SHADOW_EXCEPTIONS.map((e) => `${e.code} ${e.stage} ${e.other}`);
    expect(now.filter((l) => !PINNED.includes(l))).toEqual([]);
    expect(now.length).toBeLessThanOrEqual(PINNED.length);
    expect(new Set(now).size).toBe(now.length);
  });

  test("every line names a real code and, without it, still fails with its stage and other", () => {
    rulesRun();
    const kept = [...SHADOW_EXCEPTIONS];
    try {
      for (const e of kept) {
        expect(buildingCodes).toContain(e.code as BuildingCode);
        SHADOW_EXCEPTIONS.splice(0, SHADOW_EXCEPTIONS.length, ...kept.filter((k) => k !== e));
        const hit = runFor(e.code).filter(
          (r) => r.path === `building.stages.${e.stage}` && r.message.includes(e.other),
        );
        expect(hit).toHaveLength(1);
      }
    } finally {
      SHADOW_EXCEPTIONS.splice(0, SHADOW_EXCEPTIONS.length, ...kept);
    }
    assert(SHADOW_EXCEPTIONS.length === kept.length);
  });
});
