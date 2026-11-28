/** @jest-environment node */
// G8L-73: the bake cache reuses an output only while its key holds; the key's code half must move with any byte of the
// bake's source (a look constant above all), or an incremental bake would differ from a full one.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { BAKE_SOURCES, sourcesDigest } from "@/tools/engine/bake-cache";
import { ROOT } from "@/tools/engine/format";

describe("bake cache sources digest", () => {
  test("covers the files the look constants and the codec live in", () => {
    for (const f of [
      "tools/engine/day-look.ts",
      "tools/engine/night-light.ts",
      "tools/engine/ground-night.ts",
      "tools/engine/generate-ground-raster.ts",
      "tools/engine/generate-skirts.ts",
      "tools/render/codec.mjs",
      "tools/render/package-lock.json",
    ]) {
      expect(fs.existsSync(path.join(ROOT, f))).toBe(true);
      expect(BAKE_SOURCES.some((r) => f.startsWith(`${r}/`))).toBe(true);
    }
  });

  test("moves when one byte of a bake source or the look env changes, and only then", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "bake-src-"));
    const file = path.join(root, "tools/engine/day-look.ts");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.copyFileSync(path.join(ROOT, "tools/engine/day-look.ts"), file);
    const digest = () => sourcesDigest(["tools/engine"], [], root);
    const before = digest();
    expect(digest()).toBe(before);
    const text = fs.readFileSync(file, "utf8");
    const edited = text.replace(
      /(\d)\.(\d)/,
      (_, a: string, b: string) => `${a}.${(Number(b) + 1) % 10}`,
    );
    expect(edited).not.toBe(text);
    fs.writeFileSync(file, edited);
    expect(digest()).not.toBe(before);
    fs.writeFileSync(file, text);
    expect(digest()).toBe(before);
    const look = process.env.BATI_DAY_LOOK;
    process.env.BATI_DAY_LOOK = "neutral";
    try {
      expect(digest()).not.toBe(before);
    } finally {
      if (look === undefined) delete process.env.BATI_DAY_LOOK;
      else process.env.BATI_DAY_LOOK = look;
    }
  });
});
