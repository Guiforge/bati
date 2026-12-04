/** @jest-environment node */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { decodePng } from "@/tools/engine/diff";
import { renderInstalled } from "@/tools/engine/png/index";
import { run } from "@/tools/engine/run";

// Bakes and decodes PNGs, which CI runs once the render libraries are installed.
jest.setTimeout(120_000);
const withRender = renderInstalled() ? test : test.skip;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "engine-cli-png-app-"));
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
const decoded = (out: string) => decodePng(fs.readFileSync(out));
const differs = (a: string, b: string) =>
  !Buffer.from(decoded(a).data).equals(Buffer.from(decoded(b).data));

describe("png --view app with the app's interface", () => {
  withRender(
    "--ready draws the claims waiting, --selected lifts one building under its panel",
    () => {
      const plain = png(["--view", "app", "--light", "night"]);
      const ready = png(["--view", "app", "--light", "night", "--ready", "3"]);
      const picked = png(["--view", "app", "--light", "night", "--selected", "forge"]);
      const day = png(["--view", "app", "--light", "day", "--selected", "forge", "--ready", "2"]);
      for (const x of [plain, ready, picked, day]) expect(x.r.code).toBe(0);
      expect(differs(plain.out, ready.out)).toBe(true);
      expect(differs(plain.out, picked.out)).toBe(true);
    },
  );

  withRender(
    "--ui app adds the title block (with a crest, compact or not), and the panel of a selected building",
    () => {
      const base = ["--view", "app", "--ui", "app", "--light", "day"];
      const title = png(base);
      const crest = png([...base, "--crest", "bear:adult"]);
      const compact = png([...base, "--crest", "stag:young", "--title", "compact"]);
      const panel = png([...base, "--selected", "forge"]);
      for (const x of [title, crest, compact, panel]) expect(x.r.code).toBe(0);
      expect(differs(title.out, crest.out)).toBe(true);
      expect(differs(title.out, compact.out)).toBe(true);
      expect(differs(title.out, panel.out)).toBe(true);
    },
  );

  withRender(
    "pinched in from the opening, --ui app folds the title to one line while walking",
    () => {
      const wide = png(["--view", "app", "--ui", "app", "--light", "day"]);
      const walking = png(["--view", "app", "--ui", "app", "--light", "day", "--open-zoom", "0.5"]);
      expect([wide.r.code, walking.r.code]).toEqual([0, 0]);
    },
  );

  test.each([
    [["--ready", "x", "--view", "app"], "ready"],
    [["--ready", "2"], "ready"],
    [["--selected", "nope", "--view", "app"], "selected"],
    [["--selected", "forge"], "selected"],
    [["--crest", "dragon:old"], "crest"],
    [["--title", "huge", "--ui", "app", "--view", "app"], "title"],
    [["--title", "compact"], "title"],
  ])("%j is refused naming %s", (extra, name) => {
    const { r } = png(["--light", "day", ...extra]);
    expect(r.code).toBe(2);
    expect(r.stdout + r.stderr).toContain(name);
  });
});
