/** @jest-environment node */
// `film --ritual` and the png flags that frame a close view, through run() the way a person calls it: a rank ritual
// and a level ritual each give a contact sheet that differs from the plain film of the same instants, and every
// flag that names nothing is refused with its name.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { decodePng } from "@/tools/engine/diff";
import { renderInstalled } from "@/tools/engine/png/index";
import { run } from "@/tools/engine/run";

jest.setTimeout(240_000);
const withRender = renderInstalled() ? test : test.skip;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "engine-cli-film-ritual-"));
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

let n = 0;
const film = (extra: string[], level = "12") => {
  const out = path.join(tmp, `f${n++}.png`);
  const r = run([
    "film",
    "--level",
    level,
    "--light",
    "day",
    "--scale",
    "0.2",
    "--from",
    "0",
    "--to",
    "600",
    "--step",
    "600",
    "--out",
    out,
    ...extra,
    "--json",
  ]);
  return { r, out };
};
const pixels = (f: string) => Buffer.from(decodePng(fs.readFileSync(f)).data);
const png = (extra: string[]) =>
  run([
    "png",
    "--level",
    "12",
    "--light",
    "day",
    "--scale",
    "0.2",
    "--out",
    path.join(tmp, `p${n++}.png`),
    ...extra,
    "--json",
  ]);
const said = (r: { stdout: string; stderr: string }) => r.stdout + r.stderr;

describe("film --ritual", () => {
  withRender("a rank ritual lays the change over the plain film, and takes a caption", () => {
    const plain = film([]);
    const rank = film(["--ritual", "quarry:1-2"]);
    const caption = film([
      "--ritual",
      "quarry:1-2",
      "--caption",
      "assets/images/village/iso/rituel/dust_0_0.day.webp",
    ]);
    for (const x of [plain, rank, caption]) expect(x.r.code).toBe(0);
    expect(pixels(rank.out).equals(pixels(plain.out))).toBe(false);
  });

  withRender("a level ritual draws the level without its new pieces, and with them", () => {
    const plain = film([]);
    // with the caption's line, whose opacity follows the main piece's peak (the level plan's fade)
    const level = film([
      "--ritual",
      "level",
      "--caption",
      "assets/images/village/iso/rituel/dust_0_0.day.webp",
    ]);
    expect(level.r.code).toBe(0);
    expect(pixels(level.out).equals(pixels(plain.out))).toBe(false);
  });

  test.each([
    [["--ritual", "nonsense"], "12"],
    [["--ritual", "quarry:3-2"], "12"],
    [["--ritual", "nothing_here:1-2"], "12"],
    [["--ritual", "level"], "1"],
  ])("%j at level %s is refused naming the ritual", (extra, level) => {
    const { r } = film(extra, level);
    expect(r.code).toBe(2);
    expect(said(r)).toContain("ritual");
  });
});

describe("png's close view flags", () => {
  test.each([
    [["--view", "app", "--open-zoom", "0"], "open-zoom"],
    [["--view", "app", "--open-zoom", "x"], "open-zoom"],
    [["--zoom", "2"], "zoom"],
    [["--view", "app", "--zoom", "-1"], "zoom"],
    [["--view", "app", "--zoom", "2", "--open-zoom", "2"], "zoom"],
    [["--view", "app", "--focus", "forge"], "focus"],
    [["--view", "app", "--zoom", "2", "--focus", "nope"], "focus"],
    [["--stage-map", "9-8-7-6"], "stage-map"],
    [["--view", "app", "--crop", "forge"], "view"],
  ])("%j is refused naming %s", (extra, name) => {
    const r = png(extra);
    expect(r.code).toBe(2);
    expect(said(r)).toContain(name);
  });

  withRender(
    "--zoom pinches in on the built box, --focus on one building, and both differ from the opening",
    () => {
      const opening = png(["--view", "app"]);
      const close = png(["--view", "app", "--zoom", "2.5"]);
      const focus = png(["--view", "app", "--zoom", "2.5", "--focus", "forge"]);
      for (const r of [opening, close, focus]) expect(r.code).toBe(0);
      const files = [opening, close, focus].map((r) => JSON.parse(r.stdout).out as string);
      expect(pixels(files[0] as string).equals(pixels(files[1] as string))).toBe(false);
      expect(pixels(files[1] as string).equals(pixels(files[2] as string))).toBe(false);
    },
  );

  withRender("--state hero bakes each upgrade's base at its prerequisite's rank, and draws", () => {
    const r = png(["--view", "app", "--state", "hero"]);
    expect(r.code).toBe(0);
  });
});
