// Merges the coverage-final.json each `engine` shard of CI wrote and holds the merged run to the
// thresholds of jest.engine.config.js, per path group, the way jest does (a group is every file under
// its path, its percentage computed over their summed totals). Usage:
//   node scripts/engine-coverage-check.js <dir with the shards' coverage-final.json, searched recursively>
// `--self-check` runs an assert-based check of the merge and the comparison on synthetic data.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
// biome-ignore lint/correctness/noUndeclaredDependencies: a dependency of jest, which is what writes the coverage this reads; adding it to package.json would add a dependency
const { createCoverageMap, createCoverageSummary } = require("istanbul-lib-coverage");

const KEYS = ["statements", "branches", "functions", "lines"];

function findJson(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return findJson(p);
    return e.name === "coverage-final.json" ? [p] : [];
  });
}

/** Every threshold a group misses, as printable lines. `map` is merged coverage, paths absolute. */
function failures(map, thresholds, rootDir) {
  const out = [];
  for (const [group, wanted] of Object.entries(thresholds)) {
    const prefix = path.resolve(rootDir, group);
    const files = map.files().filter((f) => f === prefix || f.startsWith(prefix + path.sep));
    if (files.length === 0) {
      out.push(`${group}: no file covered, jest would report this group as missing`);
      continue;
    }
    const sum = createCoverageSummary();
    for (const f of files) sum.merge(map.fileCoverageFor(f).toSummary());
    for (const k of KEYS) {
      if (wanted[k] === undefined) continue;
      assert(
        wanted[k] >= 0,
        `${group}.${k}: negative thresholds (max uncovered) are not supported`,
      );
      if (sum[k].pct < wanted[k]) out.push(`${group}: ${k} ${sum[k].pct}% is under ${wanted[k]}%`);
    }
  }
  return out;
}

function selfCheck() {
  const file = (name, hit) => ({
    path: name,
    statementMap: { 0: { start: { line: 1, column: 0 }, end: { line: 1, column: 1 } } },
    fnMap: {},
    branchMap: {},
    s: { 0: hit },
    f: {},
    b: {},
  });
  const root = path.resolve("/r");
  // The same file covered by two shards: the hits add up, so the merge sees it covered.
  const map = createCoverageMap({});
  map.merge({ [`${root}/a/x.ts`]: file(`${root}/a/x.ts`, 0) });
  map.merge({ [`${root}/a/x.ts`]: file(`${root}/a/x.ts`, 2) });
  map.merge({ [`${root}/b/y.ts`]: file(`${root}/b/y.ts`, 0) });
  assert.deepEqual(failures(map, { "./a/": { statements: 100 } }, root), []);
  assert.equal(failures(map, { "./b/": { statements: 100 } }, root).length, 1);
  assert.equal(failures(map, { "./c/": { statements: 100 } }, root).length, 1);
  assert.equal(failures(map, { "./": { statements: 50 } }, root).length, 0);
  process.stdout.write("engine-coverage-check self-check ok\n");
}

if (process.argv[2] === "--self-check") {
  selfCheck();
} else {
  const dir = process.argv[2];
  assert(dir, "usage: node scripts/engine-coverage-check.js <dir>");
  const rootDir = path.resolve(__dirname, "..");
  const { coverageThreshold } = require(path.join(rootDir, "jest.engine.config.js"));
  const jsons = findJson(dir);
  assert(jsons.length > 0, `no coverage-final.json under ${dir}`);
  const map = createCoverageMap({});
  for (const j of jsons) map.merge(JSON.parse(fs.readFileSync(j, "utf8")));
  const bad = failures(map, coverageThreshold, rootDir);
  process.stdout.write(`merged ${jsons.length} shard(s), ${map.files().length} files\n`);
  if (bad.length > 0) {
    process.stderr.write(`Coverage threshold not met:\n${bad.join("\n")}\n`);
    process.exit(1);
  }
  process.stdout.write("coverage thresholds met\n");
}
