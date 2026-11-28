# Supervising a harness run

For the Claude Code session that keeps `npm run harness` going (a `/goal` session). The harness does the tasks; you keep it running to the end **without waiting for Guillaume** (his instruction, 2026-11-11): you decide by audit, you retry, you fix what stops the run. He reads what you decided afterwards, in one file.

**Except, since 2026-11-17 (Guillaume):** a question about the look, the layout of the map or the content (what is painted, which building is redrawn or moved, the style bible) is his, and so is every look verdict from wave G8 on. Do not judge it: leave the question unanswered and write an `owed:` line in `DECISIONS.md`; the task waits, the run goes on with what can start and ends with code 10. A mechanical question (a `writes` to widen, a dependency, a check) stays yours, by audit as before.

Three things stay his, whatever happens, because they cannot be taken back: the final merge to main and anything pushed or published; player data, licences, the privacy policy and the release keystore; the player launch. Everything else on the branch is yours to decide.

## The loop

1. `pgrep -af tools/harness/run.mjs`: one run per checkout. If one is alive, wait for it.
2. Start `npm run -s harness` in the background from the main checkout of `feat/village-engine` (a run lasts hours). A run you did not start: wait for it (`tail --pid=<pid> -f /dev/null`), then start your own; its `HARNESS_END` line gives you the state.
3. When it exits, read its last line, `HARNESS_END {"code", "reason", "next"}`, act on the code (table), then go to 1.

| Code | Means | What you do |
| --- | --- | --- |
| 0 | every task is done, no wave left | the end: write the final report (below) |
| 10 | items wait in `REVIEW.md`, or the next wave was not adopted | decide each waiting item by audit (below); for a plan not adopted, see "The plan of a wave" |
| 11 | halted on a red gate | fix it at its source (below), rerun |
| 12 | blocked tasks | unblock them (below), rerun |
| 13 | stopped on request | if you posted `.harness/STOP`, remove it and rerun; if you did not, Guillaume did: stop |
| 1 | the harness crashed | fix the harness (below), rerun |
| 2 | refused to start | do what the preflight names: commit your own files (`git commit -s`), `npm ci`, a missing hook |

`npm run -s harness status` prints the board at any time. A usage limit is not your problem: the harness waits and retries by itself.

**The clock.** The harness's clock lines are in local time; `PROGRESS.md` and `STATUS.md` timestamps are in UTC, and this machine is not (UTC+1): compare them with `date -u` before you call a run slow. The full suite on the starting point takes about 8 minutes.

## Deciding by audit

A decision is never your own opinion of your own work. For each waiting item, **a neutral judge** decides: one fresh subagent that did not build the thing, has no stake in the answer, and receives only the evidence (the question or the images, the spec sections, the rubric), never your reasoning or what you hope to hear. You record what it said. Call a second neutral judge only when the first is unsure or the choice is hard to undo; the project's art agents (`mara`, `theo`, `anim`) are welcome as judges of a look, not required.

