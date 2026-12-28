/**
 * @jest-environment node
 */
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, posix, relative } from "node:path";
import * as content from "@/content/village/generated/index.node";
import { slotParts } from "@/src/engine/scene/slots";
import {
  blockoutsOf,
  generateAppIndex,
  generateDevIndex,
  imageFingerprint,
  legacyImages,
  stageArt,
} from "@/tools/engine/generate-app";

const APP_TEXT = generateAppIndex();
const DEV_TEXT = generateDevIndex();
const ROOT = join(__dirname, "..");
const GEN = join(ROOT, "content/village/generated");
const B = join(ROOT, "content/village/buildings");

type Stage = { visual: string; anchor: [number, number]; status: string; production: boolean };
const img = (key: string, w: number, h: number) => ({ key, w, h });
const stages: Record<string, Stage> = {
  rough: { visual: "rough", anchor: [1, 2], status: "judged", production: true },
  solid: { visual: "solid", anchor: [3, 4], status: "draft", production: true },
  grand: { visual: "grand", anchor: [5, 6], status: "judged", production: false },
};
const images = {
  rough: { day: img("r.jour.webp", 10, 20), night: img("r.nuit.webp", 10, 20) },
  solid: { day: img("s.jour.webp", 11, 21), night: img("s.nuit.webp", 11, 21) },
  grand: { day: img("g.jour.webp", 12, 22), night: img("g.nuit.webp", 12, 22) },
};
const art = (v: keyof typeof images, anchor: [number, number]) => ({
  day: { ...images[v].day, anchor },
  night: { ...images[v].night, anchor },
});
const blockout = { key: "blockout/x.nuit.webp", w: 7, h: 8, anchor: [9, 10] as [number, number] };

describe("blockoutsOf", () => {
  test("reads the night mock-up of each asked stage, size and anchor from its sidecar", () => {
    const dir = "assets/images/village/iso/blockout/archery_range";
    const meta = JSON.parse(readFileSync(join(ROOT, dir, "rough.nuit.json"), "utf8")) as {
      size: [number, number];
      anchor: [number, number];
    };
    expect(blockoutsOf("archery_range", ["rough", "mythic"])).toEqual({
      rough: {
        key: `${dir}/rough.nuit.webp`,
        w: meta.size[0],
        h: meta.size[1],
        anchor: meta.anchor,
      },
    });
    expect(readFileSync(join(ROOT, dir, "rough.nuit.webp")).length).toBeGreaterThan(0);
  });
});

describe("stageArt", () => {
  test("app keeps only judged and production stages", () => {
    expect(stageArt(stages, images, "app", ["rough", "solid", "grand"], {})).toEqual({
      rough: art("rough", [1, 2]),
    });
  });

  test("dev keeps every stage entry and fills a reached stage without entry from its blockout", () => {
    expect(
      stageArt(stages, images, "dev", ["rough", "legendary", "mythic"], { legendary: blockout }),
    ).toEqual({
      rough: art("rough", [1, 2]),
      solid: art("solid", [3, 4]),
      grand: art("grand", [5, 6]),
      legendary: { day: blockout, night: blockout },
    });
  });

  test("blockouts are never used in app mode", () => {
    expect(stageArt({}, {}, "app", ["legendary"], { legendary: blockout })).toEqual({});
  });
});

type Shipped = Record<string, Record<string, Record<"day" | "night", Record<string, unknown>>>>;
function evaluate(text: string) {
  const requires: string[] = [];
  const from = text.indexOf("\nconst buildings =") + 1;
  const next = text.slice(from).search(/\n(?:export )?const (?!buildings\b)/);
  const body = text
    .slice(from, next < 0 ? undefined : from + next + 1)
    .replace("const buildings =", "return")
    .replace(/as const;\s*$/, "");
  const buildings = new Function("require", body)((p: string) => {
    requires.push(p);
    return p;
  }) as Shipped;
  return { buildings, requires };
}
const requireArgs = (text: string) => [...text.matchAll(/require\(([^)]*)\)/g)].map((m) => m[1]);
const json = (id: string) =>
  JSON.parse(readFileSync(join(B, id, "building.json"), "utf8")) as {
    stages: Record<string, Stage>;
  };
const ids = () => readdirSync(B).sort();

