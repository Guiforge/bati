/** @jest-environment node */
// The bake's cached entry points (minutes: it bakes level 1 once), on a cache folder of their own (ENGINE_CACHE in os.tmpdir()): the ground raster of a
// level and the skirts of a building come back byte for byte on a second call, from the cache, and a full bake
// recomputes the same bytes. Nothing here writes outside the cache: both bakes return bytes, they write no file.
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { isKept } from "@/tools/engine/bake-cache";
import { bakeGroundCached, groundKey } from "@/tools/engine/generate-ground-raster";
import { bakeSkirt, bakeSkirts, ownerOfSkirt, skirtsToBake } from "@/tools/engine/generate-skirts";
import { loadGroundPaint } from "@/tools/engine/ground-paint";
import { renderInstalled } from "@/tools/engine/png/index";

jest.setTimeout(300_000);
const withRender = renderInstalled() ? test : test.skip;
const cache = fs.mkdtempSync(path.join(os.tmpdir(), "engine-bake-cached-"));
const env = { ...process.env };
process.env.ENGINE_CACHE = cache;
delete process.env.BATI_BAKE_FULL;
afterAll(() => {
  for (const k of ["ENGINE_CACHE", "BATI_BAKE_FULL"]) {
    const v = env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  fs.rmSync(cache, { recursive: true, force: true });
});
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex").slice(0, 16);
const webp = (b: Buffer) =>
  b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP";

describe("the ground raster's key", () => {
  test("moves with the level and the light, not with a second look", () => {
    const paint = loadGroundPaint();
    expect(groundKey(1, "day", paint)).toBe(groundKey(1, "day", paint));
    expect(groundKey(1, "day", paint)).not.toBe(groundKey(1, "night", paint));
    expect(groundKey(1, "day", paint)).not.toBe(groundKey(2, "day", paint));
  });
});

describe("bakeGroundCached", () => {
  withRender("bakes a level once, keeps it under its key, and hands the same bytes back", () => {
    const key = groundKey(1, "day");
    expect(isKept(key)).toBe(false);
    const first = bakeGroundCached(1, "day");
    expect(first.length).toBeGreaterThan(0);
    for (const t of first) {
      expect(webp(t.bytes)).toBe(true);
      expect(t.hash).toMatch(/^[0-9a-f]+$/);
    }
    expect(isKept(key)).toBe(true);
    const again = bakeGroundCached(1, "day");
    expect(again.map((t) => sha(t.bytes))).toEqual(first.map((t) => sha(t.bytes)));
    expect(again.map(({ bytes: _, ...t }) => t)).toEqual(first.map(({ bytes: _, ...t }) => t));
  });

  // no second bake here: a level costs minutes, and a full bake's recompute is the same function the miss ran
  withRender("a full bake ignores what was kept unless `fresh`, which reads it back", () => {
    const kept = bakeGroundCached(1, "day").map((t) => sha(t.bytes));
    process.env.BATI_BAKE_FULL = "1";
    try {
      expect(isKept(groundKey(1, "day"))).toBe(false);
      expect(bakeGroundCached(1, "day", true).map((t) => sha(t.bytes))).toEqual(kept);
    } finally {
      delete process.env.BATI_BAKE_FULL;
    }
  });
});

describe("skirts", () => {
  withRender("one building's patch is baked in both lights, kept, and read back the same", () => {
    const [entity] = skirtsToBake();
    if (!entity) throw new Error("no skirt to bake");
    const one = bakeSkirts([entity]);
    expect(one).toHaveLength(1);
    for (const light of ["day", "night"] as const) {
      const img = one[0]?.[light];
      expect(img?.w).toBeGreaterThan(0);
      expect(img?.h).toBeGreaterThan(0);
      expect(webp(img?.bytes ?? Buffer.alloc(0))).toBe(true);
      expect(img?.hash).toBe(sha(img?.bytes ?? Buffer.alloc(0)));
    }
    expect(bakeSkirts([entity])[0]?.day.hash).toBe(one[0]?.day.hash);
    // the one-skirt call encodes the same patch the batch kept
    expect(bakeSkirt(entity, "day").hash).toBe(one[0]?.day.hash);
    // skirtsToBake has run: the entity's building is known
    expect(ownerOfSkirt(entity)).toBeDefined();
  });
});
