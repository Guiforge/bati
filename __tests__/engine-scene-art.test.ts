/** @jest-environment node */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as content from "@/content/village/generated/index.node";
import { artOf } from "@/src/engine/scene/art";
import { composeScene } from "@/src/engine/scene/compose";
import { imageHosts } from "@/src/engine/scene/decode";
import { type EntityKind, KINDS } from "@/src/engine/scene/kinds";
import { maxLevel } from "@/src/engine/scene/square";
import type { Content, Entity, LayerId, Scene, SceneInput } from "@/src/engine/scene/types";
import { bodyKey } from "@/tools/engine/png/resolve";
import { allProduction } from "./fixtures/engine/production";

const maxed: SceneInput = JSON.parse(
  readFileSync(join(__dirname, "fixtures/engine/scene/every-building-max.json"), "utf8"),
);
const steps = content.mapAt(12).layout.steps as Record<string, number>;
const inputAt = (level: number, light: "day" | "night"): SceneInput => {
  const ranks = Object.fromEntries(
    Object.keys(maxed.drawn).map((id) => [
      id,
      (steps[id] ?? 99) <= level ? Math.min(10, level) : 0,
    ]),
  ) as SceneInput["drawn"];
  return {
    ...maxed,
    drawn: ranks,
    light,
    quality: "rich",
    village: { ...maxed.village, villageLevel: level, buildings: ranks },
  };
};

type Art = { key: string; w: number; h: number };
const LIGHTS = ["day", "night"] as const;
const ent = (
  kind: EntityKind,
  configId: string,
  visual: string,
  id = `${kind}:${configId}`,
): Entity => ({
  id,
  kind,
  layer: KINDS[kind].layer,
  footprint: { corner: [0, 0], size: [1, 1] },
  slot: [{ part: "body", visual }],
  rankRule: KINDS[kind].rankRule,
  blocks: KINDS[kind].blocks,
  pose: { x: 0, y: 0, w: 10, h: 10 },
  configId,
  traits: {},
});
const first = <T>(o: Record<string, T>): [string, T] => {
  const [k] = Object.keys(o);
  assert(k !== undefined);
  const v = o[k];
  assert(v !== undefined);
  return [k, v];
};

function sweep(level: number, light: "day" | "night", seen: Set<string>, c: Content = content) {
  const scene = composeScene(inputAt(level, light), c);
  const hosts = imageHosts(scene, c, light);
  for (const e of Object.values(scene.layers).flat()) {
    const mine = hosts.filter((h) => h.entity === e.id);
    if (mine.length === 0) continue;
    const key = bodyKey(e, light, c);
    expect(mine.map((h) => h.asset).find((a) => a !== null) ?? null).toBe(key);
    if (key !== null) seen.add(e.kind);
  }
}

