#!/usr/bin/env node
// Check of Appendix C0: a JSON file changed since the task's base must hold the same data;
// only its formatting may differ. Config files whose content is meant to change are skipped.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { isDeepStrictEqual } from "node:util";

const branch = process.argv[2] ?? "feat/village-engine";
const git = (...args) =>
  execFileSync("git", args, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
const base = git("merge-base", "HEAD", branch).trim();
const skip =
  /^(package(-lock)?\.json|biome\.json|knip\.json|tsconfig\.json|docs\/architecture\/engine\/)/;
const files = git("diff", "--name-only", "--diff-filter=M", base, "HEAD")
  .split("\n")
  .filter((f) => f.endsWith(".json") && !skip.test(f));
const different = files.filter(
  (f) =>
    !isDeepStrictEqual(
      JSON.parse(git("show", `${base}:${f}`)),
      JSON.parse(fs.readFileSync(f, "utf8")),
    ),
);
process.stdout.write(
  `${files.length} JSON file(s) reformatted, ${different.length} with different data\n`,
);
for (const f of different) process.stdout.write(`  data changed: ${f}\n`);
process.exit(different.length ? 1 : 0);
