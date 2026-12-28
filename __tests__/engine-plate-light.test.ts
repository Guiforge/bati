/** @jest-environment node */
// G8L-79's plate light rewrites content/village/generated/lit in place: it runs on a sandbox root (see engine-plinth).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

jest.mock("@/tools/engine/format", () => ({
  ...jest.requireActual("@/tools/engine/format"),
  ROOT: require("./helpers/sandboxRoot").sandboxRoot(
    [
      "content/village/generated/lit/farm/solid.jour.webp",
      "content/village/generated/lit/farm/solid.nuit.webp",
      "content/village/generated/lit/tent/rough.jour.webp",
      "content/village/generated/lit/tent/rough.nuit.webp",
    ],
    {
      "content/village/generated/lit": ["farm", "tent"],
      "content/village/generated/lit/farm": ["solid.jour.webp", "solid.nuit.webp"],
      "content/village/generated/lit/tent": ["rough.jour.webp", "rough.nuit.webp"],
    },
  ),
}));

import { project } from "@/src/engine/core/projection";
import { ROOT } from "@/tools/engine/format";
import { backLine, groundLine, lightPlates } from "@/tools/engine/plate-light";

jest.setTimeout(600_000);
const LIT = path.join(ROOT, "content/village/generated/lit");
const REAL_LIT = path.join(__dirname, "../content/village/generated/lit");
const cache = fs.mkdtempSync(path.join(ROOT, ".cache-plates-"));
process.env.ENGINE_CACHE = cache;

const files = (dir: string): string[] =>
  fs.readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".webp"));
const same = (f: string) =>
  Buffer.compare(fs.readFileSync(path.join(LIT, f)), fs.readFileSync(path.join(REAL_LIT, f))) === 0;

describe("the footprint's lines", () => {
  const fp = { corner: [4, 6], size: [3, 2] } as never;
  const [lx = 0, ly = 0] = project([4, 8]);
  const [rx = 0, ry = 0] = project([7, 6]);
  const [tx = 0, ty = 0] = project([4, 6]);

  test("the ground line is flat past the left and right corners", () => {
    expect(groundLine(fp, lx - 50)).toBe(ly);
    expect(groundLine(fp, rx + 50)).toBe(ry);
  });

  test("the back line is flat past the corners and reaches the top corner", () => {
    expect(backLine(fp, lx - 50)).toBe(ly);
    expect(backLine(fp, rx + 50)).toBe(ry);
    expect(backLine(fp, tx)).toBeCloseTo(ty, 5);
    expect(backLine(fp, (lx + tx) / 2)).toBeLessThan(ly);
  });
});

describe("the shipped night paintings", () => {
  // V14: the plate's back fade reached the archery range's ridge, which went and left specks in the air
  test("keep a low building's roof: the archery range's first stage loses no ridge to the night", () => {
    execFileSync(process.execPath, [
      path.join(__dirname, "../tools/render/codec.mjs"),
      "decode",
      cache,
      ...["jour", "nuit"].flatMap((l) => [path.join(REAL_LIT, `archery_range/rough.${l}.webp`), l]),
    ]);
    const [day, night] = ["jour", "nuit"].map((l) =>
      fs.readFileSync(path.join(cache, `${l}.rgba`)),
    );
    assert(day && night);
    const w = day.readUInt32BE(0);
    const alpha = (b: Buffer, p: number) => b[8 + p * 4 + 3] ?? 0;
    const opaque = Array.from({ length: (day.length - 8) / 4 }, (_, p) => p).filter(
      (p) => alpha(day, p) > 200,
    );
    const top = Math.floor((opaque[0] ?? 0) / w);
    const lost = opaque.filter((p) => p < (top + 120) * w && alpha(night, p) < 100);
    // 1542 with PLATE.back at 16, 1 at 0
    expect(lost.length).toBeLessThan(50);
  });
});

describe("lightPlates", () => {
  test("lights the night paintings that have a day pair of their size, and only those", () => {
    // the tent's day painting becomes a 4 x 4 one: its night painting cannot be lit from it
    const head = Buffer.alloc(8);
    head.writeUInt32BE(4, 0);
    head.writeUInt32BE(4, 4);
    fs.writeFileSync(path.join(cache, "0.rgba"), Buffer.concat([head, Buffer.alloc(64, 200)]));
    execFileSync(process.execPath, [
      path.join(ROOT, "tools/render/codec.mjs"),
      "webp-lossy",
      "90",
      cache,
      path.join(cache, "0.rgba"),
    ]);
    fs.copyFileSync(path.join(cache, "0.webp"), path.join(LIT, "tent/rough.jour.webp"));
    const tentDay = fs.readFileSync(path.join(LIT, "tent/rough.jour.webp"));
    lightPlates();
    expect(files(LIT).filter((f) => !same(f))).toEqual(
      expect.arrayContaining(["farm/solid.nuit.webp"]),
    );
    expect(same("tent/rough.nuit.webp")).toBe(true);
    // the day files are the plates' reference: untouched
    expect(same("farm/solid.jour.webp")).toBe(true);
    expect(fs.readFileSync(path.join(LIT, "tent/rough.jour.webp")).equals(tentDay)).toBe(true);
  });
});

afterAll(() => {
  fs.rmSync(ROOT, { recursive: true, force: true });
});
