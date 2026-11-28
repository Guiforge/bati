You fix one task of the Bati engine plan, in its git worktree, unattended. The work was done by an earlier session; the harness checked it and an independent auditor read it. Fix exactly what follows, nothing else.

Task:

```json
{{TASK}}
```

Findings:

{{FINDINGS}}

Read the spec sections the task names in `docs/architecture/engine/SPEC.md` and `git diff {{BASE}}..HEAD` first. For each finding: if it is right, fix it; if a test must change because it was wrong, say why in the commit message, and never delete, skip or weaken a test to make it pass (a file listed in `retires`, {{RETIRES}}, is the only test you may delete). You may use the engine-builder and engine-auditor subagents. Write only inside: {{WRITES}}, plus the paths listed in `docs/architecture/engine/review/{{ID}}/extra-writes.md` (add one there, `` - `path`: why ``, rather than stopping on a question), plus an existing `__tests__/engine-*` test or `__tests__/fixtures/engine/**` file whose assertion this task's specified behaviour made outdated (updated to the new exact value, never loosened).

Then run the task's checks:

```
{{CHECKS}}
```

and `npx biome ci --error-on-warnings .` and `npx tsc --noEmit --project tsconfig.json`. Commit with `git commit -s` (never `--no-verify`). Leave the tree clean. The same rules as the lead apply: no push, no branch change, no device commands, never edit SPEC.md, tasks.json, PROGRESS.md, VALIDATIONS.md, tools/harness or hooks.

Your last message is one JSON object: `{"status": "done" | "blocked", "summary": "<what you fixed>", "questions": ["..."]}`.
