#!/usr/bin/env node
// PreToolUse hook for harness sessions only (HARNESS_ROLE is set by tools/harness/run.mjs).
// It keeps sessions inside their lane: no edits to what the harness or Guillaume owns, no write
// outside the worktree, no command that rewrites history, skips a hook, kills processes or
// reaches the phone. Exit 2 cancels the call and sends the reason back to Claude.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const role = process.env.HARNESS_ROLE ?? "";
if (!role) process.exit(0);
const readOnly = process.env.HARNESS_READONLY === "1" || role.startsWith("plan");
const forbid = process.env.HARNESS_FORBID ?? ""; // the main checkout, for sessions in a worktree
const input = JSON.parse(fs.readFileSync(0, "utf8"));
const tool = input.tool_name ?? "";
const ti = input.tool_input ?? {};
const here = input.cwd ?? process.cwd();
const top =
  process.env.CLAUDE_PROJECT_DIR ??
  spawnSync("git", ["rev-parse", "--show-toplevel"], { cwd: here, encoding: "utf8" }).stdout.trim();

function block(reason) {
  process.stderr.write(`BLOCKED by tools/harness/guard.mjs (${role}): ${reason}\n`);
  process.exit(2);
}

// Paths only Guillaume or the harness may change.
const PROTECTED = [
  /^docs\/architecture\/engine\/(SPEC\.md|VALIDATIONS\.md|tasks\.json|PROGRESS\.md|REVIEW\.md|notes\/)/,
  /^tools\/harness\//,
  /^\.claude\//,
  /^\.harness\//,
  /^\.git(\/|$)/,
  /^\.pre-commit-config\.yaml$/,
  /^\.github\//,
];

const WRITE_TOOLS = new Set(["Edit", "Write", "MultiEdit", "NotebookEdit"]);
if (WRITE_TOOLS.has(tool)) {
  const file = ti.file_path ?? ti.notebook_path ?? "";
  const abs = path.resolve(here, file);
  if (role.startsWith("plan")) {
    if (!abs.includes("/.harness/plan/"))
      block("the planner writes only .harness/plan/tasks.proposed.json.");
    process.exit(0);
  }
  if (readOnly) block("this role is read-only: report findings, do not edit.");
  const rel = path.relative(top, abs);
  if (rel.startsWith("..") || path.isAbsolute(rel)) block(`${file} is outside this worktree.`);
  if (PROTECTED.some((re) => re.test(rel))) block(`${rel} belongs to the harness or to Guillaume.`);
  process.exit(0);
}

if (tool !== "Bash") process.exit(0);

const raw = String(ti.command ?? "");
// Quoted strings and heredoc bodies are data (a commit message, a pattern), not commands.
const bare = raw
  .replace(/""|''/g, "")
  .replace(/<<-?\s*['"]?(\w+)['"]?[\s\S]*?\n\s*\1\b/g, "<<heredoc")
  .replace(/'[^']*'|"(\\.|[^"\\])*"/g, "''");
const globalGitOptions =
  /\bgit((\s+-[cC]\s+\S+)|(\s+--(git-dir|work-tree|namespace)(=\S+|\s+\S+)))+/g;
const segments = bare
  .split(/&&|\|\||;|\||\n/)
  .map((s) => s.trim().replace(globalGitOptions, "git"))
  .filter(Boolean);
const head = (seg) =>
  seg.replace(/^(sudo|env|command|nohup|time)\s+/, "").replace(/^([A-Z_]+=\S*\s+)+/, "");

const rules = [
  [
    /^git\s+(push|rebase|merge|reset|worktree|switch|filter-branch|update-ref|replace)\b/,
    "the harness owns branches and history",
  ],
  [/^git\s+checkout\b(?!\s+-b\b)/, "the harness owns branches; undo your own edit with Edit"],
  [/^git\s+commit\b.*(\s-[a-zA-Z]*n\b|--no-verify)/, "hooks are the gate: never skip them"],
  [/(^|\s)SKIP=|core\.hooksPath|--no-verify/, "hooks are the gate: never skip them"],
  [/^(pkill|killall)\b|^kill\s+-(9|KILL)\b/, "killing processes can end the harness itself"],
  [
    /^(adb|maestro|\.\/gradlew|gradlew|gradle|fastlane)\b|^(bash\s+|sh\s+)?(\.\/)?scripts\/iso\/perf\.sh\b/,
    "device work is Guillaume's",
  ],
  [/^rm\s+(-[a-zA-Z]+\s+)*(\/|~|\.\.|\$HOME)/, "delete outside the worktree"],
  [/^npm\s+(publish|login|adduser)\b/, "never publish"],
  [/^gh\s+(pr|release|repo)\b/, "no GitHub writes from a session"],
];
if (/\bgit\s+(-C|--git-dir|--work-tree)[=\s]+(\/|~|\.\.)/.test(bare.replace(/""|''/g, "")))
  block("git on another checkout: work in your worktree only.");
for (const seg of segments) {
  const h = head(seg);
  for (const [re, why] of rules) if (re.test(h)) block(`\`${seg}\`: ${why}.`);
}
// No session reaches into the main checkout, whatever the command.
if (forbid && (raw.includes(forbid) || /\$\{?HARNESS_FORBID/.test(raw)))
  block("the main checkout belongs to the harness: work in your worktree.");

if (readOnly) {
  const mutating = [
    /^git\s+(add|commit|rm|mv|stash|tag|apply|am|cherry-pick|revert|clean|restore)\b/,
    /^(tee|touch|mkdir|mv|cp|rm|rmdir|ln|chmod|truncate)\b/,
    /^sed\s+(-[a-zA-Z]*i|--in-place)/,
    /^npm\s+(i|install|ci|uninstall|update)\b/,
    /^npx\s+biome\s+(format|check|lint)\b.*--write/,
  ];
  for (const seg of segments) {
    const h = head(seg);
    if (mutating.some((re) => re.test(h))) block(`\`${seg}\`: this role is read-only.`);
    if (/(^|\s)\d?>>?\s*(?!&|\/dev\/null)\S/.test(seg))
      block(`\`${seg}\`: this role is read-only (no redirect into a file).`);
  }
}
process.exit(0);
