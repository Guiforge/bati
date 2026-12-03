/** @jest-environment node */

import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fieldsAt } from "@/content/village/generated/fields";
import { groundAt } from "@/content/village/generated/ground";
import * as app from "@/content/village/generated/index.app";
import * as dev from "@/content/village/generated/index.dev";
import * as node from "@/content/village/generated/index.node";
import { staticOrder } from "@/content/village/generated/order";
import { shadowsOf } from "@/content/village/generated/shadows";
import { drawnStage } from "@/src/engine/scene/buildings";
import { composeScene } from "@/src/engine/scene/compose";
import type { BuildingContent, BuildingId, Content, SceneInput } from "@/src/engine/scene/types";
import { generateKindModules, KINDS_DIR } from "@/tools/engine/generate";
import { villageInput } from "@/tools/engine/scene-cmd";

const indexes = { app, dev };
const valueNames = Object.keys(node);
const load = (name: string): SceneInput =>
  JSON.parse(readFileSync(join(__dirname, "fixtures/engine/scene", name), "utf8"));
// Level 1 has no frozen fixture, so villageInput builds it; 6 and the top are the frozen ones.
const inputs: Record<number, SceneInput> = {
  1: villageInput(1, "day", null, "standard", 1),
  6: load("level-6.json"),
  12: load("every-building-max.json"),
};
const inputAt = (n: number): SceneInput => {
  const input = inputs[n];
  assert(input);
  return input;
};
const draw = (c: Content, input: SceneInput, index?: "app" | "dev") =>
  composeScene(input, c, {
    shadows: shadowsOf,
    order: staticOrder(),
    ...(index ? { index } : {}),
  });

describe("app and dev indexes carry the config", () => {
  test.each(["app", "dev"] as const)("%s exports every value name of index.node", (name) => {
    expect(valueNames.filter((k) => !(k in indexes[name]))).toEqual([]);
  });
});

describe("art tables", () => {
  test("dev exports art.buildings with a painting for every building", () => {
    expect(typeof dev.art).toBe("object");
    expect(Object.keys(dev.art.buildings).sort()).toEqual(Object.keys(node.buildings).sort());
  });

  // No ladder stage is judged and production yet; only the crowns are (G8L-35, G8L-48: the monument and the keep
  // have crowns and no stages, and generate-app marks every crown judged and production). The table holds exactly
  // the buildings with one or the other.
  test("app exports art.buildings holding exactly the buildings with a judged production stage or a crown", () => {
    const shipped = node.buildingIds
      .filter(
        (id) =>
          node.buildingOf(id).crowns.length > 0 ||
          Object.values(node.buildingOf(id).stages).some(
            (st) => st.status === "judged" && st.production,
          ),
      )
      .sort();
    expect(typeof app.art).toBe("object");
    expect(Object.keys(app.art.buildings).sort()).toEqual(shipped);
  });

  // G7-15: both app indexes carry one { src, w, h } day and night image per skirt id, required from the generated webps
  test.each(["app", "dev"] as const)(
    "%s exports art.skirts as a day and night { src, w, h } for every skirt id of skirtsConfig",
    (name) => {
      const config = (
        node as unknown as { skirtsConfig: () => Record<string, unknown> }
      ).skirtsConfig();
      const skirts = (
        indexes[name].art as unknown as {
          skirts: Record<string, Record<string, { src: unknown; w: number; h: number }>>;
        }
      ).skirts;
      expect(Object.keys(skirts).sort()).toEqual(Object.keys(config).sort());
      expect(Object.keys(skirts).length).toBeGreaterThan(0);
      // jest resolves a require()d webp to { testUri: <path> }, a device to a number: either way a webp under generated/skirts
      for (const row of Object.values(skirts))
        for (const light of ["day", "night"])
          expect([
            /generated\/skirts\/[0-9a-f]{16}\.webp/.test(JSON.stringify(row[light]?.src)),
            typeof row[light]?.w,
            typeof row[light]?.h,
          ]).toEqual([true, "number", "number"]);
    },
  );

  test("index.app's art reaches no blockout", () => {
    expect(JSON.stringify(app.art)).not.toContain("blockout");
  });
});

