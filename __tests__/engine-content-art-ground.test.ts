/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as node from "@/content/village/generated/index.node";
import { checkArtNames as checkArtNamesErrors } from "@/tools/engine/art-check";
import { checkArtNames, groundArt } from "@/tools/engine/generate";

const ROOT = join(__dirname, "..");
const GEN = join(ROOT, "content/village/generated");
const I = "assets/images/village/iso";
const GROUPS = ["camp", "decor", "fields", "forest", "world"] as const;
type Entry = { day: Record<string, unknown>; night: Record<string, unknown>; production: boolean };
type Groups = Record<(typeof GROUPS)[number], Record<string, Entry>>;
const accessors = node as unknown as Record<`${(typeof GROUPS)[number]}Config`, () => unknown>;
const nodeGroups = Object.fromEntries(GROUPS.map((g) => [g, accessors[`${g}Config`]()])) as Groups;

const read = (f: string) => readFileSync(join(GEN, f), "utf8");
// Evaluates one `const <group> = {...} as const;` of a generated app or dev index.
function group(text: string, name: string): Record<string, Entry> {
  const start = text.indexOf(`\nconst ${name} =`) + 1;
  const next = text.slice(start + 1).search(/\n(?:export )?const /);
  const body = text
    .slice(start, next < 0 ? undefined : start + 1 + next)
    .replace(`const ${name} =`, "return")
    .replace(/as const;\s*$/, "");
  return new Function("require", body)((p: string) => p) as Record<string, Entry>;
}
const keysOf = (g: Groups[keyof Groups]) => Object.keys(g);

const PROPS = [
  "bottes_de_foin_1",
  "bottes_de_foin_2",
  "caisses_1",
  "charrette_1",
  "charrette_cassee_1",
  "chat_1",
  "cloture_1",
  "epouvantail_2",
  "etal_1",
  // G8L-82: the standards, pennants and beacons of the top levels
  "etendard_1",
  "etendard_or_1",
  "fanal_1",
  "fanion_or_1",
  "lanterne_2",
  "linge_1",
  "menhir_1",
  "menhir_2",
  "menhir_3",
  "pecheur_1",
  // the GROWTH pieces of tiers 10 to 12 (growth-map.md, cheap win 1)
  "piece_a1b",
  "piece_bourg_f_v1",
  "piece_ferme3_f_v1",
  "piece_ferme3_f_v2",
  // G8L-77 to 82: the monument is the keep's crown now (no decor piece)
  "potager_1",
  "poteau_indicateur_1",
  "poulailler_2",
  "ratelier_1",
  "ratelier_2",
  "renard_1",
  "sacs_de_grain_1",
  "sacs_de_grain_3",
  "tas_de_bois_1",
  "tonneaux_3",
];
const BLOCKOUTS = [
  "arbre_a",
  "arbre_b",
  "arbre_c",
  "bosquet_a",
  "bosquet_b",
  "rochers_a",
  "rochers_b",
];
const TERRAINS = [
  ...["00", "01", "02", "10", "11", "12", "20", "21", "22", "30", "31", "32"].flatMap((n) => [
    `terrain_${n}`,
    `terrain_${n}.t4-8`,
    `terrain_${n}.t7-12`,
  ]),
  // G8L-11: the yards under the off-island pieces, one tile per level a piece first stands
  "terrain_10.t10",
  "terrain_10.t11",
  "terrain_11.t10",
  "terrain_11.t11",
  "terrain_11.t12",
  "terrain_21.t12",
  // G8L-60 to 76: the ground grows by stages, each tile repainted where its cell is built over
  ...["10", "11", "12", "20", "21", "22"].flatMap((n) => [`terrain_${n}.t4`, `terrain_${n}.t5`]),
  "terrain_11.t3",
  "terrain_21.t3",
  "terrain_11.v9",
  "terrain_11.v11",
  "terrain_12.v11",
  "terrain_20.v10",
  "terrain_21.v8",
  "terrain_21.v10",
  "terrain_21.v11",
  "terrain_22.v8",
];

const GROUND = groundArt();

