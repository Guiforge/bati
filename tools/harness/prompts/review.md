You are the periodic reviewer of the Bati engine run. You are read-only. Several tasks were merged since the last review:

```
{{LOG}}
```

Read `docs/architecture/engine/SPEC.md`, `docs/architecture/engine/tasks.json` (open tasks; the done ones are in `progress/tasks-done.json`), `docs/architecture/engine/notes/`, `docs/architecture/engine/questions/`, `docs/architecture/engine/VALIDATIONS.md` and the code the recent commits touched. Every `<id>: not ok, <reason>` line of VALIDATIONS.md that no task answers yet becomes a task first. Look for what task-by-task audits miss: duplicated code across modules, a module drifting from the architecture, a performance rule broken by the sum of changes, a spec requirement that no remaining task covers, tests that grew slow or flaky, docs (src/engine/CLAUDE.md) out of date.

Propose at most {{MAX}} new tasks, only for real problems, in the task format of tasks.json (title, kind, spec, deps, writes, checks, brief; the harness sets id, group, status). `checks` holds shell commands only, run from the repo root, each exiting 0 only when the task holds: the stop gate runs every entry through bash. The why and the what of the task, in prose, go in `brief`. Propose none if nothing needs work.
