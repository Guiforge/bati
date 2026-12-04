/** @jest-environment node */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import * as nodeContent from "@/content/village/generated/index.node";
import { maxLevel } from "@/src/engine/scene/square";
import { CI_TIMEOUT_FACTOR } from "./helpers/ciTimeout";

// SPEC The dev loop: each answers in under 5 s on the dev machine; jest fails one above 10 s.
// The CLI runs as `node --import tsx`, not in jest's process: jest's transform makes the same
// draw about 20 times slower (png of level 12: 28 s in process, 1.6 s under tsx), so in-process
// time would measure jest. No npm in between (docs/architecture/engine/questions/G7-26.md).
// On CI the limit follows the runner (film: 27.7 s there on 2026-12-04, 2 to 4 times the workstation): the
// budget is the dev machine's, the CI run only catches a command that stops answering.
const LIMIT_MS = 10_000 * CI_TIMEOUT_FACTOR;
const ROOT = path.resolve(__dirname, "..");
jest.setTimeout(60_000);

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "engine-loop-budget-"));
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

const level12 = ["--level", "12", "--light", "night"];
const COMMANDS: Record<string, string[]> = {
  png: ["png", ...level12, "--out", path.join(tmp, "map.png")],
  // 20 frames: t = 0, 250, …, 4750
  film: [
    "film",
    ...level12,
    "--from",
    "0",
    "--to",
    "4750",
    "--step",
    "250",
    "--out",
    path.join(tmp, "film.png"),
  ],
  profile: ["profile", ...level12],
  // check takes no --level: it draws at the map's top level, asserted to be 12 below
  check: ["check", "building", "forge", "--out", path.join(tmp, "check")],
};

/** Runs the CLI once and returns its JSON answer; throws on a non-zero exit. */
const cli = (argv: readonly string[]) =>
  JSON.parse(
    execFileSync(process.execPath, ["--import", "tsx", "tools/engine/cli.ts", ...argv, "--json"], {
      cwd: ROOT,
      encoding: "utf8",
      maxBuffer: 1 << 28,
    }),
  ) as { ok: boolean; frames?: number };

test("check's level is the level-12 fixture and film draws 20 frames", () => {
  expect(maxLevel(nodeContent)).toBe(12); // check-cmd.ts draws at maxLevel(content)
  expect(cli(COMMANDS.film ?? []).frames).toBe(20);
});

test.each(Object.keys(COMMANDS))("%s on the level-12 fixture answers within 10 s", (name) => {
  const argv = COMMANDS[name] ?? [];
  expect(argv).not.toHaveLength(0);
  expect(cli(argv).ok).toBe(true); // warm-up: a new process each run, so only tsx's disk cache and the OS file cache carry over
  const start = performance.now();
  const out = cli(argv);
  const ms = performance.now() - start;
  expect(out.ok).toBe(true);
  expect(ms).toBeLessThan(LIMIT_MS);
});