describe("ground art in the node index", () => {
  test("the five groups are exported", () => {
    for (const g of GROUPS) expect(Object.keys(nodeGroups[g] ?? {}).length).toBeGreaterThan(0);
  });

  test("decor holds the seven blockouts and every painted prop, sorted", () => {
    expect(keysOf(nodeGroups.decor)).toEqual([...BLOCKOUTS, ...PROPS].sort());
  });

  test("camp holds the five props that stand from level 1", () => {
    expect(keysOf(nodeGroups.camp)).toEqual([
      "caisses_2",
      "lanterne_1",
      "sacs_de_grain_2",
      "tas_de_bois_2",
      "tonneaux_1",
    ]);
  });

  test("forest holds the masses, the borders and the three underwood pieces", () => {
    expect(keysOf(nodeGroups.forest)).toEqual([
      "bord_coniferes",
      "bord_crete",
      "bouleaux",
      "dense",
      "feuillus",
      "melangee",
      "sousbois_1",
      "sousbois_2",
      "sousbois_3",
    ]);
  });

  test("fields holds the three crops and their bare variants", () => {
    expect(keysOf(nodeGroups.fields)).toEqual([
      "ble",
      "ble_nu",
      "labour",
      "labour_nu",
      "legumes",
      "legumes_nu",
    ]);
  });

  test("world holds every terrain tile and its baked band variant, keyed by stem", () => {
    expect(keysOf(nodeGroups.world)).toEqual([...TERRAINS].sort());
  });

  test("a blockout is one unpainted mock-up for both lights, not for production", () => {
    const layer = { key: `${I}/blockout/pieces/decor_arbre_a.webp`, w: 512, h: 768 };
    expect(nodeGroups.decor.arbre_a).toEqual({ day: layer, night: layer, production: false });
  });

  test("a painted prop has its day and night files and sizes from the header", () => {
    expect(nodeGroups.decor.charrette_1).toEqual({
      day: { key: `${I}/accessoires/charrette_1.recul.webp`, w: 240, h: 220 },
      night: { key: `${I}/accessoires/charrette_1.nuit.webp`, w: 240, h: 220 },
      production: true,
    });
  });

  test("a camp prop is painted and in production, its provenance written", () => {
    expect(nodeGroups.camp.lanterne_1).toEqual({
      day: { key: `${I}/accessoires/lanterne_1.webp`, w: 240, h: 220 },
      night: { key: `${I}/accessoires/lanterne_1.nuit.webp`, w: 240, h: 220 },
      production: true,
    });
  });

  test("a field and a forest mass read their VP8X size", () => {
    expect(nodeGroups.fields.ble).toEqual({
      day: { key: `${I}/champs/ble.webp`, w: 512, h: 384 },
      night: { key: `${I}/champs/ble.nuit.webp`, w: 512, h: 384 },
      production: true,
    });
    expect(nodeGroups.forest.feuillus).toEqual({
      day: { key: `${I}/foret/feuillus.recul.webp`, w: 448, h: 384 },
      night: { key: `${I}/foret/feuillus.nuit.webp`, w: 448, h: 384 },
      production: true,
    });
  });

  test("terrain_11 is a lossy VP8 file and still gets its size", () => {
    expect(nodeGroups.world.terrain_11).toEqual({
      day: { key: `${I}/sol/terrain_11.recul.webp`, w: 1257, h: 2124 },
      night: { key: `${I}/sol/terrain_11.nuit.webp`, w: 1257, h: 2124 },
      production: true,
    });
  });

  test("a baked band variant is keyed by its stem and holds its own files", () => {
    expect(nodeGroups.world["terrain_10.t4-8"]).toEqual({
      day: { key: `${I}/sol/terrain_10.t4-8.recul.webp`, w: 1257, h: 2124 },
      night: { key: `${I}/sol/terrain_10.t4-8.nuit.webp`, w: 1257, h: 2124 },
      production: true,
    });
  });

  test("groundArt() returns what the node index exports", () => {
    expect(GROUND).toEqual(Object.fromEntries(GROUPS.map((g) => [g, nodeGroups[g]])));
  });
});

describe("checkArtNames", () => {
  const decorJson = JSON.parse(
    readFileSync(join(ROOT, "content/village/map/decor.json"), "utf8"),
  ) as Parameters<typeof checkArtNames>[0];
  const art = (): Parameters<typeof checkArtNames>[1] => ({
    camp: { lanterne_1: {} },
    decor: { arbre_a: {}, charrette_1: {} },
    fields: {},
    forest: { feuillus: {}, bord_crete: {} },
    world: {},
  });

  test("the real decor.json names all have an entry in the real art", () => {
    expect(() => checkArtNames(decorJson, GROUND)).not.toThrow();
  });

  test("a prop in no art group throws its name", () => {
    expect(() =>
      checkArtNames(
        { edge: [], props: [{ name: "licorne_9" }], forestMasses: [], forestBorders: [] },
        art(),
      ),
    ).toThrow(`decor.props.0.name: expected a name in art.json camp | decor, found "licorne_9"`);
  });

  test("a name in the wrong group throws", () => {
    const d = { edge: [], props: [], forestMasses: [], forestBorders: [] };
    expect(() => checkArtNames({ ...d, edge: [{ name: "lanterne_1" }] }, art())).toThrow(
      `decor.edge.0.name: expected a name in art.json decor, found "lanterne_1"`,
    );
    expect(() => checkArtNames({ ...d, props: [{ name: "feuillus" }] }, art())).toThrow(
      `decor.props.0.name: expected a name in art.json camp | decor, found "feuillus"`,
    );
    expect(() => checkArtNames({ ...d, forestMasses: ["arbre_a"] }, art())).toThrow(
      `decor.forestMasses.0: expected a name in art.json forest, found "arbre_a"`,
    );
  });

  test("an edge piece, a mass and a border are looked up in decor, camp and forest", () => {
    const d = { edge: [], props: [], forestMasses: [], forestBorders: [] };
    expect(() => checkArtNames({ ...d, edge: [{ name: "arbre_z" }] }, art())).toThrow(
      `decor.edge.0.name: expected a name in art.json decor, found "arbre_z"`,
    );
    expect(() => checkArtNames({ ...d, forestMasses: ["jungle"] }, art())).toThrow(
      `decor.forestMasses.0: expected a name in art.json forest, found "jungle"`,
    );
    expect(() => checkArtNames({ ...d, forestBorders: ["bord_mer"] }, art())).toThrow(
      `decor.forestBorders.0: expected a name in art.json forest, found "bord_mer"`,
    );
    expect(() =>
      checkArtNames(
        {
          edge: [{ name: "arbre_a" }],
          props: [{ name: "lanterne_1" }, { name: "charrette_1" }],
          forestMasses: ["feuillus"],
          forestBorders: ["bord_crete"],
        },
        art(),
      ),
    ).not.toThrow();
  });
});

