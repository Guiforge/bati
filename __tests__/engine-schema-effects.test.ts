/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { validateContent } from "@/tools/engine/validate";

const read = (file: string): unknown => JSON.parse(readFileSync(file, "utf8"));
const errorsOf = (data: unknown) => validateContent("effects", data);
const sparks = {
  kind: "particles",
  particle: "spark",
  count: 3,
  size: 8,
  family: "signal",
};

const B = "content/village/effects/blockout/reveal_burst.webp";
const art = { day: B, night: B, anchor: [64, 108], production: false };

describe("effects presets schema", () => {
  test("the real presets.json has no error", () => {
    expect(errorsOf(read("content/village/effects/presets.json"))).toEqual([]);
  });

  test("a preset of an unknown kind is reported at its kind", () => {
    const data = read(join(__dirname, "fixtures/engine/content/effects.bad-unknown-kind.json"));
    expect(errorsOf(data)).toEqual([expect.objectContaining({ path: "effects.boom.kind" })]);
  });

  test("an unknown key on a preset is reported at the preset", () => {
    expect(errorsOf({ sparks: { ...sparks, extra: 1 } })).toEqual([
      expect.objectContaining({ path: "effects.sparks" }),
    ]);
  });

  // G8L-28: the cost field is gone (nothing read it); a preset that still carries one is refused
  test("a cost on a preset is reported at the preset", () => {
    expect(errorsOf({ sparks: { ...sparks, cost: 1 } })).toEqual([
      expect.objectContaining({ path: "effects.sparks" }),
    ]);
  });

  test("a sheet with no fps is reported at fps with found null", () => {
    const sheet = {
      ...art,
      kind: "sheet",
      sheet: "burst",
      columns: 4,
      rows: 2,
      holds: [0, 1],
      rest: 0,
      family: "growth",
    };
    expect(errorsOf({ burst: sheet })).toEqual([
      expect.objectContaining({ path: "effects.burst.fps", found: null }),
    ]);
  });

  test("a well-formed preset of every kind has no error", () => {
    expect(
      errorsOf({
        a: sparks,
        b: { kind: "glow", light: "fire", breath: 0.42, family: "lights" },
        c: { kind: "rotate", turnsPerCycle: 0.5, restShare: 0.15, family: "wind" },
        d: { kind: "sway", family: "wind" },
        e: { kind: "shimmer", count: 4, radius: 3, family: "water" },
        f: { kind: "magic", params: "observatory", family: "lights" },
      }),
    ).toEqual([]);
  });

  const sheet = {
    ...art,
    kind: "sheet",
    sheet: "burst",
    columns: 4,
    rows: 2,
    fps: 12,
    holds: [0, 1],
    rest: 0,
    family: "growth",
  };

  test("a particles count of 0 is reported at count, as positive", () => {
    expect(errorsOf({ p: { ...sparks, count: 0 } })).toEqual([
      expect.objectContaining({
        path: "effects.p.count",
        found: "0",
        expected: expect.stringContaining("positive"),
      }),
    ]);
  });

  test("a hold past the last frame is reported at holds, as a frame of the sheet", () => {
    expect(errorsOf({ s: { ...sheet, holds: [0, 8] } })).toEqual([
      expect.objectContaining({
        path: "effects.s.holds",
        expected: expect.stringContaining("frame of the sheet"),
      }),
    ]);
  });

  test("a rest frame past the last frame is reported at rest, as a frame of the sheet", () => {
    expect(errorsOf({ s: { ...sheet, rest: 8 } })).toEqual([
      expect.objectContaining({
        path: "effects.s.rest",
        found: "8",
        expected: expect.stringContaining("frame of the sheet"),
      }),
    ]);
  });

  test("a sheet preset production true under blockout is reported at production", () => {
    expect(errorsOf({ s: { ...sheet, production: true } })).toEqual([
      expect.objectContaining({ path: "effects.s.production", expected: "false under blockout" }),
    ]);
  });

  test("a sheet preset with one null image, or a bad path, is reported", () => {
    expect(errorsOf({ s: { ...sheet, night: null } })).toHaveLength(1);
    expect(errorsOf({ s: { ...sheet, day: "x/../y.webp" } })).toEqual([
      expect.objectContaining({ path: "effects.s.day" }),
    ]);
    expect(errorsOf({ s: { ...sheet, day: null, night: null } })).toEqual([]);
  });

  test("a sheet preset without anchor is reported at anchor", () => {
    const { anchor: _a, ...bare } = sheet;
    expect(errorsOf({ s: bare })).toEqual([expect.objectContaining({ path: "effects.s.anchor" })]);
  });
});
