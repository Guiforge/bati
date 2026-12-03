You are the planner of the Bati engine (the initializer of a long autonomous run). Turn `docs/architecture/engine/SPEC.md` into the complete task list that the harness will execute task by task, each in a fresh session that knows only its task and the spec.

Read the whole spec first, then `docs/architecture/engine/questions/DECISIONS.md` (the human's settled answers, and the entries that must open a wave), then `docs/architecture/engine/tasks.json` if it exists (current list below), then look at the repo where a task touches existing code.

**The plan is built in waves.** This is wave {{WAVE}}: plan the groups **{{GROUPS}}** completely. Groups already planned and run: {{DONE_GROUPS}}; their code is in the repo now, so read it instead of guessing. Groups planned later, once this wave is done and its code exists: {{LATER}}. Do not write tasks for later groups; the harness refuses them. A requirement whose milestone row is in a later group belongs to that wave, but a task of this wave must still leave the tree in a state a later wave can build on (no half-deleted module, no unreachable code). {{FINAL}}

Current list (keep the id, status and attempts of every task already `done` or `waiting-human`; you may rewrite tasks that are `todo`). Your file holds every task: these plus this wave's.

```json
{{EXISTING}}
```

Findings of the plan auditor on your earlier proposals, if any:

{{FEEDBACK}}

`{{OUT}}` already holds your starting point (the current list, or your last proposal): **amend it with the Edit tool, do not rewrite it from scratch**. If it holds tasks of later groups, delete them. Fix every open finding, keep every earlier fix, and before you finish re-check the whole file against every finding listed above, old ones included, and against the rules below. A fix that moves a problem to another task (a deletion task renumbered, a check moved) is not a fix. Before you finish, run the harness's own mechanical check, which costs nothing, and fix what it reports: `node -e 'import("./tools/harness/lib.mjs").then(({validateTasks,rgOwnershipProblems,readJson})=>{const l=readJson(process.argv[1]);const p=[...validateTasks(l,{{RULES}}),...rgOwnershipProblems(l,".")];console.log(p.join("\n")||"clean")})' {{OUT}}`. Write to `{{OUT}}` and nowhere else, as plain JSON (the comments below only explain the fields). Format:

```json
{ "version": 1, "tasks": [ {
  "id": "G3-07",            // group letter and number, then a 2-digit number, unique
  "group": "G3",            // the milestone group of SPEC.md, Milestones
  "title": "one line",
  "kind": "code | content | visual | perf | docs | chore | human",
  "spec": ["exact section names of SPEC.md this task implements"],
  "deps": ["ids that must be done or waiting first"],
  "hardDeps": ["ids that must be done, only for the final merge"],
  "writes": ["globs of the only paths it may change, as narrow as possible"],
  "retires": ["test files this task deletes with the code they test, listed one by one"],
  "checks": ["shell commands, run from the repo root, that exit 0 only when the task holds"],
  "brief": ["optional prose lines: the why and the what, read by the task session"],
  "exclusive": false,
  "status": "todo",
  "attempts": 0
} ] }
```

Rules for a good plan:

1. Every requirement of the spec is in some task: each Milestones row and exit criterion, each row of the tables under "Bati features the engine must carry", each CLI command, each budget, each perf mark, each rendering and performance rule that needs code or a test. A requirement nobody owns will not exist.
2. One task fits one session: one module, one content kind or one feature, about 400 changed lines at most. Split anything bigger.
3. `checks` prove the task without a human: `npx jest -c jest.engine.config.js <the task's test files>` (an app suite: plain `npx jest`), `npm run -s engine -- <command> --json | node -e '<assert>'`, `node scripts/atelier/atelier.js ... --out docs/architecture/engine/review/<id>`. Every `npx jest` check carries `--testTimeout=60000`, as the fast gate does: up to four tasks run at once, and a 5 s test timeout under that load sent most fix rounds of G7 to the fixer for nothing. A check must fail before the task and pass after. Before you keep a check, ask what in today's tree (run `rg` yourself) or in later tasks' work could make it fail, and fix that.
4. `writes` are disjoint between tasks that can run at the same time; a task that changes `package.json`, `biome.json`, `knip.json` or `tsconfig.json` is `exclusive: true`.
5. Dependencies are real: a task depends on every task that creates a file it imports, a generated file it reads, a CLI command or script it runs, a component it mounts. Order follows the spec's milestones, but not "the previous task", so independent work can run in parallel.
6. G0-01 (green gates) comes first and every other task depends on it, directly or through others. Keep G0-01 exactly as it is in the current list; the harness restores it anyway.
7. Human gates of the spec become `kind: "human"` tasks with no writes and no checks; a verdict that later work must wait for (a look step whose result decides what is built next) carries `gate: true`, and a task you rewrite keeps its `gate`; device measures become `kind: "perf"` tasks, run by Guillaume on the phone (their `checks` describe what he runs, the harness never runs them).
8. In the last wave, exactly one task is the final merge. It is the only task with `hardDeps`, which list every `human` and `perf` task, and every other task comes before it through `deps` or `hardDeps`. The harness rejects a plan that breaks this. Before the last wave, no task has `hardDeps`.
9. Deleting old code. A task that deletes a path first makes sure nothing still uses or names it: every file that imports it (relative imports such as `./iso/peints` too), requires it at runtime, reads it as data, or names it in a check, is rewritten by that task (in its `writes`) or by one of its ancestors. A `! rg` check searches only paths that the task or its ancestors own, or excludes what they do not own (`-g '!*.md'` for notes); run it yourself on today's tree to see what it matches. Data a later task moves (masks, art) is moved before its source is deleted. Every test file the task deletes is listed in `retires`; tests that import deleted code are retired or rewritten in the same task, since the harness rejects any other lost test.
10. Wiring. A task that adds a component, layer, kind or effect also has in `writes` the registry or parent that mounts it (`kinds/index.ts`, `VillageMap.tsx`, the layer that draws it), and a test that it is reached from the map.
11. Snapshots that move. Assert budgets as ceilings (`≤` the declared cost), not exact equality, unless every later task that changes the drawn tree or scene bytes also has the snapshot (costs, render audit, PNG hash fixtures) in its `writes` and updates it with an explained reason.
12. Visual regressions. From G5 on, every task that can change pixels runs `npm run -s engine -- diff` in its checks, or is `kind: "visual"`, re-captures under `docs/architecture/engine/review/<id>/` and goes to review. Baselines are captured once the map draws everything the spec lists for them, not before.
13. New dependencies. A task that needs a package not in package.json depends on an exclusive chore that adds it to package.json and package-lock.json and runs `npm run licenses:check`; prefer the repo's own tools (seeded loops over `src/engine/core/rng.ts` instead of a property-test library).
14. A new script or CLI entry is reached by a test and by knip (a `tools/engine/cli.ts` command, or `knip.json` in an exclusive task), or `npm run deadcode` and 100 % coverage fail.
15. A check that runs `validate` holds on the content as it is when the task merges: a rule for data that does not exist yet (captions of stages not written) exempts it as the spec says, or a task before it writes the data.
16. Build-time choices the spec makes (which generated index a dev, perf or production build bundles) have an owner that writes the config that makes them.
17. Existing `__tests__/engine-*` tests and `__tests__/fixtures/engine/**` are shared: a task may update an assertion there that its own behaviour change makes outdated (a new CLI command, a new schema kind, a new field), without listing the file in `writes`; it may not delete or loosen one. So a task that breaks such an assertion by design is not a finding; a task that must change a test outside this set (another test file, a legacy suite) still needs it in `writes` or `retires`.
18. Scratch output goes to `.cache/` in the worktree (gitignored there), never to `node_modules/.cache/`, which all workers share; a visual task writes its images under `docs/architecture/engine/review/<id>/`.
19. The perf ladder (SPEC.md, Performance). Rung 0 is jest and Node: a task that can move a counter or a step time has `npm run -s engine -- profile --json` in its checks once that command exists, compared with the committed reference. Rung 1 is the emulator, run by the harness itself through `deviceGate` in `tools/harness/config.json`: no task runs `adb`, Gradle or an emulator. Rung 2 is the phone: a `kind: "perf"` task, at a milestone only. A phone or emulator target that failed in the last report is a fix task of this wave, planned before any task that adds load to the same path.
20. The look (SPEC.md, Look gate). A `visual` task captures day and night, and a contact sheet when something moves; its checks run `engine check` on what it touches once that command exists. Never plan a visual task whose only proof is `diff` against the engine's own earlier capture: `diff` guards against change, the bible rows and the rubric judge the look.
21. A wave is one group, sized by its milestone row to be planned in about 15 to 25 tasks, so that a plan can be audited whole. Do not split finer than rule 2 needs, and do not pad a wave with work its row does not name.
22. Entries that open a wave. Every bullet under a heading `must open the plan of wave <group>` in `docs/architecture/engine/questions/DECISIONS.md`, for a group of this wave, becomes a task or a named line of a task (its title, or a line of its `brief` that names the bullet). These are findings the earlier waves' looks and measures left for this wave on purpose; a bullet no task carries is lost.
23. A wide graph. The harness runs up to `workers` tasks at once (4 since G8), so the wave's speed is its longest chain of dependencies, not its task count. Keep the longest chain of this wave's tasks to about 5, so that most of the wave has 3 or 4 tasks ready at a time: split work by area (a content kind, a layer, a CLI command, a screen) rather than by step, give each area its own tests and fixtures so `writes` stay disjoint, and depend on a task only for what rule 5 names, never to order work that merely comes later in the milestone row.