describe("generated app and dev index text", () => {
  test("both start with a comment line, hold buildings as a const and export it under art", () => {
    for (const text of [APP_TEXT, DEV_TEXT]) {
      expect(text.startsWith("//")).toBe(true);
      expect(text).toContain("\nconst buildings = {");
      expect(text).toContain("\nexport const art = {");
      expect(text).toMatch(/as const;\s*$/);
    }
  });

  // G8L-19 to 25b and G8L-24: the effect sheets, the rig parts and the ritual's paintings are app art too
  test("the app index never mentions a blockout and requires building paintings and skirt patches only", () => {
    const text = APP_TEXT;
    expect(text).not.toContain("blockout/");
    for (const arg of requireArgs(text))
      expect(arg).toMatch(
        /^"(\.\/skirts\/[0-9a-f]{16}\.webp|\.\/lit\/[a-z_]+\/[a-z_0-9]+\.(jour|nuit)\.webp|\.\.\/buildings\/[a-z_]+\/[a-z_/0-9]+\.(jour|nuit)\.webp|\.\.\/\.\.\/\.\.\/assets\/images\/village\/iso\/(accessoires|creatures|foret|champs|sol|rempart|pieces|repos|gags|effects|rigs|rituel|marche)\/[a-z_0-9.-]+\.webp)"$/,
      );
  });

  test("every require argument is a string literal naming an existing file", () => {
    for (const text of [APP_TEXT, DEV_TEXT]) {
      for (const arg of requireArgs(text)) {
        expect(arg).toMatch(/^"[^"]+"$/);
        const rel = JSON.parse(arg as string) as string;
        expect({ rel, exists: readFileSync(join(GEN, rel)).length > 0 }).toEqual({
          rel,
          exists: true,
        });
      }
    }
  });

  test("every require path of the app index is in the dev index", () => {
    const dev = new Set(requireArgs(DEV_TEXT));
    expect(requireArgs(APP_TEXT).filter((a) => !dev.has(a))).toEqual([]);
  });

  test("the app (building, stage) set is exactly the judged and production stages of the JSON", () => {
    const expected = ids().flatMap((id) =>
      Object.entries(json(id).stages)
        .filter(([, s]) => s.status === "judged" && s.production)
        .map(([stage]) => `${id}/${stage}`),
    );
    // G8L-35, G8L-48: a crown (the keep's, the monument's) is drawn as a stage is, and ships with the app
    const crowns = ids().flatMap(
      (id) =>
        (
          JSON.parse(readFileSync(join(B, id, "building.json"), "utf8")) as {
            crowns?: { visual: string }[];
          }
        ).crowns?.map((c) => `${id}/${c.visual}`) ?? [],
    );
    expected.push(...crowns);
    const { buildings } = evaluate(APP_TEXT);
    const actual = Object.entries(buildings).flatMap(([id, st]) =>
      Object.keys(st).map((stage) => `${id}/${stage}`),
    );
    expect(actual.sort()).toEqual(expected.sort());
  });

  test("keys are sorted", () => {
    for (const text of [APP_TEXT, DEV_TEXT]) {
      const { buildings } = evaluate(text);
      expect(Object.keys(buildings)).toEqual([...Object.keys(buildings)].sort());
      for (const st of Object.values(buildings))
        expect(Object.keys(st)).toEqual([...Object.keys(st)].sort());
    }
  });

  test("dev holds every stage entry of every building, day and night, with w, h and anchor", () => {
    const { buildings } = evaluate(DEV_TEXT);
    for (const id of ids()) {
      for (const [stage, s] of Object.entries(json(id).stages)) {
        const got = buildings[id]?.[stage];
        for (const light of ["day", "night"] as const) {
          const side = got?.[light];
          expect({ id, stage, light, anchor: side?.anchor }).toEqual({
            id,
            stage,
            light,
            anchor: s.anchor,
          });
          expect(typeof side?.src).toBe("string");
          expect(side?.src).toContain(
            `${id}/${s.visual}.${light === "day" ? "jour" : "nuit"}.webp`,
          );
          expect(side?.w).toBeGreaterThan(0);
          expect(side?.h).toBeGreaterThan(0);
        }
      }
    }
  });
});

describe("knip entries", () => {
  // d46239ee4: knip finds index.dev.ts by itself (the tests import it), so its entry was dropped as redundant
  test("knip.json lists the app art index as an entry", () => {
    const { entry } = JSON.parse(readFileSync(join(ROOT, "knip.json"), "utf8")) as {
      entry: string[];
    };
    expect(entry).toEqual(expect.arrayContaining(["content/village/generated/index.app.ts"]));
  });
});

