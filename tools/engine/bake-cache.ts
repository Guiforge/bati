// G8L-73: the bake's result cache. A stage's output (encoded webp bytes and a little metadata) is kept under a key that
// hashes the bake's own source (BAKE_SOURCES: any code or constant change misses everything) and the stage's content
// inputs (the caller's `parts`: scenes, map data, the bytes of every image it reads). A hit hands back the same bytes a
// recompute would write; BATI_BAKE_FULL=1 never reads the cache (it still fills it). Rule: an incremental bake equals a
// full one, byte for byte; a key that misses an input breaks it, so a stage puts every input it reads in `parts`.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./format";

/** The code whose every byte shapes the bake, beside what the process loaded: a change here misses every key. */
export const BAKE_SOURCES = ["tools/engine", "tools/render", "src/engine", "constants"] as const;
const SKIP = new Set(["node_modules"]);

const sha = (b: Buffer | string) => createHash("sha256").update(b).digest("hex");

function files(root: string, dir: string): string[] {
  const abs = path.join(root, dir);
  if (!fs.existsSync(abs)) return [];
  return fs
    .readdirSync(abs, { withFileTypes: true })
    .filter((e) => !SKIP.has(e.name))
    .flatMap((e) =>
      e.isDirectory()
        ? files(root, path.join(dir, e.name))
        : e.isFile()
          ? [path.join(dir, e.name)]
          : [],
    );
}

/** The repo's code modules this process has loaded (components, db, locales the engine imports), content aside:
 * content reaches a key through the stage's own `parts`, so a decor change can leave other levels baked. */
function loadedCode(): string[] {
  return Object.keys(require.cache)
    .filter((f) => f.startsWith(`${ROOT}${path.sep}`))
    .map((f) => path.relative(ROOT, f))
    .filter((f) => !f.split(path.sep).some((d) => d === "node_modules" || d === "content"));
}

/** The sha256 over every file of `roots` and `extra` under `root` (path and bytes, sorted, once each) and the env the
 * bake reads. */
export function sourcesDigest(
  roots: readonly string[] = BAKE_SOURCES,
  extra: readonly string[] = loadedCode(),
  root = ROOT,
): string {
  const h = createHash("sha256");
  for (const f of [...new Set([...roots.flatMap((d) => files(root, d)), ...extra])].sort())
    h.update(`${f}\0${sha(fs.readFileSync(path.join(root, f)))}\0`);
  // day-look.ts picks its look from the env at bake time
  h.update(`BATI_DAY_LOOK=${process.env.BATI_DAY_LOOK ?? ""}`);
  return h.digest("hex");
}

let sources: string | undefined;
/** The key of one output: the bake's source and the stage's content inputs. */
export function bakeKey(stage: string, ...parts: unknown[]): string {
  sources ??= sourcesDigest();
  return sha(JSON.stringify([sources, stage, ...parts]));
}

/** The sha256 of a repo file's bytes, null when it does not exist: an image a stage reads goes in its key this way. */
export const fileDigest = (rel: string): string | null => {
  const f = path.join(ROOT, rel);
  return fs.existsSync(f) ? sha(fs.readFileSync(f)) : null;
};

const cacheRoot = () =>
  path.join(process.env.ENGINE_CACHE ?? path.join(ROOT, "node_modules/.cache"), "bake");
const full = () => process.env.BATI_BAKE_FULL === "1";

/** What a stage hands the cache: its encoded files and the JSON it needs to write them back. */
type Baked<M> = { meta: M; files: Buffer[] };

const entryDir = (key: string) => path.join(cacheRoot(), key.slice(0, 2), key);

/** The kept output under `key`, null when there is none or the bake is full (`fresh`: read even then, for an output
 * this very bake's children just kept). */
export function lookup<M>(key: string, fresh = false): Baked<M> | null {
  const dir = entryDir(key);
  const metaFile = path.join(dir, "meta.json");
  if ((full() && !fresh) || !fs.existsSync(metaFile)) return null;
  const { meta, count } = JSON.parse(fs.readFileSync(metaFile, "utf8")) as {
    meta: M;
    count: number;
  };
  return {
    meta,
    files: Array.from({ length: count }, (_, i) => fs.readFileSync(path.join(dir, `${i}.bin`))),
  };
}

/** Whether `key` has a kept output a non-full bake would read. */
export const isKept = (key: string): boolean =>
  !full() && fs.existsSync(path.join(entryDir(key), "meta.json"));

/** `out` kept under `key`, written beside then renamed: a killed bake never leaves half an entry. */
export function keep<M>(key: string, out: Baked<M>): Baked<M> {
  const dir = entryDir(key);
  fs.mkdirSync(path.dirname(dir), { recursive: true });
  const tmp = fs.mkdtempSync(`${dir}.tmp-`);
  for (const [i, b] of out.files.entries()) fs.writeFileSync(path.join(tmp, `${i}.bin`), b);
  fs.writeFileSync(
    path.join(tmp, "meta.json"),
    JSON.stringify({ meta: out.meta, count: out.files.length }),
  );
  fs.rmSync(dir, { recursive: true, force: true });
  fs.renameSync(tmp, dir);
  return out;
}

/** The stage's output under `key`: the kept copy when there is one (and the bake is not full), else `run()`, kept. */
export const cached = <M>(key: string, run: () => Baked<M>, fresh = false): Baked<M> =>
  lookup<M>(key, fresh) ?? keep(key, run());

/**
 * How many children a parallel stage runs, BATI_BAKE_JOBS (default 6): a ground level's child peaked at 390 MB (level 12,
 * 2026-11-27), so 6 of them beside the parent bake (~550 MB) and the idle content-main hold the bake under 4 GB. The
 * output never depends on it: each child keeps its outputs under their keys, read back in the parent's own order.
 */
export function bakeJobs(): number {
  const n = Number(process.env.BATI_BAKE_JOBS ?? 6);
  if (!Number.isInteger(n) || n < 1)
    throw new Error(`BATI_BAKE_JOBS=${process.env.BATI_BAKE_JOBS}: a whole number from 1`);
  return n;
}

/** `command` run over `args`, `per` of them a child, at most `jobs` children at once (xargs -P; -x: a line too long
 * fails instead of splitting a group), throwing when one fails. */
export function inChildren(
  command: readonly string[],
  args: readonly string[],
  jobs: number,
  per = 1,
): void {
  if (!args.length) return;
  execFileSync("xargs", ["-0", "-x", "-n", String(per), "-P", String(jobs), ...command], {
    input: args.join("\0"),
    stdio: ["pipe", "inherit", "inherit"],
  });
}

const CODEC = path.join(ROOT, "tools/render/codec.mjs");

/** tools/render/codec.mjs `head...` over `items` split across at most `jobs` children, in whole groups of `group` (a
 * decode's path and name pairs): each output is a function of its own input, so the split never shows in the bytes. */
export function codecInChildren(
  head: readonly string[],
  items: readonly string[],
  jobs = bakeJobs(),
  group = 1,
): void {
  const per = Math.max(1, Math.ceil(items.length / group / jobs)) * group;
  inChildren([process.execPath, CODEC, ...head], items, jobs, per);
}

/** One line per stage on stderr, the seconds since `since` (a performance.now()): where the bake's time goes; returns
 * now, the next stage's start. */
export function lap(stage: string, since: number): number {
  const now = performance.now();
  console.error(`bake: ${stage} ${((now - since) / 1000).toFixed(1)} s`);
  return now;
}
