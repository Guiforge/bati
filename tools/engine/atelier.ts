// The atelier bridge: `render` and `sheet` run scripts/atelier/atelier.js, a headless browser.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Area } from "@/src/engine/core/camera";
import { agreeQuery } from "./agree";
import { ROOT } from "./format";
import type { Box } from "./png/resolve";

/** Why no browser can run (no Playwright, or its Chromium is not on disk), or null when one can. */
export function browserMissing(playwright: string): string | null {
  if (!fs.existsSync(playwright)) return `no Playwright at ${playwright}`;
  const exe: string = require(playwright).chromium.executablePath();
  return fs.existsSync(exe) ? null : `no Chromium at ${exe}`;
}

export function playwrightDir(env: NodeJS.ProcessEnv = process.env): string {
  return env.ATELIER_PLAYWRIGHT ?? path.join(ROOT, "tools/atelier/node_modules/playwright-core");
}

/** The CLI's exit code of an atelier status: 0 and 3 (skipped) stay, anything else, a signal included, is 1. */
export function exitOf(status: number | null): 0 | 1 | 3 {
  return status === 0 || status === 3 ? status : 1;
}

/** Runs the atelier to its end; its output goes to our stderr so stdout stays one JSON line. */
export function spawnAtelier(
  args: readonly string[],
  script = path.join(ROOT, "scripts/atelier/atelier.js"),
): number | null {
  const env = { ...process.env };
  // a build in the engine's own cache, never the shared node_modules/.cache
  if (env.ENGINE_CACHE) env.ATELIER_BUILD ??= path.join(env.ENGINE_CACHE, "atelier-web");
  return spawnSync(process.execPath, [script, ...args], { env, stdio: ["ignore", 2, 2] }).status;
}

type Page = {
  clock: { setFixedTime(t: Date): Promise<void> };
  goto(url: string): Promise<unknown>;
  waitForFunction(fn: string | (() => unknown)): Promise<unknown>;
  evaluate<T>(fn: string | (() => T | Promise<T>)): Promise<T>;
};
export type Browser = {
  newContext(o: {
    viewport: { width: number; height: number };
    deviceScaleFactor: number;
  }): Promise<{ newPage(): Promise<Page> }>;
  close(): Promise<void>;
};
export type Scenes = Record<string, { boxes: Record<string, Box>; area: Area }>;
export type Chromium = { connect(ws: string): Promise<Browser> };

const FIXED_TIME = new Date("2026-11-04T15:00:00Z"); // scripts/atelier/atelier.js JOUR_FIXE
const FADED_IN =
  "(() => { const c = document.querySelector('[data-testid=\"village-camera\"]'); return c !== null && getComputedStyle(c).opacity === '1'; })()";

/** The bridge's boxes of each level's scene, read from the kept atelier. */
export async function boxesIn(
  chromium: Chromium,
  keep: { ws: string; port: number },
  levels: readonly number[],
): Promise<Scenes> {
  const browser = await chromium.connect(keep.ws);
  try {
    const ctx = await browser.newContext({
      viewport: { width: 412, height: 915 },
      deviceScaleFactor: 1,
    });
    const page = await ctx.newPage();
    await page.clock.setFixedTime(FIXED_TIME);
    const scenes: Scenes = {};
    for (const level of levels) {
      await page.goto(`http://127.0.0.1:${keep.port}/?${agreeQuery(level)}`);
      await page.waitForFunction("globalThis.__BATI__ !== undefined");
      await page.evaluate("globalThis.__BATI__.ready()"); // the images are loaded
      await page.waitForFunction(FADED_IN);
      scenes[String(level)] = await page.evaluate<Scenes[string]>(
        "({ boxes: globalThis.__BATI__.boxes(), area: globalThis.__BATI__.state().area })",
      );
    }
    return scenes;
  } finally {
    await browser.close();
  }
}

/** The child entry: argv is the levels, the kept atelier's `{ ws, port }` is read from keepFile; the boxes go to `write` as one JSON line. */
export async function boxesMain(
  argv: readonly string[],
  deps: { chromium: Chromium; keepFile: string; write: (s: string) => void },
): Promise<number> {
  if (!fs.existsSync(deps.keepFile)) return 1;
  const keep = JSON.parse(fs.readFileSync(deps.keepFile, "utf8"));
  try {
    deps.write(`${JSON.stringify(await boxesIn(deps.chromium, keep, argv.map(Number)))}\n`);
    return 0;
  } catch (e) {
    process.stderr.write(`${e instanceof Error ? (e.stack ?? e.message) : String(e)}\n`);
    return 1;
  }
}

export type AtelierBoxesDeps = {
  spawn: (args: readonly string[]) => number | null;
  child: (levels: readonly number[]) => { status: number | null; stdout: string };
  browser: () => string | null;
};

/** ponytail: the real child and its entry run the real atelier, which jest cannot start; `agree` itself is the check. */
/* istanbul ignore next */
function childOf(levels: readonly number[]): { status: number | null; stdout: string } {
  const here = path.join(ROOT, "tools/engine/atelier.ts");
  const { status, stdout } = spawnSync(
    process.execPath,
    ["--import", "tsx", here, ...levels.map(String)],
    { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", 2] },
  );
  return { status, stdout };
}

const REAL: AtelierBoxesDeps = {
  spawn: spawnAtelier,
  child: childOf,
  browser: browserMissing.bind(null, playwrightDir()),
};

/** Builds and keeps the atelier, reads every level's boxes in a child, stops the atelier unless `keep`. */
export function atelierBoxes(
  levels: readonly number[],
  keep: boolean,
  deps: AtelierBoxesDeps = REAL,
): { code: 0; scenes: Scenes } | { code: 1 | 3; reason: string } {
  const missing = deps.browser();
  if (missing !== null) return { code: 3, reason: missing };
  const file = path.join(process.env.ENGINE_CACHE ?? os.tmpdir(), "agree-render.png");
  const first = levels[0] ?? 1;
  const status = deps.spawn([
    "render",
    "--tier",
    String(first),
    "--light",
    "day",
    "--keep",
    "--query",
    agreeQuery(first),
    "--file",
    file,
  ]);
  try {
    const code = exitOf(status);
    if (code !== 0) return { code, reason: `the atelier render exited ${status}` };
    const child = deps.child(levels);
    if (child.status !== 0) return { code: 1, reason: `the boxes child exited ${child.status}` };
    return { code: 0, scenes: JSON.parse(child.stdout) };
  } finally {
    if (!keep) deps.spawn(["stop"]);
  }
}

/**
 * Exit once `out` has flushed: on a pipe Node queues what passes its 64 KiB buffer, and a bare `process.exit`
 * drops the queue, which cut the boxes JSON once the painted art was on (215 KB, questions/G8-04.md point 1).
 */
export function exitDrained(out: NodeJS.WritableStream, exit: (code: number) => void) {
  return (code: number) => {
    out.write("", () => exit(code));
  };
}

/* istanbul ignore next */
if (require.main === module) {
  const chromium: Chromium = require(playwrightDir()).chromium;
  const keepFile = path.join(
    process.env.ENGINE_CACHE ?? path.join(ROOT, "node_modules/.cache"),
    "atelier-keep.json",
  );
  boxesMain(process.argv.slice(2), {
    chromium,
    keepFile,
    write: process.stdout.write.bind(process.stdout),
  }).then(exitDrained(process.stdout, process.exit), process.exit); // boxesMain never rejects
}
