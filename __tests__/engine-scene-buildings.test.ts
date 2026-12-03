/** @jest-environment node */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as content from "@/content/village/generated/index.node";
import { project } from "@/src/engine/core/projection";
import { buildingEntities } from "@/src/engine/scene/buildings";
import { composeScene } from "@/src/engine/scene/compose";
import { round3 } from "@/src/engine/scene/round";
import type { BuildingId, Content, Entity, SceneInput } from "@/src/engine/scene/types";

const load = (name: string): SceneInput =>
  JSON.parse(readFileSync(join(__dirname, "fixtures/engine/scene", name), "utf8"));
const level6 = load("level-6.json");
const maxed = load("every-building-max.json");

type Ladder = { stage: string; from: { rank: number; base?: number } }[];
type Building = {
  footprint: [number, number];
  scale: number;
  stages: Record<
    string,
    { visual: string; anchor: [number, number]; status: string; production: boolean }
  >;
  images: Record<string, { day: { w: number; h: number }; night: { w: number; h: number } }>;
  ladder: Ladder;
};
const ids = [...content.buildingIds] as BuildingId[];
// The keep and the monument have crowns and no ladder (G8L-35, G8L-48): they draw by rank rule "static".
const laddered = ids.filter(
  (id) => (content.buildingOf(id) as unknown as Building).ladder.length > 0,
);
// A building's cell is the map's placement, never a field of its module.
const plotOf = (id: string): [number, number] => {
  const p = content.mapAt(6).layout.plots[id];
  assert(p);
  return p as [number, number];
};
const bld = (id: string): Building => {
  const b = content.buildingOf(id) as unknown as Building;
  assert(b);
  return b;
};
// Each building is cloned on first ask, so a test edits its own copy and the edit stays.
const clone = (): Content => {
  const copies = new Map<string, unknown>();
  const buildingOf = (id: string) => {
    if (!copies.has(id)) copies.set(id, JSON.parse(JSON.stringify(content.buildingOf(id))));
    return copies.get(id);
  };
  return { ...content, buildingOf } as unknown as Content;
};

const only = (input: SceneInput, c: Content, options = {}): Entity[] =>
  composeScene(input, c, options).layers.objects.filter((e) => e.kind === "building");
const find = (list: readonly Entity[], id: string) => list.find((e) => e.id === `building:${id}`);
const bodyOf = (e: Entity | undefined) => e?.slot.find((p) => p.part === "body")?.visual;
const drawnAt = (id: string, rank: number, base?: number, c: Content = content, level?: number) =>
  bodyOf(
    find(
      only(
        {
          ...maxed,
          drawn: { [id]: rank } as SceneInput["drawn"],
          ...(level !== undefined && { village: { ...maxed.village, villageLevel: level } }),
        },
        c,
        {
          index: "dev",
          bases: base === undefined ? {} : { [id]: base },
        },
      ),
      id,
    ),
  );
// e7d2cbf89: from village level 10 the campfire wears its level's crown whatever its rank, so its ladder reads at 9
const LADDER_LEVEL = 9;
const lastStage = (id: string) => {
  const l = bld(id).ladder;
  const last = l[l.length - 1];
  assert(last);
  return last;
};

