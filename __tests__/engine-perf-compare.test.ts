/** @jest-environment node */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const root = process.cwd();
const fx = path.join(root, "__tests__/fixtures/engine/perf");
const run = (name: string) => path.join(fx, "compare", name);

function compare(...runs: string[]) {
  const r = spawnSync("node", ["scripts/iso/perf-compare.mjs", ...runs], {
    cwd: root,
    encoding: "utf8",
  });
  const lines = r.stdout.split("\n");
  return {
    status: r.status,
    stdout: r.stdout,
    line: (figure: string) => lines.find((l) => l.startsWith(figure)),
  };
}

describe("perf-compare: a figure is red only when two runs in a row are worse", () => {
  test("one bad run out of three passes", () => {
    const r = compare(run("base"), run("base"), run("bad"));
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("green");
  });

  test("two bad runs in a row fail and name the figure that regressed", () => {
    const r = compare(run("base"), run("bad"), run("bad"));
    expect(r.status).toBe(1);
    expect(r.line("map-ready")).toContain("REGRESSION");
    const pss = r.line("pss");
    assert(pss);
    expect(pss).not.toContain("REGRESSION");
    expect(r.stdout).toContain("red");
  });

  test("two improved runs pass", () => {
    expect(compare(run("base"), run("good"), run("good")).status).toBe(0);
  });

  test("two runs can never be red", () => {
    expect(compare(run("base"), run("bad")).status).toBe(0);
  });

  test("a run without a summary is a usage error", () => {
    const empty = fs.mkdtempSync(path.join(os.tmpdir(), "perf-compare-empty-"));
    expect(compare(run("base"), empty, run("base")).status).toBe(2);
  });

  test("a figure 10 % worse twice stays under the 15 % threshold", () => {
    expect(compare(run("base"), run("slight"), run("slight")).status).toBe(0);
  });
});

describe("perf-summary.sh: marks, jank columns and the round trip", () => {
  let tmp = "";
  let summary = "";
  beforeAll(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), "perf-summary-"));
    fs.cpSync(path.join(fx, "raw"), tmp, { recursive: true });
    const r = spawnSync("bash", ["scripts/iso/perf-summary.sh", tmp], {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, PATH: "/usr/bin:/bin" },
    });
    assert.equal(r.status, 0, r.stderr);
    summary = fs.readFileSync(path.join(tmp, "summary.md"), "utf8");
  });

  const cells = (row: string) =>
    row
      .split("|")
      .slice(1, -1)
      .map((c) => c.trim());

  test("every mark is one row, relative to the first mark of each run, rounded to ms", () => {
    const rows = summary.split("\n").filter((l) => l.startsWith("| tiles decoded |"));
    expect(rows).toHaveLength(1);
    expect(cells(rows[0] ?? "").slice(0, 3)).toEqual(["tiles decoded", "900", "950"]);
    const get = (n: string) =>
      cells(summary.split("\n").find((l) => l.startsWith(`| ${n} |`)) ?? "").slice(0, 3);
    expect(get("mount")).toEqual(["mount", "0", "0"]);
    expect(get("first commit")).toEqual(["first commit", "100", "120"]);
    expect(get("ground loaded")).toEqual(["ground loaded", "500", "600"]);
    expect(get("ready")).toEqual(["ready", "1300", "1400"]);
  });

  test("frame-timeline jank columns exist and a missing trace_processor_shell reads not measured", () => {
    expect(summary).toContain("Buffer Stuffing");
    expect(summary).toContain("App Deadline Missed");
    const row = summary.split("\n").find((l) => l.startsWith("| pan-framing | 1 |"));
    assert(row);
    expect(cells(row)).toContain("6");
    expect(row).toContain("not measured");
  });

  test("compare reads the generated summary: pss 283.2, map-ready and map-delta medians", () => {
    const r = compare(tmp, tmp);
    expect(r.status).toBe(0);
    expect(r.line("pss")).toContain("283.2");
    expect(r.line("map-ready")).toContain("1400");
    expect(r.line("map-delta")).toContain("1300");
  });
});