describe("groundRasterAt on the app indexes", () => {
  test.each(["app", "dev"] as const)("%s gives level 1 day tiles a source", (name) => {
    const x = indexes[name] as unknown as {
      groundRasterAt: (l: number, light: "day" | "night") => { tiles: { source?: unknown }[] };
    };
    expect(x.groundRasterAt(1, "day").tiles[0]?.source).toBeDefined();
  });
});

describe("lazy accessors on the app indexes", () => {
  test.each(["app", "dev"] as const)("%s re-exports them as functions", (name) => {
    const x = indexes[name];
    expect([x.shadowsOf, x.staticOrder, x.groundAt, x.fieldsAt].map((f) => typeof f)).toEqual([
      "function",
      "function",
      "function",
      "function",
    ]);
  });

  test.each(["app", "dev"] as const)("%s exports roadsAt as a function", (name) => {
    expect(typeof (indexes[name] as { roadsAt?: unknown }).roadsAt).toBe("function");
  });

  test.each(["app", "dev"] as const)("%s returns what the generated modules return", (name) => {
    const x = indexes[name] as {
      shadowsOf: typeof shadowsOf;
      staticOrder: typeof staticOrder;
      groundAt: typeof groundAt;
      fieldsAt: typeof fieldsAt;
    };
    expect(x.shadowsOf("forge")).toEqual(shadowsOf("forge"));
    expect(x.staticOrder()).toEqual(staticOrder());
    expect(x.groundAt(6)).toEqual(groundAt(6));
    expect(x.fieldsAt(6)).toEqual(fieldsAt(6));
  });

  test.each(["app", "dev"] as const)(
    "%s re-exports maskOf, which returns what the generated module returns",
    (name) => {
      const x = indexes[name] as unknown as { maskOf: (id: string) => unknown };
      const generated = require("@/content/village/generated/masks") as {
        maskOf: (id: string) => Record<string, unknown>;
      };
      expect(typeof x.maskOf).toBe("function");
      expect(Object.keys(generated.maskOf("forge")).length).toBeGreaterThan(0);
      expect(x.maskOf("forge")).toEqual(generated.maskOf("forge"));
    },
  );
});

describe("composeScene over each index", () => {
  test.each([1, 6, 12])("level %i composes the same on index.node and index.dev", (n) => {
    const scene = draw(dev, inputAt(n), "dev");
    expect(scene).toEqual(draw(node, inputAt(n), "dev"));
    expect(scene.layers.objects.filter((e) => e.kind === "building").length).toBeGreaterThan(0);
  });

  test.each([1, 6, 12])("level %i on index.app draws only judged production stages", (n) => {
    const input = inputAt(n);
    const scene = draw(app, input, "app");
    const bad = scene.layers.objects
      .filter((e) => e.kind === "building")
      .filter((e) => {
        const def = node.buildingOf(e.configId);
        if (def && Object.keys(def.stages).length === 0 && def.crowns.length > 0) return false; // crowns only
        if (e.traits.crown) return false; // a ranked building wearing its level's crown (the great fire from 10)
        const body = e.slot.find((p) => p.part === "body")?.visual;
        const rank = input.drawn[e.configId as BuildingId];
        const found = def && rank ? drawnStage(def, rank, 0, "day", "app") : undefined;
        return !(
          found &&
          found.art.status === "judged" &&
          found.art.production &&
          found.art.visual === body
        );
      })
      .map((e) => e.id);
    expect(bad).toEqual([]);
  });
});

