/** @jest-environment node */
// The old-to-new id table of the port (SPEC.md § Ids): every legacy key of the demo map, one to one,
// to an id of the grammar that names content which exists today.
import fs from "node:fs";
import { EMPRISES_CARTE } from "@/components/village/iso/carteDemo";
import { parseEntityId } from "@/src/engine/scene/ids";
import { run } from "@/tools/engine/run";
import { validateContent } from "@/tools/engine/validate";

const FILE = "content/village/legacy-ids.json";
const FIXTURES = "__tests__/fixtures/engine/content/legacy-ids";
const json = <T>(file: string): T => JSON.parse(fs.readFileSync(file, "utf8")) as T;
const table = () => json<{ ids: Record<string, string> }>(FILE).ids;

const MAP = "content/village/map";
type Cell = readonly [number, number];
const has = (cells: readonly Cell[], c: Cell | undefined) =>
  c !== undefined && cells.some(([x, y]) => x === c[0] && y === c[1]);
const exists = (file: string) => fs.existsSync(`content/village/${file}`);

const WATER = json<{ water: Cell[]; bridges: Cell[] }>(`${MAP}/water.json`);
const LAYOUT = json<{ origin: number; rampart: Cell[]; ground: string[][] }>(`${MAP}/layout.json`);
const ART = json<{ decor: Record<string, unknown>; camp: Record<string, unknown> }>(
  `${MAP}/art.json`,
);
const DECOR = json<{ edge: { id: string }[]; props: { id: string }[] }>(`${MAP}/decor.json`);
const DECOR_IDS = new Set([...DECOR.edge, ...DECOR.props].map((p) => p.id));
const SLOTS = Math.max(
  ...json<{ countByLevel: number[] }>("content/village/placements/inhabitants.json").countByLevel,
);
const ground = (c: Cell | undefined) =>
  c && LAYOUT.ground[c[1] - LAYOUT.origin]?.[c[0] - LAYOUT.origin];

/** A decor id: one decor.json places, an island tree on a tree cell, or a camp prop on island grass. */
const decorNamed = (id: string, configId: string, cell: Cell | undefined) =>
  DECOR_IDS.has(id) ||
  (configId in ART.decor && ground(cell) === "tree") ||
  (configId in ART.camp && ground(cell) === "grass");

/** Whether a new id names content that exists: its config file, and its cell in that content. */
function names(id: string): boolean {
  const p = parseEntityId(id);
  if (p === null) return false;
  const { kind, configId, cell, part } = p;
  // Only the inhabitant slots carry a part: the placements file and the daily slot.
  if (part !== undefined)
    return (
      kind === "inhabitant" &&
      configId === "inhabitants" &&
      cell === undefined &&
      /^slot(0|[1-9]\d*)$/.test(part) &&
      Number(part.slice(4)) < SLOTS
    );
  switch (kind) {
    case "building":
      return !cell && exists(`buildings/${configId}/building.json`);
    case "wall":
      return exists(`buildings/${configId}/building.json`) && has(LAYOUT.rampart, cell);
    case "decor":
      return decorNamed(id, configId, cell);
    case "water":
      return configId === "water" && has(WATER.water, cell);
    case "bridge":
      return configId === "bridge" && has(WATER.bridges, cell);
    case "animal":
      return exists(`life/${configId}.json`) && ground(cell) === "grass";
    case "inhabitant":
      return exists(`actors/${configId}.json`) && ground(cell) === "path";
    default:
      return false;
  }
}

/** The cell the port reads for a legacy key: the one in a cell key, the corner of a wall stretch. */
function legacyCell(key: string): Cell | undefined {
  const m = /^[a-z]+:(-?\d+),(-?\d+)$/.exec(key);
  if (m) return [Number(m[1]), Number(m[2])];
  return key.startsWith("pan:") ? EMPRISES_CARTE[key]?.coin : undefined;
}

