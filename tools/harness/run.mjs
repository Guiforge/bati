#!/usr/bin/env node
// The engine harness: a deterministic loop that runs docs/architecture/engine/tasks.json to the end.
// It hands each task to a fresh Claude Code session in its own git worktree, then checks the work
// itself (it never trusts a session's report), has an independent auditor read the diff, sends
// failures back to a fixer, and merges green work into the branch one task at a time.
//
//   node tools/harness/run.mjs            run until every task is done, waiting or blocked
//   node tools/harness/run.mjs plan       (re)build tasks.json from SPEC.md, then stop
//   node tools/harness/run.mjs plan --resume   amend the last proposal against every finding so far
//   node tools/harness/run.mjs plan --audit-first   audit .harness/plan/tasks.proposed.json as it is first
//   node tools/harness/run.mjs probe      one tiny session per model, to check the setup
//   node tools/harness/run.mjs status     print the board
//   node tools/harness/run.mjs run --workers 1 --task G1-03    one task, for a try-out
//
// Stop it any time with: touch .harness/STOP (it finishes the merges in flight and exits).
// A run ends with one `HARNESS_END {code, reason, next}` line and that exit code: 0 finished,
// 10 waiting for Guillaume, 11 halted on a red gate, 12 blocked tasks, 13 stopped on request
// (1 crash, 2 refused start, 130 signal). prompts/supervise.md says what to do with each.
// SPEC.md, section "Running it: the harness", is the reference for every rule below.
import fs from "node:fs";
import path from "node:path";
import {
  depsMet,
  ENGINE_DOCS,
  exclusive,
  fill,
  git,
  HARNESS,
  hitLimit,
  killChildren,
  lastResult,
  loadConfig,
  loadTasks,
  onlyChanged,
  out,
  ROOT,
  readJson,
  rgOwnershipProblems,
  runLogged,
  STATE,
  saveTasks,
  sh,
  shAsync,
  TASKS_ARCHIVE,
  TASKS_FILE,
  tail,
  validateTasks,
  writeJson,
  writesOverlap,
} from "./lib.mjs";

const config = loadConfig();
const argv = process.argv.slice(2);
const command = argv[0] && !argv[0].startsWith("--") ? argv[0] : "run";
const flag = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i === -1 ? fallback : argv[i + 1];
};
const WORKERS = Number(flag("workers", config.workers));
const ONLY = flag("task", null);
const CLAUDE = process.env.HARNESS_CLAUDE ?? "claude";
const STARTED = Date.now();
const LOGS = path.join(STATE, "logs");
// Every gate, session and hook finds tools/harness/bin first: its npx and npm queue jest, tsc and
// the test scripts on scripts/iso/team/heavy.sh, two at a time machine-wide, whatever `workers` is.
process.env.PATH = `${path.join(HARNESS, "bin")}${path.delimiter}${process.env.PATH}`;
// Plain text in the gate logs and the notes a fixer reads: Biome and jest wrote ANSI colour codes there (G8-30, 20 Nov).
process.env.NO_COLOR = "1";
process.env.FORCE_COLOR = "0";
const NOTES = path.join(ENGINE_DOCS, "notes");
const QUESTIONS = path.join(ENGINE_DOCS, "questions");
const PROGRESS = path.join(ENGINE_DOCS, "PROGRESS.md");
const STATUS = path.join(STATE, "STATUS.md");
const REVIEW = path.join(ENGINE_DOCS, "REVIEW.md");
const VALIDATIONS = path.join(ENGINE_DOCS, "VALIDATIONS.md");
// Planning waves: each wave is planned once the work before it is done, so later tasks are
// written against the code that exists, not guessed. Review tasks (group R) belong to any wave.
const WAVES = config.waves ?? [["G0", "G1", "G2", "G3", "G4", "G5", "G6", "G7", "G8"]];
const plannedWave = (list) => list.wave ?? (list.planned === true ? WAVES.length : 0);
const planRules = (wave) => ({
  final: wave >= WAVES.length,
  groups: ["R", ...WAVES.slice(0, wave).flat()],
});
const LOCK = path.join(STATE, "run.lock");
/** Files Guillaume may leave uncommitted in the main checkout; the harness commits them. */
const GUILLAUME = [
  /^docs\/architecture\/engine\/VALIDATIONS\.md$/,
  /^docs\/architecture\/engine\/questions\//,
  // the harness's own files, left uncommitted by a crash: committed at the next start
  /^docs\/architecture\/engine\/(tasks\.json|PROGRESS\.md|REVIEW\.md|notes\/)/,
];
const prompt = (name) => fs.readFileSync(path.join(HARNESS, "prompts", `${name}.md`), "utf8");
const schema = (name) => fs.readFileSync(path.join(HARNESS, "schemas", `${name}.json`), "utf8");
const rel = (f) => path.relative(ROOT, f);

// ---------- preflight ----------

function excludeFromGit(patterns) {
  const exclude = path.resolve(ROOT, git("rev-parse --git-path info/exclude"));
  const current = fs.existsSync(exclude) ? fs.readFileSync(exclude, "utf8") : "";
  const missing = patterns.filter((p) => !current.split("\n").includes(p));
  if (missing.length) fs.appendFileSync(exclude, `\n${missing.join("\n")}\n`);
}

function preflight() {
  const problems = [];
  const major = Number(process.versions.node.split(".")[0]);
  if (major < (config.minNode ?? 24))
    problems.push(`Node ${process.versions.node}: the repo needs ${config.minNode ?? 24} or later`);
  const branch = git("branch --show-current");
  if (branch !== config.branch)
    problems.push(`main checkout is on ${branch}, not ${config.branch}`);
  const dirty = sh("git status --porcelain --untracked-files=no")
    .out.split("\n")
    .filter(Boolean)
    .filter((l) => !GUILLAUME.some((re) => re.test(l.slice(3))));
  if (dirty.length) problems.push(`main checkout has uncommitted changes:\n${dirty.join("\n")}`);
  for (const hook of ["pre-commit", "pre-push"]) {
    const p = git(`rev-parse --git-path hooks/${hook}`);
    if (!fs.existsSync(path.resolve(ROOT, p))) problems.push(`hook missing: ${p} (run npm ci)`);
  }
  if (!fs.existsSync(path.join(ROOT, "node_modules")))
    problems.push("node_modules missing (run npm ci)");
  if (sh(`${CLAUDE} --version`).code !== 0) problems.push(`${CLAUDE} not found`);
  if (!fs.existsSync(path.join(ENGINE_DOCS, "SPEC.md")))
    problems.push("docs/architecture/engine/SPEC.md missing");
  const atelier = path.join(ROOT, "scripts/atelier/atelier.js");
  if (fs.existsSync(atelier) && !fs.readFileSync(atelier, "utf8").includes("ATELIER_BUILD"))
    problems.push(
      "scripts/atelier/atelier.js ignores ATELIER_BUILD: parallel workers would share one web build (apply tools/harness/patches/atelier-build-dir.md)",
    );
  if (problems.length) {
    out(`PREFLIGHT FAILED\n- ${problems.join("\n- ")}`);
    process.exit(2);
  }
  // The harness keeps its state out of git without touching .gitignore; worktrees get
  // node_modules as a symlink and their own .cache/, neither ever committed.
  excludeFromGit(["/.harness/", "/node_modules", "/.cache/", "/tools/*/node_modules"]);
  fs.mkdirSync(LOGS, { recursive: true });
}

/** One run at a time on a checkout; the lock holds the pid and dies with it. */
function lockHolder() {
  if (!fs.existsSync(LOCK)) return null;
  const pid = Number(fs.readFileSync(LOCK, "utf8"));
  try {
    process.kill(pid, 0);
    return pid;
  } catch {
    return null;
  }
}

function takeLock() {
  const pid = lockHolder();
  if (pid) {
    out(`another harness run (pid ${pid}) owns this checkout`);
    process.exit(2);
  }
  fs.writeFileSync(LOCK, String(process.pid));
  const cleanup = () => {
    killChildren();
    fs.rmSync(LOCK, { force: true });
  };
  process.on("exit", cleanup);
  for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"])
    process.on(sig, () => {
      out(`${sig}: stopping the sessions in flight`);
      process.exit(130);
    });
}

// ---------- sessions ----------

function sessionArgs({ model, schemaName }) {
  // The prompt goes through stdin: a plan round's findings pass Linux's 128 KiB cap on one argument (E2BIG).
  const args = ["-p", "--model", model, "--permission-mode", config.permissionMode];
  args.push("--permission-prompts", "none", "--output-format", "stream-json", "--verbose");
  args.push(
    "--settings",
    path.join(HARNESS, "settings.json"),
    "--agents",
    path.join(HARNESS, "agents.json"),
  );
  if (config.allowedTools?.length) args.push("--allowedTools", config.allowedTools.join(","));
  if (schemaName) args.push("--json-schema", schema(schemaName));
  return args;
}