describe("building entities", () => {
  test("one entity per drawn building with its id, kind, layer, config and footprint", () => {
    const list = only(level6, content, { index: "dev" });
    expect(list.map((e) => e.id).sort()).toEqual(
      Object.keys(level6.drawn)
        .map((id) => `building:${id}`)
        .sort(),
    );
    const forge = find(list, "forge");
    expect(forge?.kind).toBe("building");
    expect(forge?.layer).toBe("objects");
    expect(forge?.configId).toBe("forge");
    expect(forge?.footprint).toEqual({ corner: [12, 7], size: [2, 2] });
  });

  test("rank 0 or absent from drawn draws nothing", () => {
    const input = { ...level6, drawn: { forge: 0, tent: 3 } } as SceneInput;
    expect(only(input, content, { index: "dev" }).map((e) => e.id)).toEqual(["building:tent"]);
  });

  test("drawn decides, not village.buildings", () => {
    const input = {
      ...level6,
      village: { ...level6.village, buildings: { forge: 10 } },
      drawn: { forge: 3 },
    } as SceneInput;
    expect(bodyOf(find(only(input, content, { index: "dev" }), "forge"))).toBe("solid");
  });

  test("the drawn stage is the last ladder entry whose rank and base are met", () => {
    expect(drawnAt("forge", 4)).toBe("solid");
    expect(drawnAt("forge", 7)).toBe("legendary");
    expect(drawnAt("armory", 3)).toBe("grand");
    expect(drawnAt("armory", 3, 6)).toBe("grand");
    expect(drawnAt("armory", 3, 7)).toBe("legendary");
    expect(drawnAt("armory", 3, 10)).toBe("mythic");
    expect(drawnAt("armory", 2, 10)).toBe("solid");
  });

  test.each(laddered)("%s draws its own painting at every ladder stage", (id) => {
    const entries = bld(id).ladder.filter((e) => bld(id).stages[e.stage]);
    expect(entries.length).toBeGreaterThan(0);
    for (const entry of entries) {
      expect(drawnAt(id, entry.from.rank, entry.from.base, content, LADDER_LEVEL)).toBe(
        bld(id).stages[entry.stage]?.visual,
      );
    }
  });

  test.each(laddered)("%s on its last stage never draws an earlier one", (id) => {
    const last = lastStage(id);
    const visual = bld(id).stages[last.stage]?.visual;
    expect(visual).toBeDefined();
    expect(drawnAt(id, last.from.rank, last.from.base, content, LADDER_LEVEL)).toBe(visual);
    expect(drawnAt(id, 10, 10, content, LADDER_LEVEL)).toBe(visual);
  });
});

describe("art index", () => {
  const without = (id: string, stage: string): Content => {
    const c = clone();
    delete (c.buildingOf(id) as unknown as Building).stages[stage];
    return c;
  };
  const forgeRanks = { rough: 1, solid: 3, grand: 5 };

  test("dev falls back to the highest painted stage below a missing one", () => {
    expect(drawnAt("forge", forgeRanks.grand, undefined, without("forge", "grand"))).toBe(
      bld("forge").stages.solid?.visual,
    );
  });

  test("dev draws nothing when no stage at or below is painted", () => {
    const c = clone();
    const stages = (c.buildingOf("forge") as unknown as Building)?.stages;
    assert(stages);
    delete stages.rough;
    delete stages.solid;
    delete stages.grand;
    expect(drawnAt("forge", forgeRanks.grand, undefined, c)).toBeUndefined();
  });

  const published = (): Content => {
    const c = clone();
    const stages = (c.buildingOf("forge") as unknown as Building)?.stages;
    assert(stages);
    for (const [name, st] of Object.entries(stages)) {
      st.status = "judged";
      st.production = name !== "grand";
    }
    return c;
  };
  const forgeApp = (rank: number) => {
    const input = { ...maxed, drawn: { forge: rank } } as SceneInput;
    return bodyOf(find(only(input, published(), { index: "app" }), "forge"));
  };

  test("app draws a stage only when judged and production, with no fallback", () => {
    expect(forgeApp(forgeRanks.grand)).toBeUndefined();
    expect(forgeApp(forgeRanks.solid)).toBe(bld("forge").stages.solid?.visual);
  });

  // Only the crowns are judged production art today: the two crown-only buildings and, since e7d2cbf89, the campfire's
  // great fire crown it wears at level 12.
  test("app with today's content draws only the crowned keep, monument and campfire", () => {
    expect(
      only(maxed, content, { index: "app" })
        .map((e) => e.id)
        .sort(),
    ).toEqual(["building:campfire", "building:keep", "building:monument"]);
  });
});

