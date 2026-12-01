// Shared helpers of the engine harness: processes, git, the task list, logs.
// Plain ESM with node: built-ins only, so it runs on any Node 22+ without a build step.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
export const HARNESS = path.join(ROOT, "tools/harness");
export const ENGINE_DOCS = path.join(ROOT, "docs/architecture/engine");
export const TASKS_FILE = path.join(ENGINE_DOCS, "tasks.json");
/** Done tasks moved out of tasks.json so agents read a short list; the harness still sees them. */
export const TASKS_ARCHIVE = path.join(ENGINE_DOCS, "progress/tasks-done.json");
export const STATE = path.join(ROOT, ".harness");

export const STATUSES = ["todo", "done", "blocked", "waiting-human"];
export const KINDS = ["code", "content", "visual", "perf", "docs", "chore", "human"];
/** A dependency in one of these states lets dependents start; `hardDeps` must be `done`. */
const SOFT_DONE = new Set(["done", "waiting-human"]);

export function out(line) {
  process.stdout.write(`${new Date().toTimeString().slice(0, 8)} ${line}\n`);
}

export function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

export function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

export function loadConfig() {
  const config = readJson(path.join(HARNESS, "config.json"));
  const local = path.join(STATE, "config.local.json");
  return fs.existsSync(local) ? { ...config, ...readJson(local) } : config;
}

/** Runs a command to completion; returns { code, out } with stdout and stderr merged. */
export function sh(cmd, { cwd = ROOT, env = {}, input } = {}) {
  const r = spawnSync("bash", ["-o", "pipefail", "-c", cmd], {
    cwd,
    env: { ...process.env, ...env },
    input,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  });
  return { code: r.status ?? 1, out: `${r.stdout ?? ""}${r.stderr ?? ""}` };
}

/**
 * sh without blocking the event loop: a task's checks and the fast gate take minutes, and with
 * spawnSync the other workers' sessions could not even be reaped meanwhile (G7-27's finished
 * audit sat defunct for the whole of G7-24's checks).
 */
export function shAsync(cmd, { cwd = ROOT, env = {} } = {}) {
  return new Promise((resolve) => {
    const child = spawn("bash", ["-o", "pipefail", "-c", cmd], {
      cwd,
      env: { ...process.env, ...env },
      stdio: ["ignore", "pipe", "pipe"],
    });
    children.add(child);
    let out = "";
    child.stdout.on("data", (d) => {
      out += d;
    });
    child.stderr.on("data", (d) => {
      out += d;
    });
    child.on("close", (code) => {
      children.delete(child);
      resolve({ code: code ?? 1, out });
    });
  });
}

export function git(args, cwd = ROOT) {
  const r = sh(`git ${args}`, { cwd });
  if (r.code !== 0) throw new Error(`git ${args} failed in ${cwd}:\n${tail(r.out, 20)}`);
  return r.out.trim();
}

/** True when every file that differs between commits `from` and `to` matches one of `patterns`. */
export function onlyChanged(from, to, patterns, cwd = ROOT) {
  const r = sh(`git diff --name-only ${from} ${to}`, { cwd });
  return (
    r.code === 0 &&
    r.out
      .split("\n")
      .filter(Boolean)
      .every((f) => patterns.some((p) => p.test(f)))
  );
}

export function tail(text, lines = 40) {
  return text.split("\n").slice(-lines).join("\n");
}

/**
 * Runs a long child process, writing its output to `logFile`. Resolves { code, timedOut }.
 * On timeout it sends SIGINT first (the turn ends cleanly), then SIGTERM after 60 s.
 */
/** Every child still running, so the harness can stop them when it exits or crashes. */
export const children = new Set();

export function killChildren() {
  for (const child of children) child.kill("SIGTERM");
}

/**
 * Stops every process still working inside `dir` once the session that owned it has ended. A
 * session stopped at its time limit left its background `jest engine- --coverage` running for
 * over an hour (G7-24, 19 Nov), re-parented to systemd, holding four jest workers. Matched by
 * working directory, so a shell the session detached is caught too; never the harness itself.
 */
export function killIn(dir) {
  const root = fs.realpathSync(dir);
  for (const pid of fs.readdirSync("/proc").filter((p) => /^\d+$/.test(p))) {
    if (Number(pid) === process.pid) continue;
    let cwd;
    try {
      cwd = fs.readlinkSync(`/proc/${pid}/cwd`);
    } catch {
      continue; // gone, or not ours to read
    }
    if (cwd !== root && !cwd.startsWith(`${root}/`)) continue;
    try {
      process.kill(Number(pid), "SIGTERM");
    } catch {
      // exited between the read and the kill
    }
  }
}