describe("a stage that becomes judged production is drawn on index.app", () => {
  test("forge at the top draws its reached stage's visual once that stage is judged production, and none before", () => {
    const input = inputAt(12);
    const rank = input.drawn.forge;
    const forge = node.buildingOf("forge");
    assert(rank && forge);
    const reached = drawnStage(forge, rank, 0, "day", "dev");
    assert(reached);
    const bodyOf = (c: Content) =>
      draw(c, input, "app")
        .layers.objects.find((e) => e.id === "building:forge")
        ?.slot.find((p) => p.part === "body")?.visual;
    const cloned: BuildingContent = JSON.parse(JSON.stringify(forge));
    const clone: Content = {
      ...node,
      buildingOf: (id: string) => (id === "forge" ? cloned : node.buildingOf(id)),
    };
    const stage = cloned.stages[reached.stage];
    assert(stage);
    stage.status = "judged";
    stage.production = true;
    expect(bodyOf(node)).toBeUndefined();
    expect(bodyOf(clone)).toBe(reached.art.visual);
  });
});

describe("tool-only data stays out of the eager config", () => {
  test('config.ts has no "beat" and no "measure" key', () => {
    const text = readFileSync(join(__dirname, "../content/village/generated/config.ts"), "utf8");
    expect(text).not.toMatch(/"?(beat|measure)"?:/);
  });
});

describe("each index is the Content of the scene", () => {
  test("app, dev and node satisfy Content", () => {
    expect([app satisfies Content, dev satisfies Content, node satisfies Content]).toHaveLength(3);
  });
});

