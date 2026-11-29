/** @jest-environment node */
// The `how` lines of the last art rounds (G8L-92 to 96): each shipped file a round touched names the round and the
// script that made it, and that script is in the repo. A line left unwritten is a painting nobody can trace.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(__dirname, "..");
type Row = { how?: string };
const ledger = (rel: string): Record<string, Row> =>
  JSON.parse(readFileSync(join(ROOT, rel), "utf8")) as Record<string, Row>;
const global = ledger("scripts/provenance.json");
const ground = ledger("content/village/paint/ground/provenance.json");
const yards = ledger("content/village/paint/yards/provenance.json");
const barn = ledger("content/village/buildings/barn/provenance.json");
const armory = ledger("content/village/buildings/armory/provenance.json");

const SOL = "assets/images/village/iso/sol/";
const how = (rows: Record<string, Row>, key: string) => rows[key]?.how ?? "";
const levels = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => String(from + i).padStart(2, "0"));
const TRACK = (n: number) => `docs/architecture/engine/g8-look/tracks/g8l-${n}`;

// world92.py's tiles: every day source of the two south-west terrain tiles, and the market's east cart
const tiles = Object.keys(global).filter(
  (k) =>
    k.startsWith(SOL) &&
    /\/terrain_2[01](\.[a-z0-9-]+)?\.webp$/.test(k) &&
    !/\.(recul|nuit)\.webp$/.test(k),
);

describe("G8L-92", () => {
  test("every south-west terrain source names the forest counter-grade and its script", () => {
    expect(tiles.length).toBe(16);
    for (const k of tiles) {
      expect(how(global, k)).toContain("G8L-92");
      expect(how(global, k)).toContain(`${TRACK(92)}/world92.py`);
    }
  });

  test("the brook is grown over at 4 to 7 and dark from 8, on the terrain_21 variants that draw it", () => {
    const hidden = ["t4", "t5", "t4-8", "t7-12"].map((v) => `${SOL}terrain_21.${v}.webp`);
    const dark = ["v8", "v10", "v11"].map((v) => `${SOL}terrain_21.${v}.webp`);
    for (const k of hidden) expect(how(global, k)).toContain("grown over from the grass");
    for (const k of dark) expect(how(global, k)).toContain("dark blue reflection");
    // the others carry the forest only
    for (const k of tiles.filter((t) => ![...hidden, ...dark].includes(t)))
      expect(how(global, k)).not.toMatch(/dark blue reflection|the brook below the bridge.s basin/);
  });

  test("the market's east cart and the keep's yard are written down", () => {
    expect(how(global, `${SOL}terrain_22.v8.webp`)).toContain("cart shrunk to 0.72");
    expect(how(yards, "content/village/paint/yards/keep.webp")).toContain(`${TRACK(92)}/keep92.py`);
  });

  test("the land of 4 to 12 and its night (but 8) name land92.py", () => {
    for (const n of levels(4, 12))
      expect(how(ground, `land-l${n}.webp`)).toContain(`${TRACK(92)}/land92.py`);
    for (const n of [...levels(4, 7), ...levels(9, 12)])
      expect(how(ground, `night-l${n}.webp`)).toContain(`${TRACK(92)}/land92.py`);
    expect(how(ground, "night-l08.webp")).not.toContain("G8L-92");
    // the tournament ground and the star only where they are
    for (const n of levels(4, 8))
      expect(how(ground, `land-l${n}.webp`)).not.toContain("tournament ground now");
    for (const n of levels(9, 12))
      expect(how(ground, `land-l${n}.webp`)).toContain("tournament ground now");
    expect(how(ground, "land-l12.webp")).toContain("star square");
    expect(how(ground, "land-l11.webp")).not.toContain("star square");
    // the gravel only from 5 (earth streets before), the lawn's evening from 4
    expect(how(ground, "land-l04.webp")).not.toContain("gravel greyer");
    expect(how(ground, "land-l05.webp")).toContain("gravel greyer");
    expect(how(ground, "land-l04.webp")).toContain("light patches evened");
  });
});

describe("G8L-94 to 96", () => {
  test("the armory's grand night, the barn's mythic and the land's props and paving name their round", () => {
    expect(how(armory, "content/village/buildings/armory/grand.nuit.webp")).toContain("G8L-94");
    for (const light of ["jour", "nuit"]) {
      const text = how(barn, `content/village/buildings/barn/mythic.${light}.webp`);
      expect(text).toContain("G8L-95");
      expect(text).toContain("G8L-96");
    }
    for (const n of levels(4, 12)) expect(how(ground, `land-l${n}.webp`)).toContain("G8L-94");
    for (const n of levels(9, 12)) expect(how(ground, `land-l${n}.webp`)).toContain("tour94.py");
    for (const n of levels(10, 12)) expect(how(ground, `land-l${n}.webp`)).toContain("flags94.py");
  });
});

describe("every track script named by a round-92-to-96 line is in the repo", () => {
  const rows = [global, ground, yards, barn, armory].flatMap((r) => Object.values(r));
  const named = new Set(
    rows.flatMap((r) =>
      [
        ...(r.how ?? "").matchAll(
          /docs\/architecture\/engine\/g8-look\/tracks\/g8l-9[2-6]\/[\w.-]+\.(?:py|ts)/g,
        ),
      ].map((m) => m[0]),
    ),
  );

  test("each exists", () => {
    expect(named.size).toBeGreaterThanOrEqual(6);
    expect([...named].filter((f) => !existsSync(join(ROOT, f)))).toEqual([]);
  });

  test("the tracks hold what the lines name (a folder is not renamed away)", () => {
    for (const n of [92, 94, 95, 96])
      expect(readdirSync(join(ROOT, TRACK(n))).length).toBeGreaterThan(0);
  });
});
