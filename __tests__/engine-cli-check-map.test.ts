/** @jest-environment node */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { distance, type Row, TARGETS, TOLERANCE } from "@/tools/engine/look";
import { renderInstalled } from "@/tools/engine/png/index";
import { run } from "@/tools/engine/run";

// Bakes and decodes PNGs, which CI runs once the render libraries are installed.
jest.setTimeout(60_000);

const withRender = renderInstalled() ? test : test.skip;
const FIXTURES = path.resolve(__dirname, "fixtures/engine/look");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "engine-cli-check-map-"));
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

const ROWS = [
  "cornersClosed",
  "largestFlat",
  "nearBlack",
  "valueRange",
  "villageWidth",
  "warmAccent",
] as const;
type MapRow = (typeof ROWS)[number];
type Report = {
  ok: boolean;
  id: string;
  rows: Record<
    MapRow,
    { value: number; target: [number, number]; meets: boolean; reference: number | null }
  >;
  images: string[];
  errors?: { path: string }[];
};

let n = 0;
const setup = (fixture?: string) => {
  const dir = path.join(tmp, `m${n++}`);
  fs.mkdirSync(dir);
  const look = path.join(dir, "look.json");
  if (fixture) fs.copyFileSync(path.join(FIXTURES, `${fixture}.json`), look);
  return { out: path.join(dir, "out"), look };
};
const map = (argv: string[], fixture?: string, extra: string[] = []) => {
  const { out, look } = setup(fixture);
  const r = run(["check", "map", ...argv, "--out", out, "--json", ...extra], { look });
  return { r, out, look, report: JSON.parse(r.stdout) as Report };
};

describe("check map input", () => {
  test.each(["0", "13", "1.5", "x"])("level %s exits 2 naming level", (level) => {
    const r = run(["check", "map", "--level", level, "--light", "day", "--json"]);
    expect(r.code).toBe(2);
    expect(JSON.parse(r.stdout).errors[0].path).toBe("level");
  });

  test("a stray argument after the map flags exits 2 naming argument", () => {
    const r = run(["check", "map", "--level", "1", "--light", "day", "extra", "--json"]);
    expect(r.code).toBe(2);
    expect(JSON.parse(r.stdout).errors[0].path).toBe("argument");
  });

  test("an unknown flag exits 2 and its expected list names --level and --light", () => {
    const r = run(["check", "map", "--level", "1", "--light", "day", "--bogus", "--json"]);
    expect(r.code).toBe(2);
    const error = JSON.parse(r.stdout).errors[0];
    expect(error.path).toBe("flag");
    expect(error.expected).toContain("--level");
    expect(error.expected).toContain("--light");
  });

  test("a light that is not day or night exits 2 naming light", () => {
    const r = run(["check", "map", "--level", "1", "--light", "dusk", "--json"]);
    expect(r.code).toBe(2);
    expect(JSON.parse(r.stdout).errors[0].path).toBe("light");
  });

  test("the level and light are checked before the render", () => {
    const empty = fs.mkdtempSync(path.join(tmp, "empty-"));
    const r = run(["check", "map", "--level", "99", "--light", "day", "--json"], {
      renderDir: empty,
    });
    expect(r.code).toBe(2);
    expect(JSON.parse(r.stdout).errors[0].path).toBe("level");
  });

  test("exits 3 with ok false when tools/render is not installed", () => {
    const empty = fs.mkdtempSync(path.join(tmp, "empty-"));
    const r = run(["check", "map", "--level", "1", "--light", "day", "--json"], {
      renderDir: empty,
    });
    expect(r.code).toBe(3);
    expect(JSON.parse(r.stdout)).toMatchObject({ ok: false });
  });
});

