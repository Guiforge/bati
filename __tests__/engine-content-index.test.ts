/**
 * @jest-environment node
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ACTOR_HOMES, ACTOR_IDS, type ActorId } from "@/content/village/generated/cast";
import type { BuildingCode } from "@/db/schema";
import { plotsOf } from "@/tools/engine/places-check";
import { reachedStages, STAGES } from "@/tools/engine/stages";

const KINDS = ["ambiances", "decor", "dressing", "layout", "places", "quality", "roads", "water"];
// require inside the body: the suite still loads while the generated file is missing.
const loadMap = () =>
  (
    require("../content/village/generated/index.node") as {
      mapAt: (level: number) => Record<string, unknown>;
    }
  ).mapAt(12);

describe("generated index data", () => {
  test("map.<kind> deep-equals the JSON of every map file", () => {
    const map = loadMap();
    expect(Object.keys(map)).toEqual(KINDS);
    for (const k of KINDS) {
      const json = JSON.parse(
        readFileSync(join(__dirname, `../content/village/map/${k}.json`), "utf8"),
      ) as unknown;
      // the generator rebuilds today's shape: `plots` for placements, no `seats` in places (G7-12 changes it)
      const { placements, ...layout } = json as { placements?: never };
      const { seats: _seats, ...places } = json as { seats?: unknown };
      const want =
        k === "layout"
          ? { ...layout, plots: plotsOf({ placements: placements ?? [] }) }
          : k === "places"
            ? places
            : json;
      expect(map[k]).toEqual(want);
    }
  });

  test("map.layout is layout.json", () => {
    const layout = JSON.parse(
      readFileSync(join(__dirname, "../content/village/map/layout.json"), "utf8"),
    ) as { size: number };
    expect(layout.size).toBe(29);
    const { placements, ...rest } = layout as unknown as { placements: never[] };
    expect(loadMap().layout).toEqual({ ...rest, plots: plotsOf({ placements }) });
  });
});

// biome-ignore lint/suspicious/noExplicitAny: generated content is walked untyped on purpose
type Rec = any;
const C = (p: string) => join(__dirname, "../content/village", p);
const json = (p: string) => JSON.parse(readFileSync(C(p), "utf8")) as unknown;
const load = (): Rec => {
  const m = require("../content/village/generated/index.node");
  // the actor-side kinds are lazy accessors now, read whole here
  return {
    ...m,
    map: m.mapAt(12),
    ...Object.fromEntries(
      ["actors", "styles", "trade", "inhabitants", "life", "effects", "families"].map((k) => [
        k,
        m[`${k}Config`](),
      ]),
    ),
  };
};
const ids = (dir: string, ext = ".json") =>
  readdirSync(C(dir))
    .filter((f) => f.endsWith(ext))
    .map((f) => f.slice(0, -ext.length))
    .sort();
const sorted = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(sorted)
    : v && typeof v === "object"
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, sorted((v as Record<string, unknown>)[k])]),
        )
      : v;
const webps = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? webps(join(dir, e.name))
      : e.name.endsWith(".webp")
        ? [join(dir, e.name)]
        : [],
  );

describe("generated index, other content kinds", () => {
  test("actors holds every actor file but styles, and styles is styles.json", () => {
    const m = load();
    const actorIds = ids("actors").filter((i) => i !== "styles");
    expect(Object.keys(m.actors).sort()).toEqual(actorIds);
    for (const id of actorIds) expect(m.actors[id]).toEqual(json(`actors/${id}.json`));
    expect(m.styles).toEqual(json("actors/styles.json"));
  });

  test("trade, effects, families and inhabitants are their JSON files", () => {
    const m = load();
    expect(m.trade).toEqual(json("behaviours/trade.json"));
    expect(m.effects).toEqual(json("effects/presets.json"));
    expect(m.families).toEqual(json("effects/families.json"));
    const inh = json("placements/inhabitants.json") as { stories: { id: string }[] };
    const { seats = {} } = json("map/places.json") as { seats?: Record<string, unknown> };
    expect(m.inhabitants).toEqual({
      ...inh,
      stories: inh.stories.map((s) => ({ ...s, seats: seats[s.id] ?? [] })),
    });
  });

  test("life is a record of life/<id>.json", () => {
    const m = load();
    expect(Object.keys(m.life).sort()).toEqual(ids("life"));
    for (const id of ids("life")) expect(m.life[id]).toEqual(json(`life/${id}.json`));
  });

  test("every generated object has its keys sorted", () => {
    const m = load();
    for (const k of [
      "map",
      "actors",
      "buildings",
      "effects",
      "families",
      "inhabitants",
      "life",
      "styles",
      "trade",
    ]) {
      expect(m[k]).toBeDefined();
      expect(JSON.stringify(m[k])).toBe(JSON.stringify(sorted(m[k])));
    }
  });
});

describe("generated index, buildings", () => {
  test("buildings.forge keeps building.json data and images carry the webp size", () => {
    const f = load().buildings.forge;
    const full = load().buildingOf("forge");
    expect(full.id).toBe("forge");
    expect(full.stages).toEqual(
      (json("buildings/forge/building.json") as { stages: unknown }).stages,
    );
    expect(f.images.grand.day).toEqual({
      key: "content/village/generated/lit/forge/grand.jour.webp",
      w: 896,
      h: 1152,
    });
    expect(f.images["elements/gag_2"].night).toEqual({
      key: "content/village/buildings/forge/elements/gag_2.nuit.webp",
      w: 150,
      h: 115,
    });
  });

  test("every stage visual has day and night, every key exists, and no webp is left out", () => {
    const b: Rec = load().buildings;
    let entries = 0;
    for (const [code, def] of Object.entries<Rec>(b)) {
      for (const s of Object.values<Rec>(load().buildingOf(code).stages)) {
        expect({
          code,
          visual: s.visual,
          day: !!def.images[s.visual]?.day,
          night: !!def.images[s.visual]?.night,
        }).toEqual({ code, visual: s.visual, day: true, night: true });
      }
      for (const img of Object.values<Rec>(def.images)) {
        entries++;
        for (const l of [img.day, img.night])
          expect({ key: l.key, ok: existsSync(join(__dirname, "..", l.key)) }).toEqual({
            key: l.key,
            ok: true,
          });
      }
    }
    expect(entries * 2).toBe(webps(C("buildings")).length);
  });

  test("ladders: forge ten-rank, dragon_lair deed, watchtower tier-3 upgrade with base", () => {
    const b = Object.fromEntries(
      load().buildingIds.map((id: string) => [id, load().buildingOf(id)]),
    );
    expect(b.forge.ladder).toEqual([
      { stage: "rough", from: { rank: 1 } },
      { stage: "solid", from: { rank: 3 } },
      { stage: "grand", from: { rank: 5 } },
      { stage: "legendary", from: { rank: 7 } },
      { stage: "mythic", from: { rank: 9 } },
    ]);
    expect(b.dragon_lair.ladder).toEqual([
      { stage: "rough", from: { rank: 1 } },
      { stage: "solid", from: { rank: 3 } },
      { stage: "grand", from: { rank: 4 } },
      { stage: "mythic", from: { rank: 5 } },
    ]);
    expect(b.watchtower.ladder).toEqual([
      { stage: "rough", from: { rank: 1 } },
      { stage: "solid", from: { rank: 2 } },
      { stage: "grand", from: { rank: 3 } },
      { stage: "legendary", from: { rank: 3, base: 7 } },
      { stage: "mythic", from: { rank: 3, base: 9 } },
    ]);
  });

  test("every building's ladder stages equal reachedStages and each has a stage entry", () => {
    for (const code of load().buildingIds as string[]) {
      const def: Rec = load().buildingOf(code);
      const stages = def.ladder.map((l: { stage: string }) => l.stage);
      expect({ code, stages }).toEqual({ code, stages: reachedStages(code as BuildingCode) });
      for (const s of stages)
        expect({ code, s, has: s in def.stages }).toEqual({ code, s, has: true });
      expect(stages.every((s: string) => (STAGES as readonly string[]).includes(s))).toBe(true);
    }
  });
});

describe("generated cast", () => {
  // G8L-27: an extra (`lines: null`, the nine painted figures of G8L-19b) is an actor file but no villager of the app
  const files = ids("actors").filter((i) => i !== "styles");
  const extras = files.filter(
    (id) => (json(`actors/${id}.json`) as { lines: string | null }).lines === null,
  );
  const actorIds = files.filter((id) => !extras.includes(id));

  test("the extras are the nine painted figures, silent", () => {
    expect(extras).toEqual([
      "acolyte",
      "apprentice",
      "gleaner",
      "guard",
      "mason",
      "miller",
      "pilgrim",
      "porter",
      "squire",
    ]);
  });

  test("ACTOR_IDS is the sorted ids of the actor files", () => {
    expect([...ACTOR_IDS]).toEqual(actorIds);
    expect(actorIds).toEqual([
      "champion",
      "farmer",
      "herbalist",
      "minstrel",
      "sage",
      "smith",
      "watcher",
    ]);
  });

  test("ACTOR_HOMES[id] is the home of each actor file", () => {
    const homes = Object.fromEntries(
      actorIds.map((id) => [id, (json(`actors/${id}.json`) as { home: string }).home]),
    );
    // Compiles only while ACTOR_HOMES has one entry per ActorId.
    const typed: Record<ActorId, string> = ACTOR_HOMES;
    expect(typed).toEqual(homes);
    expect(ACTOR_HOMES.smith).toBe("building:forge");
  });
});