export function runLogged(cmd, args, { cwd, env = {}, logFile, timeoutMin, input }) {
  fs.mkdirSync(path.dirname(logFile), { recursive: true });
  const log = fs.openSync(logFile, "a");
  return new Promise((resolve) => {
    const child = spawn(cmd, args, {
      cwd,
      env: { ...process.env, ...env },
      stdio: [input === undefined ? "ignore" : "pipe", log, log],
    });
    children.add(child);
    if (input !== undefined)
      child.stdin
        .on("error", () => {
          // A child that exits before reading all of it must not crash the harness with EPIPE.
        })
        .end(input);
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGINT");
      setTimeout(() => child.kill("SIGTERM"), 60_000).unref();
    }, timeoutMin * 60_000);
    child.on("close", (code) => {
      children.delete(child);
      clearTimeout(timer);
      // Its background commands die with it, unless it ran in the main checkout (planner, reviewer).
      if (cwd !== ROOT && fs.existsSync(cwd)) killIn(cwd);
      fs.closeSync(log);
      resolve({ code: code ?? 1, timedOut });
    });
  });
}

/** The last `result` event of a stream-json log, or null. */
export function lastResult(logFile) {
  if (!fs.existsSync(logFile)) return null;
  const lines = fs.readFileSync(logFile, "utf8").trim().split("\n").reverse();
  for (const line of lines) {
    if (!line.startsWith("{")) continue;
    try {
      const event = JSON.parse(line);
      if (event.type === "result") return event;
    } catch {
      // A partial line at the end of an interrupted run.
    }
  }
  return null;
}

/**
 * True when the run written to `logFile` from byte `from` on ended in error on a usage or rate
 * limit. Only the final result and the API retry events count, never what Claude wrote.
 */
export function hitLimit(logFile, from = 0, patterns = []) {
  if (!fs.existsSync(logFile)) return false;
  let limited = false;
  let result = null;
  for (const line of fs.readFileSync(logFile, "utf8").slice(from).split("\n")) {
    if (!line.startsWith("{")) continue;
    try {
      const e = JSON.parse(line);
      if (
        e.type === "system" &&
        e.subtype === "api_retry" &&
        ["rate_limit", "billing_error"].includes(e.error)
      )
        limited = true;
      if (e.type === "result") result = e;
    } catch {
      // A partial line at the end of an interrupted run.
    }
  }
  if (!result?.is_error) return false;
  const text = String(result.result ?? "");
  const extra = patterns.some((p) => new RegExp(p, "i").test(text));
  return limited || extra || /usage limit|session limit|rate limit/i.test(text);
}

// ---------- task list ----------

const archived = (archive) => (fs.existsSync(archive) ? readJson(archive).tasks : []);

/** tasks.json plus the archive, archived first; an id in both is the active file's (it changed since). */
export function loadTasks(file = TASKS_FILE, archive = TASKS_ARCHIVE) {
  const list = readJson(file);
  const active = new Set(list.tasks.map((t) => t.id));
  return { ...list, tasks: [...archived(archive).filter((t) => !active.has(t.id)), ...list.tasks] };
}

/** Writes tasks.json without the archived tasks, unless one changed (a reset to todo): that one comes back. */
export function saveTasks(list, file = TASKS_FILE, archive = TASKS_ARCHIVE) {
  const frozen = new Map(archived(archive).map((t) => [t.id, JSON.stringify(t)]));
  const tasks = list.tasks.filter((t) => frozen.get(t.id) !== JSON.stringify(t));
  writeJson(file, { ...list, tasks });
}

function shapeProblems(t, where) {
  const problems = [];
  if (typeof t.id !== "string" || !/^[A-Z][A-Za-z0-9]*-[0-9]{2,3}$/.test(t.id))
    problems.push(`${where}: id must look like G3-07`);
  for (const key of ["title", "group"])
    if (typeof t[key] !== "string" || !t[key]) problems.push(`${where}: ${key} missing`);
  if (!KINDS.includes(t.kind)) problems.push(`${where}: kind must be one of ${KINDS.join(", ")}`);
  if (!STATUSES.includes(t.status))
    problems.push(`${where}: status must be one of ${STATUSES.join(", ")}`);
  for (const key of ["spec", "deps", "writes", "checks"])
    if (!Array.isArray(t[key])) problems.push(`${where}: ${key} must be an array`);
  if (t.retires !== undefined && !Array.isArray(t.retires))
    problems.push(`${where}: retires must be an array of test files`);
  return problems;
}