describe("check map", () => {
  withRender("level 1 day reports the six rows, their bands, and writes the one png", () => {
    const { r, out, report } = map(["--level", "1", "--light", "day"]);
    expect(r.code).toBe(0);
    expect(report.ok).toBe(true);
    expect(report.id).toBe("map:1:day");
    expect(Object.keys(report.rows).sort()).toEqual([...ROWS]);
    for (const row of ROWS) {
      const { value, target, meets, reference } = report.rows[row];
      expect(typeof value).toBe("number");
      expect(target).toEqual(TARGETS.day[row]);
      expect(meets).toBe(value >= target[0] && value <= target[1]);
      expect(reference).toBeNull();
    }
    const png = path.join(out, "map-1-day.png");
    expect(report.images).toEqual([png]);
    expect(fs.readFileSync(png).subarray(1, 4).toString()).toBe("PNG");
    expect(fs.readdirSync(out).filter((f) => f.endsWith(".png"))).toEqual(["map-1-day.png"]);
  });

  withRender("night reads the night bands and names its own png", () => {
    const { out, report } = map(["--level", "1", "--light", "night"]);
    expect(report.id).toBe("map:1:night");
    expect(report.rows.warmAccent.target).toEqual([0.03, 0.15]);
    expect(report.images).toEqual([path.join(out, "map-1-night.png")]);
  });

  withRender("a reference no row can be worse than is ok, exit 0, and is echoed", () => {
    const { r, report } = map(["--level", "1", "--light", "day"], "map-lenient");
    expect(r.code).toBe(0);
    expect(report.ok).toBe(true);
    expect(report.rows.villageWidth.reference).toBe(0);
    expect(report.rows.largestFlat.reference).toBe(1);
  });

  withRender("a missing entry for the map id is a null reference, not a failure", () => {
    const { r, report } = map(["--level", "1", "--light", "night"], "map-lenient");
    expect(r.code).toBe(0);
    expect(report.rows.nearBlack.reference).toBeNull();
  });

  withRender(
    "a reference at the band fails exactly when a row is worse beyond the tolerance",
    () => {
      const { r, report } = map(["--level", "1", "--light", "day"], "map-band");
      const worseRow = ROWS.some(
        (row) =>
          distance(row as Row, report.rows[row].value, "day") >
          distance(row as Row, report.rows[row].reference ?? 0, "day") + TOLERANCE,
      );
      expect(report.ok).toBe(!worseRow);
      expect(r.code).toBe(worseRow ? 1 : 0);
      expect(r.code).toBe(1);
      expect(report.ok).toBe(false);
      expect(report.rows.cornersClosed.reference).toBe(3);
      // G8L-09b's 1:1 opening brought the west forest into the north-west and south-west corners: 2, in the band. Measured
      // 1 on 2026-12-04 (not bisected; the forest starts at 13 since 2026-11-29), which is now worse than the reference 3
      // beyond the tolerance: the row that fails now, reported to the owner as a look signal
      expect(report.rows.cornersClosed.value).toBe(1);
      expect(
        distance("cornersClosed", report.rows.cornersClosed.value, "day") >
          distance("cornersClosed", 3, "day") + TOLERANCE,
      ).toBe(true);
      // largestFlat was the named failure (above the band and the 0.05 reference); on 2026-12-04 it is within the
      // tolerance, measured, and cornersClosed above is the failing row
      expect(
        distance("largestFlat", report.rows.largestFlat.value, "day") >
          distance("largestFlat", 0.05, "day") + TOLERANCE,
      ).toBe(false);
      expect(report.rows.villageWidth.reference).toBe(0.8);
    },
  );

  withRender("meets false alone never fails the command", () => {
    const { r, report } = map(["--level", "1", "--light", "day"], "map-lenient");
    expect(r.code).toBe(report.ok ? 0 : 1);
    expect(report.ok).toBe(true);
    // cornersClosed meets its band since G8L-09b's framing (2); nearBlack is the row that misses it
    expect(report.rows.nearBlack.value).toBe(0);
    expect(report.rows.nearBlack.meets).toBe(false);
  });

  withRender(
    "--update writes this id's six values, sorted, keeps the others, then references equal them",
    () => {
      const { out, look } = setup("map-band");
      const argv = ["check", "map", "--level", "1", "--light", "day", "--out", out, "--json"];
      const first = run([...argv, "--update"], { look });
      expect(first.code).toBe(0);
      const text = fs.readFileSync(look, "utf8");
      const written = JSON.parse(text) as Record<string, Record<string, number>>;
      expect(Object.keys(written)).toEqual(["map:1:day", "map:2:day"]);
      expect(written["map:2:day"]).toEqual({ villageWidth: 0.5 });
      const entry = written["map:1:day"] ?? {};
      expect(Object.keys(entry)).toEqual([...ROWS]);
      const report = JSON.parse(first.stdout) as Report;
      for (const row of ROWS) {
        expect(entry[row]).toBe(report.rows[row].value);
        expect(report.rows[row].reference).toBe(report.rows[row].value);
      }
      const second = JSON.parse(run(argv, { look }).stdout) as Report;
      expect(second.ok).toBe(true);
    },
  );
});
