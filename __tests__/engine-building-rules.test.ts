/**
 * @jest-environment node
 */
// The validation rules of SPEC.md's Building table that apply now, run on the forge through
// `checkBuilding` (tools/engine/building-check.ts). Every negative case is a mutated copy of the
// forge's real content and must produce an error of its rule; the positive case is the real thing.
import fs, { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { opaque } from "@/components/village/spriteMask";
import { type BuildingCode, buildingCodes } from "@/db/schema";
import {
  type BuildingError,
  type BuildingInput,
  besideByDesign,
  CHIMNEY_REACH,
  checkBuilding,
  EXPORT_POINT,
  MASK_EXCEPTIONS,
} from "@/tools/engine/building-check";
import { pointsOf } from "@/tools/engine/generate";
import { islandAt, type LayoutData } from "@/tools/engine/places-check";
import { stageFor } from "@/tools/engine/stages";

const ROOT = join(__dirname, "..");
const read = (p: string): string => readFileSync(join(ROOT, p), "utf8");
// Every committed building.json and hand.json, by repo path.
const files: Record<string, string> = Object.fromEntries(
  readdirSync(join(ROOT, "content/village/buildings")).flatMap((code) =>
    ["building.json", "hand.json"].map((f) => {
      const p = `content/village/buildings/${code}/${f}`;
      return [p, read(p)];
    }),
  ),
);
type Art = {
  canvas: [number, number];
  masks: Record<string, { pas: number; w: number; h: number; bits: string }>;
  contact: [number, number][];
};
const masksOf = (code: string): Art =>
  JSON.parse(read(`content/village/buildings/${code}/masks.json`));
const forgeArt = masksOf("forge");
const LOCALES = ["de", "en", "es", "fr", "ru", "zh"] as const;
const STAGES = ["rough", "solid", "grand", "legendary", "mythic"] as const;

type Gate = { rank: number; base?: number };
type Building = {
  id: string;
  stages: Record<string, { anchor: number[] }>;
  lights: { from: Gate }[];
  anchors: { from: Gate }[];
};
type Hand = { points: Record<string, number[]>; offsets: Record<string, number[]> };
type Tree = { [k: string]: Tree | string };

/** A fresh copy of everything the rules read, each part replaceable by a test. */
function inputs(): Required<Omit<BuildingInput, "layout" | "decor" | "art">> {
  return {
    building: JSON.parse(files["content/village/buildings/forge/building.json"] as string),
    hand: JSON.parse(files["content/village/buildings/forge/hand.json"] as string),
    locales: Object.fromEntries(
      LOCALES.map((l) => [l, JSON.parse(read(`locales/${l}.json`)) as unknown]),
    ),
    ledger: JSON.parse(read("content/village/buildings/forge/provenance.json")) as Record<
      string,
      unknown
    >,
    licences: JSON.parse(read("content/village/licences.json")),
    codes: buildingCodes,
  };
}

// The art of the forge, read from its folder like the builder must (never imported).
const CANVAS = forgeArt.canvas;
function maskOf(stage: string) {
  const m = forgeArt.masks[stage];
  if (!m) throw new Error(`no mask for ${stage}`);
  return m;
}

describe("the provenance rule's default source", () => {
  test("without a ledger input it reads the building's folder file, not the global ledger", () => {
    const { ledger: _omit, ...input } = inputs();
    const spy = jest.spyOn(fs, "readFileSync");
    try {
      expect(rules(checkBuilding(input), "provenance")).toEqual([]);
      const paths = spy.mock.calls.map((c) => String(c[0]));
      expect(paths.some((p) => p.endsWith("content/village/buildings/forge/provenance.json"))).toBe(
        true,
      );
      expect(paths.some((p) => p.endsWith("scripts/provenance.json"))).toBe(false);
    } finally {
      spy.mockRestore();
    }
  });

  test("a building without its folder file reports every image instead of throwing", () => {
    const { ledger: _omit, ...input } = inputs();
    const real = fs.existsSync;
    const spy = jest
      .spyOn(fs, "existsSync")
      .mockImplementation((p) => !String(p).endsWith("forge/provenance.json") && real(p));
    try {
      const paths = rules(checkBuilding(input), "provenance").map((e) => e.path);
      expect(paths).toContain("content/village/buildings/forge/rough.jour.webp");
      expect(paths).toContain("content/village/buildings/forge/mythic.nuit.webp");
    } finally {
      spy.mockRestore();
    }
  });
});

const rules = (errors: BuildingError[], rule: string) => errors.filter((e) => e.rule === rule);

const forgeExceptions = MASK_EXCEPTIONS.filter((e) => e.code === "forge");

describe("the forge against its own rules", () => {
  test("the test's own reading of the art is sound", () => {
    expect(CANVAS).toEqual([896, 1152]);
    for (const s of STAGES) expect(maskOf(s).bits.length).toBeGreaterThan(1000);
    // 12346965d repainted the archery range's mythic and dropped the point its line named: the list shrank to 3
    expect(MASK_EXCEPTIONS).toHaveLength(3);
  });

  test("the forge passes every rule", () => {
    const i = inputs();
    expect((i.building as Building).id).toBe("forge");
    // The forge has no mask exception, so nothing is excused.
    expect(checkBuilding(i)).toEqual([]);
  });

  test("the exception list holds nothing for the forge, and every line names a real code", () => {
    expect(forgeExceptions).toEqual([]);
    for (const e of MASK_EXCEPTIONS) expect(buildingCodes).toContain(e.code);
  });

  test("every exception for the forge still fails (shrink only)", () => {
    const i = inputs();
    const mask = rules(checkBuilding(i), "mask");
    // Reaching here with an empty list proves nothing: the forge's own run must have worked.
    expect((i.building as Building).lights.length).toBeGreaterThan(0);
    for (const e of forgeExceptions) {
      const hit = mask.some((m) => {
        const p = (i.hand as Hand).points[m.path.split(".").pop() ?? ""];
        return p?.[0] === e.at[0] && p?.[1] === e.at[1];
      });
      expect(hit).toBe(true);
    }
  });
});

/** The exceptions whose point lies inside the mask of their own stage: lines to delete. */
function staleExceptions(list: typeof MASK_EXCEPTIONS) {
  return list.filter((e) => {
    const stage = stageFor(e.code as BuildingCode, e.fromRank, e.fromBase ?? 0);
    const mask = masksOf(e.code).masks[stage];
    if (!mask) throw new Error(`${e.code}: no mask for ${stage}`);
    return opaque(mask, e.at[0], e.at[1]);
  });
}

describe("the mask exception list (shrink only)", () => {
  test("every line has committed content to check, observatory's magic anchor included", () => {
    expect(
      MASK_EXCEPTIONS.filter(
        (e) => !(`content/village/buildings/${e.code}/building.json` in files),
      ),
    ).toEqual([]);
    expect(MASK_EXCEPTIONS.map((e) => e.code)).toContain("observatory");
  });

  test.each(
    MASK_EXCEPTIONS.filter((e) => `content/village/buildings/${e.code}/building.json` in files).map(
      (e) => [e.code, e] as const,
    ),
  )("%s: without its line, that point is reported as a mask error", (code, entry) => {
    const base = files;
    const dir = `content/village/buildings/${code}`;
    const building = JSON.parse(base[`${dir}/building.json`] as string);
    const hand = JSON.parse(base[`${dir}/hand.json`] as string) as Hand;
    const all = [...MASK_EXCEPTIONS];
    MASK_EXCEPTIONS.splice(MASK_EXCEPTIONS.indexOf(entry), 1);
    try {
      const hits = rules(checkBuilding({ ...inputs(), building, hand }), "mask").filter((m) => {
        const p = hand.points[m.path.split(".").pop() ?? ""];
        return p?.[0] === entry.at[0] && p?.[1] === entry.at[1];
      });
      expect(hits).toHaveLength(1);
    } finally {
      MASK_EXCEPTIONS.splice(0, MASK_EXCEPTIONS.length, ...all);
    }
  });

  test("each line names a real code and a point that still misses the mask of its own stage", () => {
    for (const e of MASK_EXCEPTIONS) expect(buildingCodes).toContain(e.code);
    expect(staleExceptions(MASK_EXCEPTIONS)).toEqual([]);
  });

  test("a line whose point lies inside its own stage's mask is reported stale, not another's", () => {
    // P is on the forge's mythic silhouette (rank 10) and off its rough one (rank 1).
    const at: [number, number] = [200, 656];
    expect(opaque(maskOf("mythic"), at[0], at[1])).toBe(true);
    expect(opaque(maskOf("rough"), at[0], at[1])).toBe(false);
    const stale = { code: "forge", kind: "fire", at, fromRank: 10 };
    expect(staleExceptions([stale])).toEqual([stale]);
    expect(staleExceptions([{ ...stale, fromRank: 1 }])).toEqual([]);
  });

  // G8L-19: the forge's lights sit on lit_* points since its lights were re-placed on the night paintings (light0 and
  // light1 before); lit_grand_1 is its rank 5 fire, as light0 was
  test("the list excuses a point that would otherwise fail", () => {
    const i = inputs();
    (i.hand as Hand).points.lit_grand_1 = [0, 0];
    // The forge's effect also sits on light0 (rough stage, no kind): out of the exception's reach.
    (i.building as Building & { effects: unknown[] }).effects = [];
    expect(rules(checkBuilding(i), "mask")).toHaveLength(1);
    MASK_EXCEPTIONS.push({ code: "forge", kind: "fire", at: [0, 0], fromRank: 5 });
    try {
      expect(rules(checkBuilding(i), "mask")).toEqual([]);
    } finally {
      MASK_EXCEPTIONS.pop();
    }
  });
});

describe("rule: hand references resolve", () => {
  test("a light naming a missing point is reported", () => {
    const i = inputs();
    delete (i.hand as Hand).points.lit_solid_1;
    expect(rules(checkBuilding(i), "hand").map((e) => e.path)).toEqual(["hand.points.lit_solid_1"]);
  });

  test("an effect without from is checked against the rough mask", () => {
    // A point only an effect references: inside the grand silhouette, outside the rough one.
    const [rough, grand] = [maskOf("rough"), maskOf("grand")];
    let point: [number, number] | undefined;
    for (let y = 0; y < CANVAS[1] && !point; y += 8)
      for (let x = 0; x < CANVAS[0] && !point; x += 8)
        if (opaque(grand, x, y) && !opaque(rough, x, y)) point = [x, y];
    expect(point).toBeDefined();
    const i = inputs();
    (i.hand as Hand).points.fx = point as [number, number];
    (i.building as Building & { effects: { at: string }[] }).effects = [{ at: "hand:fx" }];
    expect(rules(checkBuilding(i), "mask").map((e) => e.path)).toEqual(["hand.points.fx"]);
  });
});

describe("rule: an effect with from is checked against that stage's mask", () => {
  test("a per-stage effect point off the mask of its stage is reported", () => {
    const i = inputs();
    (i.hand as Hand).points.effect_grand = [0, 0];
    (i.building as Building & { effects: unknown[] }).effects = [
      { at: "hand:effect_grand", from: { rank: 5 }, use: "sparks" },
    ];
    expect(rules(checkBuilding(i), "mask").map((e) => e.path)).toEqual([
      "hand.points.effect_grand",
    ]);
  });
});

describe("rule: plot and footprint lie on the island and overlap nothing", () => {
  const layout = () => JSON.parse(read("content/village/map/layout.json"));
  const decor = () => JSON.parse(read("content/village/map/decor.json"));

  test("the forge plot is accepted (the positive case is the forge passing every rule)", () => {
    expect(rules(checkBuilding(inputs()), "plot")).toEqual([]);
  });

  // G7-11: the building's cell is its entry in layout.placements; a test moves that entry.
  type Placed = LayoutData;
  const moved = (l: Placed, at: [number, number]): LayoutData => ({
    ...l,
    placements: l.placements.map((p) => (p.building === "forge" ? { ...p, at } : p)),
  });
  // The plot rule reports at the building's own entry: layout.placements.<i>.at.
  const forgeAt = (l: Placed) =>
    `layout.placements.${l.placements.findIndex((p) => p.building === "forge")}.at`;

  test("a plot off the island is reported", () => {
    const l: Placed = layout();
    const i = { ...inputs(), layout: moved(l, [-14, -14]) };
    const errs = rules(checkBuilding(i), "plot");
    expect(errs.length).toBeGreaterThan(0);
    expect(errs.map((e) => e.path)).toEqual(errs.map(() => forgeAt(l)));
  });

  test("a plot on another building's plot is reported", () => {
    const l: Placed = layout();
    const other = l.placements.find(
      (p) => p.building !== "forge" && (l.steps[p.building] ?? 99) <= (l.steps.forge ?? 0),
    );
    const i = { ...inputs(), layout: moved(l, other?.at as [number, number]) };
    const errs = rules(checkBuilding(i), "plot");
    expect(errs.map((e) => e.message).join()).toMatch(other?.building as string);
    expect(errs.map((e) => e.path)).toEqual(errs.map(() => forgeAt(l)));
  });

  test("a plot on a decor prop is reported", () => {
    const d = decor();
    const prop = d.props.find((p: { cell: number[] }) => p.cell[0] !== 12 || p.cell[1] !== 7);
    const l: Placed = layout();
    const i = { ...inputs(), layout: moved(l, prop.cell), decor: d };
    const errs = rules(checkBuilding(i), "plot");
    expect(errs.map((e) => e.message).join()).toMatch(/decor/);
    expect(errs.map((e) => e.path)).toEqual(errs.map(() => forgeAt(l)));
  });

  test("a building with no placement is a plot error at layout.placements", () => {
    const l: Placed = layout();
    const i = {
      ...inputs(),
      layout: { ...l, placements: l.placements.filter((p) => p.building !== "forge") },
    };
    expect(rules(checkBuilding(i), "plot")).toEqual([
      expect.objectContaining({ path: "layout.placements" }),
    ]);
  });

  test("a standing plot with no building.json reveals no footprint, as in the engine", () => {
    const l = layout();
    // (-8,-8) is level 9: off at level 1 unless a footprint margin brings it.
    const ghost = {
      ...l,
      placements: [...l.placements, { building: "ghost", at: [-8, -8] }],
      steps: { ...l.steps, ghost: 1 },
    };
    expect(islandAt(ghost, 1).has("-8,-8")).toBe(false);
    expect([...islandAt(ghost, 1)].sort()).toEqual([...islandAt(l, 1)].sort());
  });
});

describe("rule: id is in buildingCodes", () => {
  test("an id outside the list is reported", () => {
    const i = inputs();
    (i.building as Building).id = "anvil_house";
    expect(rules(checkBuilding(i), "id")).toHaveLength(1);
  });

  test("a codes list without the forge reports it", () => {
    const i = { ...inputs(), codes: buildingCodes.filter((c) => c !== "forge") };
    expect(rules(checkBuilding(i), "id")).toHaveLength(1);
  });
});

describe("rule: every stage the ladder reaches has an entry", () => {
  for (const missing of ["rough", "mythic"]) {
    test(`a forge without ${missing} is reported at that stage`, () => {
      const i = inputs();
      delete (i.building as Building).stages[missing];
      expect(rules(checkBuilding(i), "stage").map((e) => e.path)).toEqual([
        `building.stages.${missing}`,
      ]);
    });
  }
});

describe("rule: hand points and anchors lie inside the canvas, offsets are exempt", () => {
  test("a hand point past the right edge is reported", () => {
    const i = inputs();
    (i.hand as Hand).points.gagSlot = [CANVAS[0] + 1, 10];
    expect(rules(checkBuilding(i), "canvas").map((e) => e.path)).toEqual(["hand.points.gagSlot"]);
  });

  test("a stage anchor below the bottom edge is reported", () => {
    const i = inputs();
    (i.building as Building).stages.rough = { anchor: [448, CANVAS[1] + 1] };
    expect(rules(checkBuilding(i), "canvas").map((e) => e.path)).toEqual([
      "building.stages.rough.anchor",
    ]);
  });

  test("an offset far outside the canvas is not reported", () => {
    const i = inputs();
    (i.hand as Hand).offsets.teaserAt = [5000, -5000];
    expect((i.building as Building).stages.rough).toBeDefined();
    expect(rules(checkBuilding(i), "canvas")).toEqual([]);
  });
});

describe("rule: lights and anchors lie inside the mask of the stage they first show on", () => {
  test("a light on a transparent corner is reported", () => {
    const i = inputs();
    (i.hand as Hand).points.lit_grand_1 = [0, 0];
    expect(rules(checkBuilding(i), "mask").map((e) => e.path)).toEqual(["hand.points.lit_grand_1"]);
  });

  test("an anchor on a transparent corner is reported", () => {
    const i = inputs();
    (i.hand as Hand).points.anchor0 = [0, 0];
    expect(rules(checkBuilding(i), "mask").map((e) => e.path)).toEqual(["hand.points.anchor0"]);
  });

  test("the stage is the one buildingStageFor gives for the light's first rank", () => {
    // A point inside the legendary silhouette and outside the rough one.
    const [rough, legendary] = [maskOf("rough"), maskOf("legendary")];
    let point: [number, number] | undefined;
    for (let y = 0; y < CANVAS[1] && !point; y += 8)
      for (let x = 0; x < CANVAS[0] && !point; x += 8)
        if (opaque(legendary, x, y) && !opaque(rough, x, y)) point = [x, y];
    expect(point).toBeDefined();
    const light = (rank: number) => {
      const i = inputs();
      (i.hand as Hand).points.lit_solid_1 = point as [number, number];
      (i.building as Building).lights[1] = {
        ...(i.building as Building).lights[1],
        from: { rank },
      };
      return rules(checkBuilding(i), "mask").map((e) => e.path);
    };
    expect(light(1)).toEqual(["hand.points.lit_solid_1"]);
    expect(light(7)).toEqual([]);
  });
});

describe("rule: a caption for rough, solid and grand, and a name, in six locales", () => {
  const CAPTION = "village.iso.legende.forge";
  const drop = (tree: unknown, dotted: string) => {
    const keys = dotted.split(".");
    const last = keys.pop() as string;
    let node = tree as Tree;
    for (const k of keys) node = node[k] as Tree;
    delete node[last];
  };

  for (const stage of ["rough", "solid", "grand"]) {
    test(`a German forge without its ${stage} caption is reported`, () => {
      const i = inputs();
      drop(i.locales.de, `${CAPTION}.${stage}`);
      expect(rules(checkBuilding(i), "caption").map((e) => e.path)).toEqual([
        `locales.de.${CAPTION}.${stage}`,
      ]);
    });
  }

  test("a French forge without its name is reported", () => {
    const i = inputs();
    drop(i.locales.fr, "village.buildings.forge");
    expect(rules(checkBuilding(i), "caption").map((e) => e.path)).toEqual([
      "locales.fr.village.buildings.forge",
    ]);
  });

  test("a missing legendary or mythic caption is not an error (O2)", () => {
    const i = inputs();
    expect((i.building as Building).stages.mythic).toBeDefined();
    expect(rules(checkBuilding(i), "caption")).toEqual([]);
  });
});

describe("rule: every image the building names has a licensed provider", () => {
  const IMG = "content/village/buildings/forge/";

  test("a ledger without the rough day painting reports that image", () => {
    const i = inputs();
    delete i.ledger[`${IMG}rough.jour.webp`];
    expect(rules(checkBuilding(i), "provenance").map((e) => e.path)).toEqual([
      `${IMG}rough.jour.webp`,
    ]);
  });

  test("an entry whose provider is not licensed is reported", () => {
    const i = inputs();
    i.ledger[`${IMG}mythic.nuit.webp`] = { provider: "Elsewhere", model: "x" };
    expect(rules(checkBuilding(i), "provenance").map((e) => e.path)).toEqual([
      `${IMG}mythic.nuit.webp`,
    ]);
  });

  test("licences without a matching provider report every image", () => {
    const i = { ...inputs(), licences: { providers: { nobody: { match: "Nobody At All" } } } };
    const paths = rules(checkBuilding(i), "provenance").map((e) => e.path);
    // Five stages by day and night, and the gag and teaser elements the forge names.
    expect(paths.length).toBeGreaterThanOrEqual(10);
    expect(paths).toContain(`${IMG}grand.jour.webp`);
  });
});

describe("tools/engine/stages.ts against constants/buildingStages.ts", () => {
  // eslint-free equivalence: the node copy of rule B must agree for every code, rank and base rank.
  const { buildingStageFor } = jest.requireActual("@/constants/buildingStages");
  const { stageFor } = jest.requireActual("@/tools/engine/stages");

  test("every code, rank 0 to 10 and base 0 to 10 gives the same stage", () => {
    for (const code of buildingCodes)
      for (let rank = 0; rank <= 10; rank++)
        for (let base = 0; base <= 10; base++)
          expect(stageFor(code, rank, base)).toBe(buildingStageFor(code, rank, base, "B"));
  });
});

// G7-19, SPEC Building: points come from the blockout. masks.json holds the export's named points
// and the contact polygon; hand.json only overrides or adds; a building with no hand.json is valid.
describe("points come from the blockout", () => {
  const tentArt = masksOf("tent");
  const fixture = (p: string): unknown =>
    JSON.parse(read(`__tests__/fixtures/engine/content/${p}`));
  // The tent's rough silhouette is opaque 40 px above its anchor (iso-bld-contenu holds it).
  const chimney: [number, number] = [448, 1053];

  test("a building with no hand.json, its smoke on an exported chimney, has no error", () => {
    expect(opaque(tentArt.masks.rough as never, chimney[0], chimney[1])).toBe(true);
    const art = { ...tentArt, points: { chimney } };
    expect(checkBuilding({ building: fixture("no-hand/building.json"), art })).toEqual([]);
  });

  test("with no hand.json and no exported point, the reference is reported", () => {
    expect(
      rules(checkBuilding({ building: fixture("no-hand/building.json") }), "hand").map(
        (e) => e.path,
      ),
    ).toEqual(["hand.points.chimney"]);
  });

  test("an exported point outside the silhouette is reported under masks.points", () => {
    const art = { ...tentArt, points: { chimney: [2, 2] as [number, number] } };
    expect(
      rules(checkBuilding({ building: fixture("no-hand/building.json"), art }), "mask").map(
        (e) => e.path,
      ),
    ).toEqual(["masks.points.chimney"]);
  });

  test("hand.json overrides the exported point", () => {
    const art = { ...tentArt, points: { chimney: [2, 2] as [number, number] } };
    const hand = { offsets: {}, points: { chimney } };
    expect(checkBuilding({ building: fixture("no-hand/building.json"), hand, art })).toEqual([]);
  });

  test("masks.json may hold only the export's point names", () => {
    const art = { ...tentArt, points: { chimney, light0: chimney } };
    expect(
      rules(checkBuilding({ building: fixture("no-hand/building.json"), art }), "hand").map(
        (e) => e.path,
      ),
    ).toEqual(["masks.points.light0"]);
  });

  test("a contact under three pairs, or off the footprint, is reported", () => {
    const at = (contact: number[][]) =>
      rules(
        checkBuilding({
          building: fixture("no-hand/building.json"),
          art: { ...tentArt, points: { chimney }, contact: contact as [number, number][] },
        }),
        "canvas",
      ).map((e) => e.path);
    expect(at(tentArt.contact)).toEqual([]);
    expect(
      at([
        [1, 1],
        [2, 2],
      ]),
    ).toEqual(["masks.contact"]);
    expect(
      at([
        [1, 1],
        [2, 2],
        [-1, 3],
      ]),
    ).toEqual(["masks.contact"]);
    expect(at([[1, 1], [2, 2], [3]])).toEqual(["masks.contact"]);
    expect(
      at([
        [1, 1],
        [2, 2],
        [3, 1],
      ]),
    ).toEqual(["masks.contact"]);
  });

  test("the generator resolves the export's points, then hand.json over them", () => {
    expect(
      pointsOf(
        { points: { door: [1, 2], chimney: [3, 4] } },
        { offsets: { teaserAt: [5, 6] }, points: { chimney: [7, 8], light0: [9, 10] } },
      ),
    ).toEqual({
      offsets: { teaserAt: [5, 6] },
      points: { door: [1, 2], chimney: [7, 8], light0: [9, 10] },
    });
    expect(pointsOf({}, {})).toEqual({ offsets: {}, points: {} });
  });

  test.each(buildingCodes)(
    "%s: masks.json holds the contact polygon, its top and the export's points; building.json no measure",
    (code) => {
      const m = JSON.parse(read(`content/village/buildings/${code}/masks.json`));
      expect(m.contact.length).toBeGreaterThanOrEqual(3);
      expect(m.top).toBeGreaterThanOrEqual(0);
      // Only names the export knows, each a pair inside the canvas (none exported yet).
      for (const [name, at] of Object.entries(m.points as Record<string, number[]>)) {
        expect(name).toMatch(EXPORT_POINT);
        expect(at).toHaveLength(2);
        expect((at[0] ?? -1) >= 0 && (at[0] ?? 0) < m.canvas[0]).toBe(true);
        expect((at[1] ?? -1) >= 0 && (at[1] ?? 0) < m.canvas[1]).toBe(true);
      }
      expect(typeof m.points).toBe("object");
      expect(
        JSON.parse(files[`content/village/buildings/${code}/building.json`] as string),
      ).not.toHaveProperty("measure");
    },
  );
});

// G8L-27: the points outside the silhouette by design (smoke over a roof, a worker's feet in front, a sails hub), each
// with what must still hold; every other point stays inside.
describe("the mask rule's by-design points", () => {
  const preset = (kind: string, particle?: string) => ({ kind, ...(particle && { particle }) });
  const smoke = preset("particles", "smoke");
  const def = (code: string) => {
    const b = JSON.parse(read(`content/village/buildings/${code}/building.json`));
    return { footprint: b.footprint, scale: b.scale ?? 1, stages: b.stages };
  };
  const mask = (code: string, stage: string) => {
    const m = masksOf(code).masks[stage];
    if (!m) throw new Error(`${code}: no mask for ${stage}`);
    return m;
  };
  const beside = (p: unknown, code: string, stage: string, at: [number, number]) =>
    besideByDesign(p as never, at, mask(code, stage), def(code), stage);

  test("smoke starts over the roof: opaque straight below within the reach, not further, not beside", () => {
    expect(beside(smoke, "farm", "rough", [500, 698])).toBe(true);
    expect(beside(smoke, "heroes_hall", "solid", [540, 545])).toBe(true);
    expect(beside(smoke, "farm", "rough", [500, 698 - CHIMNEY_REACH])).toBe(false);
    expect(beside(smoke, "farm", "rough", [20, 698])).toBe(false);
    // the same point for a light is not excused
    expect(beside(preset("glow"), "farm", "rough", [500, 698])).toBe(false);
  });

  test("a worker's feet stand on the ground in front: within one cell of the front edges, never behind", () => {
    expect(beside(preset("rig"), "forge", "rough", [612, 1042])).toBe(true);
    expect(beside(preset("rig"), "training_dummy", "rough", [190, 1010])).toBe(true);
    // two cells out in front, and up on the roof (behind the footprint on the ground plane)
    expect(beside(preset("rig"), "forge", "rough", [612 + 300, 1042 + 150])).toBe(false);
    expect(beside(preset("rig"), "forge", "rough", [448, 400])).toBe(false);
    expect(beside(preset("particles", "flame"), "forge", "rough", [612, 1042])).toBe(false);
  });

  test("a sails hub stands out of the cap by at most the reach", () => {
    expect(beside(preset("rotate"), "windmill", "grand", [342, 530])).toBe(true);
    expect(beside(preset("rotate"), "windmill", "grand", [342 - 60, 530 - 60])).toBe(false);
  });

  test("the living village's buildings pass the mask rule", () => {
    for (const code of [
      "farm",
      "forge",
      "fountain",
      "heroes_hall",
      "training_dummy",
      "windmill",
      "campfire",
      "druid_grove",
    ]) {
      const building = JSON.parse(read(`content/village/buildings/${code}/building.json`));
      const hand = JSON.parse(read(`content/village/buildings/${code}/hand.json`));
      expect([code, rules(checkBuilding({ building, hand }), "mask")]).toEqual([code, []]);
    }
  });
});