function taskProblems(t) {
  const where = `task ${t.id ?? "?"}`;
  const problems = shapeProblems(t, where);
  if (!["human", "perf"].includes(t.kind) && t.writes?.length === 0)
    problems.push(`${where}: writes is empty`);
  if (t.kind !== "human" && t.checks?.length === 0)
    problems.push(`${where}: checks is empty (every task needs a command that proves it)`);
  return problems;
}

const depsOf = (t) => [...(t?.deps ?? []), ...(t?.hardDeps ?? [])];

function cycles(byId) {
  const problems = [];
  const colour = new Map();
  const visit = (id, trail) => {
    if (colour.get(id) === 2) return;
    if (colour.get(id) === 1) {
      problems.push(`dependency cycle: ${[...trail, id].join(" -> ")}`);
      return;
    }
    colour.set(id, 1);
    for (const d of depsOf(byId.get(id)).filter((x) => byId.has(x))) visit(d, [...trail, id]);
    colour.set(id, 2);
  };
  for (const id of byId.keys()) visit(id, []);
  return problems;
}

/**
 * Checks the shape and the graph of a task list; returns a list of problems.
 * `final`: the list holds the last planning wave, so the final-merge rule applies.
 * `groups`: the milestone groups planned so far; a task of a later group is refused.
 */
export function validateTasks(list, { final = true, groups } = {}) {
  if (!list || !Array.isArray(list.tasks)) return ["tasks.json has no tasks array"];
  const byId = new Map(list.tasks.map((t) => [t.id, t]));
  return [
    ...list.tasks.flatMap(taskProblems),
    ...idProblems(list.tasks, byId),
    ...(groups ? laterGroups(list.tasks, groups) : []),
    ...cycles(byId),
    ...unrooted(byId),
    ...(final ? finalMerge(byId) : notYetMerge(byId)),
  ];
}

function idProblems(tasks, byId) {
  const ids = tasks.map((t) => t.id);
  const problems = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))].map(
    (id) => `task ${id}: duplicate id`,
  );
  for (const t of tasks)
    for (const d of depsOf(t))
      if (!byId.has(d)) problems.push(`task ${t.id}: unknown dependency ${d}`);
  return problems;
}

function laterGroups(tasks, groups) {
  return tasks
    .filter((t) => !groups.includes(t.group))
    .map((t) => `task ${t.id}: group ${t.group} belongs to a later planning wave; remove it`);
}

/** Before the last wave there is no final merge yet, so no task has hardDeps. */
function notYetMerge(byId) {
  return [...byId.values()]
    .filter((t) => (t.hardDeps ?? []).length > 0)
    .map(
      (t) => `task ${t.id}: only the final merge has hardDeps, and it is planned in the last wave`,
    );
}

/** Plan rule: one merge task (the only one with hardDeps) comes after every other task. */
function finalMerge(byId) {
  const merges = [...byId.values()].filter((t) => (t.hardDeps ?? []).length > 0);
  if (byId.size <= 1) return [];
  if (merges.length !== 1)
    return [`exactly one task (the final merge) has hardDeps; found ${merges.length}`];
  const merge = merges[0];
  const problems = [...byId.values()]
    .filter((t) => (t.kind === "human" || t.kind === "perf") && !merge.hardDeps.includes(t.id))
    .map((t) => `task ${merge.id} (final merge): hardDeps lacks ${t.kind} task ${t.id}`);
  const above = ancestors(merge.id, byId);
  for (const id of byId.keys())
    if (id !== merge.id && !above.has(id))
      problems.push(`task ${merge.id} (final merge): does not come after ${id}`);
  return problems;
}

/** Every task a task waits for, directly or through others. */
function ancestors(id, byId) {
  const above = new Set();
  const walk = (x) => {
    for (const d of depsOf(byId.get(x)))
      if (!above.has(d)) {
        above.add(d);
        walk(d);
      }
  };
  walk(id);
  return above;
}

