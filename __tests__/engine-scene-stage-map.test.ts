/** @jest-environment node */
// scene-cmd.ts: the what-if stage map (`png --stage-map`) re-reads the claimed bases of the upgrades through their
// prerequisite's ladder, and `configOf` finds the content a forest or a terrain entity is drawn from.
import { createHash } from "node:crypto";
import * as content from "@/content/village/generated/index.node";
import type { Entity } from "@/src/engine/scene/types";
import { configOf, maxBases, sceneOf } from "@/tools/engine/scene-cmd";
import { stageMapOf } from "@/tools/engine/stages";

const digest = (x: unknown) => createHash("sha256").update(JSON.stringify(x)).digest("hex");
const opts: Parameters<typeof sceneOf>[0] = { n: 6, light: "day", quality: "standard", day: 1 };

describe("sceneOf under a stage map", () => {
  test("a map that moves a stage redraws the ten-rank buildings and the upgrades' bases", () => {
    const old = stageMapOf("old");
    const tight = stageMapOf("1-2-3-4");
    expect(old && tight).toBeTruthy();
    const plain = sceneOf({ ...opts, bases: maxBases(6) });
    const under = sceneOf({ ...opts, bases: maxBases(6), stageMap: tight ?? undefined });
    const same = sceneOf({
      ...opts,
      bases: maxBases(6),
      stageMap: stageMapOf("2-4-6-8") ?? undefined,
    });
    expect(digest(under)).not.toBe(digest(plain));
    // the app's own map changes nothing
    expect(digest(same)).toBe(digest(plain));
    // without bases (the CLI's default state) the ranks alone are redrawn
    expect(digest(sceneOf({ ...opts, stageMap: tight ?? undefined }))).not.toBe(
      digest(sceneOf(opts)),
    );
  });
});

describe("configOf", () => {
  test("a forest and a terrain entity read their own config by id", () => {
    const forest = Object.keys(content.forestConfig() as object)[0];
    const terrain = Object.keys(content.worldConfig() as object)[0];
    expect(forest && terrain).toBeTruthy();
    expect(configOf({ kind: "forest", configId: forest } as Entity, 12)).toBe(
      (content.forestConfig() as Record<string, unknown>)[forest ?? ""],
    );
    expect(configOf({ kind: "terrain", configId: terrain } as Entity, 12)).toBe(
      (content.worldConfig() as Record<string, unknown>)[terrain ?? ""],
    );
  });
});
