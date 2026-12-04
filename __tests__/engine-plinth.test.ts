/** @jest-environment node */
// Lot E's plinth step rewrites content/village/generated/lit in place, so it runs on a sandbox root: ROOT is a copy of
// the repo whose lit folder is real (copied) and everything else a symlink to the repo's own.
import fs from "node:fs";
import path from "node:path";

jest.mock("@/tools/engine/format", () => ({
  ...jest.requireActual("@/tools/engine/format"),
  ROOT: require("./helpers/sandboxRoot").sandboxRoot(
    [
      "content/village/generated/lit/tent/rough.jour.webp",
      "content/village/generated/lit/tent/rough.nuit.webp",
      "content/village/generated/lit/campfire/mythic.jour.webp",
      "content/village/generated/lit/campfire/mythic.nuit.webp",
    ],
    {
      "content/village/generated/lit": ["tent", "campfire"],
      "content/village/generated/lit/tent": ["rough.jour.webp", "rough.nuit.webp"],
      "content/village/generated/lit/campfire": ["mythic.jour.webp", "mythic.nuit.webp"],
    },
  ),
}));

import { ROOT } from "@/tools/engine/format";
import { skirtsToBake } from "@/tools/engine/generate-skirts";
import { decode } from "@/tools/engine/plate-light";
import { groundPlinths, PLINTH } from "@/tools/engine/plinth";

jest.setTimeout(600_000);
const LIT = path.join(ROOT, "content/village/generated/lit");
const REAL_LIT = path.join(__dirname, "../content/village/generated/lit");
const work = fs.mkdtempSync(path.join(ROOT, ".cache-plinth-"));

const files = (dir: string): string[] =>
  fs.readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".webp"));
const same = (f: string) =>
  Buffer.compare(fs.readFileSync(path.join(LIT, f)), fs.readFileSync(path.join(REAL_LIT, f))) === 0;
const alpha = (f: string) => {
  const r = decode(work, path.join(LIT, f), "t");
  let a = 0;
  for (let i = 3; i < r.data.length; i += 4) a += r.data[i] ?? 0;
  return a;
};
const realAlpha = (f: string) => {
  const r = decode(work, path.join(REAL_LIT, f), "t");
  let a = 0;
  for (let i = 3; i < r.data.length; i += 4) a += r.data[i] ?? 0;
  return a;
};

describe("groundPlinths", () => {
  const skirts = skirtsToBake();
  const named = new Set([...PLINTH.ids, "campfire"]);
  const touched = (f: string) => named.has(f.split(path.sep)[0] ?? "");

  test("variant off leaves every lit painting as it was", () => {
    const was = PLINTH.variant;
    PLINTH.variant = "off";
    try {
      groundPlinths(skirts.map((s) => s));
    } finally {
      PLINTH.variant = was;
    }
    expect(files(LIT).filter((f) => !same(f))).toEqual([]);
  });

  test("the plinth rewrites only the named buildings and eats the tent's edge", () => {
    groundPlinths(skirts);
    const changed = files(LIT).filter((f) => !same(f));
    expect(changed.length).toBeGreaterThan(0);
    expect(changed.every(touched)).toBe(true);
    const tent = changed.find((f) => f.startsWith("tent"));
    expect(tent).toBeDefined();
    // the eroded edge only removes alpha
    expect(alpha(tent as string)).toBeLessThan(realAlpha(tent as string));
  });
});

afterAll(() => {
  fs.rmSync(work, { recursive: true, force: true });
  fs.rmSync(ROOT, { recursive: true, force: true });
});