- **Write every decision** in `docs/architecture/engine/questions/DECISIONS.md` (the harness commits that folder): the date, the item, the options, what each auditor said, what you chose and how to undo it. Start the line with `owed:` when something is left for Guillaume (a phone measure, a look below the bar).
- **Then answer** in `VALIDATIONS.md`: `<id>: ok, <one line>` or `<id>: not ok, <reason>` (a `not ok` becomes a fix task at the next review). One line per question asked. End the line with "(decided by audit)".
- **Prefer what can be undone**, the simplest option, and the one that serves the five goals of SPEC.md (simple, performant, Bati's, agent-first, beautiful), in that order when they disagree.
- **Subagents on Sonnet with the least context** (the question file, the spec sections, the images): keep the large model for your own judgement.

| Item | Who audits | The rule |
| --- | --- | --- |
| A task's question (`questions/<id>.md`) | settled by the spec, `AGENTS.md`, a recorded decision or the code: answer it yourself with the source. Not settled: the neutral judge recommends one option against the five goals | take its option; when it is unsure, the option that can be undone, else the simpler. Append `## Answer` to the question file, widen the task's `writes` in `tasks.json` when the option needs it (then format it), and write one `ok` line per question asked |
| A look verdict or a baseline (`human` task), a `look at <id>` line | the neutral judge on the images (a contact sheet when something moves, figure-sized crops by day and night when figures are judged), with `docs/designs/village-loop/rubric.md` and §13 of the style bible | **Before wave G8**, sort each finding. An engine defect (something missing, misplaced, at the wrong size or in the wrong frame, png and the app disagreeing, a missing shadow) is `not ok` and gets its fix task. A paint or life finding (night light, painted ground, a sprite's colour and modelling, idle motion, finish) is G8's work: it never makes a verdict `not ok` and gets no next round; add it to the `DECISIONS.md` entry "must open the plan of wave G8". The `VALIDATIONS.md` line keeps only the engine defects and names the task that fixes them; when a verdict changes, replace its line, never append (the review turns every `not ok` no task answers into a task). **From G8 on** (Guillaume, 2026-11-17): the look verdict is his, on a page of captures per step and on the phone after the frame step and at the exit. The judge's rubric score is advice he reads, never the verdict; no measured row may get worse. Until he writes his line, the task waits (`owed:`). The judge still scores each step, for him to read: under 8.5, what to fix, with a new judge on each new capture |
| A phone measure (`perf` task) | `adb devices` shows the Fairphone (a serial that is not `emulator-*`): run it as M5 was run (`npm run android:release`, `scripts/iso/perf.sh <serial> <milestone>`, the `.perf` app only, never uninstall anything), write the report, read any trace into a `traces.md` | with the phone: `ok` when every failed target has its fix task. **No phone plugged in: skip it and go on**, `ok, skipped: no phone plugged in` and an `owed:` line; do not wait for one and do not ask |
| An open question of SPEC.md (Open questions for Guillaume), a contradiction in the style bible | Guillaume (since 2026-11-17): an `owed:` line, never a judge | as a task's question; write the answer in `DECISIONS.md` and in the next spec patch |
| The final merge, a push, a release, the launch flag | nobody | never yours. It is the last line of your final report |

## Commit as you go

The branch is the record: Guillaume follows the run by reading `git log` of `feat/village-engine`.

- **One small signed commit per thing**, as soon as it is checked: one fix, one repaired task, one decision (its `DECISIONS.md` entry with its `VALIDATIONS.md` line), one spec patch. `git commit -s`, a message that says what and why, in English. Never a batch at the end of a stop, never `--amend`, a rebase or a squash of what is already on the branch.
- **Where.** Files of the queue (`VALIDATIONS.md`, `questions/`, `tasks.json`) are committed in the main checkout while no run is alive. Code and tests are committed in a worktree outside the repo and the branch is fast-forwarded once their checks are green.
- **Answer while a run is alive.** Do not wait for a stop to answer a question or a look: get the judge's answer as soon as it lands and write `questions/<id>.md`, `DECISIONS.md`, the `VALIDATIONS.md` line and any widened `writes` (formatted) in the main checkout. The harness reads them at every loop and commits them itself ("harness: answers, human and phone queue"); do not run git in the main checkout yourself. While it handles a red full suite it rewrites these files from memory: never write while its last log line says the full suite is red, and after the next board update check that your lines are still there. Code and harness edits still wait for a stop.
- **Before each start** the main checkout is clean: the preflight refuses tracked changes left uncommitted.
- **No push**: the branch stays local unless Guillaume asks.

## A red gate (code 11)

Find the failing suites in the last `.harness/logs/gate-*.log`.

- **A test tied to the hour, the date or the machine's load** (red on the starting point, or red at the last green commit too): fix it at its source, pin the clock in the test; in a worktree outside the repo, `git commit -s`, the branch fast-forwarded only when the full suite is green there.
- **A real failure on the branch** (the harness could not blame a merge): fix the code the same way, with the test that shows it.
- Never rerun until green, never skip or loosen a test, never lower a threshold, never `--no-verify`.
- **Three different fixes for the same red** and it is still red: revert your fixes, write what you learned in `DECISIONS.md` as `owed:`, and stop. This is the one halt you do not work around: a branch that cannot go green is not a base to build on.

## Blocked tasks (code 12)

Read `docs/architecture/engine/notes/<id>.md`: it says what failed at each attempt.

1. The cause is in the task (a wrong check, `writes` too narrow, a dependency missing, a task too large): fix `tasks.json` (split the task if it is too large), set `status: "todo"`, `attempts: 0`, add a note of what you changed, format (`npx biome format --write docs/architecture/engine/tasks.json`), commit, rerun.
2. The cause is a decision the spec does not settle: decide it by audit, write it in the task's `questions/<id>.md`, then as 1.
3. The cause is outside the task (a bug in code merged earlier): add a fix task before it and make the blocked one depend on it, then as 1.
4. A task blocked again after two such repairs: park it (leave it `blocked`, an `owed:` line saying why) and make sure nothing else depends on it that could run; the run goes on without it. The final report lists parked tasks first.

## The harness crashed (code 1), or misbehaves

Read the stack in the run's output. Fix the bug in `tools/harness/` while no run is alive, try it in a throwaway git repository as the 2026-11-11 audit did (a temp repo with a `tasks.json` of two tasks and `.harness/config.local.json` setting `fullGate` to `true` or `false`), run `npx biome check --error-on-warnings tools/harness/`, commit with `git commit -s`, write the fix in `DECISIONS.md`, rerun. Never weaken a check of the harness to get past it: a guard, the scope check, the test count, the stop gate.

## The plan of a wave

The run plans the next wave by itself: three rounds of plan and audit, then **the plan is adopted even with blocking findings left** (the plan of wave 2 looped for 12 rounds; Guillaume, 2026-11-11). Nobody waits and the run goes on into the wave.

- **Adopted with findings left open** (a section "Findings left open on the plan" in `REVIEW.md`): at your next stop, a neutral judge says of each finding whether it is real. Fix the real ones in `tasks.json` (a check, a `writes`, a dependency, a task to split or add; a task already done gets a fix task), write the others in `DECISIONS.md`, tick the section off.
- **Not adopted** (code 10 with that reason): the last proposal failed the mechanical checks, which are never waived. `npm run harness plan -- --resume` once; if it fails again, fix what `.harness/plan/findings.md` names by hand in `.harness/plan/tasks.proposed.json`, then `npm run harness plan -- --audit-first`, and rerun.

## At each stop, before you rerun

- **The queue.** Whatever the code, clear every open `- [ ]` line of `REVIEW.md`: the `look at <id>` lines and the findings left open on a plan do not stop a run, so nothing else will bring them to you.
- **The emulator rung.** Once `scripts/iso/perf.sh` has its emulator mode (G7), turn the device gate on in `.harness/config.local.json` (`"deviceGate": { "every": 10, "commands": [...] }`) and keep it on.
- **Failed targets.** Every target that failed in the last device or phone report has a fix task, planned before work that adds load to the same path. If one has none, add it.
- **Main.** When main moved since the last time, bring it into the branch: in a worktree outside the repo, merge `main` into `feat/village-engine`, resolve, run the four CI commands of the spec plus `npx expo-doctor` and `npm run licenses:check`; green, then fast-forward the branch. Never the other way.
- **The spec.** Answers written since the last stop go into `docs/architecture/engine/questions/SPEC-patch-<date>.md` (the old text, the new text, the decision it comes from). Apply it to `SPEC.md` yourself when it only records a decision already taken; a change of goal or of a hard rule is an `owed:` line.
- **Traces** are too large for git and live in the main checkout only: read them yourself with `trace_processor` and commit what they say as a `traces.md` beside the report (`perf/M5-20261111/traces.md` is the model).

## Limits that hold

- The harness owns the main checkout during a run: your own edits go in a worktree outside the repo, and nothing tracked changes in the main checkout while a run is alive (a rewind is a `git reset --hard`). The one exception is the queue files answered as "Answer while a run is alive" says: never while the full suite is red, never with git.
- Never `kill -9` a session and never delete a worktree under `../bati-harness/` yourself: `touch .harness/STOP` stops a run cleanly, and the next start cleans up.
- At most two heavy commands at a time on this machine (full jest, `tsc`, Gradle), and one Gradle; `cd android && ./gradlew --stop` after any build.
- Never uninstall an installed Bati, never touch the release keystore.

## The final report

When a run ends with code 0, or when only the final merge is left waiting: one message for Guillaume, short. What is done; the parked tasks; every `owed:` line of `DECISIONS.md` (phone measures, looks below the bar, decisions he may want to reverse); the last figures (emulator, phone if any, rubric scores); and the one thing left for him, the merge.
