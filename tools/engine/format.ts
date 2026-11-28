// Final text of a generated file: piped through Biome as the commit hook does, so a re-run changes nothing.
import { spawnSync } from "node:child_process";
import { join } from "node:path";

export const ROOT = join(__dirname, "../..");

export function formatWithBiome(path: string, text: string): string {
  const r = spawnSync(
    join(ROOT, "node_modules/.bin/biome"),
    ["check", "--write", `--stdin-file-path=${path}`],
    { input: text, encoding: "utf8", cwd: ROOT },
  );
  if (r.status !== 0 || !r.stdout)
    throw new Error(`biome failed on ${path}: ${r.error?.message ?? ""}${r.stderr}${r.stdout}`);
  return r.stdout;
}
