#!/usr/bin/env node
// Stop hook for harness sessions that write code (roles lead and fix*). Before the session may
// end, its work must be committed and the task's own checks must pass; otherwise Claude gets the
// first failure back and keeps going. After four refusals it lets the session end: the harness
// then runs every check itself and sends the failures to a fixer.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const role = process.env.HARNESS_ROLE ?? "";
const id = process.env.HARNESS_TASK ?? "";
if (!id || !(role === "lead" || role.startsWith("fix"))) process.exit(0);
const input = JSON.parse(fs.readFileSync(0, "utf8"));
const here = input.cwd ?? process.cwd();
const top =
  process.env.CLAUDE_PROJECT_DIR ??
  spawnSync("git", ["rev-parse", "--show-toplevel"], { cwd: here, encoding: "utf8" }).stdout.trim();

const counter = path.join(top, ".cache", "harness-stop", `${input.session_id ?? id}.count`);
fs.mkdirSync(path.dirname(counter), { recursive: true });
const refusals = fs.existsSync(counter) ? Number(fs.readFileSync(counter, "utf8")) : 0;
if (refusals >= 4) process.exit(0);

function refuse(reason) {
  fs.writeFileSync(counter, String(refusals + 1));
  process.stderr.write(`Not done yet (harness stop gate, ${refusals + 1}/4): ${reason}\n`);
  process.exit(2);
}

const run = (cmd) => {
  const r = spawnSync("bash", ["-o", "pipefail", "-c", cmd], {
    cwd: top,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  return { code: r.status ?? 1, out: `${r.stdout ?? ""}${r.stderr ?? ""}` };
};

// Only a session that ends on a question (final status "blocked", its questions/<id>.md written)
// may stop with red checks or uncommitted work. The file alone is not enough: once committed it
// stays, and the gate was off for every later session of G8-04, 09, 28 and 29.
function blocked() {
  // Claude Code passes the session's last message to the Stop hook; the transcript is the fallback.
  if (typeof input.last_assistant_message === "string")
    return /"status"\s*:\s*"blocked"/.test(input.last_assistant_message);
  try {
    const lines = fs.readFileSync(input.transcript_path, "utf8").trim().split("\n").reverse();
    for (const line of lines) {
      let m;
      try {
        m = JSON.parse(line);
      } catch {
        continue; // a line cut mid-write: skip it, read the one before
      }
      if (m.type !== "assistant") continue;
      const text = (m.message?.content ?? []).map((c) => c.text ?? "").join("");
      return /"status"\s*:\s*"blocked"/.test(text); // the last message only
    }
  } catch {
    // no transcript to read: treat the session as not blocked, the checks run
  }
  return false;
}
const asked = fs.existsSync(path.join(top, "docs/architecture/engine/questions", `${id}.md`));
if (asked && blocked()) process.exit(0);
const dirty = run("git status --porcelain").out.trim();
if (dirty)
  refuse(
    `commit or undo these changes first (git commit -s):\n${dirty.split("\n").slice(0, 15).join("\n")}`,
  );

let checks = [];
try {
  checks = JSON.parse(process.env.HARNESS_CHECKS ?? "[]");
} catch {
  checks = [];
}
// The whole fast gate too (Biome, tsc, the related suites, deadcode): 8 of 10 G8 leads ended with
// one of them red, found only by the harness afterwards. Fast ones first, the related suites last,
// so a refusal comes back in seconds when it can.
const config = JSON.parse(fs.readFileSync(path.join(top, "tools/harness/config.json"), "utf8"));
const slow = (c) => c.includes("coverage-changed");
const gate = config.fastGate.filter((c) => !checks.includes(c));
checks = [...gate.filter((c) => !slow(c)), ...checks, ...gate.filter(slow)];
for (const cmd of checks) {
  const r = run(cmd);
  if (r.code !== 0)
    refuse(`\`${cmd}\` exits ${r.code}:\n${r.out.split("\n").slice(-30).join("\n")}`);
}
process.exit(0);