/** One headless Claude Code session. Waits out usage limits instead of failing the task. */
async function session({
  role,
  model,
  cwd,
  text,
  task,
  attempt,
  readOnly = false,
  schemaName = null,
}) {
  const logFile = path.join(LOGS, task ? `${task.id}` : "harness", `${attempt ?? 0}-${role}.jsonl`);
  const args = sessionArgs({ model, schemaName });
  const env = {
    HARNESS_TASK: task?.id ?? "",
    HARNESS_ROLE: role,
    HARNESS_READONLY: readOnly ? "1" : "",
    HARNESS_CHECKS: JSON.stringify(task?.checks ?? []),
    HARNESS_FORBID: cwd === ROOT ? "" : fs.realpathSync(ROOT),
    ATELIER_BUILD: path.join(cwd, ".cache", "atelier-web"),
    ENGINE_CACHE: path.join(cwd, ".cache"),
  };
  for (const wait of [0, ...config.backoffMin]) {
    if (wait) {
      out(`  ${role}: usage limit, waiting ${wait} min`);
      await new Promise((r) => setTimeout(r, wait * 60_000));
    }
    const from = fs.existsSync(logFile) ? fs.statSync(logFile).size : 0;
    const run = await runLogged(CLAUDE, args, {
      cwd,
      env,
      logFile,
      input: text,
      timeoutMin: config.sessionTimeoutMin,
    });
    commitTimedOut(run, { cwd, task, role, readOnly });
    if (!hitLimit(logFile, from, config.limitPatterns ?? [])) {
      const result = lastResult(logFile);
      return { ...run, result, structured: result?.structured_output ?? null, logFile };
    }
  }
  return { code: 1, timedOut: false, result: null, structured: null, logFile, limited: true };
}

/**
 * A session stopped at its time limit leaves its work uncommitted; the next one read it as
 * leftovers (G8-06's fixer began with "discard the uncommitted WIP"). Commit it as it is: the
 * checks, the audit and the scope check still judge every commit before a merge.
 */
function commitTimedOut(run, { cwd, task, role, readOnly }) {
  if (!run.timedOut || readOnly || cwd === ROOT) return;
  if (!sh("git status --porcelain", { cwd }).out.trim()) return;
  // Secrets and large files are checked before; Biome and tsc are not (the work is unfinished).
  const r = sh(
    `git add -A && npx prek run gitleaks check-added-large-files && git commit -q -s --no-verify -m "wip(${task?.id ?? "harness"}): ${role} session stopped at its time limit"`,
    { cwd },
  );
  out(
    `  ${task?.id ?? ""} ${role}: time limit, ${r.code === 0 ? "its work committed as wip" : `wip not committed:\n${tail(r.out, 10)}`}`,
  );
}

/** The JSON object a lead or fixer ends with, if it wrote one. */
function finalStatus(result) {
  const text = String(result?.result ?? "");
  const m = text.match(/\{[^{}]*"status"\s*:\s*"(done|blocked)"[^{}]*\}/);
  if (!m) return null;
  try {
    return JSON.parse(m[0]);
  } catch {
    return { status: m[1] };
  }
}

// ---------- checks the harness runs itself ----------

function globToRegex(glob) {
  let re = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === "*" && glob[i + 1] === "*") {
      re += ".*";
      i++;
      if (glob[i + 1] === "/") i++;
    } else if (c === "*") re += "[^/]*";
    else if (c === "?") re += "[^/]";
    else if (c === "{") {
      const end = glob.indexOf("}", i);
      const parts = glob.slice(i + 1, end).split(",");
      re += `(${parts.map((s) => s.replace(/[.+^$()|[\]\\]/g, "\\$&")).join("|")})`;
      i = end;
    } else re += c.replace(/[.+^$()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${re}$`);
}

/** Test count per test file at a revision: it(, test(, and their .each / .failing forms. */
function testCounts(cwd, rev) {
  const files = sh(`git ls-tree -r --name-only ${rev} -- __tests__`, { cwd })
    .out.split("\n")
    .filter((f) => /\.test\.[cm]?[jt]sx?$/.test(f));
  const counts = new Map();
  for (const f of files) {
    const body = sh(`git show ${rev}:"${f}"`, { cwd }).out;
    counts.set(
      f,
      (body.match(/^\s*(it|test)(\.each|\.failing|\.concurrent)?\b\s*[(`]/gm) ?? []).length,
    );
  }
  return counts;
}

function testsKept(cwd, task, base) {
  const retires = new Set(task.retires ?? []);
  const failures = [];
  const before = testCounts(cwd, base);
  const after = testCounts(cwd, "HEAD");
  const lost = [...before].filter(([f, n]) => !retires.has(f) && (after.get(f) ?? 0) < n);
  if (lost.length)
    failures.push(
      `tests removed outside the task's \`retires\`:\n${lost.map(([f, n]) => `${f}: ${n} -> ${after.get(f) ?? 0}`).join("\n")}`,
    );
  const stillThere = [...retires].filter((f) => fs.existsSync(path.join(cwd, f)));
  if (stillThere.length)
    failures.push(`files listed in \`retires\` still exist:\n${stillThere.join("\n")}`);
  return failures;
}

