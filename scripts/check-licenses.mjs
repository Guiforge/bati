// CI and pre-commit gate: fails on a shipped dependency whose licence is on the blocklist
// (scripts/license-lib.ts). A blocklist on purpose: an allowlist would turn main red every time
// somebody adds an MIT package, and it checks the npm tree, which is what Metro bundles, plus the lockfiles of tools/render and tools/atelier.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { blockedLicenses } from "./license-lib.ts";

const report = JSON.parse(
  execFileSync(
    "npx",
    [
      "--yes",
      "license-checker-rseidelsohn@4.4.2",
      "--production",
      "--excludePrivatePackages",
      "--json",
    ],
    { encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "inherit"] },
  ),
);
const count = Object.keys(report).length;
// An empty report would pass every rule, and a missing node_modules produces one.
if (count === 0) {
  process.stderr.write("::error::license-checker read no packages; run npm ci\n");
  process.exit(1);
}
// tools/render and tools/atelier ship nothing but sit outside the root tree (npm run render:setup,
// atelier:setup); each lockfile records each package's licence, so they are checked without being installed.
const tools = ["tools/render", "tools/atelier"].flatMap((dir) =>
  Object.entries(JSON.parse(readFileSync(`${dir}/package-lock.json`, "utf8")).packages)
    .filter(([path]) => path)
    .map(([path, pkg]) => [`${dir} ${path}`, pkg]),
);
const unlicensed = tools.filter(([, pkg]) => !pkg.license).map(([path]) => path);
for (const path of unlicensed) process.stderr.write(`::error::no licence: ${path}\n`);
const bad = [
  ...blockedLicenses(report),
  ...blockedLicenses(
    Object.fromEntries(tools.map(([path, pkg]) => [path, { licenses: pkg.license }])),
  ),
];
for (const line of bad) process.stderr.write(`::error::blocked licence: ${line}\n`);
if (bad.length || unlicensed.length) process.exit(1);
process.stdout.write(
  `Licences: ${count} shipped packages, ${tools.length} in tools/render and tools/atelier, none blocked\n`,
);