describe("building config leaves the eager index", () => {
  const read = (path: string) => readFileSync(join(__dirname, "..", path), "utf8");
  const eager = node as unknown as {
    buildingIds: string[];
    footprints: Record<string, [number, number]>;
  };
  const ids = [
    "archery_range",
    "armory",
    "barn",
    "campfire",
    "castle_wall",
    "champion_arena",
    "dragon_lair",
    "druid_grove",
    "farm",
    "forge",
    "fountain",
    "heroes_hall",
    "high_road",
    "keep",
    "monument",
    "observatory",
    "quarry",
    "tent",
    "training_dummy",
    "watchtower",
    "well",
    "windmill",
    "wizard_tower",
  ];
  const forgeKeys = [
    "addOns",
    "anchors",
    "banner",
    "clanMark",
    "contact",
    "crowns",
    "district",
    "effects",
    "footprint",
    "gag",
    "guardian",
    "hand",
    "id",
    "images",
    "ladder",
    "lights",
    "magic",
    "nightSprites",
    "opaque",
    "passable",
    "perch",
    "sails",
    "scale",
    "seasonDecor",
    "site",
    "sounds",
    "stages",
    "teasers",
  ];
  const forgeLadder = [
    { from: { rank: 1 }, stage: "rough" },
    { from: { rank: 3 }, stage: "solid" },
    { from: { rank: 5 }, stage: "grand" },
    { from: { rank: 7 }, stage: "legendary" },
    { from: { rank: 9 }, stage: "mythic" },
  ];
  // Today's forge images: the eager table still carries them, buildingOf must agree.
  const forgeImages = (node.buildings as unknown as Record<string, { images: unknown }>).forge
    ?.images;

  test.each([
    ["app", app.buildingOf],
    ["dev", dev.buildingOf],
    ["node", node.buildingOf],
  ])("%s buildingOf returns the full forge entry", (_name, buildingOf) => {
    expect(typeof buildingOf).toBe("function");
    const forge = buildingOf("forge");
    expect(Object.keys(forge).sort()).toEqual(forgeKeys);
    expect(forge.ladder).toEqual(forgeLadder);
    expect(forge.scale).toBe(1.25);
    expect("plot" in forge).toBe(false);
    expect(forge.footprint).toEqual([2, 2]);
    expect(forge.images).toEqual(forgeImages);
  });

  test("buildingOf gives the same object on every call and throws on an unknown id", () => {
    expect(node.buildingOf("forge")).toBe(node.buildingOf("forge"));
    // shadowsOf answers {} for an unknown id, but a building has no empty value: throw.
    expect(() => node.buildingOf("nope")).toThrow();
  });

  test("node carries buildingIds, footprints and buildings holding only images", () => {
    expect(eager.buildingIds).toEqual(ids);
    expect(eager.footprints.forge).toEqual([2, 2]);
    expect(Object.keys(eager.footprints).sort()).toEqual(ids);
    expect(Object.values(node.buildings).map((b) => Object.keys(b))).toEqual(
      ids.map(() => ["images"]),
    );
  });

  test("config.ts holds no ladder and no stages", () => {
    const text = read("content/village/generated/config.ts");
    expect(text).not.toContain("ladder:");
    expect(text).not.toContain('"stages"');
    expect(text).not.toContain("stages:");
  });

  // Quoted "./buildings/<id>" only: index.dev.ts requires images under "../buildings/<id>/", which are art, not modules.
  test("no index requires or imports a building module at the top level", () => {
    const top = /^(?:import\b|\S.*\brequire\()[^\n]*["']\.\/buildings\/[a-z_]+["']/m;
    for (const f of ["index.app", "index.dev", "index.node", "buildings/index"]) {
      expect(read(`content/village/generated/${f}.ts`)).not.toMatch(top);
    }
    const topLevel = /^(import|export)\b(?!\s+type\b).*["']\.\/[a-z_]+["']/m;
    expect(read("content/village/generated/buildings/index.ts")).not.toMatch(topLevel);
    const requires = read("content/village/generated/buildings/index.ts").match(
      /^.*require\(.*$/gm,
    );
    expect(requires?.length).toBe(ids.length);
    expect((requires ?? []).filter((l) => !l.startsWith(" "))).toEqual([]);
  });

  test("composeScene reaches buildings only through buildingOf", () => {
    const bare = { ...node, buildings: undefined } as unknown as Content;
    const ids6 = (c: Content) => draw(c, inputAt(6)).layers.objects.map((e) => e.id);
    expect(ids6(bare)).toEqual(ids6(node));
  });

  test.each([
    ["level 1 by day", () => inputAt(1)],
    ["level 1 by night", () => villageInput(1, "night", null, "standard", 1)],
    ["level 6", () => inputAt(6)],
  ])("%s loads only the buildings that are drawn", (_name, make) => {
    const asked: string[] = [];
    const spy: Content = {
      ...node,
      buildingOf: (id: string) => {
        asked.push(id);
        return node.buildingOf(id);
      },
    };
    // The app lists every ranked building in `drawn`, an unbuilt one at 0; the rankless crowned ones are never listed.
    const made = make();
    const listed = Object.fromEntries(
      node.buildingIds.filter((id) => node.buildingOf(id).ladder.length > 0).map((id) => [id, 0]),
    );
    const input = { ...made, drawn: { ...listed, ...made.drawn } } as SceneInput;
    draw(spy, input);
    const drawn = Object.entries(input.drawn)
      .filter(([, rank]) => (rank ?? 0) >= 1)
      .map(([id]) => id);
    expect(asked.length).toBeGreaterThan(0);
    // the monument and the keep carry crowns whatever the rank, so they always load
    expect(asked.filter((id) => !drawn.includes(id) && !["keep", "monument"].includes(id))).toEqual(
      [],
    );
  });
});

describe("map-side config kinds leave the eager config", () => {
  const kinds = [
    "decor",
    "camp",
    "forest",
    "fields",
    "world",
    "rampart",
    "water",
    "statue",
    "vocation",
    "earnedSlots",
  ] as const;
  const actorKinds = [
    "actors",
    "styles",
    "trade",
    "inhabitants",
    "life",
    "effects",
    "families",
    "actorSheets",
    "animalSheets",
    "effectSheets",
  ] as const;
  const root = join(__dirname, "..");
  const read = (path: string) => readFileSync(join(root, path), "utf8");
  type Accessors = Record<`${(typeof kinds)[number]}Config`, () => Record<string, unknown>>;
  const modules = { app, dev, node } as unknown as Record<string, Accessors>;
  const kindOf = (k: string): Record<string, unknown> =>
    require(`@/content/village/generated/kinds/${k}`).config;

  const cases = Object.keys(modules).flatMap((name) => kinds.map((k) => [name, k] as const));

  test.each(cases)("%s exports %sConfig as a function returning the kind's config", (name, k) => {
    const accessor = modules[name]?.[`${k}Config`];
    expect(typeof accessor).toBe("function");
    expect(accessor?.()).toEqual(kindOf(k));
  });

  test("the kind modules hold the values config.ts held", () => {
    type Loose = Record<string, Record<string, unknown> & { owner?: string }>;
    const g = (k: string) => kindOf(k) as unknown as Loose[string];
    const plinth = g("statue").plinth as Record<string, number>;
    const practices = g("vocation").practices as Record<string, unknown>;
    expect(g("rampart").owner).toBe("building:castle_wall");
    expect(plinth.legendary).toBe(1.3);
    expect(g("water").waterfalls).toEqual([]);
    expect(Object.keys(g("earnedSlots")).sort()).toEqual([
      "ages",
      "bossStatues",
      "rampartStones",
      "seasonBanners",
      "trophies",
    ]);
    expect(Object.keys(practices).sort()).toEqual([
      "calisthenics",
      "ride",
      "run",
      "strength",
      "yoga",
    ]);
  });

  test.each(cases)("%s: %sConfig returns the same object on two calls", (name, k) => {
    const accessor = modules[name]?.[`${k}Config`];
    assert(accessor);
    expect(accessor()).toBe(accessor());
  });

  test("config.ts exports none of the ten kinds and node carries no bare name", () => {
    const text = read("content/village/generated/config.ts");
    expect(kinds.filter((k) => new RegExp(`export const ${k}\\b`).test(text))).toEqual([]);
    expect(kinds.filter((k) => k in node)).toEqual([]);
  });

  test("kinds/index.ts requires each kind inside a function and imports none at the top", () => {
    const text = read(`${KINDS_DIR}/index.ts`);
    const requires = text.match(/^.*\brequire\(.*$/gm) ?? [];
    expect(requires).toHaveLength(kinds.length + actorKinds.length);
    expect(requires.filter((l) => !l.startsWith(" "))).toEqual([]);
    expect(text).not.toMatch(/^(import|export)\b(?!\s+type\b).*["']\.\/[A-Za-z]+["']/m);
    expect(
      [...kinds, ...actorKinds].filter(
        (k) => !text.includes(`export const ${k}Config`) && !text.includes(`function ${k}Config`),
      ),
    ).toEqual([]);
  });

  test("no index requires or imports a kind module at the top level", () => {
    const top = /^(?:import\b|\S.*\brequire\()[^\n]*["']\.\/kinds\/[A-Za-z]+["']/m;
    for (const f of ["index.app", "index.dev", "index.node"]) {
      const text = read(`content/village/generated/${f}.ts`);
      expect(text).not.toMatch(top);
      expect(text).toMatch(
        /export \{[^}]*decorConfig[^}]*earnedSlotsConfig[^}]*\} from "\.\/kinds"/,
      );
    }
    expect(read("components/village/engine/content.ts")).toContain("earnedSlotsConfig");
    expect(readdirSync(join(root, KINDS_DIR))).toContain("decor.ts");
  });

  test("the committed kinds folder is what the generator writes", () => {
    const want = generateKindModules();
    expect(Object.keys(want).sort()).toEqual(
      [...kinds, ...actorKinds]
        .map((k) => `${KINDS_DIR}/${k}.ts`)
        .concat(`${KINDS_DIR}/index.ts`)
        .sort(),
    );
    expect(Object.fromEntries(Object.keys(want).map((path) => [path, read(path)]))).toEqual(want);
    expect(readdirSync(join(root, KINDS_DIR)).sort()).toEqual(
      Object.keys(want)
        .map((path) => path.slice(KINDS_DIR.length + 1))
        .sort(),
    );
  });

  // Probed on the eager config before the move: a level-1 scene draws these eight, never fields, and no forest since FOREST_FROM 13 (decor.ts) returns before the config is read. World joined it with the terrain kind: the world layer reads the world group's production flag on every composition, art off or on.
  test.each(["day", "night"] as const)(
    "composing level 1 by %s loads only the kinds it draws",
    (ambiance) => {
      const log: string[] = [];
      const spy = { ...node } as Record<string, unknown>;
      for (const k of kinds) {
        const real = (node as unknown as Accessors)[`${k}Config`];
        spy[`${k}Config`] = () => {
          log.push(k);
          return real();
        };
      }
      draw(spy as unknown as Content, villageInput(1, ambiance, null, "standard", 1));
      expect([...new Set(log)].sort()).toEqual([
        "camp",
        "decor",
        "earnedSlots",
        "rampart",
        "statue",
        "vocation",
        "water",
        "world",
      ]);
    },
  );
});

describe("actor-side config kinds leave the eager config", () => {
  // biome-ignore lint/suspicious/noExplicitAny: probing JSON-shaped config by literal path
  type Loose = Record<string, any>;
  const kinds = [
    "actors",
    "styles",
    "trade",
    "inhabitants",
    "life",
    "effects",
    "families",
    "actorSheets",
    "animalSheets",
    "effectSheets",
  ] as const;
  const root = join(__dirname, "..");
  const read = (path: string) => readFileSync(join(root, path), "utf8");
  type Accessors = Record<`${(typeof kinds)[number]}Config`, () => Record<string, unknown>>;
  const modules = { app, dev, node } as unknown as Record<string, Accessors>;
  const kindOf = (k: string): Loose => require(`@/content/village/generated/kinds/${k}`).config;
  const cases = Object.keys(modules).flatMap((name) => kinds.map((k) => [name, k] as const));

  test.each(cases)("%s exports %sConfig as a function returning the kind's config", (name, k) => {
    const accessor = modules[name]?.[`${k}Config`];
    expect(typeof accessor).toBe("function");
    expect(accessor?.()).toEqual(kindOf(k));
  });

  test.each(cases)("%s: %sConfig returns the same object on two calls", (name, k) => {
    const accessor = modules[name]?.[`${k}Config`];
    assert(accessor);
    expect(accessor()).toBe(accessor());
  });

  test("the kind modules hold the values config.ts holds today", () => {
    // G8L-19b, G8L-27: and the nine silent extras
    expect(Object.keys(kindOf("actors")).sort()).toEqual([
      "acolyte",
      "apprentice",
      "champion",
      "farmer",
      "gleaner",
      "guard",
      "herbalist",
      "mason",
      "miller",
      "minstrel",
      "pilgrim",
      "porter",
      "sage",
      "smith",
      "squire",
      "watcher",
    ]);
    expect(kindOf("actors").farmer).toMatchObject({
      gesture: "dig",
      home: "building:farm",
      id: "farmer",
      lines: "villagers.farmer",
    });
    expect(Object.keys(kindOf("styles").styles).sort()).toEqual([
      "brisk",
      "chatty",
      "quick",
      "stroller",
    ]);
    expect(kindOf("styles").styles.brisk).toEqual({ pause: [600, 1400], speed: 1.7, stop: 0 });
    expect(kindOf("trade").costs).toEqual({ bridge: 1, grass: 3, road: 1 });
    expect(Object.keys(kindOf("trade")).slice(0, 4)).toEqual([
      "costs",
      "favourScale",
      "headStartMs",
      "horizonMs",
    ]);
    expect(kindOf("inhabitants").countByLevel).toEqual([3, 4, 5, 5, 6, 7, 8, 9, 10, 10, 11, 12]);
    // G8L-19 round 2: the hall's cat and the barn's hens
    expect(Object.keys(kindOf("life")).sort()).toEqual([
      "birds",
      "cat",
      "cat_hall",
      "dragon",
      "fireflies",
      "guardian_bear_adult",
      "guardian_bear_legendary",
      "guardian_bear_venerable",
      "guardian_bear_young",
      "guardian_boar_adult",
      "guardian_boar_legendary",
      "guardian_boar_venerable",
      "guardian_boar_young",
      "guardian_ermine_adult",
      "guardian_ermine_adult_ground",
      "guardian_ermine_legendary",
      "guardian_ermine_legendary_ground",
      "guardian_ermine_venerable",
      "guardian_ermine_venerable_ground",
      "guardian_ermine_young",
      "guardian_ermine_young_ground",
      "guardian_eyes",
      "guardian_horse_adult",
      "guardian_horse_adult_early",
      "guardian_horse_legendary",
      "guardian_horse_legendary_early",
      "guardian_horse_venerable",
      "guardian_horse_venerable_early",
      "guardian_horse_young",
      "guardian_horse_young_early",
      "guardian_salmon_adult",
      "guardian_salmon_legendary",
      "guardian_salmon_venerable",
      "guardian_salmon_young",
      "guardian_stag_adult",
      "guardian_stag_adult_early",
      "guardian_stag_legendary",
      "guardian_stag_legendary_early",
      "guardian_stag_venerable",
      "guardian_stag_venerable_early",
      "guardian_stag_young",
      "guardian_stag_young_early",
      "hen",
      "hen_barn",
      "mice",
    ]);
    expect(kindOf("effects")["burst.reveal"].rest).toBe(3);
    expect(kindOf("effects")["shimmer.basin"].radius).toBe(190);
    // G8L-27: the order is the priority (lite keeps water, fire, smoke, lights), the cottages' scenery before villagers
    expect(kindOf("families").always).toEqual([
      "water",
      "fire",
      "smoke",
      "lights",
      "scenery",
      "villagers",
      "animals",
      "birds",
      "wind",
    ]);
    expect(Object.keys(kindOf("families")).sort()).toEqual([
      "always",
      "families",
      "growth",
      "rotation",
      "seats",
    ]);
    expect(Object.keys(kindOf("actorSheets")).sort()).toEqual(Object.keys(kindOf("actors")).sort());
    expect(Object.keys(kindOf("animalSheets")).sort()).toEqual(Object.keys(kindOf("life")).sort());
    expect(kindOf("animalSheets").birds).toMatchObject({
      anchor: [71, 106],
      columns: 3,
      fps: 8,
      frame: [142, 106],
      frames: 3,
      day: { h: 106, key: "assets/images/village/iso/creatures/bird_bande.webp", w: 426 },
    });
    // G8L-19c, G8L-25, G8L-25b: and the painted smoke and flame sheets and the rig parts
    expect(Object.keys(kindOf("effectSheets"))).toEqual([
      "burst.reveal",
      "fx.flame",
      "fx.rig.champion.body",
      "fx.rig.champion.legs",
      "fx.rig.champion.tool",
      "fx.rig.cook.body",
      "fx.rig.cook.legs",
      "fx.rig.cook.tool",
      "fx.rig.mower.body",
      "fx.rig.mower.legs",
      "fx.rig.mower.tool",
      "fx.rig.poker.body",
      "fx.rig.poker.legs",
      "fx.rig.poker.tool",
      "fx.rig.sage.body",
      "fx.rig.sage.head",
      "fx.rig.sage.legs",
      "fx.rig.sage.tool",
      "fx.rig.smith.body",
      "fx.rig.smith.legs",
      "fx.rig.smith.tool",
      "fx.rig.soldier.body",
      "fx.rig.soldier.legs",
      "fx.rig.soldier.target",
      "fx.rig.soldier.tool",
      "fx.rig.well.body",
      "fx.rig.well.legs",
      "fx.rig.well.tool",
      "fx.rig.wrestlers.body",
      "fx.rig.wrestlers.legs",
      "fx.smoke.forge",
      "fx.smoke.wood",
    ]);
  });

  test("config.ts exports none of the ten kinds and node carries no bare name", () => {
    const text = read("content/village/generated/config.ts");
    expect(kinds.filter((k) => new RegExp(`export const ${k}\\b`).test(text))).toEqual([]);
    expect(kinds.filter((k) => k in node)).toEqual([]);
  });

  test("index.app.ts and index.dev.ts hold no eager value of the ten kinds", () => {
    for (const f of ["index.app", "index.dev"]) {
      const text = read(`content/village/generated/${f}.ts`);
      expect(kinds.filter((k) => new RegExp(`export const ${k}\\b`).test(text))).toEqual([]);
      expect(
        kinds.filter(
          (k) => !new RegExp(`export \\{[^}]*\\b${k}Config\\b[^}]*\\} from "\\./kinds"`).test(text),
        ),
      ).toEqual([]);
    }
  });

  test("content.ts names each of the ten accessors", () => {
    const text = read("components/village/engine/content.ts");
    expect(kinds.filter((k) => !text.includes(`${k}Config`))).toEqual([]);
  });

  test("no static top-level import or require from index.app.ts or kinds/index.ts reaches a kind module", () => {
    const top = /^(?:import\b|\S.*\brequire\()[^\n]*["']\.\/(?:kinds\/)?([A-Za-z]+)["']/gm;
    const files = readdirSync(join(root, KINDS_DIR));
    expect(kinds.filter((k) => !files.includes(`${k}.ts`))).toEqual([]);
    for (const f of ["content/village/generated/index.app.ts", `${KINDS_DIR}/index.ts`]) {
      const reached = [...read(f).matchAll(top)].map((m) => m[1]);
      expect(reached.filter((n) => kinds.some((k) => k === n))).toEqual([]);
    }
  });
});

describe("the map leaves the eager Content", () => {
  const root = join(__dirname, "..");
  const read = (path: string) => readFileSync(join(root, path), "utf8");
  // Reached through require in the body: the exports do not exist yet, and the typed import would not compile.
  type Meta = {
    origin: unknown;
    size: unknown;
    zoom: unknown;
    quality: unknown;
    levels: number;
  };
  type MapShape = { layout: { origin: unknown; size: unknown; zoom: unknown }; quality: unknown };
  const api = () =>
    require("@/content/village/generated/index.node") as {
      mapMeta: Meta;
      mapAt: (level: number) => MapShape;
    };

  test("mapMeta carries the map's origin, size, zoom, quality and the level count", () => {
    const { mapMeta, mapAt } = api();
    const map = mapAt(1);
    expect(mapMeta.origin).toEqual(map.layout.origin);
    expect(mapMeta.size).toEqual(map.layout.size);
    expect(mapMeta.zoom).toEqual(map.layout.zoom);
    expect(mapMeta.quality).toEqual(map.quality);
    expect(mapMeta.levels).toBe(12);
  });

  test("mapAt returns one map object for every level and throws outside them", () => {
    const { mapMeta, mapAt } = api();
    expect(mapAt(1)).toBe(mapAt(mapMeta.levels));
    expect(() => mapAt(0)).toThrow(RangeError);
    expect(() => mapAt(mapMeta.levels + 1)).toThrow(RangeError);
  });

  test("index.node exports no map value, and mapAt is on every index", () => {
    expect("map" in node).toBe(false);
    for (const x of [node, app, dev])
      expect(typeof (x as { mapAt?: unknown }).mapAt).toBe("function");
  });

  test("config.ts neither exports the map nor reaches map/data at the top level", () => {
    const text = read("content/village/generated/config.ts");
    expect(text).not.toMatch(/export const map\b/);
    expect(text).not.toMatch(/^(?:import|export)\b(?!\s+type\b)[^\n]*["']\.\/map\b/m);
    expect(text).not.toMatch(/^\S[^\n]*\brequire\([^\n]*["']\.\/map\b/m);
  });

  test("generated/map/index.ts requires its data module only inside a function", () => {
    const text = read("content/village/generated/map/index.ts");
    expect(text).not.toMatch(/^(import|export)\b(?!\s+type\b).*["']\.\/[a-z_]+["']/m);
    const requires = text.match(/^.*require\(.*$/gm);
    expect(requires?.length).toBe(1);
    expect((requires ?? []).filter((l) => !l.startsWith(" "))).toEqual([]);
  });

  test("loading index.node does not load generated/map/data, and mapAt does", () => {
    let loaded = 0;
    let atLoad = -1;
    let atCall = -1;
    jest.isolateModules(() => {
      jest.doMock(join(root, "content/village/generated/map/data"), () => {
        loaded++;
        return { map: {} };
      });
      const mod = require("@/content/village/generated/index.node");
      atLoad = loaded;
      mod.mapAt(1);
      atCall = loaded;
    });
    expect(atLoad).toBe(0);
    expect(atCall).toBe(1);
    expect(existsSync(join(root, "content/village/generated/map/data.ts"))).toBe(true);
  });
});