function shortcuts(cwd, base, changed) {
  const failures = [];
  const failing = changed.filter(
    (f) =>
      f.startsWith("__tests__/") &&
      fs.existsSync(path.join(cwd, f)) &&
      /\b(test|it)\.failing\(/.test(fs.readFileSync(path.join(cwd, f), "utf8")),
  );
  if (failing.length) failures.push(`test.failing left in:\n${failing.join("\n")}`);
  const skipped = sh(
    `git diff ${base} HEAD -- __tests__ | grep -E '^\\+.*\\b(it|test|describe)\\.(skip|only)\\(|^\\+.*\\bx(it|describe)\\('`,
    { cwd },
  ).out.trim();
  if (skipped) failures.push(`skipped or focused tests added:\n${tail(skipped, 10)}`);
  const code = "'*.ts' '*.tsx' '*.js' '*.jsx' '*.mjs' '*.cjs' '*.html'";
  const bypass = sh(
    `git diff ${base} HEAD -- ${code} | grep -E '^\\+.*(@ts-ignore|@ts-nocheck|eslint-disable|(//|/\\*|<!--)\\s*biome-ignore(-all|-start|-end)?\\s+[a-z]+/[A-Za-z/]+\\s*(\\*/|-->)?\\s*$)'`,
    { cwd },
  ).out.trim();
  if (bypass) failures.push(`a check bypassed without a reason:\n${tail(bypass, 10)}`);
  return failures;
}

/** Everything a task must pass, run by the harness in the task's worktree. */
/**
 * Existing engine tests and engine fixtures are shared: any task may update one that its own
 * behaviour change makes outdated, without listing it in `writes`. It may not delete one (tests
 * kept) and the auditor checks that no assertion is weakened. New test files still need `writes`.
 */
const SHARED_TESTS = (config.sharedTests ?? []).map(globToRegex);
const SHARED_FIXTURES = (config.sharedFixtures ?? []).map(globToRegex);
function sharedTest(cwd, base, file) {
  if (SHARED_FIXTURES.some((re) => re.test(file))) return true;
  if (!SHARED_TESTS.some((re) => re.test(file))) return false;
  return sh(`git cat-file -e ${base}:"${file}"`, { cwd }).code === 0;
}

/** The shared test files a task changed outside its writes, for the auditor to look at. */
function sharedTouched(cwd, task, base) {
  const own = [...task.writes, ...(task.retires ?? [])].map(globToRegex);
  return sh(`git diff --name-only ${base} HEAD`, { cwd })
    .out.split("\n")
    .filter((f) => f && !own.some((re) => re.test(f)) && sharedTest(cwd, base, f));
}

// Files a task may not take on by itself through review/<id>/extra-writes.md: what Guillaume or the
// harness owns, player data, licences, and the files that make a task exclusive.
const EXTRA_FORBIDDEN = [
  /^docs\/architecture\/engine\/(SPEC\.md|VALIDATIONS\.md|tasks\.json|PROGRESS\.md|REVIEW\.md|notes\/)/,
  /^tools\/harness\//,
  /^\.(claude|github|git)\//,
  /^\.pre-commit-config\.yaml$/,
  /(^|\/)package(-lock)?\.json$/,
  /^(biome|knip|tsconfig)\.json$/,
  /^metro\.config\.js$/,
  /^LICENSE/,
  /^content\/village\/licences\.json$/,
  /^(drizzle|db)\//,
];

/**
 * The paths a task declared in review/<id>/extra-writes.md (`- \`path\`: why`), outside its writes:
 * accepted unless forbidden, then judged one by one by the auditor. Guillaume, 2026-11-23: G8-04
 * asked five questions and G8-09 three, each one a whole session, nearly all "may I also write X".
 */
function extraWrites(cwd, task) {
  const file = path.join(cwd, "docs/architecture/engine/review", task.id, "extra-writes.md");
  if (!fs.existsSync(file)) return { ok: new Set(), refused: [] };
  const own = task.writes.map(globToRegex);
  // Literal paths only, each with its reason on the same line: a glob would get past the lists below.
  const paths = [...fs.readFileSync(file, "utf8").matchAll(/^- `([^`*?{}[\]]+)`:[ \t]*\S/gm)]
    .map((m) => m[1])
    .filter((p) => !own.some((re) => re.test(p)));
  const writable = (config.extraWritable ?? []).map(globToRegex);
  const others = loadTasks()
    .tasks.filter((t) => t.id !== task.id && t.status !== "done")
    .flatMap((t) => (t.writes ?? []).map((w) => ({ id: t.id, re: globToRegex(w) })));
  const ok = new Set();
  const refused = [];
  for (const p of paths) {
    const owner = others.find((o) => o.re.test(p));
    if (EXTRA_FORBIDDEN.some((re) => re.test(p)) || !writable.some((re) => re.test(p)))
      refused.push(`${p} (not a file a task may take on by itself)`);
    else if (owner) refused.push(`${p} (in the writes of ${owner.id}, not done)`);
    else ok.add(p);
  }
  return { ok, refused };
}

async function verify(cwd, task, base, redFirst = []) {
  const failures = [];
  const dirty = sh("git status --porcelain", { cwd }).out.trim();
  if (dirty) failures.push(`uncommitted changes left:\n${tail(dirty, 15)}`);
  const changed = sh(`git diff --name-only ${base} HEAD`, { cwd }).out.split("\n").filter(Boolean);
  if (task.kind !== "chore" && changed.length === 0) failures.push("no commit: nothing changed");
  const extra = extraWrites(cwd, task);
  if (extra.refused.length)
    failures.push(
      `extra-writes.md names paths a task may never take on:\n${extra.refused.join("\n")}`,
    );
  const allowed = [
    ...task.writes,
    ...(task.retires ?? []),
    `docs/architecture/engine/questions/${task.id}.md`,
    `docs/architecture/engine/review/${task.id}/**`,
  ].map(globToRegex);
  const outside = changed.filter(
    (f) => !allowed.some((re) => re.test(f)) && !extra.ok.has(f) && !sharedTest(cwd, base, f),
  );
  if (outside.length) failures.push(`writes outside the task's scope:\n${outside.join("\n")}`);
  failures.push(...shortcuts(cwd, base, changed), ...testsKept(cwd, task, base));
  const red = [];
  const all = [...task.checks, ...config.fastGate];
  const order = [...redFirst, ...all.filter((c) => !redFirst.includes(c))];
  for (const [i, cmd] of order.entries()) {
    if (i === redFirst.length && red.length) {
      failures.push(`not rerun while the checks above stay red:\n${order.slice(i).join("\n")}`);
      break;
    }
    // The worktree's own caches, as its sessions get: Metro's shared temp cache bakes another checkout's app root and the atelier's page never loads.
    const env = {
      ATELIER_BUILD: path.join(cwd, ".cache", "atelier-web"),
      ENGINE_CACHE: path.join(cwd, ".cache"),
    };
    const r = await shAsync(`( ${cmd} ) 2>&1 | tail -60; exit \${PIPESTATUS[0]}`, { cwd, env });
    if (r.code !== 0) {
      failures.push(`\`${cmd}\` exited ${r.code}:\n${tail(r.out, 40)}`);
      red.push(cmd);
    }
  }
  failures.red = red;
  return failures;
}

// ---------- worktrees ----------

function linkModules(dir) {
  const link = (from, to) => {
    if (fs.existsSync(from) && !fs.existsSync(to)) fs.symlinkSync(from, to);
  };
  link(path.join(ROOT, "node_modules"), path.join(dir, "node_modules"));
  const tools = path.join(ROOT, "tools");
  if (!fs.existsSync(tools)) return;
  for (const name of fs.readdirSync(tools)) {
    if (fs.existsSync(path.join(dir, "tools", name)))
      link(path.join(tools, name, "node_modules"), path.join(dir, "tools", name, "node_modules"));
  }
}

function worktreeFor(task) {
  const dir = path.resolve(ROOT, config.worktreeRoot, task.id);
  sh(`git worktree remove --force "${dir}"`);
  if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
  sh("git worktree prune");
  sh(`git branch -D harness/${task.id}`);
  git(`worktree add -B harness/${task.id} "${dir}" ${config.branch}`);
  linkModules(dir);
  return dir;
}

function dropWorktree(task, dir) {
  sh(`git worktree remove --force "${dir}"`);
  if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
  sh(`git branch -D harness/${task.id}`);
}

const workFile = (task) => path.join(STATE, "wip", `${task.id}.patch`);
const workRef = (task) => `refs/harness/wip/${task.id}`;

/**
 * A session that stops short (a question, an audit still open, a red check) leaves its work as a
 * patch against its base: run 5 threw away 5 h 40 of sessions in 9 hours by starting each again
 * from nothing.
 */
function keepWork(task, dir, base) {
  const f = workFile(task);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  sh("git add -A", { cwd: dir });
  // Its question file is kept apart, and the answer lands in it: in the patch it would never apply again.
  const r = sh(`git diff --cached --binary ${base} -- . ":(exclude)${rel(QUESTIONS)}" > "${f}"`, {
    cwd: dir,
  });
  if (r.code !== 0 || fs.statSync(f).size === 0) {
    fs.rmSync(f, { force: true });
    sh(`git update-ref -d ${workRef(task)}`);
    return;
  }
  // The same work as commits, for the day the patch stops applying. commit-tree runs no hook and lands nowhere.
  sh(
    `t=$(git write-tree) && if [ "$t" = "$(git rev-parse 'HEAD^{tree}')" ]; then c=HEAD; else c=$(git commit-tree "$t" -p HEAD -m "${task.id}: left uncommitted at the stop"); fi && git update-ref ${workRef(task)} "$c"`,
    { cwd: dir },
  );
}

/**
 * Puts the kept work back, staged, and returns the note that tells the session so. A patch that no
 * longer applies leaves a clean worktree and its commits to replay: R-23's did not apply once R-24
 * had merged, and its session dug the commits out with `git fsck`.
 */
function restoreWork(task, dir) {
  const f = workFile(task);
  if (fs.existsSync(f)) {
    if (sh(`git apply --3way --index "${f}"`, { cwd: dir }).code === 0) return KEPT;
    fs.rmSync(f);
    worktreeFor(task);
  }
  const ref = workRef(task);
  if (sh(`git rev-parse -q --verify ${ref}`).code !== 0) return "";
  return `

## Work of the last session, to replay

Its changes no longer apply as they are on today's branch, so this worktree starts clean. Its commits are kept at \`${ref}\`: \`git log --oneline HEAD..${ref}\` lists them (keep those of ${task.id}). Replay the code and the tests that still fit (\`git cherry-pick\`, or one file with \`git diff <commit>^ <commit> -- <path> | git apply --3way\`), regenerate images, baselines and generated files instead of taking the old ones, and do not start over.`;
}

const KEPT = `

## Work kept from the last session

The last session's changes are back in this worktree, staged and not committed (\`git diff --cached\`). Read them first and continue from them: do not start over. Drop only what the notes above say was wrong, then commit.`;

function notesOf(task) {
  const f = path.join(NOTES, `${task.id}.md`);
  return fs.existsSync(f) ? fs.readFileSync(f, "utf8").slice(-12_000) : "(first attempt)";
}

function addNote(task, title, body) {
  fs.mkdirSync(NOTES, { recursive: true });
  fs.appendFileSync(
    path.join(NOTES, `${task.id}.md`),
    `\n## ${new Date().toISOString()} ${title}\n\n${body}\n`,
  );
}

/**
 * A question a session asked lives in its worktree's question file or in the `questions` of its
 * final status; keep both before the worktree goes. True only when new question text landed, so a
 * blocked session never waits on a question already answered.
 */
function keepQuestion(task, dir, status) {
  if (!dir) return false;
  fs.mkdirSync(QUESTIONS, { recursive: true });
  const mine = path.join(QUESTIONS, `${task.id}.md`);
  let text = fs.existsSync(mine) ? fs.readFileSync(mine, "utf8") : "";
  const add = (part) => {
    text = text ? `${text}\n\n---\n\n${part}` : part;
  };
  const before = text;
  const q = path.join(dir, "docs/architecture/engine/questions", `${task.id}.md`);
  const written = fs.existsSync(q) ? fs.readFileSync(q, "utf8") : "";
  if (written && !text.includes(written)) add(written);
  const fresh = (status?.questions ?? []).filter(
    (x) => typeof x === "string" && x.trim() && !text.includes(x),
  );
  if (fresh.length)
    add(
      `## Asked ${new Date().toISOString()} (the session's final status)\n\n${fresh.map((x, i) => `${i + 1}. ${x}`).join("\n")}\n`,
    );
  if (text === before) return false;
  fs.writeFileSync(mine, text);
  return true;
}

// ---------- one task, start to merge-ready ----------

const finding = (m) =>
  `MUST ${m.file ?? ""}:${m.line ?? ""} ${m.issue}${m.fix ? `\nfix: ${m.fix}` : ""}`;

function readVerdict(task, round, structured) {
  const verdict = structured ?? {
    pass: false,
    must: [{ issue: "the auditor returned no verdict" }],
    should: [],
  };
  const should = verdict.should ?? [];
  if (should.length)
    addNote(
      task,
      `audit ${round}: SHOULD`,
      should.map((x) => `- ${x.file ?? ""}:${x.line ?? ""} ${x.issue}`).join("\n"),
    );
  return { pass: verdict.pass === true, must: verdict.must ?? [] };
}

async function auditAndFix(task, dir, base, values, attempt) {
  let failures = await verify(dir, task, base);
  let must = [];
  for (let round = 1; round <= config.maxAuditRounds + 1; round++) {
    const audit = await session({
      role: `audit${round}`,
      model: config.models.auditor,
      cwd: dir,
      text: fill(prompt("audit"), {
        ...values,
        FAILURES: failures.join("\n\n") || "none",
        SHARED: sharedTouched(dir, task, base).join("\n") || "none",
      }),
      task,
      attempt,
      readOnly: true,
      schemaName: "audit",
    });
    const verdict = readVerdict(task, round, audit.structured);
    must = verdict.must;
    if (failures.length === 0 && verdict.pass && verdict.must.length === 0) return { ok: true };
    if (round > config.maxAuditRounds) break;
    const findings = [
      ...failures.map((f) => `HARNESS CHECK FAILED\n${f}`),
      ...verdict.must.map(finding),
    ].join("\n\n");
    out(
      `  ${task.id}: ${failures.length} check(s) red, ${verdict.must.length} MUST, fixing (round ${round})`,
    );
    const fix = await session({
      role: `fix${round}`,
      model: config.models.fixer,
      cwd: dir,
      text: fill(prompt("fix"), { ...values, FINDINGS: findings }),
      task,
      attempt,
    });
    const fixStatus = finalStatus(fix.result);
    if (fixStatus?.status === "blocked" && keepQuestion(task, dir, fixStatus))
      return { ok: false, question: true, reason: String(fix.result?.result ?? "").slice(-2000) };
    // The checks that were red first, in one pass: a round that did not fix them costs minutes, not the whole set.
    failures = await verify(dir, task, base, failures.red ?? []);
  }
  return { ok: false, failures: [...failures, ...must.map(finding)] };
}

async function work(task, epoch) {
  const attempt = (task.attempts ?? 0) + 1;
  const dir = worktreeFor(task);
  const kept = restoreWork(task, dir);
  const base = git("rev-parse HEAD", dir);
  const values = {
    ID: task.id,
    TASK: JSON.stringify(task, null, 2),
    BASE: base,
    NOTES: notesOf(task) + kept,
    WRITES: task.writes.join(", "),
    RETIRES: (task.retires ?? []).join(", ") || "none",
    CHECKS: task.checks.join("\n"),
  };
  const done = (res) => ({ dir, base, epoch, ...res });
  out(`${task.id} attempt ${attempt}: ${task.title}`);
  const lead = await session({
    role: "lead",
    model: config.models.lead,
    cwd: dir,
    text: fill(prompt("lead"), values),
    task,
    attempt,
  });
  if (lead.limited) return done({ ok: false, reason: "usage limit not cleared", retry: true });
  const leadStatus = finalStatus(lead.result);
  if (leadStatus?.status === "blocked" && keepQuestion(task, dir, leadStatus))
    return done({
      ok: false,
      question: true,
      reason: String(lead.result?.result ?? "").slice(-2000),
    });
  const outcome = await auditAndFix(task, dir, base, values, attempt);
  if (outcome.ok || outcome.question) return done(outcome);
  const failures = outcome.failures;
  const lastWords = String(lead.result?.result ?? "").slice(-1500);
  return done({
    ok: false,
    reason: `${failures.join("\n\n") || "the auditor did not pass the work"}\n\nlead's last message:\n${lastWords}`,
  });
}

// ---------- the main checkout: commits, resets, gates ----------

let merged = 0;
let epoch = 0;
let lastFullGreen = null;
/** The last commit the full suite was green at, kept across runs so a restart need not run it again. */
const GREEN = path.join(STATE, "last-green");
function markGreen(sha) {
  lastFullGreen = sha;
  fs.writeFileSync(GREEN, `${sha}\n`);
}
let halt = null;
const mergedSinceFull = [];

/** Harness-owned and Guillaume-owned files, kept across every reset of the main checkout. */
function keptFiles() {
  const inDir = (d) => (fs.existsSync(d) ? fs.readdirSync(d).map((f) => path.join(d, f)) : []);
  return [
    TASKS_FILE,
    TASKS_ARCHIVE,
    PROGRESS,
    REVIEW,
    VALIDATIONS,
    ...inDir(NOTES),
    ...inDir(QUESTIONS),
  ].filter((f) => fs.existsSync(f));
}

function snapshot() {
  return keptFiles().map((f) => [f, fs.readFileSync(f, "utf8")]);
}

function restore(saved, { tasks = true } = {}) {
  for (const [f, text] of saved) {
    if (!tasks && (f === TASKS_FILE || f === TASKS_ARCHIVE)) continue;
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, text);
  }
}

/** Every reset of the main checkout goes through here, so no log, note or answer is lost. */
function resetRoot(rev) {
  const saved = snapshot();
  git(`reset -q --hard ${rev}`);
  restore(saved);
}

function commitHarness(message) {
  const paths = [...keptFiles(), NOTES, QUESTIONS]
    .filter((f) => fs.existsSync(f))
    .map((f) => `"${rel(f)}"`);
  if (paths.length === 0) return;
  sh(
    `npx --no-install biome format --write ${keptFiles()
      .map((f) => `"${rel(f)}"`)
      .join(" ")}`,
  );
  git(`add -A -- ${paths.join(" ")}`);
  if (sh("git diff --cached --quiet").code === 0) return;
  let r = sh(`git commit -s -q -m "${message}"`);
  if (r.code !== 0) {
    // A hook rewrote a file: stage it and commit again, once.
    git(`add -A -- ${paths.join(" ")}`);
    r = sh(`git commit -s -q -m "${message}"`);
    if (r.code !== 0) throw new Error(`harness commit failed:\n${tail(r.out)}`);
  }
}

function writeBoard(list, running) {
  const count = (s) => list.tasks.filter((t) => t.status === s).length;
  const lines = [
    "# Engine harness status",
    "",
    `Updated ${new Date().toISOString()} · ${count("done")} done · ${count("todo")} to do · ${count("blocked")} blocked · ${count("waiting-human")} waiting for Guillaume${halt ? ` · HALTED: ${halt}` : ""}`,
    "",
    "| id | status | attempts | title |",
    "| --- | --- | --- | --- |",
    ...list.tasks.map(
      (t) =>
        `| ${t.id} | ${running.has(t.id) ? "running" : t.status} | ${t.attempts ?? 0} | ${t.title} |`,
    ),
    "",
  ];
  fs.writeFileSync(STATUS, lines.join("\n"));
}

/** Guillaume's queue: an item waits there once, never as the same open line twice. */
function queue(line) {
  const text = fs.existsSync(REVIEW) ? fs.readFileSync(REVIEW, "utf8") : "";
  if (!text.includes(line.trim())) fs.appendFileSync(REVIEW, line);
}

/** Ticks the open lines of an answered item, so the queue shows only what still waits. */
function closeQueue(id) {
  if (!fs.existsSync(REVIEW)) return;
  const text = fs.readFileSync(REVIEW, "utf8");
  const open = new RegExp(`^- \\[ \\] ((?:look at )?${id}\\b)`, "gm");
  const next = text.replace(open, "- [x] $1");
  if (next !== text) fs.writeFileSync(REVIEW, next);
}

function logProgress(line) {
  if (!fs.existsSync(PROGRESS))
    fs.writeFileSync(PROGRESS, "# Engine progress\n\nOne line per harness event, newest last.\n\n");
  fs.appendFileSync(PROGRESS, `- ${new Date().toISOString()} ${line}\n`);
}

/** Runs gate commands in the main checkout; returns null when green, else { reason, log }. */
function gate(commands, cwd = ROOT) {
  for (const cmd of commands) {
    const logFile = path.join(LOGS, `gate-${Date.now()}.log`);
    const r = sh(`{ git rev-parse HEAD; ${cmd}; } > "${logFile}" 2>&1`, { cwd });
    if (r.code !== 0) {
      const log = fs.readFileSync(logFile, "utf8");
      return { reason: `\`${cmd}\` exited ${r.code}:\n${tail(log, 40)}`, log };
    }
  }
  return null;
}

/** gate for the merge, run while the other workers' sessions go on: merges stay one at a time, the loop awaits settle. */
async function gateAsync(commands, cwd = ROOT) {
  for (const cmd of commands) {
    const logFile = path.join(LOGS, `gate-${Date.now()}.log`);
    const r = await shAsync(`{ git rev-parse HEAD; ${cmd}; } > "${logFile}" 2>&1`, { cwd });
    if (r.code !== 0) {
      const log = fs.readFileSync(logFile, "utf8");
      return { reason: `\`${cmd}\` exited ${r.code}:\n${tail(log, 40)}`, log };
    }
  }
  return null;
}

/** After a merge that changed a tool's lockfile, install it in the main checkout once. */
function installTools(before) {
  const changed = sh(`git diff --name-only ${before} HEAD`).out.split("\n");
  for (const f of changed.filter((x) => /^tools\/[^/]+\/package-lock\.json$/.test(x))) {
    const dir = path.dirname(f);
    out(`  npm ci in ${dir}`);
    const r = sh(`npm ci --prefix "${dir}" --no-audit --no-fund`);
    if (r.code !== 0) logProgress(`npm ci in ${dir} failed: ${tail(r.out, 3).replace(/\n/g, " ")}`);
  }
}

/** Returns null on success, else { reason, retry }. */
async function integrate(task, res) {
  const list = loadTasks();
  const byId = new Map(list.tasks.map((t) => [t.id, t]));
  if (res.epoch !== epoch && !depsMet(task, byId))
    return { reason: "a dependency was sent back by a rewind while this task ran", retry: true };
  const before = git("rev-parse HEAD");
  const rebase = sh(`git rebase --onto ${config.branch} ${res.base} harness/${task.id}`, {
    cwd: res.dir,
  });
  if (rebase.code !== 0) {
    sh("git rebase --abort", { cwd: res.dir });
    return {
      reason: `rebase conflict with work merged meanwhile:\n${tail(rebase.out, 20)}`,
      retry: true,
      conflict: true,
    };
  }
  const ff = sh(`git merge --ff-only harness/${task.id}`);
  if (ff.code !== 0) return { reason: `fast-forward refused:\n${tail(ff.out, 20)}`, retry: true };
  const red = await gateAsync(config.fastGate);
  if (red) {
    resetRoot(before);
    return { reason: `fast gate red after the merge:\n${red.reason}` };
  }
  installTools(before);
  merged++;
  mergedSinceFull.push({ id: task.id, before });
  return null;
}

function blame(list, culprit, redLog, back) {
  mergedSinceFull.slice(culprit).forEach(({ id }, i) => {
    const t = list.tasks.find((x) => x.id === id);
    t.status = "todo";
    delete t.commit;
    if (i === 0) {
      t.attempts = (t.attempts ?? 0) + 1;
      if (t.attempts >= config.maxAttempts) t.status = "blocked";
      addNote(t, "the full suite went red after this merge", redLog.slice(-6000));
    } else
      addNote(
        t,
        "re-queued: merged after a task that broke the full suite",
        `culprit ${mergedSinceFull[culprit].id}`,
      );
  });
  out(`full suite RED: ${mergedSinceFull[culprit].id} broke it; rewound to ${back.slice(0, 9)}`);
  logProgress(
    `full suite red: ${mergedSinceFull[culprit].id} sent back, branch rewound to ${back.slice(0, 9)}`,
  );
}

/**
 * The whole suite, every few merges, after G0-01 and at the end. When it is red, the harness
 * finds the first merge after which it went red, rewinds the branch to just before it, sends
 * that task back with one more attempt, and re-queues the tasks merged after it for free.
 */
function fullSuiteCheck(list, { force = false } = {}) {
  if (mergedSinceFull.length === 0) return;
  if (!force && merged % config.fullSuiteEvery !== 0) return;
  out(`full suite after ${merged} merges`);
  const head = git("rev-parse HEAD");
  let red = gate(config.fullGate);
  if (red) {
    // A loaded machine or a flaky test goes red once: only a second red at the same commit counts.
    out("full suite red: once more at the same commit");
    red = gate(config.fullGate);
    if (!red) {
      logProgress(
        `full suite red then green at ${head.slice(0, 9)}: a flaky test, see the gate logs`,
      );
      queue(
        `\n- [ ] flaky full suite at ${head.slice(0, 9)}: red, then green at the same commit; the red log is the gate log before the last one in .harness/logs/\n`,
      );
    }
  }
  if (!red) {
    markGreen(head);
    mergedSinceFull.length = 0;
    logProgress(`full suite green at ${head.slice(0, 9)}`);
    return;
  }
  if (!lastFullGreen) {
    const g0 = list.tasks.find((t) => t.id === "G0-01");
    if (g0?.status === "done") {
      halt =
        "the full suite is red and was never green in this run: fix it (see the last gate log), then rerun";
      logProgress(`HALT: ${halt}`);
    } else logProgress(`full suite red at ${head.slice(0, 9)} before G0-01 is done: carrying on`);
    mergedSinceFull.length = 0;
    return;
  }
  const saved = snapshot();
  // Before blaming a merge: the last green commit must still be green. If it is red too, the
  // cause is the machine or the clock (a test tied to the hour), and no merge is rewound.
  git(`reset -q --hard ${lastFullGreen}`);
  const stale = gate(config.fullGate);
  if (stale) {
    git(`reset -q --hard ${head}`);
    restore(saved);
    halt = `the full suite is red at ${head.slice(0, 9)} and at the last green commit ${lastFullGreen.slice(0, 9)} too: the machine or the clock, not a merge; nothing was rewound (see the last gate log)`;
    logProgress(`HALT: ${halt}`);
    return;
  }
  let culprit = mergedSinceFull.length - 1;
  let redLog = red.log;
  for (let k = 0; k < mergedSinceFull.length - 1; k++) {
    git(`reset -q --hard ${mergedSinceFull[k + 1].before}`);
    const r = gate(config.fullGate);
    if (r) {
      culprit = k;
      redLog = r.log;
      break;
    }
  }
  const back = mergedSinceFull[culprit].before;
  git(`reset -q --hard ${back}`);
  restore(saved);
  blame(list, culprit, redLog, back);
  mergedSinceFull.length = 0;
  epoch++;
  saveTasks(list);
  commitHarness("harness: rewind after a red full suite");
}

/** `<id>: ok` lines in VALIDATIONS.md, counted per id (a task may ask more than once). */
/**
 * The emulator rung of the perf ladder (SPEC.md, Performance): every few merges the harness
 * itself runs the commands of `deviceGate` (a .perf build on one emulator, compared with the
 * run before). A red one never rewinds: an emulator is noisy, so it goes to Guillaume's queue.
 */
function deviceCheck() {
  const lane = config.deviceGate;
  if (!lane?.every || !lane.commands?.length || merged % lane.every !== 0) return;
  out(`device gate after ${merged} merges`);
  const head = git("rev-parse --short HEAD");
  const red = gate(lane.commands);
  logProgress(`device gate ${red ? "red" : "green"} at ${head}`);
  if (red)
    queue(
      `\n- [ ] device gate red at ${head}: ${red.reason.split("\n")[0]}; read the last gate log in .harness/logs/ and the emulator report it names\n`,
    );
}

function validations() {
  const counts = new Map();
  if (!fs.existsSync(VALIDATIONS)) return counts;
  for (const l of fs.readFileSync(VALIDATIONS, "utf8").split("\n")) {
    const id = l.match(/^([A-Z][A-Za-z0-9]*-[0-9]{2,3}):\s*ok\b/)?.[1];
    if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

function humanLine(t) {
  if (t.kind === "perf")
    return `\n- [ ] ${t.id}: ${t.title}. On the phone: \`npm run android:release\` at commit ${git("rev-parse --short HEAD")} or later, then \`scripts/iso/perf.sh <serial>\`; put the report under docs/architecture/engine/perf/${t.id}/ and write \`${t.id}: ok\` in VALIDATIONS.md (or \`${t.id}: not ok, <reason>\`).\n`;
  return `\n- [ ] ${t.id}: ${t.title}. Write \`${t.id}: ok\` in VALIDATIONS.md when it holds (or \`${t.id}: not ok, <reason>\`).\n`;
}

/** An item answered in VALIDATIONS.md, and not asking again, leaves the queue. */
function closeAnswered(list, ok) {
  for (const t of list.tasks) {
    const answers = ok.get(t.id) ?? 0;
    const asking = t.status === "waiting-human" && (t.asked ?? 0) > answers;
    if (answers > 0 && !asking) closeQueue(t.id);
  }
}

/** Human, phone and question tasks never get a session while they wait. */
function settleWaiting(list) {
  const ok = validations();
  const byId = new Map(list.tasks.map((x) => [x.id, x]));
  let changed = false;
  for (const t of list.tasks) {
    const answers = ok.get(t.id) ?? 0;
    const human = t.kind === "human" || t.kind === "perf";
    if (t.status === "waiting-human" && t.asked && answers >= t.asked) {
      t.status = "todo"; // a question was answered: the task runs again, attempts untouched
      logProgress(`${t.id} answered by Guillaume, back in the queue`);
      changed = true;
    } else if (human && t.status !== "done" && answers > 0) {
      t.status = "done";
      logProgress(`${t.id} validated by Guillaume`);
      changed = true;
    } else if (human && t.status === "todo" && depsMet(t, byId)) {
      t.status = "waiting-human";
      queue(humanLine(t));
      logProgress(`${t.id} waiting for Guillaume`);
      changed = true;
    }
  }
  closeAnswered(list, ok);
  if (
    changed ||
    sh(`git status --porcelain -- "${rel(VALIDATIONS)}" "${rel(QUESTIONS)}"`).out.trim()
  ) {
    saveTasks(list);
    commitHarness("harness: answers, human and phone queue");
  }
}

async function review(list) {
  out(`review after ${merged} merges`);
  const text = fill(prompt("review"), {
    LOG: git("log --oneline -40"),
    MAX: String(config.maxReviewTasks),
  });
  const r = await session({
    role: `review-${merged}`,
    model: config.models.reviewer,
    cwd: ROOT,
    text,
    readOnly: true,
    schemaName: "new-tasks",
  });
  const proposed = (r.structured?.tasks ?? []).slice(0, config.maxReviewTasks);
  if (proposed.length === 0) return;
  // The session runs for minutes: re-read tasks.json, or an edit made meanwhile (an answer, a task added by hand) is overwritten.
  list.tasks = loadTasks().tasks;
  let n = list.tasks.filter((t) => t.group === "R").length;
  for (const p of proposed) {
    n++;
    const deps = [...new Set([...(p.deps ?? []), "G0-01"])];
    list.tasks.push({
      ...p,
      id: `R-${String(n).padStart(2, "0")}`,
      group: "R",
      status: "todo",
      attempts: 0,
      deps,
    });
  }
  const rules = planRules(plannedWave(list));
  const added = list.tasks.slice(-proposed.length).map((t) => t.id);
  const merge = rules.final ? list.tasks.find((t) => (t.hardDeps ?? []).length > 0) : null;
  if (merge) merge.deps = [...new Set([...(merge.deps ?? []), ...added])];
  const problems = validateTasks(list, rules);
  if (problems.length) {
    if (merge) merge.deps = merge.deps.filter((d) => !added.includes(d));
    list.tasks.splice(-proposed.length);
    out(`  review proposed invalid tasks, dropped: ${problems.join("; ")}`);
    return;
  }
  saveTasks(list);
  logProgress(`review added ${proposed.map((p) => p.title).join("; ")}`);
  commitHarness("harness: tasks from the periodic review");
}

// ---------- planner (the initializer) ----------

/** The seed G0-01 and every task already done survive any re-plan unchanged. */
function keepFixed(list, existing) {
  const seed = existing.tasks.find((t) => t.id === "G0-01");
  const fixed = existing.tasks.filter(
    (t) => t.status === "done" || t.status === "waiting-human" || t.id === "G0-01",
  );
  const ids = new Set(fixed.map((t) => t.id));
  list.tasks = [...fixed, ...(list.tasks ?? []).filter((t) => !ids.has(t.id))];
  for (const t of list.tasks) {
    const old = existing.tasks.find((x) => x.id === t.id);
    t.status = old?.status ?? "todo";
    t.attempts = old?.attempts ?? 0;
  }
  if (seed) list.tasks[list.tasks.findIndex((t) => t.id === "G0-01")] = seed;
}

async function planRound(round, proposed, existing, feedback, wave, auditOnly = false) {
  // The planner amends its last proposal instead of starting over, so fixed findings stay fixed.
  const before = fs.existsSync(proposed) ? fs.readFileSync(proposed, "utf8") : "";
  if (before) fs.writeFileSync(proposed.replace(/\.json$/, `.before-round${round}.json`), before);
  if (!auditOnly) await planSession(round, proposed, existing, feedback, wave);
  return checkProposal(round, proposed, existing, wave, auditOnly ? "" : before);
}

function planSession(round, proposed, existing, feedback, wave) {
  return session({
    role: `plan${round}`,
    model: config.models.planner,
    cwd: ROOT,
    text: fill(prompt("plan"), {
      OUT: proposed,
      EXISTING: JSON.stringify(existing, null, 2),
      FEEDBACK: feedback,
      ...waveText(wave),
    }),
  });
}

/** The mechanical rules, then the plan auditor. `before` is the file the planner started from. */
/**
 * How wide the proposal runs, simulated as readyTasks picks: rounds of at most `workers` tasks whose
 * deps are met and whose writes do not overlap. G8 came out at 1.2 tasks at a time with a rule
 * asking for chains of about 5 (Fable, 2026-11-23); the plan audit now reads the measured width.
 */
/** One simulated round of planWidth: tasks whose deps are done and whose writes do not clash. */
function pickRound(todo, ids, done) {
  const picked = [];
  const clash = (a, b) => exclusive(a) || exclusive(b) || writesOverlap(a.writes, b.writes);
  for (const t of todo) {
    if (done.has(t.id) || picked.length >= WORKERS) continue;
    const ready = (t.deps ?? []).every((d) => !ids.has(d) || done.has(d));
    if (ready && !picked.some((p) => clash(p, t))) picked.push(t);
  }
  return picked;
}

function planWidth(list) {
  const todo = list.tasks.filter((t) => t.status !== "done" && !["human", "perf"].includes(t.kind));
  const ids = new Set(todo.map((t) => t.id));
  const done = new Set();
  let rounds = 0;
  while (done.size < todo.length && rounds < 500) {
    const picked = pickRound(todo, ids, done);
    if (!picked.length) break;
    rounds++;
    for (const p of picked) done.add(p.id);
  }
  const width = rounds ? (done.size / rounds).toFixed(1) : "0";
  return `${todo.length} machine tasks in ${rounds} rounds of at most ${WORKERS}: ${width} at a time on average`;
}

async function checkProposal(round, proposed, existing, wave, before) {
  if (!fs.existsSync(proposed)) return { feedback: `- You did not write ${proposed}.` };
  if (before && fs.readFileSync(proposed, "utf8") === before)
    return { feedback: `- ${proposed} is unchanged: you fixed none of the findings.` };
  let list;
  try {
    list = readJson(proposed);
  } catch (e) {
    return { feedback: `- ${proposed} is not valid JSON: ${e.message}`, mechanical: true };
  }
  keepFixed(list, existing);
  // Mechanical rules first: they cost no audit and do not use up a round.
  const problems = validateTasks(list, planRules(wave));
  if (!problems.length) problems.push(...rgOwnershipProblems(list, ROOT));
  if (problems.length)
    return { feedback: problems.map((p) => `- ${p}`).join("\n"), mechanical: true };
  const audit = await session({
    role: `plan-audit${round}`,
    model: config.models.auditor,
    cwd: ROOT,
    text: fill(prompt("plan-audit"), { FILE: proposed, WIDTH: planWidth(list), ...waveText(wave) }),
    readOnly: true,
    schemaName: "plan-audit",
  });
  const blocking = audit.structured?.blocking ?? ["the plan auditor returned no verdict"];
  // `checked`: the list passed the mechanical rules, so it can run even with findings left open.
  if (blocking.length) return { feedback: blocking.map((p) => `- ${p}`).join("\n"), checked: list };
  return { list, minor: audit.structured?.minor ?? [] };
}

/** The placeholders that tell the planner and its auditor which groups this wave covers. */
function waveText(wave) {
  const later = WAVES.slice(wave).flat();
  return {
    WAVE: `${wave} of ${WAVES.length}`,
    RULES: JSON.stringify(planRules(wave)),
    GROUPS: WAVES[wave - 1].join(", "),
    DONE_GROUPS:
      WAVES.slice(0, wave - 1)
        .flat()
        .join(", ") || "none",
    LATER: later.length ? later.join(", ") : "none: this is the last wave",
    FINAL:
      wave >= WAVES.length
        ? "This is the last wave: it holds the final merge task (rule 8)."
        : "This is not the last wave: no task has `hardDeps` yet; the final merge comes in the last wave.",
  };
}

/** One audit of a hand-fixed file, then stop: whoever fixed it reads the findings. */
function handFixRefused(history, r) {
  recordFindings(history, "hand-fixed proposal", r);
  out("not adopted; fix the findings by hand and run --audit-first again, or --resume");
  return false;
}

function pastFindings(history) {
  const past = fs.existsSync(history) ? fs.readFileSync(history, "utf8") : "";
  if (!past) return "none yet";
  return `Every finding on this wave so far, oldest first. The last round's findings are open; the earlier ones were meant to be fixed and must stay fixed:\n\n${past}`;
}

function recordFindings(history, label, r) {
  fs.appendFileSync(history, `\n## ${label} (${new Date().toISOString()})\n\n${r.feedback}\n`);
  out(`plan ${label}: not adopted\n${r.feedback.split("\n").slice(0, 8).join("\n")}`);
}

/** --resume keeps the last proposal and every finding; otherwise start from the current list. */
function startPlan(proposed, history, existing) {
  if (!argv.includes("--resume") && !argv.includes("--audit-first")) {
    writeJson(proposed, existing);
    fs.rmSync(history, { force: true });
  } else if (!fs.existsSync(proposed)) {
    out(`${proposed} is missing; run \`npm run harness plan\` first.`);
    return false;
  }
  fs.mkdirSync(path.dirname(history), { recursive: true });
  return true;
}

function adoptPlan(r, wave, round) {
  r.list.wave = wave;
  r.list.planned = wave >= WAVES.length;
  saveTasks(r.list);
  if (r.open)
    fs.appendFileSync(
      REVIEW,
      `\n## Findings left open on the plan, wave ${wave} (${new Date().toISOString().slice(0, 10)})\n\nThe plan was adopted after ${round} rounds without a clean audit. Judge each: a real one is fixed in tasks.json.\n\n${r.open}\n`,
    );
  if (r.minor.length)
    fs.appendFileSync(
      REVIEW,
      `\n## Minor findings on the plan, wave ${wave} (${new Date().toISOString().slice(0, 10)})\n\n${r.minor.map((m) => `- ${m}`).join("\n")}\n`,
    );
  logProgress(`plan wave ${wave} adopted: ${r.list.tasks.length} tasks (round ${round})`);
  commitHarness(`harness: task plan, wave ${wave}`);
  out(
    `plan adopted (wave ${wave} of ${WAVES.length}): ${r.list.tasks.length} tasks, ${r.minor.length} minor finding(s) in REVIEW.md`,
  );
  return true;
}

/**
 * The plan of wave 2 never passed its audit in 12 rounds: after `planRounds` the last proposal is
 * adopted with its findings left open in REVIEW.md. The mechanical rules are never waived.
 */
function roundsSpent(r, wave, history) {
  if (r?.checked)
    return adoptPlan({ list: r.checked, minor: [], open: r.feedback }, wave, config.planRounds);
  out(
    `PLAN NOT ADOPTED after ${config.planRounds} rounds; findings in ${history}. Continue with \`npm run harness plan -- --resume\`.`,
  );
  return false;
}

async function plan() {
  const proposed = path.join(STATE, "plan", "tasks.proposed.json");
  const history = path.join(STATE, "plan", "findings.md");
  const existing = fs.existsSync(TASKS_FILE) ? loadTasks() : { version: 1, tasks: [] };
  const wave = Math.min(plannedWave(existing) + 1, WAVES.length);
  if (!startPlan(proposed, history, existing)) return false;
  // --audit-first: the proposal was fixed by hand, so audit it before the planner touches it.
  const auditOnly = argv.includes("--audit-first");
  out(`planning wave ${wave} of ${WAVES.length}: ${WAVES[wave - 1].join(", ")}`);
  let mechanicalLeft = config.planMechanicalRetries ?? 3;
  let r;
  for (let round = 1; round <= config.planRounds; ) {
    r = await planRound(round, proposed, existing, pastFindings(history), wave, auditOnly);
    if (r.list) return adoptPlan(r, wave, round);
    if (auditOnly) return handFixRefused(history, r);
    // A mechanical refusal costs no audit, so the first few do not use up a round.
    const free = r.mechanical && mechanicalLeft > 0;
    if (free) mechanicalLeft--;
    recordFindings(history, free ? `round ${round}, mechanical check` : `round ${round}`, r);
    if (!free) round++;
  }
  return roundsSpent(r, wave, history);
}

// ---------- probe ----------

async function probe() {
  let bad = 0;
  for (const [role, model] of Object.entries(config.models)) {
    const r = await session({
      role: `probe-${role}`,
      model,
      cwd: ROOT,
      text: 'Reply with {"pass": true, "must": [], "should": []}.',
      readOnly: true,
      schemaName: "audit",
    });
    const ok = r.structured?.pass === true;
    if (!ok) bad++;
    out(`${role} (${model}): ${ok ? "ok" : `FAILED, see ${rel(r.logFile)}`}`);
  }
  return bad === 0;
}

// ---------- the loop ----------

function stopRequested() {
  if (halt) return halt;
  if (fs.existsSync(path.join(STATE, "STOP"))) return "STOP file";
  if (config.maxHours && Date.now() - STARTED > config.maxHours * 3_600_000)
    return "maxHours reached";
  return null;
}

// A task that just asked keeps its writes this long, so its answer does not find them taken by a
// clashing task started in the same minute (G8-04 waited 8h07, 5h46, 5h34 and 0h59 that way).
const RESERVE_MS = 10 * 60_000;

const reservedNow = (t) =>
  Boolean(t.askedAt) && t.status !== "done" && Date.now() - Date.parse(t.askedAt) < RESERVE_MS;

function readyTasks(list, running) {
  const byId = new Map(list.tasks.map((t) => [t.id, t]));
  const clash = (a, b) => exclusive(a) || exclusive(b) || writesOverlap(a.writes, b.writes);
  const reserved = list.tasks.filter(reservedNow);
  const picked = [];
  for (const t of list.tasks) {
    if (running.size + picked.length >= WORKERS) break;
    if (t.status !== "todo" || ["human", "perf"].includes(t.kind) || running.has(t.id)) continue;
    if ((ONLY && t.id !== ONLY) || !depsMet(t, byId)) continue;
    const busy = [
      ...[...running.keys()].map((id) => byId.get(id)),
      ...picked,
      ...reserved.filter((r) => r.id !== t.id),
    ];
    if (!busy.some((b) => clash(b, t))) picked.push(t);
  }
  return picked;
}

function recordFailure(t, res, failure) {
  if (res.question) {
    t.status = "waiting-human";
    t.asked = (validations().get(t.id) ?? 0) + 1;
    t.askedAt = new Date().toISOString();
    queue(
      `\n- [ ] ${t.id} asks a question: read docs/architecture/engine/questions/${t.id}.md, answer in it, then write \`${t.id}: ok\` in VALIDATIONS.md.\n`,
    );
    logProgress(`${t.id} stopped on a question for Guillaume`);
    out(`${t.id} asks a question`);
  } else if (failure.retry && (!failure.conflict || (t.rebaseRetries ?? 0) < 2)) {
    if (failure.conflict) t.rebaseRetries = (t.rebaseRetries ?? 0) + 1;
    addNote(t, "retry without counting an attempt", failure.reason);
  } else {
    t.attempts = (t.attempts ?? 0) + 1;
    addNote(t, `attempt ${t.attempts} failed`, failure.reason);
    if (t.attempts >= config.maxAttempts) t.status = "blocked";
    logProgress(`${t.id} attempt ${t.attempts} failed${t.status === "blocked" ? ", BLOCKED" : ""}`);
    out(`${t.id} failed (attempt ${t.attempts})`);
  }
}

/**
 * What a stopped session leaves, kept before its worktree goes. Only work that never reached the
 * merge is kept: after a rebase its base is no longer its own.
 */
function salvage(t, res) {
  if (res.ok) {
    fs.rmSync(workFile(t), { force: true });
    sh(`git update-ref -d ${workRef(t)}`);
  } else if (res.dir) {
    keepQuestion(t, res.dir);
    keepWork(t, res.dir, res.base);
  }
}

/** Bookkeeping after a task's sessions end: merge or record the failure, then commit. */
async function settle(id, res) {
  const list = loadTasks();
  const t = list.tasks.find((x) => x.id === id);
  salvage(t, res);
  const failure = res.ok ? await integrate(t, res) : { reason: res.reason, retry: res.retry };
  if (!failure) {
    t.status = "done";
    t.commit = git("rev-parse HEAD");
    delete t.rebaseRetries;
    logProgress(`${t.id} done at ${t.commit.slice(0, 9)}: ${t.title}`);
    if (t.kind === "visual")
      queue(
        `\n- [ ] look at ${t.id} (${t.title}): images in docs/architecture/engine/review/${t.id}/\n`,
      );
    out(`${t.id} DONE`);
  } else recordFailure(t, res, failure);
  if (res.dir) dropWorktree(t, res.dir);
  saveTasks(list);
  commitHarness(`harness: ${t.id} ${t.status}`);
  fullSuiteCheck(list, { force: !failure && t.id === "G0-01" });
  if (!failure && !halt) deviceCheck();
  if (!failure && merged % config.reviewEvery === 0) await review(loadTasks());
}

function start(t) {
  return work(t, epoch)
    .catch((e) => ({ ok: false, reason: `harness error: ${e.message}` }))
    .then((res) => ({ id: t.id, res }));
}

/** Once every task is done or waiting on Guillaume, plan the next wave, if there is one. */
async function nextWave(list) {
  if (halt || ONLY || plannedWave(list) >= WAVES.length) return false;
  if (!list.tasks.every((t) => t.status === "done" || t.status === "waiting-human")) return false;
  out(`wave ${plannedWave(list)} finished: planning the next one`);
  if (await plan()) return true;
  out("the next wave was not adopted: run `npm run harness plan -- --resume`, attended");
  return false;
}

function endMessage(list, stop) {
  if (stop) return `stopped: ${stop}`;
  const left = list.tasks.filter((t) => t.status === "todo" && (!ONLY || t.id === ONLY));
  if (left.length)
    return `nothing can start: ${left.map((t) => t.id).join(", ")} wait on blocked or human work`;
  return "every task is done or waiting";
}

/** Nothing is running: check the end whole, plan the next wave, or end the run (false). */
async function idle(list, stop) {
  if (mergedSinceFull.length && !halt) {
    fullSuiteCheck(list, { force: true }); // the end of a run is always checked whole
    return true;
  }
  if (!stop && (await nextWave(list))) return true;
  out(endMessage(list, stop));
  logProgress(`run ended: ${endMessage(list, stop)}`);
  commitHarness("harness: end of run");
  return false;
}

/** The full suite before any work: sets `lastFullGreen`, or halts the run on a red base. */
function startingPoint() {
  commitHarness("harness: files left from the previous run");
  const head = git("rev-parse HEAD");
  const green = fs.existsSync(GREEN) ? fs.readFileSync(GREEN, "utf8").trim() : "";
  // Green at the recorded commit, and only queue files since (answers, the board, the log): no test reads them.
  if (green && onlyChanged(green, head, GUILLAUME)) {
    markGreen(head);
    out(`full suite skipped: green at ${green.slice(0, 9)}, only queue files changed since`);
    logProgress(
      `run started at ${head.slice(0, 9)}, full suite green at ${green.slice(0, 9)} (queue files only since)`,
    );
    return;
  }
  out("full suite on the starting point");
  let red = gate(config.fullGate);
  if (red) {
    out("full suite red on the starting point: once more");
    red = gate(config.fullGate);
  }
  if (red) lastFullGreen = null;
  else markGreen(head);
  logProgress(
    `run started at ${git("rev-parse HEAD").slice(0, 9)}, full suite ${lastFullGreen ? "green" : "red"}`,
  );
  // Work merged on a red base cannot be checked: once G0-01 made the gates green, a run
  // never starts on a red suite. It used to work for an hour, then halt at the first check.
  if (red && loadTasks().tasks.find((t) => t.id === "G0-01")?.status === "done") {
    halt =
      "the full suite is red on the starting point, twice: fix it (see the last gate log), then rerun";
    logProgress(`HALT: ${halt}`);
  }
}

/** A task that just asked holds its writes: wait a minute for the answer instead of ending the run. */
async function awaitReservation(list, stop) {
  if (stop || !list.tasks.some(reservedNow)) return false;
  await new Promise((r) => setTimeout(r, 60_000));
  return true;
}

async function loop() {
  const running = new Map();
  sh("git worktree prune");
  startingPoint();
  while (true) {
    settleWaiting(loadTasks());
    const list = loadTasks();
    const stop = stopRequested();
    if (!stop) for (const t of readyTasks(list, running)) running.set(t.id, start(t));
    writeBoard(list, running);
    if (running.size === 0) {
      if ((await awaitReservation(list, stop)) || (await idle(list, stop))) continue;
      return stop;
    }
    // Merges and bookkeeping run one at a time, while the other workers keep going. A tick every
    // minute brings the loop back to the top, so an answer written while every running task is
    // still working starts its task then, not when one of them ends (G7-27 waited on G7-24, 19 Nov).
    const tick = new Promise((resolve) => setTimeout(() => resolve(null), 60_000).unref());
    const done = await Promise.race([...running.values(), tick]);
    if (!done) continue;
    const { id, res } = done;
    running.delete(id);
    await settle(id, res);
  }
}

/**
 * How a run ended, for whoever restarts it (tools/harness/prompts/supervise.md): an exit code
 * and what to do next. 0 finished, 10 waiting for Guillaume, 11 halted on a red gate,
 * 12 blocked tasks, 13 stopped on request. 1 is a crash, 2 a refused start, 130 a signal.
 */
function outcome(list, stop) {
  const has = (s) => list.tasks.some((t) => t.status === s);
  if (halt) return [11, "fix the red gate named in the last gate log, then rerun"];
  if (stop) return [13, "rerun when ready"];
  if (ONLY)
    return list.tasks.find((t) => t.id === ONLY)?.status === "done"
      ? [0, "nothing"]
      : [12, `read docs/architecture/engine/notes/${ONLY}.md, then rerun`];
  if (has("blocked"))
    return [12, "read the notes of the blocked tasks, fix or reset them, then rerun"];
  if (has("waiting-human"))
    return [10, "answer the open lines of REVIEW.md in VALIDATIONS.md, then rerun"];
  if (plannedWave(list) < WAVES.length)
    return [10, "the next wave was not adopted: `npm run harness plan -- --resume`, attended"];
  if (has("todo")) return [12, "tasks are left that nothing can start: read tasks.json"];
  return [0, "nothing"];
}

/** `status`: a live run owns the board (it knows what is running), so it is only printed. */
function printStatus() {
  if (!lockHolder() || !fs.existsSync(STATUS)) writeBoard(loadTasks(), new Map());
  process.stdout.write(fs.readFileSync(STATUS, "utf8"));
}

/** The last line of a run and its exit code. */
function finish(stop) {
  const list = loadTasks();
  const [code, next] = outcome(list, stop);
  process.stdout.write(
    `HARNESS_END ${JSON.stringify({ code, reason: endMessage(list, stop), next })}\n`,
  );
  process.exit(code);
}

async function main() {
  if (command === "status") return printStatus();
  preflight();
  takeLock();
  if (command === "probe") process.exit((await probe()) ? 0 : 1);
  if (command === "plan" || !fs.existsSync(TASKS_FILE) || plannedWave(loadTasks()) === 0) {
    const ok = await plan();
    if (!ok || command === "plan") process.exit(ok ? 0 : 1);
  }
  const current = loadTasks();
  const problems = validateTasks(current, planRules(plannedWave(current)));
  if (problems.length) {
    out(`tasks.json is invalid:\n- ${problems.join("\n- ")}`);
    process.exit(2);
  }
  finish(await loop());
}

main().catch((e) => {
  out(`HARNESS CRASHED: ${e.stack ?? e}`);
  process.exit(1);
});
