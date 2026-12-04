#!/usr/bin/env node
// Compare the summary.md of 2 or 3 perf runs, oldest first: node scripts/iso/perf-compare.mjs <run> <run> [<run>]
// A run is a dir holding summary.md, or the file. Reads (all lower is better, "-" = not measured, skipped):
// map-ready and map-delta from the "Median map-ready: N ms ...; median map-delta: N ms" line,
// "missed % pan-*" from the 4th cell of the pan rows of "## Pans", pss and views from the data row
// under "## meminfo-12" (1st and 4th cells).
// Rule (SPEC "The ladder", rung 1): red only with 3 runs a,b,c when a figure is more than 15 % worse
// (a zero baseline is strict: any increase over 0, twice, is red) than a in both b and c, i.e. a band twice in a row against the same AVD. Exit 0 green, 1 red, 2 usage or unreadable run.
import fs from "node:fs";
import path from "node:path";

const paths = process.argv.slice(2);
if (paths.length < 2 || paths.length > 3) {
  process.stderr.write("usage: perf-compare.mjs <run> <run> [<run>]  (oldest first)\n");
  process.exit(2);
}

const cells = (row) =>
  row
    .split("|")
    .slice(1, -1)
    .map((c) => c.trim());
const num = (s) => (s !== undefined && /^-?[0-9.]+$/.test(s) ? Number(s) : undefined);

function figures(text) {
  const f = {};
  const lines = text.split("\n");
  const med = /Median map-ready: (\S+) ms.*median map-delta: (\S+) ms/.exec(text);
  if (med) {
    f["map-ready"] = num(med[1]);
    f["map-delta"] = num(med[2]);
  }
  for (const ph of ["pan-0.6", "pan-framing", "pan-max"]) {
    const row = lines.find((l) => l.startsWith(`| ${ph} |`));
    if (row) f[`missed % ${ph}`] = num(cells(row)[3]);
  }
  const at = lines.findIndex((l) => l.startsWith("## meminfo-12"));
  const row = at < 0 ? undefined : lines.slice(at).find((l) => /^\| *[0-9]/.test(l));
  if (row) {
    f.pss = num(cells(row)[0]);
    f.views = num(cells(row)[3]);
  }
  return f;
}

const runs = paths.map((p) => {
  try {
    const file = fs.statSync(p).isDirectory() ? path.join(p, "summary.md") : p;
    return figures(fs.readFileSync(file, "utf8"));
  } catch (e) {
    process.stderr.write(`perf-compare: cannot read ${p}: ${e.message}\n`);
    return process.exit(2);
  }
});

const red = [];
for (const name of new Set(runs.flatMap((r) => Object.keys(r)))) {
  const v = runs.map((r) => r[name]);
  if (v.some((x) => x === undefined)) continue;
  const [a, b, c] = v;
  const worse = (x) => x > a + Math.abs(a) * 0.15 && x > a;
  const bad = c !== undefined && worse(b) && worse(c);
  if (bad) red.push(name);
  process.stdout.write(`${name}: ${v.join(" -> ")}${bad ? " REGRESSION" : ""}\n`);
}
process.stdout.write(
  red.length ? `perf-compare: red (${red.join(", ")})\n` : "perf-compare: green\n",
);
process.exit(red.length ? 1 : 0);