describe("legacy-ids.json", () => {
  test("its keys are exactly the legacy keys: the demo map's, then h0 to h11", () => {
    const legacy = [
      ...Object.keys(EMPRISES_CARTE),
      ...Array.from({ length: SLOTS }, (_, i) => `h${i}`),
    ].sort();
    expect(Object.keys(table()).sort()).toEqual(legacy);
    expect(SLOTS).toBe(12);
  });

  test("the table is one to one", () => {
    const values = Object.values(table());
    expect(new Set(values).size).toBe(values.length);
  });

  test("every new id is of the grammar and names existing content", () => {
    const bad = Object.entries(table()).filter(([, id]) => !names(id));
    expect(bad).toEqual([]);
  });

  test("every id keeps the cell the port reads for its legacy key", () => {
    // A building code and an h slot have no cell, so their id must carry none.
    const bad = Object.entries(table()).filter(
      ([key, id]) => parseEntityId(id)?.cell?.join() !== legacyCell(key)?.join(),
    );
    expect(bad).toEqual([]);
  });

  test("the keys are sorted, so the file is stable", () => {
    const keys = Object.keys(table());
    expect(keys).toEqual([...keys].sort());
  });

  test("each family of legacy key maps as the port reads it", () => {
    const t = table();
    expect({
      forge: t.forge,
      wall0: t["pan:0"],
      wall1: t["pan:1"],
      wall2: t["pan:2"],
      tree: t["piece:1,1"],
      water: t["piece:2,5"],
      bridge: t["piece:2,10"],
      smith: t["figurine:11,11"],
      lantern: t["figurine:7,6"],
      hen: t["animal:1,6"], // G8L-18b: the hen moved with the farm (animal:1,12 before)
      edge: t["lisiere:-12,-13"],
      h0: t.h0,
      h11: t.h11,
    }).toEqual({
      forge: "building:forge",
      wall0: "wall:castle_wall@3,16",
      wall1: "wall:castle_wall@13,16",
      wall2: "wall:castle_wall@17,12",
      tree: "decor:arbre_a@1,1",
      water: "water:water@2,5",
      bridge: "bridge:bridge@2,10",
      smith: "inhabitant:smith@11,11",
      lantern: "decor:lanterne_1@7,6",
      hen: "animal:hen@1,6",
      edge: "decor:bosquet_b@-12,-13",
      h0: "inhabitant:inhabitants/slot0",
      h11: "inhabitant:inhabitants/slot11",
    });
  });

  test("an edge piece keeps the id decor.json gives it", () => {
    const decor = json<{ edge: { cell: Cell; id: string }[] }>(`${MAP}/decor.json`);
    const t = table();
    expect(decor.edge.filter((p) => t[`lisiere:${p.cell.join(",")}`] !== p.id)).toEqual([]);
  });

  test("the schema accepts the table", () => {
    expect(validateContent("legacy-ids", json(FILE))).toEqual([]);
  });
});

describe("legacy-ids schema", () => {
  const v = (name: string) => run(["validate", `${FIXTURES}/legacy-ids.${name}.json`, "--json"]);
  const env = (path: string, expected: string, found: string | null) => ({
    code: 1,
    stdout: `${JSON.stringify({ ok: false, errors: [{ path, expected, found }] })}\n`,
    stderr: "",
  });

  test("two legacy keys on one new id fail", () => {
    expect(v("duplicate")).toEqual(
      env("legacy-ids.ids.piece:1,1", "one legacy key per new id", '"decor:arbre_a@1,1"'),
    );
  });

  test("a new id outside the grammar fails", () => {
    expect(v("bad-id")).toEqual(
      env("legacy-ids.ids.forge", "<kind>:<configId>[@gx,gy][/part]", '"forge"'),
    );
  });

  test("a key that is no legacy key shape fails", () => {
    expect(v("bad-key")).toEqual(
      env(
        "legacy-ids.ids.pan:x",
        "a legacy key: <code>, piece:x,y, figurine:x,y, animal:x,y, lisiere:x,y, pan:<index> or h<index>",
        "pan:x",
      ),
    );
  });

  test("a field beside ids fails", () => {
    expect(v("extra")).toEqual(
      env(
        "legacy-ids",
        'Unrecognized key: "note"',
        '{"ids":{"forge":"building:forge"},"note":"x"}',
      ),
    );
  });
});