describe("one body-art lookup for the decoder and the png", () => {
  // passes today (the disagreement is on hand-built water and on decor names in both tables); kept as the guard once artOf is shared
  test("decode's host asset equals the png bodyKey for every entity, levels 1 to 12, day and night", () => {
    const seen = new Set<string>();
    for (let level = 1; level <= Math.min(12, maxLevel(content)); level++)
      for (const light of LIGHTS) sweep(level, light, seen);
    // the real content draws its painted decor, forest, terrain and skirt pieces since G8-04
    expect([...seen].sort()).toEqual([
      "bridge",
      "building",
      "decor",
      "forest",
      "ground",
      "skirt",
      "skirtPiece",
      "terrain",
      "wall",
    ]);
    // the decoder and the png still agree on decor and forest once their art is in production
    const flagged = new Set<string>();
    const all = allProduction(content);
    for (let level = 1; level <= Math.min(12, maxLevel(content)); level++)
      for (const light of LIGHTS) sweep(level, light, flagged, all);
    for (const kind of ["building", "decor", "forest", "wall", "bridge", "skirt", "skirtPiece"])
      expect(flagged).toContain(kind);
  });

  test("a hand-built waterfall resolves through bodyKey and artOf to the content piece", () => {
    for (const visual of ["fall", "edge"] as const) {
      for (const light of LIGHTS) {
        const e = ent("water", "water.waterfall", visual);
        const want = content.waterConfig().pieces.waterfall[visual][light];
        expect(bodyKey(e, light, content)).toBe(want.key);
        expect(artOf(e, visual, content, light)).toEqual(want);
      }
    }
  });

  // On c77fa1e8 this fails: decode looked decor and forest up by configId (here "district.x" and
  // "district.y" are no table names) and png had no water case, so the waterfall counted no image.
  test("a hand-built scene: decode hosts show the art of a decor, a forest and a waterfall by visual", () => {
    const [decorName, decorArt] = first(content.decorConfig());
    const [forestName, forestArt] = first(content.forestConfig());
    const ents = [
      ent("decor", "district.x", decorName),
      ent("forest", "district.y", forestName),
      ent("water", "water.waterfall", "fall"),
    ];
    const want = [
      (l: "day" | "night") => decorArt[l].key,
      (l: "day" | "night") => forestArt[l].key,
      (l: "day" | "night") => content.waterConfig().pieces.waterfall.fall[l].key,
    ];
    const composed = composeScene(inputAt(1, "day"), content);
    const layers: Record<LayerId, Entity[]> = {
      world: [],
      ground: [],
      paintedForest: [],
      ambiance: [],
      objects: [],
      air: [],
      cloudShadows: [],
      overlay: [],
    };
    for (const e of ents) layers[e.layer].push(e);
    const scene: Scene = { ...composed, layers };
    for (const light of LIGHTS) {
      const hosts = imageHosts(scene, content, light);
      ents.forEach((e, i) => {
        const assets = hosts.filter((h) => h.entity === e.id).map((h) => h.asset);
        expect(assets.find((a) => a !== null)).toBe(want[i]?.(light));
        expect(bodyKey(e, light, content)).toBe(want[i]?.(light));
      });
    }
  });

  describe("artOf per kind", () => {
    test("building: the config's images[visual][light]", () => {
      const [id, def] = first(content.buildings);
      const [visual, lit] = first(def.images);
      for (const light of LIGHTS)
        expect(artOf(ent("building", id, visual), visual, content, light)).toEqual(lit[light]);
    });

    test("decor: a camp prop answers by its visual, camp first", () => {
      const [visual, lit] = first(content.campConfig());
      for (const light of LIGHTS)
        expect(artOf(ent("decor", "any", visual), visual, content, light)).toEqual(lit[light]);
    });

    test("decor: a name only in the decor table answers from decor", () => {
      const [name, lit] = first(content.decorConfig());
      for (const light of LIGHTS)
        expect(artOf(ent("decor", "any", name), name, content, light)).toEqual(lit[light]);
    });

    test("forest: the forest table by visual", () => {
      const [visual, lit] = first(content.forestConfig());
      for (const light of LIGHTS)
        expect(artOf(ent("forest", visual, visual), visual, content, light)).toEqual(lit[light]);
    });

    test("wall: visual <style>_<piece> reads rampart.pieces[style][piece]", () => {
      const [style, table] = first(content.rampartConfig().pieces);
      const [piece, lit] = first(table);
      const visual = `${style}_${piece}`;
      for (const light of LIGHTS)
        expect(artOf(ent("wall", "w", visual), visual, content, light)).toEqual(lit[light]);
    });

    test("bridge: the bridge piece", () => {
      for (const light of LIGHTS)
        expect(artOf(ent("bridge", "water.bridge", "bridge"), "bridge", content, light)).toEqual(
          content.waterConfig().pieces.bridge[light],
        );
    });

    test("camp and decor share no name (decor edges size from decor alone)", () => {
      const camp = new Set(Object.keys(content.campConfig()));
      expect(Object.keys(content.decorConfig()).filter((n) => camp.has(n))).toEqual([]);
    });

    test("a name in both camp and decor answers from camp", () => {
      const [name, campArt] = first(content.campConfig());
      const [, decorArt] = first(content.decorConfig());
      const both = {
        ...content,
        campConfig: () => ({ ...content.campConfig(), [name]: campArt }),
        decorConfig: () => ({ ...content.decorConfig(), [name]: decorArt }),
      };
      expect(decorArt).not.toEqual(campArt);
      for (const light of LIGHTS)
        expect(artOf(ent("decor", "any", name), name, both, light)).toEqual(campArt[light]);
    });

    test("undefined for an ambiance and for an unknown visual", () => {
      expect(artOf(ent("ambiance", "day", "x"), "x", content, "day")).toBeUndefined();
      expect(artOf(ent("forest", "f", "no-such"), "no-such", content, "day")).toBeUndefined();
      expect(artOf(ent("wall", "w", "zz_nope"), "zz_nope", content, "night")).toBeUndefined();
    });
  });
});