describe("imageFingerprint", () => {
  let dir = "";
  let a = "";
  let b = "";
  const rel = (name: string) => relative(ROOT, join(dir, name));
  beforeAll(() => {
    const cache = join(ROOT, ".cache");
    mkdirSync(cache, { recursive: true });
    dir = mkdtempSync(join(cache, "fp-"));
    a = rel("a.webp");
    b = rel("b.webp");
    writeFileSync(join(dir, "a.webp"), "one");
    writeFileSync(join(dir, "b.webp"), "two");
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  test("is 16 hex characters", () => {
    expect(imageFingerprint([a, b])).toMatch(/^[0-9a-f]{16}$/);
  });

  test("is the same for any order and duplicates of the same paths", () => {
    const f = imageFingerprint([a, b]);
    expect(f).toMatch(/^[0-9a-f]{16}$/);
    expect(imageFingerprint([b, a, b])).toBe(f);
  });

  test("changes when a file's bytes change", () => {
    const before = imageFingerprint([a, b]);
    writeFileSync(join(dir, "a.webp"), "other bytes");
    const after = imageFingerprint([a, b]);
    writeFileSync(join(dir, "a.webp"), "one");
    expect(before).toMatch(/^[0-9a-f]{16}$/);
    expect(after).toMatch(/^[0-9a-f]{16}$/);
    expect(after).not.toBe(before);
  });

  test("gives different fingerprints to the same bytes under two file names", () => {
    writeFileSync(join(dir, "same1.webp"), "bytes");
    writeFileSync(join(dir, "same2.webp"), "bytes");
    expect(imageFingerprint([rel("same1.webp")])).not.toBe(imageFingerprint([rel("same2.webp")]));
  });

  test("path and bytes cannot be shifted across the boundary to collide", () => {
    mkdirSync(join(dir, "x"), { recursive: true });
    writeFileSync(join(dir, "x/ab"), "c");
    writeFileSync(join(dir, "x/a"), "bc");
    expect(imageFingerprint([rel("x/ab")])).not.toBe(imageFingerprint([rel("x/a")]));
  });

  test("changes when the path list changes", () => {
    const both = imageFingerprint([a, b]);
    expect(both).toMatch(/^[0-9a-f]{16}$/);
    expect(imageFingerprint([a])).not.toBe(both);
  });
});

describe("generated fingerprint", () => {
  const paths = (text: string) =>
    requireArgs(text).map((arg) => relative(ROOT, join(GEN, JSON.parse(arg as string))));

  test("both indexes export the fingerprint of the images they require plus the legacy images", () => {
    for (const text of [APP_TEXT, DEV_TEXT]) {
      const expected = imageFingerprint([...paths(text), ...legacyImages()]);
      expect(expected).toMatch(/^[0-9a-f]{16}$/);
      expect(text).toContain(`export const imageFingerprint = "${expected}";`);
      expect(text.indexOf("export const imageFingerprint")).toBeLessThan(
        text.indexOf("\nconst buildings ="),
      );
    }
  });
});

describe("legacyImages", () => {
  test("lists every webp and png of the legacy folders, sorted, repo-relative", () => {
    const list = legacyImages();
    expect(list).toContain("components/village/iso/mondeTuiles/dense.webp");
    expect(list).toEqual([...list].sort());
    expect(list.filter((p) => !/\.(webp|png)$/.test(p))).toEqual([]);
  });
});

// ---- art.buildingParts (R-22): the element images slotParts can return, beside the stages of art.buildings

describe("art.buildingParts", () => {
  type Parts = Record<
    string,
    Record<string, Record<"day" | "night", { src: string; w: number; h: number }>>
  >;
  function partsOf(text: string): Parts {
    const from = text.indexOf("\nconst buildingParts =") + 1;
    if (from === 0) return {};
    const next = text.slice(from).search(/\n(?:export )?const (?!buildingParts\b)/);
    const body = text
      .slice(from, next < 0 ? undefined : from + next + 1)
      .replace("const buildingParts =", "return")
      .replace(/as const;\s*$/, "");
    return new Function("require", body)((p: string) => p) as Parts;
  }
  type Node = {
    images: Record<
      string,
      Record<"day" | "night", { key: string; w: number; h: number }> | undefined
    >;
    stages: Record<string, { visual: string }>;
  };
  const node = (id: string) => content.buildingOf(id) as unknown as Node;
  const RANKS = Array.from({ length: 12 }, (_, i) => i + 1);
  const BASES = Array.from({ length: 13 }, (_, i) => i);
  const STATES = RANKS.flatMap((rank) =>
    BASES.flatMap((base) =>
      [false, true].flatMap((night) =>
        [null, "x"].flatMap((season) =>
          [false, true].map((site) => ({ rank, base, night, season, site })),
        ),
      ),
    ),
  );
  // every visual slotParts returns for this building at some rank, base, light, season and site state
  function reachable(id: string): Set<string> {
    const def = content.buildingOf(id);
    return new Set(
      Object.entries(def.stages).flatMap(([stage, st]) =>
        STATES.flatMap((ctx) =>
          slotParts(def, stage, st.visual, ctx, content.effectsConfig()).map((p) => p.visual),
        ),
      ),
    );
  }
  const relPath = (key: string) => posix.relative("content/village/generated", key);
  const shipped = (v: Node["images"][string]) => {
    assert(v);
    return {
      day: { src: relPath(v.day.key), w: v.day.w, h: v.day.h },
      night: { src: relPath(v.night.key), w: v.night.w, h: v.night.h },
    };
  };

  test("dev: well gag_1 is there with the node config's day and night size and its relative path", () => {
    const im = node("well").images["elements/gag_1"];
    expect(shipped(im).day).toMatchObject({ w: 150, h: 88 });
    expect(partsOf(DEV_TEXT).well?.["elements/gag_1"]).toEqual(shipped(im));
  });

  test("dev: each building with stage art lists exactly the non-stage images some rank can show, and no other building is listed", () => {
    const stageArt = evaluate(DEV_TEXT).buildings;
    const parts = partsOf(DEV_TEXT);
    // a building with crowns only (the keep, the monument) has no stage visual to pair parts with
    const staged = Object.keys(stageArt).filter((id) => Object.keys(node(id).stages).length > 0);
    expect(Object.keys(parts).sort()).toEqual(staged.sort());
    for (const id of Object.keys(stageArt)) {
      const n = node(id);
      const stages = new Set(Object.values(n.stages).map((s) => s.visual));
      const want = [...reachable(id)]
        .filter((v) => !stages.has(v) && n.images[v]?.day && n.images[v]?.night)
        .sort();
      expect({ id, keys: Object.keys(parts[id] ?? {}).sort() }).toEqual({ id, keys: want });
      for (const v of want) expect(parts[id]?.[v]).toEqual(shipped(n.images[v]));
    }
    expect(Object.keys(parts).length).toBeGreaterThan(10);
  });

  // G8L-19, G8L-27: the windmill's sails turn (rotate effects naming them), so they are parts now
  test("dev: the windmill's turning sails_* are parts, and no stage visual is a key", () => {
    const parts = partsOf(DEV_TEXT);
    const sails = (o: object) => Object.keys(o).filter((k) => k.startsWith("elements/sails_"));
    expect(sails(node("windmill").images)).not.toEqual([]);
    // the mythic mill's sails turn too since PR4
    expect(sails(parts.windmill ?? {}).sort()).toEqual([
      "elements/sails_grand",
      "elements/sails_legendary",
      "elements/sails_mythic",
      "elements/sails_rough",
      "elements/sails_solid",
    ]);
    expect(Object.keys(parts)).toContain("windmill");
    for (const [id, v] of Object.entries(parts))
      for (const s of Object.values(node(id).stages))
        expect(Object.keys(v)).not.toContain(s.visual);
  });

  test("app and dev: art.buildings holds stages only, and buildingParts lists only buildings with stage art in that index", () => {
    for (const text of [APP_TEXT, DEV_TEXT]) {
      const stageArt = evaluate(text).buildings;
      for (const stages of Object.values(stageArt))
        expect(Object.keys(stages).filter((k) => k.startsWith("elements/"))).toEqual([]);
      expect(text).toContain("\nconst buildingParts = ");
      expect(text).toMatch(/export const art = \{[^}]*\bbuildingParts\b/);
      expect(Object.keys(partsOf(text)).filter((id) => !(id in stageArt))).toEqual([]);
    }
  });
});

// 3.0.0 shipped with every painted building but the campfire marked production: false, so the
// published village drew empty plots; the dev and `.perf` builds read index.dev and never showed it.
describe("published art", () => {
  test("the app index requires every image the dev index does, but the mock-ups and the art without provenance", () => {
    const requires = (text: string) =>
      new Set([...text.matchAll(/require\("([^"]+)"\)/g)].map((m) => m[1]));
    const app = requires(APP_TEXT);
    const devOnly = [...requires(DEV_TEXT)].filter((r) => r !== undefined && !app.has(r));
    // mouse sheet: no provenance entry yet (`npm run engine -- assets`)
    expect(
      devOnly.filter((r) => !r?.includes("/blockout/") && !/mouse_bande/.test(r ?? "")),
    ).toEqual([]);
  });
});