describe("pose", () => {
  const poseOf = (id: string, rank: number, light = "day") => {
    const input = { ...maxed, light, drawn: { [id]: rank } } as SceneInput;
    return find(only(input, content, { index: "dev" }), id)?.pose;
  };

  test("forge grand lands its anchor on the footprint front corner", () => {
    // a085f6efc: the forge drawn at scale 1.15 (1.25 before), 140 x 180 -> 128.8 x 165.6 on the same front corner
    expect(poseOf("forge", 5)).toEqual({ x: 55.6, y: 120.75, w: 128.8, h: 165.6 });
  });

  test("a building with non-round numbers has every pose number rounded to 1e-3", () => {
    const b = bld("watchtower");
    const st = b.stages.solid;
    assert(st);
    const img = b.images[st.visual]?.day;
    assert(img);
    const k = (b.scale * 48) / 384;
    const [fx, fy] = project([
      plotOf("watchtower")[0] + b.footprint[0],
      plotOf("watchtower")[1] + b.footprint[1],
    ]);
    const r = (n: number) => Math.round(n * 1e3) / 1e3;
    const raw = { x: fx - st.anchor[0] * k, y: fy - st.anchor[1] * k, w: img.w * k, h: img.h * k };
    expect(raw.y).not.toBe(r(raw.y));
    expect(poseOf("watchtower", 2)).toEqual({ x: r(raw.x), y: r(raw.y), w: r(raw.w), h: r(raw.h) });
  });

  test("night sizes the pose with the night painting", () => {
    const b = bld("forge");
    const img = b.images.grand?.night;
    assert(img);
    expect(poseOf("forge", 5, "night")?.w).toBe(round3((img.w * b.scale * 48) / 384));
  });
});

describe("round3", () => {
  test("rounds to 1e-3", () => {
    expect(round3(1.23456)).toBe(1.235);
    expect(round3(107.25)).toBe(107.25);
    expect(round3(2.0004)).toBe(2);
  });

  test("never returns -0", () => {
    expect(Object.is(round3(-0.0001), 0)).toBe(true);
    expect(Object.is(round3(-0), 0)).toBe(true);
  });
});

describe("determinism", () => {
  test("two composes give identical building JSON", () => {
    const a = JSON.stringify(only(level6, content, { index: "dev" }));
    const b = JSON.stringify(only(level6, content, { index: "dev" }));
    expect(a).not.toBe("[]");
    expect(a).toBe(b);
  });
});

test("buildingEntities is what composeScene puts in objects", () => {
  const direct = buildingEntities(level6, content, { index: "dev" });
  expect(direct.length).toBeGreaterThan(0);
  const ids = (l: readonly Entity[]) => l.map((e) => e.id).sort();
  expect(ids(only(level6, content, { index: "dev" }))).toEqual(ids(direct));
});

test("an entity's footprint corner is not content's plot array", () => {
  const forge = find(only(level6, content, { index: "dev" }), "forge");
  expect(forge?.footprint.corner).toEqual(plotOf("forge"));
  expect(forge?.footprint.corner).not.toBe(content.mapAt(6).layout.plots.forge);
});

describe("painted means stage and painting", () => {
  const forgeOf = (c: Content): Building => {
    const b = c.buildingOf("forge") as unknown as Building;
    assert(b);
    return b;
  };
  const allPublished = (c: Content) => {
    for (const st of Object.values(forgeOf(c).stages)) {
      st.status = "judged";
      st.production = true;
    }
  };
  const forgeAt = (c: Content, rank: number, index: "app" | "dev") => {
    const input = { ...maxed, drawn: { forge: rank } } as SceneInput;
    return find(only(input, c, { index }), "forge");
  };

  test("app draws nothing for a stage that is production but not judged", () => {
    const c = clone();
    allPublished(c);
    const solid = forgeOf(c).stages.solid;
    assert(solid);
    solid.status = "draft";
    expect(forgeAt(c, 3, "app")).toBeUndefined();
  });

  test("a stage whose painting is missing counts as unpainted", () => {
    const c = clone();
    allPublished(c);
    const forge = forgeOf(c);
    const grand = forge.stages.grand;
    assert(grand);
    delete forge.images[grand.visual];
    expect(bodyOf(forgeAt(c, 5, "dev"))).toBe(forge.stages.solid?.visual);
    expect(forgeAt(c, 5, "app")).toBeUndefined();
  });

  test("the dev fallback walks the building's own ladder", () => {
    const c = clone();
    const lair = c.buildingOf("dragon_lair") as unknown as Building;
    assert(lair);
    const grand = lair.stages.grand;
    assert(grand);
    lair.stages.legendary = JSON.parse(JSON.stringify({ ...grand, visual: "legendary" }));
    lair.images.legendary = JSON.parse(JSON.stringify(lair.images[grand.visual]));
    delete lair.stages.mythic;
    expect(drawnAt("dragon_lair", 5, undefined, c)).toBe(grand.visual);
  });
});
