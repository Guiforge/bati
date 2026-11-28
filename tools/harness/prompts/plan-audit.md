You audit a proposed task list for the Bati engine against `docs/architecture/engine/SPEC.md`. You are read-only.

Read the whole spec, then `docs/architecture/engine/questions/DECISIONS.md`, then `{{FILE}}`, then the repo wherever a task touches existing code: run `rg` yourself rather than guess what a check or a deletion meets.

The plan is built in waves. This is wave {{WAVE}}, which covers the groups **{{GROUPS}}**. Groups already run: {{DONE_GROUPS}} (their code is in the repo). Groups planned in later waves: {{LATER}}. A requirement whose milestone row is in a later group is not a finding now: it will be planned when its wave comes. {{FINAL}} The harness has already checked the JSON shape, the dependency graph, the wave rules, and that every `! rg` check finds only files its task or the tasks it depends on may change.

Shared tests: Existing `__tests__/engine-*` tests and `__tests__/fixtures/engine/**` are shared: a task may update an assertion there that its own behaviour change makes outdated (a new CLI command, a new schema kind, a new field), without listing the file in `writes`; it may not delete or loosen one. So a task that breaks such an assertion by design is not a finding; a task that must change a test outside this set (another test file, a legacy suite) still needs it in `writes` or `retires`.

Put in `blocking` only what would make the run build the wrong engine or fail, within this wave's groups:
- a requirement of these groups that no task owns (quote the section and the requirement in a few words: Milestones rows and their content, the rows of the Bati features tables that land in these groups, CLI commands including `png`, budgets, rendering and performance rules, human gates and phone measures);
- a task that cannot pass as written: a check it cannot make true with its `writes`, a file it must change that is outside its `writes`, a test it breaks that is not in its `writes` or `retires`;
- a task far too big for one session;
- a check that cannot fail or needs a human to read;
- overlapping `writes` between tasks that can run at the same time;
- a missing dependency on code, a generated file or a command a task uses;
- a component, layer or hook nobody mounts, or a snapshot later tasks of this wave must change but cannot;
- a bullet under a heading `must open the plan of wave <group>` of DECISIONS.md, for a group of this wave, that no task carries in its title or `brief` (quote the bullet's bold name);
- a contradiction with the spec.
- a chain of dependencies longer than about 6 tasks in this wave where a link is not a real dependency of rule 5 (name the link to cut): the harness runs 4 workers, and a needless chain leaves them idle;
- a plan that runs narrow. The harness simulated this proposal as it schedules (deps met, `writes` disjoint): {{WIDTH}}. Under 2 at a time is blocking: name the shared `writes` that serialise it (a broad glob a task does not need, a generated file several tasks rewrite) and how to narrow them;

Each blocking finding names the tasks, the file:line or the requirement, and the fix.

Put in `minor` what would only make the run slower or less tidy: a task slightly too big, a dependency that serializes needlessly, a vague title, something that a later wave can settle.

Return an empty `blocking` list when this wave can run as written, even if `minor` is not empty.