const ARG_FLAGS = /[gtTeEfABCmMj]/;
/** `! rg ... paths` as a command that lists the matching files, or null for any other check. */
export function rgListing(check) {
  if (!/^\s*!\s*rg\s/.test(check)) return null;
  const bare = check.replace(/'[^']*'|"(\\.|[^"\\])*"/g, "");
  if (/&&|\|\||;|\||`|\$\(/.test(bare)) return null;
  const tokens = check.replace(/^\s*!\s*rg\s+/, "").match(/'[^']*'|"(?:\\.|[^"\\])*"|\S+/g) ?? [];
  const kept = [];
  for (const tok of tokens) {
    if (["--quiet", "--line-number", "--count", "--files-with-matches"].includes(tok)) continue;
    if (/^-[a-zA-Z]+$/.test(tok) && !ARG_FLAGS.test(tok.slice(1))) {
      const rest = tok.slice(1).replace(/[qnclH]/g, "");
      if (rest) kept.push(`-${rest}`);
      continue;
    }
    kept.push(tok);
  }
  return `rg --files-with-matches --no-messages ${kept.join(" ")}`;
}

/** The files a `! rg` check finds in today's tree; none for any other check. */
function rgMatches(check, root) {
  const cmd = rgListing(check);
  if (!cmd) return [];
  const r = spawnSync("sh", ["-c", cmd], { cwd: root, encoding: "utf8", timeout: 60_000 });
  return (r.stdout ?? "")
    .split("\n")
    .map((f) => f.trim().replace(/^\.\//, ""))
    .filter(Boolean);
}

const owns = (file, glob) =>
  file === glob || (glob.endsWith("/") && file.startsWith(glob)) || path.matchesGlob(file, glob);

/**
 * Plan rule, run on today's tree: a `! rg` check only finds files that the task or one of the
 * tasks it waits for may change. Otherwise the check cannot pass, whatever the session does.
 */
export function rgOwnershipProblems(list, root) {
  const byId = new Map(list.tasks.map((t) => [t.id, t]));
  const problems = [];
  for (const t of list.tasks.filter((x) => x.status === "todo")) {
    const globs = [t.id, ...ancestors(t.id, byId)].flatMap((id) => [
      ...(byId.get(id)?.writes ?? []),
      ...(byId.get(id)?.retires ?? []),
    ]);
    for (const check of t.checks ?? []) {
      const outside = rgMatches(check, root).filter((f) => !globs.some((g) => owns(f, g)));
      if (outside.length)
        problems.push(
          `task ${t.id}: its check \`${check}\` matches, in today's tree, ${outside.length} file(s) that neither it nor any task it depends on may change: ${outside.slice(0, 20).join(", ")}${outside.length > 20 ? ", ..." : ""}. Add them to the writes of this task or of a task it depends on (and say what to do with them), or narrow the search.`,
        );
    }
  }
  return problems;
}

/** Plan rule: every task reaches G0-01 (the green gates) through its dependencies. */
function unrooted(byId) {
  if (!byId.has("G0-01")) return ["task G0-01 (green gates) is missing"];
  const reaches = new Map([["G0-01", true]]);
  const walk = (id, seen = new Set()) => {
    if (reaches.has(id)) return reaches.get(id);
    if (seen.has(id)) return false;
    seen.add(id);
    const ok = depsOf(byId.get(id)).some((d) => byId.has(d) && walk(d, seen));
    reaches.set(id, ok);
    return ok;
  };
  return [...byId.keys()]
    .filter((id) => !walk(id))
    .map((id) => `task ${id}: does not depend on G0-01, directly or through others`);
}

export function depsMet(task, byId, seen = new Set()) {
  // A waiting task (human or phone) lets dependents start only if its own dependencies hold.
  // A task stopped on a question does not: its code is not merged, so nothing can build on it.
  const satisfied = (id) => {
    const d = byId.get(id);
    if (!d) return false;
    if (d.status === "done") return true;
    // A gate (`gate: true`) holds until Guillaume's line is written: what follows needs his verdict.
    const verdictOnly = (d.kind === "human" || d.kind === "perf") && !d.gate;
    if (!SOFT_DONE.has(d.status) || !verdictOnly || seen.has(id)) return false;
    seen.add(id);
    return depsMet(d, byId, seen);
  };
  const soft = (task.deps ?? []).every(satisfied);
  const hard = (task.hardDeps ?? []).every((d) => byId.get(d)?.status === "done");
  return soft && hard;
}

/** Glob prefixes overlap when one could match a path the other matches; a cheap, safe test. */
export function writesOverlap(a, b) {
  const stem = (g) => g.split(/[*?[{]/)[0];
  for (const x of a)
    for (const y of b) {
      const sx = stem(x);
      const sy = stem(y);
      if (sx.startsWith(sy) || sy.startsWith(sx)) return true;
    }
  return false;
}

export function exclusive(task) {
  return (
    task.exclusive === true ||
    (task.writes ?? []).some((w) =>
      /(^|\/)(package(-lock)?\.json|package\*\.json)$|^(biome|knip|tsconfig)\.json$|^metro\.config\.js$/.test(
        w,
      ),
    )
  );
}

export function fill(template, values) {
  return template.replace(/\{\{([A-Z_]+)\}\}/g, (_, key) => values[key] ?? "");
}
