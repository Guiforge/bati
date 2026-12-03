#!/usr/bin/env node
// The fast gate's tests: the suites related to the files the task changed, with the coverage of the
// engine files among them. Run 9 lost two merges (R-32, G7-15) to tools/engine's 100 % of functions,
// seen only by the full suite 20 min after the merge. A folder's 100 % in jest.engine.config.js holds only if
// each of its files is at 100 %, so each changed file is held to its folder's 100 % metrics;
// thresholds under 100 are aggregates no single file can be held to, and stay the full suite's.
// Only the related suites run (Guillaume, 2026-11-19): the whole suite runs at the end of a wave.
// A changed engine file that no suite reaches fails here ("No tests found"), as it would at 0 %.
// shortcut: engine folders only (src/engine, tools/engine); other folders stay the full suite's
// until a merge is lost there too.
// Usage: node tools/harness/coverage-changed.mjs <branch>
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";

const branch = process.argv[2];
if (!branch) throw new Error("usage: coverage-changed.mjs <branch>");
const ENGINE = ["./src/engine/", "./tools/engine/"];
const git = (...a) => execFileSync("git", a, { encoding: "utf8" }).trim();
const jest = createRequire(import.meta.url)("../../jest.engine.config.js");
const base = git("merge-base", "HEAD", branch);

// committed, staged and unstaged changes since the branch, and new files not yet added
const changed = [
  ...git("diff", "--name-only", "--diff-filter=AMR", base).split("\n"),
  ...git("ls-files", "--others", "--exclude-standard").split("\n"),
].filter((f) => f && fs.existsSync(f));
if (changed.length === 0) {
  process.stdout.write("no file changed since the branch: no related suite\n");
  process.exit(0);
}

const threshold = {};
for (const f of changed) {
  const file = `./${f}`;
  if (!/\.tsx?$/.test(f) || f.endsWith(".d.ts")) continue;
  const folder = ENGINE.filter((k) => file.startsWith(k)).sort((a, b) => b.length - a.length)[0];
  if (!folder) continue;
  const hundred = Object.entries(jest.coverageThreshold[folder]).filter(([, v]) => v === 100);
  if (hundred.length) threshold[file] = Object.fromEntries(hundred);
}
const held = Object.keys(threshold);
process.stdout.write(
  `engine files held to 100 %: ${held.length ? `\n${held.join("\n")}` : "none"}\n`,
);
const coverage = held.length
  ? [
      "--coverage",
      ...held.map((f) => `--collectCoverageFrom=${f.slice(2)}`),
      `--coverageThreshold=${JSON.stringify(threshold)}`,
      "--coverageReporters=text",
    ]
  : ["--passWithNoTests"];
const r = spawnSync(
  "npx",
  [
    "jest",
    "-c",
    "jest.engine.config.js",
    ...coverage,
    "--testTimeout=60000",
    "--findRelatedTests",
    ...changed,
  ],
  { stdio: "inherit" },
);
process.exit(r.status ?? 1);
