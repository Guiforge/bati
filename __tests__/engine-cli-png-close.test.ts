/** @jest-environment node */
// png --view app pinched in (rank coins, their soft shadow and ticks), through the CLI the way a person calls it:
// the coins appear once the camera passes the opening.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { decodePng } from "@/tools/engine/diff";
import { renderInstalled } from "@/tools/engine/png/index";
import { run } from "@/tools/engine/run";

jest.setTimeout(120_000);
const withRender = renderInstalled() ? test : test.skip;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "engine-cli-png-close-"));
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

let n = 0;
const png = (extra: string[], level = 12) => {
  const out = path.join(tmp, `p${n++}.png`);
  const r = run([
    "png",
    "--level",
    String(level),
    "--scale",
    "0.3",
    "--out",
    out,
    ...extra,
    "--json",
  ]);
  return { r, out };
};
const same = (a: string, b: string) =>
  Buffer.from(decodePng(fs.readFileSync(a)).data).equals(
    Buffer.from(decodePng(fs.readFileSync(b)).data),
  );

describe("png --view app, pinched in", () => {
  withRender("a pinch closer than the opening draws the rank coins, by day and by night", () => {
    for (const light of ["day", "night"]) {
      const wide = png(["--view", "app", "--light", light]);
      const close = png(["--view", "app", "--light", light, "--open-zoom", "2"]);
      expect([wide.r.code, close.r.code]).toEqual([0, 0]);
      expect(same(wide.out, close.out)).toBe(false);
    }
  });

  withRender("a coin hides under a selected building's panel (the lifted one speaks)", () => {
    const close = png(["--view", "app", "--light", "day", "--open-zoom", "2"]);
    const picked = png([
      "--view",
      "app",
      "--light",
      "day",
      "--open-zoom",
      "2",
      "--selected",
      "forge",
    ]);
    expect(picked.r.code).toBe(0);
    expect(same(close.out, picked.out)).toBe(false);
  });
});