describe("app and dev indexes carry the ground art", () => {
  test("index.dev.ts requires every decor blockout", () => {
    const text = read("index.dev.ts");
    for (const n of BLOCKOUTS)
      expect(text).toContain(
        `require("../../../assets/images/village/iso/blockout/pieces/decor_${n}.webp")`,
      );
  });

  test("index.app.ts holds no blockout", () => {
    const app = read("index.app.ts");
    expect(app).toContain("\nconst decor =");
    expect(app).not.toContain("blockout/");
  });

  test("index.app.ts holds exactly the production entries, index.dev.ts all of them", () => {
    const app = read("index.app.ts");
    const dev = read("index.dev.ts");
    for (const g of GROUPS) {
      const all = nodeGroups[g];
      const prod = Object.keys(all).filter((k) => all[k]?.production);
      expect(Object.keys(group(app, g))).toEqual(prod);
      expect(Object.keys(group(dev, g))).toEqual(Object.keys(all));
    }
  });

  test("an app entry is the node entry with a require in place of the key", () => {
    const rel = (f: string) => `../../../${I}/${f}`;
    expect(group(read("index.app.ts"), "fields").ble).toEqual({
      day: { h: 384, src: rel("champs/ble.webp"), w: 512 },
      night: { h: 384, src: rel("champs/ble.nuit.webp"), w: 512 },
    });
  });
});

// art-check.ts returns { path into decor.json, expected: a name in art.json <groups>, found: the JSON name } per missing name, never throws.
describe("art-check checkArtNames returned errors", () => {
  const miss = (path: string, groups: string, name: string) => ({
    path,
    expected: `a name in art.json ${groups}`,
    found: JSON.stringify(name),
  });
  const art = (): Parameters<typeof checkArtNamesErrors>[1] => ({
    camp: { lanterne_1: {} },
    decor: { arbre_a: {}, charrette_1: {} },
    fields: {},
    forest: { feuillus: {}, bord_crete: {} },
    world: {},
  });
  const d = { edge: [], props: [], forestMasses: [], forestBorders: [] };

  test("the real decor.json names all have an entry in the real art", () => {
    const decorJson = JSON.parse(
      readFileSync(join(ROOT, "content/village/map/decor.json"), "utf8"),
    ) as Parameters<typeof checkArtNamesErrors>[0];
    expect(checkArtNamesErrors(decorJson, GROUND)).toEqual([]);
  });

  test("a prop in no art group is one error naming it", () => {
    expect(checkArtNamesErrors({ ...d, props: [{ name: "licorne_9" }] }, art())).toEqual([
      miss("decor.props.0.name", "camp | decor", "licorne_9"),
    ]);
  });

  test("a name in the wrong group is an error", () => {
    expect(checkArtNamesErrors({ ...d, edge: [{ name: "lanterne_1" }] }, art())).toEqual([
      miss("decor.edge.0.name", "decor", "lanterne_1"),
    ]);
    expect(checkArtNamesErrors({ ...d, props: [{ name: "feuillus" }] }, art())).toEqual([
      miss("decor.props.0.name", "camp | decor", "feuillus"),
    ]);
    expect(checkArtNamesErrors({ ...d, forestMasses: ["arbre_a"] }, art())).toEqual([
      miss("decor.forestMasses.0", "forest", "arbre_a"),
    ]);
  });

  test("edge, mass and border names are looked up in decor and forest, props in camp too", () => {
    expect(checkArtNamesErrors({ ...d, forestBorders: ["bord_mer"] }, art())).toEqual([
      miss("decor.forestBorders.0", "forest", "bord_mer"),
    ]);
    expect(
      checkArtNamesErrors(
        {
          edge: [{ name: "arbre_a" }],
          props: [{ name: "lanterne_1" }, { name: "charrette_1" }],
          forestMasses: ["feuillus"],
          forestBorders: ["bord_crete"],
        },
        art(),
      ),
    ).toEqual([]);
  });

  test("several missing names are all returned, in edge, props, forest order", () => {
    expect(
      checkArtNamesErrors(
        {
          edge: [{ name: "e1" }],
          props: [{ name: "p1" }],
          forestMasses: ["m1"],
          forestBorders: [],
        },
        art(),
      ),
    ).toEqual([
      miss("decor.edge.0.name", "decor", "e1"),
      miss("decor.props.0.name", "camp | decor", "p1"),
      miss("decor.forestMasses.0", "forest", "m1"),
    ]);
  });
});
